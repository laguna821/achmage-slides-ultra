import type {ProseChoice} from "../proseViews";
/**
 * One-way inclusion of an immediately preceding, non-finite continuation.
 * It stays outside the relation. It is never a heading, row name, measure
 * or indication that the later values apply to its list.
 */
import type {Paragraph} from "./plan";
import type {Fragment} from "./edition";
import {authorities,material} from "../syntax";
const forward=/^(?:게다가|그뿐\s*아니라|뿐만\s*아니라|그뿐만\s*아니라|이\s*밖에도|이와\s*함께|또한|특히|가령|예를\s*들어|예컨대|이를테면|심지어|아울러|이어서)(?:[,，\s]|$)/u;
const key=(p:Paragraph)=>new Set(p.units.flatMap(u=>u.terms.filter(t=>/^(?:NNG|NNP|SL|SH)$/u.test(t.tag)&&t.lemma.length>=2).map(t=>t.lemma)));
export function needs(a:Paragraph|undefined,b:Paragraph|undefined){
 if(!a||!b||a.block+1!==b.block||a.offset+a.raw.length>=b.offset||a.marks.length||a.units.length!==1||
   a.raw.length>76||a.raw.length<5||a.facts.length||!forward.test(b.raw))return false;
 const u=a.units[0],m=material(u),g=authorities(u);
 if(g.bs.length||g.reported||g.corrected||g.question||u.voice||m.verb||m.finite||m.object||m.subject||!m.noun)return false;
 if(!/(?:…+|\.{2,}|[,，:：])\s*[.。]?\s*$/u.test(a.raw))return false;
 if(!(u.terms.every(t=>/^(?:NNG|NNP|NP|NNB|SL|SH|XSN|NR|SF|SE|SS|SP|PUNCT|SW|JC|JKB|JKG|XPN)$/u.test(t.tag))))return false;
 const rows=u.value.split(/[,，、]/u).filter(t=>t.trim());
 if(rows.length<2||rows.length>6||rows.some(t=>!/[가-힣a-z]/iu.test(t)))return false;
 const x=key(a),y=key(b);
 return x.size>0&&[...x].some(t=>y.has(t));
}
export function adjacent(rows:ProseChoice[][],ps:(Paragraph|undefined)[],reserved:Set<number>,fences:ReadonlySet<number>,frag:Fragment,trace:Record<string,unknown>[]|undefined){
 for(let j=1;j<ps.length;j++){
   if(fences.has(j)||reserved.has(j)||reserved.has(j-1)||rows[j-1].length||!rows[j].length)continue;
   const prev=ps[j-1],p=ps[j];
   if(!p||!prev||!needs(prev,p))continue;
   const main=rows[j].find(t=>t.start===j&&t.end===j+1&&t.composition?.source==="syntax"&&
    ["amounts","actions","activities","examples","pairs","parallels"].includes(t.composition.kind)&&!t.composition.plain);
   if(!main?.composition)continue;
   const text=frag(prev.raw,prev.marks,0,prev.raw.length);
   if(!text)continue;
   const role="overture",span={block:j-1,start:prev.offset,end:prev.offset+prev.raw.length,role};
   const header='<div class="r6-run overture" data-prose-part="'+role+'" data-source-block="'+(j-1)+'" data-source-start="'+span.start+'" data-source-end="'+span.end+'">'+text+'</div>';
   const a=main.html.indexOf(">");
   if(a<0)continue;
   const html=main.html.slice(0,a)+' data-r6-companion="true">'+header+main.html.slice(a+1);
   const proof={...main.proof,spans:[span,...main.proof.spans]};
   const choice:ProseChoice={...main,html,start:j-1,benefit:138,cost:0,proof,originalInk:prev.units.map(t=>t.value).join("")+main.originalInk,
     composition:{...main.composition,offset:prev.offset,rule:"attached-fragment/"+main.composition.rule,grouped:true,independent:false,attached:true}};
   rows[j-1].push(choice);
   trace?.push({status:"fragment",at:j-1,with:j,kind:main.composition.kind});
 }
}
