import {seriesMeasures,seriesNames} from "../../src/v3/domain";
import {dateKey,numeric} from "../../src/v3/profile";
import type {DataProfile,ChartKind} from "../../src/v3/profile";
import {nominalField} from "./level";
import {literalUnit} from "../event/units";

type Surface={head:string[];rows:string[][]};

// Allow standard inline text formatting (bold, italic, code, highlight, link)
// inside table cells — original markup stays 100% preserved in the paired table.
// Only protect tables containing embedded media, nested tables, or raw SVG.
export function protectedGrid(b:Surface){
  const blocked=(s:string)=>/<(?:img|svg|video|table|pre|math)\b/i.test(s);
  return b.head.some(blocked)||b.rows.some(r=>r.some(blocked));
}

// Only inspect quantitative slots. An ID can label an entity or a parent.
// Never rely on a number parser for the field's level of measurement.
const quantities=new Set(["metric","value","delta","target","before","total","low","high","close","open","size","x","y","lat","lon"]);
export function observedQuantities(p:DataProfile){
 return p.types.every((role,i)=>{
   // A channel with a natural domain is never a free measurement.
   // Timestamp and rank values may have numeric storage, not free units.
   if(["lat","lon","time","rank","period","start","end"].includes(role))
     return p.rows.every(row=>!numeric(row[i])?.unit&&(role!=="time"||!!p.observations||Number.isFinite(dateKey(row[i]))))&&
       !p.unit[i]&&!p.head[i].normalize("NFKC").includes("(")&&!p.head[i].includes("[");
   if(!quantities.has(role))return true;
   if(p.numbers[i].length!==p.rows.length)return false;
   const h=p.head[i].normalize("NFKC").trim();
   const open=Math.max(h.lastIndexOf("("),h.lastIndexOf("["));
   if(open<0)return !nominalField(h);
   const name=h.slice(0,open).trim(),u=h.slice(open+1,-1).trim();
   return h.endsWith(h[open]==="("?")":"]")&&!name.includes("(")&&!name.includes("[")&&
     !!name&&!nominalField(name)&&!!u&&literalUnit(u)&&u===p.unit[i];
 });
}

// Profiles already prove geometry, ranges, key uniqueness and unit compatibility.
// Require a channel role for every column. No scalar fallback and no implicit
// treatment of arbitrary transposed numeric columns as coordinates.
function distinctLabels(p:DataProfile,labels:string[]){
  if(labels.length!==p.rows.length)return false;
  if(p.observations)return seriesNames(p.observations,labels);
  const key=(s:string)=>s.normalize("NFKC").trim().toLowerCase().split(/\s+/u).join(" ");
  const source=new Map<string,string>(),printed=new Map<string,string>();
  const col=p.cols.label??p.cols.region??p.cols.group??p.cols.time??0;
  for(const [i,r] of p.rows.entries()){
    const a=key(r[col]),b=key(labels[i]);
    if(!a||!b||source.has(a)&&source.get(a)!==b||printed.has(b)&&printed.get(b)!==a)return false;
    source.set(a,b);printed.set(b,a);
  }
  return true;
}

export function typedChannel(p:DataProfile,k:ChartKind,labels?:string[],boardPrimary?:"bullet"){
  if(!observedQuantities(p)||!labels||!distinctLabels(p,labels))return false;
  const c=p.cols;
  const activeCount=p.types.filter(r=>r!=="ignore").length;
  const complete=(...cols:(number|undefined)[])=>!cols.includes(undefined)&&
    new Set(cols).size===cols.length&&(cols.length===activeCount||cols.length===p.head.length);
  const shape=(...fields:(number|undefined)[])=>complete(...fields)||complete(c.label,...fields);
  const series=c.label??c.group??(c.time!=null?c.region:undefined);
  if(c.from!=null&&c.to!=null)
    return complete(c.from,c.to,c.value)||k==="network"&&complete(c.from,c.to);
  if(c.parent!=null)return complete(c.parent,c.label,c.value)||k==="tree"&&complete(c.parent,c.label);
  if(c.start!=null||c.end!=null)return complete(c.label,c.start,c.end);
  if(c.close!=null)return complete(c.time,c.open,c.high,c.low,c.close);
  if(c.lat!=null||c.lon!=null)return shape(c.lat,c.lon,c.value);
  if(c.period!=null)return complete(c.group,c.period,c.value)||complete(c.group,c.period,c.value,c.total);
  if(p.observations && (c.target!=null || c.total!=null)){
    const peer=c.target??c.total;
    return complete(series,c.time,c.value,peer) &&
      p.unit[c.value!]===p.unit[peer!] &&
      seriesMeasures(p,k,false,boardPrimary);
  }
  if(c.target!=null||c.before!=null){
    const peer=c.before??c.target;
    if(series==null||!labels||labels.length!==p.rows.length)return false;
    const names=labels.map(s=>s.normalize("NFKC").trim().toLowerCase().split(/\s+/u).join(" "));
    if(new Set(names).size!==names.length)return false;
    return (p.types[c.value!] === "value"||p.types[c.value!]==="metric")&&complete(series,c.value,peer)&&
      (k==="bullet"||k==="dumbbell"||k==="slope"||k==="radialBar"||k==="gauge");
  }
  if(c.time!=null){
    if(c.total!=null)return k==="skyline"&&complete(c.time,c.value,c.total);
    // Allow both multi-series and single-series (time, value) charts!
    if(series!=null&&complete(series,c.time,c.value??c.rank)&&new Set(p.rows.map(row=>row[series!])).size>1)return true;
    if(c.value!=null&&complete(c.time,c.value))return k==="line"||k==="area"||k==="sparkline"||k==="calendar"||k==="bar";
    return false;
  }
  if(c.axis!=null)return shape(c.axis,c.value);
  if(c.group!=null&&c.label!=null)return complete(c.label,c.group,c.value);
  const catLabel=c.label??c.region??c.group;
  if(catLabel!=null&&c.value!=null&&complete(catLabel,c.value)){
    // First-class 2-column (category, value) & single-metric chart support (ZTD + Gongnyang)
    if(["bar","lollipop","pie","donut","waffle","segmented","pareto","waterfall","funnel","choropleth","tileMap"].includes(k))return true;
    const counts=new Map<string,number>();
    for(const r of p.rows)counts.set(r[catLabel],(counts.get(r[catLabel])??0)+1);
    return counts.size>1&&[...counts.values()].every(n=>n>=3);
  }
  if(c.size!=null&&p.metrics.length===3&&shape(...p.metrics))
    return k==="bubble"||k==="parallel";
  return c.x!=null&&c.y!=null&&shape(c.x,c.y)&&k==="scatter";
}
