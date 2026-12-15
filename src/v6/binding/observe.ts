import type { Lexeme } from "../../v4/language";
import {protectedScope} from "../../v4/evidence";
import type { Block,Window } from "../materials/model";
import {assign,distinct,frame,graph,key,witness,type BindingGraph,type ObservationFrame,type SourceRef} from "./model";

type WindowWithWords=Window&{words:Lexeme[]};
const months=new Set<string>();
for(let i=0;i<12;i++)for(const month of ["long","short"] as const)
  months.add(new Intl.DateTimeFormat("en",{month,timeZone:"UTC"}).format(Date.UTC(2000,i,1)).toLowerCase());
const weekdays=new Set<string>();
for(let i=1;i<=7;i++)for(const weekday of ["short","long"] as const)
  weekdays.add(new Intl.DateTimeFormat("en",{weekday,timeZone:"UTC"}).format(Date.UTC(2000,0,i)).toLowerCase());
const statuses=new Map<string,string>();
for(const [name,words] of Object.entries({
  actual:["actual","actuals","observed","실적","실제","관측치"],
  target:["target","targets","goal","goals","목표","목표치"],
  estimate:["estimate","forecast","projected","예측","추정","예상"],
  total:["전체","합계","총계","total","subtotal","소계"],
  part:["중","이중","내역","including","among","subset","중에서"]
}))for(const word of words)statuses.set(word,name);
export const statusOf=(r:SourceRef)=>statuses.get(key(r));
const contrast=new Set(["versus","vs","compared","대비","비교","보다","반면","비해"]);
const distribute=new Set(["각각","각기","respectively"]);
const axisUnits=new Set(["월","년","년도","분기","일","시","주차","차년도","학기"]);
const units=new Set(("명 건 개 원 만원 억원 천원 만 억 장 곳 대 회 권 점 톤 초 분 시간 일 달 팀 차례 마리 리터 미터 도 척 % %p pp km kg mm m cm ms g mg gb mb kw kwh l ml s h usd eur krw units unit percent people persons hours minutes seconds days tonnes years").split(" "));
const nominalTags=new Set(["NNG","NNP","NNB","NNBC","NP","SL","SH","NR","NOUN","PROPN","ADJ","XSN","XR","MM"]);
const possessive=new Set(["of","의","'s","’s"]);
const predTags=new Set(["VERB","AUX","VV","VA","XSV","VCP","VCN","VX"]);

