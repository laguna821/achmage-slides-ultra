import type {Segment} from "../event/frames";
import {part,scopeOf,type Clause,type Ref} from "../event/model";
import {cell} from "../event/units";
import {comparableLabels,compatible} from "../../src/v4/parallelMeasures";
import {rank} from "../../src/v4/quantity";
import {statusOf} from "../../src/v6/binding/observe";

// Apply v4/parallelMeasures' negative-count veto and v4/quantity's
// precision bound. The original signed witness remains the display value.
function scalar(value:Ref,unit:Ref){
  const sign=value.text[0],negative=sign==="-"||sign==="−";
  if(negative&&["건","명","개","회"].includes(unit.text))return false;
  return rank(negative||sign==="+"?value.text.slice(1):value.text)!==undefined;
}

// R-104. These are statement endings, not transformations of the last value.
// The analyser can give contracted Korean morphemes overlapping intervals.
function declarative(p:Clause,at:number){
  const tail=part(p,at,p.end);
  const stop=tail.end-Number([".","。"].includes(tail.text.at(-1)??""));
  if(!tail.text||stop===at)return true;
  const words=scopeOf(p,at,stop);
  const [mark,head,verb]=words,last=words.at(-1),tense=words.at(-2);
  if(!mark||!head||mark.start!==at||last?.end!==stop||last.tag!=="EF"||
     !["다","습니다","ㅂ니다"].includes(last.lemma??""))return false;
  if(words.some((w,i)=>p.raw.slice(w.start,w.end)!==w.text||
    i>0&&(w.end<words[i-1].end||w.start>words[i-1].end&&!(i===1&&mark.tag==="JKB"))))return false;
  const past=tense?.tag==="EP"&&["았","었"].includes(tense.lemma??"");
  if(mark.tag==="VCP"&&mark.lemma==="이")return words.length===2||words.length===3&&past;
  // Beside a Latin unit Garu may omit the elided copula itself.
  if(mark.tag==="EP")return words.length===2&&past&&mark.text==="였";
  if(!past||mark.tag!=="JKB"||!["으로","로"].includes(mark.text)||
     head.start<=mark.end||p.raw.slice(mark.end,head.start).trim())return false;
  // Use only the observation predicates licensed by v4/frames.reading and
  // v4/context.commonBasis. A change verb has the very same POS sequence.
  return words.length===4&&head.tag==="VV"&&["나타나","나오"].includes(head.lemma??"")||
    words.length===5&&head.tag==="NNG"&&["측정","집계"].includes(head.text)&&verb.tag==="XSV"&&verb.lemma==="되";
}

// A header and the N positionally complete rows must consume the clause.
// Return the syntax witnesses as well as preserving the ordinary event roles.
export function inlineEvidence({ko,clause:p,locals}:Segment):Ref[]|undefined{
  const frame=locals[0]?.frame,first=locals[0]?.name;
  if(!ko||p.scope!=="body"||p.guards.length||p.dates.length||!frame||!first||
     locals.length<2||locals.length!==p.amounts.length||
     locals.some((l,i)=>l.marker||l.unbound||i>0&&l.frame))return;
  const {raw}=p,{field,entity,condition}=frame;
  const support:Ref[]=[];
  const exact=(r:Ref)=>r.owner===p.owner&&p.start<=r.start&&r.start<r.end&&r.end<=p.end&&
    raw.slice(r.start,r.end)===r.text;
  const space=(a:number,b:number)=>a<b&&!raw.slice(a,b).trim();
  function nominal(r:Ref,single=false){
    // As in v4/context.point, a dependent noun alone needs an owner.
    if(!exact(r)||statusOf(r)||["것","경우","부분","항목"].includes(r.text))return false;
    const words=scopeOf(p,r.start,r.end);
    let end=r.start;
    for(const w of words){
      if(!["NNG","NNP","SL","SH"].includes(w.tag)||raw.slice(w.start,w.end)!==w.text||
         w.start!==end&&(single||end===r.start||!space(end,w.start)))return false;
      end=w.end;
    }
    return end===r.end;
  }
  function particle(a:Ref,b:Ref,tag:string,forms:string[]){
    const [w,extra]=scopeOf(p,a.end,b.start);
    if(!w||extra||w.tag!==tag||w.start!==a.end||!space(w.end,b.start)||
       !forms.includes(w.text)||raw.slice(w.start,w.end)!==w.text)return false;
    support.push(part(p,w.start,w.end));
    return true;
  }
  if(raw.slice(p.start,(condition??entity??field).start).trim())return;
  if(condition){
    const w=scopeOf(p,condition.start,condition.end).at(-1);
    if(!exact(condition)||!w||w.end!==condition.end||!["에","에서"].includes(w.text))return;
    const noun=part(p,condition.start,w.start);
    if(!nominal(noun)||!particle(noun,entity??field,"JKB",["에","에서"]))return;
  }
  if(entity&&(!nominal(entity)||!particle(entity,field,"JKG",["의"])))return;
  if(!nominal(field)||!particle(field,first,"JX",["은","는"]))return;

  const dimension=p.amounts[0].unit?.text,axes:string[]=[];
  if(!dimension||dimension.includes("/")||compatible(field.text,dimension)===false)return;
  let end=first.start;
  for(const [i,{name,amount}] of locals.entries()){
    const {value,unit}=amount;
    if(!name||!nominal(name,true)||name.text.endsWith("당")||amount!==p.amounts[i]||
       !space(name.end,value.start)||!unit||!exact(value)||!exact(unit)||
       unit.text!==dimension||unit.start!==value.end&&raw.slice(value.end,unit.start)!==" "||
       amount.left!==value.start||amount.right!==unit.end)return;
    // Re-read the entire cell. A recognized unit prefix, detached sign or
    // partial value is never evidence for the requested interval.
    const literal=cell(part(p,value.start,unit.end));
    if(literal?.value.end!==value.end||literal.unit?.start!==unit.start||!scalar(value,unit))return;
    if(i){
      const sep=part(p,end,name.start);
      if(![",","，"].includes(sep.text))return;
      support.push(sep);
    }
    axes.push(name.text);
    end=unit.end;
  }
  if(!comparableLabels(axes)||!declarative(p,end))return;
  const tail=part(p,end,p.end);
  if(tail.text)support.push(tail);
  return support;
}
