import {legacyPair} from "../../studies/reading/unit-scale";
import {scaledAmount} from "../v5/semantic";
import { escape, plain } from "./source";
export { diagrams, type Picture } from "./diagrams";
export interface ChartSource {
  owner: string;
  coordinates: readonly { row: number; column: number }[];
  focus?: number;
}

/** Use a single shared zero line, including all-negative and mixed-sign series. */
export function chart(
  head: string[],
  rows: string[][],
  id: string,
  displayLabels?: string[],
  domain?:[number,number],
  marks?: readonly import("../../studies/reading/marks").MeasuredPoint[] | null,
  source?: ChartSource,
): string {
  if (
    head.length !== 2 ||
    rows.length < 2 ||
    rows.length > 14 ||
    (source && source.coordinates.length !== rows.length) ||
    head.some((h) => !plain(h))
  )
    return "";
  const labels = rows.map((r) => plain(r[0]));
  if (
    new Set(labels).size !== rows.length ||
    labels.some(
      (l) =>
        !l ||
        l.length > 40 ||
        !(domain&&l.length===4&&Array.from(l).every(c=>c>='0'&&c<='9'))&&
        /^(?:총계|합계|소계|총합|평균|total|sum|subtotal|average|\d+(?:\.\d+)?)$/i.test(
          l,
        ),
    )
  )
    return "";
  if (
    /^(id|code|코드|연도|번호|학번|연락처|전화|순위|등수|year)$/i.test(
      plain(head[1]),
    )
  )
    return "";
  if(marks===null||marks&&(marks.length!==rows.length||marks.some((m,i)=>
    plain(rows[i][1])!==m.label||m.unit!==marks[0].unit||!Number.isFinite(m.n))))return "";
  const values = marks ? undefined : rows.map((r) =>
    plain(r[1] ?? "").replace("−","-").match(
      legacyPair,
    )??scaledAmount(plain(r[1]??"")),
  );
  if (values?.some((v) => !v || v[2] !== values[0]?.[2])) return "";
  const ns = marks ? marks.map(m=>m.n) : values!.map((v) => Number(v?.[1].replaceAll(",", "")));
  const min = domain?.[0]??Math.min(0, ...ns),
    max = domain?.[1]??Math.max(0, ...ns);
  if(domain&&(min>0||max<0||ns.some(n=>n<min||n>max)))return '';
  if (!Number.isFinite(max - min) || max - min === 0) return "";
  const p = (n: number) => 100 * ((n - min) / (max - min));
  // The bar has a unique pin identity even when a transposed series
  // addresses several cells in one row. Only the proof counts the header.
  const address = (i: number) => {
    if (!source) return "";
    const { row, column } = source.coordinates[i];
    const index = row - 1;
    return ' data-vr="' + escape(source.owner) + '-' + index +
      '" data-vi="' + index + '" data-vc="' + column + '"';
  };
  const emphasis = (i: number) => source?.focus == null ? "" :
    source.coordinates[i].row - 1 === source.focus ? ";background:var(--accent)" : ";background:var(--muted)";
  const bars = ns.map(
    (n, i) =>
      '<div class="bar" tabindex="0" data-row="' +
      id +
      "-" +
      i +
      '"' + address(i) + '><span>' +
      escape(displayLabels?.[i] ?? labels[i]) +
      '</span><span class="track"><i style="left:' +
      Math.min(p(0), p(n)) +
      "%;width:" +
      Math.abs(p(n) - p(0)) +
      "%" + emphasis(i) + '"></i><b style="left:' +
      p(0) +
      '%"></b></span><strong>' +
      escape(plain(rows[i][1])) +
      "</strong></div>",
  );
  return (
    '<figure class="chart" aria-label="' +
    escape(plain(head[1])) +
    '"><figcaption>' +
    escape(plain(head[1])) +
    "</figcaption>" +
    bars.join("") +
    "</figure>"
  );
}
