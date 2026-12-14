import {displaySize,type Hierarchy} from "../v5/hierarchy";
import {fitEvidence} from "../v5/measure";
import {
  prepareWithSegments,
  measureNaturalWidth,
  measureLineStats,
} from "../vendor/pretext/layout";
import { getMeasureContext } from "../vendor/pretext/measurement";
import { plain } from "../v2/source";
import { gridRoles, keepUnits } from "./typography";
import type { Frame } from "./distribution";
import { containedSize } from "./media";

type Ink = Pick<DOMRect, "left" | "right" | "top" | "bottom">;

// Sweep the actual rendered lines. Nested markup, annotations and negative
// leading can overlap. Summing their rectangles would count those pixels twice.
function unionArea(rects: Ink[]) {
  const events = rects.flatMap((r) => [
    { y: r.top, add: true, r }, { y: r.bottom, add: false, r },
  ]).sort((a, b) => a.y - b.y);
  const active = new Set<Ink>();
  let area = 0, last = 0;
  for (const { y, add, r } of events) {
    if (y > last && active.size) {
      let edge = -Infinity;
      for (const a of Array.from(active).sort((a, b) => a.left - b.left)) {
        area += Math.max(0, a.right - Math.max(a.left, edge)) * (y - last);
        edge = Math.max(edge, a.right);
      }
    }
    if (add) active.add(r);
    else active.delete(r);
    last = y;
  }
  return area;
}

/** No strings, image data or glyph positions leave the measurement plane.
 * Backgrounds, empty panels and the padding around images are excluded. */
export function measureOccupancy(area: HTMLElement) {
  const doc = area.ownerDocument, root = area.getBoundingClientRect();
  const total = Math.max(1, root.width * root.height);
  const text: Ink[] = [], media: Ink[] = [];
  function include(out: Ink[], r: Ink) {
    const left = Math.max(root.left, r.left), top = Math.max(root.top, r.top);
    const right = Math.min(root.right, r.right), bottom = Math.min(root.bottom, r.bottom);
    if (right > left && bottom > top) out.push({ left, top, right, bottom });
  }
  const walk = doc.createTreeWalker(area, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    if (!n.nodeValue?.trim() || n.parentElement?.closest("style,script,defs,.katex-mathml,[hidden]")) continue;
    range.selectNodeContents(n);
    for (const rect of Array.from(range.getClientRects())) include(text, rect);
  }
  const images = area.querySelectorAll<HTMLImageElement>("img.asu-media");
  for (const img of Array.from(images)) {
    const box = img.getBoundingClientRect();
    const { width, height } = containedSize(
      Number(img.dataset.nativeWidth) || img.naturalWidth,
      Number(img.dataset.nativeHeight) || img.naturalHeight,
      box.width, box.height,
    );
    const left = box.left + (box.width - width) / 2, top = box.top + (box.height - height) / 2;
    include(media, { left, top, right: left + width, bottom: top + height });
  }
  for (const tile of Array.from(area.querySelectorAll(".v4-screen-crop")))
    include(media, tile.getBoundingClientRect());
  // An SVG viewport can be almost empty. Measure the bounded marks, never
  // the viewport, definitions, connector boxes or full-bleed background.
  // Report graphic footprint separately so the image-area metric stays stable.
  const graphics: Ink[] = [];
  for(const svg of Array.from(area.querySelectorAll<SVGSVGElement>(
    "figure svg,.diagram svg,.viz svg,.chart svg"
  ))) {
    const frame=svg.getBoundingClientRect();
    for(const mark of Array.from(svg.querySelectorAll<SVGGraphicsElement>(
      "rect,circle,ellipse,polygon,path"
    ))) {
      if(mark.closest("defs,clipPath,mask,marker,pattern,symbol,[hidden]") ||
        mark.ownerSVGElement!==svg || mark.getAttribute("fill")==="none") continue;
      const box=mark.getBoundingClientRect();
      if (box.width<1 || box.height<1 ||
        (box.width>=frame.width*.96 && box.height>=frame.height*.96)) continue;
      const style=doc.defaultView!.getComputedStyle(mark);
      if(style.display==="none" || style.visibility==="hidden" ||
         style.opacity==="0" || style.fill==="none" || style.fillOpacity==="0" ||
         style.fill==="rgba(0, 0, 0, 0)") continue;
      include(graphics,box);
    }
  }
  const fraction = (boxes: Ink[]) => Math.round(unionArea(boxes) / total * 10000) / 10000;
  const lines = fraction(text);
  return {
    text: lines, media: fraction(media), graphics: fraction(graphics), images: images.length,
    occupied: media.length || graphics.length ? fraction([...text, ...media,...graphics]) : lines,
  };
}

