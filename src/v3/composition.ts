import { boundaryMatches } from "../textBoundary";
import type { Block } from "../v2/source";
import type { Density, SemanticNode } from "./semantic";

export type Shape = "chain" | "fork" | "merge" | "decision" | "dialogue";
export type Cue =
  | "question"
  | "contrast"
  | "conclusion"
  | "period"
  | "caution"
  | "measurement";
export type Observation = {
  cue?: Cue;
  shape?: Shape;
  orientation?: "vertical" | "horizontal";
  axis?: Axis;
};
interface Axis {
  indices: number[];
  values: number[];
  unit: string;
  focus: number;
  purpose: "benchmark" | "period";
}

type Table = Extract<Block, { kind: "table" }>;

// Labels are matched as complete fields. Neither the ordinal nor the document
// title participate in eligibility. Values are retained as the original HTML.
const labels = [
  /^(?:기준(?:값|치|선)?|이전|전년|기존|시작|baseline|before|previous)$/i,
  /^(?:(?:현재|실적|측정|관측|실제)(?:값|치)?|금년|올해|지금|actual|now|after|current|observed)$/i,
  /^(?:(?:연말|최종|당초|연간)?목표(?:값|치)?|계획|target|goal|planned)$/i,
];
const numeric =
  /^([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%|％|[a-zA-Zµμ℃°가-힣㎥㎡²³]+(?:\/[a-zA-Z가-힣]+)?)?$/u;
const year = /^(?:19|20|21)\d\d(?:년|년도)?$/;
function axisFor(b: Table, plain: (v: string) => string): Axis | undefined {
  if (b.rows.length !== 1 || b.head.length !== b.rows[0].length) return;
  const fields = b.head.map((v) => plain(v).replace(/\s+/g, ""));
  const indices = labels.map((rx) =>
    fields.reduce<number[]>((a, s, j) => (rx.test(s) ? a.concat(j) : a), []),
  );
  if (indices.some((x) => x.length > 1)) return;
  const focus = indices[1][0];
  const explicit = indices.flat();
  const periods = fields.flatMap((s, i) => (year.test(s) ? [i] : []));
  const period =
    explicit.length === 0 &&
    periods.length >= 2 &&
    periods.every(
      (v, i) =>
        i === 0 ||
        Number.parseInt(fields[v]) > Number.parseInt(fields[periods[i - 1]]),
    );
  if (!period && (focus === undefined || explicit.length < 2)) return;
  const ids = period ? periods : explicit;
  const parsed = ids.map((i) => numeric.exec(plain(b.rows[0][i]).trim()));
  if (!parsed.every((m) => m && m[2] && m[2] === parsed[0]?.[2])) return;
  const values = parsed.map((m) => Number(m![1].replaceAll(",", "")));
  if (
    values.some(
      (x) => !Number.isFinite(x) || Math.abs(x) > Number.MAX_SAFE_INTEGER,
    )
  )
    return;
  return {
    indices: ids,
    values,
    unit: parsed[0]![2],
    focus: period ? ids[ids.length - 1] : focus,
    purpose: period ? "period" : "benchmark",
  };
}

export function observe(
  b: Block,
  plain: (v: string) => string,
): Observation | undefined {
  if (b.kind === "table") {
    const axis = axisFor(b, plain);
    return axis ? { axis } : undefined;
  }
  if (b.kind === "code" && /^(?:mermaid|pele)$/.test(b.lang)) {
    const src = b.text.replace(/^\s*%%.*$/gm, "").trim();
    if (/^sequenceDiagram\b/i.test(src))
      return { shape: "dialogue", orientation: "horizontal" };
    const m = /^(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)\b/i.exec(src);
    if (!m) return;
    const orientation = /LR|RL/i.test(m[1]) ? "horizontal" : "vertical";
    // Only rank shapes for simple, explicit edges. The diagram renderer is
    // still responsible for parsing the complete code, including labels.
    const graph = src.slice(m[0].length);
    if (/[\w-]\s*\{[^{}\n]+\}/u.test(graph))
      return { shape: "decision", orientation };
    const links = graph.replace(/\[[^\]\n]*\]|\([^)\n]*\)|\|[^|\n]*\|/g, "");
    const incoming = new Map<string, Set<string>>(),
      outgoing = new Map<string, Set<string>>();
    for (const line of links.split(/[;\n]/)) {
      const tokens = line.trim().split(/\s*-->\s*/);
      if (tokens.length < 2) continue;
      if (tokens.some((t) => !/^[\w가-힣-]+$/.test(t))) return;
      for (let n = 1; n < tokens.length; n++) {
        const a = tokens[n - 1],
          c = tokens[n];
        if (!outgoing.has(a)) outgoing.set(a, new Set());
        if (!incoming.has(c)) incoming.set(c, new Set());
        outgoing.get(a)!.add(c);
        incoming.get(c)!.add(a);
      }
    }
    if (!outgoing.size) return;
    const fan = [...outgoing.values()].some((s) => s.size > 1);
    const join = [...incoming.values()].some((s) => s.size > 1);
    return { shape: join ? "merge" : fan ? "fork" : "chain", orientation };
  }
  if (b.kind !== "flow" || !/^<p[ >]/.test(b.html)) return;
  const t = plain(b.html).trim();
  if (/(?:[?？]|까|는가|인가|나요|을지)[.。\s]*$/u.test(t))
    return { cue: "question" };
  if (
    /^(?:반면|대조적으로|이에 비해|그러나|한편|in contrast\b|whereas\b|however\b)/i.test(
      t,
    )
  )
    return { cue: "contrast" };
  if (
    /^(?:따라서|결론|결국|요컨대|종합하면|그러므로|therefore\b|in conclusion\b)/i.test(
      t,
    )
  )
    return { cue: "conclusion" };
  if (/^(?:만약|다만|단,|주의|예외|조건|가정|if\b|unless\b|caution\b)/i.test(t))
    return { cue: "caution" };
  if (/^(?:19|20|21)\d\d(?:년|\b)/.test(t)) return { cue: "period" };
  if (/\d\s*(?:%|원|백만원|명|개|톤|건|일|시간|분|℃|NTU|[µμ]S\/cm)/u.test(t))
    return { cue: "measurement" };
}

