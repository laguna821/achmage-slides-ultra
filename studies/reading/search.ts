import {preferLedger} from "./sourcegrid";
import {reserveProbes} from "./reserve";
import {footprint,readPath} from "./spread";
import { type Choice, type Edge } from "../document/planner";
import { geometry } from "../section/measure";
import {feedback,opportunities} from "./opportunity";
const priority=(a:Choice,b:Choice)=>Number(!!b.figure)-Number(!!a.figure)||b.end-a.end||b.benefit-a.benefit||a.cost-b.cost||
  (a.shape<b.shape?-1:a.shape>b.shape?1:a.html<b.html?-1:a.html>b.html?1:0);
const distinct=(a:Choice[],key:(x:Choice)=>string|number)=>{
  const seen=new Set<string|number>();
  return a.filter(x=>{const k=key(x);if(seen.has(k))return false;seen.add(k);return true});
};
// The opportunity budget belongs to the start position. A large family of
// point sizes must never crowd all other boundaries out of the search.
export function selection(input:Choice[],rows?:Choice[][],semantic=false){
  const ranked = distinct(input.slice().sort(priority),x=>x.end+"|"+x.html);
  const rights=rows?opportunities(ranked):[];
  // One representation per independently licensed occurrence before cosmetic repeats.
  // The remaining probes retain the existing page-boundary and width coverage.
  const protectedChoices=semantic?distinct(ranked.filter(x=>x.figure?.license?.ok),x=>
    x.figure!.license!.sourceOccurrenceId).slice(0,3):[];
  const bounded=[...new Set([...rights,...protectedChoices,...distinct(ranked,x=>x.end),...distinct(ranked,x=>x.shape),...ranked])].slice(0,64).sort(priority);
  const probes=[...new Set([...rights,...protectedChoices,
    ...(rows?reserveProbes(bounded,rows):[]), ...bounded.slice(0,2), ...distinct(bounded,c=>c.end).slice(0,3),
    ...distinct(bounded,c=>c.shape).slice(0,3), ...bounded.slice().sort((a,b)=>a.end-b.end||priority(a,b)).slice(0,1),
    ...bounded
  ])].slice(0,8);
  return {considered:bounded.length,probes,bounded};
}
export type SurfaceCost={generated:number;shortlist:number;probes:number;rejected:number;carry:number;final:number;committed:number};
export function allocate(rows:Choice[][],history:string[],probe:(html:string,start:number)=>number|undefined,
  breaks:number[],coupled:number[],area:HTMLElement,density:string,receipts:SurfaceCost[]=[],semantic=false,ledger?:import("./intent").ReadingLedger){
  const graph=rows.map((row,i)=>{
    const {probes,considered,bounded}=selection(row,density==="dense"?rows:undefined,semantic);
    const options:(Edge & {foot?:string;aligned?:boolean})[]=[];
    const receipt={generated:row.length,shortlist:considered,probes:0,rejected:0,carry:0,final:0,committed:0};
    receipts[i]=receipt;
    for(const c of density==="dense"?feedback(probes,bounded,()=>options.length):probes){
      receipt.probes++;
      ledger?.count(c,"probed");
      const fill=probe(c.html,i);if(fill===undefined||!Number.isFinite(fill))continue;
      const live=geometry(area);if(!live)continue;
      ledger?.count(c,"fit");
      const desired=density==="dense"?.53:density==="sparse"?.19:.38;
      const voidCost=Math.round(145*Math.max(0,desired-fill));
      const boundary=(coupled.includes(c.end)?86:0)-(breaks.includes(c.end)?8:0);
      const emphasis=density==="sparse"&&c.end-i>3?16*(c.end-i-3):0;
      const cost=139+live.cost+c.cost+boundary+voidCost+emphasis-Math.min(c.benefit,138);
      const aligned=c.shape.startsWith("record")||c.shape.startsWith("registry")||c.shape==="table";
      options.push({...c,cost,measured:probes.length,considered,foot:footprint(area),aligned});
    }
    receipt.rejected=receipt.probes-options.length;
    options.push({start:i,end:i+1,shape:"",cost:options.some(x=>x.figure)?215:options.length?112:0});
    return preferLedger(options);
  });
  return readPath(graph,history);
}