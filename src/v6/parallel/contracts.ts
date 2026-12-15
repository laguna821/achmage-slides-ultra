import type { Role, SourceRef, ResolutionTrace, BindingGraph } from "../binding/model";
import type { Scope } from "../materials/model";

export type Arm="A"|"B"|"C"|"D";
export type Stream="numeric"|"outward"|"nominal"|"predicate"|"document"|"dependency";
export type NumericKind="measure"|"identifier"|"date"|"rank"|"range"|"ratio";
/** One observation, never a binding. 'basis' identifies the witness, not the reader. */
export interface EvidenceAtom {
  readonly value:SourceRef; readonly role:Role; readonly ref:SourceRef;
  readonly via:Stream; readonly basis:string; readonly family:string; readonly strength:number;
}
export interface NumericInterpretation {
  value:SourceRef; kinds:NumericKind[]; qualifier?:SourceRef; label?:SourceRef; eligible:boolean;
}
export type RoleDomain={value:SourceRef; admitted?:SourceRef[]; slots:Partial<Record<Role,EvidenceAtom[]>>};
export interface ScopeCandidate {
  start:number;end:number; scope:Scope; kind:BindingGraph["kind"]; lane:string;
  members:SourceRef[]; barriers:string[]; direct:boolean; distributed:boolean;
}
export interface BindingHypothesis {
  begin:number; through:number; trace:ResolutionTrace; score:number; proof:string[];
}
export interface ResolutionCertificate {
  start:number;end:number;states:number;limited:boolean; alternatives:number;
  accepted:string[]; rejected:Record<string,number>; held:string[];
}
export interface Analysis {
  evidence:EvidenceAtom[]; numbers:NumericInterpretation[]; domains:RoleDomain[];
  /** Snapshot references to each actually assembled interpretation prior to
   * competition. An interpretation can be valid but still lose on scope. */
  assembled:ResolutionTrace[];
  scopes:ScopeCandidate[]; traces:ResolutionTrace[]; certificates:ResolutionCertificate[];
}
export type Dependency={start:number;end:number;headStart:number;headEnd:number;rel:string;tag:string};
export type Options={rotate?:number;duplicate?:boolean;limit?:number};
export const order=(a:string,b:string)=>a<b?-1:a>b?1:0;
