import type { DiagramSpec } from "../v2/atlas";
import { rank } from "./quantity";
import { compatible } from "./parallelMeasures";

// Closed-class particles and surface forms, no external models or domain
// vocabulary. Captured values remain literal source substrings.
const marker =
  /(에서는|에는|에서|에게|으로|까지|부터|은|는|이|가|을|를|에|의|로|와|과)$/u;
const role = (word: string) => word.replace(marker, "");
const noun = /^[\p{L}\p{N}]{2,}$/u;
const directiveEnd = /([가-힣])다$/u;
const reference = /^(?:이|그|해당|같은|양쪽|두)\s/u;
function ending(word: string, jong: number) {
  const last = word.charCodeAt(word.length - 1);
  return last >= 0xac00 && last <= 0xd7a3 && (last - 0xac00) % 28 === jong;
}

export function directive(raw: string) {
  const terminal = directiveEnd.exec(raw)?.[1];
  return (
    !!terminal &&
    (terminal === "는" || ending(terminal, 4)) &&
    !/(?:같다|보인다|수\s*있다|듯하다|한다고|이라고)/u.test(raw)
  );
}

// Require the whole modifier, including the verb before a short auxiliary.
// A shared one-syllable ending alone cannot license a handoff.
export function carries(a: ClauseFrame, b: ClauseFrame) {
  const stem = a.words.at(-1)!.replace(/(?:는다|다)$/u, "");
  if (!stem || b.words.length < 3) return false;
  if (stem.length < 2)
    return (
      a.words.length > 1 &&
      a.words.at(-2) === b.words[0] &&
      b.words[0].length >= 2 &&
      stem === b.words[1] &&
      ending(stem, 4)
    );
  return (b.words[0] === stem && ending(stem, 4)) || b.words[0] === stem + "은";
}

export function frame(raw: string) {
  const words = raw.split(/\s+/u);
  const args = words.slice(0, -1);
  const terms = new Set(
    args.map(role).filter((w) => noun.test(w) && !directiveEnd.test(w)),
  );
  const objects = args.filter((x) => /^[가-힣]{1,}?[을를]$/u.test(x));
  return {
    raw,
    terms,
    words,
    objects,
    instruction: directive(raw),
    // An adnominal result can be the input to the following action.
    result: args.slice(0, 3).some((w) => ending(w, 4)) && objects.length > 0,
    refers: reference.test(raw),
  };
}
export type ClauseFrame = ReturnType<typeof frame>;
export function shares(a: ClauseFrame, b: ClauseFrame) {
  for (const w of a.terms) if (b.terms.has(w)) return true;
  return carries(a, b);
}

// Scope marks around a quoted term do not turn it into quoted speech.
// Never project a question, list, full utterance, or expression in code.
export function namedTerms(s: string) {
  return s.replace(
    /[‘“「]([\p{L}\p{N} ·_-]{1,22})[’”」](?=[이가을를의은는와과](?:\s|$))/gu,
    "$1",
  );
}

interface Reading {
  name: string;
  unit: string;
  average: boolean;
  axis: string;
}
function reading(s: string): Reading | undefined {
  // A free-form unit has to recur verbatim. Use it only for a literal
  // comparison. Never synthesise a numerical scale or convert currencies.
  const m =
    /^(.{1,96}?)\s+(\d{1,12}(?:\.\d+)?|[가-힣]{1,8})(\s*)([가-힣A-Za-z]{1,8}?|%)(?:\s+반)?(?:이었다|였다|이다|다|으?로\s+(?:나왔다|집계됐다|측정됐다)|에\s+그쳤다)?$/u.exec(
      s,
    );
  if (!m || rank(m[2]) === undefined) return;
  const [, prefix, , , unit] = m;
  if (
    /^(?:호|번|년|월|일|시|분기|쪽|차|배|위|째|등|순위|년도|단계|대|차례)$/u.test(
      unit,
    ) ||
    /[~≈+\-−]|(?:미만|이상|이하|초과|대략|추산|가량|예상|합계|소계|차액|증가|감소|단위|번호|대비)|(?:^|\s)약\s/u.test(
      s,
    )
  )
    return;

  const name = prefix.replace(/(?:^|\s+)평균$/u, "");
  const axis = marker.exec(name)?.[1] ?? "";
  return {
    name,
    unit,
    average: prefix.includes("평균"),
    axis,
  };
}
const tail = (p: string) => role(p.split(/\s+/u).at(-1) ?? "");
function commonMeasure(a: string, b: string) {
  // A matching last word cannot erase a different explicit metric.
  if (a.includes("의 ") || b.includes("의 ")) {
    const axis = (s: string) =>
      s.includes("의 ") ? role(s.slice(s.lastIndexOf("의 ") + 2)) : "";
    return axis(a) === axis(b) ? axis(a) : "";
  }
  const aw = a.split(/\s+/u),
    bw = b.split(/\s+/u);
  const suffix: string[] = [];
  for (let i = 1; i < Math.min(aw.length, bw.length); i++) {
    if (role(aw.at(-i)!) !== role(bw.at(-i)!)) break;
    suffix.unshift(role(aw.at(-i)!));
  }
  return suffix.join(" ");
}
function clauses(s: string) {
  return s.split(/[,，]\s+/u).filter(Boolean);
}
const strongReference = /(?:^|\s)(?:같은|동일한)\s/u;
const measureName =
  /(?:량|율|률|액|길이|거리|크기|높이|지름|속도|시간|지연|기간|횟수|평점|점수|폭|평균)$/u;

