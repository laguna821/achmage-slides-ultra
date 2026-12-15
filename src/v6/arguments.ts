import type { Passage, Term } from "../v4/binding";
import type { RelationEvidence as Fact } from "../v4/evidence";
import type { Argument, ClauseFrame } from "./clauses";
import { original, type SourceSpan } from "./spans";
import {verbatimPair} from "../../studies/reading/claim";
import { validLabel } from "../v2/atlas";

// Syntax has many ways to express a shared role. The resolution stage only
// needs the incidence graph between literal mentions and complete rows.
// A row is allowed to borrow a role only from one unambiguous local scope.
interface BindingRow {
  label: SourceSpan;
  actor?: SourceSpan;
  field?: SourceSpan;
  value?: SourceSpan;
  action?: SourceSpan;
  object?: SourceSpan;
}
export type Attribution = {
  rows: BindingRow[];
  shared?: { role:"actor"|"field"|"parent"; span:SourceSpan };
  state:"bound"|"incomplete"|"conflict"|"scoped";
  scope?:Boundary;
};
const key=(s:string)=>s.trim().normalize("NFC").toLowerCase();
const arg=(c:ClauseFrame,r:Argument["role"])=>c.args.find(a=>a.role===r);
const inside=(outer:SourceSpan,inner:SourceSpan)=>outer.start<=inner.start&&outer.end>=inner.end;
const asSpan=({start,end}:SourceSpan)=>({start,end});
function signature(values:string[]) {
  return new Set(values.map(key)).size;
}
const nominal=new Set(["NOUN","PROPN","PRON","NNG","NNP","NP","SL"]);
const modifier=new Set(["DET","ADJ","MM","NUM"]);
function wordsAt(p:Passage,s:SourceSpan,offset:number) {
  return p.terms.filter(t=>t.start<t.end&&p.roots[t.start]+offset>=s.start&&p.roots[t.end-1]+offset<s.end);
}
function nominalSpan(words:Term[],p:Passage,offset:number):SourceSpan|undefined {
  if(!words.some(w=>nominal.has(w.tag))||words.some(w=>!nominal.has(w.tag)&&!modifier.has(w.tag)))return;
  return original(p,words[0].start,words[words.length-1].end,offset);
}

export function bindSteps(p:Passage,frames:ClauseFrame[],source:string,offset:number,known:boolean):Fact|undefined {
  const head=frames[0];
  if(!head||frames.length<2||frames.some(f=>f.guarded||f.operator==="contrast"))return;
  const hasPreamble=head.operator==="plain"&&frames[1]?.operator==="initial";
  const steps=hasPreamble?frames.slice(1):frames;
  if(steps.length<2||steps.length>7||
     !steps.some(f=>f.operator==="temporal"||f.operator==="initial")||
     !steps.slice(1).some(f=>f.operator!=="plain"&&f.operator!=="coordinate"))return;
  let topic:SourceSpan|undefined;
  if(hasPreamble){
    if(arg(head,"object")||arg(head,"predicate"))return;
    topic=arg(head,"subject")??nominalSpan(wordsAt(p,head,offset),p,offset);
    if(!topic)return;
  }
  const actors=steps.map(c=>arg(c,"subject") as SourceSpan|undefined);
  const surface=(s:SourceSpan)=>source.slice(s.start,s.end);
  const mentioned=[topic,...actors].filter((x):x is SourceSpan=>!!x);
  const same=mentioned.length>0&&!!(topic??actors[0])&&signature(mentioned.map(surface))===1;
  if(mentioned.length&&!same&&(topic||actors.some(a=>!a)))return;
  if(steps.every(c=>!arg(c,"predicate")))return;
  const rows:BindingRow[]=[];
  for(const [i,c] of steps.entries()){
    const action=arg(c,"action"),object=arg(c,"object"),actor=actors[i]??mentioned[0];
    if(!action||(!arg(c,"predicate")&&(!known||same&&!actors[i]))||object&&!inside(action,object))return;
    const label=!same&&actor?c:action;
    rows.push({label:asSpan(label),actor:actor&&asSpan(actor),action:asSpan(action),object:object&&asSpan(object)});
  }
  const labels=rows.map(r=>surface(r.label));
  if(!labels.every(validLabel)||signature(labels)!==labels.length)return;
  const shared=same?{role:"actor" as const,span:asSpan(mentioned[0])}:undefined;
  return {start:p.start,end:p.end,kind:"sequence",labels,status:"confirmed",
    ...(shared?{subject:surface(shared.span)}:{}),rule:"행동별 주체와 필수 대상 귀속",
    binding:{rows,shared,state:"bound"},
    proof:{span:{start:offset+p.start,end:offset+p.end},labels:rows.map(r=>r.label),values:[],subject:shared?.span}};
}

