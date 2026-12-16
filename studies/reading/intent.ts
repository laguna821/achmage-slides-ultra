import type {DocumentGroup,DocumentOutline} from "../document/ownership";
import type {ResolutionTrace,Role,SourceRef} from "../../src/v6/binding/model";
import type {MaterialReport} from "../../src/v6/materials/model";
import type {Clause} from "../event/model";
import type {Choice} from "../document/planner";
import type {License} from "./claim";
import type {Facts} from "../../src/v3/decision";

type Address=[owner:number,start:number,end:number];
type ContextMark={role:"time"|"condition"|"negation"|"modality"|"denominator"|"attribution";source:[number,number]};
type ReadingAlternative=Pick<Observation,"kind"|"scope"|"interpretation"|"authorization"|"missing"|"competing"|"reasons"|"bindings"|"context">;
const traceContext=new WeakMap<ResolutionTrace,ContextMark[]>();
const contextualMarks:[ContextMark["role"],RegExp][]=[
  ["modality",/\b(?:may|might|could|would|possibly|estimated|predicted|projected)\b|(?:추정|예상|가정|가능성|전망|수\s*있)/giu],
  ["negation",/\b(?:not|never|no|neither|cannot)\b|n['’]t\b|(?:않|아닌|아니[다었]|없|미포함|제외)/giu],
  ["denominator",/\b(?:out\s+of|of|per)\s+[\d,]+(?:\.\d+)?\b|[\d,]+(?:\.\d+)?\s*(?:명|건|회|일|개)?\s*중(?=\s|[,，])|\/\s*\d+/giu],
  ["attribution",/\b(?:according to|said|stated|argued|reported by)\b|(?:라고|다고)\s*(?:말|밝|전|주장|답)|에\s*따르면/giu],
  ["condition",/\b(?:if|unless|except|excluding|provided that|only when)\b|(?:다만|경우에만|에\s*한해|예외|조건)/giu],
];

// Keep refused or unpaired measurements at their original coordinates. These
// diagnostics never fill an axis, attribute a statement or authorize a graphic.
export function retainObservations(raw:string,doc:MaterialReport,traces:ResolutionTrace[],clauses:readonly Clause[]){
  const occupied=new Set(traces.flatMap(t=>t.rows.map(r=>r.value.start)));
  const result=traces.slice();
  for(const p of clauses){
    const missing=p.amounts.filter(a=>!occupied.has(a.value.start));
    if(!missing.length)continue;
    const rows=missing.map(({value,unit})=>({value,unit,candidates:[],domain:[]}));
    result.push({kind:"prose",scope:p.scope,start:p.start,end:p.end,status:"incomplete",shared:[],rows,
      reasons:[...new Set(["unbound-measurement",...p.guards])].sort()});
  }
  for(const t of result){
    if(t.kind==="table"||t.start<0||t.end>raw.length||!t.rows.length)continue;
    const marks:ContextMark[]=[];
    for(const owner of new Set(t.rows.map(r=>r.value.owner))){
      for(const atom of doc.blocks[owner]?.atoms??[]){
        if((atom.kind==="time"||atom.kind==="condition")&&atom.start>=t.start&&atom.end<=t.end)
          marks.push({role:atom.kind,source:[atom.start,atom.end]});
      }
    }
    const segment=raw.slice(t.start,t.end);
    for(const [role,pattern] of contextualMarks)for(const m of segment.matchAll(pattern)){
      const start=t.start+m.index,end=start+m[0].length;
      if(!marks.some(x=>(x.role===role||x.role==="time")&&x.source[0]<=start&&end<=x.source[1]))
        marks.push({role,source:[start,end]});
    }
    if(marks.length)traceContext.set(t,marks.sort((a,b)=>a.source[0]-b.source[0]||a.source[1]-b.source[1]));
  }
  return result;
}

// An occurrence is a set of original value intervals. Do not identify a claim by text,
// figure key, position on a page or by the chart type the renderer happened to choose.
export interface Observation {
  occurrence:string; first:number; last:number; source:[number,number]; kind:string;
  scope:string; interpretation:ResolutionTrace["status"]; roles:string[];
  missing:string[]; reasons:string[]; shared:string[]; competing:string[];
  authorization:"pending"|"refused"|"licensed"; facts:Facts;
  bindings?:Partial<Record<Role,Address>>[];
  context?:ContextMark[];
  alternatives?:ReadingAlternative[];
}
export type Stage="interpretation"|"authorization"|"generation"|"selection"|"measurement"|"allocation"|"commit"|"visible";
export type ReadingReceipt=Observation & {stage:Stage; generated:number; probed:number; fit:number; chosen:number; shown:number};
const observations=new WeakMap<DocumentOutline,Observation[]>();
const identity=(t:ResolutionTrace)=>t.rows.map(r=>r.value.start+"-"+r.value.end).join("_");
export function recordReading(g:DocumentGroup,first:number,last:number,t:ResolutionTrace){
  const owner=g.structure50;
  if(!owner)return;
  let items=observations.get(owner);
  if(!items){items=[];observations.set(owner,items)}
  const occurrence=identity(t);
  const roles=["axis","entity","field","value","unit","actor","predicate","condition"] as const;
  const assigned=roles.filter(role=>t.rows.length&&t.rows.every(r=>r[role]));
  const competing=roles.filter(role=>t.rows.some(r=>new Set(r.candidates.filter(c=>c.role===role)
    .map(c=>c.ref.owner+":"+c.ref.start+"-"+c.ref.end)).size>1));
  const shared=[...new Set(t.shared.map(s=>s.role))].sort();
  const address=(r:SourceRef):Address=>[r.owner,r.start,r.end];
  const bindings=t.rows.map(r=>Object.fromEntries(roles.flatMap(k=>r[k]?[[k,address(r[k]!)]]:[])));
  const row:Observation={occurrence,first,last,source:[t.start,t.end],kind:t.kind,scope:t.scope,
    bindings,context:traceContext.get(t),
    interpretation:t.status,roles:assigned,competing,shared,
    missing:["axis","field","unit"].filter(x=>!assigned.some(r=>r===x)),reasons:[...t.reasons],
    authorization:"pending",facts:{observations:t.rows.length||undefined,
      subjects:assigned.includes("axis")?new Set(t.rows.map(x=>x.axis!.text)).size:undefined,
      indicators:assigned.includes("field")?new Set(t.rows.map(x=>x.field!.text)).size:undefined,
      numericComparison:t.status==="confirmed"&&t.rows.length>=2}};
  items.push(row);
  return row;
}
export function settle(row:Observation|undefined,license:License|undefined,reason:string){
  if(!row)return;
  row.authorization=license?.ok&&license.scope===row.scope&&license.sourceOccurrenceId===row.occurrence?"licensed":"refused";
  if(row.authorization==="refused"&&reason&&!row.reasons.includes(reason))row.reasons.push(reason);
}
export const claimsOf=(choice:Choice)=>choice.claims??(choice.figure?[choice.figure]:[]);
export function readingLedger(g:DocumentGroup){
  const rows=new Map<string,ReadingReceipt>();
  const key=(a:Observation)=>a.occurrence||a.source.join("-")+":"+a.kind;
  const alternative=({kind,scope,interpretation,authorization,missing,competing,reasons,bindings,context}:Observation):ReadingAlternative=>
    ({kind,scope,interpretation,authorization,missing,competing,reasons:[...reasons].sort(),bindings,context});
  const priority=(a:ReadingAlternative)=>[a.authorization!=="licensed",a.interpretation!=="confirmed",JSON.stringify(a)].join("/");
  const insert=(a:Observation)=>{
    const k=key(a),old=rows.get(k);
    if(old){
      const alternatives=new Map((old.alternatives??[alternative(old)]).map(x=>[priority(x),x]));
      const next=alternative(a);
      alternatives.set(priority(next),next);
      const keys=[...alternatives.keys()].sort();
      const reasons=[...new Set([...old.reasons,...a.reasons])].sort();
      if(keys[0]===priority(next))Object.assign(old,a);
      old.reasons=reasons;
      if(keys.length>1)old.alternatives=keys.map(key=>alternatives.get(key)!);
      return;
    }
    rows.set(k,{...a,stage:"interpretation",generated:0,probed:0,fit:0,chosen:0,shown:0});
  };
  const d=g.structure50;
  for(const a of d?observations.get(d)??[]:[])insert(a);
  function admit(l:License,first:number,last:number,kind:string){
    const old=rows.get(l.sourceOccurrenceId);
    if(old){if(old.scope===l.scope)old.authorization="licensed";return}
    const offsets=l.sourceOccurrenceId.split("_").map(x=>x.split("-").map(Number));
    if(offsets.some(x=>x.length!==2||!x.every(Number.isInteger)))return;
    insert({occurrence:l.sourceOccurrenceId,first,last,source:[offsets[0][0],offsets.at(-1)![1]],kind,
      scope:l.scope,interpretation:"confirmed",roles:["axis","field","value"],missing:[],reasons:[],shared:[],competing:[],
      authorization:"licensed",facts:{observations:l.values.length,numericComparison:true}});
  }
  for(const p of d?.charts??[])if(p.license)admit(p.license,p.first,p.last,p.reading.kind);
  g.blocks.forEach((b,i)=>{if(b.kind==="table")for(const l of b.verifiedSeries??[])admit(l,i,i,"table")});
  const events=new Map<string,Set<string>>();
  type Event="generated"|"probed"|"fit"|"chosen";
  function record(id:string,stage:Event,shape:string){
    const row=rows.get(id);
    if(!row||row.authorization!=="licensed")return;
    const key=stage+"|"+id,seen=events.get(key)??new Set<string>();
    seen.add(shape);events.set(key,seen);row[stage]=seen.size;
  }
  function series(proofs:readonly License[],stage:Event){
    for(const proof of proofs)record(proof.sourceOccurrenceId,stage,"source-grid");
  }
  function count(c:Choice,stage:Event){
    const ids=new Set(claimsOf(c).map(m=>m.license?.sourceOccurrenceId));
    for(const id of ids){
      if(!id)continue;
      // CSS variants of the same arrangement are a single opportunity.
      record(id,stage,[c.start,c.end,c.shape].join("/"));
    }
  }
  function visible(id:string){
    const row=rows.get(id);
    if(row&&row.authorization==="licensed")row.shown=1;
  }
  function report(first:number,last:number){
    return [...rows.values()].filter(x=>x.first>=first&&x.first<=last).map(x=>{
      const stage:Stage=x.shown?"visible":x.interpretation!=="confirmed"&&x.authorization!=="licensed"?"interpretation":
        x.authorization!=="licensed"?"authorization":!x.generated?"generation":!x.probed?"selection":
        !x.fit?"measurement":!x.chosen?"allocation":"commit";
      return {...x,stage};
    });
  }
  return {count,report,visible,series};
}
export type ReadingLedger=ReturnType<typeof readingLedger>;
