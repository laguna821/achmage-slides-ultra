import {type MaterialReport} from "../../src/v6/materials/model";
import {witness,type ResolutionTrace} from "../../src/v6/binding/model";
import {trial,type Region} from "../joint/contracts";
import {distinctNames} from "./visible-name";
import {englishCaption,englishRun} from "./comparison-en";
import {koreanCaption,koreanRun} from "./comparison-ko";
import {capture,fieldAgrees,sentence,unasserted,uncertainSource,validName,
  type Clause,type Ref,type NumberSlot,type Sentence,type Reading} from "./comparison-grammar";

const hangul=/\p{Script=Hangul}/u;
const comparisons=new WeakSet<ResolutionTrace>();
export const composedComparison=(t:ResolutionTrace)=>comparisons.has(t);

// The same values, owners and roles pass through the ordinary trial,
// licensing and chart admission gates. Ellipsis is confined to one coordinated
// clause, with precisely one donor and no partially changed units.
function bind(from:number,end:number,slots:NumberSlot[],r:Reading,kind:"list"|"prose",ellipsis:boolean){
  const {field,axis}=r;
  if(axis.length!==slots.length||!distinctNames(axis.map(x=>x.text))||
     axis.some((a,i)=>!validName(a)||a.owner!==slots[i].value.owner)||
     slots.length<2||slots.length>14)return;
  const units=slots.flatMap(s=>s.unit??[]),unit=units[0];
  if(!unit||!fieldAgrees(field,unit)||units.some(u=>u.text!==unit.text))return;
  if(units.length!==slots.length&&(!ellipsis||units.length!==1||
     !(slots[0].unit||slots.at(-1)!.unit)||/^[£$₩€]$/u.test(unit.text)))return;
  const group:Region={source:"operands",start:Math.min(from,field.start),end,why:[],paths:[]};
  trial(group,"composed-comparison","body",slots.map((m,i)=>({
    value:m.value,unit:m.unit??unit,axis:axis[i],field,entity:r.entity,condition:r.condition,predicate:r.predicate,actor:r.actor,
  })),[]);
  const t=group.paths[0];
  if(t.status!=="confirmed")return;
  t.kind=kind;
  comparisons.add(t);
  return t;
}

function narrative(raw:string,run:Sentence[],previous?:Clause){
  const a=run[0],last=run.at(-1)!;
  const ko=hangul.test(a.span.text);
  if(run.some(x=>hangul.test(x.span.text)!==ko))return;
  const prior=previous&&raw.slice(previous.start,previous.end);
  if(prior&&uncertainSource(prior))return;
  for(const part of run){
    const approved=prior&&/\b(?:approved|adopted|fixed|agreed)\b/iu.test(prior);
    if(unasserted(approved?part.span.text.replace(/\bwill\s+(?=cost\s+[£€$₩])/iu,""):part.span.text))return;
  }
  const reading=ko?koreanRun(run,previous):englishRun(run,previous);
  if(!reading)return;
  if(previous&&reading.field.start<a.span.start&&unasserted(raw.slice(previous.start,previous.end)))return;
  return bind(a.span.start,last.span.end,run.flatMap(s=>s.slots),reading,"prose",run.length===1);
}

