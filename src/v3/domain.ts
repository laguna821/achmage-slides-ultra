import type { ChartKind, DataProfile } from "./profile";

// Each series retains its original row ids. Only the calendar is sorted.
export interface SeriesDomain {
  times: string[];
  offsets: number[];
  series: [string, number[]][];
  per: number[][];
}

export function seriesDomain(
  rows: string[][],
  time: number,
  group: number,
  dateKey: (s: string) => number,
): SeriesDomain | null | undefined {
  const dates = rows.map((r) => {
    const date = r[time].trim();
    // The final punctuation of a dotted day is optional in the calendar key.
    // Never normalize the source label printed on the axis or in a tooltip.
    const dottedDay = /^\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.$/.test(date);
    return dateKey(dottedDay ? date.slice(0, -1) : date);
  });
  // Leave categorical periods (Q1, Q2, ...) on the existing ordinal path.
  // A malformed or partially populated calendar cannot use that fallback.
  if (!dates.some(Number.isFinite))
    return rows.some((r) => /^\d{4}[.년/-][\d.년월일/\s-]*$/.test(r[time])) ? null : undefined;
  const precision = (s: string) => s.match(/\d+/g)?.length;
  const level = precision(rows[0][time]);
  const groups = new Map<string, number[]>();
  const byDate = new Map<number, { label: string; rows: Map<string, number> }>();
  for (const [i, row] of rows.entries()) {
    const instant = dates[i], name = row[group], label = row[time];
    if (!Number.isFinite(instant) || precision(label) !== level) return null;
    const day = byDate.get(instant) ?? { label, rows: new Map<string, number>() };
    if (day.rows.has(name)) return null;
    day.rows.set(name, i);
    byDate.set(instant, day);
    const ids = groups.get(name) ?? [];
    ids.push(i);
    groups.set(name, ids);
  }
  if (byDate.size < 2 || byDate.size * groups.size !== rows.length) return null;
  const series = Array.from(groups);
  const ordered = Array.from(byDate).sort(([a], [b]) => a - b);
  const first = ordered[0][0], span = ordered[ordered.length - 1][0] - first;
  return {
    times: ordered.map(([, day]) => day.label),
    offsets: ordered.map(([instant]) => (instant - first) / span),
    series,
    per: ordered.map(([, day]) => series.map(([name]) => day.rows.get(name)!)),
  };
}

// Group by the source key only. A point edit can leave the group's original
// caption in place. A complete rename must provide a single, distinct alias.
export function seriesNames(domain: SeriesDomain, labels: string[]) {
  const owners = new Map<string, string>();
  for (const [source, ids] of domain.series) {
    const aliases = new Set(ids.map((i) => labels[i]));
    if (aliases.size > 1 && !aliases.has(source)) return false;
    for (const alias of aliases) {
      const key = alias?.normalize("NFKC").trim().replace(/\s+/gu, " ").toLowerCase();
      if (!key || (owners.has(key) && owners.get(key) !== source)) return false;
      owners.set(key, source);
    }
  }
  return true;
}

// numeric() has checked the complete token and unit. Compare its significant
// digits to the shortest round trip before plotting the parsed number.
export function represented(raw: string, n: number) {
  const token = raw.trim().replaceAll(",", "").match(/^[+-]?(\d+)(?:\.(\d+))?/);
  if (!token || !Number.isFinite(n)) return false;
  const fraction = token[2] ?? "";
  const digits = (token[1] + fraction).replace(/^0+/, "");
  if (!digits) return n === 0;
  const [coefficient, exponent] = Math.abs(n).toExponential().split("e");
  return (
    (n < 0) === (token[0][0] === "-") &&
    +exponent === digits.length - fraction.length - 1 &&
    coefficient.replace(".", "") === digits.replace(/0+$/, "")
  );
}

