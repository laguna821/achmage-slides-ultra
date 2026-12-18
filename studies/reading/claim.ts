import {composedComparison} from "./comparisons";
import {observationRoles,occurrence,sharedRoles,type ResolutionTrace,type SourceRef} from "../../src/v6/binding/model";
import type { MaterialReport } from "../../src/v6/materials/model";
import type { SyntaxForest } from "../document/grammar";

type Certificate = { start:number; end:number; forest:SyntaxForest;quantities?:SourceRef[];readings?:string[] };
type Span = {start:number;end:number};
const roles = observationRoles;
type Slot = typeof roles[number];
export type License = {
  ok:true; sourceOccurrenceId:string; semanticClaimId:string; evidenceIds:string[];
  representationId:string; scope:"body"|"quote"; labels:string[]; values:string[]; metric:string; corner?:string;
  coordinates?:{row:number;column:number}[];
  marks?:import("./marks").MeasuredPoint[];
  conditions?:(string|undefined)[];
  requiredVisibleFields: string[]; sourceContext:string[];
};
type Refusal = { ok:false; reason:string };
const same = (s:string) => s.normalize("NFC").trim();
const join = (xs:(string|undefined)[])=>xs.filter(Boolean).join(" · ");
const overlaps = (a:Span,b:Span)=>a.start<b.end && b.start<a.end;
const inside = (a:Span,b:Span)=>a.start>=b.start && a.end<=b.end;
const interval = (r:Span)=>r.start+"-"+r.end;
const decline = (reason:string):Refusal=>({ok:false,reason});
const heads = new Set(["subject","topic","object","agent","oblique"]);
const content = new Set(["NOUN","PROPN","NNG","NNP","ADJ","ADV","MAG","MM","SL","SH"]);

// An English participial modifier and its object are part of an axis
// only when every named member has that same overt modifier, a parallel
// nominal head, and a distinct, witnessed measurement predicate outside it.
// An uninflected homograph inside "the ... at <measure>" must also be
// enclosed on both sides. A finite verb or an unaccounted gap still fails.
function nominalAxis(raw:string,t:ResolutionTrace,axis:SourceRef,doc:MaterialReport){
  if(!composedComparison(t)||t.kind!=="prose")return false;
  const members=t.rows.map(r=>r.axis!);
  const words=doc.blocks[axis.owner].passages?.flatMap(p=>p.words)??[];
  const insideName=words.filter(w=>inside(w,axis));
  if(t.rows.length>=3&&/^[가-힣]{2,8}$/u.test(axis.text)&&insideName.some(w=>w.tag==="EC")&&
     insideName.every(w=>w.tag==="VV"||w.tag==="EC")&&t.rows.every(r=>r.axis&&/^[가-힣]{2,8}$/u.test(r.axis.text)&&
       r.axis.end<r.value.start&&!raw.slice(r.axis.end,r.value.start).trim()&&r.unit))return true;
  const verbs=insideName.filter(w=>w.tag==="VERB");
  if(verbs.length!==1||insideName.some(w=>!["NOUN","ADJ","PROPN","VERB"].includes(w.tag)))return false;
  const v=verbs[0],i=insideName.indexOf(v);
  if(i===0)return insideName.length>1&&/^\p{Lu}/u.test(v.text)&&insideName[1].tag==="PROPN"&&
    v.lemma===v.text.toLowerCase()&&members.every(r=>/^\p{Lu}/u.test(r.text));
  if(i===insideName.length-1){
    const prior=words[words.indexOf(insideName[0])-1];
    const value=t.rows.find(r=>r.axis===axis)?.value;
    return !!value&&prior?.tag==="DET"&&!raw.slice(prior.end,axis.start).trim()&&
      v.text.toLowerCase()===v.lemma&&/^\s+at\s+[£€$₩]?$/iu.test(raw.slice(axis.end,value.start));
  }
  const modifier=raw.slice(axis.start,v.end).toLowerCase()+" ";
  return v.text.toLowerCase()==="using"&&members.every(r=>r.text.toLowerCase().startsWith(modifier))&&
    t.rows[0].axis!.end<t.rows[0].value.start&&
    /^\s+\p{L}+\s+$/u.test(raw.slice(t.rows[0].axis!.end,t.rows[0].value.start));
}

