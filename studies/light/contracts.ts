import type {Role,SourceRef,ResolutionTrace,ObservationFrame} from "../../src/v6/binding/model";
import type {Analysis,ScopeCandidate} from "../../src/v6/parallel/contracts";
export type Arm="base"|"A"|"B"|"C"|"D"|"E";
export function arm(s:object):Arm{
  return (s as {__light47?:Arm}).__light47??"E";
}
export const structural=(s:object)=>["D","E"].includes(arm(s));
export type SourceMention=Readonly<SourceRef>;
export type EvidenceLink={value:SourceMention;role:Role;ref:SourceMention;basis:string;via:string[];rank:number};
export interface QualifierScope {ref:SourceMention;members:string[];type:"local"|"passage"}
export type RoleDomain={value:SourceMention;choices:Partial<Record<Role,EvidenceLink[]>>};
export interface MeasurementFrame {domain:RoleDomain;scope:ScopeCandidate; licensed:Partial<Record<Role,EvidenceLink[]>>}
export type Proposition=ResolutionTrace & {cost:number;origin:string};
export interface DecisionTrace {lane:string;members:string[];states:number;limited:boolean;rejected:Record<string,number>;accepted:string[]}
export type InterpretationForest={observations:Analysis;mentions:SourceMention[];links:EvidenceLink[];domains:RoleDomain[];
  qualifiers:QualifierScope[];frames:MeasurementFrame[];assembled:Proposition[];traces:ResolutionTrace[];decisions:DecisionTrace[]};
export type Assignment=Partial<Record<Role,SourceRef>> & Pick<ObservationFrame,"value">;
export const intersects=(a:SourceMention,b:SourceMention)=>a.start<b.end&&b.start<a.end;
export const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
export const fields:Role[]=["axis","value","field","entity","unit","condition","actor","predicate"];
export const identity=(rows:Assignment[])=>rows.map(r=>fields.map(k=>r[k]?.start+"-"+r[k]?.end).join(",")).join(";");
