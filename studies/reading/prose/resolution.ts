import type {MeasuredEdge} from "./rhythm";
/** Additional detail must be a strict partition refinement of the evidence
 * in an already admissible display. It cannot change the set of messages.
 * Object identity, family scores and topic strings do not grant this right.
 */
type Interval={start:number;end:number;block:number;row?:number;role:string};
function contiguous(seq:Interval[]){
 return seq.length>0&&seq.every((x,j)=>Number.isInteger(x.start)&&x.end>x.start&&
  (!j||x.block===seq[j-1].block&&x.start===seq[j-1].end));
}
const fields=new Set(['run','line','item']);
const guarded=(x:Interval)=>x.role==="crest"||x.role==="point";
export function refines(broad:Interval[],narrow:Interval[]){
 if(!contiguous(broad)||!contiguous(narrow)||narrow.length<=broad.length)return false;
 const stable=broad.filter(guarded);
 if(!stable.length||broad.at(-1)?.role!=="crest")return false;
 let j=0,expanded=0,prior=0,pair='';
 for(const slot of broad){
  const a=narrow[j++];if(!a||a.start!==slot.start||a.block!==slot.block)return false;
  if(a.end===slot.end){
    if(a.role!==slot.role||a.row!==slot.row)return false;
    if(fields.has(slot.role))return false; // no unmatched evidence row
    continue;
  }
  if(!fields.has(slot.role)||!slot.row||a.row!==slot.row||a.row!==prior+1||a.end>=slot.end)return false;
  const b=narrow[j++];
  if(!b||a.row!==b.row||b.end!==slot.end||a.role===b.role||guarded(a)||guarded(b))return false;
  const grant=a.role+'/'+b.role;
  if(!['ground/return','entity/detail','stem/tail','key/value'].includes(grant)||pair&&grant!==pair)return false;
  prior=a.row;pair=grant;expanded++;
 }
 return j===narrow.length&&expanded>=2;
}
function fits(a:MeasuredEdge,b:MeasuredEdge){
 if(!a.composition||!b.composition||a.composition.source!=="form"||b.composition.source!=="syntax")return;
 if(a.composition.plain||b.composition.plain||a.composition.attached||b.composition.attached||
    a.composition.option||b.composition.option||a.aligned||b.aligned||a.retained||b.retained||a.figure||b.figure||
    a.start!==b.start||a.end!==b.end||a.end-a.start!==1||a.originalInk!==b.originalInk||
    !a.originalInk||!a.proof?.spans||!b.proof?.spans)return;
 if(!refines(a.proof.spans,b.proof.spans))return;
 const old=a.composition.ink,now=b.composition.ink;
 const obstacle=!a.verdict||!b.verdict||a.verdict.status!==b.verdict.status||
    a.verdict.status==="protected"||a.verdict.status==="violation"||a.verdict.risk!==b.verdict.risk||
    JSON.stringify(a.verdict.satisfied)!==JSON.stringify(b.verdict.satisfied)||
    JSON.stringify(a.verdict.reasons)!==JSON.stringify(b.verdict.reasons)||
    b.focusLoss!==a.focusLoss||a.intent?.key!==b.intent?.key?"duty":
    !old||!now||old.orphans<now.orphans||!isFinite(now.floor)||now.floor<b.composition.floor?"type":
    // Discount only the different fixed type benefit. Every other cost,
    // including the measured reading cost, stays charged.
    b.cost+Math.min(b.benefit??NaN,138)>a.cost+Math.min(a.benefit??NaN,138)?"cost":"";
 return {obstacle,before:old?.floor,after:now?.floor,orphans:[old?.orphans,now?.orphans],first:a.cost,second:b.cost};
}
export function resolution<T extends MeasuredEdge>(edges:T[],density:string):T[]{
 if(density!=="dense")return edges;
 // Keep the broader layout as a reachable fallback. A verified
 // refinement may outrank it only among identical duties and risk.
 const preferred=new Map<T,number>();
 for(const a of edges){
   const valid=edges.filter(b=>fits(a,b)?.obstacle==="");
   if(valid.length===1){
     const current=valid[0];
     const cost=a.cost;
     preferred.set(current,Math.min(preferred.get(current)??Infinity,cost-1));
   }
 }
 return edges.map(e=>preferred.has(e)?{...e,cost:Math.min(e.cost,preferred.get(e)!)}:e);
}
