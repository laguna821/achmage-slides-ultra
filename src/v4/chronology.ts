import { boundaryMatches } from "../textBoundary";
import type { Term } from "./binding";
import { quantities } from "./quantity";
import type { DiagramSpec } from "../v2/atlas";

// A full date is one operand, including commas in month-first notation.
// Only the validation key is normalized. The label and UTF-16 range always
// refer to the author's spelling. An invalid day still occupies the slot,
// so a failed date cannot turn into a year, a count or a shorter timeline.
const monthNames = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];
const monthName = "(?:" + monthNames.join("|") + ")";
const fullDate = new RegExp(
  "(?:" +
    "(\\d{4})[-/](\\d{1,2})[-/](\\d{1,2})|" +
    "(\\d{4})년\\s*(\\d{1,2})월\\s*(\\d{1,2})일|" +
    "(" +
    monthName +
    ")\\s+(\\d{1,2}),?\\s+(\\d{4})|" +
    "(\\d{1,2})\\s+(" +
    monthName +
    ")\\s+(\\d{4})|" +
    "(\\d{1,2}):(\\d{2})|" +
    "(" +
    monthName +
    ")\\s+(\\d{4})|" +
    "(\\d{4})(?=\\s*(?:[.,;]|and\\b|$)))(?![\\p{N}\\p{Script=Latin}])",
  "giu",
);
export function dateFields(s: string) {
  return Array.from(boundaryMatches(s, fullDate, (left, m) =>
    !/[\p{N}\p{Script=Latin}]$/u.test(left) && (!m[17] || /\bin\s$/iu.test(left))), (m) => {
    const name = m[7] ?? m[11] ?? m[15];
    const month = name
      ? monthNames.indexOf(name.toLowerCase()) + 1
      : +(m[2] ?? m[5]);
    const day = +(m[3] ?? m[6] ?? m[8] ?? m[10]);
    const year = +(m[1] ?? m[4] ?? m[9] ?? m[12] ?? m[16] ?? m[17]);
    const clock = !!m[13];
    const axis = clock ? "clock" : m[17] ? "year" : m[16] ? "month" : "day";
    const valid = clock
      ? +m[13] < 24 && +m[14] < 60
      : year > 0 &&
        (axis !== "day" ||
          !!calendarMoment(year + "년 " + month + "월 " + day + "일"));
    const order = clock
      ? +m[13] * 60 + +m[14]
      : (year * 12 + (month || 0)) * 32 + (day || 0);
    return {
      raw: m[0],
      start: m.index,
      end: m.index + m[0].length,
      axis,
      valid,
      order,
    };
  });
}

interface Proposal {
  spec: DiagramSpec;
  rule: string;
  invalid?: string;
  /** A procedural fallback would imply the same unproven order. */
  orderConflict: boolean;
}

// The same lexical contract is used for admission across sentences and
// extraction within a clause. Keep the original expression for display.
// Only the validator below interprets calendar and native numeral ranks.
const month = /\d{1,2}월|(?:십[일이]|[일이삼사오유육칠팔구시십])월/u;
const phase = /(?:\s*(?:초순?|중순|하순|말))?/u;
const monthPoint =
  "(?:" + month.source + ")(?:\\s*\\d{1,2}일|" + phase.source + ")";
const calendar = new RegExp(
  "(?:(?:1[5-9]|20|21)\\d{2}(?:년(?:\\s*" +
    monthPoint +
    ")?)?|" +
    "(?:그해\\s+)?(?:(?:이른|늦은)\\s+)?" +
    monthPoint +
    "|\\d{1,2}일|[1-4]분기)",
  "u",
);
const relativeYear = new RegExp(
  "(재작년|작년|지난해|올해|금년|내년|내후년)(?:\\s*(?:봄|여름|가을|겨울|" +
    month.source +
    "))?",
  "u",
);
const nativeUnits = /하나|한|둘|두|셋|세|넷|네|다섯|여섯|일곱|여덟|아홉/u;
const nativeTens = /열|스물|스무|서른|마흔|쉰|예순|일흔|여든|아흔/u;
const nativeNumber =
  "(?:(?:" +
  nativeTens.source +
  ")(?:" +
  nativeUnits.source +
  ")?|(?:" +
  nativeUnits.source +
  "))";