// Pick precision from the interval, then verify the printed values. A quarter
// step may need extra decimal places. Scientific notation keeps the same unit.
export function axisTicks(lo: number, hi: number) {
  const span = hi - lo, step = span / 4;
  if (!Number.isFinite(span) || span < 0 || (span > 0 && !step)) return;
  const values = Array.from({ length: 5 }, (_, i) => i === 4 ? hi : lo + step * i);
  const magnitude = Math.max(Math.abs(lo), Math.abs(hi));
  const tolerance = Math.min(step / 1000, Number.EPSILON * magnitude * 4);
  const exponent = Math.floor(Math.log10(step || magnitude || 1));
  for (const scientific of [false, true]) {
    const precision = scientific ? Math.floor(Math.log10(magnitude || 1)) - exponent : -exponent;
    for (let digits = Math.max(0, precision); digits <= 12; digits++) {
      const labels = values.map((v) => {
        const s = scientific ? v.toExponential(digits) : v.toFixed(digits);
        return +s === 0 ? "0" : s;
      });
      if (labels.every((s, i) =>
        s.length <= 13 && Math.abs(+s - values[i]) <= tolerance &&
        (!span || !i || +s > +labels[i - 1]),
      )) return labels;
    }
  }
}

// Column assignment alone does not choose a chart. Keep the companion
// quantity in an automatic projection, including when the first choice fails.
// Every encoding must resolve its inputs, even one without a printed axis.
export function seriesMeasures(
  p: DataProfile,
  k: ChartKind,
  chosen: boolean,
  boardPrimary?: "bullet",
) {
  const c = p.cols;
  // Only a board that already includes the target comparison can also
  // show the observed values over time or their ordering at each date.
  const companion = boardPrimary === "bullet" &&
    (k === "slope" || k === "line" || k === "barRace");
  if (!chosen && (
    (c.total != null && k !== "skyline") ||
    (c.target != null && k !== "bullet" && !companion) ||
    (c.rank != null && (k !== "bump" || c.value != null))
  )) return false;
  const columns = k === "bump" ? [c.rank] : [c.value];
  if (k === "bullet") columns.push(c.target);
  if (k === "skyline") columns.push(c.total);
  return columns.every((col) => {
    if (col == null) return false;
    const data = p.numbers[col];
    return data.length === p.rows.length &&
      data.every((n, i) => represented(p.rows[i][col], n)) &&
      !!axisTicks(Math.min(...data), Math.max(...data));
  });
}

// Full dates use the 18px SVG date alphabet. Check the space between actual
// marks even when a long sequence only prints the two outer date labels.
export function timeAxis(domain: SeriesDomain, left: number, right: number, markWidth: number) {
  const widths = domain.times.map((s) => Array.from(s).reduce(
    (w, ch) => w + (/[년월일]/u.test(ch) ? 18 : /\d/.test(ch) ? 12 : 7), 0,
  ));
  left = Math.max(left, 6 + widths[0] / 2);
  right = Math.min(right, 794 - widths[widths.length - 1] / 2);
  if (right <= left) return;
  const x = domain.offsets.map((f) => left + (right - left) * f);
  const all = x.length < 7;
  if (x.some((v, i) => i > 0 && v - x[i - 1] <
    Math.max(markWidth + 2, all ? 6 + (widths[i] + widths[i - 1]) / 2 : 0),
  )) return;
  return { left, right, x };
}

// A dated list needs both labels per row. In a race the frame shows the date.
export function markLabel(name: string, date: string, h: number) {
  const em = (s: string) => Array.from(s).reduce(
    (n, ch) => n + (/\d/.test(ch) ? 0.64 : /[-./ ]/.test(ch) ? 0.4 : 1.04), 0,
  );
  const width = 158, preferred = Math.min(22, (h - 4) / 1.22);
  const full = date ? name + " " + date : name;
  const fit = Math.min(preferred, Math.floor(width / em(full)));
  if (fit >= 16) return { size: fit, lines: [full] };
  if (!date || h < 38) return;
  const size = Math.min(20, Math.floor(width / Math.max(em(name), em(date))), Math.floor((h - 5) / 2.2));
  if (size >= 14) return { size, lines: [name, date] };
}