type Size = { width: number; height: number };
export type Footprint = Size & {
  hierarchy?:Hierarchy;
  base: number;
  sizes: number[];
  auto?: boolean;
  hero: number[];
  notes: number[];
  graphic: Size;
  rows: number;
  columns: number[];
  bonus: boolean;
  required: boolean;
  // The numeric fields remain sufficient for callers with only intrinsic
  // advances. The renderer also supplies its original paragraphs and cells.
  content?: {
    font: string;
    hero: string[];
    notes: string[];
    table?: { head: string[]; rows: string[][] };
    figure: string;
    extra?: string;
    energy?: boolean;
    scaleBars?: boolean;
  };
};

type Demand = { requiredWidth: number; requiredHeight: number };
export type Track = Demand & Size;
export type Geometry = {
  copy: Track;
  notes: Track;
  table: Track & { rowHeights: number[] };
  plot: Track & { labelCount: number };
  extra?: Track & { labelCount: number };
};
const sum = (a: number[]) => a.reduce((m, n) => m + n, 0);
const empty = { requiredWidth: 0, requiredHeight: 0 };

// A shaped run is local to one distribution. Reuse it at all candidate
// widths without carrying text or font state across documents.
function shaper(font: string) {
  const clusters = new Intl.Segmenter(undefined, { granularity: "grapheme" });
  function prepare(
    text: string,
    face: string,
    keep: boolean,
    tracking: number,
  ) {
    const hardBreaks = text.includes("\n");
    const run = prepareWithSegments(text, face, {
      wordBreak: keep ? "keep-all" : "normal",
      whiteSpace: hardBreaks ? "pre-wrap" : "normal",
    });
    const advance = measureNaturalWidth(run);
    // Pretext shapes the native advances. CSS tracking also changes the
    // break threshold, especially for bar labels near a quarter-track edge.
    const scale =
      tracking && advance && !hardBreaks
        ? Math.max(
            0.5,
            1 +
              (tracking * Array.from(clusters.segment(text)).length) / advance,
          )
        : 1;
    const natural = advance * scale;
    return {
      natural,
      fit(width: number) {
        if (width >= natural && !hardBreaks)
          return { lineCount: 1, maxLineWidth: natural };
        const stats = measureLineStats(run, Math.max(1, width / scale));
        return {
          lineCount: stats.lineCount,
          maxLineWidth: stats.maxLineWidth * scale,
        };
      },
    };
  }
  const shapes = new Map<string, ReturnType<typeof prepare>>();
  return (
    text: string,
    px: number,
    weight: number,
    keep = false,
    tracking = 0,
  ) => {
    const face = weight + " " + px + "px " + font;
    const key = face + "\0" + Number(keep) + tracking + "\0" + text;
    if (!shapes.has(key)) shapes.set(key, prepare(text, face, keep, tracking));
    return shapes.get(key)!;
  };
}
type Shape = ReturnType<typeof shaper>;

// Keep the renderer's hard breaks and no-wrap spans in the measuring copy.
// Soft Markdown line endings are ordinary collapsible spaces in the DOM.
function textOf(html: string) {
  return plain(
    html
      .replace(/[ \t\r\n\f]+/g, " ")
      .replace(/<br\b[^>]*>/gi, "\n")
      .replace(/<span class="v4-quantity">([^<]*)<\/span>/g, (_, s: string) =>
        s.replace(/ /g, "\u00a0"),
      ),
  ).replace(/&nbsp;/gi, "\u00a0");
}

