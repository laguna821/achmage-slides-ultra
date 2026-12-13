import { summaryRow } from "../v3/profile";
import { distribute, separateNotes, type Variant } from "./distribution";
import { relations, type RelationEvidence } from "./evidence";
import { type Block, plain, escape } from "../v2/source";
import { type FigureBook } from "../v2/edits";
import { chart, diagrams } from "../v2/figures";
import { diagramFrom, type DiagramSpec } from "../v2/atlas";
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
    : chart(["항목", metric], rows.map((r) => r.map(escape)), id);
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

function firstFact(items: RelationEvidence[]) {
  return items.find((e) => e.status === "confirmed" && e.spec);
}
function collect(c: Condition) {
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
        if (marks.length) break;
        marks.push({
          index: j,
          source: b.html,
          spec: pick.spec,
          reason: pick.reason,
        });
      }
      run.parts.push(b.html);
    } else if (
      b.kind === "table" &&
      !run.table &&
      b.rows.length >= 1 &&
      b.rows.length <= 14 &&
      b.head.length >= 2 &&
      b.head.length <= 9 &&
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
      input[j + 1]?.kind !== "code"
    )
      break;
  }
  if (!run.parts.length) return;
  run.chart = marks[0];
  const first = c.blocks[c.start];
  if (!run.chart && c.diagrams && run.parts.length > 1) {
    // Explicit discourse markers may cross paragraphs, but not tables.
    const batches = run.table
      ? [run.parts.slice(0, run.before), run.parts.slice(run.before)]
      : [run.parts];
    for (const [n, batch] of batches.entries()) {
      if (batch.length < 2 || batch.some((p) => /<(?:code|a)\b/.test(p)))
        continue;
      // Keep a local decision (including refusals) authoritative. The only
      // extra facts available here are spans that truly cross a boundary.
      const raw = batch.map((t) => plain(t).replace(/[\n\r]/g, " ")).join("\n");
      const e = firstFact(
        relations(raw).filter((r) => raw.slice(r.start, r.end).includes("\n")),
      );
      const spec = diagramFrom(e);
      if (!e || !spec || (spec.family === "bar" && !c.charts)) continue;
      const at = raw.substring(0, e.start).split("\n").length - 1;
      run.chart = {
        index: (n ? run.tableAt + 1 : run.first) + at,
        spec,
        source: raw.slice(e.start, e.end),
        reason: e.rule,
      };
      break;
    }
  }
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
      (c.choices.get(first)?.spec && c.choices.get(input[run.end])?.spec))
  )
    return;
  if (!run.chart) return;
  if (!run.table) {
    // A paragraph diagram can share its context, but must not turn all
    // remaining prose into an arbitrary number of newspaper columns.
    if (run.chart.index - run.first >= 3) return;
    const maxEnd = Math.min(run.end, run.first + 3, run.chart.index + 2);
    if (maxEnd < run.end && run.chart.spec.family !== "mermaid") {
      if (!marks.length) return;
      run.parts = run.parts.slice(0, maxEnd - run.first);
      run.end = maxEnd;
    }
  }
  return run;
}

function record(b: Table, id: string, tag: string) {
  const widths = b.head.map((h, j) =>
    Math.min(
      22,
      Math.max(4, plain(h).length, ...b.rows.map((r) => plain(r[j]).length)),
    ),
  );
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
    b.head.map((x) => '<th scope="col">' + x + "</th>").join("") +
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
                "<td" + (numeric[j] ? ' class="num"' : "") + ">" + x + "</td>",
            )
            .join("") +
          "</tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}

export function verifiedGrid(area: HTMLElement) {
  const board = area.querySelector<HTMLElement>(".v4-board,.v4-story");
  if (!board) return true;
  const bounds = area.getBoundingClientRect(),
    win = area.ownerDocument.defaultView!;
  for (const el of [
    board,
    ...Array.from(
      board.querySelectorAll<HTMLElement>(
        ":scope>*,.v4-copy>*,.v4-notes>*,.v4-plot,p,table,figure,td,th",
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
  for (const t of Array.from(
    board.querySelectorAll<SVGTextElement>("svg text"),
  )) {
    const ctm = t.getScreenCTM();
    if (
      !ctm ||
      parseFloat(win.getComputedStyle(t).fontSize) * Math.hypot(ctm.c, ctm.d) <
        15.95
    )
      return false;
  }
  return true;
}

export async function mixedPlan(c: Condition) {
  const run = collect(c);
  if (!run?.chart) return;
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
      const pics = diagrams(
        entry.source,
        id,
        d.font,
        d.base,
        d.width,
        c.available,
      );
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
    aggregates && !charts?.entry.visual?.patch.kind && !charts?.entry.visual?.patch.channels
      ? ""
      : (charts?.candidates[0] ?? "");
  const keepChart =
    !!charts &&
    !charts.entry.hidden &&
    Object.keys(draft.options(charts.entry.key)).some((k) => k !== "hidden");
  const src = table ? record(table, rowId, charts?.tag ?? "") : "";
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
  const { shortlist, count } = distribute({
    width: d.width,
    height: c.available - (c.hasHeader ? 134 : 0),
    base: d.base,
    auto: c.auto,
    sizes,
    hero: first.map(c.width),
    notes: tail.map(c.width),
    graphic,
    rows: table?.rows.length ?? 0,
    columns:
      table?.head.map((t, j) =>
        Math.min(
          22,
          Math.max(
            4,
            plain(t).length,
            ...table.rows.map((r) => plain(r[j]).length),
          ),
        ),
      ) ?? [],
    bonus:
      !!table &&
      table.rows.length <= 7 &&
      table.head.length <= 5 &&
      !!extra &&
      !vertical,
    required: keepChart,
  });
  const rejected: string[] = [];
  let best: (Variant & { markup: string }) | undefined;
  let measured = 0;
  const copy =
    '<div class="v4-copy">' +
    first
      .map(
        (p) =>
          '<div class="' +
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
  const tab = src ? '<div class="v4-data">' + src + "</div>" : "";
  const label = tail.length
    ? '<div class="v4-notes">' + tail.map(keepUnits).join("") + "</div>"
    : "";
  const plot = '<div class="v4-plot">' + visual + "</div>";
  for (const v of shortlist) {
    // Actual ink balance can only deduct points. A lower-scoring
    // alternative cannot beat a validated result above this bound.
    if (best && best.score >= v.score) break;
    measured++;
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
      (roles ? " sized" : "") +
      '" style="' +
      (roles
        ? "--reading-body:" +
          roles.body +
          "px;--reading-cell:" +
          roles.cell +
          "px;"
        : "") +
      "--copy:" +
      v.size +
      "px;--table-track:" +
      v.share +
      "fr;--story-track:" +
      (100 - v.share) +
      'fr">' +
      body +
      "</article>";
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
    const score =
      v.score - Math.round(65 * Math.max(0, 0.48 - fill, fill - 0.89));
    if (!best || best.score < score) best = { ...v, markup, score };
  }
  if (!best) return;
  return {
    ...best,
    book: draft,
    through: run.end - 1,
    measured,
    considered: count,
    rejected,
    reason: [
      mark.reason,
      best.reason,
      best.extra ? charts?.why[0] : "",
      "기준 " + best.size + "px",
      c.auto && table ? "표 " + gridRoles(d.base, best.size).cell + "px" : "",
    ]
      .filter(Boolean)
      .join(" · "),
  };
}
