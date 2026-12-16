import type { RelationEvidence as Fact } from "../v4/evidence";
import type { SourceSpan } from "./spans";

export interface SourceAnchor extends SourceSpan {
  revision:string;
}
export type Reader="surface"|"predicate"|"structure"|"quantity"|"discourse"|"scope";
export interface EvidenceAtom {
  anchor:SourceAnchor;
  reader:Reader;
  role:string;
}
export interface ReadingCandidate {
  fact:Fact;
  atoms:EvidenceAtom[];
  blocked?:string;
}
export interface ResolutionTrace {
  kind:Fact["kind"];
  range:SourceSpan;
  status:Fact["status"];
  reason:string;
  labels:SourceSpan[];
  values:SourceSpan[];
  readers:Reader[];
  origins:string[];
  footprint?:import("./coverage").Footprint;
}
export interface ConstraintGraph {
  left:number;
  right:number;
  allowed: readonly (readonly [string,string])[];
}

/** A worklist of binary projections. A domain only shrinks. A remaining
 * value still requires its own affirmative source proof before promotion. */
export function propagate(domains:readonly (readonly string[])[], edges:readonly ConstraintGraph[]){
  const live=domains.map(d=>new Set(d));
  const depend=domains.map(()=>new Set<number>());
  edges.forEach(({left,right},i)=>{depend[left].add(i);depend[right].add(i);});
  const work=new Set(edges.keys());
  for(const i of work){
    work.delete(i);
    const {left,right,allowed}=edges[i];
    const x=new Set<string>(),y=new Set<string>();
    for(const [l,r] of allowed)if(live[left].has(l)&&live[right].has(r)){
      x.add(l);y.add(r);
    }
    function narrow(k:number,supported:Set<string>){
      if(supported.size===live[k].size)return;
      live[k]=supported;
      for(const j of depend[k])if(i!==j)work.add(j);
    }
    narrow(left,x);narrow(right,y);
  }
  return live.map(d=>[...d].sort());
}

export const pos=(s:SourceSpan)=>s.start+"-"+s.end;
export const intersect=(x:SourceSpan,y:SourceSpan)=>x.start<y.end&&y.start<x.end;
// The envelope may be refined independently of the role coordinates.
// Equal surface strings in two places do not establish the same owner.
export function assignment(f:Fact){
  const p=f.proof;
  return [f.kind,f.subject,f.labels,f.observations,f.measure,f.conditions,f.condition,
    p?.subject&&pos(p.subject),p?.field&&pos(p.field),p?.conditions?.map(pos),
    p?.labels.map(pos),p?.values.map(pos)];
}
export function identity(f:Fact){
  return JSON.stringify([f.start,f.end,f.through,...assignment(f)]);
}
export function trace(c:ReadingCandidate,reason:string):ResolutionTrace{
  const {fact:f,atoms}=c;
  return {kind:f.kind,status:f.status,reason,range:f.proof?.span??atoms[0].anchor,
    labels:f.proof?.labels??[],values:f.proof?.values??[],
    readers:[...new Set(atoms.map(e=>e.reader))].sort(),
    origins:[...new Set(atoms.map(e=>e.anchor.revision+"@"+pos(e.anchor)))].sort()};
}
export function compare(a:string,b:string){return a<b?-1:a>b?1:0;}
export function copyAtom(s:SourceSpan,reader:Reader,revision:string,role:string):EvidenceAtom{
  return {reader,role,anchor:{start:s.start,end:s.end,revision}};
}
