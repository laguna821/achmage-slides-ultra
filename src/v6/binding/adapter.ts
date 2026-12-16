import type { Block, Group } from "../../v2/source";
import type { DiagramSpec } from "../../v2/atlas";
import { suggest, type RelationEvidence as Fact } from "../../v4/evidence";
import { tagPassages } from "../../v4/language";
import { collect } from "../materials/collect";
import { copyAtom, trace } from "../evidenceGraph";
import type { SourceSpan } from "../spans";
import { resolveBindings } from "./index";
import { witness, type ObservationFrame, type ResolutionTrace, type TrialLevel } from "./model";

export type TrialSettings={__bindingTrial?:0|TrialLevel};
export function trialLevel(s:object){return (s as TrialSettings).__bindingTrial??3}

// The legacy evidence stores a measurement and its suffix as one span.
// Split only within that exact witness. Never search the document for an
// expected label, infer a missing field, or repair a legacy assignment.
function legacy(raw:string,groups:Group[]){
  const out:{status:Fact["status"];rows:Partial<ObservationFrame>[]}[]=[];
  for(const g of groups)for(const b of g.blocks)for(const f of b.semantics?.relations??[]){
    if(f.kind!=="comparison"||f.status==="rejected")continue;
    const p=f.proof;
    const ref=(r?:SourceSpan)=>r?witness(raw,-1,r.start,r.end):undefined;
    const rows=(p?.values??[]).map((v,i)=>{
      const bound=f.binding?.rows[i];
      const a=ref(bound?.value??v)!;
      const match=/[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/u.exec(a.text);
      const value=match?witness(raw,-1,a.start+match.index,a.start+match.index+match[0].length):a;
      const unit=value.end<a.end?witness(raw,-1,value.end,a.end):value.start>a.start?witness(raw,-1,a.start,value.start):undefined;
      return {value,unit,axis:ref(bound?.label??p?.labels[i]),field:ref(bound?.field??p?.field),actor:ref(bound?.actor),
        predicate:ref(bound?.action),entity:ref(p?.subject),condition:ref(p?.conditions?.[i])};
    });
    out.push({status:f.status,rows});
  }
  return out;
}
export async function compareAssignments(raw:string,baseline:Group[]){
  const material=await collect(raw,tagPassages,true);
  return [legacy(raw,baseline),...([1,2,3] as const).map(t=>
    resolveBindings(raw,material,t).filter(x=>x.rows.length>=2&&x.status!=="incomplete"))];
}
type TrialFact=Fact&{assignment?:ResolutionTrace};
function specFor(r:ResolutionTrace):DiagramSpec & {assigned:true}{
  const text=(refs:(SourceSpan&{text:string}|undefined)[],join:string)=>refs.filter(x=>!!x).map(x=>x.text).join(join);
  const first=r.rows[0];
  const measure=text([first.entity,first.field]," · ");
  return {family:"bar",assigned:true,measure:measure||undefined,
    labels:r.rows.map(f=>text([f.axis,f.condition]," · ")),
    values:r.rows.map(f=>{
      if(!f.unit)return f.value.text;
      if(f.unit.end===f.value.start)return f.unit.text+f.value.text;
      return f.value.text+(f.value.end===f.unit.start?"":" ")+f.unit.text;
    })};
}
export function assignmentSpec(f:TrialFact){
  if(f.status==="confirmed"&&f.assignment)return specFor(f.assignment);
}
function ownerOf(groups:Group[],span:SourceSpan){
  for(const g of groups){
    const at=g.blocks.findIndex(b=>b.node&&b.node.source.start<=span.start&&b.node.source.end>=span.end);
    if(at>=0)return {g,at};
  }
}
export async function attachAssignments(groups:Group[],raw:string,s:object,signal?:AbortSignal){
  const level=trialLevel(s);
  if(!level)return;
  const doc=await collect(raw,tagPassages,true);
  signal?.throwIfAborted();
  const resolved=resolveBindings(raw,doc,level);
  // The two readers may disagree. Automatic numeric comparisons have one
  // authority in this build. The original D alternatives remain recoverable.
  for(const g of groups)for(const b of g.blocks){
    for(const f of b.semantics?.relations??[])if(f.kind==="comparison")suggest(f,"수치 귀속 검토");
    if(b.kind==="table")b.restricted=true;
  }
  for(const reading of resolved){
    if(reading.status!=="confirmed")continue;
    const {rows}=reading;
    const start=ownerOf(groups,rows[0].value),last=ownerOf(groups,rows.at(-1)!.value);
    if(!start||!last||start.g!==last.g||start.at>last.at)continue;
    const run=start.g.blocks.slice(start.at,last.at+1);
    const b=run[0],source=b.node!.source;
    if(run.some(x=>!x.node||x.media?.length||x.clips?.length||x.kind==="code"||x.semantics?.graph?.callout))continue;
    if(run.length>1&&run.some(x=>x.kind!=="flow"&&x.kind!=="list"))continue;
    if(reading.scope==="quote"&&(b.kind!=="flow"||!b.html.trimStart().startsWith("<blockquote>")||run.length!==1))continue;
    if(reading.kind==="table"){
      // A secondary dimension cannot be dropped by a legacy table chart.
      if(b.kind!=="table"||b.head.length!==2||b.rows.length!==rows.length||rows.some(r=>r.condition))continue;
      b.restricted=false;
    }else if(b.restricted&&reading.scope!=="quote")continue;
    const sem=b.semantics??(b.semantics={relations:[],spans:[]});
    const offset=source.start;
    const refs=rows.flatMap(r=>r.candidates.map(c=>c.ref));
    if(refs.some(x=>!x.text||raw.slice(x.start,x.end)!==x.text))continue;
    const conditions=rows.flatMap(r=>r.condition?[r.condition]:[]);
    const fact:TrialFact={
      kind:"comparison",status:"confirmed",assignment:reading,
      rule:"수치 귀속 · T"+level,start:Math.max(0,reading.start-offset),end:reading.end-offset,
      labels:rows.map(r=>r.axis!.text),observations:rows.map(r=>r.value.text),
      measure:rows[0].field?.text,conditions:conditions.map(r=>r.text),
      through:run.length>1?run.length-1:undefined,
      support:refs.filter(x=>x.start>=offset).map(x=>({start:x.start-offset,end:x.end-offset})),
      proof:{span:{start:reading.start,end:reading.end},labels:rows.map(r=>r.axis!),values:rows.map(r=>r.value),
        field:rows[0].field,subject:rows[0].entity,conditions}
    };
    sem.relations.push(fact);
    if(sem.triangulation)sem.triangulation.push(trace({fact,atoms:refs.map(a=>copyAtom(a,"quantity",source.hash,"observation"))},fact.rule));
  }
}

// Quoted and multi-block observations need their own complete caption. If
// it cannot be committed as a whole the ordinary source pagination survives.
export function captioned(blocks:Block[],at:number){
  const candidates=(blocks[at].semantics?.relations??[]).filter((f:TrialFact)=>f.assignment&&f.status==="confirmed") as TrialFact[];
  if(candidates.length!==1)return;
  const f=candidates[0],quote=f.assignment!.scope==="quote";
  if(!quote&&!f.through)return;
  const run=blocks.slice(at,at+1+(f.through??0));
  if(run.some(b=>b.kind!=="flow"))return;
  const html=run.map(b=>b.kind==="flow"?b.html:"").join("");
  if(quote&&html.split("</blockquote>").length!==2)return;
  return {spec:specFor(f.assignment!),last:at+run.length-1,
    wrap:(picture:string)=>quote?html.replace("</blockquote>",()=>picture+"</blockquote>"):'<div class="evidence">'+html+"</div>"+picture};
}