const ordinal = new RegExp(
  "(첫|다음|마지막)\\s*(\\d{1,2}|" +
    nativeNumber +
    ")\\s*(개월|주일|주|일|달|년|시간)",
  "u",
);
// A bare spoken number must carry a particle and is only accepted in a
// series with explicit age evidence. Never infer ages from bare digits.
const ageAmount = "(?:만\\s*)?(\\d{1,3}|" + nativeNumber + ")";
const ageUnit = "\\s*(?:살|세)";
const ageYear = "[이가]\\s+되던\\s+해";
const ageWord = new RegExp(
  ageAmount +
    "(?:" +
    ageUnit +
    "(?:\\s*때|(?=[에엔]))|" +
    ageYear +
    ")|" +
    "(?:" +
    nativeTens.source +
    ")(?:" +
    nativeUnits.source +
    ")?(?=[에엔])",
  "u",
);
const ageRank = new RegExp(
  "^" + ageAmount + "(?:" + ageUnit + "(?:\\s*때)?|" + ageYear + ")?$",
  "u",
);
const daypartName = /새벽|아침|오전|정오|낮|오후|저녁|밤/u;
const clockHour = /\d{1,2}|열[한두]|한|두|세|네|다섯|여섯|일곱|여덟|아홉|열/u;
const clockMinute =
  /\d{1,2}|[이삼사오]?십[일이삼사오육칠팔구]?|[일이삼사오육칠팔구]/u;
const particle = /(?:에는|에야|엔|에|은|는)?/u;
const clockWord = new RegExp(
  "(?:[월화수목금토일]요일" +
    particle.source +
    "\\s*)?(?=" +
    daypartName.source +
    "|(?:" +
    clockHour.source +
    ")\\s*시)(" +
    daypartName.source +
    ")?\\s*(?:(" +
    clockHour.source +
    ")\\s*시(?:\\s*(?:(" +
    clockMinute.source +
    ")\\s*분|(반)))?)?",
  "u",
);
const weekdays = [
  "월요일",
  "화요일",
  "수요일",
  "목요일",
  "금요일",
  "토요일",
  "일요일",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
];
const seasons = ["봄", "여름", "가을", "겨울"];
const seasonal = /(\d{1,4})년\s*(봄|여름|가을|겨울)/u;
const instant =
  "(?:" +
  [
    seasonal.source,
    calendar.source,
    relativeYear.source,
    clockWord.source,
    ...weekdays,
    ordinal.source,
    ageWord.source,
  ].join("|") +
  ")";
// A named calendar can qualify a local date. Keep the calendar in the
// label and require the same scope if a later instant names one too.
const epoch =
  /(?:(?:[가-힣]{1,8}\s+)?[가-힣]{1,9}력(?:\s+\d{1,4}년)?|(?!(?:그해|올해|지난해|다음해|그달|지난달|다음달)\s)[가-힣]{1,8}(?:달|해))\s+(?=\d{1,2}[월일]|\d{1,4}년\s*(?:봄|여름|가을|겨울))/u;
const stamp =
  "(?:in\\s+)?(" +
  "(?:" +
  epoch.source +
  ")?" +
  instant +
  "(?:부터\\s*" +
  instant +
  "까지)?)" +
  "(?:[이가]\\s+되자|" +
  particle.source +
  ")" +
  "(?:\\s*[:：,，—–-]\\s*|\\s+)";
