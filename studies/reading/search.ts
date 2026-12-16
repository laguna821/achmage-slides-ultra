import {preferLedger} from "./sourcegrid";
import {reserveProbes} from "./reserve";
import {footprint,readPath} from "./spread";
import { type Choice, type Edge } from "../document/planner";
import { geometry } from "../section/measure";
import {feedback,opportunities} from "./opportunity";
const priority=(a:Choice,b:Choice)=>Number(!!b.figure)-Number(!!a.figure)||b.end-a.end||b.benefit-a.benefit||a.cost-b.cost||
  (a.shape<b.shape?-1:a.shape>b.shape?1:0)||compare(a.intent?.key??"",b.intent?.key??"")||compare(a.html,b.html);
const compare=(a:string,b:string)=>a===b?0:a<b?-1:1;
const distinct=(a:Choice[],key:(x:Choice)=>string|number)=>{
  const seen=new Set<string|number>();
  return a.filter(x=>{const k=key(x);if(seen.has(k))return false;seen.add(k);return true});
};
// The opportunity budget belongs to the start position. A large family of
// point sizes must never crowd all other boundaries out of the search.
export function selection(input:Choice[],rows?:Choice[][],semantic=false){
  const ranked = distinct(input.slice().sort(priority),x=>x.end+"|"+(semantic?x.intent?.key??"":"")+"|"+x.html);
  const purposes=semantic?distinct(ranked.filter(x=>x.intent),x=>x.intent!.key):[];
  const complete=semantic?ranked.filter(c=>c.intent?.hierarchy?.status==="resolved"&&c.shape.startsWith("s51-tree-")):[];
  const full=complete.filter(c=>c.end===complete[0].end);
  const families=distinct(full,c=>c.extent?.family??c.shape).slice(0,2);
  const floors=families.map(first=>full.filter(c=>c.extent?.family===first.extent?.family)
    .reduce((a,b)=>(a.extent?.em??0)<=(b.extent?.em??0)?a:b));
  const whole=[...new Set([...families,...floors])];
  const rights=rows?opportunities(ranked):[];
  // One representation per independently licensed occurrence before cosmetic repeats.
  // The remaining probes retain the existing page-boundary and width coverage.
  const protectedChoices=semantic?distinct(ranked.filter(x=>x.figure?.license?.ok),x=>
    x.figure!.license!.sourceOccurrenceId).slice(0,3):[];
  const bounded=[...new Set([...whole,...rights,...protectedChoices,...purposes,...distinct(ranked,x=>x.end),...distinct(ranked,x=>x.shape),...ranked])].slice(0,64).sort(priority);
  const bonded=semantic?distinct(bounded.filter(c=>c.shape.startsWith("s51-message")),c=>c.shape).slice(0,2):[];
  const probes=[...new Set([...whole,...rights,...protectedChoices,...bonded,
    ...purposes.filter(c=>bounded.includes(c)).slice(0,3),
    ...(rows?reserveProbes(bounded,rows):[]), ...bounded.slice(0,2), ...distinct(bounded,c=>c.end).slice(0,3),
    ...distinct(bounded,c=>c.shape).slice(0,3), ...bounded.slice().sort((a,b)=>a.end-b.end||priority(a,b)).slice(0,1),
    ...bounded
  ])].slice(0,8);
  return {considered:bounded.length,probes,bounded};
}
// Do not publish half of a connected reading task. Advance only over an
// authored bond and measured neighbours. Native pages and locks are fences.
// A failed proof drops all drafts (including figure occurrence counters).
export async function stageTask<T>(first:Edge,selected:Map<number,Edge>,keep:ReadonlySet<number>|undefined,
  fences:ReadonlySet<number>,initial:T,stage:(e:Edge,prior:T,index:number)=>Promise<T|undefined>){
  const ready:Array<{edge:Edge;value:T}>=[];
  let previous=initial;
  for(let e:Edge|undefined=first;e?.html;){
    const value=await stage(e,previous,ready.length);
    if(value===undefined)return {ready:[],failed:e};
    ready.push({edge:e,value});previous=value;
    if(e.end<=e.start||fences.has(e.end)||!keep?.has(e.end))break;
    e=selected.get(e.end);
  }
  return {ready,failed:undefined};
}

export type SurfaceCost={excluded?:Record<string,number>;generated:number;shortlist:number;probes:number;rejected:number;carry:number;final:number;committed:number};
export type ReviewSearch={
  assess:(choice:Choice,area:HTMLElement)=>NonNullable<Edge["verdict"]>;
  keep:Set<number>;
  reject?:(failed:Edge,prior:string[],restart?:number)=>Edge[];
};
export function allocate(rows:Choice[][],history:string[],probe:(html:string,start:number)=>number|undefined,
  breaks:number[],coupled:number[],area:HTMLElement,density:string,receipts:SurfaceCost[]=[],semantic=false,ledger?:import("./intent").ReadingLedger,review?:ReviewSearch){
  const graph=rows.map((row,i)=>{
    const {probes,considered,bounded}=selection(row,density==="dense"?rows:undefined,semantic);
    const options:(Edge & {foot?:string;aligned?:boolean})[]=[];
    const receipt:SurfaceCost={generated:row.length,shortlist:considered,probes:0,rejected:0,carry:0,final:0,committed:0};
    receipts[i]=receipt;
    for(const c of density==="dense"?feedback(probes,bounded,()=>options.length):probes){
      receipt.probes++;
      ledger?.count(c,"probed");
      const fill=probe(c.html,i);if(fill===undefined||!Number.isFinite(fill))continue;
      const live=geometry(area);if(!live)continue;
      const verdict=review?.assess(c,area);
      if(verdict?.status==="violation"){
        const excluded=receipt.excluded??={};
        for(const code of verdict.reasons)excluded[code]=(excluded[code]??0)+1;
        continue;
      }
      ledger?.count(c,"fit");
      const desired=density==="dense"?.53:density==="sparse"?.19:.38;
      const voidCost=Math.round(145*Math.max(0,desired-fill));
      const boundary=(coupled.includes(c.end)?86:0)-(breaks.includes(c.end)?8:0);
      const emphasis=density==="sparse"&&c.end-i>3?16*(c.end-i-3):0;
      const cost=139+live.cost+c.cost+boundary+voidCost+emphasis-Math.min(c.benefit,138);
      const aligned=c.shape.startsWith("record")||c.shape.startsWith("registry")||c.shape==="table";
      const completesTask=density!=="sparse"&&verdict?.status==="pass"&&c.intent?.status==="resolved"&&
        (c.intent.hierarchy?.status==="resolved"||c.shape.startsWith("s51-message")&&c.intent.keep.length>0);
      options.push({...c,cost,measured:probes.length,considered,foot:footprint(area,!!review),aligned,completesTask,
        ...(review?{verdict,breaksObligation:review.keep.has(c.start)||review.keep.has(c.end)}:{})});
    }
    receipt.rejected=receipt.probes-options.length;
    options.push({start:i,end:i+1,shape:"",cost:options.some(x=>x.figure)?215:options.length?112:0,
      ...(review?{verdict:{status:"unknown" as const,risk:0,reasons:["native-pending"]}}:{})});
    return preferLedger(options);
  });
  if(review)review.reject=(failed,prior,restart=failed.start)=>{
    const row=graph[failed.start],index=row.indexOf(failed);
    if(index<0||!failed.html||!Number.isInteger(restart)||restart<0||restart>failed.start)return [];
    row.splice(index,1);
    return readPath(graph,prior,restart);
  };
  return readPath(graph,history);
}