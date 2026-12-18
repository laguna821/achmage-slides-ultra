import {
  prepareWithSegments,
  measureNaturalWidth,
  measureLineStats,
} from "../vendor/pretext/layout";
import { TYPOGRAPHIC_SCALES, type AchmageSettings } from "../settings";
import type { Design } from "../v2/presets";
import { plain, type Group } from "../v2/source";
import { titleLines } from "../../studies/reading/headline";

export type TypographyPlan = {
  role:
    | "title"
    | "question"
    | "conclusion"
    | "number"
    | "statement"
    | "body"
    | "comparison"
    | "note";
  fontSize: number;
  weight: number;
  lineHeight: number;
  width: number;
  lines: number;
  display?: {
    source: "modular";
    base: number;
    ratio: number;
    step: number;
    q: number;
    font: string;
    lineStarts: number[];
    area: [number, number];
    minimum: number;
    nextSize?: number;
  };
};
export type RepresentationPlan = {
  mode: "text" | "visual" | "paired";
  reason: string;
  references: string[];
};
export interface ResolvedLayoutPlan {
  stages?: import("./diagnostics").EvidenceStages;
  /** Fractions of the safe area covered by line boxes and fitted media. */
  occupancy?: { text: number; media: number; graphics?: number; occupied: number; images: number };
  composition?: {
    from: number;
    to: number;
    figure: number;
    ends: number[];
    alternatives: string[];
    chosen: string;
    repeated: boolean;
    measured: string[];
    continuation: number;
    probes?: { start: number; end: number; fit: boolean; height: number }[];
  };
  components?: { role: string; box: number[]; size: number }[];
  origin: number;
  spans: { id: string; start: number; end: number }[];
  typography: TypographyPlan;
  structure: string;
  boxes: number[][];
  representation: RepresentationPlan;
}
export const automatic = (s: AchmageSettings) =>
  s.layoutEngine !== "v2" && s.typographyMode !== "fixed";
export const bodyMinimum = (base: number) =>
  Math.max(16, Math.ceil(base * 0.85));

/** All sizes come from the original base. Only the final CSS value is rounded. */
export function typeScale(base: number, ratio: number) {
  const raw = (step: number) => base * Math.pow(ratio, step);
  const size = (step: number) => Math.round(raw(step));
  const meta = (step: number) => {
    while (step < 0 && size(step) < 16) step++;
    return size(step);
  };
  // Divide large intervals into equal ratios no wider than Minor Second.
  const q = Math.max(1, Math.ceil(
    Math.log(ratio) / Math.log(TYPOGRAPHIC_SCALES.minorSecond.ratio) - 1e-10,
  ));
  return { base, ratio, raw, size, meta, q };
}

/** Body and numeric grids have reading sizes independent of the emphasis
 * scale. This is the preferred size before parent-track negotiation. */
export function gridRoles(base: number, size: number) {
  return {
    body: Math.min(base, Math.max(size, bodyMinimum(base))),
    cell: Math.max(16, Math.round(base * 0.8)),
  };
}

/** All coordinates are UTF-16 source offsets. IDs survive a section insertion. */
export function sourceSpans(
  g: Group,
  from: number,
  to: number,
  includeHeading: boolean,
) {
  const out = (g.semantic?.nodes.slice(from, to + 1) ?? []).map((n) => ({
    id: n.id,
    start: n.source.start,
    end: n.source.end,
  }));
  if (includeHeading && g.headingSource)
    out.unshift({
      id: "heading-" + g.headingSource.hash,
      start: g.headingSource.start,
      end: g.headingSource.end,
    });
  return out;
}

