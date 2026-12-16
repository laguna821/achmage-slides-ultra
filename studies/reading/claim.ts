import {composedComparison} from "./comparisons";
import type { ResolutionTrace, SourceRef } from "../../src/v6/binding/model";
import type { MaterialReport } from "../../src/v6/materials/model";
import type { SyntaxForest } from "../document/grammar";

type Certificate = { start:number; end:number; forest:SyntaxForest };
type Span = {start:number;end:number};
const roles = ["axis","field","entity","value","unit","condition","actor","predicate"] as const;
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
  const verbs=insideName.filter(w=>w.tag==="VERB");
  if(verbs.length!==1||insideName.some(w=>!["NOUN","ADJ","PROPN","VERB"].includes(w.tag)))return false;
  const v=verbs[0],i=insideName.indexOf(v);
  if(i===0)return false;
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

// The extractor, document structure and presentation have separate vetoes.
// No sampling, voting, domain lexicon, or dependence on a previous rendering.
export function license(raw:string,t:ResolutionTrace,doc:MaterialReport,certs:Certificate[],cells?:readonly SourceRef[]):License|Refusal {
  const {rows,scope}=t;
  if(t.status!=="confirmed"||rows.length<2||(scope!=="body"&&scope!=="quote"))return decline("scope");
  if(t.start<0||t.end>raw.length||t.start>=t.end)return decline("range");
  const evidence = new Set<string>();
  const refs:SourceRef[]=[];
  const scalar = (role:Slot)=>new Set(rows.map(r=>r[role]?.text??"")).size===1;
  if(!["field","entity","actor","predicate","unit"].every(k=>scalar(k as Slot)))return decline("multiple-heads");
  if(rows.some(r=>r.condition)&&rows.some(r=>!r.condition))return decline("partial-condition");
  const sameOrigin=(a:SourceRef|undefined,b:SourceRef)=>a&&a.owner===b.owner&&a.start===b.start&&a.end===b.end&&a.text===b.text;
  for(const {role,donor,receivers} of t.shared){
    if(!receivers.length||new Set(receivers).size!==receivers.length)return decline("invalid-sharing");
    for(const index of receivers){
      const row=rows[index];
      if(!row||!sameOrigin(row[role],donor))return decline("unbound-donor");
      if(row.candidates.some(c=>c.role===role&&!sameOrigin(c.ref,donor)))return decline("competing-donors");
    }
  }
  const nodes = certs.filter(c=>overlaps(c,t)).flatMap(c=>c.forest.nodes);
  for(const [i,row] of rows.entries()){
    if(!row.axis||i&&row.value.start<rows[i-1].value.end||overlaps(row.axis,row.value))return decline("axis-order");
    if(!inside(row.value,t)||!inside(row.axis,t))return decline("scope-escape");
    for(const role of roles){
      const ref=row[role]; if(!ref) continue;
      if(!Number.isInteger(ref.start)||!Number.isInteger(ref.end)||ref.start<0||ref.start>=ref.end||
        ref.end>raw.length||!ref.text.trim()||raw.slice(ref.start,ref.end)!==ref.text)return decline("stale-witness");
      if(role==="field"||role==="axis"){
        // One printed header cannot bridge two grammatical heads or change
        // from the object of one predicate to the subject of another.
        const natural=nodes.filter(n=>heads.has(n.role)&&overlaps(n,ref));
        const crossing=natural.some(a=>natural.some(b=>!overlaps(a,b)))?"argument-crossing":
          nodes.some(n=>n.role==="predicate"&&inside(n,ref)&&!inside(ref,n))?"predicate-crossing":undefined;
        if(crossing&&!(role==="axis"&&nominalAxis(raw,t,ref,doc)))return decline(crossing);
      }
      const b=doc.blocks[ref.owner];
      if(!b||b.scope!==scope||!inside(ref,b))return decline("owner");
      evidence.add(role+"@"+interval(ref));refs.push(ref);
    }
  }
  const a=rows[0];
  // A common verbal label and the measured noun must be visible together.
  // When there is no noun (e.g. an embedded list), retain the source instead.
  if(!a.field && !a.entity)return decline("missing-heading");
  const metric=join([a.entity?.text,a.field?.text]);
  const sourceContext=[a.actor,a.predicate].flatMap(r=>r?[r.text]:[]);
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
  const semanticClaimId=JSON.stringify([scope,rows.map(r=>roles.map(k=>r[k]?.text))]);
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
export function verbatimPair(raw:string,f:import("../../src/v4/evidence").RelationEvidence,p:import("../../src/v4/binding").Passage){
  const proof=f.proof;
  if(!proof||f.kind!=="comparison"||f.status!=="confirmed"||f.partition||f.measure||f.through||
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