export const dated = new RegExp(
  "^(?:[^,，]{1,28}?(?:은|는|이|가)\\s+)?" + stamp,
  "iu",
);
export const startsWithDate = new RegExp("^" + stamp, "iu");
const postfix = new RegExp(
  "^(.{2,46}?(?:날|시각|시간|시점|날짜|일자))(?:은|는|이|가)\\s+(" +
    instant +
    ")(?:이?다|이었다|였다|입니다)$",
  "u",
);
export function followingDate(s: string) {
  if (!startsWithDate.test(s) && dated.test(s)) {
    const actor = /^([^,，]{1,28}?[은는이가])\s+/u.exec(s);
    const date = actor && startsWithDate.exec(s.slice(actor[0].length));
    if (actor && date) {
      const rest = s.slice(actor[0].length + date[0].length);
      if (!rest || actor[1].includes(" ")) {
        if (!rest || /[은는]\s/u.test(actor[1])) return;
      }
      return date[0] + actor[1] + " " + rest;
    }
  }
  const tail = postfix.exec(s);
  return tail
    ? tail[2] + " " + tail[1]
    : startsWithDate.test(s)
      ? s
      : undefined;
}
const anchors = new RegExp("(?:^|[\\s,，])" + stamp, "giu");
const unfinishedRange = new RegExp(
  "(?:^|[\\s,，])" + instant + "(?:부터|까지)",
  "u",
);

interface Moment {
  axis: string;
  low: number;
  high: number;
  month?: number;
  year?: number;
  pm?: boolean;
  weekday?: string;
}
const point = (axis: string, low: number): Moment => ({ axis, low, high: low });
const dayparts: Record<string, [number, number]> = {
  새벽: [0, 6],
  아침: [6, 12],
  오전: [0, 12],
  정오: [12, 13],
  낮: [12, 18],
  오후: [12, 24],
  저녁: [17, 24],
  밤: [18, 24],
};
const tens = [
  "",
  "열",
  "스물",
  "서른",
  "마흔",
  "쉰",
  "예순",
  "일흔",
  "여든",
  "아흔",
];
const ones = [
  "",
  "한",
  "두",
  "세",
  "네",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
  "아홉",
];
const countWords: Record<string, string> = {
  하나: "한",
  둘: "두",
  셋: "세",
  넷: "네",
};
function nativeRank(raw: string) {
  if (/^\d+$/u.test(raw)) return Number(raw);
  if (raw === "스무") return 20;
  const prefix = nativeTens.exec(raw)?.[0] ?? "";
  const suffix = raw.slice(prefix.length);
  const rank = ones.indexOf(countWords[suffix] ?? suffix);
  if (rank < 0 || prefix === "스무") return -1;
  return tens.indexOf(prefix) * 10 + rank;
}

function spokenNumber(word: string) {
  if (/^\d+$/.test(word)) return Number(word);
  const digits = "영일이삼사오육칠팔구";
  if (!word.includes("십")) return digits.indexOf(word);
  const [tens, ones] = word.split("십");
  return (
    10 * (tens ? digits.indexOf(tens) : 1) + (ones ? digits.indexOf(ones) : 0)
  );
}

function monthRank(raw: string) {
  const name = month.exec(raw)?.[0].slice(0, -1);
  if (name)
    return spokenNumber(name === "유" ? "육" : name === "시" ? "십" : name);
}
function calendarMoment(raw: string, previous?: Moment): Moment | undefined {
  const y = raw.match(/(\d+)년/u),
    d = raw.match(/(\d+)일/u);
  const year = y ? Number(y[1]) : previous?.year;
  const number = monthRank(raw) ?? previous?.month;
  if (number !== undefined && (number < 1 || number > 12)) return;
  if (!d) {
    if (!number) return;
    const slot = ((year ?? 0) * 12 + number) * 3;
    const axis = year ? "year-month" : "month";
    const details = { year, month: number };
    const phase = raw.match(/(초순?|중순|하순|말)$/u);
    if (phase) {
      const segment = phase[0].startsWith("초")
        ? 0
        : phase[0] === "중순"
          ? 1
          : 2;
      return { ...point(axis, slot + segment), ...details };
    }
    return { axis, low: slot, high: slot + 2, ...details };
  }
  const day = Number(d[1]);
  if (previous && (!previous.month !== !number || !previous.year !== !year))
    return;
  const leap =
    !year || (year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0));
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  if (!day || day > (number ? days[number - 1] : 31)) return;
  return {
    ...point("day", ((year ?? 0) * 12 + (number ?? 0)) * 32 + day),
    year,
    month: number,
  };
}