export function focalRole(text: string): TypographyPlan["role"] | undefined {
  if (!text || text.length > 116 || /[\r\n]/.test(text)) return;
  if (/[?？]$/.test(text)) return "question";
  if (
    /^(?:결론|결국|핵심은|요컨대|따라서|결론적으로|In conclusion\b)/i.test(text)
  )
    return "conclusion";
  if (
    text.length <= 55 &&
    /\d[\d.,]*\s*(?:%|배|건|개|명|분|시간|[만억]?원|점|㎞|kg|ms|GB)/i.test(text)
  )
    return "number";
  if (text.length <= 70) return "statement";
}

// A second numeric expression can change the comparison. Only the caller
// knows whether the complete passage is independent of its neighbours.
const measuredNumber = /(?:[₩$€£¥]\s*\d|\d\s*(?:%p?|퍼센트|배|건|개|명|회|분(?!기)|시간|개월|년간|점|톤|킬로그램|천|만|억|조|원|달러|℃|°[CF]|㎞|㎏|㎡|㎥|(?:[kmg]?(?:g|w|wh|hz|b)|ms|mm|cm|km|km\/h|ml|kg|lbs?|tons?|hours?|minutes?|seconds?|people|users?)\b))/iu;
const sourceLabel = /^(?:출처|참고|자료|각주|주석|주|그림|표|사진|작성자|저자|source|note|figure|table|page|ref|url|author)(?:$|[\s:：./·|\d])/iu;
export function displayRole(source: string): TypographyPlan["role"] | undefined {
  const text = source.trim();
  if (
    !text || !/\p{L}|\d/u.test(text) || /[\r\n]/.test(text) || sourceLabel.test(text) ||
    /^(?:[※†‡*#>•·“‘"'「『]|[-–—]\s|\[|(?:\(?\d+|[A-Za-z])[.)]\s)/u.test(text) ||
    /(?:https?:\/\/|www\.|\S+@\S+\.\S+|[?!。？！]\s*\S|[.]\s+\S)/iu.test(text)
  ) return;
  const figures = text.match(/\d+(?:,\d{3})*(?:\.\d+)?/gu);
  if (figures && (figures.length !== 1 || !measuredNumber.test(text) ||
      /(?:[,，](?!\d)|[;；]|\b(?:versus|vs)\b)/iu.test(text))) return;
  const role = focalRole(text);
  if (role === "question") return text.length > 1 ? role : undefined;
  if (figures) return text.length <= 55 ? "number" : undefined;
  if (role === "conclusion") return role;
  // Length is a guard only. Explanatory sentences and coordinated clauses
  // should keep their prose structure even on a mostly empty page.
  if (role !== "statement" || /[,:;，：；]/u.test(text)) return;
  if (text.split(/\s+/u).length <= 4 || /[!！]$/u.test(text)) return role;
}

/** Scale is an optical prior. Only the host document can verify the exact
 * rich text, so make a small ordered set of width/size alternatives. */
export function focalPlans(
  html: string,
  role: TypographyPlan["role"],
  d: Design,
  s: AchmageSettings,
): TypographyPlan[] {
  const title = role === "title",
    text = plain(html);
  const ratio = TYPOGRAPHIC_SCALES[s.typographicScale]?.ratio ?? 1.2;
  const weight = title
    ? 790
    : role === "number"
      ? 860
      : role === "body"
        ? 550
        : 730;
  const limit = title
    ? 300
    : role === "number"
      ? 242
      : role === "body"
        ? 76
        : 178;
  // Poster runs can mix tabular numerals and Korean. Keep the line box
  // tall enough for the largest ascent and descent in both font stacks.
  const leading = title ? 1.09 : role === "body" ? 1.34 : 1.26;
  const target = Math.min(
    limit,
    Math.round(d.base * (title ? 9.6 : 6.2) * Math.sqrt(ratio / 1.2)),
  );
  // Shape this run once. Widths are expressed at a shared 100px em for
  // ranking only. measureFocus checks the final, styled DOM for overflow
  // and replaces the estimate with its actual line count before commit.
  const sample = prepareWithSegments(text, weight + " 100px " + d.font, {
    whiteSpace: "normal",
    wordBreak: "keep-all",
  });
  const natural = measureNaturalWidth(sample) / 100;
  const width = Math.round(
    d.width *
      (title ? (natural < 7 ? 0.63 : natural < 24 ? 0.69 : 0.78) : 0.89),
  );
  const maxLines = title ? 4 : 5,
    floor = Math.round(d.base * (title ? 1.55 : 1.28));
  const candidates: (TypographyPlan & { score: number })[] = [];
  for (let n = 1; n <= maxLines; n++) {
    const size = Math.min(
      target,
      Math.floor(((width * n) / Math.max(natural, 1)) * 0.98),
      Math.floor((d.height - 100) / leading / n),
    );
    if (size < floor || candidates.some((c) => c.fontSize === size)) continue;
    const lines = measureLineStats(sample, (width * 100) / size).lineCount;
    const fill = Math.min(1, (natural * size) / width / Math.max(1, lines));
    // Short titles stay on one line. Avoid the last-word orphan for longer copy.
    const score = Math.round(
      ((size / target) * 132 -
        (lines - 1) * 23 -
        Math.max(0, lines - maxLines) * 140 +
        fill * 28 -
        (lines > 1 && fill < 0.64 ? 40 : 0)) *
        100,
    );
    candidates.push({
      role,
      width,
      weight,
      fontSize: size,
      lines,
      lineHeight: leading,
      score,
    });
  }
  candidates.sort(
    (a, b) => b.score - a.score || a.lines - b.lines || b.fontSize - a.fontSize,
  );
  if (!candidates.length || candidates[candidates.length - 1].fontSize > floor)
    candidates.push({
      role,
      width,
      weight,
      fontSize: floor,
      lines: maxLines,
      lineHeight: leading,
      score: -1,
    });
  return candidates;
}
/** Protect the measured value as a single typographic unit. Markup and
 * destinations remain intact and nothing is inserted into the source text. */
export function keepUnits(html: string) {
  if (!/\d/.test(html) || /<(?:math|code|img)\b/.test(html)) return html;
  return html.replace(/<[^>]+>|[^<]+/g, (part) =>
    part.startsWith("<")
      ? part
      : part.replace(
          /[+\-−]?\d(?:[\d,.]{0,13}\d)?[ \u00a0]?(?:%포인트|%p|%|℃|°C|(?:천만|백만|억|만|천|조)\s*원|원|시간|분기|개월|회|명|톤|개|건|ms|kWh|mm|km\/h|km|kg|GB|MB)/giu,
          (m) => '<span class="v4-quantity">' + m + "</span>",
        ),
  );
}
export function focalMarkup(html: string, t: TypographyPlan) {
  const title = t.role === "title";
  const css =
    "--display-size:" +
    t.fontSize +
    "px;--display-width:" +
    t.width +
    "px;--display-weight:" +
    t.weight +
    ";--display-leading:" +
    t.lineHeight;
  return (
    '<div class="' +
    (title ? "hero" : "v4-poster prose") +
    '" data-focal="' +
    t.role +
    (t.display ? '" data-modular-display="true' : "") +
    '" style="' +
    css +
    '">' +
    keepUnits(html) +
    "</div>"
  );
}

/** Inspect visible peers outside the focal block. A number and its unit are
 * one focus even when the Markdown wraps them in different inline elements. */
function companionSize(area: Element, focal: HTMLElement) {
  const doc = area.ownerDocument;
  const walker = doc.createTreeWalker(area, NodeFilter.SHOW_TEXT);
  let max = 0;
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const peer = n.parentElement;
    if (!peer || !n.nodeValue?.trim() || focal.contains(n) || !peer.getClientRects().length)
      continue;
    const css = doc.defaultView!.getComputedStyle(peer);
    if (css.visibility !== "hidden" && css.opacity !== "0")
      max = Math.max(max, parseFloat(css.fontSize) || 0);
  }
  return max;
}

/**
 * Fit a single, already licensed focus in the actual slide. The trial owns
 * the full composition including context, subtitles and other reservations.
 * Discrete search keeps the last passing and first failing steps adjacent.
 */
export function fitDisplay(
  html: string,
  role: TypographyPlan["role"],
  d: Design,
  s: AchmageSettings,
  test: (markup: string, plan: TypographyPlan) => HTMLElement | undefined,
  companion = 0,
): { markup: string; plan: TypographyPlan; measured: number } | undefined {
  if (!automatic(s) || /(?:data-font-lock|data-size-lock|contenteditable|<style\b|font-size\s*:)/iu.test(html))
    return;
  const title = role === "title";
  if (!title && role !== displayRole(plain(html))) return;
  const ratio = TYPOGRAPHIC_SCALES[s.typographicScale]?.ratio ?? 1.2;
  const scale = typeScale(d.base, ratio);
  const { q, base } = scale;
  const minimum = Math.max(scale.size(4), Math.round(companion * ratio));
  const lineHeight = title ? 1.09 : role === "number" ? 1.08 : 1.18;
  const weight = title ? 790 : role === "number" ? 860 : 800;
  const sizes: { step: number; px: number }[] = [];
  // A single line cannot be taller than the entire content frame. Include
  // the first step past it to make the rejection measurable in the player.
  const last = Math.ceil(q * Math.log(Math.max(1, d.height / (lineHeight * base))) / Math.log(ratio)) + 1;
  for (let n = 4 * q; n <= last; n++) {
    const step = n / q, px = scale.size(step);
    if (px >= minimum && px !== sizes.at(-1)?.px) sizes.push({ step, px });
  }

  let measured = 0, current = -1, peerFloor = minimum;
  function probe(index: number) {
    const { step, px } = sizes[index];
    const details: NonNullable<TypographyPlan["display"]> = {
      source: "modular", base, ratio, step, q, font: d.font,
      lineStarts: [], area: [d.width, d.height], minimum,
      nextSize: sizes[index + 1]?.px,
    };
    const plan: TypographyPlan = {
      role, fontSize: px, weight, lineHeight, width: d.width, lines: 1, display: details,
    };
    const markup = focalMarkup(html, plan);
    current = index;
    measured++;
    const focal = test(markup, plan);
    if (!focal) return;
    const child = focal.firstElementChild ?? focal;
    const style = focal.ownerDocument.defaultView!.getComputedStyle(child);
    if (Math.abs(parseFloat(style.fontSize) - px) > 0.01 ||
        child.scrollHeight > child.clientHeight + 1) return;
    const lines = titleLines(focal, plan, details.lineStarts);
    if (!lines || lines !== details.lineStarts.length || (role === "number" && lines !== 1)) return;
    const area = focal.closest(".area");
    if (area) {
      const box = area.getBoundingClientRect();
      details.area = [box.width, box.height];
      peerFloor = Math.max(minimum, Math.round(companionSize(area, focal) * ratio));
    }
    details.minimum = peerFloor;
    details.font = style.fontFamily;
    plan.lines = lines;
    return { markup, plan };
  }

  let lo = 0, hi = sizes.length - 1;
  let best: ReturnType<typeof probe>;
  while (lo <= hi) {
    const mid = (lo + hi) >>> 1;
    const candidate = probe(mid);
    if (candidate) {
      best = candidate;
      lo = mid + 1;
    } else {
      hi = mid - 1;
    }
  }
  if (!best) return;
  // Leave the trial surface on the exact winning markup. This also detects
  // a late font change that invalidates the previously accepted break.
  if (current !== hi) {
    const restored = probe(hi);
    if (!restored || restored.plan.lines !== best.plan.lines ||
        restored.plan.display!.lineStarts.join() !== best.plan.display!.lineStarts.join()) return;
    best = restored;
  }
  if (best.plan.fontSize < peerFloor) return;
  return { ...best, measured };
}
