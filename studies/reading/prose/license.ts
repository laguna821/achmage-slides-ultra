/**
 * A repeated surface pattern grants a specific spatial comparison, not
 * identity, agency or a sequence. Deleting the comparison must leave a
 * still complete and correctly ordered passage.
 */
import type {Cell,Paragraph,Unit,Kind,Part} from "./plan";
import type {Edge,Term} from "../syntax";
import {material,topical,authorities} from "../syntax";
const width=(text:string)=>text.replace(/\s|[*_]/gu,"").length;
const nominal=(t:Term)=>/^(?:NNG|NNP|NP|SL|NOUN|PROPN|NNB)$/u.test(t.tag);
const predicate=(t:Term)=>/^(?:VV|VA|XSV|XSA|VCP|VCN)$/u.test(t.tag);
const negativeTurn=(ts:Term[])=>ts.some((t,i)=>t.tag==="VCN"&&/^(?:고|라)$/u.test(ts[i+1]?.lemma??""));
function ending(ts:Term[]){
 for(let i=ts.length-1;i>=0;i--){
  const x=ts[i];if(!predicate(x))continue;
  if(x.tag==="XSV"||x.tag==="XSA")return ts[i-1]?.lemma+x.lemma;
  if(x.tag==="VCP"&&ts[i-1]?.tag==="NNG")return ts[i-1].lemma+x.lemma;
  return x.lemma;
 }
 return "";
}
function shared<T>(a:T[]){return a.length>1&&a[0]!==""&&a.every(x=>x===a[0])}
function exactNoun(ts:Term[]){
 const words=ts.filter(t=>nominal(t));
 return words.at(-1);
}
// A noun phrase repeated with different modifiers can stand in contrast.
// Moveable time expressions, pronouns and postposition+topic are much
// weaker evidence. The topic column does not mean "agent".
export function distinctTopics(rows:Cell[],breaks:number[]){
 const names=rows.map(({u,lo},i)=>material(u,lo,breaks[i]).terms);
 const heads=names.map(exactNoun);
 const evidence=names.map((w,i)=>{
  const j=w.findIndex(topical);
  if(j<=0||!heads[i]||['NP','NNB'].includes(heads[i]!.tag))return false;
  if(/^(?:JKB|JKG|EC|NNB|NP|MAG|MAJ|ETN|JX)$/u.test(w[j-1].tag))return false;
  if(w.some(t=>t.tag==="EF"||t.tag==="EC"&&t.lemma!=="아"))return false;
  return true;
 });
 if(!evidence.every(Boolean))return false;
 const keys=names.map(w=>w.filter(t=>t.tag!=="JX"&&t.tag!=="MAJ").map(t=>t.lemma).join("/"));
 if(new Set(keys).size!==rows.length)return false;
 const commonHead=shared(heads.map(t=>t!.lemma));
 const endings=rows.map(({u,hi},i)=>ending(material(u,breaks[i],hi).terms));
 const commonVerb=shared(endings);
 const oneSentence=rows.every(r=>r.u===rows[0].u);
 if(!oneSentence){
   const assertions=rows.map(r=>authorities(r.u));
   return commonVerb&&assertions.every(x=>!x.question&&!x.reported&&!x.unbalanced&&!x.corrected)&&
    names.every(w=>w.filter(t=>nominal(t)).length<=5&&w[0]?.tag!=="MAJ");
 }
 if(commonHead||commonVerb)return true;
 // With different topic nouns and end verbs, require repeated predicates
 // in the same argument position. A list of unrelated clauses isn't enough.
 const tails=rows.map(({u,hi},i)=>material(u,breaks[i],hi));
 return rows.length>=3&&tails.every(t=>t.subject>=1&&t.verb>0)&&
    names.every(t=>t.length<=7)&&rows.every(r=>!r.inner.some(x=>x.hard));
}
export function pairRights(rows:Cell[],pivots:Edge[],offset:number){
 const sides=rows.map(({u,lo,hi,edge,inner},i)=>{
  const link=pivots[i],a=material(u,i===0&&offset?offset:lo,link.end);
  const b=material(u,link.next,hi);
  return {a,b,u,edge,link,inner};
 });
 if(sides.some(({a,b,u,link,inner,edge})=>{
    if(!a.object||!b.verb||!b.noun)return true;
    if(negativeTurn(a.terms)||negativeTurn(b.terms))return true;
    if(a.terms.some((t,i)=>t.tag==="ETN"&&a.terms[i+1]?.tag!=="JKB"))return true;
    if(b.terms.some(t=>/든지|거나|이라든|라든지/u.test(t.lemma)))return true;
    // Don't pair answers from two speakers, hypothetical alternatives,
    // or different branches under a single purpose/subordinate clause.
    if(inner.some(e=>e!==link&&/^(?:report|condition|choice|turn|simultaneous|purpose|temporal)$/u.test(e.k)))return true;
    if(edge&&u.terms[edge.head]?.tag==="VCN")return true;
    return false;
 }))return false;
 const allPast=rows.slice(0,-1).every(r=>r.edge?.past);
 const finalWords=sides.at(-1)!.b.terms;
 const tailScope=finalWords.some((t,i)=>t.tag==="ETM"&&/^(?:NNG|NNB|NNP)$/u.test(finalWords[i+1]?.tag??"")&&
   !/^(?:수|때)$/u.test(finalWords[i+1]?.lemma??"")&&
   !finalWords.slice(i+2).some(z=>z.tag==="JKO"||z.tag==="JKB"||z.tag==="JKS"));
 if(!allPast&&tailScope)return false;
 if(!rows.every(r=>r.u===rows[0].u)&&!sides.every(({b})=>b.finite))return false;
 return true;
}
// Foreground is a scarce resource. Marked authorial text outside a
// candidate relation and text occupying most of the passage both matter.
export function mayForeground(p:Paragraph,kind:Kind,parts:Part[],rule:string){
 const length=width(p.raw),main=parts.filter(x=>x.role!=="stem"&&x.role!=="tail");
 if(!main.length)return false;
 const size=main.reduce((n,x)=>n+width(p.raw.slice(x.start,x.end)),0);
 const left=main[0].start,right=main.at(-1)!.end;
 const emph=p.marks.filter(m=>/^(?:<strong>|<mark>)/u.test(m.html));
 if(/^(turn|subjects|pairs|lineup)$/u.test(kind)){
   if(size<length*(kind==="turn"?.5:.44))return false;
   if(emph.some(m=>(m.end<=left||m.start>=right)&&m.end-m.start>=Math.min(22,length*.15)))return false;
 }
 if(kind==="turn"||kind==="exception"){
   const x=main.find(t=>t.role==="before"),y=main.find(t=>t.role==="after");
   if(!x||!y)return false;
   if(rule==="predicate-counterpoint"&&length>235&&p.units.length>3)return false;
   if(rule==="sentence-turn"&&p.units.length>3&&size>220)return false;
   if(Math.min(x.end-x.start,y.end-y.start)<.15*size)return false;
 }
 if(kind==="keyline"){
   const c=parts.find(t=>t.role==="crest");
   if(!c)return false;
   if(emph.some(m=>m.end<=c.start||m.start>=c.end))return false;
   // A short lead or short coda can be a qualification or a bridge.
   // Keep questions and surrounding quotation at their original scale.
   if(/[?？]/u.test(p.raw)&&!emph.length)return false;
 }
 return true;
}