// Partition genitive roles by the dependency direction, then unify the
// field column. Both possessive orders share the same binding contract.
function genitive(p:Passage,label:SourceSpan,offset:number) {
  const terms=wordsAt(p,label,offset);
  const pivots=terms.filter(t=>t.tag==="JKG"||t.tag==="ADP"&&t.lemma==="of");
  if(pivots.length!==1)return;
  const pivot=pivots[0],index=terms.indexOf(pivot);
  const before=terms.slice(0,index),after=terms.slice(index+1);
  const [owner,field]=pivot.tag==="JKG"?[before,after]:[after,before];
  const ellipsis=field.length===1&&field[0].tag==="PRON";
  if(field[0]?.tag==="DET")field.shift();
  const name=nominalSpan(owner,p,offset);
  const measure=ellipsis?undefined:nominalSpan(field,p,offset);
  if(name&&(ellipsis||measure))return {name,measure};
}
function refineColumns(f:Fact,p:Passage,offset:number,source:string,rows:BindingRow[]){
  const cols=rows.map(r=>genitive(p,r.label,offset));
  if(cols.every(c=>!c))return;
  const field=cols[0]?.measure;
  if(!field||cols.some(c=>!c))return "incomplete";
  const surface=(s:SourceSpan)=>source.slice(s.start,s.end);
  const names=cols.map(c=>surface(c!.name));
  const fields=cols.map(c=>surface(c!.measure??field));
  if(signature(fields)!==1||signature(names)!==rows.length||!names.every(validLabel))return "conflict";
  for(const [i,r] of rows.entries()){r.label=cols[i]!.name;r.field=cols[i]!.measure??field;}
  f.labels=names;
  f.measure=surface(field);
  f.proof!.labels=rows.map(r=>r.label);
  f.proof!.field=field;
}

// Entries from every recognizer, including older readers, must close their
// roles before publication. An incomplete reading cannot win by being first.
export function attribute(f:Fact,units:Passage[],offset:number,source:string):Attribution|undefined {
  const proof=f.proof;
  if(!proof)return;
  if(f.binding){
    const scope=units.filter(u=>u.start<f.end&&u.end>f.start).flatMap(u=>dependentScopes(u,offset))
      .find(s=>f.binding!.rows.every(r=>inside(s.child,r.action??r.label)));
    return scope?{...f.binding,state:"scoped",scope}:f.binding;
  }
  const rows=proof.labels.map((label,i):BindingRow=>({label,value:proof.values[i],field:proof.field,actor:proof.subject}));
  const local=units.filter(p=>p.start<f.end&&p.end>f.start);
  const p=local.length===1?local[0]:undefined;
  let state:Attribution["state"]="bound";
  if(f.kind==="sequence"&&p){
    const fs=p.frames??[];
    const prefix=fs[0];
    if(prefix?.operator==="plain"&&fs[1]?.operator==="initial"&&!arg(prefix,"predicate")){
      if(arg(prefix,"object"))state="incomplete";
      else if(!proof.subject&&arg(prefix,"subject")&&rows.length===fs.length-1&&
        fs.slice(1).every((c,i)=>!arg(c,"subject")&&inside(c,rows[i].label))) {
        proof.subject=asSpan(arg(prefix,"subject")!);
        f.subject=source.slice(proof.subject.start,proof.subject.end);
        for(const r of rows)r.actor=proof.subject;
      }
    }
  }
  const literal=!!p&&verbatimPair(source,f,p);
  if(f.kind==="comparison"&&!literal&&p&&!f.measure&&!f.slots?.length&&!f.witness&&!f.partition){
    state=refineColumns(f,p,offset,source,rows)??state;
  }
  if((f.kind==="comparison"&&!literal)||f.kind==="time"){
    if(proof.values.length!==rows.length||!rows.length)state="incomplete";
    for(const [i,row] of rows.entries()){
      if(!row.value)continue;
      const next=rows[i+1];
      if(f.kind==="time"&&p){
        // A timestamp needs its own event. A shared coordinated argument or
        // an overlapping calendar boundary does not supply a second event.
        const words=wordsAt(p,row.label,offset);
        if(words.length&&!words.some(w=>nominal.has(w.tag)||w.tag==="VERB"||w.tag==="VV"||w.tag==="VA"))state="incomplete";
        if(next?.value&&row.label.start>=row.value.end&&row.label.end>next.value.start)state="conflict";
      }
    }
  }
  const shared=proof.subject?{role:f.kind==="hierarchy"?"parent" as const:"actor" as const,span:proof.subject}:
    proof.field?{role:"field" as const,span:proof.field}:undefined;
  // Attach a scope only to rows actually owned by the dependent clause.
  // Timestamps and measurements are stronger anchors than rendered labels.
  if(p){
    const scope=dependentScopes(p,offset).find(s=>rows.every(r=>inside(s.child,r.value??r.label)));
    if(scope)return {rows,shared,state:"scoped",scope};
  }
  return {rows,shared,state};
}

