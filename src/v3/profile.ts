import { seriesDomain, type SeriesDomain } from "./domain";
import { literalUnit } from "../../studies/event/units";

// Explicit channel contracts. Cell text is preserved independently of its number.
export const chartNames = {
  pie: "구성비",
  donut: "합계와 구성비",
  funnel: "단계별 전환",
  waffle: "단위 구성",
  treemap: "계층별 면적",
  sunburst: "계층 고리",
  waterfall: "누적 증감",
  pareto: "누적 기여도",
  marimekko: "이중 구성비",
  heatmap: "교차 분포",
  radar: "기준별 윤곽",
  bubble: "버블",
  line: "시점별 추이",
  area: "누적 영역",
  stream: "계열 흐름",
  bar: "막대 비교",
  radialBar: "달성 고리",
  gauge: "목표 게이지",
  bullet: "목표 대비 실적",
  sparkline: "추세와 최근값",
  slope: "두 시점의 변화",
  dumbbell: "두 값의 간격",
  lollipop: "항목별 위치",
  beeswarm: "개별 관측",
  ridgeline: "집단별 밀도",
  sankey: "수량의 이동",
  chord: "양방향 교환",
  calendar: "날짜별 분포",
  bump: "순위 변화",
  box: "사분위와 이상치",
  parallel: "평행 좌표",
  candlestick: "시가와 종가",
  segmented: "구성 구간",
  skyline: "전체와 성과",
  histogram: "구간별 빈도",
  scatter: "산점도",
  tileMap: "지역 타일",
  choropleth: "지역별 단계",
  barRace: "시점별 순위",
  network: "연결 관계",
  timeline: "기간 비교",
  tree: "상하위 관계",
  symbolMap: "지점별 규모",
  flowMap: "지역 간 이동",
  sparkTable: "표와 추세",
  cohort: "집단별 잔존율",
  horizon: "다계열 구간",
} as const;
export type ChartKind = keyof typeof chartNames;
export type Role =
  | "label"
  | "value"
  | "time"
  | "group"
  | "target"
  | "before"
  | "from"
  | "to"
  | "parent"
  | "region"
  | "lat"
  | "lon"
  | "rank"
  | "start"
  | "end"
  | "open"
  | "high"
  | "low"
  | "close"
  | "period"
  | "x"
  | "y"
  | "size"
  | "axis"
  | "total"
  | "metric"
  | "delta"
  | "ignore";
