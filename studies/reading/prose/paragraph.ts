/** Relations between spans of one paragraph. No presumed theme, answer,
 * common cause, missing agent or numerical comparison. Sentence context
 * always travels with the analysis. All cut points refer to source units.
 */
import {authorities,material,scopes,junctions,topical,subject,type Term} from "../syntax";
import type {Paragraph,Unit,Cut,Emit} from "./plan";
const n=(s:string)=>s.replace(/[\s*_]/gu,"").length;
const point=(u:Unit,k:number)=>k===0?u.start:k>=u.value.length?u.end:u.roots[k];
const adversative=/^(?:그러나|하지만|그렇지만|그럼에도(?:\s*불구하고)?|반면(?:에)?|이에\s*반해|그와\s*달리|그런데도)[\s,，]/u;
const endSignal=/^(?:요컨대|정리하자면|결론적으로|결국|다시\s*말해|한마디로|따라서|즉|바꾸어\s*말하면)[\s,，]/u;
const exception=/^(?:다만|단|그렇다고|그렇더라도|만일|만약|예외적으로)[\s,，]/u;
const extra=/^(?:또한|아울러|그리고|마찬가지로|이와\s*함께|또|이와\s*같이|이와\s*마찬가지로|이밖에|이\s*외에도|그뿐만\s*아니라|이\s*밖에도)[\s,，]/u;
const opener=/^(?:가령|이를테면|예컨대|예를\s*들(?:어|면)|사례로|한\s*예로|일례로)[\s,，]/u;
const withdraw=/(?:취소|정정|반박|거짓(?:으로|이|말)|사실(?:과\s*다르|이\s*아니)|오보|잘못된\s*(?:말|예|기록)|철회|바로잡|근거가\s*없|부인했|왜곡)/u;
const lex=(t:Term)=>/^(?:NNG|NNP|SL|SH|XR)$/u.test(t.tag);
function words(u:Unit){
 const bs=scopes(u.value);
 return u.terms.filter(t=>lex(t)&&t.lemma.length>1&&!bs.some(z=>z.start<=t.start&&t.end<=z.end)).map(t=>t.lemma);
}
function hasEcho(a:Unit,b:Unit){
 const second=new Set(words(b));return words(a).some(t=>second.has(t));
}
function complete(u:Unit){
 const g=authorities(u);
 return !g.question&&!g.reported&&!g.unbalanced&&!g.corrected&&!u.voice&&
  !/[?？]/u.test(u.value)&&material(u).finite>0&&!g.bs.some(r=>r.kind==='quote'&&r.end-r.start>15);
}
function splitSafe(u:Unit){
 return complete(u)&&!junctions(u).some(r=>!r.embedded&&/^(?:condition|report|choice)$/u.test(r.k));
}
type Row={lo:number;hi:number;cut:number;t:"inner"|"across"};
function counter(u:Unit,i:number):Row|undefined{
 if(!splitSafe(u)||exception.test(u.value)||adversative.test(u.value))return;
 const es=junctions(u).filter(r=>!r.embedded);
 // The whole member must contribute a predicate. -고 is a joint only
 // when it closes a documented concessive construction.
 const turns=es.filter(e=>e.k==="turn"||e.k==="coordinate"&&
   /(?:에도|는데도)\s*불구하고$/u.test(u.value.slice(0,e.end))&&
   u.terms.slice(0,e.head).some(t=>t.tag==="JX"&&t.lemma==="도"));
 if(turns.length!==1)return;
 const e=turns[0],a=material(u,0,e.end),b=material(u,e.next);
 if(!a.noun||!a.verb||!b.noun||!b.verb||!b.finite||a.finite)return;
 if(b.terms.some(t=>/^(?:다고|라고|ㄴ다고|다는|라는|냐고)$/u.test(t.lemma)))return;
 // A trailing adnominal may instead modify a noun governed by a
 // different verb. Demand an independent topic in that case.
 if(b.terms.some(t=>t.tag==="ETM")&&!b.terms.some(subject))return;
 const x=n(u.value.slice(0,e.next)),y=n(u.value.slice(e.next));
 if(Math.min(x,y)<5||Math.max(x,y)>Math.min(x,y)*6.4)return;
 return {lo:i,hi:i,cut:point(u,e.next),t:"inner"};
}
// Never split an attributed or hypothetical sentence into free claims.
// A conditional with an embedded adnominal can remain a complete member
// only when the response picks up a nominal from its *main clause*.
// Animated, projected and printed forms all keep the qualification.
function wholeResponse(a:Unit,b:Unit){
 if(!complete(b)||!adversative.test(b.value))return false;
 const g=authorities(a),w=a.terms;
 if(g.question||g.corrected||g.unbalanced||a.voice||g.bs.some(s=>s.kind==='quote')||
    !material(a).finite||w.some(t=>t.tag==="JKQ")||w.some(t=>t.tag==="EC"&&/^(?:[ㄴ는]?다고|라고|냐고|자고|다며)$/u.test(t.lemma)))return false;
 const es=junctions(a).filter(t=>!t.embedded);
 if(es.some(e=>e.k==="report"||e.k==="turn"||e.k==="choice"))return false;
 const conditions=es.filter(e=>e.k==="condition");
 if(conditions.length>1||!conditions.length&&g.reported)return false;
 const base=conditions[0]?.next??0;
 if(g.reported&&w.some(t=>t.start>=base&&t.tag==="ETM"&&/다는|라는|냐는/u.test(t.lemma)))return false;
 const topic=new Set<string>();
 for(const [i,t] of b.terms.entries()){
   if(t.tag==="EF"||t.tag==="EC"||t.tag==="JKB")break;
   if(subject(t)&&i){
     const lead=b.terms.slice(0,i).filter(lex).slice(-2);
     lead.forEach(t=>topic.add(t.lemma));break;
   }
 }
 const carried=w.filter(t=>t.start>=base&&lex(t)&&topic.has(t.lemma)&&t.lemma.length>=2);
 // A single identical noun in unrelated generic statements does not
 // establish a shared referent. A modal or marked concessive continuation
 // and the actual lexical pickup are required as separate observations.
 return carried.length>0&&(g.modal||conditions.length===1)&&hasEcho(a,b);
}
function sequence(p:Paragraph,emit:Emit){
 const us=p.units,rows=us.map(counter);
 const candidates:Row[][]=[];
 for(let i=0;i<us.length;i++){
  if(!rows[i])continue;
  const run:Row[]=[rows[i]!];
  for(let j=i+1;j<us.length;j++){
    if(rows[j]){run.push(rows[j]!);continue}
    const a=us[j],b=us[j+1];
    // Do not promote a nearby unrelated contrast into the same series.
    if(!b||adversative.test(a.value)||exception.test(a.value)||!adversative.test(b.value)||
       !wholeResponse(a,b)||n(a.value)<9||n(b.value)<8||
       junctions(a).some(e=>e.k==='turn')||junctions(b).some(e=>e.k==='turn'))break;
    run.push({lo:j,hi:j+1,cut:b.start,t:"across"});j++;
  }
  i=run.at(-1)!.hi;
  if(run.length>=2&&run.filter(x=>x.t==="inner").length>=2)candidates.push(run);
 }
 if(candidates.length!==1)return;
 const chain=candidates[0];
 if(chain.length>4)return;
 const lo=chain[0].lo,hi=chain.at(-1)!.hi;
 const length=n(p.raw),chars=n(p.raw.slice(us[lo].start,us[hi].end));
 if(length>680||chars<.32*length||us.length-hi>4)return;
 // A run affecting a short introductory example is not a paragraph plan.
 const cuts:Cut[]=[];
 if(lo>0){
  const pre=us.slice(0,lo);
  const onsets=pre.flatMap((u,i)=>i>0&&adversative.test(u.value)?[i]:[]);
  if(onsets.length===1&&n(p.raw.slice(0,pre[onsets[0]].start))>=12){
    cuts.push({at:0,role:"stem"},{at:pre[onsets[0]].start,role:"point"});
  }else cuts.push({at:0,role:"contextual"});
 }
 chain.forEach((r,k)=>cuts.push({at:us[r.lo].start,role:"ground",row:k+1},{at:r.cut,role:"return",row:k+1}));
 if(hi+1<us.length){
  const at=us[hi+1].start,v=us[hi+1].value;
  const authored=p.marks.some(m=>/^(?:<strong>|<mark>)/u.test(m.html)&&Math.abs(m.start-at)<=2&&n(p.raw.slice(m.end))===0);
  const overt=endSignal.test(v)&&!authorities(us[hi+1]).reported&&!us[hi+1].voice;
  cuts.push({at,role:authored||overt?"crest":"closing"});
 }
 emit("parallels",cuts,"recurrent-adversative-scope","group","syntax",
  ["retain-every-qualification","no-inferred-conclusion","co-reveal","not-causes","no-numeric-order"]);
}
function topic(u:Unit){
 if(!complete(u)||!splitSafe(u)||adversative.test(u.value)||exception.test(u.value)||endSignal.test(u.value))return;
 const terms=u.terms,k=terms.findIndex(topical);
 if(k<1||k>10)return;
 const termsBefore=terms.slice(0,k),last=termsBefore.at(-1)!;
 if(!lex(last)||termsBefore.some(t=>/^(?:NP|EC|ETM|EF|JKB|JKO|JX|NNB)$/u.test(t.tag)))return;
 const key=termsBefore.filter(lex).map(t=>t.lemma).join("/"),at=terms[k].end;
 if(!key||n(u.value.slice(at))<8||!/^\s/u.test(u.value.slice(at)))return;
 return {key,at:point(u,at+(/^\s+/u.exec(u.value.slice(at))?.[0].length??0))};
}
function frame(u:Unit){
 const w=u.terms;
 if(!complete(u)||n(u.value)>72||authorities(u).adverse)return false;
 // A nominal and a positive existential predicate, rather than any use
 // of the word 'also'. This is an introduction, not a quantified parent.
 const j=w.findLastIndex(t=>t.tag==="VA"&&t.lemma==="있");
 if(j<=1||!w.slice(j+1).some(t=>t.tag==="EF"))return false;
 const marker=w[j-1];
 return (marker.tag==="JX"&&marker.lemma==="도"||marker.tag==="JKS")&&lex(w[j-2])&&
     w.slice(0,j-2).some(t=>t.tag==="ETM"||t.tag==="MM")&&!junctions(u).some(x=>x.k==='report');
}
function illustrations(p:Paragraph,emit:Emit){
 const u=p.units,pairs=u.map(topic);
 const frames:{start:number;end:number;intro:number}[]=[];
 for(let i=0;i<u.length-1;i++){
   const intro=i>0&&frame(u[i-1])?i-1:i;
   if(!pairs[i]||intro===i&&!opener.test(u[i].value))continue;
   let j=i+1;
   while(j<u.length&&pairs[j]&&extra.test(u[j].value))j++;
   if(j-i<2||j-i>4)continue;
   const keys=pairs.slice(i,j).map(t=>t!.key);
   if(new Set(keys).size!==keys.length||keys.some((x,k)=>keys.some((y,h)=>h!==k&&(y.endsWith("/"+x)||x.endsWith("/"+y)))))continue;
   frames.push({start:i,end:j,intro});
 }
 if(frames.length!==1)return;
 const {start,end,intro}=frames[0];
 const chars=n(p.raw.slice(u[intro].start,u[end-1].end));
 if(chars<.28*n(p.raw)||n(p.raw)>630||u.length-end>3)return;
 const cuts:Cut[]=[];
 if(intro)cuts.push({at:0,role:"contextual"});
 if(intro<start)cuts.push({at:u[intro].start,role:"lead"});
 for(let j=start;j<end;j++){
  cuts.push({at:u[j].start,role:"entity",row:j-start+1},{at:pairs[j]!.at,role:"detail",row:j-start+1});
 }
 if(end<u.length)cuts.push({at:u[end].start,role:"closing"});
 emit("examples",cuts,"introduced-additive-examples","group","syntax",
   ["no-shared-predicate","topic-is-not-actor","no-quantity","keep-ending","co-reveal"]);
}
const speechVerb=/(?:말하|말했|설명하|설명했|말을\s*(?:꺼냈|이었|맺었|시작했)|말했다|전했|밝혔|대답했|덧붙였|응답했|강조했|지적했|반문했|답했|회상했|물었|언급했|주장했|적었)(?:습니다|다|는데|다고|으며|지만|다며|었다|였다)[.!。]?\s*$/u;
const postVoice=/^(?:이?(?:라)?고|이?라며|하고|이?라고)\s*/u;
function citation(p:Paragraph,emit:Emit){
 const v=p.raw,bs=scopes(v);
 const top=bs.filter(s=>s.kind==="quote"&&!s.depth&&s.paired);
 const prose=top.filter(s=>n(v.slice(s.start,s.end))>=18);
 if(prose.length!==1||top.length>3||bs.some(b=>!b.paired||b.depth&&b.kind==="quote"))return;
 const span=prose[0],left=v.slice(0,span.start),right=v.slice(span.end);
 if(n(v)>510||n(left)<4||n(v.slice(span.start,span.end))<n(v)*.26||
    n(right)>54||p.marks.some(m=>m.start<span.end&&m.end>span.start))return;
 // Keep speech and attribution in ONE printed field. No new speaker,
 // reported answer or attribution mark is generated by this rule.
 const reported=postVoice.test(right)&&(speechVerb.test(right)||/^이?(?:라)?고\s*했다[.。]\s*$/u.test(right))&&!/[.!?。]\s+\S/u.test(right);
 const intro=!n(right)&&speechVerb.test(left)&&!/(?:을|를)\s*(?:했|하였)다[.。]\s*$/u.test(left);
 if(!reported&&!intro)return;
 const unit=p.units.find(u=>u.end>span.start&&u.start<=span.start);
 const at=reported&&unit&&unit.start>0&&n(v.slice(0,unit.start))>=8?unit.start:span.start;
 const cuts:Cut[]=[{at:0,role:"situation"},{at,role:"speech"}];
 emit("reported",cuts,"quoted-complete-utterance-with-attribution","verbatim","syntax",
   ["never-name-speaker","keep-attribution","retain-modality","co-reveal"]);
}
export function spanProgram(p:Paragraph,emit:Emit){
 if(!p.units.length||withdraw.test(p.raw)||scopes(p.raw).some(b=>!b.paired))return;
 citation(p,emit);
 if(p.units.length<2||p.units.length>16||p.units.some(u=>authorities(u).unbalanced))return;
 sequence(p,emit);
 illustrations(p,emit);
}