function stack(
  parts: Demand[],
  across: boolean,
  gap: number,
  insetX: number,
  insetY: number,
): Demand {
  if (!parts.length) return empty;
  const gaps = (parts.length - 1) * gap;
  const widest = Math.max(...parts.map((p) => p.requiredWidth));
  const heights = parts.map((p) => p.requiredHeight);
  return {
    requiredWidth: insetX + (across ? widest * parts.length + gaps : widest),
    requiredHeight:
      insetY + (across ? Math.max(...heights) : sum(heights) + gaps),
  };
}

function card(
  f: Footprint,
  shape: Shape,
  text: string[] | undefined,
  size: number,
  frame: Frame,
  width: number,
  note: boolean,
) {
  const roles = f.auto ? gridRoles(f.base, size) : undefined;
  const axis = frame === "axis",
    rail = frame === "rail";
  const stackNotes = rail || frame === "ledger";
  const across =
    axis ||
    (note
      ? frame === "wing" || frame === "under"
      : frame === "band" || frame === "shelf");
  const em = note ? (roles?.body ?? size) : size;
  const masses = note ? f.notes : f.hero;
  const count = text?.length ?? masses.length;
  if (!count) return empty;
  // Match the board's content box, including its border and grid or flex gaps.
  const border = frame === "ledger" || f.content?.energy || rail ? 0 : 6;
  const [x, y, gap] = note
    ? across
      ? [0, 0.56 * em + 2, 1.1 * em]
      : stackNotes
        ? [0.6 * em, 0.9 * em + 4, 0.6 * em]
        : [0, 0, 0]
    : axis
      ? [0, 0.96 * em + 4, 1.3 * em]
      : across
        ? [2 * em + border, 1.28 * em, 1.3 * em]
        : [(rail ? 2 : 2.6) * em + border, 2 * em + (rail ? 7 : 0), 0.62 * em];
  const free = Math.max(
    1,
    across ? (width - x - gap * (count - 1)) / count : width - x,
  );
  const parts = Array.from({ length: count }, (_, i) => {
    const mass = masses[i] ?? 0;
    let px = em,
      leading = 1.4,
      weight = 430,
      tracking = -0.018 * size;
    const focus=f.hierarchy?.focus===i?displaySize(f.hierarchy,f.base,size,width):0;
    if (note) {
      leading = across ? 1.4 : 1.39;
      if (!roles) weight = across ? 490 : stackNotes ? 460 : 570;
    } else if (focus) {
      px=focus;weight=795;leading=1.16;
    } else if (mass > 2 * f.width && roles) {
      px = roles.body;
      if (!i) leading = 1.45;
    } else if (!i) {
      const detail = mass > 2 * f.width;
      const summary = count === 1 && mass < 0.81 * f.width;
      px *= detail
        ? count === 1
          ? 1.1
          : 1.06
        : summary
          ? 1.78
          : count === 1
            ? 1.37
            : 1.22;
      leading = detail ? 1.45 : summary ? 1.24 : 1.31;
      weight = detail ? 600 : 720;
      tracking = (summary ? -0.04 : -0.032) * px;
    }
    const estimate = (mass * px) / f.base;
    const stats = text
      ? shape(text[i], px, weight, true, f.auto ? 0 : tracking).fit(free)
      : {
          maxLineWidth: Math.min(estimate, free),
          lineCount: Math.ceil(estimate / free),
        };
    return {
      requiredWidth: stats.maxLineWidth,
      requiredHeight: Math.max(1, stats.lineCount) * px * leading,
    };
  });
  return stack(parts, across, gap, x, y);
}

