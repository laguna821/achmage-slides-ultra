import type {ProseChoice} from "../proseViews";
import type {Choice} from "../../document/planner";
import {readingOf} from "../relations";
/** Layout compiler. It can only render slices of the original passage. */
import {type Part,type Plan,type Paragraph,type Reading} from "./plan";
import {junctions} from "../syntax";
import {compositionCss as originalStyle} from "./visual";
import {independentClose} from "./order";
import {rhythmStyle,enlarge,measureInk} from "./rhythm";
import {paragraphStyle} from "./paragraph-css";
import {editionStyle} from "./edition-css";
import {arrangement,sliceOriginal} from "./edition";
import {pageStyle} from "./page";
import {adjacent} from "./companions";
import {arrangeWords} from "./wording";
import {compositionStyle} from "./composition-css";
import {inseparable,envelopes,displayWindow,companionStyle} from "./context";
export const compositionCss=originalStyle+editionStyle+paragraphStyle+rhythmStyle+companionStyle+compositionStyle+pageStyle;
type Fragment=(raw:string,marks:Paragraph["marks"],a:number,b:number)=>string|undefined;
type Bounds={width:number;height:number;density:string};
const length=(x:string)=>x.replace(/\s/gu,"").length;
const clamp=(lo:number,x:number,hi:number)=>Math.min(hi,Math.max(lo,x));
const share=(a:number,b:number)=>Math.round(100*clamp(.34,Math.pow(Math.max(1,a),.63)/(Math.pow(Math.max(1,a),.63)+Math.pow(Math.max(1,b),.63)),.58));
const direct=new Set(["pairs","subjects","limits","between","turn","exception","questions","coda","modifiers","pivot","relay","range","listed","parallels","examples","reported","amounts","actions","activities"]);
function strength(p:Plan){
 if(p.kind==="activities")return 134;
 if(p.kind==="amounts"||p.kind==="actions")return 138;
 if(p.kind==="parallels"||p.kind==="examples"||p.kind==="reported")return 137;
 if(p.kind==="pairs"||p.kind==="relay"||p.kind==="coda")return 138;
 if(p.kind==="listed"||p.kind==="modifiers"||p.kind==="range")return 134;
 if(p.kind==="pivot")return 126;
 if(p.kind==="questions")return 135;
 if(p.kind==="between"||p.kind==="limits")return 132;
 if(p.kind==="subjects")return 126;
 if(p.kind==="turn"||p.kind==="exception")return 121;
 return p.kind==="keyline"?105:p.kind==="lineup"?104:98;
}
function projection(p:Paragraph,s:Plan,frag:Fragment){
 const plain=false;
 const source=(x:Part)=>p.raw.slice(x.start,x.end);
 const lens=s.parts.map(x=>length(source(x)));
 const index=(r:string)=>s.parts.findIndex(x=>x.role===r);
 const count=(r:string)=>s.parts.reduce((n,x,i)=>n+(x.role===r?lens[i]:0),0);
 const longest=Math.max(...lens),sum=lens.reduce((a,b)=>a+b,0);
 const rows=s.parts.filter(x=>x.row);
 const rowCount=new Set(rows.map(x=>x.row)).size;
 const isPair=s.kind==="pairs"||s.kind==="subjects";
 const content=(x:Part,i:number)=>{
  const f=sliceOriginal(p,x,frag);if(!f)return;
  const attrs=' data-prose-part="'+x.role+'" data-source-block="'+p.block+'" data-source-start="'+(p.offset+x.start)+'" data-source-end="'+(p.offset+x.end)+'"'+(x.row?' data-association="'+x.row+'"':'');
  let child=f;
  if(x.role==="query")child=f.replace(/([?？])(\s*)$/u,'<span class="r6-qend">$1</span>$2');
  const size=lens[i]<25?' short':lens[i]>=85?' long':'';
  return '<div class="r6-run '+(x.role==="item"?"enumerand":x.role)+size+'"'+attrs+'>'+child+'</div>';
 };
 const cells=s.parts.map(content);
 if(cells.some(x=>!x))return;
 let left=50,body="",attrs="";
 function range(a:number,b?:number){return cells.slice(a,b).join("")}
 function group(tag:string,html:string){return '<div class="'+tag+'">'+html+'</div>'}
 if(s.kind==="continuous"){
  if(cells.length!==1)return;
  body=range(0);
 }else if(isPair){
  const a=index("key"),b=s.parts.findLastIndex(x=>x.role==="value");
  left=share(count("key"),count("value"));
  let records="";
  for(let j=a;j<=b;j+=2){
   if(s.parts[j]?.role!=="key"||s.parts[j+1]?.role!=="value"||s.parts[j].row!==s.parts[j+1].row)return;
   const row=s.parts[j].row;
   const tie='<span class="r6-tie" aria-hidden="true"><i></i></span>';
   records+='<div class="r6-record" data-read-row="'+row+'">'+cells[j]+tie+cells[j+1]+'</div>';
  }
  body=(a?group('r6-header',range(0,a)):"")+group("r6-matrix",records)+range(b+1);
 }else if(s.kind==="questions"){
  const k=index("query");if(k<0)return;
  left=clamp(30,Math.round(share(count("stem"),count("query"))*1.1),45);
  const stemCell=k?group("r6-premise",range(0,k)):"";
  body=stemCell+group("r6-queries",range(k));
  if(k)attrs+=' data-lead="yes"';
 }else if(s.kind==="between"||s.kind==="limits"||s.kind==="turn"||s.kind==="exception"){
  const k=index("before");if(k<0||s.parts[k+1]?.role!=="after")return;
  left=share(lens[k],lens[k+1]);
  const joint=s.kind==="limits"?"r6-axis":s.kind==="between"?"r6-link":"r6-spine";
  const link='<span aria-hidden="true" class="r6-mid '+joint+'"><i></i></span>';
  body=range(0,k)+group("r6-sides",cells[k]+link+cells[k+1])+range(k+2);
  if(sum-lens[k]-lens[k+1]>sum*.48)attrs+=' data-outer="long"';
 }else if(s.kind==="keyline"){
  const a=index("crest"),before=a===0;
  left=before?clamp(28,share(lens[0],lens[1]),43):clamp(57,share(lens[0],lens[1]),72);
  attrs+=' data-head="'+(before?"start":"end")+'"';
  body=group("r6-two",range(0));
 }else if(s.kind==="columns"){
  left=share(lens[0],lens[1]);body=group("r6-two",range(0));
 }else if(s.kind==="lineup"){
  const a=index("line"),b=s.parts.findLastIndex(x=>x.role==="line");
  body=range(0,a)+group("r6-lines",range(a,b+1))+range(b+1);
 }else{
  const design=arrangement(s,cells as string[],lens);
  if(!design)return;
  ({body,left,attrs}=design);
 }
 return {body,left,rowCount,longest,sum,attrs,plain};
}
function candidate(reading:Reading,s:Plan,base:number,frag:Fragment,dim:Bounds):ProseChoice|undefined{
 const {p}=reading;
 const v=projection(p,s,frag);if(!v)return;
 const {left,rowCount,sum,body,attrs,plain}=v;
 // A connective licenses a turn. Unless independently signalled it
 // says nothing about whether that line outranks the whole remainder.
 const middle=s.parts.find(t=>t.role==="crest");
 const neutral=s.kind==="pivot"&&!!middle&&s.parts.some(t=>t.role==="tail")&&
   !p.marks.some(t=>t.start>=middle.start&&t.end<=middle.end&&t.end-t.start>3);
 const floor=Math.max(base,28);
 const preferred=Math.round(Math.sqrt(dim.width*dim.height/Math.max(1,sum)/2.95));
 const size=clamp(floor,preferred,sum<60?84:sum<130?68:57);
 const classes="asu-relation asu-prose-view r6 r6-"+s.kind+(plain?" r6-plain":"")+(neutral?" r6-hinge-only":"")+" r6-words"+(s.kind==="amounts"?" r6-measured":"");
 const weight=s.kind==="amounts"?Math.max(57,left):left;
 const style='font-size:'+size+'px;--r6-l:'+weight+'fr;--r6-r:'+(100-weight)+'fr;--r6-num:'+rowCount;
 const sync=' data-r6-sync="together"';
 const html='<div class="'+classes+'"'+sync+' data-prose-view="'+s.kind+'" data-r6-source="'+s.source+'" data-r6-grant="'+s.marks+'"'+attrs+' style="'+style+'">'+body+'</div>';
 const proof={kind:s.kind,spans:s.parts.map(x=>({...x,start:p.offset+x.start,end:p.offset+x.end}))};
 // Equal source-preserving surfaces enter the normal page and spread search.
 // A punctuation-only grouping earns no semantic credit for the number of parts.
 const grant=direct.has(s.kind);
 const cost=grant?0:48;
 return {start:p.block,end:p.block+1,shape:"prose-r6-"+s.kind,benefit:strength(s),cost,proof,html,
  originalInk:p.units.map(u=>u.value).join(""),composition:{offset:p.offset,rule:s.rule,kind:s.kind,marks:s.marks,source:s.source,floor,size,ceiling:sum<60?96:sum<130?82:sum<260?68:55,plain,independent:independentClose(p,s),grouped:true}};
}
function unsafeEnumeration(p:Paragraph,c:ProseChoice){
 if(c?.proof?.kind!=="sequence"||c?.proof?.order!=="source")return false;
 // A dependent predicate ending is not a third complete coordinate.
 const steps=c.proof.spans.filter(s=>s.role==="step");
 return p.units.some(u=>junctions(u).some(e=>e.k==="means"&&steps.some(x=>u.roots[e.next]+p.offset===x.start)));
}
export function composeRelations(ps:(Paragraph|undefined)[],old:ProseChoice[][],base:number,frag:Fragment,bounds?:Bounds,fences?:ReadonlySet<number>){
 // Prose sequences certified by the original compiler already have a
 // reading order. Only their reveal is changed, after the source proof.
 // No user-authored shape, SVG or input document is traversed here.
 {
  old=old.map(row=>row.map(c=>c.proof?.kind==="sequence"&&c.html?.includes('data-prose-view="sequence"')
   ?{...c,html:c.html.replace('data-prose-view="sequence"','data-prose-view="sequence" data-r6-whole-sequence="true"')}
   :c));
 }
 const dim=bounds??{width:1776,height:960,density:"adaptive"};
 
 const rows=ps.map((p,i)=>{
  if(!p)return old[i];
  const prev=old[i].filter(c=>!unsafeEnumeration(p,c));
  if(inseparable(p))return prev;
  const r=readingOf(p);
  // A local alignment must not compete against the author's explicit
  // closure as if both described the whole passage.
  const closure=r.plans.find(s=>s.kind==="coda");
  const scoped=r.plans.find(s=>s.kind==="relay"||s.kind==="modifiers");
  const nested=r.plans.filter(s=>s.kind==="parallels"||s.kind==="examples"||s.kind==="reported"||s.kind==="amounts"||s.kind==="actions"||s.kind==="activities");
  // An explicit authored close stays eligible if the denser table cannot fit.
  const editorial=r.plans.filter(x=>x.source==="form");
  const semantic=nested.length?nested:scoped?[scoped]:r.plans.filter(x=>x.source==="syntax");
  const policies=[...new Set([...(closure?[closure]:[]),...semantic,...editorial])];
  const extra=policies.map(s=>candidate(r,s,base,frag,dim)).filter(c=>c!==undefined);
  return [...prev,...extra];
 });
 {
  const reserved=new Set<number>();
  old.forEach(v=>v.forEach(c=>{for(let j=c.start;j<c.end;j++)reserved.add(j)}));
  for(const span of envelopes(ps,fences??new Set<number>(),reserved)){
   const choice=displayWindow(span,ps,base,dim,frag);
   if(!choice)continue;
   rows[span.first].unshift(choice);
  }
  adjacent(rows,ps,reserved,fences??new Set<number>(),frag,undefined);
 }
 return rows;
}
/** Binary search the actual slide area. A failed fit loses its place
 * without changing the source, lowering the floor, or shrinking a neighbour. */
