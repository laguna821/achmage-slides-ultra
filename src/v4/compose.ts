import {hierarchy} from "../v5/hierarchy";
import {rowsAtFloor} from "../v5/measure";
import { stable } from "./reading";
import { measurementSession } from "./measurement";
import { summaryRow } from "../v3/profile";
import { distribute, separateNotes, type Variant } from "./distribution";
import { type Block, plain, escape } from "../v2/source";
import { type FigureBook } from "../v2/edits";
import { chart, diagrams } from "../v2/figures";
import { type DiagramSpec } from "../v2/atlas";
import type { Design } from "../v2/presets";
import type { Policy } from "../v3/planner";
import type { Representation } from "../v3/representation";
import { prepareCharts } from "../v3/panels";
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

// A row label or a pair of numbers alone is not an axis. Use the name
// already present in the source only if all observations identify a unique
// series. Empty units in a table borrow the literal unit in the sentence.
function namedSeries(t: Table | undefined, mark: Mark) {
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

export function comparisonFigure(
  spec: DiagramSpec,
  id: string,
  metric = "비교",
) {
  if (spec.family !== "bar" || !spec.values) return "";
  if (!spec.values.length)
    return (
      '<figure class="relation-figure v4-values">' +
      spec.labels
        .map((t) => "<div><strong>" + escape(t) + "</strong></div>")
        .join("") +
      "</figure>"
    );
  if (spec.values.length !== spec.labels.length) return "";
  const raw = spec.values;
  const rows = spec.labels.map((s, i) => [s, raw[i]]);
  const graph = summaryRow(rows)
    ? ""
    : chart(
        ["항목", metric],
        rows.map((r) => r.map(escape)),
        id,
      );
  if (graph) return graph;
  // Identical dimensions are required by the detector. For unsupported
  // measures use a labelled pair, without inventing a numeric scale.
  return (
    '<figure class="relation-figure v4-values">' +
    spec.labels
      .map(
        (s, i) =>
          "<div><span>" +
          escape(s) +
          "</span><strong>" +
          escape(raw[i]) +
          "</strong></div>",
      )
      .join("") +
    "</figure>"
  );
}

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
  const entry = await draft.add(mark.spec, c.heading, mark.source, c.page);
  if (entry.hidden) return;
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
  const visual = image.replace(
    "<figure ",
    '<figure data-figure="' +
      entry.key +
      '" ' +
      (auto ? 'data-auto="' + entry.original.family + '" ' : ""),
  );
  const rowId = c.blockId(run.tableAt);
  const charts =
    table && c.charts && c.choices.get(table)?.mode === "paired"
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
          '<div class="' + (emphasis?.focus===i?"v5-anchor ":"") +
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
    ? '<div class="v4-notes">' + tail.map(keepUnits).join("") + "</div>"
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
    keepChart ||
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
        ? '<div class="v4-data">' +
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

export async function mixedPlan(c: Condition) {
  const windows = collect(c);
  if (!windows?.length) return;
  type Prepared = NonNullable<Awaited<ReturnType<typeof prepare>>>;
  type Attempt = { p: Prepared; v: Variant; ceiling: number; key: string };
  const choices: Attempt[] = [];
  const d = c.design;
  const search: Search = {
    measures: c.measures ?? measurementSession(d.font),
    pictures: new Map(),
  };
  let considered = 0;
  const reference = Math.max(...windows.map((w) => w.end));
  const suffix = windows.some((w) => w.end !== reference)
    ? c.continuation(reference)
    : 0;
  // Reserve ends before cutting the search to eight trials. One long
  // interval can have more alternatives than the entire DOM budget.
  const ends = new Set<number>();
  const tasks = new Set<string>();
  const front = windows.filter((w) => {
    if (ends.has(w.end)) return false;
    ends.add(w.end);
    return true;
  });
  // One next-page measurement per competing boundary. These probes consume
  // the same DOM budget as this page. No speculative editor entry is saved.
  const probes = new Map<number,NonNullable<ReturnType<NonNullable<Condition["probe"]>>>>();
  if(front.length>1 && c.probe) {
    for (const w of front) {
      if (probes.size>=2) break;
      const proof=c.probe(w.end);
      if (proof) probes.set(w.end,proof);
    }
  }
  function remaining(end:number) {
    const follow=probes.get(end);
    if(!follow) return c.continuation(end);
    const unused=Math.max(0,.48-follow.height/c.available);
    return follow.fit ? 125 + Math.round(60*unused) + c.continuation(follow.end)
      : c.continuation(end) + 125;
  }
  const distinct = windows.filter((w) => {
    const id = w.chart!.index + "/" + w.chart!.id;
    if (tasks.has(id)) return false;
    tasks.add(id);
    return true;
  });
  for (const window of [...new Set([...front, ...distinct, ...windows])].slice(
    0,
    8,
  )) {
    const p = await prepare(
      c,
      window,
      Math.floor(64 / Math.min(8, windows.length)),
      search,
    );
    if (!p) continue;
    considered += p.count;
    const pressure = remaining(window.end) - suffix;
    for (const v of p.shortlist) {
      const key = JSON.stringify([
        p.mark.id,
        window.end,
        v.frame,
        v.size,
        v.share,
        v.extra,
      ]);
      choices.push({
        p,
        v,
        key,
        ceiling: v.score + p.mark.benefit * 8 - pressure,
      });
    }
  }
  const hasPatch = choices.some((o) => o.p.pinned);
  const ranked = choices
    .filter((o) => !hasPatch || o.p.pinned)
    .sort(
      (a, b) =>
        b.ceiling - a.ceiling ||
        b.p.run.end - a.p.run.end ||
        stable(a.key, b.key),
    );
  // Reserve a seat for each distinct task and each page end. A surplus of
  // one shape must not exhaust the measurement budget before its rival.
  const seen = new Set<Prepared>();
  const initial = ranked.filter((o) => {
    if (seen.has(o.p)) return false;
    seen.add(o.p);
    return true;
  });
  const sampled = new Set<string>();
  const shortlist = [...new Set([...initial, ...ranked])].slice(0, 8-probes.size);
  const rejected: string[] = [];
  let measured = probes.size;
  let best: (Attempt & { markup: string; score: number }) | undefined;
  for (const attempt of shortlist) {
    const family = attempt.p.mark.spec.family;
    if (best && best.score >= attempt.ceiling && sampled.has(family)) continue;
    sampled.add(family);
    const { v, p } = attempt;
    const { table } = p.run;
    // An isolated FigureBook trial is accepted only after its source range wins.
    const markup = p.build(v);
    measured++;
    if (!c.trial(markup)) {
      rejected.push(v.frame + " " + v.size + "px · 공간 또는 최소 글자 크기");
      continue;
    }
    const copyEl = c.area.querySelector<HTMLElement>(".v4-copy")!;
    const fill =
      Array.from(copyEl.querySelectorAll("p")).reduce(
        (a, p) => a + p.getBoundingClientRect().height,
        0,
      ) / Math.max(1, copyEl.clientHeight);
    let penalty = 65 * Math.max(0, 0.48 - fill, fill - 0.89);
    if (table) {
      // Use the already validated layout. Wrapped cells, notes and labels can
      // change how much of the board is lost to a single empty rectangle.
      const board = copyEl.parentElement!;
      const grid = board.querySelector<HTMLElement>(".v4-data table")!;
      const figure = board.querySelector<HTMLElement>(".v4-plot>figure")!;
      const slack = (el: HTMLElement, target: number) =>
        Math.max(0, el.parentElement!.clientHeight * target - el.clientHeight) *
        el.clientWidth;
      // Leave ordinary breathing room alone so that small differences in
      // wrapping don't trigger more layout trials. Beyond a tenth of the
      // board, charge the same excess cost as the capacity model.
      const vacant = slack(grid, 1) + slack(figure, 0.5);
      const fraction = vacant / (board.clientHeight * board.clientWidth);
      penalty += 500 * Math.max(0, fraction - 0.1);
    }

    const score = attempt.ceiling - Math.round(penalty);
    if (!best || best.score < score) best = { ...attempt, markup, score };
  }
  if (!best) return;
  const { p, v, markup } = best;
  // Restore the winning geometry before the caller reads sizes/commits.
  if (!c.trial(markup)) return;
  return {
    ...v,
    markup,
    score: best.score,
    book: p.draft,
    through: p.run.end - 1,
    considered,
    measured,
    rejected,
    proof: {
      from: p.run.first,
      to: p.run.end,
      figure: p.mark.index,
      ends: [...new Set(initial.map((o) => o.p.run.end))].sort((a, b) => a - b),
      alternatives: [...new Set(initial.map((o) => o.p.mark.spec.family))],
      chosen: p.mark.spec.family,
      repeated: !!p.mark.repeated,
      measured: Array.from(sampled),
      continuation: windows.length > 1 ? remaining(p.run.end) : 0,
      probes: [...probes.values()],
    },
    reason: [
      p.mark.reason,
      v.reason,
      v.extra ? p.why : "",
      "기준 " + v.size + "px",
      v.display?"원문 강조 "+v.display+"px":"",
      c.auto && p.run.table
        ? "원표 " + (v.cell??gridRoles(d.base, v.size).cell) + "px"
        : "",
      initial.length > 1 ? "표현·경계 " + initial.length + "개 비교" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