// Generated charts place untransformed labels in viewBox coordinates. Their
// ink can extend past the nominal viewBox after editing. Transformed groups
// and mixed nested spans are verified by the final browser measurement.
function svgDemand(svg: Element, minimum: Size, font: string) {
  const box = (svg.getAttribute("viewBox") ?? "")
    .trim()
    .split(/[ ,]+/)
    .map(Number);
  if (!(box[2] > 0 && box[3] > 0)) return minimum;
  const ctx = getMeasureContext();
  let left = box[0],
    top = box[1],
    right = left + box[2],
    bottom = top + box[3];
  let least = Infinity;
  for (const label of Array.from(svg.querySelectorAll("text,tspan"))) {
    const attr = (name: string) =>
      label.closest("[" + name + "]")?.getAttribute(name);
    const px = parseFloat(attr("font-size") ?? "");
    if (!Number.isFinite(px) || px <= 0) continue;
    least = Math.min(least, px);
    if (label.childElementCount || label.closest("[transform]")) continue;
    const x = parseFloat(label.getAttribute("x") ?? "");
    const y = parseFloat(label.getAttribute("y") ?? "");
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    const anchor = attr("text-anchor");
    ctx.font = (attr("font-weight") ?? "430") + " " + px + "px " + font;
    const bounds = ctx.measureText(label.textContent ?? "");
    const origin =
      x - bounds.width * (anchor === "middle" ? 0.5 : anchor === "end" ? 1 : 0);
    left = Math.min(left, origin - (bounds.actualBoundingBoxLeft ?? 0));
    right = Math.max(
      right,
      origin + (bounds.actualBoundingBoxRight ?? bounds.width),
    );
    top = Math.min(top, y - (bounds.actualBoundingBoxAscent ?? px));
    bottom = Math.max(bottom, y + (bounds.actualBoundingBoxDescent ?? 0));
  }
  const scale = Math.max(
    16 / least,
    minimum.width / box[2],
    minimum.height / box[3],
  );
  return { width: (right - left) * scale, height: (bottom - top) * scale };
}

// Numeric cells reserve the advance of the full literal, including its
// suffix. No unit conversion, vocabulary or column-name inference is needed.
const quantity = /^[+\-−]?\p{N}[\p{N},.\u2009\u00a0]*(?:[ \t]?[^\s\d,.]\S*)?$/u;
export function tableLayout(f: Footprint, shape: Shape, px: number) {
  const table = f.content?.table;
  const tracking = f.auto ? 0 : -0.018 * f.base;
  // Canvas does not expose the CSS tabular-nums switch. A proportional
  // advance for e.g. a column of 1s can split a number from its unit.
  // Budget every digit at the widest advance in this face, leaving the
  // actual separators, spaces and units intact. The DOM checks final fit.
  const digitWidths = new Map<number, number>();
  function tabular(text: string, weight: number) {
    const ctx = getMeasureContext();
    ctx.font = weight + " " + px + "px " + f.content!.font;
    if (!digitWidths.has(weight)) {
      const digits = Array.from("0123456789", (d) => ctx.measureText(d).width);
      digitWidths.set(weight, Math.max(...digits));
    }
    let width = tracking * text.length;
    for (const part of text.match(/\d+|\D+/g) ?? [])
      width += /\d/.test(part)
        ? digitWidths.get(weight)! * part.length
        : ctx.measureText(part).width;
    return width;
  }
  const cells = table
    ? [table.head, ...table.rows].map((row, i) =>
        row.map((html) => {
          const text = textOf(keepUnits(html));
          const weight = /<(?:strong|a)\b/.test(html) ? 730 : i ? 430 : 690;
          const run = shape(text, px, weight, false, tracking);
          const locked = quantity.test(text);
          const natural = locked
            ? Math.max(run.natural, tabular(text, weight))
            : run.natural;
          return { ...run, natural, locked };
        }),
      )
    : [];
  const padding = 1.3 * px;
  const indices = table?.head ?? f.columns;
  const natural = indices.map((_, j) =>
    Math.ceil(
      padding +
        (table
          ? Math.max(px, ...cells.map((r) => r[j].natural)) + 1
          : f.columns[j] * 0.76 * px),
    ),
  );
  const floors = natural.map((n, j) =>
    Math.min(
      n,
      Math.ceil(
        padding +
          1 +
          Math.max(px, ...cells.map((r) => (r[j].locked ? r[j].natural : 0))),
      ),
    ),
  );
  const preferred = sum(natural),
    minimum = sum(floors);

  function fit(width: number) {
    if (!natural.length || !f.rows)
      return { ...empty, columns: [], rowHeights: [] };
    // Start with non-breakable content and expand towards max-content.
    const columns = natural.map((n, j) => {
      if (width <= minimum) return (width * floors[j]) / minimum;
      if (width >= preferred) return n + (width - preferred) / natural.length;
      return (
        floors[j] +
        ((width - minimum) * (n - floors[j])) / (preferred - minimum)
      );
    });
    function measure(tracks: number[]) {
      const used = [...floors],
        pressure = tracks.map(() => 0);
      let lines = 0;
      const rowHeights = Array.from({ length: f.rows + 1 }, (_, i) => {
        const stats =
          cells[i]?.map((cell, j) => {
            const result = cell.fit(tracks[j] - padding);
            used[j] = Math.max(used[j], padding + result.maxLineWidth);
            lines += result.lineCount;
            return result.lineCount;
          }) ?? [];
        const tallest = Math.max(1, ...stats);
        if (tallest > 1)
          stats.forEach((n, j) => {
            if (n === tallest) pressure[j] += n - 1;
          });
        return (tallest * 1.26 + 0.82) * px + 1;
      });
      const overflow = sum(used.map((w, j) => Math.max(0, w - tracks[j])));
      return {
        columns: tracks,
        rowHeights,
        requiredHeight: sum(rowHeights),
        requiredWidth: overflow > 0 ? width + overflow : sum(used),
        used,
        pressure,
        lines,
      };
    }
    const first = measure(columns);
    const pressure = sum(first.pressure);
    if (!pressure || width <= minimum) return first;
    // One feedback pass. Only offer slack left by actual wrapped lines to
    // the cells setting the row heights, then remeasure every affected row.
    const held = columns.map((w, j) =>
      Math.min(w, Math.ceil(first.used[j]) + 1),
    );
    const free = width - sum(held);
    if (free < 1) return first;
    const next = measure(
      held.map((w, j) => w + (free * first.pressure[j]) / pressure),
    );
    return next.requiredHeight < first.requiredHeight ||
      (next.requiredHeight === first.requiredHeight && next.lines < first.lines)
      ? next
      : first;
  }
  const cache = new Map<number, ReturnType<typeof fit>>();
  return {
    preferred,
    at(width: number) {
      if (!cache.has(width)) cache.set(width, fit(width));
      return cache.get(width)!;
    },
  };
}

