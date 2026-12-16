export {defineRules as conditions} from './decision-definitions.mjs';
// Contracts for non-chart material. Each retained block keeps its original owner.
export const structures={
 paragraph:["Explain the claim","Reading order and scope","One continuous owner","Unrelated claim or break","Merging qualifications","Contiguous text"],
 list:["Enumerate peers","Indentation, marker, ordinal","Sibling entries","No order proof for a process","Invented sequence","Original markers"],
 headings:["Compare sibling topics","Shared lead and heading depth","Common parent and comparable sections","Different parent or repeated lead","Duplicate introduction","One lead and peer columns"],
 quote:["Attribute a statement","Speaker, quotation and source","Verified attribution boundary","No cross-quote claims","Speaker confusion","Separate quotation and citation"],
 image:["Show a referenced object","Image, caption, source","Local registered image and matching caption","Missing file or contested ownership","Unrelated caption","Contained image with original caption"],
 table:["Read individual facts","Original cells and row headers","Proven rectangular grid","Merged units, totals, missing coordinates","Lossy scalar fallback","Full table with optional verified panel"],
 relation:["Explain roles and handoffs","Actor, edge direction and order","Explicit actors and directed handoff","No actor proof or unknown direction","Turning adjacency into causality","Swimlane if proved, otherwise source"],
 compound:["Compare a claim with its evidence","Primary, companion, evidence","Independent claims with local proofs","Duplicate claim or absent mandatory evidence","Counting two views as two facts","One bounded measured board"]
};
export const fields=["says","encoding","useWhen","avoidWhen","pitfalls","expression"];
export const description=v=>Object.fromEntries(fields.map((k,i)=>[k,v[i]]));
export function contracts(bindings,dictionary) {
 return bindings.map(b=>{
  const native=b.provider==="pele";
  const fallback=description([b.kind,native?"Explicit nodes and links":"Source columns with matched units",
    native?"Explicit parsed source only":"Original channel profile and rights",
    ["Missing explicit source or unsupported encoding"],["No inferred roles or missing values"],"Existing "+b.provider+" renderer"]);
  return {...b, ...b.id?dictionary[b.id]:fallback,required:native?"explicit-source":"profile, typed rights and visible source",fallback:"keep-source"};
 });
}

