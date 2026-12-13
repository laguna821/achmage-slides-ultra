import type { DiagramSpec } from "../v2/atlas";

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
const instant =
  "(?:" +
  [
    calendar.source,
    relativeYear.source,
    clockWord.source,
    ...weekdays,
    ordinal.source,
    ageWord.source,
  ].join("|") +
  ")";
const stamp =
  "(?:in\\s+)?(" +
  instant +
  "(?:부터\\s*" +
  instant +
  "까지)?)" +
  particle.source +
  "(?:\\s*[:：,，—–-]\\s*|\\s+)";
export const dated = new RegExp(
  "^(?:[^,，]{1,28}?(?:은|는|이|가)\\s+)?" + stamp,
  "iu",
);
export const startsWithDate = new RegExp("^" + stamp, "iu");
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

export function timeline(s: string, separate: boolean): Proposal | undefined {
  if (!dated.test(s) || /비해|비교|보다|대비|반면/u.test(s)) return;
  const dates = Array.from(s.matchAll(anchors));
  if (dates.length < 2) return;
  const labels: string[] = [],
    values: string[] = [];
  let previous: Moment | undefined,
    invalid = "";
  for (const [i, date] of dates.entries()) {
    const raw = date[1];
    const time = interval(raw, previous);
    const action = s
      .slice(date.index + date[0].length, dates[i + 1]?.index)
      .replace(/(?:[,，]|\s+그리고|\s+and)$/iu, "")
      .trim();
    if (
      !time ||
      unfinishedRange.test(action) ||
      // The next actor before an anchor would be attached to this event.
      // Relative bounds ("이전에") are not exact dates.
      (i + 1 < dates.length && /(?:^|[\s,，])\S+(?:은|는)$/u.test(action)) ||
      /^(?:이전|이후|이내|직전|직후|무렵|쯤)(?:에|은|는|\s|$)/u.test(action) ||
      (previous && (previous.axis !== time.axis || previous.high >= time.low))
    )
      invalid = "시점, 순서 또는 시간 단위 불일치";
    labels.push(action);
    values.push(/^\d{4}년$/u.test(raw) ? raw.slice(0, -1) : raw);
    previous = time;
  }
  const axis = previous?.axis;
  const orderConflict = !!invalid;
  if (
    labels.some(
      (action) =>
        !action ||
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
