import {coordinated} from "./phrasing";
import {repeatedMeasures} from "./quantities";
import {spanProgram} from "./paragraph";
import type {Sentence,Span,Edge,Term} from "../syntax";
import {authorities,junctions,scopes,material,topical,subject} from "../syntax";

import {pairRights,distinctTopics,mayForeground} from "./license";
import {emphasis,insideWholeMark,modifiers,scopeChange,rangeChange,listed} from "./discourse";
export type Unit=Sentence&Span&{roots:number[];guard?:string;voice?:string};
export type Paragraph={block:number;offset:number;raw:string;marks:(Span&{html:string})[];units:Unit[];facts:any[]};
export type Role="stem"|"tail"|"twin"|"point"|"query"|"shift"|"before"|"after"|"pivot"|"answer"|"note"|"line"|"key"|"value"|"row"|"aside"|"crest"|"run"|"modifier"|"head"|"lead"|"passed"|"picked"|"contextual"|"item"|"ground"|"return"|"entity"|"detail"|"closing"|"situation"|"speech";
export type Kind="continuous"|"pairs"|"subjects"|"questions"|"between"|"limits"|"exception"|"turn"|"refrain"|"tied"|"lineup"|"compact"|"keyline"|"columns"|"coda"|"modifiers"|"range"|"pivot"|"relay"|"listed"|"parallels"|"examples"|"reported"|"amounts"|"actions"|"activities";
export type Cut={at:number;role:Role;row?:number};
export type Part=Span&{block:number;role:Role;row?:number};
export type Plan={kind:Kind;parts:Part[];rule:string;marks:"group"|"match"|"shift"|"scope"|"verbatim";source:"form"|"syntax";duty:string[]};
type Grant=Plan["marks"];
export type Reading={p:Paragraph;plans:Plan[];reason:string[]};
export type Emit=(kind:Kind,cuts:Cut[],rule:string,grant?:Grant,source?:"form"|"syntax",duty?:string[])=>void;
const nonwhite=(x:string)=>x.replace(/\s/gu,"").length;
const point=(u:Unit,n:number)=>n<=0?u.start:n>=u.value.length?u.end:u.roots[n];
function complete(p:Paragraph,cuts:Cut[]):Part[]|undefined{
 const parts:Part[]=[];
 for(const c of cuts){
   if(!Number.isInteger(c.at)||c.at<0||c.at>=p.raw.length)return;
   let start=c.at;
   // An authored mark is indivisible. It can begin a line at its opening
   // delimiter, never be cloned over two columns.
   const m=p.marks.find(s=>s.start<start&&start<s.end);
   if(m&&!insideWholeMark(p,start)){
    if(!/^(?:\*{1,2}|_{1,2}|==)$/u.test(p.raw.slice(m.start,start)))return;
    start=m.start;
   }
   if(!parts.length&&start>0&&p.raw.slice(0,start).trim())parts.push({block:p.block,start:0,end:start,role:"stem"});
   const prev=parts.at(-1);
   if(prev){
     if(start<=prev.start)return;
     prev.end=start;
   }else start=0;
   parts.push({block:p.block,start,end:p.raw.length,role:c.role,...(c.row?{row:c.row}:{})});
 }
 if(parts.length<2||parts.length>16)return;
 for(const part of parts){
  const text=p.raw.slice(part.start,part.end).trim();
  if(!text||!/[가-힣a-zA-Z0-9\p{Script=Han}]/u.test(text)||/^[,，:：;；.。?!]/u.test(text))return;
 }
 return parts;
}
function scoped(p:Paragraph,i:number,last:number,cuts:Cut[]){
 const u=p.units[i],head=u.start;
 const tail=p.units[last+1];
 if(head&&p.raw.slice(0,head).trim())cuts.unshift({at:0,role:"stem"});
 if(tail)cuts.push({at:tail.start,role:"tail"});
 return cuts;
}
const terminalQuestion=(s:string)=>/[?？]\s*$/u.test(s);
const signal=/^(?:하지만|그러나|그렇지만|그런데|그럼에도|반면(?:에)?|반대로|한편|이와\s*달리|한편으로는|정작|오히려|다만|그에\s*비해)(?=[,\s，])/u;
const caveat=/^(?:다만|단(?:[,，]|\s)|예외|오직|단지|만약|그럼에도)/u;
const outlook=/(?:ㄹ|을)\s*(?:것|예정)|(?:[가-힣]면|[가-힣]다면|경우에|경우에는)\s/u;
function form(p:Paragraph,emit:Emit){
 const us=p.units;
 emphasis(p,emit);listed(p,emit);
 // This branch may see only ink, punctuation and protected ranges.
 if(us.length>=2&&us.length<=7){
  let q=us.findIndex(u=>terminalQuestion(u.value));
  if(q>=0&&us.length-q>=2&&us.slice(q).every(u=>terminalQuestion(u.value)&&!scopes(u.value).some(s=>!s.paired))) {
   emit("questions",scoped(p,q,us.length-1,us.slice(q).map((u,j)=>({at:u.start,role:"query",row:j+1}))),
    "literal-question-endings","group","form",["keep-question-marks","no-order","no-answer"]);
  }
 }
 if(us.length>1&&us.length<=6&&!us.some(u=>scopes(u.value).some(r=>!r.paired))){
   const lengths=us.map(u=>nonwhite(u.value)),sum=lengths.reduce((a,b)=>a+b,0);
   // Relative length licenses a line break, never a headline. Only an
   // authored mark or a proved discourse shift can grant a stronger role.
   if(us.length===3||us.length===4){
    const ratio=Math.max(...lengths)/Math.max(1,Math.min(...lengths));
    if(ratio<2.45&&Math.min(...lengths)>=13)
     emit("lineup",us.map((u,i)=>({at:u.start,row:i+1,role:"line"})),"even-sentences","verbatim","form");
   }
   if(sum>125&&sum<440){
    let pos=0;const gap=lengths.slice(0,-1).map((n,j)=>({at:us[j+1].start,d:Math.abs((pos+=n)-sum/2)})).sort((a,b)=>a.d-b.d);
    if(gap[0].d/sum<.14)emit("columns",[{at:0,role:"line"},{at:gap[0].at,role:"line"}],"balanced-sentence-break","verbatim","form");
   }
 }
 // Multi-comma sentences may be typeset as lines. No paired roles follow
 // from a comma. Preserve the first and last phrases with punctuation.
 for(const [i,u] of us.entries()){
  const regions=scopes(u.value);
  if(regions.some(r=>!r.paired))continue;
  const cuts=[0,...Array.from(u.value.matchAll(/[,，;；]\s+/gu)).filter(m=>!regions.some(r=>r.start<m.index&&m.index<r.end)).map(m=>m.index+m[0].length)];
  if(cuts.length<3||cuts.length>5)continue;
  const sizes=cuts.map((x,j)=>nonwhite(u.value.slice(x,cuts[j+1])));
  if(Math.min(...sizes)<10||Math.max(...sizes)>Math.min(...sizes)*3.8)continue;
  emit("lineup",scoped(p,i,i,cuts.map((x,j)=>({at:point(u,x),role:"line",row:j+1}))),"punctuation-breaks","verbatim","form");
 }
}
function poles(p:Paragraph,i:number,emit:Emit){
 const u=p.units[i],v=u.value;
 const bs=scopes(v).filter(s=>s.kind==="quote"&&s.paired&&!s.depth);
 if(bs.length!==2||!u.terms.length)return;
 const [x,y]=bs,gap=v.slice(x.end,y.start).trim(),tail=v.slice(y.end);
 const direction=/^에서$/u.test(gap)&&/^(?:으?로)(?:[ ,，]|$)/u.test(tail);
 const limits=gap==="부터"&&/^까지/u.test(tail);
 if(!direction&&!limits)return;
 const marker=u.terms.find(t=>t.start===x.end&&/^(?:JKB|JX)$/u.test(t.tag));
 const bound=u.terms.find(t=>t.start===y.end&&/^(?:JKB|JX)$/u.test(t.tag));
 if(!marker||!bound||!material(u,bound.end).verb)return;
 let after=bound.end;
 while(after<v.length&&!/\s/u.test(v[after]))after++;
 while(after<v.length&&/\s/u.test(v[after]))after++;
 // Include both particles with the author's terms. The future, condition,
 // reporting verb or caveat following them must stay on the same sheet.
 if(after>=v.length||Math.min(x.end-x.start,y.end-y.start)<4)return;
 const cuts:Cut[]=[{at:point(u,x.start),role:"before",row:1},{at:point(u,y.start),role:"after",row:1},{at:point(u,after),role:"tail"}];
 emit(direction?"between":"limits",cuts,direction?"case-source-and-destination":"case-range-of-terms",direction?"shift":"scope","syntax",["keep-bound-verb","no-quantity","no-completion"]);
}
export type Cell={u:Unit;lo:number;hi:number;edge?:Edge;inner:Edge[]};
function arms(u:Unit,edges:Edge[]){
 const ends=edges.filter(x=>x.k==="coordinate");
 if(ends.length<1||ends.length>5)return [];
 const rows:Cell[]=[];
 let lo=0;
 for(const e of [...ends,undefined]){
  const hi=e?.next??u.value.length;
  rows.push({u,lo,hi,edge:e,inner:edges.filter(x=>x.next>lo&&x.next<hi)});
  lo=hi;
 }
 return rows;
}
function candidatePivots({u,lo,hi,inner}:Cell){
 return inner.filter(x=>{
  if(x.k!=="means"||x.embedded)return false;
  const a=material(u,lo,x.end),b=material(u,x.next,hi);
  return a.verb&&a.noun&&a.object+a.adverb>0&&b.verb&&b.noun&&b.object+b.subject+b.adverb>0&&
   nonwhite(u.value.slice(lo,x.end))>=3&&nonwhite(u.value.slice(x.next,hi))>=4;
 });
}
function binder(row:Cell){
 const {u,lo,hi}=row,m=material(u,lo,hi);
 const named=m.terms.filter(topical);
 if(named.length!==1)return;
 const link=named[0],left=material(u,lo,link.end),right=material(u,link.end,hi);
 if(!left.noun||!right.verb||left.finite||left.terms.some(t=>t.tag==="EC"&&t.lemma!=="아"))return;
 const n=link.end+(/^\s+/u.exec(u.value.slice(link.end))?.[0].length||0);
 if(n===link.end||n>=hi||nonwhite(u.value.slice(n,hi))<3)return;
 return n;
}
function aligned(rows:Cell[],p:Paragraph,i:number,last:number,emit:Emit){
 if(rows.length<2||rows.length>5)return;
 const matched=rows.map(candidatePivots);
 if(matched.every(x=>x.length>0)&&matched.slice(1).every(x=>x.length===1)&&matched[0].length<=2){
  let shift=0;
  if(matched[0].length===2){
   // Multiple supports inside the first row are ambiguous. Only separate
   // a lead-in that leaves the same object-bearing shape in every row.
   const a=matched[0][0],b=matched[0][1];
   const prefix=material(rows[0].u,rows[0].lo,a.end),middle=material(rows[0].u,a.next,b.end);
   if(!prefix.topic||!middle.object||!middle.verb||!rows.slice(1).every((r,j)=>material(r.u,r.lo,matched[j+1][0].end).object))return;
   shift=a.next;
  }
  if(!pairRights(rows,matched.map(x=>x.at(-1)!),shift))return;
  const cuts:Cut[]=[];
  for(const [j,r] of rows.entries()){
   const pivot=matched[j].at(-1)!;
   if(r.inner.some(x=>x!==pivot&&x.next>shift&&/^(?:condition|turn|choice|report|temporal)$/u.test(x.k)))return;
   if(!j&&shift)cuts.push({at:point(r.u,r.lo),role:"point"});
   cuts.push({at:point(r.u,!j&&shift?shift:r.lo),role:"key",row:j+1},{at:point(r.u,pivot.next),role:"value",row:j+1});
  }
  emit("pairs",scoped(p,i,last,cuts),"repeated-dependent-and-predicate","match","syntax",["one-row-per-conjunct","co-reveal","no-causal-arrow","retain-modality"]);
 }
 const topics=rows.map(binder);
 if(topics.every((t):t is number=>t!==undefined)&&distinctTopics(rows,topics)){
  const cuts:Cut[]=rows.flatMap((r,j)=>[{at:point(r.u,r.lo),role:"key",row:j+1},{at:point(r.u,topics[j]),role:"value",row:j+1}]);
  emit("subjects",scoped(p,i,last,cuts),"repeated-topic-comment","match","syntax",["topic-is-not-actor","co-reveal","no-order"]);
 }
}
export function plan(p:Paragraph,editorialOnly=false):Reading{
 const plans:Plan[]=[],reason:string[]=[],read={p,plans,reason};
 if(!p.units.length||!/[가-힣]/u.test(p.raw)){reason.push("no-korean-units");return read}
 const us=p.units,bare=p.units.map(u=>u.value).join("");
 if(nonwhite(bare)<21){reason.push("short");return read}
 const add:Emit=(kind,cuts,rule,marks="group",source="syntax",duty=[])=>{
  const parts=complete(p,cuts);if(!parts){reason.push("protected-split:"+kind);return}
  if(parts.some(x=>p.marks.some(m=>(m.start<x.start&&x.start<m.end&&!insideWholeMark(p,x.start))||(m.start<x.end&&x.end<m.end&&!insideWholeMark(p,x.end)))))return;
  if(!mayForeground(p,kind,parts,rule)){reason.push("subordinate-or-short:"+kind);return}
  const id=kind+":"+parts.map(x=>x.start).join(",");
  if(plans.some(x=>x.kind+":"+x.parts.map(z=>z.start).join(",")===id))return;
  plans.push({kind,parts,rule,marks,source,duty});
 };
 if(scopes(p.raw).some(s=>!s.paired)){reason.push("unpaired-quote-or-aside");return read}
 if(editorialOnly){form(p,add);return read}
 const guards=us.map(authorities);
 // An uncertainty signal can prevent a new binding without removing the
 // already eligible editorial representation. Keep every character inside
 // one continuous, equally weighted paragraph. No new heading or graph.
 if(guards.some(g=>g.corrected)){
  reason.push("correction");
  if(p.marks.length||us.length<2||us.some(u=>u.guard==="withdrawn"||u.guard==="introduced"))return read;
  const ordinary=plan(p,true);
  if(!ordinary.plans.some(x=>x.source==="form"&&["columns","lineup","keyline"].includes(x.kind)))return read;
  if(!p.raw.trim()||us.some(u=>!u.value.trim()))return read;
  plans.push({kind:"continuous",rule:"retain-without-rebinding",marks:"verbatim",source:"form",
   parts:[{start:0,end:p.raw.length,role:"run",block:p.block}],duty:["no-emphasis","one-paragraph","no-inference"]});
  return read;
 }
 spanProgram(p,add);
 if(guards.some(g=>g.corrected)){reason.push("correction");return read}
 repeatedMeasures(p,add);coordinated(p,add);
 const edges=us.map((u,i)=>junctions(u,guards[i].bs).filter(e=>!e.embedded));
 scopeChange(p,add);
 for(const [i,u] of us.entries()){
  const g=guards[i],es=edges[i];
  poles(p,i,add);
  rangeChange(p,i,add);
  if(g.unbalanced||g.question||g.reported||u.voice||es.some(e=>e.k==="report")){reason.push("scoped-voice-or-question");continue}
  if(es.some(x=>x.k==="condition"||x.k==="choice")){reason.push("nonassertive-frame");continue}
  modifiers(p,i,es,add);
  const row=arms(u,es);
  if(row.length&&row.every(c=>material(u,c.lo,c.hi).verb)&&!/(?:다는|라는)\s*(?:설명|주장|말|사실|이야기|보도)|(?:았|었|였)더라면/u.test(u.value)){
    aligned(row,p,i,i,add);
  }
  const turns=es.filter(e=>e.k==="turn");
  if(turns.length===1&&es.filter(x=>x.k==="coordinate"&&x.past).length<=1){
   const turn=turns[0],l=material(u,0,turn.end),r=material(u,turn.next);
   if(l.noun&&r.noun&&l.verb&&r.verb&&r.finite&&Math.min(turn.next,u.value.length-turn.next)>8)
    add("turn",scoped(p,i,i,[{at:u.start,role:"before",row:1},{at:point(u,turn.next),role:"after",row:1}]),"predicate-counterpoint","group","syntax",["keep-both-sides","no-judgment"]);
  }
 }
 // Adjacent independent complete sentences may contribute parallel evidence.
 // A repeated citation, question, relative clause or conditional is not a new fact.
 if(us.length>=2&&us.length<=5&&guards.every((g,i)=>!g.question&&!g.reported&&!us[i].voice&&!g.unbalanced&&!edges[i].some(x=>/^(?:turn|choice|report|condition|coordinate)$/u.test(x.k)))){
   const rows=us.map((u,i)=>({u,lo:0,hi:u.value.length,inner:edges[i]}));
   if(rows.every(r=>material(r.u).finite)&&!us.slice(1).some(u=>signal.test(u.value)))aligned(rows,p,0,us.length-1,add);
 }
 const turns=us.flatMap((u,i)=>i&&signal.test(u.value)&&!guards[i].reported&&!guards[i].unbalanced&&!guards[i].question?[i]:[]);
 if(turns.length===1&&!guards.some(g=>g.question||g.unbalanced)){
   const k=turns[0],at=us[k].start,isLimit=caveat.test(us[k].value);
   if(Math.min(at,p.raw.length-at)>10)
    add(isLimit?"exception":"turn",[{at:0,role:"before",row:1},{at,role:"after",row:1}],isLimit?"overt-qualification":"sentence-turn",isLimit?"scope":"group","syntax",["preserve-matrix","no-causal-arrow"]);
 }
 if(!guards.some(g=>g.unbalanced)){
  const first=guards.findIndex(g=>g.question);
  if(first>=0&&guards.length-first>=2&&guards.slice(first).every(g=>g.question&&!g.reported)){
    add("questions",scoped(p,first,us.length-1,us.slice(first).map((u,j)=>({at:u.start,row:j+1,role:"query"}))),"parallel-interrogatives","group","syntax",["retain-unresolved","no-answer","no-order"]);
  }
 }
 form(p,add);
 return read;
}