// Read the generated figure once, including any user-edited labels. This
// detached tree is only for extracting text and the SVG's coordinate system.
function figureLayout(
  shape: Shape,
  font: string,
  html: string | undefined,
  minimum: Size,
  scaleBars = false,
) {
  const figure = html
    ? new DOMParser().parseFromString(html, "text/html").querySelector("figure")
    : null;
  const svg = figure?.querySelector("svg");
  const viz = !!figure?.classList.contains("viz");
  const caption = figure?.querySelector("figcaption")?.textContent;
  const pairs = !!figure?.classList.contains("v4-values");
  const rows = Array.from(
    figure?.querySelectorAll(pairs ? ":scope > div" : ".bar") ?? [],
  ).map((row) => ({
    label: row.querySelector("span")?.textContent ?? "",
    value: row.querySelector("strong")?.textContent ?? "",
  }));
  const labelCount =
    (svg?.querySelectorAll("text").length ?? 0) +
    (caption ? 1 : 0) +
    rows.reduce((n, row) => n + Number(!!row.label) + Number(!!row.value), 0);
  const native = svg ? svgDemand(svg, minimum, font) : minimum;
  return (size: number, width: number, height: number) => {
    const inner = Math.max(1, width - (viz ? 42 : 0));
    const em =
      scaleBars && !pairs && rows.length
        ? Math.max(
            size,
            Math.min(
              1.4 * size,
              0.045 * inner,
              height / (2.5 + 2.25 * rows.length),
            ),
          )
        : size;
    let requiredWidth = rows.length ? 0 : native.width;
    let requiredHeight = rows.length ? 0 : native.height;
    if (caption) {
      const px = viz ? Math.max(16, 0.92 * em) : 1.1 * em;
      const stats = shape(caption, px, viz ? 680 : 700).fit(inner);
      requiredHeight +=
        px * (viz ? stats.lineCount * 1.2 : stats.lineCount * 1.4 + 0.6);
      requiredWidth = Math.max(requiredWidth, stats.maxLineWidth);
    }
    const px = pairs ? em : Math.max(16, 0.92 * em);
    for (const row of rows) {
      const tracking = -0.018 * size;
      const right = shape(
        row.value,
        pairs ? 1.19 * px : px,
        730,
        false,
        tracking,
      );
      const left = shape(row.label, px, 430, false, tracking);
      const slot = (inner - 1.2 * px) / 4;
      const valueWidth = pairs ? Math.min(inner, right.natural) : slot;
      const label = left.fit(pairs ? inner - valueWidth : slot);
      const value = right.fit(valueWidth);
      const valueInk = quantity.test(row.value)
        ? right.natural
        : value.maxLineWidth;
      if (pairs) {
        requiredWidth = Math.max(requiredWidth, label.maxLineWidth + valueInk);
        requiredHeight +=
          px *
            (1.33 * Math.max(label.lineCount, value.lineCount * 1.19) + 0.84) +
          2;
      } else {
        // The track between the two labels takes two of the four fractions.
        requiredWidth = Math.max(
          requiredWidth,
          4 * Math.max(label.maxLineWidth, valueInk) + 1.2 * px,
        );
        requiredHeight +=
          px * (1.4 * Math.max(label.lineCount, value.lineCount) + 0.7);
      }
    }
    if (pairs && rows.length > 1)
      requiredHeight += 0.56 * (rows.length - 1) * px;
    return {
      requiredWidth: requiredWidth + (viz ? 42 : 0),
      requiredHeight: requiredHeight + (viz ? 28 : 0),
      labelCount,
    };
  };
}