export function trialSize(c:Choice,probe:(html:string,index:number)=>number|undefined,i:number,trace:Record<string,unknown>|undefined,area?:HTMLElement){
 if(!c.composition)return probe(c.html,i);
 const {size,floor}=c.composition,original=c.html;
 let lo=floor,hi=size,fit=0,seen:number|undefined,attempts=0;
 const template=(n:number)=>original.replace(/font-size:\d+px;/u,"font-size:"+n+"px;");
 const tryAt=(n:number)=>{attempts++;return probe(template(n),i)};
 let x=tryAt(hi);
 if(x!==undefined&&Number.isFinite(x)){fit=hi;seen=x}
 else{
  // The floor is the safe fallback. Reserve the last probe for restoring
  // the last successful DOM, never leave a failed size in the live area.
  hi--;
  if(lo<=hi){
   const minimum=tryAt(lo);
   if(minimum===undefined||!Number.isFinite(minimum))return;
   fit=lo++;seen=minimum;
  }
  while(lo<=hi&&attempts<4){
   const mid=(lo+hi)>>1;const m=tryAt(mid);
   if(m!==undefined&&Number.isFinite(m)){seen=m;fit=mid;lo=mid+1}
   else hi=mid-1;
  }
  if(fit&&attempts>2)seen=tryAt(fit);
 }
 if(area&&fit&&seen!==undefined){
  const upgrade=attempts===1&&enlarge(area,tryAt,fit,seen,c.composition.ceiling);
  if(upgrade){if(trace)trace.was=fit;fit=upgrade.size;seen=upgrade.fill}
  c.composition.ink=measureInk(area);
 }
 if(trace){trace.measuredSize=fit;trace.steps=attempts}
 if(!fit||seen===undefined)return;
 c.html=template(fit);
 if(area){
   const fix=arrangeWords(area,c.html,v=>probe(v,i),trace);
   if(fix?.failed)return;
   if(fix){c.html=fix.html;seen=fix.fill;c.composition.ink=measureInk(area)}
 }
 return seen;
}