export function parallelFrame(
  input: string[],
): { spec: DiagramSpec; rule: string; used: number } | undefined {
  if (!input.length || input[0].length > 160 || !/[가-힣]/u.test(input[0]))
    return;
  const a = clauses(input[0]);
  const used = a.length > 1 ? 1 : 2;
  if (used === 2 && (!input[1] || input[1].length > 160)) return;
  const all = used === 1 ? a : [...a, ...clauses(input[1])];
  if (all.length < 2 || all.length > 5 || !/(?:다|습니다)$/u.test(all.at(-1)!))
    return;
  const rows = all.map(reading);
  const first = rows[0];
  if (
    !first ||
    !rows.every(
      (v) => v && v.unit === first.unit && v.average === first.average,
    )
  )
    return;
  const names = rows.map((v) => v!.name);
  if (new Set(names.map(role)).size !== names.length) return;
  const subject =
    /^(.{2,54})[은는]\s+([^,，]{1,28}?(?:에서는|에서|에는|[이가]))$/u.exec(
      first.name,
    );
  const roles = rows.map((v) =>
    v!.axis.replace(/^([이가])$/u, "subject").replace(/^에서는$/u, "에서"),
  );
  const literal = () =>
    all.every((x) => x.length <= 48)
      ? {
          used,
          rule: "반복되는 측정 기준과 원문 단위",
          spec: { family: "bar" as const, labels: all, values: [] },
        }
      : undefined;
  const pair = names[1];
  if (
    subject &&
    measureName.test(subject[1]) &&
    strongReference.test(pair) &&
    all.length === 2
  ) {
    const dimension = compatible(subject[1], first.unit);
    if (
      dimension &&
      /(?:같은|동일한)\s+\S+(?:으로|로|에|에서)\s+\S+[은는이가]$/u.test(pair)
    )
      return literal();
  }
  // Parallel locations under one explicit topic and a repeated qualifier.
  if (
    subject &&
    roles[0] &&
    roles.every((r) => r === roles[0]) &&
    (first.average || measureName.test(subject[1]))
  ) {
    const labels = [subject[2], ...names.slice(1)].map(role);
    if (
      labels.every((x) => noun.test(x) && !measureName.test(x)) &&
      new Set(labels).size === labels.length
    ) {
      if (compatible(subject[1], first.unit) === false) return;
      if (first.average || all.length >= 3) return literal();
    }
  }
  if (used !== 2 || all.length !== 2) return;
  const metric = commonMeasure(first.name, pair);
  if (
    metric &&
    measureName.test(metric) &&
    compatible(metric, first.unit) !== false
  )
    return literal();
  // A repeated statistic explicitly qualified by the same count base.
  const rate = (v: string) =>
    v.match(/(?:^|\s)((?:한|두|\d+)\s+\S+?)(?:에|당)?(?:\s|$)/u)?.[1];
  if (
    first.average &&
    rate(first.name) &&
    rate(first.name) === rate(pair) &&
    !measureName.test(tail(pair))
  )
    return literal();
}
