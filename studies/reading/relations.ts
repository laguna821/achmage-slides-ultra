import type {DocumentGroup} from "../document/ownership";
import type {SlideIntent, SourceSlice} from "./slide-intent";
import {plan, type Paragraph, type Plan, type Reading} from "./prose/plan";
import {authorities, junctions} from "./syntax";
import {act} from "./utterance";

// A block-local text offset is never a table row or a list ordinal.
export type Occurrence = Readonly<{group:string; block:number; span:
  {unit:"text";from:number;to:number} | {unit:"items"|"rows";slice:SourceSlice} | {unit:"asset";id:string}}>;
export type ClauseEvidence = {
  block:number; index:number; source:Occurrence; voice:"quoted"|"author"|"uncertain";
  act:ReturnType<typeof act>; scope:ReturnType<typeof authorities>; joins:ReturnType<typeof junctions>;
};
export type LinkProof = {
  kind:Plan["kind"]; ends:Occurrence[]; roles:string[]; guards:Occurrence[]; basis:Occurrence[];
  right:"coRead"|"align"|"encode"; voice:ClauseEvidence["voice"];
};
export type Focus = {
  anchors:Occurrence[]; limits:Occurrence[]; support:LinkProof[];
  status:"explicit"|"supported"|"open"|"conflict"|"protected";
};
const loc=(group:string,block:number,from:number,to:number):Occurrence=>
  ({group,block,span:{unit:"text",from,to}});
const groupKey=(g:DocumentGroup)=>String(g.headingSource?.start??g.blocks[0]?.node?.source?.start??0);
export function readUtterances(g:DocumentGroup){
  const group=groupKey(g);
  return g.blocks.flatMap((block,i)=>(block.semantics?.graph?.units??[]).map((u,index)=>({
    block:i,index,unit:u,source:loc(group,i,u.start,u.end)
  })));
}
export function readClauses(units:ReturnType<typeof readUtterances>):ClauseEvidence[]{
  return units.map(({unit,block,index,source})=>{
    const scope=authorities(unit);
    return {block,index,source,scope,act:act(unit),joins:junctions(unit,scope.bs),
      voice:scope.unbalanced?"uncertain":unit.voice||scope.reported?"quoted":"author"};
  });
}
function proofs(p:Paragraph,choice:Plan,clauses:ClauseEvidence[],group:string):LinkProof[]{
  const rows=new Map<number,typeof choice.parts>();
  for(const part of choice.parts){
    const id=part.row??0;
    const parts=rows.get(id)??[];parts.push(part);rows.set(id,parts);
  }
  const address=(part:Plan["parts"][number])=>loc(group,p.block,part.start,part.end);
  const common=(rows.get(0)??[]).filter(t=>t.role==="head"||t.role==="closing"||t.role==="tail");
  const result:LinkProof[]=[];
  for(const [id,parts] of rows){
    if(!id&&rows.size>1)continue;
    const involved=id?[...parts,...common]:parts;
    const basis=clauses.filter(c=>involved.some(t=>c.source.span.unit==="text"&&
      c.source.span.from<t.end&&c.source.span.to>t.start));
    if(!basis.length)continue;
    const voices=new Set(basis.map(c=>c.voice));
    const voice=voices.size===1?basis[0].voice:"uncertain";
    const guards=basis.filter(c=>c.scope.question||c.scope.reported||c.scope.corrected||
      c.joins.some(j=>j.k==="condition"||j.k==="choice")||
      p.units[c.index].guard||p.units[c.index].terms.some(t=>/^(?:않|못|아니|없)$/u.test(t.lemma)));
    // Prose rows can license alignment, never an axis, computed total or causal arrow.
    result.push({kind:choice.kind,ends:involved.map(address),roles:involved.map(x=>x.role),voice,
      basis:basis.map(c=>c.source),guards:guards.map(c=>c.source),
      right:choice.source==="syntax"&&involved.length>1&&voice!=="uncertain"?"align":"coRead"});
  }
  return result;
}
const readings=new WeakMap<Paragraph,Reading>();
export function resolveRelations(g:DocumentGroup,clauses:readonly ClauseEvidence[],ps:readonly (Paragraph|undefined)[]){
  const byBlock=new Map<number,ClauseEvidence[]>();
  for(const c of clauses){
    const xs=byBlock.get(c.block)??[];xs.push(c);byBlock.set(c.block,xs);
  }
  const group=groupKey(g);
  return ps.map(p=>{
    if(!p)return;
    const reading=plan(p);
    readings.set(p,reading);
    const evidence=byBlock.get(p.block)??[];
    return reading.plans.map(form=>({form,links:proofs(p,form,evidence,group)}));
  });
}
export function readingOf(p:Paragraph){return readings.get(p)??plan(p)}
export function resolveFocus(intent:SlideIntent,links:readonly LinkProof[]):Focus {
  const support=links.filter(l=>l.ends.every(e=>e.block>=intent.scope.start&&e.block<intent.scope.end));
  const anchors=support.flatMap(l=>l.ends.filter((_,i)=>["crest","answer","head","closing"].includes(l.roles[i])));
  return {support,anchors,limits:support.flatMap(l=>l.guards),
    status:intent.status==="protected"?"protected":intent.status==="conflict"?"conflict":
      anchors.length?"supported":"open"};
}
