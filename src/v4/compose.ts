import {hierarchy} from "../v5/hierarchy";
import { chooseComposition, chooseFrontier } from "../v6/composition";
import type { FrontierArm, SourceOption } from "../v6/frontier";
import {rowsAtFloor} from "../v5/measure";
import { stable } from "./reading";
import { measurementSession } from "./measurement";
import { distribute, separateNotes, type Variant } from "./distribution";
import { type Block, plain } from "../v2/source";
import { type FigureBook } from "../v2/edits";
import { diagrams } from "../v2/figures";
import { type DiagramSpec } from "../v2/atlas";
import type { Design } from "../v2/presets";
import type { Policy } from "../v3/planner";
import type { Representation } from "../v3/representation";
import { comparisonFigure, prepareCharts } from "../v3/panels";
import { keepUnits, bodyMinimum, gridRoles } from "./typography";

type Table = Extract<Block, { kind: "table" }>;
type Mark = {
  index: number;
  source: string;
  spec: DiagramSpec;
  reason: string;
  benefit: number;
  id: string;
  requiredEnd: number;
  repeated?: boolean;
  approved?: boolean;
};
type Run = {
  first: number;
  end: number;
  parts: string[];
  chart?: Mark;
  table?: Table;
  tableAt: number;
  before: number;
};
type Condition = {
  arm?: FrontierArm;
  trialSuffix?: (html: string) => boolean;
  source?: (limit: number, release?: number, table?: { index: number; tag: string }, from?: number) =>
    SourceOption[];
  boards?: boolean;
  previous?: import("../v3/planner").LayoutPlan;
  blocks: Block[];
  start: number;
  width: (html: string) => number;
  choices: Map<Block, Representation>;
  measures?: ReturnType<typeof measurementSession>;
  policy: Policy;
  diagrams: boolean;
  charts: boolean;
  design: Design;
  heading: string;
  page: number;
  blockId: (n: number) => string;
  book: FigureBook;
  available: number;
  hasHeader: boolean;
  area: HTMLElement;
  trial: (html: string) => boolean;
  auto: boolean;
  continuation: (end: number) => number;
  probe?: (end: number) => { start: number; end: number; fit: boolean; height: number } | undefined;
};

// A unit column is an explicit assertion even when the numeric cell has
// no suffix. Missing or conflicting declarations block a cross-source join.
export function unitsAgree(t: {head:string[]; rows:string[][]}, rows:number[], units:(string|undefined)[]) {
  const columns=t.head.flatMap((h,i)=>/^(?:units?|unit of measure(?:ment)?|단위|측정\s*단위)$/iu.test(plain(h).trim())?[i]:[]);
  if(!columns.length)return true;
  if(columns.length!==1||units.length!==rows.length)return false;
  return rows.every((row,i)=>!!units[i]&&plain(t.rows[row]?.[columns[0]]??"").trim()===units[i]);
}

// A row label or a pair of numbers alone is not an axis. Use the name
// already present in the source only if all observations identify a unique
// series. Empty units in a table borrow the literal unit in the sentence.
export function namedSeries(t: Table | undefined, mark: Pick<Mark, "spec">) {
  const { labels, values } = mark.spec;
  if (
    !t ||
    !values ||
    values.length < 2 ||
    labels.length !== values.length ||
    new Set(labels).size !== labels.length
  )
    return;
  const key = (s: string) => plain(s).replace(/\s+/g, "");
  const keys = t.rows.map((r) => key(r[0]));
  if (new Set(keys).size !== keys.length) return;
  const rows = labels.map((label) => keys.indexOf(key(label)));
  if (rows.some((i) => i < 0)) return;
  const number = (v: string) =>
    /^([+-]?\d+(?:\.\d+)?)([^\d\s]*)$/u.exec(
      key(v).replace(/(?<=\d),(?=\d{3}(?:,|\D|$))/g, ""),
    );
  if(!unitsAgree(t,rows,values.map(v=>number(v)?.[2])))return;
  const subject = mark.spec.measure;
  if (!subject) return;
  const matches = t.head.slice(1).filter((raw, j) => {
    if (plain(raw).trim() !== subject) return false;
    return rows.every((index, i) => {
      const cell = number(t.rows[index][j + 1]),
        source = number(values[i]);
      return (
        cell &&
        source &&
        cell[1] === source[1] &&
        (!cell[2] || cell[2] === source[2])
      );
    });
  });
  if (matches.length === 1) return matches[0];
}

