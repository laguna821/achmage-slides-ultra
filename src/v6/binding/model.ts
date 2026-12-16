import type { SourceSpan } from "../spans";
import type { Scope } from "../materials/model";

export type TrialLevel=1|2|3;
export interface SourceRef extends SourceSpan {owner:number;text:string;clause?:SourceSpan}
export const observationRoles=["axis","entity","field","value","unit","actor","predicate","condition",
  "count","denominator","time","place","attribution"] as const;
export type Role=typeof observationRoles[number];
export type RoleCandidate={role:Role;ref:SourceRef;via:"syntax"|"measure"|"calendar"|"schema"|"heading"|"parallel"|"context";
  basis?:string;
  /** Defeated candidates remain evidence. They never enter the live domain. */
  against?:string[]};
export type MissingRole="absent"|"ellipsis"|"not-applicable"|"unparsed";
export type SearchEvidence={source?:"observations";state:"none"|"unique"|"multiple"|"limit";complete:boolean;states:number;
  /** Proven complete assignments, saturated at two. A partial path contributes zero. */
  solutions?:number};
export interface ObservationFrame extends Partial<Record<Role,SourceRef>>{
  value:SourceRef;
  candidates:RoleCandidate[];
  domain:SourceRef[];
  missing?:Partial<Record<Role,MissingRole>>;
  /** In reading order. Every part, including the head, has its own source. */
  fieldParts?:SourceRef[];
}
export interface SharedRole {role:Role;donor:SourceRef;receivers:number[]}
export type ResolvedObservation=ObservationFrame & {axis:SourceRef};
export interface BindingGraph{
  rows:ObservationFrame[];
  scope:Scope;
  kind:"prose"|"list"|"table"|"data";
  problems:string[];
  direct:boolean;
  aligned:boolean;
  contextual:boolean;
  header?:SourceRef;
  unit?:SourceRef;
  entity?:SourceRef;
}
export interface ResolutionTrace extends SourceSpan {
  scope:Scope;
  kind:BindingGraph["kind"];
  status:"confirmed"|"suggested"|"incomplete";
  reasons:string[];
  rows:ObservationFrame[];
  shared:SharedRole[];
  search?:SearchEvidence;
}
export function witness(raw:string,owner:number,a:number,z:number):SourceRef{
  const text=raw.slice(a,z);
  const start=a+text.length-text.trimStart().length;
  return {owner,start,end:start+text.trim().length,text:text.trim()};
}
// Inline emphasis changes the rendered text but not its source ownership.
export function textRange(raw:string,r:SourceRef){
  for(const fence of ["**","__","*","_"]){
    if(r.text.length>2*fence.length&&r.text.startsWith(fence)&&r.text.endsWith(fence))
      return witness(raw,r.owner,r.start+fence.length,r.end-fence.length);
  }
  return r;
}
export const key=(r:SourceRef)=>r.text.normalize("NFC").toLowerCase().replace(/\s+/gu," ");
export const id=(r:SourceSpan)=>r.start+"/"+r.end;
export const occurrence=(r:SourceRef)=>r.owner+":"+id(r);
export function sharedRoles(rows:readonly ObservationFrame[]){
  const shared:SharedRole[]=[];
  for(const role of observationRoles){
    if(role==="axis"||role==="value")continue;
    const bySource=new Map<string,SharedRole>();
    rows.forEach((row,i)=>{
      const donor=row[role];if(!donor)return;
      const k=occurrence(donor),edge=bySource.get(k)??{role,donor,receivers:[] as number[]};
      edge.receivers.push(i);bySource.set(k,edge);
    });
    for(const edge of bySource.values())if(edge.receivers.length>1)shared.push(edge);
  }
  return shared;
}
export const distinct=(refs:SourceRef[])=>[...new Map(refs.map(r=>[id(r),r])).values()];
export function assign(f:ObservationFrame,role:Role,ref:SourceRef,via:RoleCandidate["via"]){
  f.candidates.push({role,ref,via});
  f[role]=ref;
}
export function frame(value:SourceRef):ObservationFrame{
  return {value,candidates:[{role:"value",ref:value,via:"measure"}],domain:[]};
}
export function graph(scope:Scope,kind:BindingGraph["kind"]):BindingGraph{
  return {scope,kind,rows:[],problems:[],direct:false,aligned:false,contextual:false};
}
