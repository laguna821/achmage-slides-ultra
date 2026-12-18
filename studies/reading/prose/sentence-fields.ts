/**
 * Field boundaries in a pair of existing paragraphs. Distinguish
 * "a visible, closed utterance" from a proposed speaker, or a proposed
 * answer. Never infer identity or speaker from neighbouring prose.
 */
import {authorities,finite,junctions,scopes} from "../syntax";
import type {Unit} from "./plan";

export type Field=
 {role:"voice";boundary:number}|
 {role:"marked";start:number}|
 {role:"turns";begins:[number,number];fraction:number};
type Line={value:string;units:Unit[]};
const clean=(x:string)=>x.replace(/\s+/gu,"");
const gap=(value:string)=>clean(value).length;
const afterSpeech=/^이?(?:라)?고\s*(?:말했|밝혔|대답했|답했|전했|강조했|설명했|진술했|지적했|주장했|덧붙였|적었|알렸|물었|반문했|응답했|회상했|썼)(?:다|습니다)[.。!]\s*$/u;
const reversal=/(?:아니(?:다|었|라|며|라고)|것은\s*아니|그런\s*적|사실과\s*다르|그런\s*말|잘못|이\s*아닌|오류|반박|철회|취소|거짓|부인했|오보|오해|바로잡|정정|사실무근|틀렸)/u;
const denial=/^(?:그러나|하지만|반면|그런데|다만|그럼에도|실은|그렇지만)(?:\s|,)/u;
const canState=(u:Unit)=>u?.terms.some(finite)&&!authorities(u).question;
function voiced(u:Unit){
 const info=authorities(u);
 if(info.bs.length!==1||info.bs[0].kind!=="quote"||!info.bs[0].paired||info.unbalanced||!canState(u))return false;
 const b=info.bs[0];
 const prefix=u.value.slice(0,b.start),speech=u.value.slice(b.start+1,b.end-1).trim(),suffix=u.value.slice(b.end);
 return gap(prefix)>=2&&gap(prefix)<=48&&gap(speech)>=3&&gap(speech)<=52&&
  afterSpeech.test(suffix)&&!/[?？]/u.test(prefix)&&u.terms.some(t=>t.start<b.start&&/^(?:JKS|JX)$/u.test(t.tag));
}
function report(a:Line,b:Line):Field|undefined{
 const first=b.units[0];
 if(b.units.length<2||b.units.length>9||a.units.length>4||!voiced(first)||b.units.slice(1).some(voiced)||
   a.units.some(voiced)||!b.value.startsWith(first.value)||gap(first.value)<8||gap(first.value)>72||gap(a.value)<16||
   gap(a.value)>200||gap(a.value)+gap(b.value)>415||gap(b.value.slice(first.value.length))<34||
   reversal.test(a.value+" "+b.value)||b.units.slice(1).some(u=>denial.test(u.value))||
   !/^\s+\S/u.test(b.value.slice(first.value.length)))return;
 return {role:"voice",boundary:first.value.length};
}
function pivot(x:Line){
 if(x.units.length!==1)return;
 const u=x.units[0];
 if(u.value!==x.value||u.voice||!canState(u)||scopes(u.value).length||gap(x.value)>150)return;
 const z=junctions(u).filter(c=>!c.embedded&&c.k==="turn");
 if(z.length!==1||!z[0].comma||!/^(?:지만|으나|건만|지마는|는데도)$/u.test(z[0].lemma))return;
 const j=z[0],l=u.value.slice(0,j.next),r=u.value.slice(j.next);
 if(!/[,，]\s*$/u.test(l)||Math.min(gap(l),gap(r))<8||!u.terms.some(t=>t.start>=j.next&&finite(t))||
    /(?:다|라|려|자|냐)고\s*(?:한|하|말|전|믿|들|밝|소개|생각|주장|주문|보도|전달|발표|썼)/u.test(r)||
    /^(?:한다면|않|말|아니|못한|못했)/u.test(r))return;
 return {start:j.next,f:gap(l)/(gap(l)+gap(r))};
}
function pair(a:Line,b:Line):Field|undefined{
 const p=pivot(a),q=pivot(b);
 if(!p||!q||Math.abs(p.f-q.f)>.34||Math.min(p.f,q.f)<.22||Math.max(p.f,q.f)>.79)return;
 return {role:"turns",begins:[p.start,q.start],fraction:Math.max(.32,Math.min(.64,(p.f+q.f)/2))};
}
export function field(a:Line,b:Line,marked:string|undefined):Field|undefined{
 if(!a.units.length||!b.units.length||[...a.units,...b.units].some(u=>{
   const g=authorities(u);return g.unbalanced||g.corrected
 }))return;
 if(marked!==undefined){
  const last=a.units.at(-1)!;
  if(!last.voice&&/[?？]$/u.test(marked)&&last.value===marked&&a.value.endsWith(marked)&&
     gap(marked)>=10&&gap(marked)<146&&gap(a.value)+gap(b.value)<=305&&
     a.units.slice(0,-1).every(u=>!authorities(u).question)&&b.units.every(u=>!authorities(u).question))
   return {role:"marked",start:a.value.length-marked.length};
  return;
 }
 return report(a,b)??pair(a,b);
}
function split(p:HTMLElement,boundary:number,kind:string){
 if(p.childNodes.length!==1||p.firstChild?.nodeType!==3)return;
 const t=p.textContent||"";if(boundary<=0||boundary>=t.length)return;
 const cells=[p.ownerDocument.createElement("span"),p.ownerDocument.createElement("span")];
 cells[0].textContent=t.slice(0,boundary);cells[1].textContent=t.slice(boundary);
 cells[0].className="r6-field-first";cells[1].className="r6-field-last";
 p.dataset.r6Clause=kind;p.replaceChildren(...cells);
 return cells;
}
export function placeField(box:HTMLElement,p:HTMLElement[],plan:Field,px:number){
 const [a,b]=p;
 const cols=(f:number)=>"minmax(0,"+f+"fr) minmax(0,"+(1-f)+"fr)";
 const single="minmax(0,1fr)";
 box.style.gridTemplateColumns=single;
 box.style.alignItems="start";
 box.style.gap=Math.max(22,Math.min(54,px*.77))+"px";
 if(plan.role==="marked"){
  const label=a.querySelector("strong");
  if(!label||a.children.length!==1)return false;
  // A marked question remains an inline part of the author's paragraph.
  label.style.display="inline";label.style.fontSize=px>65?"1.10em":"1.20em";
  label.style.lineHeight="1.32";label.style.wordBreak="keep-all";
  a.style.textWrap="pretty";label.dataset.r6Whole="question";
  a.style.maxWidth="97%";
  b.style.width="85%";b.style.marginLeft="15%";
  b.style.borderTop="2px solid var(--key)";b.style.paddingTop=".51em";
  return true;
 }
 if(plan.role==="voice"){
  const s=split(b,plan.boundary,plan.role);if(!s)return false;
  const [lead,tail]=s;
  const ratio=gap(lead.textContent||"")/gap(tail.textContent||"");
  const share=Math.min(.47,Math.max(.28,Math.sqrt(ratio)*.94));
  // One complete reported sentence in the second paragraph. Its attribution
  // belongs to the lead. The following story keeps the original voice.
  b.style.display="grid";b.style.gridTemplateColumns=cols(share);
  b.style.gap=Math.min(58,px*1.04)+"px";b.style.alignItems="start";
  b.style.borderTop="2px solid var(--accent)";b.style.paddingTop=".7em";
  lead.style.fontSize=px>60?"1.16em":"1.39em";lead.style.lineHeight="1.25";
  lead.style.minWidth="0";lead.style.wordBreak="keep-all";lead.style.fontWeight="695";
  lead.style.color="var(--key)";lead.style.textWrap="balance";
  tail.style.minWidth="0";tail.style.wordBreak="keep-all";
  // Bind a short, balanced quoted expression to the following marker.
  // Too wide? The ordinary trial and bounds checks still own the decision.
  const address=lead.textContent||"",extent=scopes(address);
  if(extent.length===1&&extent[0].paired&&extent[0].kind==="quote"){
   const {start,end}=extent[0];
   const suffix=/^이?(?:라)?고/u.exec(address.slice(end))?.[0]||"";
   const through=end+suffix.length,phrase=address.slice(start,through);
   if(suffix&&gap(phrase)<=9&&/\s/u.test(phrase)){
    const q=lead.ownerDocument.createElement("span");q.className="r6-tiny-speech";
    q.textContent=phrase;lead.replaceChildren(address.slice(0,start),q,address.slice(through));
   }
  }
  return true;
 }
 for(const [i,q] of p.entries()){
  const cells=split(q,plan.begins[i],"turns");if(!cells)return false;
  q.style.display="grid";q.style.gridTemplateColumns=cols(plan.fraction);q.style.alignItems="start";
  q.style.gap=Math.min(74,px*1.24)+"px";q.style.borderTop="2px solid var(--key)";q.style.paddingTop=".51em";
  for(const c of cells){c.style.wordBreak="keep-all";c.style.minWidth="0"}
  cells[1].style.fontWeight="605";cells[1].style.borderLeft=".059em solid var(--accent)";cells[1].style.paddingLeft=".63em";
 }
 return true;
}
export const clauseStyle=String.raw`
.sheet .r6-tiny-speech{white-space:nowrap}
@media(max-width:1024px) {
 #stage.reading .sheet .area [data-r6-line] p[data-r6-clause]{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:.48em!important}
 #stage.reading .sheet .area .r6-tiny-speech{white-space:normal;word-break:keep-all}
 #stage.reading .sheet .area .r6-field-first,#stage.reading .sheet .area .r6-field-last{overflow-wrap:anywhere;max-width:100%}
 #stage.reading .sheet .area [data-r6-line] strong[data-r6-whole]{font-size:1.2em!important}
}
`;