export { comparisonFigure };

export function collect(c: Condition) {
  const input = c.blocks;
  const run: Run = {
    first: c.start,
    end: c.start,
    parts: [],
    tableAt: -1,
    before: 0,
  };
  const marks: Mark[] = [];
  for (let j = c.start; j < Math.min(input.length, c.start + 12); j++) {
    const b = input[j];
    if (
      b.kind === "flow" &&
      !b.superseded &&
      /^<p[ >]/.test(b.html) &&
      !/<(?:img|math|video|audio)\b/.test(b.html)
    ) {
      const pick = c.choices.get(b);
      if (pick?.spec) {
        // An authored fence is represented by its mark, never in the prose
        // array. No other mark may claim the range containing that fence.
        if (marks.some((m) => m.spec.family === "mermaid")) break;
        if (
          marks.length &&
          !marks.some((mark) => mark.requiredEnd > j) &&
          !run.table &&
          !input.slice(j + 1, j + 5).some((b) => b.kind === "table")
        )
          break;
        if (pick.options?.length) {
          for (const o of pick.options)
            marks.push({
              index: j,
              source: o.fact.through ? input.slice(j, j+1+o.fact.through).map(p=>p.kind==="flow"?p.html:"").join("") : b.html,
              spec: o.spec,
              reason: o.reason,
              id: o.id,
              benefit: o.benefit,
              approved: o.approved,
              repeated: o.repeated,
              requiredEnd: j + 1 + (o.fact.through ?? 0),
            });
        } else
          marks.push({
            index: j,
            source: b.html,
            spec: pick.spec,
            reason: pick.reason,
            benefit: 25,
            id: String(j),
            requiredEnd: j + 1,
          });
      }
      run.parts.push(b.html);
    } else if (
      b.kind === "table" &&
      !b.restricted && !b.superseded &&
      !run.table &&
      b.rows.length >= 1 &&
      b.rows.length <= (c.auto?rowsAtFloor(c.available):14) &&
      b.head.length >= 2 &&
      b.head.length <= (c.auto?16:9) &&
      b.rows.every((r) => r.length === b.head.length)
    ) {
      run.table = b;
      run.tableAt = j;
      run.before = run.parts.length;
    } else if (b.kind === "code" && /^(?:mermaid|pele)$/.test(b.lang)) {
      if (marks.length) break;
      marks.push({
        index: j,
        source: b.text,
        spec: { family: "mermaid", code: b.text, labels: [] },
        reason: "명시적으로 작성한 도식",
        benefit: 1000,
        id: String(j),
        requiredEnd: j + 1,
      });
      run.end = j + 1;
      if (run.table || input[j + 1]?.kind !== "table") break;
      continue;
    } else break;
    run.end = j + 1;
    // A following paragraph can be a caption. Never absorb a new essay just
    // because it is next to a table.
    if (
      run.table &&
      run.parts.length - run.before >= 2 &&
      !marks.some((mark) => mark.requiredEnd > run.end) &&
      input[j + 1]?.kind !== "code"
    )
      break;
  }
  if (!run.parts.length) return;

  const first = c.blocks[c.start];
  // Only the source graph can authorize a relation. Never reparse a stripped
  // HTML string here: it loses task state, quotation scope and source ranges.
  const runs: Run[] = [];
  for (const mark of marks) {
    // A distinct reading task outranks an exact tabular repeat even if
    // the adjacent paragraph is the only one carrying a table reference.
    if (
      mark.repeated &&
      marks.some((other) => !other.repeated) &&
      mark.benefit < 1000
    )
      mark.benefit = Math.min(mark.benefit, 6);
    // Competing illustrations may be equally well formed. Prefer the one
    // whose independent labels are actually named in the adjacent evidence.
    if (run.table && !mark.repeated && mark.benefit < 1000) {
      const cells = run.table.rows.flat().map(plain);
      const grounded = new Set(mark.spec.labels.filter(label =>
        label.trim().length >= 2 && cells.some(cell => cell.includes(label))));
      if (grounded.size > 1) mark.benefit += Math.min(3, grounded.size) * 16;
    }
    const base = eligible({ ...run, chart: mark });
    if (!base || base.end < mark.requiredEnd) continue;
    runs.push(base);
    // A paragraph after a table may also introduce the next board. Retain
    // every complete evidence interval and never detach an explicit fence.
    if (base.table && mark.spec.family !== "mermaid") {
      const lower = Math.max(
        mark.requiredEnd,
        base.tableAt + 1,
        base.first + 2,
      );
      for (let end = base.end - 1; end >= lower; end--) {
        runs.push({
          ...base,
          end,
          parts: base.parts.slice(0, end - base.first - 1),
        });
      }
    }
  }
  // Each board has one prose figure slot. A shorter window can leave a
  // second approved paragraph for the next board or its standalone slide.
  const required = marks.filter((mark) => mark.approved);
  return runs.filter((window) => !required.some((mark) =>
    mark !== window.chart && mark.index < window.end,
  )).sort(
    (a, b) =>
      b.end - a.end ||
      b.chart!.benefit - a.chart!.benefit ||
      a.chart!.index - b.chart!.index ||
      stable(a.chart!.id, b.chart!.id),
  );
  function eligible(run: Run) {
    if (
      run.chart &&
      run.table?.node?.observation?.axis &&
      run.before >= 2 &&
      run.before <= 4 &&
      run.chart.index > run.tableAt &&
      run.parts.length === run.before + 1
    ) {
      // Existing precision comparison templates retain their axis and cross-document proofs.
      if (
        run.chart.spec.family === "flowchart" ||
        (run.chart.spec.family === "mermaid" &&
          run.chart.spec.code &&
          run.chart.index === run.tableAt + 2)
      )
        return;
    }
    if (run.table && !run.chart) return;
    if (
      !run.table &&
      (run.parts.length < 2 ||
        !run.chart ||
        first.kind === "code" ||
        (run.chart.requiredEnd === run.chart.index + 1 &&
          c.choices.get(first)?.spec && c.choices.get(input[run.end])?.spec))
    )
      return;
    if (!run.chart) return;
    if (!run.table) {
      // A paragraph diagram can share its context, but must not turn all
      // remaining prose into an arbitrary number of newspaper columns.
      if (run.chart.index - run.first >= 3) return;
      const contextEnd = Math.min(run.first + 3, run.chart.index + 2);
      const maxEnd = Math.min(run.end, Math.max(run.chart.requiredEnd, contextEnd));
      if (maxEnd < run.end && run.chart.spec.family !== "mermaid") {
        if (!marks.length) return;
        run.parts = run.parts.slice(0, maxEnd - run.first);
        run.end = maxEnd;
      }
    }
    return run;
  }
}

