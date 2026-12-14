import { summaryRow } from "../v3/profile";
import { validLabel, type DiagramSpec } from "../v2/atlas";
import type { Group } from "../v2/source";
export interface TableWitness {
  /** Local column and row permutation in a content-addressed table. */
  hash: string;
  column: number;
  rows: number[];
}
const value =
  /^([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*([\p{L}%]{1,10})$/u;
const id =
  /(?:번호|코드|순위|학번|연도|등수|순번|^id$|code|year|rank|index|identifier)/iu;
const modifiers =
  /근사|이상|이하|초과|미만|약\s*\d|전후|가량|쯤|잘못|오류|정정|누락|오타|오차범위|실수로|추산|오른|내렸|늘었|줄었|높았|낮았|증가|감소|차이|대비|비해|이전|반대로|대신|무관|전망|다르|서로\s*바|[~±≈<>/]|[−–—﹣－＋]\s*\d/iu;
const numbers = /[+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/gu;
const quotePattern = (s: string) => s.replace(/[.*+?^{}$()|[\]\\]/gu, "\\$&");

// Require one grammatical role and the same intervening phrase for every
// label. One adjacent value or equal numbers are never sufficient.
function role(text: string) {
  const part = text
    .trim()
    .replace(/(?:은|는)$/u, "#topic")
    .replace(/(?:이|가)$/u, "#subject");
  if (/^(?:#topic|#subject|에서|에는|에|[:：])$/u.test(part)) return part;
  if (/^[\p{L} ]{1,26}#(?:topic|subject)$/u.test(part)) return part;
}
function completed(endpoint: string, last: boolean) {
  const ending = endpoint
    .trim()
    .replace(/[.。!]$/u, "")
    .replace(/[,，]$/u, "")
    .trim();
  if (!ending) return true;
  if (!last)
    return /^(?:이?었|였|이)?(?:고|며)$|^(?:이|가|을|를|으로|로)\s+\p{L}{1,9}[고며]$/u.test(
      ending,
    );
  return /^(?:이다|다|입니다|이?었다|였다|이?었습니다|였습니다|이었어요|였어요|(?:이|가|을|를|으로|로)\s+\p{L}{1,10}(?:다|요))$/u.test(
    ending,
  );
}

/** Exact, complete join between one sentence and one adjacent column.
 * Position is retained both ways. Never round, convert units, infer a
 * missing cell or pick a column by position. */
export function alignedColumn(
  text: string,
  head: string[],
  rows: string[][],
  hash: string,
) {
  if (
    rows.length < 2 ||
    rows.length > 7 ||
    head.length < 2 ||
    head.length > 16 ||
    rows.some((row) => row.length !== head.length) ||
    text.length > 720 ||
    modifiers.test(text)
  )
    return;
  const labels = rows.map((row) => row[0].trim());
  if (
    new Set(labels).size !== rows.length ||
    summaryRow(rows) ||
    labels.some((k) => !validLabel(k) || !/\p{L}/u.test(k))
  )
    return;
  const observed = Array.from(text.matchAll(numbers));
  if (observed.length !== rows.length) return;
  const positions = labels
    .map((key, index) => {
      const literal = new RegExp(
        "(?:^|[\\s,，])(" + quotePattern(key) + ")(?=\\s|[은는이가에:：의])",
        "gu",
      );
      const hits = Array.from(text.matchAll(literal));
      return {
        index,
        key,
        start:
          hits.length === 1
            ? hits[0].index + hits[0][0].length - key.length
            : -1,
      };
    })
    .sort((a, b) => a.start - b.start);
  if (positions[0].start < 0) return;
  const keys = positions.map((p) => p.key);
  const roles = positions.map((p, i) =>
    role(text.slice(p.start + p.key.length, observed[i].index)),
  );
  if (!roles[0] || !roles.every((r) => r === roles[0])) return;
  const found: Array<{ spec: DiagramSpec; witness: TableWitness }> = [];
  for (let column = 1; column < head.length; column++) {
    const header = head[column].trim();
    if (!header || id.test(header)) continue;
    const values = positions.map((p) => rows[p.index][column].trim());
    const readings = values.map((v) => value.exec(v));
    if (!readings.every((r) => r && r[2] === readings[0]?.[2])) continue;
    if (
      !observed.every((match, i) => {
        if (
          match[0] !== readings[i]![1] ||
          !text.startsWith(values[i], match.index)
        )
          return false;
        const end = match.index + values[i].length,
          next = positions[i + 1]?.start ?? text.length;
        return (
          end <= next &&
          completed(text.slice(end, next), i === positions.length - 1)
        );
      })
    )
      continue;
    found.push({
      spec: {
        family: "bar",
        labels: keys,
        values,
        ...(text.includes(header) ? { measure: header } : {}),
      },
      witness: { hash, column, rows: positions.map((p) => p.index) },
    });
  }
  if (found.length === 1) return found[0];
}

// The graph can finish binding after a nearby table has been parsed. Link
// only an existing complete comparison and one exact column. The table is
// corroboration, never a source of missing numbers, labels, or assertions.
export function bindTableWitnesses(g: Group) {
  for (const [i, b] of g.blocks.entries()) {
    const sem = b.semantics;
    if (!sem?.graph || sem.graph.callout || sem.graph.unavailable) continue;
    for (const f of sem.relations) {
      if (
        f.status !== "confirmed" ||
        f.kind !== "comparison" ||
        f.witness ||
        f.partition ||
        f.labels.length !== f.observations?.length ||
        f.labels.length < 2 ||
        f.labels.length > 7
      )
        continue;
      const tables = [
        g.blocks[i - 1],
        g.blocks[i + 1 + (f.through ?? 0)],
      ].filter((t) => t?.kind === "table");
      if (tables.length !== 1) continue;
      const t = tables[0];
      if (
        !t.node ||
        !t.semantics ||
        t.rows.length !== f.labels.length ||
        t.head.length > 16
      )
        continue;
      const rows = [t.head, ...t.rows].map((r) => r.map(() => ""));
      for (const s of t.semantics.spans) {
        if (
          s.kind !== "cell" ||
          s.row === undefined ||
          s.column === undefined ||
          s.inline.some((x) => x.kind === "literal")
        )
          continue;
        const row = s.row === 0 ? 0 : s.row - 1;
        if (row >= 0 && row < rows.length && s.column < t.head.length)
          rows[row][s.column] = s.inline
            .map((x) => x.value)
            .join("")
            .trim();
      }
      const header = rows.shift()!;
      if (summaryRow(rows) || rows.some((r) => r.length !== header.length))
        continue;
      const order = f.labels.map((label) =>
        rows.findIndex((r) => r[0] === label),
      );
      if (order.includes(-1) || new Set(order).size !== rows.length) continue;
      const columns = header.flatMap((name, k) =>
        k &&
        name &&
        !id.test(name) &&
        order.every((r, j) => rows[r][k] === f.observations![j])
          ? [k]
          : [],
      );
      if (columns.length === 1)
        f.witness = {
          hash: t.node.source.hash,
          column: columns[0],
          rows: order,
        };
    }
  }
}
