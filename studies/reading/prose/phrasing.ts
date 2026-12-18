/** A set of repeated object/predicate phrases in a governed sentence.
 * All members stay in source order. The common frame and its final
 * inflection always share one shot; never imply a sequence or eligibility.
 */
import {authorities,junctions,material,topical,type Term} from "../syntax";
import type {Unit,Paragraph,Cut,Emit} from "./plan";
const compact=(text:string)=>text.normalize("NFC").replace(/\s/gu,"");
const foreground=(s:string)=>/^(?:그러나|하지만|그렇지만|반면(?:에)?|다만|한편|그런데|정작|반대로|그럼에도|이와\s*달리)(?=[,，\s])/u.test(s);
const finality=/(?:사실(?:이|과)|정정|철회|반박|오보|오류였|기도했|하기로|잘못됐|반대로|그렇다고|오해였|주장했|번복|부인|의혹)/u;
const noClaim=/^(?:JKQ|VCN)$/u;
const noun=(x:Term)=>/^(?:NNG|NNP|NNB|SL|SH|NOUN|NR|NP)$/u.test(x.tag);
const linker=/^(?:고|며|으며)$/u;
const temporal=/^(?:이후|그다음|다음으로|먼저|우선|그\s*뒤|마지막으로|이어서|그리고\s*나서|이내|그\s*후)(?=[,\s])/u;
const idx=(u:Unit,k:number)=>!k?u.start:u.roots[k];
type Reading={i:number;start:number;slots:number[];offsets:[number,number][];modal:boolean};
function bracket(u:Unit,i:number):Reading|undefined{
 const w=u.terms,v=u.value,scope=authorities(u);
 if(w.length<11||w.length>118||!/[.!。]\s*$/u.test(v)||scope.adverse||scope.corrected||scope.reported||
    scope.question||scope.bs.length||scope.unbalanced||u.voice||temporal.test(v))return;
 if(w.some(t=>noClaim.test(t.tag))||/거나|아니면|또는|혹은|기\s*위해|(?:었|았|일|다)면|도록|려다|경우|반면/u.test(v))return;
 const edges=junctions(u);
 const ties=edges.filter(t=>t.k==="coordinate"&&linker.test(t.lemma));
 if(ties.length<2||ties.length>5||edges.length!==ties.length)return;
 const modal=/[가-힣]\s*수(?:도|가)?\s*있(?:다|습니다|었다|었어요|었죠|었습니다|어요|죠)[.!。]\s*$/u.test(v);
 if(scope.modal&&!modal||/[(\d]/u.test(v))return;
 const slots=[0,...ties.map(t=>t.next)],labels=new Set<string>();
 const offsets:[number,number][]=[];
 let start=0;
 for(const [index,lo] of slots.entries()){
   const hi=slots[index+1]??v.length;
   const t=material(u,lo,hi),z=t.terms;
   if(!t.verb||index<ties.length&&t.finite||index===ties.length&&!t.finite)return;
   if(z.some(x=>x.tag==="VX"||x.tag==="ETN"||x.tag==="JC"&&/^(?:와|과|하고|이나|나|또는)$/u.test(x.lemma)))return;
   const topic=z.filter(t=>topical(t)||t.tag==="JKS"),objects=z.filter(t=>t.tag==="JKO");
   if(objects.length!==1||topic.length>(index?0:1))return;
   const object=objects[0];
   if(topic.length){
     if(index||topic[0].end>=object.start)return;
     const after=topic[0].end+(/^\s+/u.exec(v.slice(topic[0].end))?.[0].length??0);
     if(after===topic[0].end||after>=object.start)return;
     if(z.some(t=>t.end<=after&&/^(?:EC|ETM|EF|JKO)$/u.test(t.tag)))return;
     start=after;slots[0]=after;
   }
   const at=index?lo:start;
   const preceding=z.filter(t=>t.start>=at&&t.end<=object.start);
   const obj=preceding.slice().reverse().find(noun);if(!obj)return;
   if(preceding.some(t=>/^(?:EC|EF|ETN|JX|JKS|JKO)$/u.test(t.tag)))return;
   if(!index&&preceding.some(t=>t.tag==="ETM")&&!ties.every(e=>e.comma))return;
   if(labels.has(obj.lemma)||obj.lemma.length===0)return;
   labels.add(obj.lemma);
   const predicate=z.filter(t=>t.start>=object.end);
   if(!predicate.some(t=>t.tag==="VV"||t.tag==="XSV"))return;
   if(predicate.some(t=>t.tag==="ETM")&&(index!==ties.length||!modal||predicate.filter(t=>t.tag==="ETM").length!==1))return;
   const val=v.slice(at,hi).trim();
   if(compact(val).length<4||compact(val).length>47||temporal.test(val)||foreground(val))return;
   if(/[;；:：]/u.test(val)||/[,，].+\S/u.test(val.trim()))return;
   offsets.push([obj.start,object.end]);
 }
 const size=slots.map((k,i)=>compact(v.slice(k,slots[i+1])).length);
 if(Math.max(...size)>4*Math.min(...size))return;
 return {i,start,slots,offsets,modal};
}
export function coordinated(p:Paragraph,emit:Emit){
 if(p.units.length>8||p.raw.length>610||p.raw.length<21||p.facts.some(x=>x.partition||x.status==="confirmed")||
    p.units.some(t=>authorities(t).corrected||finality.test(t.value)))return;
 const hits=p.units.map(bracket).filter((r):r is Reading=>!!r);
 if(hits.length!==1)return;
 const h=hits[0],i=h.i,u=p.units[i],after=p.units[i+1];
 if(p.marks.some(t=>t.start<u.end&&u.start<t.end))return;
 // This is an internal grouping, not a claim about the most important
 // sentence. Offer it only when the immediate scope is bounded.
 const reply=after&&foreground(after.value)&&!after.voice&&!authorities(after).question;
 const field=u.value.length+(reply?after.value.length:0);
 if(field<Math.min(112,p.raw.length*.25)||p.units.length-i>5)return;
 if(p.units.slice(i+1).some(x=>/^(?:그|이|앞|하지만|그러나)[^.!?]{0,45}(?:부정|정정|아니다|아니라고|사실이\s*아니|잘못되|틀렸)/u.test(x.value)))return;
 const cuts:Cut[]=[];
 if(i)cuts.push({at:0,role:"contextual"});
 if(h.start>0)cuts.push({at:u.start,role:"lead"});
 for(const [j,k] of h.slots.entries())cuts.push({at:idx(u,k),role:"item",row:j+1});
 if(after){
   if(reply)cuts.push({at:after.start,role:"point"});
   const t=p.units[i+(reply?2:1)];
   if(t)cuts.push({at:t.start,role:"closing"});
 }
 emit("activities",cuts,h.modal?"parallel-objects-with-shared-modality":"parallel-objects-and-predicates","group","syntax",
      ["whole-utterance","include-turn","no-new-agent","no-order","no-quantity","co-reveal"]);
}