// A past or present participle in an explicit counted NP may be tagged
// as a verb. The number, nominal head and parallel predicate must all be
// independently present. Do not lift this exception to argument crossings.
function countedModifier(raw:string,t:ResolutionTrace,field:SourceRef,doc:MaterialReport){
  if(!composedComparison(t)||!t.rows.every(r=>r.count&&occurrence(r.count)===occurrence(field)&&r.predicate))return false;
  const owner=t.rows.find(r=>r.value.end<field.start&&!raw.slice(r.value.end,field.start).trim());
  const terms=doc.blocks[field.owner]?.passages?.flatMap(p=>p.words.filter(w=>inside(w,field)))??[];
  return !!owner&&terms.at(-1)?.tag==="NOUN"&&terms.length>1&&
    terms.slice(0,-1).every(w=>["ADJ","NOUN"].includes(w.tag)||w.tag==="VERB"&&/(?:ed|ing|en)$/iu.test(w.text));
}

// Korean finite predicates include their tense and final endings. A
// tokenizer can overlap a contracted stem with EP. Verify the entire
// inflection at the end of the clause, with no independent argument in it.
function inflectedHead(t:ResolutionTrace,field:SourceRef,doc:MaterialReport){
  if(!composedComparison(t)||!t.rows.every(r=>r.predicate&&occurrence(r.predicate)===occurrence(field)&&r.value.end<field.start))return false;
  const words=doc.blocks[field.owner]?.passages?.flatMap(p=>p.words.filter(w=>inside(w,field)))??[];
  return words[0]?.start===field.start&&words.at(-1)?.end===field.end&&words.at(-1)?.tag==="EF"&&
    ["VV","VA","XSV"].includes(words[0].tag)&&words.slice(1).every(w=>w.tag==="EP"||w.tag==="EF");
}

export const sourceReading=(t:ResolutionTrace)=>JSON.stringify([t.scope,t.kind,t.start,t.end,
  t.rows.map(r=>[roles.map(k=>r[k]&&occurrence(r[k]!)),r.fieldParts?.map(occurrence)]),
  t.shared.map(s=>[s.role,occurrence(s.donor),s.receivers]).sort()]);

export function crossesArgument(raw:string,t:ResolutionTrace,doc:MaterialReport,certs:Certificate[]){
  const nodes=certs.filter(c=>overlaps(c,t)).flatMap(c=>c.forest.nodes);
  for(const row of t.rows)for(const role of ["axis","field"] as const){
    const ref=row[role];if(!ref)continue;
    const natural=nodes.filter(n=>heads.has(n.role)&&overlaps(n,ref));
    const crossing=natural.some(a=>natural.some(b=>!overlaps(a,b)))?"argument-crossing":
      nodes.some(n=>n.role==="predicate"&&inside(n,ref)&&!inside(ref,n))?"predicate-crossing":undefined;
    if(!crossing||role==="axis"&&nominalAxis(raw,t,ref,doc))continue;
    if(role==="field"&&crossing==="predicate-crossing"&&(countedModifier(raw,t,ref,doc)||inflectedHead(t,ref,doc)))continue;
    return crossing;
  }
}

