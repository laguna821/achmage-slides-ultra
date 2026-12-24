import { boundaryMatches } from "../textBoundary";
import type { DiagramSpec } from "../v2/atlas";

// Bind every numeric endpoint to a source noun. The fragments before,
// between and after the values must all belong to the same construction.
// In particular, a stray total, difference, or second unit leaves a fragment
// that cannot be consumed. The caller checks sentence-level qualifications.
const reading =
  /([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%|백만원|만원|억원|원|달러|건|개|명|회|점|초|분|시간|톤|kg|km|ms|px|GB|MB)/gu;
type Binding = { labels: string[]; measure: string; rule: string };
// The topic must name a measurable dimension. A shared unit alone is
// insufficient: two different account headings can both use the same unit.
const currencies = ["원", "만원", "백만원", "억원", "달러"];
const dimensions: [RegExp, string[]][] = [
  [/(?:율|률|비중)$/u, ["%"]],
  [/(?:시간|기간|지연)$/u, ["ms", "초", "분", "시간"]],
  [
    /(?:요금|운임|통행료|수수료|입장료|금액|액|가격|비용|지출|수입|수익|매출|이익|단가|임금)$/u,
    currencies,
  ],
  [/건수$/u, ["건"]],
  [/(?:인원|인구|인원수|명수)$/u, ["명"]],
  [/(?:횟수|빈도)$/u, ["회"]],
  [/개수$/u, ["개"]],
  [/(?:점수|평점)$/u, ["점"]],
  [/(?:질량|무게)$/u, ["kg", "톤"]],
  [
    /(?:길이|거리|높이|폭|너비)$/u,
    [
      "km",
      "px",
      "m",
      "cm",
      "mm",
      "자",
      "걸음",
      "미터",
      "센티미터",
      "밀리미터",
      "킬로미터",
    ],
  ],
  [/(?:용량|크기)$/u, ["MB", "GB", "px"]],
  [/량$/u, ["kg", "톤", "GB", "MB", "건", "개", "권", "장", "리터"]],
  [/(?:사람|참여자|신청자|사용자|방문자)\s*수$/u, ["명"]],
  [/(?:주문|접수)\s*수$/u, ["건"]],
  [/물품\s*수$/u, ["개"]],
];
const aggregate =
  /(?:합계|소계|총계|총량|총액|총합|합산|차액|차이|대비|증감|증가|감소|변화|전체|평균$)|^(?:sum|average|total)$/iu;
export function compatible(measure: string, unit: string) {
  if (
    !/^[\p{L}][\p{L} ·]{0,47}$/u.test(measure) ||
    aggregate.test(measure) ||
    /경우|가정|조건/u.test(measure)
  )
    return false;
  return dimensions
    .find(([pattern]) => pattern.test(measure))?.[1]
    .includes(unit);
}
const periods = [
  /^(?:올해|작년|금년|지난해|전년|내년|재작년|내후년)$/u,
  /^(?:상반기|하반기)$/u,
  /^(?:전분기|이번분기|다음분기)$/u,
  /^(?:지난달|이번달|다음달|전월|당월|익월)$/u,
  /^(?:어제|오늘|내일|전날|당일|이튿날)$/u,
];
const axis = (s: string) => periods.findIndex((period) => period.test(s));
const aliases = new Map([
  ["지난해", "작년"],
  ["전년", "작년"],
  ["금년", "올해"],
  ["전월", "지난달"],
  ["당월", "이번달"],
  ["익월", "다음달"],
]);
export function comparableLabels(labels: string[]) {
  const keys = new Set<string>();
  const group = axis(labels[0]);
  for (const label of labels) {
    const normalized = label
      .normalize("NFKC")
      .replace(/\s+/gu, "")
      .toLowerCase();
    const key = aliases.get(normalized) ?? normalized;
    // Do not merge two different dimensions such as period and branch.
    if (
      keys.has(key) ||
      aggregate.test(label) ||
      dimensions.some(([metric]) => metric.test(label)) ||
      label.length > 40 ||
      axis(label) !== group ||
      (group < 0 && label.split(/\s+/u).some((word) => axis(word) >= 0))
    )
      return false;
    keys.add(key);
  }
  return true;
}

// The first entity owns the metric and a strict rank against every other
// owner. A different metric on another owner is not an elided predicate.
function possessive(parts: string[], values: number[]): Binding | undefined {
  const head = /^(\p{L}+)의\s+(.+)(?:은|는|이|가)$/u.exec(parts[0]);
  const predicate =
    /^(?:을|를)\s+(웃돌았다|웃돈다|상회했다|상회한다|넘었다|밑돌았다|밑돈다|하회했다|하회한다)$/u.exec(
      parts.at(-1)!,
    );
  if (!head || !predicate) return;
  const higher = /^(?:웃|상회|넘)/u.test(predicate[1]);
  const labels = [head[1]];
  for (let i = 1; i < values.length; i++) {
    const noun = (
      i === 1 ? /^으?로\s+(\p{L}+)의$/u : /^(?:와|과|[,，]|및)\s+(\p{L}+)의$/u
    ).exec(parts[i]);
    if (!noun || (higher ? values[0] <= values[i] : values[0] >= values[i]))
      return;
    labels.push(noun[1]);
  }
  return {
    labels,
    measure: head[2],
    rule: "같은 지표의 항목별 수치와 명시적 대소 관계",
  };
}

// Opposite signs must refer to the same rank axis. “Longest” and “least
// numerous” cannot certify each other even when the magnitudes happen to fit.
const poles: Record<string, number> = {
  높: 1,
  낮: -1,
  많: 2,
  적: -2,
  길: 3,
  짧: -3,
  크: 4,
  작: -4,
  높았: 1,
  낮았: -1,
  많았: 2,
  적었: -2,
  길었: 3,
  짧았: -3,
  컸: 4,
  작았: -4,
};
function subjects(parts: string[], values: number[]): Binding | undefined {
  const head = /^(.+?)(?:은|는)\s+(\p{L}+(?:\s+\p{L}+)?)$/u.exec(parts[0]);
  if (!head) return;
  const labels: string[] = [];
  let role: string | undefined;
  const bind = (term: string) => {
    const noun = /^((?:\p{L}+\s+)?\p{L}+?)(에서는|에서|에선|이|가)$/u.exec(
      term,
    );
    if (!noun) return false;
    const marker = noun[2].startsWith("에") ? "place" : "subject";
    if (role && role !== marker) return false;
    // Two-word labels must share their head noun. Adjacent phrases with
    // different heads may describe different measures.
    if (
      labels.length &&
      labels[0].split(/\s+/u)[1] !== noun[1].split(/\s+/u)[1]
    )
      return false;
    role = marker;
    labels.push(noun[1]);
    return true;
  };
  if (!bind(head[2])) return;
  const tail = parts.at(-1)!;
  const last = /^으?로\s+(?:가장|제일)\s+(\p{L}+?)(?:다|습니다|어요)$/u.exec(
    tail,
  );
  if (last) {
    const first =
      /^으?로\s+(?:가장|제일)\s+(\p{L}+?)(?:고|으며)[,，]?\s+(.+)$/u.exec(
        parts[1],
      );
    if (values.length !== 2 || !first || !bind(first[2])) return;
    const pole = poles[first[1]];
    if (
      !pole ||
      pole !== -poles[last[1]] ||
      pole * (values[0] - values[1]) <= 0
    )
      return;
    return {
      labels,
      measure: head[1],
      rule: "같은 지표의 수치와 최상·최하 방향 일치",
    };
  }
  if (!/^(?:다|이다|였다|이었다|입니다|였습니다|이었습니다)?$/u.test(tail))
    return;
  for (const part of parts.slice(1, -1)) {
    const next =
      /^(?:[,，]|(?:이고|이며|였고|이었고|였으며|이었으며)[,，]?)\s+(.+)$/u.exec(
        part,
      );
    if (!next || !bind(next[1])) return;
  }
  return {
    labels,
    measure: head[1],
    rule: "공유하는 지표와 같은 격으로 열거한 관측값",
  };
}

export function parallelMeasures(
  s: string,
): { spec: DiagramSpec; rule: string } | undefined {
  if (!/\d/u.test(s) || s.length > 512) return;
  const tokens = Array.from(boundaryMatches(s, reading, left => /\s$/.test(left)));
  if (tokens.length < 2 || tokens.length > 7) return;
  const unit = tokens[0][2];
  const values: number[] = [];
  const parts: string[] = [];
  let cursor = 0;
  for (const token of tokens) {
    const n = Number(token[1].replaceAll(",", ""));
    if (
      token[2] !== unit ||
      !Number.isFinite(n) ||
      token[1].replace(/\D/gu, "").length > 15
    )
      return;
    if (n < 0 && /^(?:건|명|개|회)$/u.test(unit)) return;
    values.push(n);
    parts.push(s.slice(cursor, token.index).trim());
    cursor = token.index + token[0].length;
  }
  parts.push(s.slice(cursor).trim());
  const binding = subjects(parts, values) ?? possessive(parts, values);
  if (!binding || !compatible(binding.measure, unit)) return;
  const { labels, measure, rule } = binding;
  if (!comparableLabels(labels)) return;
  return {
    spec: { family: "bar", measure, labels, values: tokens.map((t) => t[0]) },
    rule,
  };
}