function records(raw:string,doc:MaterialReport,first:number,next:number,caption:Clause){
  if(next-first<2||next-first>14||caption.amounts.length||caption.scope!=="body")return;
  const title=witness(raw,caption.owner,caption.start,caption.end);
  if(unasserted(title.text)||raw.slice(caption.end,doc.blocks[first].start).trim())return;
  const ko=hangul.test(title.text)?koreanCaption(title):undefined;
  const captionField=ko?{field:ko}:englishCaption(title);
  if(!captionField)return;
  const axis:Ref[]=[],slots:NumberSlot[]=[];
  for(let i=first;i<next;i++){
    const b=doc.blocks[i],p=b.passages?.[0];
    if(!p||p.interrupted||!p.words.length||b.scope!=="body"||b.passages!.length!==1||
      !/^[-*+]\s+$/u.test(raw.slice(b.start,p.start))||raw.slice(p.end,b.end).trim()||unasserted(p.value))return;
    const text=witness(raw,i,p.start,p.end);
    const match=capture(text,/^(.+?)(?:\s*[—–:：·]\s*|\s+)(\d{1,3}(?:,\d{3})+|\d+)(?:\s*)([\p{L}%°]+)$/du);
    if(!match?.[0]||!match[1]||!match[2]||!validName(match[0])||!p.words.some(w=>w.start===match[1]!.start))return;
    const [label,value,unit]=match;
    if(!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/u.test(value.text)||Number(value.text.replaceAll(",",""))>Number.MAX_SAFE_INTEGER)return;
    if(!hangul.test(unit.text)&&!p.words.some(w=>w.start===unit.start&&w.end===unit.end&&w.tag==="NOUN")&&unit.text!=="%")return;
    axis.push(label);
    slots.push({value,unit,left:value.start,right:unit.end});
  }
  return bind(title.start,doc.blocks[next-1].end,slots,{...captionField,axis},"list",false);
}

// A resolved anaphor can extend one incomplete antecedent. An ordinary
// overlap never erases an independently resolved actor, metric or unit.
export function extendsAnaphor(t:ResolutionTrace,part:ResolutionTrace){
  if(!composedComparison(t)||part.kind!=="prose"||part.scope!==t.scope||
     part.rows.length+1!==t.rows.length||part.start<=t.rows[0].value.end)return false;
  return part.rows.every((r,i)=>{
    const full=t.rows[i+1];
    const same=(a?:Ref,b?:Ref)=>!!a&&!!b&&a.owner===b.owner&&a.start===b.start&&a.end===b.end;
    return same(r.value,full.value)&&same(r.axis,full.axis)&&same(r.unit,full.unit)&&
      !r.actor&&(!r.predicate||/^(?:were|was|are|is)$/iu.test(r.predicate.text))&&!r.entity&&!r.condition&&!!r.field&&
      /^(?:corresponding|other|respective)\s+(?:figures?|rates?|values?|numbers?|amounts?|results?)$/iu.test(r.field.text);
  });
}

// A false assertion can be explicit in the following sentence even when
// every number parses correctly. Only contextual retractions directed at
// the figures can veto a previous, otherwise self-contained statement.
const retraction=/\b(?:figures?|values?|rates?|numbers?|these|those|both|amounts?|counts?|results?|totals?|data|they)\b[^.?!]{0,120}\b(?:provisional|illustrative|invented|fictional|hypothetical|examples?|targets?|forecasts?|projections?|estimates?|unconfirmed|unverified|incomparable|not\s+(?:actual|measured|verified|comparable)|different\s+(?:dates|periods|definitions|units|populations|denominators))\b|(?:수치|결과|자료|값|금액|숫자|이는|모두)[^.!?]{0,72}(?:가정|예시|예측|가상|잠정|허구|미확정|예상|미검증|추정|전망|실제가\s*아)|(?:분모|기간|집계\s*기준|대상|단위)[^.!?]{0,28}(?:서로\s*)?(?:달라|달랐다|다르)|비교할\s*수\s*없/iu;
export function relationGuard(raw:string,doc:MaterialReport,t:ResolutionTrace){
  if(!["prose","list"].includes(t.kind)||t.scope!=="body")return;
  const {field,unit}=t.rows[0]??{};
  if(field&&unit&&!fieldAgrees(field,unit))return "inconsistent-dimension";
  const first=t.rows[0]?.value;
  if(!first)return;
  const opened=doc.blocks[first.owner];
  const at=opened?.passages?.findIndex(p=>p.start<=first.start&&first.start<p.end);
  if(at!==undefined&&at>=0){
    const prior=opened.passages![at-1]??doc.blocks[first.owner-(doc.blocks[first.owner-1]?.kind==="space"?2:1)]?.passages?.at(-1);
    // Preserve a separately written forecast or attribution, including a
    // caption immediately before a list, for *every* reader of the track.
    if(prior&&(!raw.slice(prior.end,opened.passages![at].start).trim()||t.kind==="list")&&
       (retraction.test(prior.value)||uncertainSource(prior.value.replace(/[?？]\s*$/u,""))))return "qualified-antecedent";
  }
  const last=t.rows.at(-1)?.value.owner;
  if(last===undefined)return;
  const group=doc.blocks[last];
  const offset=t.rows.at(-1)!.value.start;
  const p=group?.passages?.findIndex(x=>x.start<=offset&&offset<x.end);
  if(p===undefined||p<0)return;
  const current=group.passages![p];
  const next=group.passages![p+1]??doc.blocks[last+(doc.blocks[last+1]?.kind==="space"?2:1)]?.passages?.[0];
  if(next&&!raw.slice(current.end,next.start).trim()&&retraction.test(next.value))return "qualified-comparison";
  if(!composedComparison(t)){
    const segment=raw.slice(Math.min(t.start,opened.passages?.[at??-1]?.start??t.start),Math.max(t.end,current.end));
    if(/\b(?:according\s+to|said|claimed|reported|reportedly|forecast\w*|estimates?|estimated|predicted|projected|imagine|imaginary|fictional|assum\w*|example|illustrative|hypothetical|suppose)\b|따르면|주장|발언|전망|예시|가령|예측|예상|추정|가상|가정하|[“”「」『』]/iu.test(segment))return "unasserted-comparison";
  }
}