// The extractor, document structure and presentation have separate vetoes.
// No sampling, voting, domain lexicon, or dependence on a previous rendering.
export function license(raw:string,t:ResolutionTrace,doc:MaterialReport,certs:Certificate[],cells?:readonly SourceRef[]):License|Refusal {
  const {rows,scope}=t;
  if(t.status!=="confirmed"||rows.length<2||(scope!=="body"&&scope!=="quote"))return decline("scope");
  if(t.start<0||t.end>raw.length||t.start>=t.end)return decline("range");
  const evidence = new Set<string>();
  const refs:SourceRef[]=[];
  const scalar = (role:Slot)=>new Set(rows.map(r=>r[role]?.text??"")).size===1;
  if(!["field","entity","actor","predicate","unit","count","denominator","time","place","attribution"].every(k=>scalar(k as Slot)))return decline("multiple-heads");
  if(t.search&&(!t.search.complete||t.search.state!=="unique"||t.search.solutions!==1))return decline("unresolved-search");
  if(t.kind==="prose"){
    if(rows.some(r=>!r.unit&&!r.count))return decline("missing-measure");
    const edges=sharedRoles(rows);
    if(edges.length!==t.shared.length||edges.some(x=>!t.shared.some(y=>x.role===y.role&&
      occurrence(x.donor)===occurrence(y.donor)&&x.receivers.join(",")===y.receivers.join(","))))return decline("invalid-sharing");
  }
  if(rows.some(r=>r.condition)&&rows.some(r=>!r.condition))return decline("partial-condition");
  const sameOrigin=(a:SourceRef|undefined,b:SourceRef)=>a&&a.owner===b.owner&&a.start===b.start&&a.end===b.end&&a.text===b.text;
  for(const {role,donor,receivers} of t.shared){
    if(!receivers.length||new Set(receivers).size!==receivers.length)return decline("invalid-sharing");
    for(const index of receivers){
      const row=rows[index];
      if(!row||!sameOrigin(row[role],donor))return decline("unbound-donor");
      if(row.candidates.some(c=>c.role===role&&!c.against?.length&&!sameOrigin(c.ref,donor)))return decline("competing-donors");
    }
  }
  const active=certs.filter(c=>overlaps(c,t));
  if(t.kind==="prose"){
    const owners=new Set(rows.flatMap(r=>roles.flatMap(k=>r[k]?[r[k]!.owner]:[])));
    for(const i of owners){
      const b=doc.blocks[i];
      if(!b||b.scope!==scope||b.passages?.some(p=>overlaps(p,t)&&(p.interrupted||raw.slice(p.start,p.end)!==p.value)))
        return decline("changed-source");
    }
    const accepted=active.filter(c=>c.readings&&c.quantities?.some(q=>rows.some(r=>overlaps(q,r.value))));
    if(t.search&&rows.some(r=>!accepted.some(c=>c.quantities?.some(q=>sameOrigin(q,r.value)))))
      return decline("missing-certificate");
    if(accepted.length){
      const stamp=sourceReading(t);
      if(accepted.some(c=>!c.readings!.includes(stamp)))return decline("changed-binding");
      if(active.some(c=>c.quantities?.some(q=>inside(q,t)&&!rows.some(r=>occurrence(r.value)===occurrence(q))&&
        !rows.some(r=>r.denominator&&inside(q,r.denominator)))))return decline("residual-number");
    }
  }
  const crossing=crossesArgument(raw,t,doc,active);
  if(crossing)return decline(crossing);
  for(const [i,row] of rows.entries()){
    if(!row.axis||i&&row.value.start<rows[i-1].value.end||overlaps(row.axis,row.value))return decline("axis-order");
    if(!inside(row.value,t)||!inside(row.axis,t))return decline("scope-escape");
    for(const role of roles){
      const ref=row[role]; if(!ref) continue;
      if(!Number.isInteger(ref.start)||!Number.isInteger(ref.end)||ref.start<0||ref.start>=ref.end||
        ref.end>raw.length||!ref.text.trim()||raw.slice(ref.start,ref.end)!==ref.text)return decline("stale-witness");
      const b=doc.blocks[ref.owner];
      if(!b||b.scope!==scope||!inside(ref,b))return decline("owner");
      evidence.add(role+"@"+interval(ref));refs.push(ref);
    }
    if(row.fieldParts){
      if(!row.field||!row.fieldParts.some(p=>sameOrigin(p,row.field!))||
        row.fieldParts.some((p,j)=>!inside(p,t)||!p.text||raw.slice(p.start,p.end)!==p.text||
        doc.blocks[p.owner]?.scope!==scope||!inside(p,doc.blocks[p.owner])||
        j>0&&row.fieldParts![j-1].end>p.start||rows.some(x=>overlaps(p,x.value)||x.axis&&overlaps(p,x.axis))))return decline("invalid-field-parts");
      for(const ref of row.fieldParts){evidence.add("field@"+interval(ref));refs.push(ref)}
    }
  }
  const a=rows[0];
  // A common verbal label and the measured noun must be visible together.
  // When there is no noun (e.g. an embedded list), retain the source instead.
  if(!a.field && !a.entity)return decline("missing-heading");
  const metricParts=a.fieldParts?.map(x=>x.text).join(" ")??a.field?.text;
  const separateDenominator=a.denominator&&a.denominator.text!==a.condition?.text&&!a.unit?.text.includes(a.denominator.text);
  const metric=join([a.entity?.text,metricParts,separateDenominator?a.denominator?.text:undefined]);
  const sourceContext=[a.actor,a.predicate,a.time,a.place,a.attribution].flatMap(r=>r?[r.text]:[]);
  const labels=rows.map(r=>join([r.axis!.text,r.condition?.text]));
  if(new Set(labels.map(same)).size!==rows.length)return decline("indistinguishable-axis");
  const values=rows.map(({value:v,unit:u})=>!u?v.text:u.end===v.start?u.text+v.text:v.text+(u.start===v.end?"":" ")+u.text);
  for(const row of rows){
    const b=doc.blocks[row.value.owner];
    const v=row.value,u=row.unit;
    const end=u&&u.owner===v.owner&&u.start>=v.end&&u.end<=t.end&&!raw.slice(v.end,u.start).trim()?u.end:v.end;
    const next=b.passages?.flatMap(x=>x.words).find(x=>x.start>=end && x.start<t.end);
    if(!next||refs.some(r=>overlaps(r,next)))continue;
    if(t.kind==="table"&&cells?.some(c=>c.owner===v.owner&&inside(v,c)&&next.start>=c.end))continue;
    // An unaccounted for qualifier adjacent to a value makes its scope
    // uncertain. Preserve the text until the modifier has its own witness.
    if(content.has(next.tag) && !raw.slice(end,next.start).trim()){
      // A final distributive closes a one-to-one axis list. It is not an
      // adjective on the last measure. Require the complete ordered parse.
      const closes=composedComparison(t)&&row===rows.at(-1)&&/^respectively$/iu.test(next.text)&&
        rows.every(r=>r.axis&&r.axis.end<=rows[0].value.start)&&
        /^[.。]?$/u.test(raw.slice(next.end,t.end).trim());
      if(!closes)return decline("unbound-qualifier");
    }
  }
  const sourceOccurrenceId=rows.map(r=>interval(r.value)).join("_");
  const semanticClaimId=JSON.stringify([scope,rows.map(r=>[roles.map(k=>r[k]?.text),r.fieldParts?.map(p=>p.text)])]);
  const evidenceIds=Array.from(evidence).sort();
  return {ok:true,sourceOccurrenceId,semanticClaimId,evidenceIds,scope,labels,values,metric,
    representationId:JSON.stringify(["comparison",sourceOccurrenceId,semanticClaimId,evidenceIds]),
    conditions:rows.map(r=>r.condition?.text),sourceContext,requiredVisibleFields:[metric,...labels.flatMap((v,i)=>[v,values[i]])]};
}
export function verify(l:License,labels:string[],values:string[],title:string,quoted:boolean){
  if(quoted!==(l.scope==="quote")||labels.length!==l.labels.length||values.length!==labels.length)return false;
  const actual=[title,...labels.flatMap((v,i)=>[v,values[i]])];
  return l.requiredVisibleFields.every((s,i)=>same(s)===same(actual[i]));
}