export const roles: Record<Role, string> = {
  label: "항목",
  value: "값",
  time: "시점",
  group: "집단",
  target: "목표",
  before: "이전",
  from: "출발",
  to: "도착",
  parent: "부모",
  region: "지역",
  lat: "위도",
  lon: "경도",
  rank: "순위",
  start: "시작",
  end: "종료",
  open: "시가",
  high: "고가",
  low: "저가",
  close: "종가",
  period: "경과",
  x: "X",
  y: "Y",
  size: "크기",
  axis: "기준",
  total: "전체",
  metric: "지표",
  delta: "증감",
  ignore: "제외",
};
export interface VisualPatch {
  kind?: ChartKind;
  channels?: Role[];
  focus?: number;
  links?: string[][];
}
export interface VisualizationSpec {
  kind: ChartKind;
  score: number;
  reason: string;
  task: string;
}
export interface DataProfile {
  observations?: SeriesDomain;
  sourceRoles: (Role | undefined)[];
  head: string[];
  rows: string[][];
  types: Role[];
  unit: string[];
  numbers: number[][];
  cols: Partial<Record<Role, number>>;
  metrics: number[];
  candidates: VisualizationSpec[];
}
export function isWholeHeader(header: string) {
  return /구성비|점유율|비중|(?:market\s+)?share\b|% of total|part of (?:the )?(?:total|whole)|composition\b|전체\s*(?:중|대비)/i.test(header) &&
    !/응답률|합격률|성공률|전환율|증감률|independent|pass rate|growth rate|response rate/i.test(header);
}
export function numeric(raw: string) {
  const cleaned = raw.trim();
  // Support prefix currency symbols ($1,200, ₩50,000, €20, ¥500)
  const prefix = /^([₩$€¥])\s*([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(만|억|조|K|M|B)?$/i.exec(cleaned);
  if (prefix && Number.isFinite(+prefix[2].replaceAll(",", ""))) {
    return { n: +prefix[2].replaceAll(",", ""), unit: prefix[1] + (prefix[3] ?? "") };
  }
  const m = cleaned.match(
    /^([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%p|%|₩|\$|배|×|x|만?명|원|건|개|회|편|장|쪽|초|ms|s|분|시간|일|주|개월|년|억|만|조|만원|백만원|억원|톤|kg|km|px|KB|MB|GB|TB|점|달러|m³|㎥|L|kWh|ha|m²|°C|℃|mm|cm|m)?$/i,
  );
  return m && Number.isFinite(+m[1].replaceAll(",", ""))
    ? { n: +m[1].replaceAll(",", ""), unit: m[2] || "" }
    : undefined;
}
// A chart may use a row as an observation only at the same level as its
// peers. A chart chosen by the user still has access to every original row.
const namedSummary = /^(?:총계|합계|소계|총합|중간합계|합산|평균|누계|total|grandtotal|sum|subtotal|mean|average)$/iu;
const scopeLabel = /^(?:계|합|총|모두|전부|전체|합쳐서|all|overall|combined)$/iu;
export function summaryRow(rows: string[][], label = 0) {
  let possible = -1;
  for (let i = 0; i < rows.length; i++) {
    const cell = rows[i][label]?.normalize("NFKC").trim();
    if (!cell) continue;
    const key = cell.replace(/\s+/gu, "");
    if (namedSummary.test(key) || /\s(?:소계|합계|총계|subtotal|total)$/iu.test(cell))
      return { row: i, reason: "named" as const };
    if (scopeLabel.test(key)) possible = possible === -1 ? i : -2;
  }
  // A scope word may itself be a category. Require an independent numeric
  // witness and a common unit. Equal sums alone say nothing about row roles.
  if (possible < 0 || rows.length < 3) return;
  for (let col = 0; col < rows[possible].length; col++) {
    if (col === label) continue;
    const total = numeric(rows[possible][col]);
    if (!total || /^(?:%p?|배|°C|℃)$/iu.test(total.unit)) continue;
    let sum = 0, magnitude = 0, terms = 0;
    for (let j = 0; j < rows.length; j++) {
      if (j === possible) continue;
      const value = numeric(rows[j][col] ?? "");
      if (!value || value.unit !== total.unit) break;
      sum += value.n;
      magnitude += Math.abs(value.n);
      terms++;
    }
    if (
      terms === rows.length - 1 &&
      Number.isFinite(magnitude) &&
      magnitude > 0 &&
      Math.abs(sum - total.n) <= Number.EPSILON * magnitude * terms
    )
      return { row: possible, column: col, reason: "sum" as const };
  }
}
export function dateKey(raw: string) {
  const t = raw
    .trim()
    .match(
      /^(\d{4})(?:[.년/-]\s*(\d{1,2})(?:[.월/-]\s*(\d{1,2})일?)?월?)?년?$/,
    );
  if (!t) return NaN;
  const d = Date.UTC(+t[1], +(t[2] || 1) - 1, +(t[3] || 1)),
    x = new Date(d);
  return x.getUTCMonth() + 1 === +(t[2] || 1) && x.getUTCFullYear() === +t[1]
    ? d
    : NaN;
}
const tests: Partial<Record<Role, RegExp>> = {
  from: /^(from|source|출발지?|공급처|출발점|시점기관|송신)$/i,
  to: /^(to|destination|도착지?|수신|도착점|수요처)$/i,
  parent: /^(부모|상위|parent)(항목|이름|id|코드)?$/i,
  region: /^(지역|국가|시도|권역|지역코드|iso|region|country)$/i,
  lat: /^(위도|lat|latitude)$/i,
  lon: /^(경도|lon|lng|longitude)$/i,
  axis: /^(기준|척도|평가축|axis)$/i,
  group:
    /^(구역|집단|그룹|구분|그룹명|분류|종류|유형|계열|소속|부서|시리즈|cohort|group|series|가입월|기수|코호트)$/i,
  start: /^(시작일?|착수일?|start)$/i,
  end: /^(종료일?|마감일?|end)$/i,
  period: /^(경과|경과월|경과일|period|회차)$/i,
  time: /^(날짜|일자|월|일시|기간|분기|시점|시기|연도|년도|년월|date|time|frame|year|month)$/i,
  rank: /^(순위|등수|rank)$/i,
  open: /^(시가|open)$/i,
  close: /^(종가|close)$/i,
  high: /^(고가|high)$/i,
  low: /^(저가|low)$/i,
  before: /^(이전|전|변경전|기존|before|기준값|전년)$/i,
  target: /^(목표|정원|목표값|목표량|기준치|target)$/i,
  total: /^(전체|전체량|모집단|모수|총량|total)$/i,
  delta: /^(증감|변화량|delta)$/i,
  label:
    /^(기관|항목|사업명?|대상|이름|지점|명칭|단계|단계명|항목명|name|label|id|코드|항목id|사업id)$/i,
  x: /^x$/i,
  y: /^y$/i,
  size: /^(size|크기|규모|면적)$/i,
  value:
    /^(실제|결과|관측값|실적|실적값|값|수량|잔존율|인원|유량|value|actual|count)$/i,
};
/** Pick distinct coordinates even when only one channel has a named column. */
export function pointAxes(metrics: number[], c: DataProfile["cols"]) {
  const rest = metrics.filter((i) => i !== c.x && i !== c.y && i !== c.size);
  const x = c.x ?? rest.shift()!;
  const y = c.y ?? rest.shift()!;
  const radius = c.size ?? rest.shift();
  return { x, y, radius };
}
export function profile(
  head: string[],
  rows: string[][],
  override?: Role[],
  place?: (s: string) => string | undefined,
  sourceMeasurement = false,
): DataProfile | undefined {
  return analyzeTable(head, rows, override, place, sourceMeasurement)?.current;
}

// The 5.0.1 editor stored all row names with a channel change. Keep the
// source column used by that editor separate from today's chart permission.
// An absent original column means the editor fell back to the first cell.
export function analyzeTable(
  head: string[],
  rows: string[][],
  override?: Role[],
  place?: (s: string) => string | undefined,
  sourceMeasurement = false,
): { current?: DataProfile; originalColumn?: number } | undefined {
  if (
    !head.length ||
    !rows.length ||
    head.some((h) => !h) ||
    new Set(head).size !== head.length ||
    rows.some((r) => r.length !== head.length || r.some((c) => !c.trim()))
  )
    return;
  const unit: string[] = [],
    numbers: number[][] = [],
    cols: DataProfile["cols"] = {},
    metrics: number[] = [],
    sourceRoles: DataProfile["sourceRoles"] = [],
    types: Role[] = [],
    candidates: VisualizationSpec[] = [];
  const headerKeys=head.map(s=>s.replace(/\s/g,"").replace(/[（([].*$/,""));
  const after=/^(?:변경후|이후|후|after)$/iu;
  const pairHeaders=head.length===3&&
    headerKeys.some(h=>/^(?:이전|전|변경전|전년|before|previous)$/iu.test(h))&&
    headerKeys.some(h=>after.test(h)||tests.value!.test(h));
  for (let i = 0; i < head.length; i++) {
    const h = headerKeys[i];
    const vs = rows.map((r) => numeric(r[i])),
      ok = vs.every((x) => x && x.unit === vs[0]?.unit);
    const u = head[i].match(/[（([]([^\])）]+)[)）\]]$/)?.[1] || "";
    unit[i] = vs[0]?.unit || u;
    numbers.push(
      ok && (!u || !vs[0]?.unit || u === vs[0]?.unit)
        ? vs.map((x) => x!.n)
        : [],
    );
    const sourceRole = pairHeaders&&ok&&after.test(h)?"value":
      pairHeaders&&ok&&/^previous$/iu.test(h)?"before":
      (Object.keys(tests) as Role[]).find((k) => tests[k]!.test(h));
    sourceRoles.push(sourceRole);
    let role: Role = override?.[i] ?? sourceRole ?? (numbers[i].length ? "metric" : "label");
    if (!override && /^(관측ID|번호|관리번호)$/i.test(h) && head.length > 2)
      role = "ignore";
    if (!override && role === "to" && !head.some((t) => tests.from!.test(t)))
      role = "target";
    if (
      !override &&
      role === "target" &&
      head[i].toLowerCase() === "target" &&
      cols.from != null
    )
      role = "to";
    // A duration with an explicit unit is measured, not a calendar key.
    if (sourceMeasurement && !override && role === "time" && u && literalUnit(u) &&
        numbers[i].length && rows.every((r) => !Number.isFinite(dateKey(r[i]))))
      role = "metric";
    if (!override && role === "group" && i === 0 && head.length === 2)
      role = "label";
    if (
      !override &&
      role === "label" &&
      i === 0 &&
      rows.every(
        (r) => /^\d{4}[-./년]/.test(r[i]) && Number.isFinite(dateKey(r[i])),
      )
    )
      role = "time";
    if (
      role === "metric" ||
      role === "value" ||
      role === "delta" ||
      role === "x" ||
      role === "y" ||
      role === "size"
    )
      metrics.push(i);
    if (role !== "ignore" && role !== "metric") {
      if (cols[role] != null) {
        // Real Markdown tables frequently include descriptive/note text columns
        // alongside a primary label column. Promote a repeating category column
        // to `group` if available, otherwise treat extra text columns as `ignore`
        // (they remain 100% visible in the paired table!).
        if (!override && role === "label") {
          const uniq = new Set(rows.map((r) => r[i])).size;
          if (cols.group == null && uniq >= 2 && uniq <= Math.min(8, Math.floor(rows.length / 2))) {
            role = "group";
            cols.group = i;
          } else {
            role = "ignore";
          }
        } else {
          return;
        }
      } else {
        cols[role] = i;
      }
    }
    types.push(role);
  }
  const n = rows.length,
    c = cols;
  // Promote 2 same-unit numeric columns with a unique label column (e.g. Before/After,
  // 2024 vs 2025, Local vs Cloud) into a paired comparison (`before` + `value`)
  // so dumbbell/slope charts unlock naturally alongside scatter.
  if (
    !override &&
    c.before == null &&
    c.time == null &&
    c.target == null &&
    c.x == null &&
    c.y == null &&
    metrics.length === 2 &&
    (c.label != null || c.region != null) &&
    numbers[metrics[0]].length === n &&
    numbers[metrics[1]].length === n &&
    unit[metrics[0]] === unit[metrics[1]] &&
    n >= 2 &&
    n <= 12 &&
    new Set(rows.map((r) => r[(c.label ?? c.region)!])).size === n
  ) {
    c.before = metrics[0];
    c.value = metrics[1];
    types[metrics[0]] = "before";
    types[metrics[1]] = "value";
  }
  if (c.value == null) c.value = c.delta ?? metrics[0];
  const v = c.value;
  const has = (...keys: Role[]) => keys.every((k) => c[k] != null);
  const number = (...keys: Role[]) =>
    has(...keys) && keys.every((k) => !!numbers[c[k]!]?.length);
  const distinct = (i: number) => new Set(rows.map((r) => r[i])).size;
  const unique = (...indexes: number[]) =>
    new Set(rows.map((r) => JSON.stringify(indexes.map((j) => r[j])))).size ===
    n;
  const add = (kind: ChartKind, score: number, task: string, reason: string) =>
    candidates.push({ kind, score, task, reason });
  const label = c.label ?? c.region ?? c.group;
  let originalColumn: number | undefined = label ?? c.time ?? 0;
  const vals = v === undefined ? [] : numbers[v];
  const positive =
    vals.length > 0 && vals.every((x) => x >= 0) && vals.some((x) => x > 0);
  const equal = (a: number, b: number) => unit[a] === unit[b];
  const isDate = (i: number) =>
    rows.every((r) => Number.isFinite(dateKey(r[i])));
  const series = c.label ?? c.group ?? (c.time!=null?c.region:undefined);
  let observations: SeriesDomain | undefined;
  if (has("from", "to")) {
    const a = c.from!,
      b = c.to!;
    if (rows.some((r) => r[a] === r[b])) return;
    const pairs = new Set(rows.map((r) => JSON.stringify([r[a], r[b]])));
    const reciprocal = rows.some((r) =>
      pairs.has(JSON.stringify([r[b], r[a]])),
    );
    if (v === undefined || positive) add("network", 82, "관계", "출발·도착 쌍");
    if (positive) {
      add("sankey", reciprocal ? 84 : 97, "흐름", "방향별 수량");
      if (reciprocal) add("chord", 98, "흐름", "양방향 교환량");
      if (
        place &&
        rows.every(
          (r) =>
            place(r[a]) &&
            place(r[a]) === place(r[b]) &&
            place(r[a]) === place(rows[0][a]),
        )
      )
        add("flowMap", 100, "지역", "확인된 지역 사이 이동");
    }
  } else if (has("parent", "label")) {
    const names = new Set(rows.map((r) => r[c.label!]));
    if (unique(c.label!) && rows.every((r) => !names.has(r[c.parent!]))) {
      add("tree", 94, "계층", "고유 항목과 상위 그룹");
      if (positive) {
        add("treemap", 98, "구성", "상위 그룹별 수량");
        add("sunburst", 92, "계층", "계층별 부분합");
      }
    }
  } else if (has("label", "start", "end")) {
    if (
      isDate(c.start!) &&
      isDate(c.end!) &&
      rows.every((r) => dateKey(r[c.start!]) <= dateKey(r[c.end!]))
    )
      add("timeline", 100, "기간", "검증된 시작일과 종료일");
  } else if (has("open", "high", "low", "close")) {
    if (
      number("open", "high", "low", "close") &&
      c.time != null &&
      isDate(c.time) &&
      unique(c.time) &&
      (series == null || distinct(series) === 1) &&
      [c.open!, c.high!, c.low!].every((i) => equal(i, c.close!)) &&
      rows.every(
        (_, i) =>
          numbers[c.high!][i] >=
            Math.max(numbers[c.open!][i], numbers[c.close!][i]) &&
          numbers[c.low!][i] <=
            Math.min(numbers[c.open!][i], numbers[c.close!][i]),
      )
    )
      add("candlestick", 100, "범위", "시간별 시가·고가·저가·종가");
  } else if (has("lat", "lon")) {
    if (
      number("lat", "lon") &&
      positive &&
      numbers[c.lat!].every((x) => Math.abs(x) <= 90) &&
      numbers[c.lon!].every((x) => Math.abs(x) <= 180)
    )
      add("symbolMap", 100, "지역", "위경도와 양의 크기");
  } else if (has("group", "period") && number("period", "value") && positive) {
    if (
      unique(c.group!, c.period!) &&
      numbers[c.period!].every((x) => Number.isInteger(x) && x >= 0) &&
      ((unit[v] === "%" && vals.every((x) => x <= 100)) ||
        (number("total") &&
          equal(c.total!, v) &&
          vals.every(
            (x, i) => x <= numbers[c.total!][i] && numbers[c.total!][i] > 0,
          )))
    )
      add("cohort", 99, "집단", "집단과 경과 기간별 잔존 비율");
  } else if (c.time != null) {
    const t = c.time,
      multi = series != null ? distinct(series) : 1;
    // Reconstruct only the old source evidence. The stored defaults used
    // literal period strings, including distinct spellings of one date.
    const rawPeriods = distinct(t);
    const complete =
      rawPeriods >= 2 && rawPeriods * multi === n &&
      (series == null ? unique(t) : unique(t, series));
    const rank = number("rank") && series != null &&
      numbers[c.rank!].every((x) => Number.isInteger(x) && x > 0);
    const repeated =
      !complete && c.group != null && c.period != null && vals.length &&
      n >= 6 && number("period") && unique(c.group, t, c.period);
    if (!(complete ? rank || vals.length : repeated)) originalColumn = undefined;

    // A temporal comparison and a row-to-row baseline use different
    // axes. Keep the table until the editor selects just one of them.
    if (c.before != null) return { originalColumn };
    if (series != null && multi > 1 && c.period == null) {
      const calendar = seriesDomain(rows, t, series, dateKey);
      if (calendar === null) return { originalColumn };
      observations = calendar;
    }
    const periods = observations?.times.length ?? rawPeriods;
    if (!observations && !complete) {
      if (!repeated) return;
      add("box", 94, "분포", "구역별 반복 관측 · " + head[v]);
      add("histogram", 89, "빈도", "관측값의 구간별 분포");
      return {
        current: { head, rows, cols, sourceRoles, types, metrics, unit, numbers, candidates },
        originalColumn,
      };
    }
    const why = "시점 " + head[t] + " · " + multi + "개 계열";
    if (rank && (!observations || !unit[c.rank!]))
      add("bump", 99, "순위", why + " · 명시된 순위");
    if (vals.length) {
      if (number("target") && equal(c.target!, v))
        add("bullet", 98, "목표", "동일 단위 목표와 실적");
      if (
        number("total") &&
        positive &&
        equal(c.total!, v) &&
        vals.every((x, i) => numbers[c.total!][i] >= x)
      )
        add("skyline", 99, "성과", "전체와 부분 실적");
      if (multi > 1) {
        add("sparkTable", multi > 7 ? 94 : 80, "요약", why);
        add("horizon", multi >= 8 ? 98 : 73, "분포", why);
        if (positive) {
          add("barRace", 88, "순위", why + " · 값 기준 정렬");
          if (!/%|배|점|율/.test(unit[v] + head[v])) {
            add("stream", multi >= 5 ? 95 : 71, "구성", why);
            add("area", 87, "구성", why);
          }
        }
        if (periods === 2) add("slope", 97, "추이", "두 시점의 같은 항목");
      } else {
        add("sparkline", 75, "추이", why);
        if (
          isDate(t) &&
          rows.every((r) => /^\d{4}[-./]\d{1,2}[-./]\d{1,2}$/.test(r[t]))
        )
          add("calendar", periods > 14 ? 98 : 85, "달력", "일별 관측");
        if (positive) add("area", 80, "추이", why);
      }
      add("line", multi > 7 ? 68 : 93, "추이", why);
    }
    if (!candidates.length) return { originalColumn };
  } else if (
    c.axis != null &&
    positive &&
    distinct(c.axis) >= 3 &&
    unique(c.axis, ...(series == null ? [] : [series])) &&
    n === distinct(c.axis) * (series == null ? 1 : distinct(series))
  )
    add("radar", 97, "기준", "동일 척도 지표");
  else if (
    c.group != null &&
    c.label != null &&
    vals.length &&
    unique(c.label, c.group)
  ) {
    add("heatmap", 95, "교차", "두 범주와 수치");
    if (
      positive &&
      n === distinct(c.label) * distinct(c.group) &&
      unit[v] !== "%"
    )
      add("marimekko", 90, "비중", "완전한 교차표의 양수");
  } else if (
    c.before != null &&
    number("before", "value") &&
    equal(c.before, v) &&
    label != null &&
    unique(label)
  ) {
    add("dumbbell", 96, "비교", "전후 측정값");
    add("slope", 87, "비교", "전후 차이");
  } else if (
    number("target", "value") &&
    equal(c.target!, v) &&
    numbers[c.target!].every((x) => x > 0)
  ) {
    add("bullet", 96, "목표", "같은 단위 목표·실적");
    if (n === 1 && positive) add("gauge", 100, "목표", "한 항목의 목표");
    if (positive && n <= 8 && vals.every((x, i) => x <= numbers[c.target!][i]))
      add("radialBar", 90, "달성", "목표 대비 비율");
  } else if (metrics.length >= 2 && metrics.every((i) => numbers[i].length)) {
    // Distinct labels or literal strings need not have distinct projected marks.
    const varying = metrics.filter((i) => new Set(numbers[i]).size > 1);
    const visible = (...axes: number[]) =>
      axes.every((i) => varying.includes(i)) &&
      new Set(
        rows.map((_, row) => JSON.stringify(axes.map((i) => numbers[i][row]))),
      ).size === n;
    if (metrics.length >= 3 && varying.length >= 2 && visible(...varying))
      add(
        "parallel",
        metrics.length >= 4 ? 98 : 83,
        "다변량",
        "수치 축 " + metrics.length + "개",
      );
    const { x, y, radius } = pointAxes(metrics, c);
    if (visible(x, y)) {
      if (
        metrics.length === 3 &&
        radius != null &&
        varying.includes(radius) &&
        numbers[radius].every((value) => value > 0)
      )
        add("bubble", 96, "관계", "구별되는 좌표와 양수 크기");
      add("scatter", 90, "관계", "구별되는 두 수치 축");
    }
  } else if (vals.length && metrics.length === 1) {
    if (
      c.region != null &&
      place &&
      unique(c.region) &&
      place(rows[0][c.region]) &&
      rows.every((r) => place(r[c.region!]) === place(rows[0][c.region!]))
    ) {
      add("choropleth", 98, "지역", "고정 지도 지역 코드");
      add("tileMap", 94, "지역", "동일 크기 지역 타일");
    }
    if (n >= 4 && (label == null || !unique(label))) {
      add("histogram", 89, "빈도", "동일 단위의 반복 관측");
      add("beeswarm", 91, "관측", "개별 관측값");
      if (label != null && distinct(label) * 3 <= n) {
        add("box", 95, "분포", "그룹별 사분위");
        add("ridgeline", 90, "밀도", "반복 관측의 분포");
      }
    } else if (label != null && unique(label) && n >= 2) {
      if (c.delta != null) add("waterfall", 99, "기여", "명시된 증감량");
      if (
        positive &&
        /^단계|^stage$/i.test(head[label]) &&
        vals.every((x, i) => !i || x <= vals[i - 1])
      )
        add("funnel", 100, "전환", "순서가 있는 단계별 감소");
      if (
        positive &&
        isWholeHeader(head[v]) && (unit[v] === "%" || !unit[v]) &&
        Math.abs(vals.reduce((a, b) => a + b, 0) - 100) < 0.001
      ) {
        for (const [k, s] of [
          ["pie", n <= 4 ? 97 : 70],
          ["donut", 94],
          ["waffle", 92],
          ["segmented", n > 5 ? 96 : 90],
        ] as const)
          add(k, s, "구성", "구성비의 합 100%");
      }
      if (
        positive &&
        unit[v] !== "%" &&
        n >= 5 &&
        !/율|평균|점수/.test(head[v])
      )
        add("pareto", 83, "기여", "양수의 누적 비중");
      if (!/^(코드|번호|학번|전화|연락처|연도|id|순위|등수)$/i.test(head[v])) {
        add("bar", 88, "비교", "고유 항목과 같은 단위 수치");
        add("lollipop", n > 12 ? 90 : 78, "비교", "단일 수치 분포");
      }
    }
  }
  if (!candidates.length) return;
  candidates.sort((a, b) => b.score - a.score || (a.kind < b.kind ? -1 : 1));
  return {
    current: { head, rows, cols, sourceRoles, types, metrics, unit, numbers, candidates, observations },
    originalColumn,
  };
}