const word=(t:Lexeme)=>(t.lemma||t.text).normalize("NFC").toLowerCase();
const overlaps=(a:{start:number;end:number},b:{start:number;end:number})=>a.start<b.end&&b.start<a.end;
const number=/[+\-−]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/u;
function inBounds(a:{start:number;end:number},w:{start:number;end:number}){return a.start>=w.start&&a.end<=w.end}
function quantity(raw:string,owner:number,ref:SourceRef){
  const m=number.exec(ref.text);
  if(!m)return;
  const at=ref.start+m.index;
  const f=frame(witness(raw,owner,at,at+m[0].length));
  const left=witness(raw,owner,ref.start,at),right=witness(raw,owner,f.value.end,ref.end);
  if(left.text&&right.text)return;
  if(right.text)assign(f,"unit",right,"measure");
  else if(left.text)assign(f,"unit",left,"measure");
  return f;
}
function readHeader(raw:string,ref:SourceRef){
  const text=ref.text.trim(),end=text.at(-1),open=end===")"?"(":end==="]"?"[":"";
  const split=open?text.lastIndexOf(open):-1;
  if(split>0){
    const unit=witness(raw,ref.owner,ref.start+split+1,ref.end-1);
    const field=witness(raw,ref.owner,ref.start,ref.start+split);
    if(units.has(key(unit))&&field.text)return {field,unit};
  }
  return {field:ref};
}
export function tableGraphs(raw:string,b:Block,owner:number):BindingGraph[]{
  if(b.issues.some(x=>["unmatched-schema","incomplete","invalid-data","projection"].includes(x)))return [];
  const cells=b.atoms.filter(a=>a.kind==="cell"||a.kind==="header").sort((a,b)=>a.row!-b.row!||a.column!-b.column!);
  const header=cells.filter(c=>c.row===0),w=header.length,rows=cells.length/w;
  if(w<2||!Number.isInteger(rows)||rows<3||rows>513||w>128||new Set(header.map(h=>h.text.trim().toLowerCase())).size!==w)return [];
  const ref=(i:number,j:number)=>{
    const c=cells[i*w+j];
    let r=witness(raw,owner,c.start,c.end);
    if(r.text.length>2&&r.text.startsWith('"')&&r.text.endsWith('"'))r=witness(raw,owner,r.start+1,r.end-1);
    return r;
  };
  // Every column is accountable. An unexplained dimension must not
  // disappear from a narrower series, even when all its numbers parse.
  const qualifiers:number[]=[],measures:number[]=[];
  for(let j=1;j<w;j++){
    const column=Array.from({length:rows-1},(_,i)=>ref(i+1,j));
    if(column.every(c=>statusOf(c)))qualifiers.push(j);
    else if(column.every(c=>quantity(raw,owner,c)))measures.push(j);
  }
  const out:BindingGraph[]=[];
  for(let j=1;j<w;j++){
    const g=graph(b.scope,b.kind==="table"?"table":"data");
    const {field,unit}=readHeader(raw,ref(0,j));
    if(protectedScope(field.text)||field.text.split(/[^\p{L}]+/u).some(x=>statuses.has(x.toLowerCase())))g.problems.push("guard");
    if(measures.length+qualifiers.length!==w-1||qualifiers.length>1)g.problems.push("scope");
    for(let i=1;i<rows;i++){
      const cell=ref(i,j),axis=ref(i,0);
      const f=quantity(raw,owner,cell);
      if(!axis.text||!f||cell.text.match(/\d+(?:[.,]\d+)*/gu)?.length!==1||
         f.unit&&!units.has(key(f.unit))||f.unit&&unit&&key(f.unit)!==key(unit))break;
      if(unit&&!f.unit)assign(f,"unit",unit,"schema");
      assign(f,"field",field,"schema");
      assign(f,"axis",axis,"schema");
      if(qualifiers.length===1)assign(f,"condition",ref(i,qualifiers[0]),"schema");
      const flags=axis.text.split(/\s+/u).filter(t=>statuses.has(t.toLowerCase()));
      if(flags.length)g.problems.push("scope");
      f.domain=[axis];g.rows.push(f);
    }
    if(g.rows.length===rows-1)out.push(g);
  }
  return out;
}
export function heading(raw:string,b:Block,owner:number){
  const t=b.atoms.find(a=>a.kind==="title");
  if(!t||b.scope!=="body"||b.issues.includes("projection"))return;
  const r=witness(raw,owner,t.start,t.end);
  if(r.text.length>60||protectedScope(r.text))return;
  return readHeader(raw,r);
}