function clockMoment(raw: string, previous?: Moment): Moment | undefined {
  const clock = clockWord.exec(raw);
  if (!clock || clock[0] !== raw) return;
  const [, part, hour, minute, half] = clock;
  const weekday = raw.match(/^[월화수목금토일]요일/u)?.[0] ?? previous?.weekday;
  if (previous && previous.weekday !== weekday) return;
  const range = dayparts[part];
  const pm = range ? range[0] >= 12 : previous?.pm;
  if (!hour) {
    if (range)
      return {
        axis: "clock",
        low: range[0] * 60,
        high: range[1] * 60 - 1,
        pm,
        weekday,
      };
    return;
  }
  let h = nativeRank(hour);
  const min = half ? 30 : minute ? spokenNumber(minute) : 0;
  if (h < 0 || h > 23 || min < 0 || min > 59) return;
  if (pm && h < 12) h += 12;
  if (part === "오전" && h === 12) h = 0;
  if (range && (h < range[0] || h >= range[1])) return;
  return { ...point("clock", h * 60 + min), pm, weekday };
}

// Numeric ranks serve only to verify monotonicity. The rendered date remains
// the source string, including partial dates, relative years and spoken hours.
function moment(raw: string, previous?: Moment): Moment | undefined {
  const season = seasonal.exec(raw);
  if (season && season[0] === raw && +season[1] > 0)
    return point("year-season", +season[1] * 4 + seasons.indexOf(season[2]));
  const weekdayIndex = weekdays.indexOf(raw.toLowerCase());
  if (weekdayIndex !== -1) return point("weekday", weekdayIndex % 7);
  const relative = relativeYear.exec(raw);
  if (relative) {
    const n = monthRank(raw);
    if (n !== undefined && (n < 1 || n > 12)) return;
    const years: Record<string, number> = {
      재작년: -2,
      작년: -1,
      지난해: -1,
      올해: 0,
      금년: 0,
      내년: 1,
      내후년: 2,
    };
    return point("relative", years[relative[1]]);
  }
  const period = ordinal.exec(raw);
  if (period) {
    const n = nativeRank(period[2]);
    const rank = ["첫", "다음", "마지막"].indexOf(period[1]);
    if (n <= 0 || rank !== (previous?.high ?? -1) + 1) return;
    return point("window:" + n + ":" + period[3], rank);
  }
  const age = ageRank.exec(raw);
  if (age) {
    const n = nativeRank(age[1]);
    if (n > 0) return point("age", n);
    return;
  }
  if (/^\d{4}년?$/u.test(raw)) return point("year", parseInt(raw, 10));
  if (raw.endsWith("분기")) return point("quarter", parseInt(raw, 10));
  if (calendar.exec(raw)?.[0] === raw) return calendarMoment(raw, previous);
  return clockMoment(raw, previous);
}

// Preserve both endpoints and attach the event to the whole interval.
// A following partial date inherits only the last validated endpoint.
function interval(raw: string, previous?: Moment) {
  const range = /^(.+?)부터\s*(.+)까지$/u.exec(raw);
  const start = moment(range?.[1] ?? raw, previous);
  if (!range || !start) return start;
  const end = moment(range[2], start);
  if (!end || end.axis !== start.axis || end.low <= start.high) return;
  return { ...end, low: start.low };
}

function sameUnit(labels: string[]) {
  const units = labels.map(
    (label) =>
      /^\d+(?:,\d{3})*(?:\.\d+)?\s*(명|개|권|건|원|장|회|곳|대|자리|점|%포인트|%)/u.exec(
        label,
      )?.[1],
  );
  return !!units[0] && units.every((unit) => unit === units[0]);
}

