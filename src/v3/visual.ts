import { comparisonBarWidth, facetSafe, type PairPlan, type TrendFocus } from "./selection";
import { escape } from "../v2/htmlEscape";
import { axisTicks, markLabel, represented, seriesMeasures, timeAxis } from "./domain";
import {
  chartNames,
  pointAxes,
  dateKey,
  type DataProfile,
  type ChartKind,
  type VisualPatch,
} from "./profile";
import { geography, place, region } from "./geography";
const tau = 2 * Math.PI,
  round = (x: number) => Math.round(x * 100) / 100;
// Compare squared distances in SVG hundredths so tangency is exact.
const insideRadius = (dx: number, dy: number, radius: number) =>
  Math.round(dx * 100) ** 2 + Math.round(dy * 100) ** 2 < (radius * 100) ** 2;
const fmt = (n: number) =>
  new Intl.NumberFormat("ko-KR", { maximumFractionDigits: 3 }).format(n);
const shorten = (s: string, n = 11) =>
  Array.from(s).length > n
    ? Array.from(s)
        .slice(0, n - 1)
        .join("") + "…"
    : s;
const distinct = (xs: string[]) => Array.from(new Set(xs));
const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0);
function groups<T>(xs: T[], fn: (v: T) => string) {
  const m = new Map<string, T[]>();
  for (const v of xs) {
    const k = fn(v);
    if (!m.has(k)) m.set(k, []);
    m.get(k)!.push(v);
  }
  return Array.from(m);
}
function range(xs: number[], zero = false) {
  let lo = zero ? 0 : Infinity,
    hi = zero ? 0 : -Infinity;
  for (const x of xs) {
    lo = Math.min(lo, x);
    hi = Math.max(hi, x);
  }
  return (v: number) => (hi === lo ? 0.5 : (v - lo) / (hi - lo));
}
function arc(
  cx: number,
  cy: number,
  r: number,
  a: number,
  b: number,
  inner = 0,
) {
  b = Math.min(b, a + tau - 0.0001);
  const at = (i: number, t: number) =>
    [round(cx + i * Math.sin(t)), round(cy - i * Math.cos(t))].join(" ");
  const large = b - a > Math.PI ? 1 : 0;
  return (
    "M" +
    at(r, a) +
    "A" +
    [r, r, 0, large, 1, at(r, b)].join(" ") +
    (inner
      ? "L" +
        at(inner, b) +
        "A" +
        [inner, inner, 0, large, 0, at(inner, a)].join(" ")
      : "L" + cx + " " + cy) +
    "Z"
  );
}
const a = "var(--accent)",
  ink = "var(--ink)",
  paper = "var(--paper)",
  line = "var(--border)",
  key = "var(--key)";
const colors = [
  "var(--series-1, var(--accent))",
  "var(--series-2, var(--key))",
  "var(--series-3, color-mix(in srgb,var(--accent) 62%,var(--paper)))",
  "var(--series-4, color-mix(in srgb,var(--key) 54%,var(--paper)))",
  "var(--series-muted, color-mix(in srgb,var(--ink) 45%,var(--paper)))",
];
const color = (i: number) => colors[i % colors.length];
function txt(
  x: number,
  y: number,
  s: string,
  anchor = "middle",
  size = 21,
  fill = ink,
) {
  return (
    '<text x="' +
    round(x) +
    '" y="' +
    round(y) +
    '" text-anchor="' +
    anchor +
    '" font-size="' +
    size +
    '" font-weight="620" fill="' +
    fill +
    '">' +
    escape(s) +
    "</text>"
  );
}
const rect = (x: number, y: number, w: number, h: number, c: string, r = 5) =>
  '<rect x="' +
  round(x) +
  '" y="' +
  round(y) +
  '" width="' +
  round(Math.max(0, w)) +
  '" height="' +
  round(Math.max(0, h)) +
  '" rx="' +
  round(Math.min(r, Math.max(0, w) / 2, Math.max(0, h) / 2)) +
  '" fill="' +
  c +
  '"/>';
const dot = (x: number, y: number, r: number, c: string) =>
  '<circle cx="' +
  round(x) +
  '" cy="' +
  round(y) +
  '" r="' +
  round(r) +
  '" fill="' +
  c +
  '"/>';
const path = (d: string, fill = "none", stroke = "none", sw = 0) =>
  '<path d="' +
  d +
  '" fill="' +
  fill +
  '" stroke="' +
  stroke +
  '" stroke-width="' +
  sw +
  '" stroke-linejoin="round" stroke-linecap="round" fill-rule="evenodd"/>';
const seg = (x: number, y: number, u: number, v: number, c = line, w = 2) =>
  path(
    "M" + [x, y].map(round).join(" ") + "L" + [u, v].map(round).join(" "),
    "none",
    c,
    w,
  );
const poly = (ps: number[][]) =>
  "M" + ps.map((p) => p.map(round).join(" ")).join("L");