// Slug-specific obligations summarize the pinned step notes. A recipe without
// a native proof stays reference-only even when a similar chart is installed.
const obligations={
 "ask-number-plan":"requested-total split-sum<=5 same-groups within-request-period funding-date planned-vs-actual",
 "before-after-process":"aligned-stages removed-steps post-total time-savings retained-work",
 "before-after-two-up":"same-items same-order comparable-units common-zero-scale comparable-maxima nonnegative exact-values unique-change same-focus both-sides",
 "big-statement-proof":"single-short-statement unique-rank-leader podium-values",
 "breakdown-share-then-shift":"two-periods detail-6..12 groups-3..5 matched-group-sums largest-share-gain grouping-footnote",
 "cause-bridge-then-rank":"bridge-3..6 endpoint-balance largest-decline subcauses-4..8 matching-subtotal exact-integers",
 "concept-structure-parts":"roles-3..5 same-term nested-outer-scope no-sequence",
 "cover-statement-figure":"source-statement single-period matched-focus stated-reason",
 "decide-two-options":"two-options criteria-3..4 weights-sum-100 aligned-scores measured-tradeoff",
 "decide-with-matrix":"two-criteria choices-4..10 authorized-recommendation two-reasons",
 "detail-table-with-sparks":"metrics-4..6 periods-6..12 missed-target components-8..15 final-value-reconciled aggregation-footnote",
 "distribution-with-threshold":"threshold same-sample cumulative-95 tail-count-sum weekly-tail-mean",
 "example-walk-one-case":"verbatim-case probabilities-sum-100 top-choice same-outcome",
 "finding-number-evidence":"single-finding matched-retention-mean repeated-cohort-comparison",
 "flow-of-volume":"three-stages nodes-2..5 conserved-flow unique-three-node-route no-returns",
 "gap-to-target":"targets-3..5 comparable-units unique-laggard same-subject monthly-gaps largest-monthly-gap daily-median",
 "handoff-bottleneck":"owners-2..4 steps-4..9 timed-handoffs unique-longest-step single-path",
 "handoff-lanes-owner":"ordered-owners unique-backlog-peak mean-wait-days matching-final-week",
 "how-it-works":"cycle-3..6 single-focus authorized-change",
 "kpi-strip-main-trend":"one-metric previous-year matched-last-value-and-change regional-sum type-sum no-future-values",
 "kpi-then-trend":"same-metric current-value-matches comparison-context sourced-event",
 "market-size-nested":"nested-scopes-3..5 annual-amounts verified-inner-product",
 "one-number-proof":"single-percentage hundred-units same-subject independent-comparison",
 "oss-activity-calendar":"known-business-days same-period weekly-sums",
 "oss-bookings-proof":"same-month prior-month matched-contract-sum",
 "oss-member-return":"known-cohort-sizes weighted-return-rate following-month",
 "oss-monthly-visits":"same-visitors deduplicated-channels share-and-rank-agree",
 "oss-order-record":"same-entities same-order chronological-confirmation",
 "oss-outreach-response":"same-branches grouped-by-region regression-not-causation",
 "oss-reading-week":"one-book chronological-pages cumulative-sums",
 "oss-release-plan":"one-product aligned-stages explicit-test-branch",
 "oss-service-time":"same-unit same-sample grouped-quantiles",
 "oss-visit-conversion":"unique-visitors conserved-paths stage-counts-agree",
 "problem-number-then-leak":"same-period growing-series latest-value-equals-loss-sum ranked-causes",
 "process-with-gate":"five-stages one-decision rejection-loop same-return-stage conserved-count",
 "question-scene":"same-trial-count rare-class-count no-inferred-answer",
 "rank-and-why":"complete-rank-history one-changed-item sourced-reasons",
 "recap-structure-map":"same-session matching-branches current-and-next-session",
 "relation-scatter-outliers":"observed-trend unique-outlier same-subject matched-endpoint component-sum operating-target",
 "scale-compare-units":"two-groups equal-unit max-600 common-dot-spacing title-matches-share",
 "schedule-and-status":"lanes-3..4 current-range shared-items latest-item status-sum",
 "scope-structure-tree":"matched-scope-sum branched-scope one-active-branch",
 "segment-compare-multiples":"groups>=3 comparable-units common-scale common-periods additive-measure matching-period-sums muted-total-strip unique-divergence peak-loss",
 "status-progress-risk":"status-sum same-tasks largest-backlog last-value-matches risk-progress-ratio",
 "structure-then-sequence":"layers-3..5 actors-2..3 messages-4..5 matched-actors",
 "target-gap-with-laggards":"items-5..10 unique-laggard matched-target-ratio shortfalls-sum",
 "traction-growth-proof":"periods>8 stacked-sums growth-leader matching-periods year-ago lower-is-better-counterpoint",
 "where-it-leaks":"ordered-stages-4..6 single-path largest-drop sourced-action"
};
const piecesInUse={
 "bar-single-accent":"supported",
 "small-multiples-lines":"partial",
 "bullet-target-progress":"partial"
};
const recipeSupport={
 "before-after-two-up":"supported",
 "segment-compare-multiples":"partial",
 "gap-to-target":"partial"
};
export function inventory({pieces,templates,routes,panels,bindings,dictionary}){
 const indexed=(list,transform)=>Object.fromEntries(list.map((x,i)=>[x.slug,{ordinal:i+1,...transform(x)}]));
 const native=Object.entries(piecesInUse);
 const parts=indexed(pieces,({slug,type,family,form,oneLiner,dataShape,useWhen,avoid,motion,motionRef,license,origin,shape})=>{
  const support=piecesInUse[slug]??"unsupported";
  if(!dictionary[type])throw Error(slug+" missing dictionary entry");
  return {type,family,form,oneLiner,dataShape,useWhen,avoid,shape:shape??null,motion,motionRef,license,origin,support,
   access:support==="unsupported"?"reference-only":"native-redraw",
   ...(slug==="bar-single-accent"?{orientation:"horizontal",orientationSource:"piece.form and oneLiner override the bar-vertical type label"}:{})};
 });
 const frames=indexed(templates,({slug,oneLiner,slots,useWhen,avoid})=>{
  for(const slot of slots)for(const ref of slot.pieces??[])if(!parts[ref])throw Error(slug+"."+ref);
  return {oneLiner,slots,useWhen,avoid,support:slug==="two-compare"?"supported":"reference-only"};
 });
 if(Object.keys(obligations).length!==panels.length||native.some(([id])=>!parts[id]))throw Error("unbound recipe or piece");
 const layouts=indexed(panels,({slug,layout,says,note,useWhen,avoid,steps,alternates})=>{
  const requires=obligations[slug]?.split(" ");
  if(!requires||!frames[layout]||steps.filter(s=>s.role==="주인공").length!==1||
     new Set(steps.map(s=>s.slot)).size!==steps.length)throw Error("unbound recipe "+slug);
  const support=recipeSupport[slug]??"unsupported";
  return {layout,says,note:note??null,useWhen,avoid,requires,support,fallback:"independently-licensed-or-source",
   steps:steps.map(({role,slot,piece,note},i)=>{
    const other=alternates?.[slot]??[],part=parts[piece];
    if(!part||!note||!["주인공","보조"].includes(role)||!frames[layout].slots.some(s=>s.name===slot)||
       other.some(id=>!parts[id])||support==="supported"&&part.support!=="supported")throw Error(slug+"."+slot);
    return {ordinal:i+1,role,slot,piece,note,required:true,access:part.access,alternates:other,
     emphasis:role==="주인공"?"primary":"subordinate"};
   })};
 });
 const decks=indexed(routes,({slug,reader,slides,themes})=>{
  for(const slide of slides){
   for(const [field,index] of [["pieces",parts],["recipes",layouts],["layouts",frames]]){
    if(slide[field].some(id=>!index[id]))throw Error(slug+"."+slide.slide+"."+field);
   }
  }
  return {reader,slides,themes,support:"reference-only"};
 });
 for(const [id,entry] of Object.entries(dictionary)){
  const modes=bindings.filter(b=>b.id===id).map(b=>b.mode);
  if(id==="small-multiples")modes.push("shared-domain-profile");
  entry.support=modes.length?modes:["reference-only"];
  entry.fallback="keep-source";
 }
 return {pieces:parts,templates:frames,routes:decks,layouts};
}
