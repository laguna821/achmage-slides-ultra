import type { SourceSpan } from "../spans";
import type { Scope } from "../materials/model";

export type TrialLevel=1|2|3;
export interface SourceRef extends SourceSpan {owner:number;text:string}
export type Role="axis"|"entity"|"field"|"value"|"unit"|"actor"|"predicate"|"condition";
export type RoleCandidate={role:Role;ref:SourceRef;via:"syntax"|"measure"|"calendar"|"schema"|"heading"|"parallel"|"context"};
export interface ObservationFrame extends Partial<Record<Role,SourceRef>>{
  value:SourceRef;
  candidates:RoleCandidate[];
  domain:SourceRef[];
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