// Two dates may modify two nouns that together are the argument of ONE
// predicate. Do not project a predication about the pair onto each event.
// Match case and conjunction boundaries in the original token coordinate
// system before allowing any local or cross-passage recognizer to commit.
export function collectiveDates(s: string, terms: readonly Term[]) {
  if (!dated.test(s) || !terms.some(t => t.tag === "JC" || t.lemma === "및"))
    return false;
  const fields = Array.from(s.matchAll(anchors));
  if (fields.length < 2) return false;
  const last = fields.at(-1)!;
  const suffix = terms.filter(t => t.start >= last.index + last[0].length);
  const role = suffix.findIndex(t => /^(?:JKS|JKO|JX)$/u.test(t.tag));
  if (role < 1 || !suffix.slice(role + 1).some(t =>
    /^(?:VV|VA|VCP|VCN|XSV|XSA)$/u.test(t.tag))) return false;
  const prev = fields.at(-2)!;
  const head = terms.filter(t =>
    t.start >= prev.index + prev[0].length && t.end <= last.index);
  const link = head.at(-1);
  return head.length > 1 && !!link && (link.tag === "JC" || link.lemma === "및") &&
    !head.some(t => /^(?:VV|VA|VCP|VCN|XSV|XSA|EF|EC)$/u.test(t.tag));
}

export function timeline(s: string, separate: boolean): Proposal | undefined {
  if (!dated.test(s) || /비해|비교|보다|대비|반면/u.test(s)) return;
  const dates = Array.from(s.matchAll(anchors));
  if (dates.length < 2) return;
  const labels: string[] = [],
    values: string[] = [];
  let scope: string | undefined;
  let previous: Moment | undefined,
    invalid = "";
  for (const [i, date] of dates.entries()) {
    const raw = date[1];
    const qualified = raw.match(epoch)?.[0];
    if (qualified && i && scope !== qualified) invalid = "서로 다른 달력";
    if (!i) scope = qualified;
    const time = interval(raw.slice(qualified?.length ?? 0), previous);
    const action = s
      .slice(date.index + date[0].length, dates[i + 1]?.index)
      .replace(/(?:[,，]|\s+그리고|\s+and)$/iu, "")
      .trim();
    if (
      !time ||
      unfinishedRange.test(action) ||
      // The next actor before an anchor would be attached to this event.
      // Relative bounds ("이전에") are not exact dates.
      (i + 1 < dates.length &&
        /(?:^|[\s,，])\S+(?:은|는|이|가)$/u.test(action)) ||
      /^(?:이전|이후|이내|직전|직후|무렵|쯤)(?:에|은|는|\s|$)/u.test(action) ||
      (previous && (previous.axis !== time.axis || previous.high >= time.low))
    )
      invalid = "시점, 순서 또는 시간 단위 불일치";
    labels.push(action);
    // The parsed ordinal is for validation only. The presentation and the
    // editor must retain the source calendar, precision and unit.
    values.push(raw);
    previous = time;
  }
  const axis = previous?.axis;
  const orderConflict = !!invalid;
  if (
    labels.some(
      (action) =>
        !action ||
        quantities(action).some((q) =>
          /^(?:이?다|이었다|였다)$/u.test(action.slice(q.end)),
        ) ||
        /^[+\d-]|\d+\s*(?:[가-힣]*원|%|kg|km|톤|명|건|개)/u.test(action),
    ) &&
    !(axis?.startsWith("window:") && sameUnit(labels))
  )
    invalid = "사건이 아닌 수치";
  if (axis === "age" && !values.some((v) => /살|세|되던\s+해/u.test(v)))
    invalid = "나이인지 불분명한 수사";
  if (axis === "clock" && !values.some((v) => /시/u.test(v)))
    invalid = "시각을 특정할 수 없는 시간대";
  // Spoken month names without temporal particles also denote businesses or
  // nouns. Require an explicit temporal marker before interpreting such names.
  if (
    axis === "month" &&
    values.every((v) => /^[가-힣]+월$/u.test(v)) &&
    dates.every((d) => !d[0].includes("월에") && !d[0].includes("월엔"))
  )
    invalid = "명칭과 시점 구분 불가";
  // Standalone month-only sentences can refer to unrelated reporting years.
  // Require a linked series or a fuller date before joining such a pair.
  if (separate && dates.length === 2 && axis === "month")
    invalid = "별개 문장의 월만으로 동일 연도 판단 불가";
  return {
    spec: { family: "timeline", labels, values },
    rule: "동일 시간 단위의 연대순 사건",
    invalid,
    orderConflict,
  };
}
