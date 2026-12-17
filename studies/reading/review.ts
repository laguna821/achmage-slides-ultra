import {visibleStructure} from "../section/visible-structure";
import {slideVerdict,type SlideVerdict} from "./slide-verdict";
import type {SlideIntent} from "./slide-intent";
import {measuredDecisions} from "../../src/v3/decision";
import type {FacetWitness} from "../../src/v3/selectionProof";

// No text, values, DOM handles or answers survive measurement.
export type PageReview=SlideVerdict & {
  slices?:SlideIntent["slices"];
  phase:"final"; purpose:SlideIntent["purpose"]; first:number; end:number; key:string;
  window?:SlideIntent["window"]; answerCount:number; policy:3;
};
export function assessSlide(intent:SlideIntent,area:HTMLElement,proofs?:ReadonlyMap<string,FacetWitness>,staticOutput?:boolean):SlideVerdict {
  const result=slideVerdict(intent,visibleStructure(area));
  if(result.status==="protected"||!area.querySelector("figure"))return result;
  const actual=measuredDecisions(area,staticOutput,proofs);
  if(!actual.reasons.length)return result;
  const veto=actual.reasons.some(r=>/^(recipe|veto):/.test(r));
  return {...result, risk:result.risk+actual.risk,
    reasons:[...new Set([...result.reasons,...actual.reasons])].sort(),
    ...(veto?{status:"violation",repair:"representation",...(result.satisfied?{satisfied:[]}:{})} as const:{})};
}
export function finalReview(intent:SlideIntent,area:HTMLElement,proofs?:ReadonlyMap<string,FacetWitness>,locked=false,staticOutput?:boolean):PageReview {
  const review:PageReview={phase:"final",policy:3,first:intent.scope.start,end:intent.scope.end,
    ...(intent.slices?{slices:intent.slices}:{}),key:intent.key,purpose:intent.purpose,answerCount:intent.primary.length,window:intent.window,
    ...assessSlide(intent,area,proofs,staticOutput)};
  if(locked){
    review.status="protected";review.repair="preserve";
    if(review.satisfied)review.satisfied=[];
    review.reasons=[...new Set([...review.reasons,"manual-layout"])];
  }
  return review;
}
export function editedReview(prior:PageReview,area:HTMLElement|null):PageReview {
  const v=area&&visibleStructure(area);
  return {...prior,status:"protected",repair:"preserve",reasons:["manual-edit"],risk:0,...(prior.satisfied?{satisfied:[]}:{}),
    metrics:{texts:v?.items.length??0,marks:v?.marks.length??0,images:v?.images.length??0,matched:0}};
}