// One exploration owns all shared values. No source, edits or font state
// survive the search. Only immutable primitives and intrinsic demands are
// shared. Page dimensions and chosen variants stay local to each trial.
export function measurementSession(font: string) {
  const shape = shaper(font);
  const text = new Map<string, string>();
  const tables = new WeakMap<
    object,
    Map<number, ReturnType<typeof tableLayout>>
  >();
  const graphs = new Map<string, ReturnType<typeof figureLayout>>();
  return {
    font,
    shape,
    tables,
    read(this: void, s: string) {
      if (!text.has(s)) text.set(s, textOf(keepUnits(s)));
      return text.get(s)!;
    },
    graph(html: string | undefined, min: Size, bars = false) {
      const key = [min.width, min.height, +bars, html].join("\0");
      if (!graphs.has(key))
        graphs.set(key, figureLayout(shape, font, html, min, bars));
      return graphs.get(key)!;
    },
  };
}

export function measureComponents(
  f: Footprint,
  reuse?: ReturnType<typeof measurementSession>,
) {
  const font = f.content?.font ?? "sans-serif";
  const scope = reuse?.font === font ? reuse : measurementSession(font);
  const { shape, read } = scope;
  const hero = f.content?.hero.map(read),
    notes = f.content?.notes.map(read);
  const grid = f.content?.table;
  // Source identity, base and tracking are fixed for this search. Width
  // and cell size remain separate keys inside the shared table model.
  const tables =
    (grid && scope.tables.get(grid)) ??
    new Map<number, ReturnType<typeof tableLayout>>();
  if (grid) scope.tables.set(grid, tables);
  const plot = scope.graph(f.content?.figure, f.graphic, f.content?.scaleBars);
  const extra = scope.graph(f.bonus ? f.content?.extra : undefined, {
    width: 0,
    height: 0,
  });
  return (size: number) => {
    const px = f.auto
      ? gridRoles(f.base, size).cell
      : Math.max(16, 0.89 * size);
    if (!tables.has(px)) tables.set(px, tableLayout(f, shape, px));
    return {
      table: tables.get(px)!,
      evidence: (width:number,height:number)=>fitEvidence(width,height,px,(pt)=>{
        if(!tables.has(pt))tables.set(pt,tableLayout(f,shape,pt));
        return tables.get(pt)!.at(width);
      }),
      copy: (frame: Frame, width: number) =>
        card(f, shape, hero, size, frame, width, false),
      notes: (frame: Frame, width: number) =>
        card(f, shape, notes, size, frame, width, true),
      plot: (width: number, height: number) => plot(size, width, height),
      extra: (width: number, height: number) => extra(size, width, height),
    };
  };
}