// Position and identity stay on the owning mark. The legend and every
// point use the same shape even in monochrome or when colors repeat.
function seriesMark(index: number, x: number, y: number, r: number, fill: string) {
  if (index === 0) return dot(x, y, r, fill);
  if (index === 1) return rect(x - r, y - r, r * 2, r * 2, fill, 1);
  const d = r * 1.12;
  if (index === 2)
    return path(poly([[x,y-d],[x+d,y],[x,y+d],[x-d,y]])+"Z",fill);
  if (index === 3 || index === 4) {
    const side = index === 3 ? d : -d;
    return path(poly([[x,y-side],[x+d,y+side*.8],[x-d,y+side*.8]])+"Z",fill);
  }
  const a = d * .35;
  const cross = [[-a,-d],[a,-d],[a,-a],[d,-a],[d,a],[a,a],[a,d],[-a,d],[-a,a],[-d,a],[-d,-a],[-a,-a]];
  const points = cross.map(([i,j]) => index === 5
    ? [x+i,y+j]
    : [x+(i-j)*Math.SQRT1_2,y+(i+j)*Math.SQRT1_2]);
  return path(poly(points)+"Z",fill);
}
// Tied observations keep distinct row targets at the same coordinate.
// Paint the sectors above all paths so a later line cannot mask a peer.
function sharedPoint(x: number, y: number, n: number, index: number, fill: string) {
  const end = (k: number) => {
    const a = (2 * Math.PI * (k % n)) / n;
    return round(x + 8 * Math.sin(a)) + "," + round(y - 8 * Math.cos(a));
  };
  const d = "M" + round(x) + "," + round(y) + "L" + end(index) +
    "A8,8 0 0 1 " + end(index + 1) + "Z";
  return path(d, fill, paper, 1);
}
export function paintChart(
  p: DataProfile,
  k: ChartKind,
  id: string,
  edit: VisualPatch = {},
  labels?: string[],
  preserveSource = false,
  boardPrimary?: "bullet",
  facets = false,
  focus?: TrendFocus,
  pair?: PairPlan,
  rowColor?:(index:number)=>string|undefined,
  style?:import("../studio7/advanced").GraphStyle,
) {
  const { head, rows, cols: c, numbers: num, unit, metrics, observations } = p;
  if (observations && !seriesMeasures(p, k, edit.kind === k, boardPrimary)) return "";
  let clipped = false;
  const short = (s: string, n = 11) => {
    const shown = shorten(s, n);
    if (shown !== s) clipped = true;
    return shown;
  };
  const n = rows.length,
    all = rows.map((_, i) => i),
    v = k === "bump" ? c.rank! : k === "candlestick" ? c.close! : (c.value ?? c.rank ?? c.close ?? -1),
    values = num[v] ?? [],
    val = (i: number) => values[i],
    label = c.label ?? c.region ?? c.group ?? c.time ?? 0;
  const name = (i: number) => labels?.[i] ?? rows[i][label],
    at = (i: number) => rows[i][c.time!],
    seriesField = c.label ?? c.group ?? (c.time!=null?c.region:undefined),
    item = (i: number) => (seriesField == null ? "" : rows[i][seriesField]);
  // A display alias may change one point without changing membership.
  // Keep stable group keys for geometry, keyboard and cross-highlighting.
  const caption = (key: string, ids: number[]) =>
    key && labels && ids.every((i) => name(i) === name(ids[0]))
      ? name(ids[0])
      : key;
  const raw = (i: number) =>
    v < 0
      ? ""
      : format(val(i),rows[i][v] + (unit[v] && !rows[i][v].endsWith(unit[v]) ? unit[v] : ""),unit[v]);
  const hi = values.reduce((m, y) => Math.max(m, y), 0),
    total = sum(values),
    norm = range(values, true);
  const format=(x:number,original:string,suffix="")=>{
    if(!style||!Number.isFinite(x)||style.precision==null&&!style.comma&&!style.unit)return original;
    const places=style.precision;
    return x.toLocaleString("en-US",{useGrouping:!!style.comma,minimumFractionDigits:places??0,maximumFractionDigits:places??12})+(style.unit||suffix);
  };
  const horizontal=["bar","dumbbell","lollipop","bullet","barRace"].includes(k);
  const linePlot=k==="line"||k==="slope";
  const styledRange=style&&(horizontal||linePlot)&&(style.lo!=null||style.hi!=null||style.step!=null);
  const gridLine=(x:number,y:number,x2:number,y2:number)=>style?.grid==="none"?"":seg(x,y,x2,y2,style?.gridColor??line,style?.gridWidth??1.5).replace("<path ",style?.grid==="dashed"?'<path stroke-dasharray="8 5" ':style?.grid==="dotted"?'<path stroke-dasharray="1 5" ':"<path ");
  const angled=(s:string,x:number,y:number)=>style?.angle?s.replace("<text ",'<text transform="rotate('+style.angle+' '+x+' '+y+')" '):s;
  const tickCount=(min:number,max:number)=>style?.step?Math.min(40,Math.floor((max-min)/style.step+1e-7)):4;
  const axisTick=(min:number,max:number,j:number)=>min+(style?.step??(max-min)/4)*j;
  let out = "",
    counter = 0;
  const paint = (i: number) =>
    edit.focus === i ? a : edit.focus != null ? "var(--muted)" : color(i);
  function mark(
    indices: number | number[],
    html: string,
    x: number,
    y: number,
    effect: string,
    title?: string,
    group?: string,
    field = v,
  ) {
    const ids = typeof indices === "number" ? [indices] : indices,
      i = ids[0];
    if (!ids.length) return html;
    const text =
      title ??
      [name(i), c.time != null && label !== c.time ? at(i) : "", raw(i)]
        .filter(Boolean)
        .join(" · ");
    const seq = counter++;
    const custom = ids.length===1?rowColor?.(i):undefined;
    const tint = custom&&/^#[0-9a-f]{6}$/i.test(custom)
      ? ' style="'+["accent","series-1","series-2","series-3","series-4","series-muted"].map(k=>"--"+k+":"+custom).join(";")+'"'
      : "";
    return (
      '<g'+tint+(style&&edit.focus!=null&&!ids.includes(edit.focus)?' opacity=".3"':'')+' data-vm="' +
      seq +
      '" data-vr="' +
      ids.map((j) => id + "-" + j).join(" ") +
      '" data-vi="' +
      ids.join(" ") +
      '" data-vc="' +
      field +
      '" data-vx="' +
      round(x) +
      '" data-vy="' +
      round(y) +
      '" data-ve="' +
      effect +
      '" data-vl="' +
      escape(text) +
      '"' +
      (group ? ' data-vg="' + escape(group) + '"' : "") +
      ' role="img" aria-label="' +
      escape(text) +
      '">' +
      html +
      "</g>"
    );
  }
  function legend(i: number, j: number, x = 458, y = 72, step = 48) {
    if(style?.legend==="none")return "";
    if(style?.legendOrder)j=n-1-j;
    const cy = y + step * j;
    const label=style?.names?.[i]||name(i);
    if(style?.legend==="top"||style?.legend==="bottom"){
      const cols=Math.min(n,4),cell=770/cols,tx=22+j%cols*cell,ty=(style.legend==="top"?-32-34*Math.floor((n-1)/cols):462)+34*Math.floor(j/cols);
      return mark(i,dot(tx,ty-6,7,paint(i))+txt(tx+12,ty,short(label,9)+(style.label==="none"?"":" "+raw(i)),"start",style.legendSize??17),tx,ty,"list");
    }
    if(style?.legend==="left"&&k!=="segmented")x=30;
    return mark(
      i,
      dot(x, cy - 6, 7, paint(i)) +
        txt(x + 19, cy, short(label, 9), "start",style?.legendSize??21) +
        (style?.label==="none"?"":txt(style?.legend==="left"&&k!=="segmented"?351:768, cy, short(raw(i), 9), "end", style?.labelSize??21, key)),
      x,
      cy,
      "list",
    );
  }
  const grid = (left = 76, right = 764) => {
    for (let j = 0; j <= 4; j++)
      out += seg(left, 364 - 82 * j, right, 364 - 82 * j, line, 1.5);
  };
  const scale = (xs: number[], zero = false) => {
    const f = range(xs, zero);
    return (x: number) => 360 - f(x) * 310;
  };
  if (pair) {
    if (c.before==null||v<0||k!=="dumbbell"||pair.row<0||pair.row>=n||edit.focus!=null) return "";
    out+=seg(400,12,400,412,line,2);
    for(const [side,column] of [c.before,v].entries()){
      const offset=side*400;
      const title=head[column], u=unit[column];
      const header=u&&!title.includes(u)&&!rows[0][column].endsWith(u)?title+" ("+u+")":title;
      out+='<g data-compare-side="side-'+(side?"b":"a")+'">'+
        txt(offset+200,39,header,"middle",side?25:23,side?key:ink)+
        seg(offset+114,66,offset+114,402,line,1.5);
      for(const i of all){
        const cy=66+(i+.5)*336/n, h=Math.min(38,190/n);
        const x=offset+114, w=num[column][i]/pair.maximum*comparisonBarWidth;
        const strong=i===pair.row, shade=strong?(side?a:key):"var(--muted)";
        const text=(pos:number,s:string)=> {
          const node=txt(pos,cy+6,s,"end",18,strong?ink:"var(--muted)");
          return strong?node.replace('font-weight="620"','font-weight="820"'):node;
        };
        const cell=rows[i][column];
        out+=mark(i,text(offset+102,name(i))+rect(x,cy-h/2,w,h,shade,2)+text(offset+386,cell),
          x+w,cy,"grow",[name(i),header,cell].join(" · "),name(i),column);
      }
      out+="</g>";
    }
  } else if (facets && k === "line" && observations) {
    if (!facetSafe(p)) return "";
    const { series, per, times, offsets } = observations;
    const last=focus?.mode==="last";
    const focused=new Set(edit.focus==null&&(last||focus?.mode==="all")?focus.labels:[]);
    const first=last?per.length-2:0;
    const lo = Math.min(...values), top = Math.max(...values), span = top-lo;
    const panels = Math.ceil(series.length/2), height = 420/panels;
    if (!Number.isFinite(span) || span <= 0) return "";
    for (let j=0; j<series.length; j++) {
      const [group, ids] = series[j], heading = caption(group,ids);
      const selected=focused.has(group);
      if (Array.from(heading).length>15) return "";
      const left = j%2*400+84, right = j%2*400+380, y0 = Math.floor(j/2)*height+38;
      const y1 = (Math.floor(j/2)+1)*height-30;
      const x = (i:number) => left + (right-left)*offsets[i];
      const y = (v:number) => y1-(v-lo)/span*(y1-y0);
      out += '<g data-series-panel="'+j+'" data-domain="'+lo+','+top+'">' +
        (selected?txt(left,y0-13,heading,"start",22,a).replace('font-weight="620"','font-weight="820"'):
          txt(left,y0-13,heading,"start",19,key)) +
        txt(left-9,y0+5,String(top),"end",16) + txt(left-9,y1+5,String(lo),"end",16) +
        txt(left,y1+23,times[0],"start",16) + txt(right,y1+23,times[times.length-1],"end",16) +
        seg(left,y0,right,y0,line,1.6) + seg(left,y1,right,y1,line,1.6);
      if(last){
        const width=(s:string)=>Array.from(s).reduce((n,c)=>n+(/[년월일]/u.test(c)?16:/\d/.test(c)?11:6),0);
        const mid=x(first), half=width(times[first])/2+5;
        if(mid-half>left+width(times[0])&&mid+half<right-width(times[times.length-1]))
          out+=txt(mid,y1+23,times[first],"middle",16);
      }
      if (lo<0 && top>0) out+=seg(left,y(0),right,y(0),ink,1);
      for (let h=1; h<per.length; h++){
        const strong=selected&&h>first;
        out+=seg(x(h-1),y(val(per[h-1][j])),x(h),y(val(per[h][j])),strong?a:key,strong?5.5:3)
          .replace("<path ",'<path data-trace-start="'+offsets[h-1]+'" data-trace-end="'+offsets[h]+'" ');
      }
      for (let h=0; h<per.length; h++) {
        const i=per[h][j], px=x(h), py=y(val(i));
        const strong=selected&&h>=first;
        out+=mark(i,dot(px,py,strong?7:5,edit.focus===i||strong?a:key),px,py,"cross",
          [heading,at(i),raw(i)].join(" · "),group).replace("<g ",'<g data-trace-time="'+offsets[h]+'" ');
      }
      out+="</g>";
    }
  } else if (k === "timeline") {
    const starts = all.map((i) => dateKey(rows[i][c.start!])),
      ends = all.map((i) => dateKey(rows[i][c.end!])),
      x = range([...starts, ...ends]),
      h = 325 / n;
    for (let t = 0; t < 5; t++)
      out += seg(183 + t * 142, 45, 183 + t * 142, 376);
    for (const i of all) {
      const left = 183 + 568 * x(starts[i]),
        right = 183 + 568 * x(ends[i]),
        y = 49 + (i + 0.5) * h;
      const related = all
        .filter((j) => starts[j] <= ends[i] && ends[j] >= starts[i])
        .map((j) => id + "-" + j)
        .join(" ");
      out += mark(
        i,
        txt(160, y + 7, short(name(i), 9), "end") +
          rect(
            left,
            y - h * 0.26,
            Math.max(right - left, 4),
            h * 0.52,
            paint(i),
            11,
          ),
        left,
        y,
        "interval",
        name(i) + " · " + rows[i][c.start!] + " – " + rows[i][c.end!],
      ).replace("<g ", '<g data-overlap="' + related + '" ');
    }
    out +=
      txt(
        183,
        405,
        rows[starts.indexOf(Math.min(...starts))][c.start!],
        "start",
        20,
      ) +
      txt(751, 405, rows[ends.indexOf(Math.max(...ends))][c.end!], "end", 20);
  } else if (
    k === "pie" ||
    k === "donut" ||
    k === "waffle" ||
    k === "segmented" ||
    k === "radialBar" ||
    k === "gauge"
  ) {
    let offset = 0;
    const ring = k === "radialBar",
      gauge = k === "gauge";
    if (gauge)
      out += path(arc(400, 295, 255, -Math.PI / 2, Math.PI / 2, 208), line);
    for (const i of all) {
      const f = gauge || ring ? val(i) / num[c.target!][i] : val(i) / total,
        begin = offset;
      offset += f;
      let x = 215,
        y = 215,
        s = "",
        title = name(i) + " · " + raw(i);
      if (gauge || ring)
        title += " / " + rows[i][c.target!] + " · " + fmt(f * 100) + "%";
      if (k === "waffle") {
        for (
          let j = Math.round(100 * begin);
          j < Math.round(100 * offset);
          j++
        ) {
          x = 50 + (j % 10) * 36;
          y = 365 - Math.floor(j / 10) * 36;
          const side=36-(style?.gap??6);s += rect(x-side/2,y-side/2,side,side,paint(i),style?.radius??6);
        }
      } else if (k === "segmented") {
        x = 40 + 720 * begin;
        y = 110;
        s = rect(x, 65, Math.max(0, 720 * f - 2), 88, paint(i), 6);
        x += 360 * f;
      } else if (gauge) {
        const t = Math.PI * (Math.min(f, 1) - 0.5);
        x = 400 + 189 * Math.sin(t);
        y = 295 - 189 * Math.cos(t);
        s =
          path(arc(400, 295, 255, -Math.PI / 2, t, 208), a) +
          seg(400, 295, x, y, key, 8) +
          dot(400, 295, 13, key) +
          txt(400, 362, fmt(100 * f) + "%", "middle", 47) +
          txt(400, 404, short(title, 38));
      } else {
        const r = ring ? 174 - (i * 145) / n : 178,
          t = ring ? 0 : begin * tau,
          u = t + f * tau,
          inside = ring ? r - 112 / n : k === "pie" ? 0 : style?.ring!=null?r*(1-style.ring/100):116;
        if (ring) s += path(arc(x, y, r, 0, tau, inside), line);
        if (f > 0) s += path(arc(x, y, r, t, u, inside), paint(i), paper, 2);
        x += (Math.sin((t + u) / 2) * (r + inside)) / 2;
        y -= (Math.cos((t + u) / 2) * (r + inside)) / 2;
      }
      out += mark(
        i,
        s,
        x,
        y,
        gauge
          ? "needle"
          : k === "waffle"
            ? "cells"
            : k === "segmented"
              ? "span"
              : "orbit",
        title,
      );
      if (!gauge)
        out += legend(
          i,
          i,
          k === "segmented" ? 92 : 449,
          k === "segmented" ? 192 : 60,
          Math.min(56, (k === "segmented" ? 214 : 339) / n),
        );
    }
    if (k === "donut") out += txt(215, 226, style?.center||format(total,fmt(total)+unit[v],unit[v]), "middle", style?.labelSize??38);
  } else if (
    ["bar", "lollipop", "bullet", "dumbbell", "funnel", "barRace"].includes(k)
  ) {
    const frames: [string, number[]][] =
      k !== "barRace"
        ? [["", all]]
        : observations
          ? observations.times.map((t, i) => [t, observations.per[i].slice()])
          : groups(all, at).sort(
            ([x], [y]) => dateKey(x) - dateKey(y) || +x - +y || 0,
          );
    const peer = k === "bullet" ? c.target : k === "dumbbell" ? c.before : undefined,
      xs=[0,...values,...(peer!=null?num[peer]:[])],
      min=styledRange?style?.lo??Math.min(...xs):Math.min(...xs),max=styledRange?style?.hi??Math.max(...xs):Math.max(...xs),
      domain=range([min,max]);
    if(horizontal&&style&&(styledRange||style.grid&&style.grid!=="none"))for(let i=0;i<=tickCount(min,max);i++){
      const x=axisTick(min,max,i),tx=190+470*domain(x);
      out+=gridLine(tx,50,tx,398)+angled(txt(tx,424,fmt(+x.toFixed(6)),"middle",style.axisSize??15),tx,424);
    }
    for (const [fi, [frame, ids]] of frames.entries()) {
      if (k === "barRace") ids.sort((u, w) => val(w) - val(u) || u - w);
      const h = 340 / ids.length;
      let part = frame ? txt(740, 38, frame, "end", 27, key) : "";
      for (const [j, i] of ids.entries()) {
        let y = 56 + (j + 0.5) * h,
          x = 190 + 470 * domain(val(i)),
          s = "",
          title =
            name(i) +
            (c.time != null && c.time !== label ? " · " + at(i) : "") +
            " · " +
            raw(i);
        const b = 190 + 470 * domain(0),
          th = Math.min(h*.94,style?.weight??(style?.gap!=null?h*(1-style.gap/100):Math.min(36,h*.61))),
          x2 = peer == null ? b : 190 + 470 * domain(num[peer][i]);
        if (peer != null)
          title +=
            " · " +
            head[peer] +
            " " +
            rows[i][peer] +
            (preserveSource || observations ? "" : " · 차이 " + fmt(val(i) - num[peer][i]) + unit[v]);
        if (k === "funnel") {
          const t = (val(i) / hi) * 204,
            z = ((j < ids.length - 1 ? val(ids[j + 1]) : val(i)) / hi) * 204;
          s += path(
            poly([
              [414 - t, y - h * 0.46],
              [414 + t, y - h * 0.46],
              [414 + z, y + h * 0.46],
              [414 - z, y + h * 0.46],
            ]) + "Z",
            paint(i),
          );
          x = 414;
          if (j && val(i - 1) > 0)
            title += " · 전환 " + fmt((val(i) / val(i - 1)) * 100) + "%";
        } else if (k === "dumbbell" || k === "lollipop") {
          s +=
            seg(b, y, 660, y, line, 2) +
            seg(x2, y, x, y, key, 5) +
            (peer == null ? "" : dot(x2, y, 10, key)) +
            dot(x, y, style?.dots??11, a);
        } else if (k === "bullet") {
          const fill = edit.focus == null
            ? "color-mix(in srgb,var(--accent) 75%,var(--ink))"
            : paint(i);
          // Keep the round caps inside this row and the bar endpoint visible
          // through the center of the target, even when the two values coincide.
          const halo = 9,
            cap = halo / 2,
            reach = Math.min(th * 0.89, h / 2 - cap - 1),
            gap = th * 0.1 + cap,
            marker = poly([[x2, y - reach], [x2, y - gap]]) +
              poly([[x2, y + gap], [x2, y + reach]]);
          s +=
            rect(190, y - th * 0.77, 470, th * 1.54, line, 2) +
            rect(Math.min(x, b), y - th / 2, Math.abs(round(x) - round(b)), th, fill) +
            path(marker, "none", paper, halo) +
            path(marker, "none", key, 5);
        } else {
          s += rect(
            Math.min(x, b),
            y - th / 2,
            Math.max(1, Math.abs(x - b)),
            th,
            frame ? color(distinct(all.map(item)).indexOf(item(i))) : paint(i),
            style?.radius??5,
          );
        }
        if (observations) {
          const box = markLabel(name(i), frame ? "" : at(i), h);
          if (!box) return "";
          for (const [line, text] of box.lines.entries()) {
            const offset = (line - (box.lines.length - 1) / 2) * 1.12;
            s += txt(168, y + (0.33 + offset) * box.size, text, "end", box.size);
          }
        } else {
          s += txt(
            168,
            y + 7,
            short(
              name(i) + (c.time != null && label !== c.time ? " " + at(i) : ""),
              11,
            ),
            "end",
            Math.min(22, h * 0.62),
          );
        }
        if(style?.label!=="none"){
          const inside=style?.label==="inside";
          s+=txt(inside?(x+b)/2:779,y+7,short(raw(i),style?18:9),inside?"middle":"end",style?.labelSize??Math.min(22,h*.62),inside?paper:ink);
        }
        part += mark(
          i,
          s,
          x,
          y,
          k === "bullet"
            ? "target"
            : k === "dumbbell"
              ? "gap"
              : k === "funnel"
                ? "fall"
                : k === "barRace"
                  ? "rank"
                  : k === "lollipop"
                    ? "tip"
                    : "grow",
          title,
          observations ? item(i) : frame ? name(i) : "",
        );
      }
      out += frame
        ? '<g data-frame="' +
          fi +
          '"' +
          (fi ? ' display="none"' : "") +
          ">" +
          part +
          "</g>"
        : part;
    }
  } else if (k === "pareto" || k === "waterfall") {
    const order =
      k === "pareto" ? [...all].sort((i, j) => val(j) - val(i) || i - j) : all;
    let cumulative = 0;
    const sums = order.map((i) => (cumulative += val(i))),
      Y = scale(k === "pareto" ? values : sums, true),
      step = 711 / n,
      points: number[][] = [];
    for (const [j, i] of order.entries()) {
      const x = 46 + (j + 0.5) * step,
        w = step * 0.69,
        y = Y(k === "pareto" ? val(i) : sums[j]),
        b = Y(k === "pareto" || !j ? 0 : sums[j - 1]);
      let s = rect(
        x - w / 2,
        Math.min(b, y),
        w,
        Math.max(1, Math.abs(b - y)),
        val(i) < 0 ? key : a,
      );
      if (k === "pareto") {
        const z = 358 - (sums[j] / total) * 310;
        points.push([x, z]);
        s += dot(x, z, 7, key);
      } else if (j) s += seg(x - step + w / 2, b, x - w / 2, b, key);
      s += txt(x, 397, short(name(i), Math.max(2, Math.floor(step / 21))));
      out += mark(
        i,
        s,
        x,
        y,
        k === "pareto" ? "accumulate" : "bridge",
        name(i) +
          " · " +
          raw(i) +
          " · 누적 " +
          fmt(k === "pareto" ? (100 * sums[j]) / total : sums[j]) +
          (k === "pareto" ? "%" : unit[v]),
      );
    }
    if (points.length) out += path(poly(points), "none", key, 4);
  } else if (
    [
      "line",
      "sparkline",
      "slope",
      "area",
      "stream",
      "skyline",
      "bump",
      "horizon",
      "sparkTable",
      "candlestick",
    ].includes(k)
  ) {
    const dual = k === "slope" && c.before != null;
    const times = dual
      ? [head[c.before!], head[v]]
      : observations?.times ?? distinct(all.map(at)).sort(
          (a, b) => dateKey(a) - dateKey(b) || +a - +b || 0,
        );
    const series = dual
      ? all.map((i) => [rows[i][label], [i, i]] as [string, number[]])
      : observations?.series ?? groups(all, item);
    const per = observations?.per ?? times.map((_, j) =>
      series.map(([, ids]) => ids.find((i) => at(i) === times[j]) ?? ids[j]),
    );
    const stacked = k === "stream" || k === "area",
      small = k === "sparkTable" || k === "horizon";
    if (series.length > 7 && (k === "line" || k === "slope" || k === "bump")) return "";
    const explicitKeys = series.length > 1 && series.length <= 7 &&
      (k === "line" || k === "slope" || k === "bump");
    const limits = per.map((ids) => sum(ids.map((i) => val(i))));
    const domain = stacked
      ? [...limits, 0]
      : k === "candlestick"
        ? [...num[c.low!], ...num[c.high!]]
        : dual
          ? [...num[c.before!], ...values]
          : k === "skyline"
            ? [0, ...num[c.total!]]
            : values;
    if(styledRange)domain.push(style?.lo??Math.min(...domain),style?.hi??Math.max(...domain));
    const yScale = scale(domain);
    // A shared mark asserts equality. Distinct measurements need two
    // non-overlapping 8px footprints at their actual rendered positions.
    const radii: number[] = times.map(() => 7);
    const columns: { y: number; sector: boolean }[][] = [];
    const keyRadius = 8, sectorRadius = 8.5;
    const fieldAt = (j: number) => dual && !j ? c.before! : v;
    const plotted = (i: number, j: number) => num[fieldAt(j)][i];
    if (explicitKeys) {
      for (const [j, ids] of per.entries()) {
        // Local sector order cannot distinguish two tied sets in one
        // column. One set can be inferred from the remaining legend keys.
        const counts = new Map<number, number>();
        for (const i of ids) {
          const value = plotted(i, j);
          if (!represented(rows[i][fieldAt(j)], value)) return "";
          counts.set(value, (counts.get(value) ?? 0) + 1);
        }
        if ([...counts.values()].filter((n) => n > 1).length > 1) return "";
        // Sector outlines extend half a pixel beyond their fill.
        const levels = [...counts].map(([v, count]) => ({
          y: round(k === "bump" ? 407 - yScale(v) : yScale(v)),
          sector: count > 1,
        })).sort((a, b) => a.y - b.y);
        columns.push(levels);
        for (let i = 1; i < levels.length; i++) {
          const gap = round(levels[i].y - levels[i - 1].y);
          if (gap >= keyRadius + (counts.size < ids.length ? sectorRadius : keyRadius)) continue;
          // Paired endpoints can share a smaller key if each printed
          // outline still fits. Never shrink a sector or a time-series key.
          if (!dual || counts.size !== ids.length || gap < 11.25) return "";
          radii[j] = 5;
        }
      }
    }
    const yMin = Math.min(...domain),
      yMax = Math.max(...domain);
    const allInt = domain.every((n) => Number.isInteger(n));
    const axisValue = (n: number) =>
      Math.abs(n) > 99999 ? n.toExponential(1) : fmt(allInt ? Math.round(n) : Math.round(n * 10) / 10);
    const needsTicks = observations && !small && k !== "stream";
    const ticks = needsTicks ? axisTicks(yMin, yMax)?.map((label, i) => {
      if (k !== "bump") return label;
      const rank = yMin + ((yMax - yMin) * i) / 4;
      return Number.isInteger(rank) ? String(rank) : "";
    }) : undefined;
    if (needsTicks && !ticks) return "";
    if (observations && !small && !explicitKeys && series.length > colors.length) return "";
    const barWidth = Math.min(52, 450 / times.length);
    const markWidth = k === "skyline" ? barWidth : k === "horizon" ? 12 : small ? 8 : 14;
    const left = small ? 160 : ticks ? Math.max(84, 20 + 11 * Math.max(...ticks.map((s) => s.length))) : 84;
    const edge = small ? 638 : 746;
    // The first bar extends half a group to the left of its date coordinate.
    const inset = k === "skyline" ? barWidth / 2 : 0;
    // For keyed series fit the date labels first, then test the actual
    // printed centers below. Other charts retain their fixed mark widths.
    const axis = observations && timeAxis(observations, left + inset, edge, explicitKeys ? 0 : markWidth);
    if (observations && !axis) return "";
    const pad = axis ? axis.left - inset : left,
      right = axis?.right ?? edge,
      xAt = (j: number) =>
        axis?.x[j] ?? pad + ((right - pad) * j) / Math.max(1, times.length - 1);
    // Compare only neighboring columns. A sector at another height does
    // not widen every key in its column.
    for (let j = 1; j < columns.length; j++) {
      const dx = round(round(xAt(j)) - round(xAt(j - 1)));
      if (dx < 2 * keyRadius) return "";
      if (dx >= 2 * sectorRadius) continue;
      for (const a of columns[j - 1])
        for (const b of columns[j]) {
          if (!a.sector && !b.sector) continue;
          const dy = Math.abs(a.y - b.y);
          // A normal key may have corners. Test the closest point of
          // its occupied box against the circular sector outline.
          const overlap = a.sector && b.sector
            ? insideRadius(dx, dy, 2 * sectorRadius)
            : insideRadius(dx - keyRadius, Math.max(0, dy - keyRadius), sectorRadius);
          if (overlap) return "";
        }
    }
    if (!small) {
      if (k === "stream") grid();
      else
        for (let i=0;i<=(styledRange?tickCount(yMin,yMax):4);i++){
          const value=styledRange?axisTick(yMin,yMax,i):yMin+((yMax-yMin)*i)/4;
          if (yMin === yMax && i !== 2) continue;
          const y = stacked
            ? 360 - (300 * i) / 4
            : k === "bump"
              ? 407 - yScale(value)
              : yScale(value);
          out += gridLine(pad,y,right,y);
          if (k !== "bump" || Number.isInteger(value)) {
            const label=styledRange?fmt(+value.toFixed(6)):ticks?.[i]??axisValue(value);
            out += txt(pad - 12, y + 6, label, "end", style?.axisSize??16);
          }
        }
      if (series.length > 1 && series.length <= 7&&style?.legend!=="none")
        for (const [gi, [title, ids]] of series.entries()) {
          const width = (observations ? right - pad : 666) / series.length,
            index=style?.legendOrder?series.length-gi-1:gi,vertical=style?.legend==="left"||style?.legend==="right",
            x=vertical?(style?.legend==="left"?-170:826):pad+width*index,
            ly=vertical?60+index*42:style?.legend==="bottom"?466:19;
          out +=
            seriesMark(explicitKeys ? gi : 0, x, ly-6, 6, color(gi)) +
            txt(
              x + 13,
              ly,
              short(style?.names?.[gi]||caption(title, ids), Math.floor((width - 24) / 17)),
              "start",
              style?.legendSize??16,
            );
        }
    }
    for (const [j, time] of times.entries())
      if (j === 0 || j === times.length - 1 || times.length < 7)
        out += angled(txt(xAt(j),402,observations ? time : short(time,10),"middle",style?.axisSize??18),xAt(j),402);
    if (k === "candlestick" || k === "skyline") {
      const width = barWidth;
      for (const [j, ids] of per.entries())
        for (const [gi, i] of ids.entries()) {
          const x = xAt(j) + ((gi - (ids.length - 1) / 2) * width) / ids.length,
            w = width / ids.length,
            y = yScale(val(i));
          if (k === "candlestick") {
            const b = yScale(num[c.open!][i]),
              d = y <= b ? a : key;
            out += mark(
              i,
              seg(x, yScale(num[c.low!][i]), x, yScale(num[c.high!][i]), d, 3) +
                rect(
                  x - w / 2,
                  Math.min(b, y),
                  w,
                  Math.max(2, Math.abs(b - y)),
                  d,
                  2,
                ),
              x,
              y,
              "wick",
              head.map((h, l) => h + " " + rows[i][l]).join(" · "),
            );
          } else {
            const t = yScale(num[c.total!][i]);
            out += mark(
              i,
              rect(x - w / 2, t, w, 360 - t, line) +
                rect(x - w * 0.35, y, w * 0.7, 360 - y, observations ? color(gi) : a),
              x,
              y,
              "front",
              name(i) + (observations ? " · " + at(i) : "") + " · " + raw(i) + " / " + rows[i][c.total!],
              observations ? item(i) : undefined,
            );
          }
        }
    } else {
      const maxSum = limits.reduce((z, u) => Math.max(z, u), observations ? 0 : 1),
        cum = times.map(() => 0);
      let top = "";
      for (const [gi, [groupKey, ids]] of series.entries()) {
        const labelName = caption(groupKey, ids);
        const h = 326 / series.length,
          base = 42 + h * (gi + 1),
          fill = color(gi);
        const below: number[][] = [];
        const coords = per.map((items, j) => {
          const i = items[gi],
            z = plotted(i, j),
            x = xAt(j);
          let y = yScale(z);
          if (k === "bump") y = 407 - y;
          if (small) y = base - 8 - norm(z) * (h * 0.69);
          if (stacked) {
            const zero =
              360 -
              (k === "stream" ? ((maxSum - limits[j]) * 150) / maxSum : 0);
            below.push([x, zero - (300 * cum[j]) / maxSum]);
            cum[j] += z;
            y = zero - (300 * cum[j]) / maxSum;
          }
          return [x, y];
        });
        if (small)
          out +=
            txt(144, base - h * 0.36, short(labelName, 8), "end", 19) +
            txt(
              772,
              base - h * 0.36,
              short(raw(per[per.length - 1][gi]), 10),
              "end",
              20,
              key,
            );
        if (k === "horizon") {
          for (let l = 0; l < 3; l++) {
            const ps = coords.map(([x], j) => [
              x,
              base -
                4 -
                Math.max(0, Math.min(1, norm(val(per[j][gi])) * 3 - l)) *
                  h *
                  0.82,
            ]);
            out += mark(
              ids,
              path(
                poly([[pad, base - 4], ...ps, [right, base - 4]]) + "Z",
                color(2 - l),
              ),
              pad,
              base,
              "fold",
              labelName + " · 구간 " + (l + 1),
              groupKey,
            );
          }
        } else {
          const band = stacked
            ? poly([...coords, ...below.reverse()]) + "Z"
            : poly(coords);
          out += mark(
            ids,
            path(
              band,
              stacked ? fill : "none",
              stacked ? paper : fill,
              style?.weight??(stacked ? 2 : k === "sparkline" ? 8 : 4),
            ).replace("<path ",style?.dash?'<path stroke-dasharray="9 6" ':"<path "),
            coords[0][0],
            coords[0][1],
            stacked ? "band" : "draw",
            labelName || head[v],
            groupKey,
          );
        }
        for (const [j, [x, y]] of coords.entries()) {
          const i = per[j][gi],
            field = dual && !j ? c.before! : v;
          const last = j === times.length - 1;
          const ties = explicitKeys
            ? per[j].filter((row) => plotted(row, j) === plotted(i, j)) : [];
          const point = ties.length > 1
            ? sharedPoint(x, y, ties.length, ties.indexOf(i), fill)
            : k === "horizon"
              ? rect(x - 6, base - h, 12, h, "transparent")
              : seriesMark(explicitKeys ? gi : 0, x, y, style?.dots??(small ? 4 : radii[j]), fill);
          const marker = mark(
            i,
            point +
              (!small&&!stacked&&style?.label!=="none"&&(style?.label==="outside"||style?.label==="inside"||series.length===1&&(j===0||last))
                ? txt(x,y+(style?.label==="inside"?22:-13),short(format(num[field][i],rows[i][field],unit[field]),style?16:7),"middle",style?.labelSize??19)
                : ""),
            x,
            y,
            k === "slope" ? "tilt" : k === "bump" ? "rank" : "cross",
            [
              groupKey ? name(i) : labelName,
              observations ? at(i) : times[j],
              head[field],
              rows[i][field],
            ]
              .filter(Boolean)
              .join(" · "),
            groupKey,
            field,
          );
          if (explicitKeys) top += marker;
          else out += marker;
        }
      }
      out += top;
    }
  } else if (
    k === "heatmap" ||
    k === "marimekko" ||
    k === "cohort" ||
    k === "calendar"
  ) {
    const cal = k === "calendar",
      co = k === "cohort",
      mk = k === "marimekko";
    const time0 = cal ? Math.min(...all.map((i) => dateKey(at(i)))) : 0;
    const week = (i: number) =>
      Math.floor(
        ((dateKey(at(i)) - time0) / 86400000 + new Date(time0).getUTCDay()) / 7,
      );
    const gx = (i: number) =>
        cal ? String(week(i)) : rows[i][co ? c.period! : c.label!],
      gy = (i: number) =>
        cal
          ? "일월화수목금토"[new Date(dateKey(at(i))).getUTCDay()]
          : rows[i][c.group!];
    const xs = cal
      ? Array.from({ length: Math.max(...all.map(week)) + 1 }, (_, i) =>
          String(i),
        )
      : distinct(all.map(gx));
    if (co) xs.sort((a, b) => +a - +b);
    const ys = cal ? Array.from("일월화수목금토") : distinct(all.map(gy));
    const vals =
      co && c.total != null
        ? values.map((u, i) => (100 * u) / num[c.total!][i])
        : values;
    const f = range(vals),
      H = 325 / ys.length,
      W = 640 / xs.length;
    let x = 121;
    for (const [j, u] of xs.entries()) {
      const members = all.filter((i) => gx(i) === u),
        sub = sum(members.map(val)),
        w = mk ? (640 * sub) / total : W;
      if (!cal || !(j % Math.ceil(xs.length / 8)))
        out += txt(
          x + w / 2,
          400,
          short(cal ? u + "주" : u, Math.max(2, Math.floor(w / 18))),
          "middle",
          18,
        );
      let y = 40;
      for (const i of members) {
        const row = ys.indexOf(gy(i)),
          h = mk ? (sub ? (325 * val(i)) / sub : 0) : H,
          top = mk ? y : 40 + row * h;
        const fill = mk
          ? color(row)
          : "color-mix(in srgb," +
            a +
            " " +
            Math.round(15 + 82 * f(vals[i])) +
            "%," +
            paper +
            ")";
        const s =
          rect(x + 1, top + 1, w - 2, h - 2, fill, 4) +
          (h > 25 && w > 72
            ? txt(
                x + w / 2,
                top + h / 2 + 6,
                short(co ? fmt(vals[i]) + "%" : raw(i), Math.floor(w / 16)),
                "middle",
                18,
                !mk && f(vals[i]) < 0.5 ? ink : paper,
              )
            : "");
        out += mark(
          i,
          s,
          x + w / 2,
          top + h / 2,
          cal ? "day" : co ? "cohort" : mk ? "split" : "cell",
          (cal ? at(i) : gy(i) + " · " + u) +
            " · " +
            raw(i) +
            (co && c.total != null
              ? " / " + rows[i][c.total] + " · " + fmt(vals[i]) + "%"
              : ""),
          gy(i),
        );
        y += h;
      }
      x += w;
    }
    for (const [j, z] of ys.entries())
      out += txt(
        107,
        40 + (j + 0.5) * H + 7,
        short(z, 6),
        "end",
        18,
        mk ? color(j) : ink,
      );
  } else if (
    k === "scatter" ||
    k === "bubble" ||
    k === "parallel" ||
    k === "radar"
  ) {
    if (k === "radar") {
      const axes = distinct(all.map((i) => rows[i][c.axis!])),
        pt = (j: number, r: number) => [
          355 + r * Math.sin((tau * j) / axes.length),
          218 - r * Math.cos((tau * j) / axes.length),
        ];
      for (const r of [43, 86, 129, 164])
        out += path(
          poly(axes.map((_, j) => pt(j, r))) + "Z",
          "none",
          line,
          1.5,
        );
      for (const [j, w] of axes.entries()) {
        const [x, y] = pt(j, 185);
        out +=
          seg(355, 218, x, y) +
          txt(
            x,
            y + 6,
            short(w, 7),
            x < 330 ? "end" : x > 380 ? "start" : "middle",
            19,
          );
      }
      for (const [j, [u, ids]] of groups(all, item).entries()) {
        const points = axes.map((axis, l) =>
          pt(l, (164 * val(ids.find((i) => rows[i][c.axis!] === axis)!)) / hi),
        );
        out += mark(
          ids,
          path(
            poly(points) + "Z",
            "color-mix(in srgb," + color(j) + " 14%,transparent)",
            color(j),
            4,
          ) +
            txt(759, 48 + 33 * j, short(caption(u, ids)), "end", 19, color(j)),
          355,
          218,
          "orbit",
          caption(u, ids) || head[v],
          u,
        );
        points.forEach(([x, y], l) => {
          const i = ids.find((i) => rows[i][c.axis!] === axes[l])!;
          out += mark(
            i,
            dot(x, y, 8, color(j)),
            x,
            y,
            "spoke",
            (u ? name(i) : head[v]) + " · " + axes[l] + " · " + raw(i),
            u,
          );
        });
      }
    } else if (k === "parallel") {
      const scales = metrics.map((i) => scale(num[i])),
        X = (j: number) => 85 + (j * 630) / (metrics.length - 1);
      metrics.forEach((l, j) => {
        out +=
          seg(X(j), 44, X(j), 367, key) + txt(X(j), 400, short(head[l], 9));
      });
      for (const i of all) {
        const points = metrics.map((l, j) => [X(j), scales[j](num[l][i])]);
        out += mark(
          i,
          path(poly(points), "none", paint(i), 4) +
            points.map(([x, y]) => dot(x, y, 6, paint(i))).join(""),
          points[0][0],
          points[0][1],
          "poly",
          head.map((h, j) => h + " " + rows[i][j]).join(" · "),
        );
      }
    } else {
      const axes = pointAxes(metrics, c);
      const xs = num[axes.x],
        ys = num[axes.y],
        zs = axes.radius == null ? [] : num[axes.radius],
        fx = range(xs),
        fy = range(ys);
      grid(90, 746);
      const xMin = Math.min(...xs),
        xMax = Math.max(...xs),
        yLo = Math.min(...ys),
        yHi = Math.max(...ys);
      out +=
        seg(90, 36, 90, 363, key) +
        txt(411, 412, head[axes.x], "middle", 20, key) +
        txt(94, 25, head[axes.y], "start", 19, key) +
        txt(120, 386, fmt(xMin), "middle", 16, "var(--muted)") +
        txt(705, 386, fmt(xMax), "middle", 16, "var(--muted)") +
        txt(80, 333, fmt(yLo), "end", 16, "var(--muted)") +
        txt(80, 79, fmt(yHi), "end", 16, "var(--muted)");
      const maxR = zs.length ? Math.max(...zs) : 1;
      const showDirectLabels = all.length <= 12 && (c.label != null || c.group != null || c.region != null);
      for (const i of [...all].sort((i, j) =>
        k === "bubble" ? zs[j] - zs[i] : 0,
      )) {
        const x = 120 + fx(xs[i]) * 585,
          y = 327 - fy(ys[i]) * 254;
        const r = k === "bubble" ? Math.sqrt(zs[i] / maxR) * 36 : 10;
        const labelTxt = showDirectLabels
          ? txt(
              x > 560 ? x - r - 10 : x + r + 10,
              y < 76 ? y + r + 22 : y + 6,
              short(name(i), 12),
              x > 560 ? "end" : "start",
              18,
              key,
            )
          : "";
        out += mark(
          i,
          dot(x, y, r, paint(i)) + labelTxt,
          x,
          y,
          k === "bubble" ? "area" : "point",
          head.map((h, j) => h + " " + rows[i][j]).join(" · "),
        );
      }
    }
  } else if (
    k === "histogram" ||
    k === "box" ||
    k === "beeswarm" ||
    k === "ridgeline"
  ) {
    const clusters = groups(all, (i) =>
        seriesField == null ? head[v] : item(i),
      ),
      f = range(values);
    const low = Math.min(...values),
      high = Math.max(...values),
      X = (z: number) => 154 + f(z) * 569;
    if (k === "histogram") {
      const count = high === low ? 1 : Math.min(18, Math.ceil(Math.sqrt(n))),
        bins = Array.from({ length: count }, () => [] as number[]);
      all.forEach((i) =>
        bins[Math.min(count - 1, Math.floor(f(val(i)) * count))].push(i),
      );
      const m = Math.max(...bins.map((b) => b.length));
      for (const [j, ids] of bins.entries()) {
        if (!ids.length) continue;
        const w = 684 / count,
          h = (299 * ids.length) / m,
          x = 64 + (j + 0.5) * w,
          l = low + ((high - low) * j) / count,
          r = low + ((high - low) * (j + 1)) / count;
        out += mark(
          ids,
          rect(x - w / 2, 365 - h, w - 4, h, a) +
            txt(x, 353 - h, String(ids.length)) +
            txt(x, 396, fmt(l), "middle", 17),
          x,
          365 - h,
          "bin",
          fmt(l) + "–" + fmt(r) + unit[v] + " · " + ids.length + "개",
        );
      }
    } else {
      const H = 330 / clusters.length;
      const step = (high - low || 1) / 10;
      for (const [j, [groupKey, ids]] of clusters.entries()) {
        const g = seriesField == null ? groupKey : caption(groupKey, ids);
        const sorted = ids.slice().sort((u, w) => val(u) - val(w)),
          Y = 36 + (j + 0.5) * H;
        const q = (p: number) => {
          const pos = (ids.length - 1) * p,
            a = Math.floor(pos);
          return (
            val(sorted[a]) +
            (val(sorted[Math.ceil(pos)]) - val(sorted[a])) * (pos - a)
          );
        };
        out += txt(119, Y + 6, short(g, 7), "end", 19) + seg(149, Y, 740, Y);
        if (k === "box") {
          const l = q(0.25),
            med = q(0.5),
            r = q(0.75),
            spread = 1.5 * (r - l),
            inliers = sorted.filter(
              (i) => val(i) >= l - spread && val(i) <= r + spread,
            );
          const min = X(val(inliers[0])),
            max = X(val(inliers[inliers.length - 1])),
            h = Math.min(25, H * 0.32);
          out += mark(
            ids,
            seg(min, Y, max, Y, key, 3) +
              seg(min, Y - h / 2, min, Y + h / 2, key, 3) +
              seg(max, Y - h / 2, max, Y + h / 2, key, 3) +
              rect(X(l), Y - h, Math.max(2, X(r) - X(l)), 2 * h, paint(j)) +
              seg(X(med), Y - h, X(med), Y + h, paper, 5),
            X(med),
            Y,
            "whisker",
            g +
              " · Q1 " +
              fmt(l) +
              " · 중앙 " +
              fmt(med) +
              " · Q3 " +
              fmt(r) +
              unit[v],
          );
          for (const i of ids)
            if (val(i) < l - spread || val(i) > r + spread)
              out += mark(i, dot(X(val(i)), Y, 7, a), X(val(i)), Y, "point");
        } else if (k === "beeswarm") {
          const placed: number[][] = [],
            radius = Math.max(2, Math.min(10, H * 0.28, 210 / ids.length));
          for (const i of sorted) {
            const x = X(val(i));
            let y = Y;
            for (let m = 0; m < ids.length; m++) {
              y = Y + (m % 2 ? -1 : 1) * Math.ceil(m / 2) * radius * 2.1;
              if (
                !placed.some(([u, w]) => Math.hypot(x - u, y - w) < radius * 2)
              )
                break;
            }
            if (Math.abs(y - Y) > H * 0.47) y = Y;
            placed.push([x, y]);
            out += mark(
              i,
              dot(x, y, radius, paint(j)),
              x,
              y,
              "swarm",
              (seriesField == null ? g : name(i)) +
                " · " +
                raw(i) +
                " · #" +
                (i + 1),
              groupKey,
            );
          }
        } else {
          const den = Array.from({ length: 65 }, (_, t) =>
            sum(
              ids.map((i) =>
                Math.exp(
                  -0.5 * ((low + ((high - low) * t) / 64 - val(i)) / step) ** 2,
                ),
              ),
            ),
          );
          const max = Math.max(...den),
            ps = den.map((d, l) => [
              154 + (l * 569) / 64,
              Y + 0.36 * H - (d / max) * H * 0.79,
            ]);
          out += mark(
            ids,
            path(
              poly([[154, Y + 0.36 * H], ...ps, [723, Y + 0.36 * H]]) + "Z",
              paint(j),
            ),
            366,
            Y,
            "ridge",
            g + " · n=" + ids.length + " · 중앙 " + fmt(q(0.5)) + unit[v],
          );
        }
      }
      out +=
        txt(154, 398, fmt(low) + unit[v]) + txt(723, 398, fmt(high) + unit[v]);
    }
  } else if (k === "tree" || k === "treemap" || k === "sunburst") {
    const sets = groups(all, (i) => rows[i][c.parent!]);
    let cur = 0;
    if (k === "tree") out += dot(63, 215, 14, key);
    for (const [gi, [u, ids]] of sets.entries()) {
      const value = sum(ids.map(val)),
        fraction = k === "tree" ? ids.length / n : value / total,
        pos = cur + fraction / 2;
      if (k === "tree") {
        const y = 33 + pos * 363;
        out += mark(
          ids,
          path("M63 215C190 215 170 " + y + " 305 " + y, "none", line, 4) +
            dot(305, y, 12, color(gi)) +
            txt(286, y - 14, short(u, 11), "end"),
          305,
          y,
          "parent",
          u,
          u,
        );
        for (const [j, i] of ids.entries()) {
          const ty = 33 + 363 * (cur + (j + 0.5) / n);
          out += mark(
            i,
            path(
              "M305 " + y + "C430 " + y + " 430 " + ty + " 566 " + ty,
              "none",
              color(gi),
              3,
            ) +
              dot(566, ty, 8, color(gi)) +
              txt(588, ty + 7, short(name(i)), "start"),
            566,
            ty,
            "branch",
            u + " › " + name(i),
            u,
          );
        }
      } else if (k === "treemap") {
        const x = 28 + cur * 744,
          w = fraction * 744;
        out += mark(
          ids,
          style?.noGroup?"":txt(x + w / 2,44,short(u,Math.max(2,Math.floor(w/24)))),
          x + w / 2,
          44,
          "parent",
          u + " · " + fmt(value) + unit[v],
          u,
        );
        let y = 62;
        for (const i of ids) {
          const h = value ? (334 * val(i)) / value : 0;
          out += mark(
            i,
            rect(x + 3, y + 3, w - 6, h - 6, color(gi),style?.radius??5) +
              (style?.label!=="none"&&h > 40 && w > 70
                ? txt(
                    x + w / 2,
                    y + h / 2 + 8,
                    short(name(i), Math.floor(w / 25)),
                    "middle",
                    style?.labelSize??22,
                    paper,
                  )
                : ""),
            x + w / 2,
            y + h / 2,
            "tile",
            u + " › " + name(i) + " · " + raw(i),
            u,
          );
          y += h;
        }
      } else {
        out += mark(
          ids,
          path(
            arc(247, 215, 114, cur * tau, (cur + fraction) * tau, 55),
            color(gi),
            paper,
            3,
          ) +
            txt(
              486,
              81 + gi * 51,
              short(u) + "  " + fmt(value),
              "start",
              23,
              color(gi),
            ),
          247,
          215,
          "ring",
          u + " · " + fmt(value) + unit[v],
          u,
        );
        let t = cur * tau;
        for (const i of ids) {
          const end = t + (tau * val(i)) / total;
          out += mark(
            i,
            path(arc(247, 215, 187, t, end, 115), color(gi), paper, 4),
            247 + 150 * Math.sin((t + end) / 2),
            215 - 150 * Math.cos((t + end) / 2),
            "leaf",
            u + " › " + name(i) + " · " + raw(i),
            u,
          );
          t = end;
        }
      }
      cur += fraction;
    }
  } else if (k === "sankey" || k === "network" || k === "chord") {
    const from = (i: number) => rows[i][c.from!],
      to = (i: number) => rows[i][c.to!];
    const nodes = distinct([...all.map(from), ...all.map(to)]);
    const endpoints = (i: number) =>
      from(i) + " → " + to(i) + (v < 0 ? "" : " · " + raw(i));
    if (k === "sankey") {
      const side = (get: (i: number) => string, x: number) => {
        const cols = groups(all, get),
          spans: number[][] = [];
        let y = 26;
        const scale =
          (376 -
            13 *
              (Math.max(
                distinct(all.map(from)).length,
                distinct(all.map(to)).length,
              ) -
                1)) /
          total;
        for (const [u, ids] of cols) {
          const top = y;
          for (const i of ids) {
            spans[i] = [y, y + val(i) * scale];
            y += scale * val(i);
          }
          out += mark(
            ids,
            rect(x, top, 16, Math.max(1, y - top), key) +
              txt(
                x < 300 ? x - 12 : x + 29,
                (top + y) / 2 + 7,
                short(u, 8),
                x < 300 ? "end" : "start",
                20,
              ),
            x,
            (top + y) / 2,
            "port",
            u + " · " + fmt(sum(ids.map(val))) + unit[v],
            u,
          );
          y += 13;
        }
        return spans;
      };
      const one = side(from, 178),
        two = side(to, 604);
      for (const i of all) {
        const [l, h] = one[i],
          [r, s] = two[i];
        out += mark(
          i,
          path(
            "M194 " +
              l +
              "C399 " +
              l +
              " 399 " +
              r +
              " 604 " +
              r +
              "V" +
              s +
              "C399 " +
              s +
              " 399 " +
              h +
              " 194 " +
              h +
              "Z",
            paint(i),
          ),
          399,
          (l + r + h + s) / 4,
          "ribbon",
          endpoints(i),
        );
      }
    } else {
      const points = nodes.map((_, j) => [
        400 + (k === "chord" ? 162 : 256) * Math.sin((tau * j) / nodes.length),
        215 - (k === "chord" ? 162 : 158) * Math.cos((tau * j) / nodes.length),
      ]);
      for (const i of all) {
        const [x, y] = points[nodes.indexOf(from(i))],
          [u, w] = points[nodes.indexOf(to(i))];
        const curve =
          "M" +
          x +
          " " +
          y +
          "Q" +
          (400 + (w - y) * 0.16) +
          " " +
          (215 + (x - u) * 0.16) +
          " " +
          u +
          " " +
          w;
        out += mark(
          i,
          path(
            curve,
            "none",
            paint(i),
            k === "chord" ? 5 + (22 * val(i)) / hi : 3,
          ) +
            dot(
              x * 0.16 + u * 0.64 + 0.2 * (400 + (w - y) * 0.16),
              y * 0.16 + w * 0.64 + 0.2 * (215 + (x - u) * 0.16),
              5,
              key,
            ),
          (x + u) / 2,
          (y + w) / 2,
          k === "chord" ? "exchange" : "edge",
          endpoints(i),
        );
      }
      for (const [j, u] of nodes.entries()) {
        const [x, y] = points[j],
          ids = all.filter((i) => from(i) === u || to(i) === u),
          step = tau / nodes.length;
        const node =
          k === "chord"
            ? path(
                arc(
                  400,
                  215,
                  178,
                  j * step - step * 0.38,
                  j * step + step * 0.38,
                  156,
                ),
                color(j),
              )
            : dot(x, y, 8 + Math.min(15, ids.length * 3), color(j));
        out += mark(
          ids,
          node +
            txt(
              x < 370 ? x - 25 : x > 430 ? x + 25 : x,
              y + (x >= 370 && x <= 430 ? (y < 215 ? -27 : 42) : 6),
              short(u, 6),
              x < 370 ? "end" : x > 430 ? "start" : "middle",
              19,
            ),
          x,
          y,
          "vertex",
          u + " · 연결 " + ids.length,
          u,
        );
      }
    }
  } else {
    const geo = geography(
      k === "symbolMap" ? 1 : Number(place(rows[0][c.from ?? c.region!])),
    );
    const locate = (s: string) => geo.shapes[region(s)]?.center;
    const used = new Set<number>();
    if (k === "tileMap") {
      const taken: number[][] = [];
      for (const i of all) {
        const [x, y] = locate(rows[i][c.region!]) || locate(name(i));
        let px = 0,
          py = 0,
          best = Infinity;
        for (let l = 0; l < 6; l++)
          for (let j = 0; j < 8; j++) {
            const u = 85 + j * 90,
              z = 54 + l * 64,
              d = (x - u) ** 2 + (y - z) ** 2;
            if (d < best && !taken.some(([q, r]) => q === u && z === r)) {
              px = u;
              py = z;
              best = d;
            }
          }
        taken.push([px, py]);
        out += mark(
          i,
          rect(
            px - 42,
            py - 29,
            84,
            58,
            "color-mix(in srgb," +
              a +
              " " +
              (20 + norm(val(i)) * 80) +
              "%," +
              paper +
              ")",
          ) +
            txt(
              px,
              py + 6,
              short(name(i), 4),
              "middle",
              17,
              norm(val(i)) > 0.55 ? paper : ink,
            ),
          px,
          py,
          "tile",
        );
      }
    } else {
      let active = "";
      for (const i of all) {
        if (k === "choropleth") {
          const j = region(rows[i][c.region!]),
            shape = geo.shapes[j];
          used.add(j);
          active += mark(
            i,
            path(
              shape.d,
              "color-mix(in srgb," +
                a +
                " " +
                (22 + norm(val(i)) * 78) +
                "%," +
                paper +
                ")",
              paper,
              1,
            ),
            shape.center[0],
            shape.center[1],
            "region",
          );
        } else if (k === "symbolMap") {
          const [x, y] = geo.project(num[c.lon!][i], num[c.lat!][i]);
          active += mark(
            i,
            dot(x, y, Math.max(3, Math.sqrt(val(i) / hi) * 24), paint(i)),
            x,
            y,
            "area",
            name(i) +
              " · " +
              raw(i) +
              " · " +
              rows[i][c.lat!] +
              ", " +
              rows[i][c.lon!],
          );
        } else {
          const from = rows[i][c.from!],
            to = rows[i][c.to!],
            [x, y] = locate(from),
            [u, w] = locate(to);
          const d =
            "M" +
            x +
            " " +
            y +
            "Q" +
            (x + u) / 2 +
            " " +
            Math.max(16, Math.min(y, w) - 86) +
            " " +
            u +
            " " +
            w;
          active += mark(
            i,
            path(d, "none", paint(i), 2 + (val(i) / hi) * 7) +
              dot(x, y, 4, key) +
              dot(u, w, 7, paint(i)),
            x,
            y,
            "flight",
            from + " → " + to + " · " + raw(i),
          );
        }
      }
      out +=
        path(
          geo.shapes
            .filter((_, j) => !used.has(j))
            .map((s) => s.d)
            .join(""),
          line,
          paper,
          1,
        ) + active;
    }
  }
  if ((preserveSource || observations) && clipped) return "";
  const measure = (col: number, shared?: number) => {
    if (col < 0) return head[0];
    const h = head[col], u = unit[col];
    const title = shared == null ? h : h + " · " + head[shared];
    if (!u) return title;
    const named = preserveSource || observations
      ? ["(" + u + ")", "[" + u + "]", "（" + u + "）"].some((s) => h.trimEnd().endsWith(s))
      : h.includes(u);
    return named ? title : title + " (" + u + ")";
  };
  const shared = preserveSource && !observations
    ? k === "bullet" ? c.target : k === "slope" || k === "dumbbell" ? c.before : undefined
    : undefined;
  const companion = k === "bullet" ? c.target : k === "skyline" ? c.total : undefined;
  const title = pair ? measure(c.before!)+" · "+measure(v) :
    (facets ? "동일 축 소형 추이" : chartNames[k]) + " · " + measure(v, shared) +
    (observations && companion != null ? " · " + measure(companion) : "");
  let vx=0,vy=0,vw=800,vh=430;
  if(style){
    const listLegend=["waffle","pie","donut","radialBar"].includes(k);
    if(listLegend&&style.legend&&style.legend!=="auto"&&style.legend!=="right"){
      const shift=style.legend==="left"?366:185;
      out=out.replace(/<g([^>]*data-ve="(?:orbit|cells)"[^>]*)>/g,'<g$1 transform="translate('+shift+' 0)">');
      if(k==="donut")out=out.replace('<text x="215" y="226"','<text x="'+(215+shift)+'" y="226"');
    }
    if(style.legend==="top"){vy-=40*Math.ceil(n/4);vh-=vy}
    if(style.legend==="bottom")vh+=40*(linePlot?2:Math.ceil(n/4)+1);
    if(linePlot&&["left","right"].includes(style.legend??"")){if(style.legend==="left")vx-=200;vw+=200}
    if(style.angle){vy-=28;vh+=90}
    if(style.axisX){out+=txt(400,vy+vh+26,style.axisX,"middle",style.axisSize??18);vh+=38}
    if(style.axisY){vx-=36;vw+=36;out+='<g transform="translate('+(vx+22)+' 210) rotate(-90)">'+txt(0,0,style.axisY,"middle",style.axisSize??18)+"</g>"}
    if(!horizontal&&!linePlot&&!listLegend&&k!=="segmented"&&k!=="treemap"){
      if(style.label==="none")out=out.replace(/<text\b[^>]*>[^<]*<\/text>/g,"");
      else if(style.labelSize)out=out.replace(/font-size="[\d.]+"/g,'font-size="'+style.labelSize+'"');
    }
  }
  const heading=style?.name||title;
  const captionStyle=style?' style="width:100%;text-align:'+(style.titleAlign??"center")+';'+(style.titleSize?'font-size:'+style.titleSize/12.8+'cqw;':'')+(style.titleColor?'color:'+style.titleColor:'')+'"':"";
  return (
    '<figure class="chart viz" ' + (pair ? 'data-recipe="before-after-two-up" data-variant="before-after-two-up" ' :
      facets ? 'data-variant="small-multiples" ' : '') + 'data-viz="ztd:' +
    (pair?"bar":k) +
    '" tabindex="0" aria-label="' +
    escape(heading) +
    '">' + (style?.hideTitle?"":"<figcaption"+captionStyle+">"+escape(heading)+"</figcaption>") +
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="'+[vx,vy,vw,vh].join(" ")+'" role="group" aria-label="' +
    escape(heading) +
    '">' +
    out +
    "</svg></figure>"
  );
}
