import {legacyPair} from "../../studies/reading/unit-scale";
import {scaledAmount} from "../v5/semantic";
import { normalizeSankey, bindPele } from "../v3/peleMarks";
import { parse, render } from "pele";
import { bindRoutes } from "../v3/routes";
import { escape, plain } from "./source";

export interface Picture {
  html: string;
  detail: boolean;
  /** View box scaled to a readable 16px at the least legible label. */
  minimum: {width:number; height:number};
}
export function diagrams(
  source: string,
  id: string,
  font: string,
  size: number,
  width: number,
  height: number,
): Picture[] {
  // Set time explicitly. A diagram with relative dates must not shift at midnight.
  const px = Math.max(18, Math.round(size * 0.85));
  const normalized = normalizeSankey(source);
  const model = parse(normalized.source, { limit: 100000, maxEdges: 900 });
  const result = render(model, {
    idPrefix: id + "-",
    fontFamily: font,
    fontSize: px,
    padding: 20,
    now: 0,
    links: false,
    images: false,
    autoDirection: false,
    responsive: false,
    limit: 100000,
    maxEdges: 900,
    outputLimit: 3000000,
  });
  const root = new DOMParser().parseFromString(
    result.svg,
    "image/svg+xml",
  ).documentElement;
  if (
    root.localName !== "svg" ||
    root.querySelector(
      "script,style,foreignObject,iframe,image,a,animate,animateTransform,set",
    )
  )
    return [];
  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    for (const attr of Array.from(el.attributes)) {
      if (
        /^on/i.test(attr.name) ||
        (/href/i.test(attr.name) && !attr.value.startsWith("#")) ||
        /@import|url\((?!#)|javascript:/i.test(attr.value)
      )
        return [];
    }
  }
  bindRoutes(root, model);
  bindPele(root, model, normalized.labels);
  const [x, y, w, h] = (root.getAttribute("viewBox") ?? "")
    .split(/[ ,]+/)
    .map(Number);
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return [];
  root.removeAttribute("width");
  root.removeAttribute("height");
  const target = Math.max(18, size * 0.72);
  const scale = Math.min(width / w, height / h);
  const sizes = Array.from(root.querySelectorAll("text"))
    .map((t) => Number.parseFloat(t.getAttribute("font-size") ?? ""))
    .filter((n) => n > 0);
  const minSize = Math.min(px, ...sizes);
  const tileW = (width * minSize) / target,
    tileH = (height * minSize) / target;
  const columns = Math.max(1, Math.ceil((w - tileW) / (0.88 * tileW)) + 1);
  const rows = Math.max(1, Math.ceil((h - tileH) / (0.88 * tileH)) + 1);
  const out: Picture[] = [];
  function add(box: number[]) {
    const index = out.length;
    root.setAttribute("viewBox", box.join(" "));
    const copy = root.cloneNode(true) as SVGSVGElement;
    if (index) {
      for (const el of Array.from(copy.querySelectorAll("[id]"))) {
        const old = el.id;
        el.id = old + "-t" + index;
        for (const target of Array.from(copy.querySelectorAll("*"))) {
          for (const a of Array.from(target.attributes)) {
            if (a.value.includes("#" + old))
              target.setAttribute(
                a.name,
                a.value.replaceAll("#" + old, "#" + el.id),
              );
          }
        }
      }
    }
    const svg = new XMLSerializer().serializeToString(copy);
    out.push({
      html:
        '<figure class="diagram" tabindex="0" role="button" aria-label="Zoom diagram" data-detail="' +
        index +
        '" style="height:' +
        height +
        'px">' +
        svg +
        "</figure>",
      detail: index > 0,
      minimum:{width:16*box[2]/minSize,height:16*box[3]/minSize},
    });
  }
  add([x, y, w, h]);
  if (
    scale * minSize < target &&
    rows * columns <= 96 &&
    rows * columns * result.svg.length <= 24000000
  ) {
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < columns; i++) {
        add([
          x + (Math.max(0, w - tileW) * i) / Math.max(columns - 1, 1),
          y + (Math.max(0, h - tileH) * j) / Math.max(1, rows - 1),
          Math.min(w, tileW),
          Math.min(h, tileH),
        ]);
      }
  }
  return out;
}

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