export function record(b: Table, id: string, tag: string, widths: number[]) {
  const numeric = b.head.map((_, j) =>
    b.rows.every((r) =>
      /^[+−-]?(?:[\d,.]+)(?:[ \u00a0]?(?:%|원|만원|억원|건|명|회|개|톤|분|시간|점|kg|mm|km))?$/i.test(
        plain(r[j]),
      ),
    ),
  );
  const total = widths.reduce((a, b) => a + b, 0);
  return (
    "<table" +
    tag +
    ' data-panel="0"><colgroup>' +
    widths
      .map((w) => '<col style="width:' + ((100 * w) / total).toFixed(3) + '%">')
      .join("") +
    "</colgroup><thead><tr>" +
    b.head
      .map(
        (x, j) =>
          '<th scope="col"' +
          (numeric[j] ? ' class="num"' : "") +
          ">" +
          keepUnits(x) +
          "</th>",
      )
      .join("") +
    "</tr></thead><tbody>" +
    b.rows
      .map(
        (r, i) =>
          '<tr tabindex="0" data-row="' +
          id +
          "-" +
          i +
          '">' +
          r
            .map(
              (x, j) =>
                "<td" +
                (numeric[j] ? ' class="num"' : "") +
                ">" +
                keepUnits(x) +
                "</td>",
            )
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}

export function verifiedGrid(area: HTMLElement) {
  const board = area.querySelector<HTMLElement>(".v4-board,.v4-story,.v4-source");
  if (!board) return true;
  const bounds = area.getBoundingClientRect(),
    win = area.ownerDocument.defaultView!;
  for (const el of [
    board,
    ...Array.from(
      board.querySelectorAll<HTMLElement>(
        ":scope>*,.v4-cell,.v4-cell li,.v4-copy>*,.v4-notes>*,.v4-plot,p,table,figure,td,th",
      ),
    ),
  ]) {
    const r = el.getBoundingClientRect();
    if (
      r.width < 1 ||
      r.height < 1 ||
      r.left < bounds.left - 1 ||
      r.right > bounds.right + 1 ||
      r.top < bounds.top - 1 ||
      r.bottom > bounds.bottom + 1 ||
      el.scrollWidth > el.clientWidth + 1 ||
      el.scrollHeight > el.clientHeight + 2
    )
      return false;
  }
  const plot = board.querySelector<HTMLElement>(".v4-plot");
  if (plot) {
    const box = plot.getBoundingClientRect();
    for (const el of Array.from(plot.querySelectorAll("figure,figure>svg"))) {
      const r = el.getBoundingClientRect();
      if (
        r.width < 20 ||
        r.height < 24 ||
        r.left < box.left - 1 ||
        r.right > box.right + 1 ||
        r.top < box.top - 1 ||
        r.bottom > box.bottom + 1
      )
        return false;
    }
  }
  const children = [...Array.from(board.children)].map((item) =>
    item.getBoundingClientRect(),
  );
  if (
    children.some((r, i) =>
      children
        .slice(i + 1)
        .some(
          (b) =>
            Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1 &&
            Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1,
        ),
    )
  )
    return false;
  // Inspect rendered label positions in the same coordinate system as
  // the viewport. A local font size alone ignores the SVG viewBox scale.
  for (const svg of Array.from(board.querySelectorAll("svg"))) {
    const frame = svg.getBoundingClientRect();
    const labels: DOMRect[] = [];
    for (const t of Array.from(
      svg.querySelectorAll<SVGTextContentElement>("text,tspan"),
    )) {
      if (t.ownerSVGElement !== svg || !t.textContent?.trim()) continue;
      const style = win.getComputedStyle(t);
      if (style.display === "none" || style.visibility === "hidden") continue;
      const ctm = t.getScreenCTM();
      if (!ctm || parseFloat(style.fontSize) * Math.hypot(ctm.c, ctm.d) < 15.95)
        return false;
      const r = t.getBoundingClientRect();
      if (
        r.left < frame.left - 1 ||
        r.right > frame.right + 1 ||
        r.top < frame.top - 1 ||
        r.bottom > frame.bottom + 1
      )
        return false;
      // A tspan is part of its parent label, not a separate overlapping label.
      if (t.localName === "text" && r.width && r.height) labels.push(r);
    }
    labels.sort((a, b) => a.left - b.left);
    for (let i = 0; i < labels.length; i++) {
      const a = labels[i];
      for (
        let j = i + 1;
        j < labels.length && labels[j].left < a.right - 1;
        j++
      ) {
        const b = labels[j];
        if (Math.min(a.bottom, b.bottom) > Math.max(a.top, b.top) + 1)
          return false;
      }
    }
  }
  return true;
}

type Search = {
  measures: ReturnType<typeof measurementSession>;
  pictures: Map<Mark, ReturnType<typeof diagrams>>;
  marks: Mark[];
};
async function prepare(c: Condition, run: Run, limit: number, search: Search) {
  if (!run.chart) return;
  const { table, chart: mark, parts } = run;
  const draft = c.book.trial(),
    d = c.design,
    id = c.blockId(mark.index);
  // A prologue has its own reading order. Do not spend a table, a diagram
  // and its caption's space trying to squeeze in a preceding essay as a label.
  if (table && mark.index > run.first && mark.index < run.tableAt) {
    const min = c.auto ? bodyMinimum(d.base) : d.base;
    const lead = parts.slice(0, mark.index - run.first);
    const ink = lead.reduce(
      (sum, p) =>
        sum + Math.ceil((c.width(p) * min) / (d.base * d.width)) * min * 1.4,
      0,
    );
    if (ink > (c.available - (c.hasHeader ? 134 : 0)) / 3) return;
  }
  // A hidden sibling still owns its ordinal and its undo handle. Speculative
  // alternatives stay isolated, including other projections of the same fact.
  let entry: Awaited<ReturnType<FigureBook["add"]>> | undefined;
  for (const sibling of search.marks) {
    if (sibling.index >= run.end || sibling.requiredEnd > run.end) continue;
    const fork = draft.trial();
    const candidate = await fork.add(sibling.spec, c.heading, sibling.source, c.page);
    if (sibling === mark) {
      if (candidate.hidden) return;
      entry = candidate;
    } else if (!candidate.hidden) {
      if (Object.keys(fork.options(candidate.key)).some(k => k !== "hidden")) return;
      continue;
    }
    draft.accept(fork);
  }
  if (!entry) return;
  let image = "";
  let graphic = {
    width: Math.max(360, d.base * 16),
    height: Math.max(150, d.base * entry.current.labels.length * 2),
  };
  if (entry.current.family === "bar" && !entry.custom)
    image = comparisonFigure(entry.current, id, namedSeries(table, mark));
  else
    try {
      const pics =
        search.pictures.get(mark) ??
        diagrams(entry.source, id, d.font, d.base, d.width, c.available);
      search.pictures.set(mark, pics);
      if (pics.length === 1) {
        image = pics[0].html;
        graphic = pics[0].minimum;
      }
    } catch {
      return;
    }
  if (!image) return;
  const auto = entry.original.family !== "mermaid";
  const owner = (index: number) => c.arm ? ' data-read-index="' + index + '"' : "";
  const indices = c.blocks.slice(run.first, run.end).flatMap((b, i) =>
    b.kind === "flow" ? [run.first + i] : []);
  const visual = image.replace(
    "<figure ",
    '<figure' + (auto ? "" : owner(mark.index)) + ' data-figure="' +
      entry.key +
      '" ' +
      (auto ? 'data-auto="' + entry.original.family + '" ' : ""),
  );
  const rowId = c.blockId(run.tableAt);
  const charts =
    table && !table.restricted && !table.superseded && c.charts && c.choices.get(table)?.mode === "paired"
      ? await prepareCharts(
          table,
          rowId,
          draft,
          c.heading,
          c.page,
          c.policy.density,
        )
      : undefined;
  const aggregates =
    charts?.summary ||
    table?.head.some((v) =>
      /(?:합계|총계|소계|총액|누계|^전체$|\b(?:sub)?total\b)/i.test(plain(v)),
    );
  const extra =
    aggregates &&
    !charts?.entry.visual?.patch.kind &&
    !charts?.entry.visual?.patch.channels
      ? ""
      : (charts?.candidates[0] ?? "");
  const keepChart =
    !!charts &&
    !charts.entry.hidden &&
    Object.keys(draft.options(charts.entry.key)).some((k) => k !== "hidden");
  const vertical =
    entry.current.direction === "TD" ||
    entry.current.family === "mindmap" ||
    /^(?:flowchart|graph)\s+(?:TD|TB)/i.test(entry.source);
  const sizes = c.auto
    ? [
        ...new Set([
          d.base,
          Math.max(bodyMinimum(d.base), Math.round(d.base * 1.16)),
          bodyMinimum(d.base),
        ]),
      ]
    : [d.base];
  const first = table && run.before ? parts.slice(0, run.before) : parts;
  const tail = table && run.before ? parts.slice(run.before) : [];
  const emphasis=c.auto&&!entry.custom?hierarchy(first,mark.spec,c.width,mark.index-run.first):undefined;
  const { shortlist, count } = distribute(
    {
      hierarchy:emphasis,
      width: d.width,
      height: c.available - (c.hasHeader ? 134 : 0),
      base: d.base,
      auto: c.auto,
      sizes,
      hero: first.map(c.width),
      notes: tail.map(c.width),
      graphic,
      rows: table?.rows.length ?? 0,
      content: {
        font: d.font,
        hero: first,
        notes: tail,
        table,
        figure: image,
        extra,
        energy: d.energy,
        scaleBars:
          !!table && c.auto && entry.current.family === "bar" && !entry.custom,
      },
      columns: [],
      bonus:
        !!table &&
        table.rows.length <= 7 &&
        table.head.length <= 5 &&
        !!extra &&
        !mark.repeated &&
        !vertical,
      required: keepChart,
    },
    limit,
    search.measures,
  );
  const copy =
    '<div class="v4-copy">' +
    first
      .map(
        (p,i) =>
          '<div' + owner(indices[i]) + ' class="' + (emphasis?.focus===i?"v5-anchor ":"") +
          (c.width(p) < d.width * 0.81
            ? "summary"
            : c.width(p) > d.width * 2
              ? "detail"
              : "") +
          '">' +
          keepUnits(p) +
          "</div>",
      )
      .join("") +
    "</div>";
  const label = tail.length
    ? '<div class="v4-notes">' + tail.map((p, i) =>
      keepUnits(p).replace(/^<p(?=[ >])/, "<p" + owner(indices[first.length + i]))).join("") + "</div>"
    : "";
  const plot =
    (table && c.auto && entry.current.family === "bar" && !entry.custom
      ? '<div class="v4-plot v4-bars" style="--bars:' +
        entry.current.labels.length +
        '">'
      : '<div class="v4-plot">') +
    visual +
    "</div>";
  const pinned =
    keepChart || !!charts?.entry.hidden ||
    Object.keys(draft.options(entry.key)).some((k) => k !== "hidden");
  return {
    count,
    shortlist,
    run,
    mark,
    pinned,
    draft,
    why: charts?.why[0],
    build(v: Variant) {
      const tab = table
        ? '<div' + owner(run.tableAt) + ' class="v4-data">' +
          record(table, rowId, charts?.tag ?? "", v.columns) +
          "</div>"
        : "";
      const separate = separateNotes(v.frame);
      const body =
        (table && run.before === 0 ? tab + copy : copy + tab) +
        (separate ? label : "") +
        '<div class="v4-media">' +
        (separate ? "" : label) +
        plot +
        "</div>" +
        (v.extra ? '<div class="v4-aux">' + extra + "</div>" : "");
      const roles = c.auto ? gridRoles(d.base, v.size) : undefined;
      const markup =
        '<article data-grammar="evidence-' +
        v.frame +
        '" class="v4-board ' +
        v.frame +
        (v.extra ? " with-chart" : "") +
        (roles ? " sized" : "") + (v.display?" v5-hierarchy":"") +
        '" style="' +
        (roles
          ? "--reading-body:" +
            roles.body +
            "px;--reading-cell:" +
            (v.cell??roles.cell) +
            "px;"
          : "") +
        (v.display?"--focus-size:"+v.display+"px;":"") +
        "--copy:" +
        v.size +
        "px;--table-track:" +
        v.share +
        "fr;--story-track:" +
        (100 - v.share) +
        'fr">' +
        body +
        "</article>";
      return markup;
    },
  };
}

// A numerical lookup can own its original row handles without a chart.
// Protect an established comparison axis and any user-selected encoding.
async function lookupAlternative(c: Condition) {
  const { start, blocks } = c;
  if (!c.source || !c.charts || blocks.length - start < 4) return;
  for (let index = start; index < Math.min(blocks.length, start + 12); index++) {
    const b = blocks[index];
    if (b.media?.length || b.kind === "code" || c.choices.get(b)?.spec) return;
    if (b.kind !== "table") continue;
    if (index === start || b.restricted || b.superseded || b.node?.observation?.axis ||
        c.choices.get(b)?.mode !== "paired" || b.rows.length > rowsAtFloor(c.available)) return;
    const draft = c.book.trial();
    const charts = await prepareCharts(b, c.blockId(index), draft, c.heading, c.page, c.policy.density);
    if (charts && Object.keys(draft.options(charts.entry.key)).some(k => k !== "hidden")) return;
    return { index, draft, tag: charts?.tag ?? "" };
  }
}

export async function mixedPlan(c: Condition) {
  const windows = c.boards === false ? [] : collect(c) ?? [];
  const search: Search = {
    measures: c.measures ?? measurementSession(c.design.font),
    pictures: new Map(),
    marks: [...new Set(windows.map(w => w.chart!))].sort((a,b) => a.index - b.index),
  };
  const ends = new Set<number>();
  const tasks = new Set<string>();
  const front = windows.filter(w => {
    if (ends.has(w.end)) return false;
    ends.add(w.end);
    return true;
  });
  const distinct = windows.filter(w => {
    const id = w.chart!.index + "/" + w.chart!.id;
    if (tasks.has(id)) return false;
    tasks.add(id);
    return true;
  });
  // Only a complete, automatically repeated comparison can release its
  // source table to the text compositor. Other reading goals stay attached.
  const repeated = !!c.source && windows.length > 0 && windows.every(w =>
    !!w.table && w.chart?.repeated && !w.chart.approved && w.chart.spec.family !== "mermaid");
  const pool = [...new Set([...front, ...distinct, ...windows])].slice(0, 8);
  const capacity = c.arm === "D" && c.source && c.blocks.length - c.start >= 3 ? 44 : 64;
  const budget = repeated ? (c.arm ? Math.floor(capacity * .6) : 40) : capacity;
  let considered = 0;
  const prepared = [];
  for (const window of pool) {
    const p = await prepare(c, window, Math.floor(budget / pool.length), search);
    if (!p) continue;
    considered += p.count;
    prepared.push(p);
  }
  const pinned = prepared.some(p => p.pinned);
  const allow = repeated && !pinned && prepared.length === windows.length
    ? Math.max(...ends) : undefined;
  const lookup = !windows.length ? await lookupAlternative(c) : undefined;
  const generated = c.source?.(capacity - considered, allow, lookup) ?? [];
  considered += generated.length;
  const source = allow === undefined ? generated : generated.filter(o => o.end >= allow);
  const boards = prepared.filter(p => !pinned || p.pinned).flatMap(p =>
    p.shortlist.map(v => ({
      kind: "board" as const,
      key: JSON.stringify([p.mark.id, p.run.end, v.frame, v.size, v.share, v.extra]),
      grammar: "evidence-" + v.frame,
      shape: v.frame,
      family: p.mark.spec.family,
      end: p.run.end,
      floor: v.size <= bodyMinimum(c.design.base),
      size: v.size,
      ...(c.arm ? {
        tracks: Object.values(v.geometry),
        cellSize: v.cell,
        repeated: p.mark.repeated && !p.pinned && !p.mark.approved,
      } : {}),
      priority: v.score + p.mark.benefit * 8,
      build: () => p.build(v),
      p, v,
    })),
  );
  const winner = c.arm
    ? chooseFrontier(c, c.arm, [...boards, ...source], considered,
      c.source ? (from, limit) => c.source!(limit, undefined, undefined, from) : undefined)
    : chooseComposition(c, [...boards, ...source]);
  if (!winner) return considered ? { kind: "failed" as const, considered, measured: 0, rejected: [] } : undefined;
  if ("considered" in winner) considered = winner.considered;
  if (winner.failed) return { ...winner, kind: "failed" as const, considered };
  const { option, markup, measured, rejected, sampled, probes, continuation } = winner;
  const shared = { markup, considered, measured, rejected, through: option.end - 1, size: option.size,
    frontier: "frontier" in winner ? winner.frontier : undefined };
  if (option.kind === "source") {
    const label = !c.arm || c.policy.density === "dense" ? "고밀도" : c.policy.density === "sparse" ? "저밀도" : "자동 밀도";
    const reason = label + " · 원문 " + option.units + "개 구간 · " + option.rows + "행 · 본문 " + option.size + "px" +
      (option.cellSize ? " · 원표 " + option.cellSize + "px" : "") +
      (allow !== undefined ? " · 원표와 중복된 자동 도식 생략" : "");
    const book = lookup && option.end > lookup.index ? lookup.draft : undefined;
    return { ...shared, kind: option.kind, reason, book };
  }
  const { p, v } = option;
  return {
    ...shared,
    kind: option.kind,
    book: p.draft,
    proof: {
      from: p.run.first,
      to: p.run.end,
      figure: p.mark.index,
      ends: [...new Set(boards.map(o => o.end))].sort((a, b) => a - b),
      alternatives: [...new Set(boards.map(o => o.family))],
      chosen: p.mark.spec.family,
      repeated: !!p.mark.repeated,
      measured: sampled,
      continuation,
      probes,
    },
    reason: [
      p.mark.reason,
      v.reason,
      v.extra ? p.why : "",
      "기준 " + v.size + "px",
      v.display ? "원문 강조 " + v.display + "px" : "",
      c.auto && p.run.table
        ? "원표 " + (v.cell ?? gridRoles(c.design.base, v.size).cell) + "px"
        : "",
      prepared.length > 1 ? "표현·경계 " + prepared.length + "개 비교" : "",
    ].filter(Boolean).join(" · "),
  };
}
