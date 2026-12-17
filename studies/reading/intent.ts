import type {DocumentGroup,DocumentOutline} from "../document/ownership";
import {observationRoles as roles,type ObservationFrame,type ResolutionTrace,type Role,type RoleCandidate,type SourceRef} from "../../src/v6/binding/model";
import type {MaterialReport} from "../../src/v6/materials/model";
import type {Clause} from "../event/model";
import type {Choice} from "../document/planner";
import type {License} from "./claim";
import type {Facts} from "../../src/v3/decision";

type Address=[owner:number,start:number,end:number];
type ContextMark={role:"time"|"condition"|"negation"|"modality"|"denominator"|"attribution";source:[number,number]};
type Binding=Partial<Record<Role,Address>> & {fieldParts?:Address[]};
type Candidate=Pick<RoleCandidate,"role"|"against"> & {ref:Address;via:RoleCandidate["via"]|"domain"};
const address=(r:SourceRef):Address=>[r.owner,r.start,r.end];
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
  bindings?:Binding[];
  candidates?:Candidate[][];
  gaps?:ObservationFrame["missing"][];
  sharing?:{role:Role;donor:Address;receivers:number[]}[];
  search?:ResolutionTrace["search"];
  context?:ContextMark[];
}
export type Stage="interpretation"|"authorization"|"generation"|"selection"|"measurement"|"allocation"|"commit"|"visible";
type ReadingAlternative=Observation & {stage:Stage; generated:number; probed:number; fit:number; chosen:number; shown:number};
export type ReadingReceipt=ReadingAlternative & {alternatives?:ReadingAlternative[]};
const observations=new WeakMap<DocumentOutline,Observation[]>();
// Proofs include text. Keep them outside the serializable selection trace.
const proofs=new WeakMap<Observation,License>();
const identity=(t:ResolutionTrace)=>t.rows.map(r=>r.value.start+"-"+r.value.end).join("_");
function observation(first:number,last:number,t:ResolutionTrace):Observation{
  const occurrence=identity(t);
  const assigned=roles.filter(role=>t.rows.length&&t.rows.every(r=>r[role]));
  const candidates=t.rows.map(r=>{
    const all=r.candidates.map(({role,ref,via,against}):Candidate=>({role,ref:address(ref),via,against}));
    for(const axis of r.domain??[]){
      if(!all.some(c=>c.role==="axis"&&c.ref[0]===axis.owner&&c.ref[1]===axis.start&&c.ref[2]===axis.end))
        all.push({role:"axis",ref:address(axis),via:"domain"});
    }
    return all;
  });
  const competing=roles.filter(role=>candidates.some(row=>new Set(row.filter(c=>c.role===role)
    .map(c=>c.ref.join("/"))).size>1));
  const shared=[...new Set(t.shared.map(s=>s.role))].sort();
  const sharing=t.shared.map(s=>({role:s.role,donor:address(s.donor),receivers:[...s.receivers]}));
  const bindings=t.rows.map(r=>{
    const binding:Binding={};
    for(const k of roles)if(r[k])binding[k]=address(r[k]!);
    if(r.fieldParts)binding.fieldParts=r.fieldParts.map(address);
    return binding;
  });
  return {occurrence,first,last,source:[t.start,t.end],kind:t.kind,scope:t.scope,
    bindings,candidates,sharing,search:t.search,context:traceContext.get(t),
    gaps:t.rows.some(r=>r.missing)?t.rows.map(r=>r.missing):undefined,
    interpretation:t.status,roles:assigned,competing,shared,
    missing:["axis","field","unit"].filter(x=>x==="unit"?t.rows.some(r=>!r.unit&&!r.count):!assigned.some(r=>r===x)),
    reasons:[...t.reasons],
    authorization:"pending",facts:{observations:t.rows.length||undefined,
      subjects:assigned.includes("axis")?new Set(t.rows.map(x=>x.axis!.text)).size:undefined,
      indicators:assigned.includes("field")?new Set(t.rows.map(x=>x.field!.text)).size:undefined,
      numericComparison:t.status==="confirmed"&&t.rows.length>=2}};
}
export function recordReading(g:DocumentGroup,first:number,last:number,t:ResolutionTrace){
  const owner=g.structure50;
  if(!owner)return;
  let items=observations.get(owner);
  if(!items){items=[];observations.set(owner,items)}
  const row=observation(first,last,t);
  items.push(row);
  return row;
}
export function settle(row:Observation|undefined,license:License|undefined,reason:string){
  if(!row)return;
  if(license?.ok&&row.interpretation==="confirmed"&&license.scope===row.scope&&license.sourceOccurrenceId===row.occurrence){
    row.authorization="licensed";
    proofs.set(row,license);
  }else{
    row.authorization="refused";
    proofs.delete(row);
  }
  if(row.authorization==="refused"&&reason&&!row.reasons.includes(reason))row.reasons.push(reason);
}
export const claimsOf=(choice:Choice)=>choice.claims??(choice.figure?[choice.figure]:[]);
export function readingLedger(g:DocumentGroup){
  const rows=new Map<string,Map<string,ReadingAlternative>>();
  const byProof=new WeakMap<License,ReadingAlternative>();
  const byRepresentation=new Map<string,Set<ReadingAlternative>>();
  function insert(a:Observation){
    const id=a.occurrence||a.source.join("-")+":"+a.kind;
    const paths=rows.get(id)??new Map<string,ReadingAlternative>();
    rows.set(id,paths);
    const copy={...a,reasons:[...a.reasons].sort()};
    // Only observationally identical analyses may share counters. In particular,
    // never union the veto reasons on a refused path into a licensed reading.
    const key=JSON.stringify(copy);
    let row=paths.get(key);
    if(!row){
      row={...copy,stage:"interpretation",generated:0,probed:0,fit:0,chosen:0,shown:0};
      paths.set(key,row);
    }
    const proof=proofs.get(a);
    if(proof){
      byProof.set(proof,row);
      if(proof.representationId){
        const set=byRepresentation.get(proof.representationId)??new Set<ReadingAlternative>();
        set.add(row);
        byRepresentation.set(proof.representationId,set);
      }
    }
  }
  const d=g.structure50;
  for(const a of d?observations.get(d)??[]:[])insert(a);
  function admit(l:License,first:number,last:number,kind:string,t?:ResolutionTrace){
    if(byProof.has(l))return;
    const offsets=l.sourceOccurrenceId.split("_").map(x=>x.split("-").map(Number));
    if(offsets.some(x=>x.length!==2||!x.every(Number.isInteger)))return;
    // Verified grids and sibling lists can be registered after interpretation.
    // Keep an independent receipt even if there was a refused prose reading.
    const a:Observation=t?.rows?.length?observation(first,last,t):{
      occurrence:l.sourceOccurrenceId,first,last,source:[offsets[0][0],offsets.at(-1)![1]],kind,
      scope:l.scope,interpretation:"confirmed",roles:[],missing:["bindings"],reasons:[],shared:[],competing:[],
      authorization:"pending",facts:{observations:l.values.length,numericComparison:true}};
    settle(a,l,"inconsistent-source");
    insert(a);
  }
  for(const p of d?.charts??[])if(p.license)admit(p.license,p.first,p.last,p.reading.kind,p.reading);
  g.blocks.forEach((b,i)=>{if(b.kind==="table")for(const l of b.verifiedSeries??[])admit(l,i,i,"table")});
  type Event="generated"|"probed"|"fit"|"chosen";
  const events=new WeakMap<ReadingAlternative,Map<Event,Set<string>>>();
  function recipient(proof:License|string){
    if(typeof proof!=="string"){
      const exact=byProof.get(proof);
      if(exact)return exact;
      const set=byRepresentation.get(proof.representationId);
      if(set?.size===1){
        const [a]=set;
        if(a.occurrence===proof.sourceOccurrenceId&&a.scope===proof.scope)return a;
      }
      return;
    }
    // Older callers can only establish visibility for a unique license.
    const licensed=[...rows.get(proof)?.values()??[]].filter(a=>a.authorization==="licensed");
    if(licensed.length===1)return licensed[0];
  }
  function record(proof:License,stage:Event,shape:string){
    const row=recipient(proof);
    if(!row)return;
    const log=events.get(row)??new Map<Event,Set<string>>();
    const seen=log.get(stage)??new Set<string>();
    seen.add(shape);log.set(stage,seen);events.set(row,log);
    row[stage]=seen.size;
  }
  function series(proofs:readonly License[],stage:Event){
    for(const proof of proofs)record(proof,stage,"source-grid");
  }
  function count(c:Choice,stage:Event){
    // CSS variants of the same arrangement are a single opportunity.
    for(const {license} of claimsOf(c))if(license)record(license,stage,[c.start,c.end,c.shape].join("/"));
  }
  function visible(proof:License|string){
    const row=recipient(proof);
    if(row)row.shown=1;
  }
  function snapshot(x:ReadingAlternative):ReadingAlternative{
    const stage:Stage=x.shown?"visible":x.interpretation!=="confirmed"?"interpretation":
      x.authorization!=="licensed"?"authorization":!x.generated?"generation":!x.probed?"selection":
      !x.fit?"measurement":!x.chosen?"allocation":"commit";
    return {...x,stage};
  }
  function report(first:number,last:number){
    const output:ReadingReceipt[]=[];
    for(const paths of rows.values()){
      const variants=[...paths.entries()].filter(([,x])=>x.first>=first&&x.first<=last);
      if(!variants.length)continue;
      variants.sort(([ka,a],[kb,b])=>b.shown-a.shown||
        Number(b.authorization==="licensed")-Number(a.authorization==="licensed")||
        Number(b.interpretation==="confirmed")-Number(a.interpretation==="confirmed")||
        b.chosen-a.chosen||b.fit-a.fit||b.probed-a.probed||b.generated-a.generated||(ka<kb?-1:ka>kb?1:0));
      const alternatives=variants.map(([,x])=>snapshot(x));
      output.push(alternatives.length===1?alternatives[0]:{...alternatives[0],alternatives});
    }
    return output;
  }
  // A rejected suffix may span native commits. The observation and its
  // measurement were real, but withdrawn pages no longer select or display it.
  function checkpoint(first:number,end:number){
    const saved=[...rows.values()].flatMap(paths=>[...paths.values()])
      .filter(row=>row.first<end&&row.last>=first)
      .map(row=>({row,shown:row.shown,chosen:row.chosen,shapes:new Set(events.get(row)?.get("chosen"))}));
    return ()=>{
      for(const {row,shown,chosen,shapes} of saved){
        row.shown=shown;row.chosen=chosen;
        events.get(row)?.set("chosen",new Set(shapes));
      }
    };
  }
  return {count,report,visible,series,checkpoint};
}
export type ReadingLedger=ReturnType<typeof readingLedger>;
