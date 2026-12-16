import type {DocumentGroup,DocumentOutline} from "../document/ownership";
import type {ResolutionTrace} from "../../src/v6/binding/model";
import type {Choice} from "../document/planner";
import type {License} from "./claim";
import type {Facts} from "../../src/v3/decision";

// An occurrence is a set of original value intervals. Do not identify a claim by text,
// figure key, position on a page or by the chart type the renderer happened to choose.
export interface Observation {
  occurrence:string; first:number; last:number; source:[number,number]; kind:string;
  scope:string; interpretation:ResolutionTrace["status"]; roles:string[];
  missing:string[]; reasons:string[]; shared:string[]; competing:string[];
  authorization:"pending"|"refused"|"licensed"; facts:Facts;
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
  const row:Observation={occurrence,first,last,source:[t.start,t.end],kind:t.kind,scope:t.scope,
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
  row.authorization=license?.ok&&license.sourceOccurrenceId===row.occurrence?"licensed":"refused";
  if(row.authorization==="refused"&&reason&&!row.reasons.includes(reason))row.reasons.push(reason);
}
export const claimsOf=(choice:Choice)=>choice.claims??(choice.figure?[choice.figure]:[]);
export function readingLedger(g:DocumentGroup){
  const rows=new Map<string,ReadingReceipt>();
  const key=(a:Observation)=>a.occurrence||a.source.join("-")+":"+a.kind;
  const insert=(a:Observation)=>{
    const k=key(a),old=rows.get(k);
    if(old){
      old.reasons=[...new Set([...old.reasons,...a.reasons])].sort();
      if(a.authorization==="licensed"&&old.authorization!=="licensed"){
        const reasons=old.reasons;
        Object.assign(old,a,{reasons});
      }
      return;
    }
    rows.set(k,{...a,stage:"interpretation",generated:0,probed:0,fit:0,chosen:0,shown:0});
  };
  const d=g.structure50;
  for(const a of d?observations.get(d)??[]:[])insert(a);
  function admit(l:License,first:number,last:number,kind:string){
    const old=rows.get(l.sourceOccurrenceId);
    if(old){old.authorization="licensed";return}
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