// Match the *governor* of a dependent assertion. A relative modifier alone
// is not a veto. There must be a nominal host marked as subject/topic and
// a separate matrix predicate. Carry the boundary into conflict resolution.
type Boundary={child:SourceSpan; host:SourceSpan};
function dependentScopes(p:Passage,offset:number):Boundary[] {
  const result:Boundary[]=[];
  const ts=p.terms;
  let matrix=false, subject:Term|undefined;
  for(let i=ts.length-1;i>=0;i--){
    const t=ts[i];
    if(t.tag==="EF"||t.tag==="EC"){matrix=false;subject=undefined;continue;}
    if(["VCP","VCN","VV","VA","XSV","XSA"].includes(t.tag)){matrix=true;continue;}
    if((t.tag==="JX"||t.tag==="JKS")&&matrix){subject=t;continue;}
    if(t.tag!=="ETM"||!subject||!nominal.has(ts[i+1]?.tag))continue;
    const host=nominalSpan(ts.slice(i+1,ts.indexOf(subject)),p,offset);
    if(host)result.push({child:{start:p.start+offset,end:p.roots[t.end-1]+offset+1},host});
    subject=undefined;
  }
  return result;
}

// Obtain both sides from the same typed stream. A numeric token cannot
// detach from its sign or its unit. An oblique supplies an axis only when
// the other entry closes the same column.
export function contrastRows(p:Passage,frames:ClauseFrame[],offset:number,source:string):Fact|undefined {
  if(frames.length!==2||frames[1].operator!=="contrast")return;
  const groups=frames.map(f=>wordsAt(p,f,offset));
  const parseAmount=(ts:Term[])=>{
    const ns=ts.filter(t=>t.tag==="NUM");
    if(ns.length!==1)return;
    const num=ns[0],at=ts.indexOf(num),unit=ts[at+1];
    if(!unit||(!nominal.has(unit.tag)&&unit.tag!=="SYM"))return;
    if(!Number.isFinite(Number(num.text.replaceAll(",","")))||!Number.isInteger(Number(num.text[0])))return;
    const value=original(p,num.start,unit.end,offset);
    if(!value)return;
    return {value,unit:unit.text,left:ts.slice(0,at),right:ts.slice(at+2)};
  };
  const [a,b]=groups.map(parseAmount);
  if(!a||!b||a.unit!==b.unit||a.right.length||b.left.length||b.right[0]?.tag!=="ADP")return;
  const text=(r:SourceSpan)=>source.slice(r.start,r.end);
  const right=nominalSpan(b.right.slice(b.right[1]?.tag==="DET"?2:1),p,offset);
  const verb=a.left.findIndex(t=>t.tag==="AUX"||t.tag==="VERB");
  if(!right||verb!==a.left.length-1||verb<1)return;
  const phrase=a.left.slice(a.left[0].tag==="DET"?1:0,verb);
  const prep=phrase.findIndex(t=>t.tag==="ADP");
  if(prep===-1&&(phrase.length!==2||phrase[0].tag!==b.right.at(-1)?.tag))return;
  if(prep>=0&&phrase[prep].lemma!==b.right[0].lemma)return;
  const left=nominalSpan(prep<0?phrase.slice(0,1):phrase.slice(prep+1),p,offset);
  const field=nominalSpan(prep<0?phrase.slice(1):phrase.slice(0,prep),p,offset);
  if(!field||!left||!validLabel(text(field)))return;
  const labels=[left,right].map(text);
  if(signature(labels)!==2||!labels.every(validLabel))return;
  const span={start:offset+p.start,end:offset+p.end},values=[a.value,b.value];
  return {kind:"comparison",status:"confirmed",start:p.start,end:p.end,labels,measure:text(field),
    observations:values.map(text),proof:{span,labels:[left,right],field,values},
    rule:"대조절의 원문 수치·단위와 같은 역할의 두 항목"};
}