// A paragraph is not a join key. Only adjacent complete clauses, a
// structurally subordinate bullet set, or an unbroken single comparison may
// contribute values. Don't cherry-pick a subset of a failed track.
export function comparisonsIn(raw:string,doc:MaterialReport,clauses:Clause[],limit:number){
  const result:ResolutionTrace[]=[];
  const byOwner=new Map<number,Clause[]>();
  for(const p of clauses){
    const a=byOwner.get(p.owner)??[];a.push(p);byOwner.set(p.owner,a);
  }
  let previous:Clause|undefined,header="";
  for(let i=0;i<doc.blocks.length;i++){
    const b=doc.blocks[i];
    if(b.kind==="space")continue;
    if(b.kind==="heading")header=raw.slice(b.start,b.end).replace(/[?？]\s*$/u,"");
    if(b.kind==="list"){
      let next=i+1;
      while(doc.blocks[next]?.kind==="list")next++;
      if(previous&&!uncertainSource(header)&&next-i<=limit){
        const t=records(raw,doc,i,next,previous);
        if(t)result.push(t);
      }
      previous=undefined;i=next-1;continue;
    }
    const parts=byOwner.get(i);
    if(!parts||b.scope!=="body"||parts.length!==b.passages?.length||b.issues.some(s=>s==="limit"||s==="language-unavailable"||s==="projection")||
       uncertainSource(header)||b.passages.some(p=>p.interrupted||raw.slice(p.start,p.end)!==p.value)){
      previous=undefined;continue;
    }
    for(let j=0;j<parts.length;j++){
      const start=parts[j];
      if(!start.amounts.length){previous=start;continue}
      let next=j+1,total=start.amounts.length;
      // Multiple full tracks in one paragraph stay independent. A leading
      // singleton can only extend into an explicit anaphor or repeated clause.
      if(total===1)while(next<parts.length&&parts[next].amounts.length&&
        !raw.slice(parts[next-1].end,parts[next].start).trim()){
        total+=parts[next].amounts.length;next++;
      }
      const window=parts.slice(j,next);
      if(total>=2&&total<=14&&window.reduce((n,c)=>n+c.words.length,0)*total<=limit){
        const run=window.flatMap(c=>sentence(c)??[]);
        if(run.length===window.length){
          const t=narrative(raw,run,previous&&raw.slice(previous.end,start.start).trim()?undefined:previous);
          if(t)result.push(t);
        }
      }
      previous=undefined;j=next-1;
    }
  }
  return result;
}
