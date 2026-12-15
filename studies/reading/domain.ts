// A cell is addressed by its source series key and its calendar instant.
// Row indices remain the keys for editing, highlighting and point details.
export type SeriesDomain={
  times:string[];
  offsets:number[];
  series:[string,number[]][];
  per:number[][];
};

export function seriesDomain(rows:string[][],time:number,group:number,dateKey:(s:string)=>number):SeriesDomain|null|undefined{
  const dates = rows.map((row) => {
    const date = row[time].trim();
    const dottedDay = /^\d{4}\.\s*\d{1,2}\.\s*\d{1,2}\.$/.test(date);
    return dateKey(dottedDay ? date.slice(0, -1) : date);
  });
  // Explicitly assigned categorical periods (e.g. Q1/Q2) keep their native
  // behavior. Mixing them into a calendar sequence has no common ordering.
  if (!dates.some(Number.isFinite))
    return rows.some((row) => /^\d{4}[.년/-][\d.년월일/\s-]*$/.test(row[time])) ? null : undefined;
  if(!dates.every(Number.isFinite))return null;
  const granularity=(s:string)=>s.match(/\d+/g)?.length;
  const precision=granularity(rows[0][time]);
  const groups=new Map<string,number[]>();
  const byDate=new Map<number,{label:string;rows:Map<string,number>}>();
  for(const [i,r] of rows.entries()){
    const name=r[group],label=r[time];
    if(granularity(label)!==precision)return null;
    const day=byDate.get(dates[i])??{label,rows:new Map<string,number>()};
    if(day.rows.has(name))return null;
    day.rows.set(name,i);
    byDate.set(dates[i],day);
    const ids=groups.get(name)??[];
    ids.push(i);
    groups.set(name,ids);
  }
  if(byDate.size<2||byDate.size*groups.size!==rows.length)return null;
  const series=Array.from(groups);
  const ordered=Array.from(byDate).sort(([a],[b])=>a-b);
  const first=ordered[0][0],span=ordered[ordered.length-1][0]-first;
  return {
    times:ordered.map(([,day])=>day.label),
    offsets:ordered.map(([instant])=>(instant-first)/span),
    series,
    per:ordered.map(([,day])=>series.map(([name])=>day.rows.get(name)!))
  };
}

// The profile has already parsed and checked each unit. Compare the decimal
// digits to the shortest round trip, including when JS uses an exponent.
// Distinct source measurements must not become a spurious constant series.
export function represented(raw:string,n:number){
  const token=raw.trim().replaceAll(",","").match(/^[+-]?(\d+)(?:\.(\d+))?/);
  if(!token||!Number.isFinite(n))return false;
  const fraction=token[2]??"";
  const digits=(token[1]+fraction).replace(/^0+/,"");
  if(!digits)return n===0;
  const [coefficient,exponent]=Math.abs(n).toExponential().split("e");
  return (n<0)===(token[0][0]==="-")&&+exponent===digits.length-fraction.length-1&&
    coefficient.replace(".","")===digits.replace(/0+$/,"");
}

// Widths are conservative SVG estimates for the fixed date alphabet at 18px.
// Keep whole calendar labels and leave enough room at both viewBox edges.
export function timeAxis(domain:SeriesDomain,left:number,right:number,required:number){
  const widths=domain.times.map(date=>Array.from(date).reduce((w,ch)=>
    w+(/[년월일]/u.test(ch)?18:/\d/.test(ch)?12:7),0));
  left=Math.max(left,6+widths[0]/2);
  right=Math.min(right,794-widths[widths.length-1]/2);
  if(right<=left)return;
  const x=domain.offsets.map(f=>left+(right-left)*f);
  const all=x.length<7;
  if(x.some((v,i)=>i>0&&v-x[i-1]<Math.max(required,all?6+(widths[i]+widths[i-1])/2:0)))return;
  return {left,right,x};
}

