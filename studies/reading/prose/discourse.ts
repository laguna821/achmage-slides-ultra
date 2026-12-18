/** Punctuation, source emphasis and case continuity across whole sentences.
 * All ranges returned here are contiguous positions in the ORIGINAL string.
 * The procedures grant shape and salience, never a new heading or paraphrase.
 */
import {scopes,authorities,material,junctions} from "../syntax";
import type {Cut,Paragraph,Unit,Emit} from "./plan";
import type {Term,Edge} from "../syntax";
const size=(x:string)=>x.replace(/\s|\*|_/gu,"").length;
const core=(u:Unit,n:number)=>n<=0?u.start:n>=u.value.length?u.end:u.roots[n];
const firstWord=(u:Unit,n:number)=>{
 while(n>0&&!/[\s，,]/u.test(u.value[n-1]))n--;
 return n;
};
const strong=/^<(?:strong|mark)>/u;
const connective=/^(?:하지만|그러나|그렇지만|그런데|그래도|그럼에도|반면(?:에)?|반대로|한편|이와\s*달리|한편으로는|정작|오히려|다만|그에\s*비해)(?=[,\s，])/u;
const object=(t:Term)=>t.tag==="JKO";
const noun=(t:Term)=>/^(?:NNG|NNP|SL|NOUN|PROPN)$/u.test(t.tag);
const transition=/^(?:확대|증가|상승|인상|축소|감소|하락|인하|변경|조정|늘|늘리|늘어나|줄|줄이|줄어들|바꾸|바뀌|높이|높아지|낮추|낮아지|오르|내리|올리|떨어지|뛰|감축|개선|연장|단축|강화|완화|상향|하향|전환|개편|확장|넓히|돌파|감소하|감소되)$/u;
function startsSentence(v:string,k:number){
 const x=v.slice(0,k).trim();
 return !x||/[.!?。？！]["”’」』)]?(?:\*{1,2}|__|==)?$/u.test(x);
}
function whole(p:Paragraph,at:number,end:number){
 if(!startsSentence(p.raw,at))return false;
 const v=p.raw.slice(at,end).replace(/[\s*_=\u00A0]+$/gu,"");
 return /[.!?。？！]["”’」』)]?$/u.test(v);
}
// It is safe to subdivide one typographic mark at punctuation outside
// speech, preserving the same mark on each non-overlapping fragment.
export function insideWholeMark(p:Paragraph,at:number){
 const m=p.marks.find(m=>m.start<at&&at<m.end);
 if(!m||!strong.test(m.html)||!whole(p,m.start,m.end))return false;
 if(!startsSentence(p.raw,at)||scopes(p.raw).some(s=>s.start<at&&at<s.end))return false;
 return /[.!?。？！]["”’」』)]?\s+$/u.test(p.raw.slice(m.start,at));
}
function markedLines(p:Paragraph,offset:number,end:number){
 const bounds=scopes(p.raw);
 const v=p.raw.slice(offset,end);
 const inner=[...v.matchAll(/[.!?。？！](?:["”’」』)])?\s+/gu)]
  .map(m=>offset+m.index+m[0].length)
  .filter(n=>n<end-2&&!bounds.some(b=>b.start<n&&n<=b.end));
 return [offset,...inner,end];
}
export function emphasis(p:Paragraph,emit:Emit){
 const ms=p.marks.filter(m=>strong.test(m.html)&&whole(p,m.start,m.end));
 const last=ms.at(-1),length=size(p.raw);
 if(!last||p.raw.slice(last.end).trim()||length<55||length>660)return;
 const lead=p.raw.slice(0,last.start).trim();
 if(!lead){
  const ends=markedLines(p,last.start,last.end);
  if(ends.length<3||ends.length>7)return;
  const w=ends.slice(0,-1).map((n,i)=>size(p.raw.slice(n,ends[i+1])));
  if(Math.min(...w)<6)return;
  // The author's last voiced sentence receives its own line; no text
  // representing our interpretation of the answer is added.
  const cuts:Cut[]=ends.slice(0,-1).map((at,i)=>({at,role:i===w.length-1?"crest":i===0?"point":"run"}));
  emit("coda",cuts,"terminal-whole-mark","verbatim","form",["retain-continuous-emphasis","keep-ending"]);
  return;
 }
 if(size(lead)<21||size(p.raw.slice(last.start))<7||size(lead)<length*.35)return;
 const start=ms.find(x=>x!==last&&x.end<last.start);
 const cuts:Cut[]=[];
 if(start){
   if(start.start&&p.raw.slice(0,start.start).trim())cuts.push({at:0,role:"stem"});
   cuts.push({at:start.start,role:"point"});
 }
 const body=p.units.filter(u=>u.start>=(start?.end??0)&&u.end<=last.start);
 const chunks=body.filter((x,i)=>!i||!connective.test(x.value));
 if(start&&(!body.length||body[0].start>start.end+3))return;
 if(chunks.length>=2&&chunks.length<=4){
   const sizes=chunks.map((u,i)=>size(p.raw.slice(u.start,chunks[i+1]?.start??last.start)));
   if(Math.min(...sizes)>=16&&Math.max(...sizes)<=Math.min(...sizes)*3.4){
    cuts.push(...chunks.map((u,i)=>({at:u.start,role:"run" as const,row:i+1})));
   }
 }
 if(!cuts.some(x=>x.role==="run")){
  const at=start?body[0]?.start:0;
  if(at===undefined||at>=last.start)return;
  cuts.push({at,role:"run"});
 }
 cuts.push({at:last.start,role:"crest"});
 emit("coda",cuts,"authored-closing-lines","verbatim","form",["preserve-emphasis","support-remains-subordinate"]);
}
function scoped(p:Paragraph,i:number,body:Cut[]){
 if(i>0)body.unshift({at:0,role:"stem"});
 if(i<p.units.length-1)body.push({at:p.units[i+1].start,role:"tail"});
 return body;
}
// A coordinated predicate series that closes with a relative ending before
// one nominal head. Each arm must be a parallel, transitive action. Never
// a timeline: the tense/mood of the governing sentence is not copied down.
export function modifiers(p:Paragraph,i:number,es:Edge[],emit:Emit){
 const u=p.units[i],v=u.value,w=u.terms;
 const cs=es.filter(e=>e.k==="coordinate");
 if(!cs.length||cs.length>4||cs.some(e=>e.embedded||e.past))return;
 if(es.some(e=>e.k==="report"||e.k==="turn"||e.k==="condition"||e.k==="choice"))return;
 const anchor=cs.at(-1)!.next;
 const at=w.findIndex((x,k)=>x.start>=anchor&&x.tag==="ETM"&&x.lemma==="는"&&
   /^(?:VV|XSV|VX)$/u.test(w[k-1]?.tag??""));
 if(at<0)return;
 const end=w[at].end;
 if(!/^\s/u.test(v.slice(end)))return;
 const next=end+/^\s+/u.exec(v.slice(end))![0].length;
 const matrix=material(u,next);
 const head=matrix.terms.findIndex(t=>noun(t));
 if(!matrix.finite||!matrix.verb||head<0||head>3)return;
 if(!matrix.terms.slice(0,head+1).every(t=>noun(t)||/^(?:MM|VA|ETM|XSA|MAG)$/u.test(t.tag)))return;
 const caseAt=matrix.terms.findIndex(t=>/^(?:JKS|JKO|JX|JKC|JKB|VCP)$/u.test(t.tag));
 if(caseAt<=head||caseAt>head+4)return;
 const starts=[0,...cs.map(e=>e.next)];
 const group=starts.map((j,k)=>material(u,j,cs[k]?.end??end));
 if(group.some((a,k)=>a.object!==1||!a.verb||!a.noun||a.finite||k>0&&a.subject))return;
 if(group.some(a=>a.terms.some(t=>t.tag==="VCN"||t.tag==="EP")))return;
 // A noun homograph can hide a predicate. Never claim the remaining
 // comma-delimited parts all belong to a single relative clause.
 if([...v.slice(0,end).matchAll(/[,，;；]/gu)].some(m=>m.index>=cs[0].end&&
    !cs.some(c=>c.end<=m.index&&m.index<c.next)))return;
 const prefix=group[0].terms,first=prefix.findIndex(object);
 if(first<1)return;
 const firstArg=prefix.slice(0,first);
 const field=firstArg.findLastIndex(x=>/^(?:JKS|JKB|JX|MAJ)$/u.test(x.tag));
 const begin=field>=0&&field+1<first?firstWord(u,prefix[field+1].start):0;
 if(starts.slice(1).some((s,j)=>size(v.slice(s,cs[j+1]?.end??end))>20)||size(v.slice(begin,cs[0].end))>20)return;
 if(begin>0)starts[0]=begin;
 const cuts:Cut[]=[];
 if(begin)cuts.push({at:u.start,role:"lead"});
 starts.forEach((x,j)=>cuts.push({at:core(u,x),role:"modifier",row:j+1}));
 cuts.push({at:core(u,next),role:"head"});
 emit("modifiers",scoped(p,i,cuts),"parallel-modifiers-one-head","scope","syntax",
   ["not-events","noun-and-assertion-visible","single-scope"]);
}
// A typed range must have adjacent same-unit terms with visible case,
// an explicit change predicate and one governing sentence. No bar, axis,
// percentage, arithmetic, inference of observation or label generation.
export function rangeChange(p:Paragraph,i:number,emit:Emit){
 const u=p.units[i],g=authorities(u),ws=u.terms;
 if(g.reported||g.question||g.corrected||u.voice||g.unbalanced||g.adverse)return;
 const terms=ws.filter(x=>!g.bs.some(b=>b.start<x.end&&x.end<=b.end));
 const hits:{start:number;next:number;end:number}[]=[];
 for(let k=0;k<terms.length;k++){
  const e=terms[k],b=terms[k+1];
  if(e.tag!=="JKB"||e.text!=="에서"||b?.tag!=="SN")continue;
  let a=k-1;while(a>=0&&k-a<=4&&terms[a].tag!=="SN")a--;
  if(a<0||terms[a].tag!=="SN"||k-a>4)continue;
  let t=k+2;while(t<terms.length&&t-k<5&&terms[t].tag!=="JKB")t++;
  const right=terms[t];
  if(right?.tag!=="JKB"||!/^(?:으로|로)$/u.test(right.text))continue;
  const unitA=u.value.slice(terms[a].end,e.start).trim().replace(/\s/gu,""),unitB=u.value.slice(b.end,right.start).trim().replace(/\s/gu,"");
  if(unitA!==unitB||unitA.length>5||!/^[A-Za-z가-힣%㎢㎡㎞℃°]*$/u.test(unitA))continue;
  if(!/^\s*$/u.test(u.value.slice(e.end,b.start)))continue;
  const opening=terms.slice(0,a);
  if(!opening.some(x=>/^(?:JKO|JKS|JX)$/u.test(x.tag)))continue;
  if(!terms.slice(t+1,t+5).some(x=>transition.test(x.lemma)))continue;
  if(terms.slice(t+1).some(x=>x.tag==="EC"&&/^(?:는다면|다면|으면|면|더라면|아도|어도|지만|ㄴ다고|다고|려면|라고)$/u.test(x.lemma)))continue;
  const end=right.end+(/^\s+/u.exec(u.value.slice(right.end))?.[0].length||0);
  if(end>=u.value.length||terms[a].start===0||size(u.value.slice(0,terms[a].start))<3)continue;
  hits.push({start:terms[a].start,next:b.start,end});
 }
 if(hits.length!==1)return;
 const h=hits[0],cuts:Cut[]=[{at:u.start,role:"lead"},{at:core(u,h.start),role:"before",row:1},
  {at:core(u,h.next),role:"after",row:1},{at:core(u,h.end),role:"head"}];
 emit("range",scoped(p,i,cuts),"case-pair-same-unit-with-transition","shift","syntax",
   ["case-preserved","no-reference-total","no-computed-change","keep-governing-verb"]);
}

// This is a repeated referent, not evidence of identity or of a reply.
// Source words stay in context. If the last clause contains a governing
// construction it remains visibly joined to the two middle constituents.
function reentry(u:Unit){
 const w=u.terms,g=authorities(u);
 if(g.question||g.reported||g.unbalanced)return;
 const options=junctions(u).filter(e=>!e.embedded&&e.k==="coordinate");
 if(options.length!==1)return;
 const cut=options[0];
 const right=w.filter(t=>t.start>=cut.next),left=w.filter(t=>t.end<=cut.end);
 const a=left.findLastIndex(t=>t.tag==="JKB"&&/^(?:에게|한테|께)$/u.test(t.lemma));
 const b=right.findIndex(t=>t.tag==="JKS"||t.tag==="JX"&&/^(?:은|는)$/u.test(t.lemma));
 if(a<1||b<1||b>5||!noun(left[a-1])||!noun(right[b-1])||left[a-1].lemma!==right[b-1].lemma)return;
 if(right.slice(0,b-1).some(t=>t.tag!=="MM"&&t.tag!=="NNG"))return;
 const echoed=left[a-1].lemma;
 if(echoed.length<2||left.filter(t=>t.lemma===echoed).length!==1)return;
 const caseHead=right.findIndex((t,k)=>t.tag==="ETM"&&k>b&&
   /^(?:는|ㄴ|은)$/u.test(t.lemma)&&right[k+1]&&noun(right[k+1])&&right[k+2]?.tag==="JKO"&&
   right.slice(k+3).some(x=>x.tag==="EF"));
 if(caseHead<0||!right.slice(b+1,caseHead).some(object))return;
 const end=right[caseHead+1].start;
 const repeated=left.filter(t=>noun(t)&&t.lemma!==echoed&&t.lemma.length>=2&&right.slice(b+1,caseHead).some(r=>r.lemma===t.lemma));
 if(!repeated.length||!left.some(t=>t.tag==="JKS"))return;
 return {turn:cut.next,end};
}
// A contrast at sentence level permits a pivot in *wording*. No data
// series, causal link, affirmative answer or literal world state follows.
export function scopeChange(p:Paragraph,emit:Emit){
 const us=p.units,gs=us.map(authorities);
 if(us.length<2||us.length>9||gs.some(g=>g.unbalanced||g.corrected||g.question))return;
 const xs=us.flatMap((u,i)=>i&&connective.test(u.value)&&!u.voice?[i]:[]);
 if(xs.length!==1)return;
 const i=xs[0],point=us[i],k=point.start;
 if(k<12||size(point.value)<10)return;
 if(p.marks.some(m=>m.end<=k&&m.end-m.start>35||m.start>=point.end&&m.end-m.start>25))return;
 const last=us.at(-1)!;
 const cuts:Cut[]=[{at:0,role:"contextual"},{at:k,role:"crest"}];
 if(i<us.length-1){
   const echo=i===us.length-2?reentry(last):undefined;
   if(echo){
    cuts.push({at:last.start,role:"passed",row:1},{at:core(last,echo.turn),role:"picked",row:1},{at:core(last,echo.end),role:"head"});
    emit("relay",cuts,"dative-noun-reintroduced-in-a-governed-context","scope","syntax",["preserve-parent","no-displayed-answer","no-new-agent","no-inferred-return"]);
    return;
   }
   cuts.push({at:us[i+1].start,role:"tail"});
   if(size(p.raw.slice(us[i+1].start))>size(p.raw)*.46)return;
 }
 // An expressly signalled qualification in a full sentence can stay
 // a question/condition/report. Do not use its embedded verb as a fact.
 if(i===us.length-1&&k<=p.raw.length*.53&&p.raw.length<185&&!gs[i].reported&&!gs[i].modal)return;
 emit("pivot",cuts,"sentence-initial-discourse-pivot","group","syntax",["no-truth-promotion","never-truncate-tail"]);
}
// A list marked in the original prose is a group, with no invented
// time order or numbering. The bookends stay in their exact position.
export function listed(p:Paragraph,emit:Emit){
 const v=p.raw,bounds=scopes(v);
 const ms=Array.from(v.matchAll(/[▲△◆◇▪●]/gu)).filter(m=>!bounds.some(b=>b.start<m.index&&m.index<b.end));
 if(ms.length<3||ms.length>6||ms.some(m=>m[0]!==ms[0][0]))return;
 let end=v.length;
 const after=ms.at(-1)!.index;
 const finish=/\s+등(?:의|으로|을|과|이|에서|에|은|도)?(?=\s|[,，.])/u.exec(v.slice(after));
 if(finish)end=after+finish.index;
 if(ms.some((m,i)=>size(v.slice(m.index,ms[i+1]?.index??end))<4||size(v.slice(m.index,ms[i+1]?.index??end))>60))return;
 const cuts:Cut[]=ms.map((m,i)=>({at:m.index,role:"item",row:i+1}));
 if(end<v.length)cuts.push({at:end,role:"head"});
 emit("listed",cuts,"authored-list-in-prose","group","form",["retain-list-markers","no-implied-order"]);
}