type Phrase=SourceRef&{after?:string;before?:string};
export function phrases(raw:string,owner:number,tokens:Lexeme[],reserved:SourceRef[]){
  const out:Phrase[]=[];
  let current:Phrase|undefined;
  for(const [i,t] of tokens.entries()){
    const label=word(t);
    const ok=nominalTags.has(t.tag)||t.tag==="DET"&&t.text.length===1&&t.text===t.text.toUpperCase();
    if(!ok||distribute.has(label)||contrast.has(label)||reserved.some(r=>overlaps(r,t))){
      current=undefined;
      continue;
    }
    if(current&&t.start>=current.end&&!raw.slice(current.end,t.start).trim()){
      Object.assign(current,witness(raw,owner,current.start,t.end));
    }else{
      current={...witness(raw,owner,t.start,t.end),before:i?word(tokens[i-1]):undefined};
      out.push(current);
    }
    current.after=tokens[i+1]?word(tokens[i+1]):undefined;
  }
  return out;
}
export function positions(raw:string,owner:number,w:WindowWithWords,b:Block){
  const axes:SourceRef[]=[],conditions:SourceRef[]=[],rows:ObservationFrame[]=[];
  const tokens=w.words,atoms=b.atoms.filter(a=>inBounds(a,w)).sort((a,b)=>a.start-b.start||b.end-a.end);
  for(const a of atoms)if(a.kind==="time")axes.push(witness(raw,owner,a.start,a.end));
  for(const [i,t] of tokens.entries()){
    const label=word(t),next=tokens[i+1];
    if(statuses.has(label))conditions.push(witness(raw,owner,t.start,t.end));
    if((months.has(label)||weekdays.has(label))&&nominalTags.has(t.tag)&&!axes.some(a=>overlaps(a,t)))axes.push(witness(raw,owner,t.start,t.end));
    if(!next||!["SN","NUM"].includes(t.tag)||!axisUnits.has(next.text))continue;
    if(axes.some(a=>overlaps(a,t)))continue;
    if(next.text==="월"&&(Number(t.text)<1||Number(t.text)>12))continue;
    if(next.text==="일"&&Number(t.text)>31)continue;
    axes.push(witness(raw,owner,t.start,next.end));
  }
  for(const a of atoms){
    if(a.kind!=="amount"&&a.kind!=="number"||axes.some(x=>overlaps(x,a)))continue;
    const f=quantity(raw,owner,witness(raw,owner,a.start,a.end));
    if(!f||rows.some(v=>overlaps(v.value,f.value)))continue;
    const j=tokens.findIndex(t=>t.start>=f.value.end);
    const token=tokens[j];
    if(!f.unit&&token&&!raw.slice(f.value.end,token.start).trim()&&
      (units.has(word(token))||token.tag==="NNB")&&!axes.some(x=>overlaps(x,token))){
      const next=tokens[j+1];
      const scale=token.tag==="NR"&&next&&(next.tag==="NNB"||units.has(next.text))&&
        !raw.slice(token.end,next.start).trim();
      assign(f,"unit",witness(raw,owner,token.start,scale?next.end:token.end),"measure");
    }
    const prefix=raw[f.value.start-1];
    if(!f.unit&&prefix&&"$₩€£¥".includes(prefix))assign(f,"unit",witness(raw,owner,f.value.start-1,f.value.start),"measure");
    rows.push(f);
  }
  return {axes:distinct(axes).sort((a,b)=>a.start-b.start),conditions:distinct(conditions),rows};
}
function bounded(t:Pick<SourceRef,"start"|"end">,l:number,r:number){return t.start>=l&&t.end<=r}
export function observe(raw:string,b:Block,owner:number,w:WindowWithWords):BindingGraph{
  const g=graph(b.scope,b.kind==="list"?"list":"prose");
  const {axes,conditions,rows}=positions(raw,owner,w,b);
  const words=w.words;
  g.rows=rows;
  if(!rows.length)return g;
  const reserved=[...axes,...conditions,...rows.flatMap(r=>r.unit?[r.value,r.unit]:[r.value])];
  const nouns=phrases(raw,owner,words,reserved);
  const preds=words.filter(t=>predTags.has(t.tag)&&!reserved.some(r=>overlaps(t,r))).map(t=>witness(raw,owner,t.start,t.end));
  const distributed=words.some(t=>distribute.has(word(t)));
  // The comparison must connect the two operands. A reference to
  // a period before the first value does not authorize a later contrast.
  g.direct=rows.length===2&&words.some(t=>contrast.has(word(t))&&
    t.start>=rows[0].value.end&&t.end<=rows[1].value.start);
  const axisText=axes.map(a=>a.text);
  let proposition=w.value;
  for(const a of axes.slice().reverse()){
    const at=a.start-w.start;
    proposition=proposition.slice(0,at)+" ".repeat(a.end-a.start)+proposition.slice(a.end-w.start);
  }
  if(w.interrupted||protectedScope(proposition)||b.issues.some(x=>["projection","incomplete"].includes(x)))g.problems.push("guard");
  if(b.scope==="task"||b.scope==="callout")g.problems.push("scope");
  // Embedded quotation boundaries cannot donate context to a narrator.
  const quotes=Array.from(w.value).filter(c=>'"“”‘’「」『』«»'.includes(c));
  if(quotes.length){
    if(quotes.length===2&&w.value.trimStart().startsWith(quotes[0])&&w.value.trimEnd().endsWith(quotes[1]))g.scope="quote";
    else g.problems.push("voice");
  }
  const n=rows.length;
  // Separate the calendar track from the measurement track. Coordination
  // with two separate runs requires an explicit ordering witness.
  const serial=(seq:SourceRef[])=>seq.length===n&&seq.every((s,i)=>s.end<=rows[i].value.start&&(i===0||s.start>=rows[i-1].value.end));
  const trailing=(seq:SourceRef[])=>seq.length===n&&seq.every((s,i)=>s.start>=rows[i].value.end&&(i+1===n||s.end<=rows[i+1].value.start));
  const local=serial(axes)||trailing(axes);
  if(axes.length&&(!local&&!(distributed&&axes.length===n)||new Set(axisText).size!==axes.length))g.problems.push("axis");
  const before=nouns.filter(x=>x.end<=rows[0].value.start);
  const between=nouns.filter(x=>x.start>rows[0].value.end&&x.end<rows.at(-1)!.value.start);
  const explicitOrder=distributed&&n>1;
  const parallel=explicitOrder&&!axes.length&&before.length>=n&&between.length===0;
  const fieldFirst=before[0]?.after&&possessive.has(before[0].after)&&before[0].after==="of";
  const track=axes.length?axes:parallel?(fieldFirst?before.slice(-n):before.slice(0,n)):[];
  if(parallel&&before.length>n+1)g.problems.push("axis");
  if(distributed&&track.length!==n)g.problems.push("cardinality");
  if(track.length&&!local&&!distributed)g.problems.push("order");
  const afterObject=new Map<number,Phrase>();
  for(const [i,row] of rows.entries()){
    const next=nouns.find(o=>o.start>=row.value.end&&o.end<=(rows[i+1]?.value.start??w.end));
    if(next&&!row.unit&&!raw.slice(row.value.end,next.start).trim()&&!track.includes(next))
      afterObject.set(i,next);
  }
  // Assign predicates by the coordinate constituent, not only by the
  // preceding number. A post-verbal passive and a following subject can
  // occupy the same gap between two numeric heads.
  const cuts=rows.slice(1).map((next,j)=>{
    const left=rows[j].value.end,right=next.value.start;
    const leading=track[j+1];
    const connector=words.find(t=>bounded(t,left,right)&&t.tag==="CCONJ");
    return connector?.end??(leading&&bounded(leading,left,right)?leading.start:left);
  });
  const nounsLeft=nouns.filter(t=>!track.includes(t)&&![...afterObject.values()].includes(t));
  for(const [i,f] of rows.entries()){
    const prev=rows[i-1],next=rows[i+1];
    const l=prev?.value.end??w.start;
    const prefix=nounsLeft.filter(a=>bounded(a,l,f.value.start));
    const fields:SourceRef[]=[];
    const suffix=afterObject.get(i);
    if(suffix)fields.push(suffix);
    if(track.length){
      if(track[i]){
        // Keep the full coordination domain. "Respectively" constrains the
        // order of the solution, not which entities the reader may observe.
        f.domain=distributed&&!local?track:[track[i]];
        if(f.domain.length===1)assign(f,"axis",track[i],axes.length?"calendar":"syntax");
      }
      if(prefix.length===1){
        const owner=prefix[0];
        const action=words.find(t=>t.tag==="VERB"&&t.start>=owner.end&&t.end<=f.value.start);
        // A separate measured noun after a transitive verb is the field.
        // The grammatical subject remains the common owner of both counts.
        if(action&&(suffix||f.unit)&&owner.before!=="of"){
          assign(f,"entity",owner,"syntax");
          assign(f,"actor",owner,"syntax");
        }else fields.push(owner);
      }
      if(prefix.length>=2){
        if(prefix.length===2&&possessive.has(prefix[0].after??"")){
          const en=prefix[0].after==="of";
          fields.push(prefix[en?0:1]);assign(f,"entity",prefix[en?1:0],"syntax");
        }else g.problems.push("field");
      }
    }else if(prefix.length){
      // A grammatical possessor and its head occupy different slots.
      const en=["of",":","：","은","는"].includes(prefix[0].after??"")&&i===0&&prefix.length===2;
      const axis=prefix[en?1:0]??prefix[0];
      if(prefix.length===2)fields.push(prefix[en?0:1]);
      if(prefix.length>2)g.problems.push("axis");
      f.domain=prefix.length>2?prefix:[axis];
      assign(f,"axis",axis,"syntax");
    }else if(!next){
      const tail=nounsLeft.filter(t=>t.start>f.value.end&&t.before==="in");
      if(tail.length===1){assign(f,"axis",tail[0],"syntax");f.domain=tail}
    }
    const distinctFields=distinct(fields);
    if(distinctFields.length>1)g.problems.push("field");
    for(const field of distinctFields)assign(f,"field",field,"syntax");
    const localCondition=conditions.filter(s=>bounded(s,l,f.value.start));
    if(localCondition.length===1)assign(f,"condition",localCondition[0],"syntax");
    else if(localCondition.length>1)g.problems.push("scope");
    const clause=words.filter(t=>bounded(t,cuts[i-1]??w.start,cuts[i]??w.end)&&
      (t.tag==="VERB"||t.tag==="VV"||t.tag==="XSV")&&!reserved.some(a=>overlaps(t,a)));
    const auxiliary=preds.filter(t=>bounded(t,cuts[i-1]??l,f.value.start));
    if(new Set(clause.map(word)).size>1)g.problems.push("predicate");
    const verb=clause.at(-1);
    if(verb)assign(f,"predicate",witness(raw,owner,verb.start,verb.end),"syntax");
    else if(auxiliary.length)assign(f,"predicate",auxiliary.at(-1)!,"syntax");
    if(f.axis&&suffix&&f.predicate&&!axes.length)assign(f,"actor",f.axis,"syntax");
  }
  if(conditions.some(c=>rows.filter(r=>r.condition===c).length!==1))g.problems.push("scope");
  g.aligned=distributed&&!local;
  return g;
}