// Never fold the source key. A distinct alias may clarify two similar keys,
// but neither exact aliases nor their printable forms can join two groups.
export function seriesNames(domain:SeriesDomain,labels:string[],pointEdits=false){
  const names=new Map<string,string>();
  for(const [source,ids] of domain.series){
    const aliases=new Set(ids.map(i=>labels[i]));
    if(aliases.size>1){
      if(!pointEdits)return false;
      // A manually edited point keeps its group's original legend caption.
      aliases.add(source);
    }
    for(const alias of aliases){
      const key=alias?.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
      if(!key||names.has(key)&&names.get(key)!==source)return false;
      names.set(key,source);
    }
  }
  return true;
}

// Use the tick interval to choose initial precision, then check the actual
// printed values. A quarter of a range need not be a power-of-ten increment.
// Keep the original units in both decimal and exponential notation.
export function axisTicks(lo:number,hi:number){
  const span=hi-lo,step=span/4;
  if(!Number.isFinite(span)||span<0||span>0&&!step)return;
  const values=Array.from({length:5},(_,i)=>i===4?hi:lo+step*i);
  const magnitude=Math.max(Math.abs(lo),Math.abs(hi));
  const tolerance=Math.min(step/1000,Number.EPSILON*magnitude*4);
  const exponent=Math.floor(Math.log10(step||magnitude||1));
  for(const scientific of [false,true]){
    const precision=scientific?Math.floor(Math.log10(magnitude||1))-exponent:-exponent;
    for(let digits=Math.max(0,precision);digits<=12;digits++){
      const labels=values.map(v=>{
        const s=scientific?v.toExponential(digits):v.toFixed(digits);
        return +s===0?"0":s;
      });
      if(labels.every((s,i)=>s.length<=13&&Math.abs(+s-values[i])<=tolerance&&
        (!span||!i||+s>+labels[i-1])))return labels;
    }
  }
}

// A timeline, a sequence of frames and a list of dated marks are three
// different consumers of the same calendar. Role edits do not pick a chart.
import type {ChartKind,DataProfile} from "../../src/v3/profile";
export function encoding(p:DataProfile,k:ChartKind,chosen:boolean){
  const c=p.cols;
  const bound=k==="skyline"||k==="candlestick";
  const framed=k==="barRace";
  const grouped=k==="bullet"||k==="dumbbell";
  if(c.rank!=null&&p.unit[c.rank])return;
  // A manual chart can consume a different column than the profile's first value.
  const field = k === "bump" ? c.rank : k === "bullet" ? c.target : k === "skyline" ? c.total : undefined;
  if (field != null && p.numbers[field].some((n, i) => !represented(p.rows[i][field], n))) return;
  if(!chosen){
    if(c.total!=null&&k!=="skyline"||c.target!=null&&!grouped||c.rank!=null&&k!=="bump")return;
    if(c.rank!=null&&c.value!=null)return;
    for(const col of [c.value,c.total,c.target,c.rank]){
      if(col==null||!p.numbers[col].length)continue;
      const data=p.numbers[col];
      if(!axisTicks(Math.min(...data),Math.max(...data)))return;
    }
  }
  return {framed,markWidth:bound?Math.min(52,450/p.observations!.times.length)+2:16};
}
export function markLabel(name:string,date:string,h:number){
  const em=(s:string)=>Array.from(s).reduce((n,ch)=>n+(/[0-9]/.test(ch)?.64:/[-./ ]/.test(ch)?.4:1.04),0);
  const width=158,preferred=Math.min(22,(h-4)/1.22);
  const full=[name,date].filter(Boolean).join(" ");
  const fit=Math.min(preferred,Math.floor(width/em(full)));
  if(fit>=16)return {size:fit,lines:[full]};
  if(!date||h<38)return;
  const size=Math.min(20,Math.floor(width/Math.max(em(name),em(date))),Math.floor((h-5)/2.2));
  if(size>=14)return {size,lines:[name,date]};
}