// A verbatim contrast has no numerical scale. Both displayed fragments must
// be independently located in the same unguarded passage, in reading order.
// Every numeral must remain on its own side, including a stated delta.
export function verbatimPair(raw:string,f:import("../../src/v4/evidence").RelationEvidence,p:import("../../src/v4/binding").Passage,asText=false){
  const proof=f.proof;
  // A suggested numeric *encoding* with no values cannot be a chart. Its
  // two verbatim, bound clauses can still be read as a textual contrast.
  const literal=asText&&f.status==="suggested"&&f.binding?.state==="bound"&&
    f.option?.spec.family==="bar"&&!f.option.spec.values?.length&&!/\p{N}/u.test(raw);
  if(!proof||f.kind!=="comparison"||(!literal&&f.status!=="confirmed")||f.partition||f.measure||f.through||
    f.condition!==undefined||f.slots?.length||f.witness||f.observations?.length!==0||proof.values.length||
    proof.labels.length!==2||f.labels.length!==2||p.guard||p.voice||p.fenced||p.task===false)return false;
  const [left,right]=proof.labels;
  if(!inside(left,proof.span)||!inside(right,proof.span)||left.end>right.start||
     proof.span.start<0||proof.span.end>raw.length||f.start!==p.start||f.end!==p.end)return false;
  if(!proof.labels.every((r,i)=>r.start<r.end&&raw.slice(r.start,r.end)===f.labels[i]))return false;
  const span=raw.slice(proof.span.start,proof.span.end);
  if(f.excerpt)return p.value===span&&f.labels.join(" ")===span&&
    left.start===proof.span.start&&right.end===proof.span.end&&right.start===left.end+1;
  if(span!==p.value)return false;
  // The gap is syntax owned by the relation. Nothing else may disappear:
  // neither a qualifier before one side nor a unit after it is punctuation.
  if(raw.slice(proof.span.start,left.start).trim())return false;
  const tail=raw.slice(right.end,proof.span.end).trim();
  if(tail&&tail!=="."&&tail!=="。")return false;
  const gap=raw.slice(left.end,right.start).trim().toLowerCase();
  const connective=gap.slice(Number(gap[0]===","||gap[0]==="，"),gap.length-Number(gap.endsWith(",")||gap.endsWith("，"))).trim();
  return ["vs","vs.","versus","whereas","반면","반면에"].includes(connective);
}
