import type {RelationEvidence, SemanticSpan} from "../v4/evidence";
import {bindFrame} from "./semantic";
type Fact=RelationEvidence;

// Arbitrate within the same semantic axis. Process and distribution can
// share all their labels, while two different readings of one value cannot.
export function resolveEvidence(units:SemanticSpan[],facts:Fact[],assess:(f:Fact,s:SemanticSpan,i:number)=>Fact) {
 for(const [i,u] of units.entries()){
  const frame=bindFrame(u);
  if(!frame)continue;
  const {labels,values,slots,measure,ordered,valid}=frame;
  const same=(r:Fact)=>r.start>=u.start&&r.end<=u.end;
  if(!valid){
   for(const f of facts)if(same(f)&&f.kind==="comparison"){f.status="rejected";delete f.option;f.rule+=" · 귀속·단위·범위 불일치";}
   continue;
  }
  const base={start:u.start,end:u.end,labels,status:"confirmed" as const};
  const candidates:Fact[]=[{...base,kind:"comparison",observations:values,measure,slots,
   support:slots.flatMap(b=>[b.owner,b.amount]).sort((a,b)=>a.start-b.start),rule:"동일 지표 · 원문 항목과 수치의 일대일 귀속"}];
  if(ordered)candidates.unshift({...base,kind:"sequence",rule:"원문에 명시된 순서"});
  for(const f of candidates){
   const next=assess(f,u,i);
   for(let n=facts.length-1;n>=0;n--)if(same(facts[n])&&facts[n].kind===f.kind&&!facts[n].witness)facts.splice(n,1);
   facts.push(next);
  }
 }
 return facts.sort((a,b)=>a.start-b.start||a.end-b.end);
}