export const shapeText: Record<Shape, string> = {
  chain: "단일 경로",
  fork: "갈라지는 경로",
  merge: "합류하는 경로",
  dialogue: "주체 간 메시지",
  decision: "명시된 판단 분기",
};
export function discourse(
  nodes: SemanticNode[],
  html: string[],
  plain: (v: string) => string,
) {
  if (nodes.length !== html.length || nodes.length < 2 || nodes.length > 4)
    return;
  // A rhetorical cue can span an entire essay. Keep long passages on the
  // sentence planner even at small font sizes where the DOM still fits.
  const passage = html.map(plain).join(" ");
  if (
    passage.length > 400 ||
    (passage.match(/[.!?…。！？]+[”’"')」』\]]*(?:\s+|$)/gu)?.length ?? 0) > 10
  )
    return;
  const cues = nodes.map((n) => n.observation?.cue);
  const last = cues.length - 1;
  let kind = "",
    rule = "";
  if (
    cues.every((v) => v === "period") &&
    html.every(
      (s, i) =>
        i === 0 ||
        Number(plain(s).slice(0, 4)) > Number(plain(html[i - 1]).slice(0, 4)),
    )
  ) {
    kind = "years";
    rule = "오름차순으로 명시된 연도";
  } else if (cues[0] === "question") {
    kind = "inquiry";
    rule = "첫 문단의 직접 질문과 후속 원문";
  } else if (cues[1] === "contrast" && cues[0] !== "caution") {
    kind = "versus";
    rule = "둘째 문단의 명시적인 대조 표현";
  } else if (cues[last] === "conclusion") {
    kind = "verdict";
    rule = "마지막 문단의 명시적인 결론 표현";
  } else if (cues[last] === "caution") {
    kind = "exception";
    rule = "마지막 문단에 붙은 조건 또는 예외";
  }
  if (!kind) return;
  const wrap = (s: string) => "<div>" + s + "</div>";
  const pieces =
    kind === "years"
      ? html
      : kind === "verdict" || kind === "exception"
        ? [html.slice(0, -1).join(""), html[last]]
        : [html[0], html.slice(1).join("")];
  return {
    rule,
    html:
      '<article data-grammar="' +
      kind +
      '" class="discourse ' +
      kind +
      '">' +
      pieces.map(wrap).join("") +
      "</article>",
  };
}

// This path is deliberately limited to plain text. Inline markup, links,
// escaped delimiters, repeated keys and mismatched columns keep the list.
export function alignedFields(items: string[], esc: (s: string) => string) {
  if (
    items.length < 2 ||
    items.length > 10 ||
    items.some((s) => /[<>&\n]/.test(s))
  )
    return;
  const fields = items.map((item) => item.trim().split(/(?=[·;])/));
  if (
    fields[0].length < 3 ||
    fields[0].length > 5 ||
    fields.some((a) => a.length !== fields[0].length || !a[0].trim())
  )
    return;
  const keys = fields.map((a) =>
    a
      .slice(1)
      .map((s) => /^[·;]\s*([^:：·;]{1,24})[:：]\s*\S/.exec(s)?.[1].trim()),
  );
  if (
    keys[0].some((k, i) => !k || !keys.every((row) => row[i] === k)) ||
    new Set(keys[0]).size !== keys[0].length
  )
    return;
  const rows = fields
    .map(
      (row) =>
        '<div role="listitem">' +
        row
          .map((s, i) =>
            i === 0 ? "<b>" + esc(s) + "</b>" : "<span>" + esc(s) + "</span>",
          )
          .join("") +
        "</div>",
    )
    .join("");
  return {
    rule: "모든 항목에 반복된 필드 " + keys[0].join(" · "),
    html:
      '<div data-grammar="field-matrix" class="field-matrix" role="list" style="--fields:' +
      keys[0].length +
      '">' +
      rows +
      "</div>",
  };
}

// A percentage is not a common scale for amounts or percentages above 100.
// Count independent evidence only when the prose quotes both measured values.
export function percentAxis(axis: Axis | undefined): boolean {
  return (
    !!axis &&
    /^[%％]$/.test(axis.unit) &&
    axis.values.every((v) => v >= 0 && v <= 100)
  );
}
export function compareInProse(axis: Axis | undefined, paragraphs: string[]) {
  if (
    !axis ||
    !percentAxis(axis) ||
    axis.purpose !== "benchmark" ||
    axis.values.length !== 3
  )
    return false;
  const observations = new Set(
    paragraphs.flatMap((text) =>
      Array.from(
        boundaryMatches(text, /(\d+(?:\.\d+)?)\s*[%％](?![pP])/gu, left => !/[\d,.+-]$/.test(left)),
        (m) => Number(m[1]),
      ),
    ),
  );
  const [before, current] = axis.values;
  return (
    before !== current && observations.has(before) && observations.has(current)
  );
}
export function metricTable(
  b: Table,
  id: string,
  axis: Axis | undefined,
  draw: boolean,
) {
  const weights = b.head.map((s, i) =>
    Math.min(
      14,
      Math.max(
        5,
        s.replace(/<[^>]+>/g, "").length,
        b.rows[0][i].replace(/<[^>]+>/g, "").length,
      ),
    ),
  );
  const sum = weights.reduce((n, v) => n + v, 0);
  const cols = weights
    .map((v) => '<col style="width:' + (100 * v) / sum + '%">')
    .join("");
  const header = b.head
    .map(
      (s, i) =>
        '<th scope="col"' +
        (axis?.focus === i ? ' class="actual"' : "") +
        ">" +
        s +
        "</th>",
    )
    .join("");
  const row = b.rows[0]
    .map((s, i) => {
      if (!axis || !axis.indices.includes(i)) return "<td>" + s + "</td>";
      const bounded = percentAxis(axis);
      const lo = bounded ? 0 : Math.min(...axis.values),
        hi = bounded ? 100 : Math.max(...axis.values);
      const mark = axis.values[axis.indices.indexOf(i)];
      // Share either a percentage scale or the observed extent. No direction
      // of improvement or interpolation between actuals and targets.
      const x = hi > lo ? 4 + (92 * (mark - lo)) / (hi - lo) : 50;
      return (
        '<td class="observed' +
        (axis.focus === i ? " actual" : "") +
        '">' +
        s +
        (draw && hi > lo
          ? '<span aria-hidden="true" class="extent" style="--point:' +
            x.toFixed(3) +
            '%"></span>'
          : "") +
        "</td>"
      );
    })
    .join("");
  return (
    '<table data-panel="0" class="source-band"><colgroup>' +
    cols +
    "</colgroup><thead><tr>" +
    header +
    '</tr></thead><tbody><tr tabindex="0" data-row="' +
    id +
    '-0">' +
    row +
    "</tr></tbody></table>"
  );
}

export type Arrangement =
  | "strip"
  | "parallel"
  | "rail"
  | "exchange"
  | "checkpoint"
  | "benchmark"
  | "period"
  | "focus"
  | "ledger";
export function arrangements(
  observation: Observation | undefined,
  axis: Axis | undefined,
  mode: Density,
  alternate: boolean,
) {
  const shape = observation?.shape;
  const wide = observation?.orientation === "horizontal";
  const candidates: { name: Arrangement; score: number; figure: boolean }[] =
    [];
  function add(name: Arrangement, preference: number, figure = false) {
    if (candidates.some((c) => c.name === name)) return;
    candidates.push({
      name,
      score: preference + (figure && mode === "dense" ? 150 : 0),
      figure,
    });
  }
  if (shape && mode !== "sparse") {
    if (wide && shape === "chain") add("strip", 96, true);
    if (wide && shape === "merge") add("parallel", 95, true);
    if (!wide) add("rail", shape === "decision" ? 56 : 96, true);
    if (shape === "dialogue") add("exchange", 55, true);
    if (wide && shape !== "dialogue") add("parallel", 81, true);
    if (!wide && shape === "decision") add("checkpoint", 94);
    if (shape === "dialogue") add("ledger", 94);
  }
  if (axis) add(axis.purpose, 78);
  add("focus", 51);
  candidates.sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1));
  if (alternate && candidates.length > 1) candidates.push(candidates.shift()!);
  return candidates;
}
export function panel(
  name: Arrangement,
  parts: string[],
  table: string,
  caption: string,
  figure: string,
) {
  const last = parts.length - 1;
  const note = '<div class="measure-note">' + parts[last] + "</div>";
  const lead = '<div class="opening">' + parts[0] + "</div>";
  const body =
    parts.length > 2
      ? '<div class="support">' + parts.slice(1, last).join("") + "</div>"
      : "";
  const graph = figure
    ? '<div class="graphic">' + caption + figure + "</div>"
    : "";
  let cells = "";
  if (name === "strip" || name === "checkpoint")
    cells = lead + (body || "") + note + table + graph;
  else if (name === "parallel" || name === "exchange")
    cells =
      '<div class="narrative">' + lead + body + note + "</div>" + table + graph;
  else if (name === "rail")
    cells =
      '<div class="narrative">' + lead + body + note + "</div>" + table + graph;
  else if (name === "ledger" || name === "focus")
    cells = lead + '<div class="narrative">' + body + note + "</div>" + table;
  else
    cells = '<div class="narrative">' + lead + body + "</div>" + note + table;
  return (
    '<article class="composition ' +
    name +
    (body ? "" : " short") +
    '" data-grammar="' +
    name +
    '">' +
    cells +
    "</article>"
  );
}

export function validGeometry(area: HTMLElement) {
  for (const parent of Array.from(
    area.querySelectorAll(
      ".composition,.discourse,.field-matrix,.comparison-notes",
    ),
  )) {
    const boxes = Array.from(parent.children, (el) =>
      el.getBoundingClientRect(),
    );
    for (const [i, b] of boxes.entries()) {
      if (b.width < 1 || b.height < 1) return false;
      for (const a of boxes.slice(0, i)) {
        if (
          Math.min(b.right, a.right) - Math.max(b.left, a.left) > 0.6 &&
          Math.min(b.bottom, a.bottom) - Math.max(b.top, a.top) > 0.6
        )
          return false;
      }
    }
  }
  return true;
}

// Consecutive heading-list pairs remain independent. Only visible repetition
// and the actual first item determine whether comparison is appropriate.
export function parallelNotes(blocks: Block[], at: number, density: Density) {
  const pairs: { html: string; count: number; asks: boolean }[] = [];
  const first = blocks[at];
  if (first.kind !== "flow" || first.node?.role !== "heading") return [];
  for (let i = at; i < Math.min(at + 24, blocks.length - 1); i += 2) {
    const h = blocks[i],
      b = blocks[i + 1];
    if (
      h.kind !== "flow" ||
      h.node?.role !== "heading" ||
      h.html.slice(0, 3) !== first.html.slice(0, 3) ||
      b.kind !== "list" ||
      b.start !== null ||
      b.branches ||
      b.items.length < 2 ||
      b.items.length > 6 ||
      b.items.some((v) => /<(?:a |img|svg|table|ul|ol|pre)/.test(v))
    )
      break;
    const asks = /(?:[?？]|까|나요|는가|인가)[.。\s]*(?:<\/[^>]+>)*$/u.test(
      b.items[0],
    );
    if (
      pairs.length &&
      (pairs[0].asks !== asks || pairs[0].count !== b.items.length)
    )
      break;
    const top = asks ? '<div class="prompt">' + b.items[0] + "</div>" : "";
    const rest = b.items
      .slice(asks ? 1 : 0)
      .map((v) => "<li>" + v + "</li>")
      .join("");
    pairs.push({
      html:
        '<div class="note-unit">' +
        h.html +
        top +
        "<ul>" +
        rest +
        "</ul></div>",
      count: b.items.length,
      asks,
    });
  }
  if (pairs.length < 2) return [];
  const name = pairs[0].asks ? "question-set" : "peer-set";
  const max = density === "dense" ? 4 : 3;
  return Array.from({ length: max - 1 }, (_, i) => max - i)
    .filter((n) => n <= pairs.length)
    .sort(
      (a, b) => Number(pairs.length - a === 1) - Number(pairs.length - b === 1),
    )
    .map((count) => ({
      count,
      rule:
        (pairs[0].asks ? "질문으로 시작하는 " : "") +
        "같은 수준의 소제목과 " +
        pairs[0].count +
        "개 항목씩 · " +
        count +
        "묶음",
      html:
        '<article class="comparison-notes ' +
        name +
        '" data-grammar="' +
        name +
        '" style="--peers:' +
        count +
        '">' +
        pairs
          .slice(0, count)
          .map((v) => v.html)
          .join("") +
        "</article>",
    }));
}

// Keep totals tied to the exact source cells. Do not compute missing totals
// or format a supplied value anew, even for a syntactically numeric column.
export function totalBand(b: Table, plain: (v: string) => string) {
  const last = b.rows[b.rows.length - 1];
  if (
    !last ||
    b.rows.length < 3 ||
    b.rows.length > 10 ||
    b.head.length < 3 ||
    b.head.length > 7 ||
    !/^(?:합계|계|총계|전체|total|sum)$/i.test(plain(last[0]))
  )
    return "";
  if (
    !last.slice(1).every((v) => numeric.test(plain(v))) ||
    b.rows.some((row) => row.length !== b.head.length)
  )
    return "";
  return (
    "원표의 " +
    plain(last[0]) +
    " 행 · " +
    b.head.slice(1).map(plain).join(" · ")
  );
}

// An overview is a navigation aid. It contains only headings and actual
// source keys. A dot denotes a source row, never a measured quantity.
export function tableGuide(
  b: Table,
  plain: (s: string) => string,
  esc: (s: string) => string,
) {
  if (b.rows.length < 5 || b.rows.length > 2000 || b.head.length > 20) return;
  const headers = b.head.map(plain);
  const col = headers.findIndex((v) =>
    /^(?:연도|년|월|분기|시점|회차|month|year|quarter|period)$/i.test(v),
  );
  const dimension = headers.findIndex((v) =>
    /^(?:구역|지점|지역|부서|부문|구분|기관|유형|항목|시설|장소|팀|region|group|category|location|team|site)$/i.test(
      v,
    ),
  );
  const names = headers.findIndex((v) =>
    /^(?:사업명?|항목명?|품목명?|제품명?|기관명?|과제명?|프로젝트명?|이름|name|project|item|program)$/i.test(
      v,
    ),
  );
  const keys = (i: number) => [
    ...new Set(b.rows.map((r) => plain(r[i] ?? "").trim()).filter(Boolean)),
  ];
  const labels =
    '<div class="guide-keys">' +
    headers.map((v) => "<span>" + esc(v) + "</span>").join("") +
    "</div>";
  if (col >= 0 && dimension >= 0) {
    const cols = keys(col),
      rows = keys(dimension);
    if (
      cols.length < 2 ||
      cols.length > 10 ||
      rows.length < 2 ||
      rows.length > 12 ||
      b.rows.some((r) => !plain(r[dimension] ?? "") || !plain(r[col] ?? ""))
    )
      return;
    const counts = rows.map(() => cols.map(() => 0));
    for (const r of b.rows)
      counts[rows.indexOf(plain(r[dimension]))][cols.indexOf(plain(r[col]))]++;
    if (counts.some((row) => row.some((v) => v > 6))) return;
    const lines = rows
      .map(
        (r, i) =>
          "<b>" +
          esc(r) +
          "</b>" +
          counts[i]
            .map(
              (v) =>
                '<span class="markers" aria-label="' +
                v +
                '행">' +
                "<i></i>".repeat(v) +
                "</span>",
            )
            .join(""),
      )
      .join("");
    return {
      rule: "원표 행 위치 · " + headers[dimension] + " × " + headers[col],
      html:
        '<div class="atlas-guide" data-grammar="coverage">' +
        labels +
        '<div class="coverage-wrap"><div class="coverage" style="--periods:' +
        cols.length +
        '"><b>' +
        esc(headers[dimension]) +
        "</b>" +
        cols.map((c) => "<b>" + esc(c) + "</b>").join("") +
        lines +
        "</div><small>● = 원표 한 행</small></div></div>",
    };
  }
  if (names < 0 || b.rows.length > 28) return;
  const items = keys(names);
  if (items.length < 4 || items.some((v) => v.length > 27)) return;
  return {
    rule: "원표의 " + headers[names] + " 및 열 제목",
    html:
      '<div class="atlas-guide" data-grammar="directory">' +
      labels +
      '<div class="guide-items">' +
      items.map((v) => "<span>" + esc(v) + "</span>").join("") +
      "</div></div>",
  };
}
