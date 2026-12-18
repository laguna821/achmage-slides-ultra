import { makeElement, layoutStyles } from "../../../src/v2/dom";
type PageTrace={checks?:string[];[key:string]:unknown};
/**
 * Final page proof. No change to the search, original paragraphs, their
 * order, or the number of pages. The words are read back from the actual
 * committed surface. This pass only handles unclaimed, complete prose.
 */
import {authorities,junctions,type Term} from "../syntax";
import type {Unit} from "./plan";
import {field,placeField,clauseStyle,type Field} from "./sentence-fields";
import type {Block} from "../../../src/v2/source";
type Role="prose"|"regular"|"parallel"|"counter"|"question"|"echo"|"emphasis"|"aside"|"entry";
type Cue={role:Role;key?:string}|Field;
type Tally={length:number;low:number;high:number;lines:number;height:number;area:number;breaks:number;short:number;rect:DOMRect};
type Profile={shape:string;floor:number;ceiling:number;fill:number;breaks:number;short:number;rows:Tally[]};
const sel=':scope>p,:scope>.asu-passage>p,:scope>.asu-passage.asu-sequence>div>p,:scope>.asu-passages>p,:scope>article.discourse>div>p';
const collect=(a:HTMLElement)=>Array.from(a.querySelectorAll<HTMLElement>(sel));
const canon=(s:string)=>s.normalize("NFC").replace(/\s/gu,"");
const text=(x:HTMLElement)=>x.textContent??"";
function stock(a:HTMLElement){
 if(!a.children.length||a.childElementCount>2)return;
 if(Array.from(a.children).every(e=>e.tagName==="P"))return "direct";
 if(a.childElementCount!==1)return;
 const e=a.firstElementChild!;
 if(e.matches('article.discourse.versus,article.discourse.exception,article.discourse.contrast'))return "discourse";
 if(e.matches(".asu-passage.asu-sequence"))return "sequence";
 if(e.matches(".asu-passages.pair"))return "pair";
 if(e.matches(".asu-passage"))return "single";
}
const selectors=/^(?:JKS|JX|JKO|JKB|JKG|JC)$/u;
const nominal=(w:Term)=>/^(?:NNG|NNP|SL|SH|NOUN|PROPN)$/u.test(w.tag);
// Require whole noun boundaries in BOTH fields. Do not bind a substring
// across a word boundary, an inflection, a quoted passage or a human mark.
function repeated(units:Unit[]){
 const seen=new Set<string>();
 for(const u of units){
  const w=u.terms;
  for(let j=0;j<w.length;j++){
    if(!nominal(w[j]))continue;
    const i=j,lo=w[i].start;
    while(w[j+1]&&nominal(w[j+1])&&w[j+1].start===w[j].end)j++;
    const z=w[j].end;
    if(lo&&!/\s/u.test(u.value[lo-1]))continue;
    const particle=w[j+1];
    if(!particle||!selectors.test(particle.tag)||particle.start!==z)continue;
    const key=u.value.slice(lo,z);
    if(!/^[가-힣]{3,13}$/u.test(key)||key.endsWith("들"))continue;
    if(u.value.split(key).length!==2)continue;
    seen.add(key);
  }
 }
 return seen;
}
const signal=/^(?:한편|그렇지만|그러나|하지만|그런데|그럼에도(?:\s*불구하고)?|반면(?:에)?|반대로|다만|이와\s*달리|이와는\s*달리|그와\s*달리|정작)(?:[\s,，]|$)/u;
const handoff=/^(?:예를\s*들어|예컨대|가령|이렇게|그\s*결과|결국|따라서|그래서|즉|그러므로|다시\s*말해|요컨대|실제로|특히)(?:[\s,，]|$)/u;
function cue(blocks:Block[],ps:HTMLElement[],shape:string,marked?:string):Cue{
 const weak:Cue={role:"prose"};
 if(ps.length!==2||shape==="discourse"||ps.some(e=>(marked===undefined&&e.children.length>0)||canon(text(e)).length<8))return weak;
 const [a,b]=blocks.map(x=>x.semantics?.graph?.units??[]);
 if(!a?.length||!b?.length||[...a,...b].some(x=>!x.value||!x.terms?.length))return weak;
 const scopes=[...a,...b].map(authorities);
 if(scopes.some(g=>g.corrected||g.unbalanced))return weak;
 const [x,y]=ps.map(e=>text(e).trim());
 if(ps.every(e=>text(e)===text(e).trim())&&[a,b].every((units,i)=>canon(units.map(u=>u.value).join(""))===canon([x,y][i]))){
   const plan=field({value:x,units:a},{value:y,units:b},marked);
   if(plan)return plan;
 }
 if(marked!==undefined)return weak;
 if(/[?？]$/u.test(x)&&a.at(-1)&&!a.at(-1)!.voice&&a.length<=3&&!scopes.some(g=>g.reported)&&!/[?？]$/u.test(y)&&canon(x).length<105)return {role:"question"};
 if(signal.test(y)&&!b[0].voice&&b[0].value.startsWith(y.slice(0,Math.min(y.length,5))))return {role:"counter"};
 // Equivalent positioning for independently attested turns. No row is
 // labelled a cause, result, ranking or dependent value of another row.
 const outer=(us:Unit[])=>us.length===1&&!us[0].voice&&!authorities(us[0]).reported&&
   junctions(us[0]).filter(t=>!t.embedded&&t.k==="turn").length===1;
 if(outer(a)&&outer(b))return {role:"parallel"};
 if(scopes.some(g=>g.question||g.bs.some(r=>r.kind==="quote"))||[...a,...b].some(t=>t.voice))return weak;
 if(!scopes.some(g=>g.reported)&&handoff.test(y))return {role:"aside"};
 const l=repeated(a),r=repeated(b);
 const keys=[...l].filter(q=>r.has(q)&&[x,y].every(s=>s.split(q).length===2));
 if(keys.length===1)return {role:"echo",key:keys[0]};
 return weak;
}
function physical(area:HTMLElement,shape:string,current?:HTMLElement[]):Profile|undefined{
 const doc=area.ownerDocument,win=doc.defaultView!,r=doc.createRange(),box=area.getBoundingClientRect();
 const ps=current??collect(area),rows:Tally[]=[];
 if(!ps.length||box.width<1||box.height<1)return;
 for(const p of ps){
  if(!p.checkVisibility?.({visibilityProperty:true,opacityProperty:true}))return;
  const root=p.getBoundingClientRect(),nodes=doc.createTreeWalker(p,4);
  let low=Infinity,high=0,breaks=0;
  const bands:{x:number;x1:number;y:number;letter:number;h:number}[]=[];
  while(nodes.nextNode()){
   const v=nodes.currentNode as Text,s=win.getComputedStyle(v.parentElement!);
   if(!v.data.trim())continue;
   if(s.visibility!=="visible"||s.display==="none"||s.clipPath!=="none")return;
   const em=parseFloat(s.fontSize);if(!Number.isFinite(em)||em<7)return;
   low=Math.min(low,em);high=Math.max(high,em);
   for(const m of v.data.matchAll(/\S+/gu)){
    r.setStart(v,m.index);r.setEnd(v,m.index+m[0].length);
    const rects=Array.from(r.getClientRects()).filter(z=>z.width>0&&z.height>0);
    if(!rects.length)return;
    if(rects.length>1&&rects.some(t=>Math.abs(t.top-rects[0].top)>.5*em))breaks++;
    for(const b of rects){
     if(b.left<box.left-3||b.right>box.right+3||b.top<box.top-3||b.bottom>box.bottom+3||
        b.left<root.left-4||b.right>root.right+4)return;
     const y=(b.top+b.bottom)/2,band=bands.find(t=>Math.abs(y-t.y)<em*.46);
     if(band){band.x=Math.min(band.x,b.left);band.x1=Math.max(band.x1,b.right)}
     else bands.push({x:b.left,x1:b.right,y,letter:em,h:b.height});
    }
   }
  }
  r.selectNodeContents(p);const rect=r.getBoundingClientRect(),end=bands.at(-1);
  if(!end||!rect.width||!rect.height||!isFinite(low))return;
  if(rows.some(t=>Math.min(t.rect.right,rect.right)-Math.max(t.rect.left,rect.left)>2&&Math.min(t.rect.bottom,rect.bottom)-Math.max(t.rect.top,rect.top)>2))return;
  const short=Number(bands.length>1&&end.x1-end.x<end.letter*1.48);
  rows.push({length:canon(text(p)).length,low,high,lines:bands.length,area:bands.reduce((sum,t)=>sum+(t.x1-t.x)*t.h,0),height:rect.height,breaks,short,rect});
 }
 return {shape,rows,floor:Math.min(...rows.map(t=>t.low)),ceiling:Math.max(...rows.map(t=>t.high)),
   fill:rows.reduce((s,t)=>s+t.area,0)/(box.width*box.height),short:rows.reduce((s,t)=>s+t.short,0),breaks:rows.reduce((s,t)=>s+t.breaks,0)};
}
function mark(p:HTMLElement,key:string){
 const node=p.firstChild;if(!node||node.nodeType!==3||p.childNodes.length!==1)return false;
 const value=node.nodeValue??"",i=value.indexOf(key),suffix=/^[가-힣]*/u.exec(value.slice(i+key.length))?.[0]??"";
 if(i<0||suffix.length>4)return false;
 // One indivisible printed word, no duplicate, no annotation in the source.
 const r=p.ownerDocument.createRange();r.setStart(node,i);r.setEnd(node,i+key.length+suffix.length);
 const chip=makeElement(p.ownerDocument,"span");chip.className="r6-repeated";r.surroundContents(chip);return true;
}
function spread(copy:HTMLElement,shape:string,name:Cue,ps:HTMLElement[],rate:number,width:number){
 const d=copy.ownerDocument,a=copy.firstElementChild as HTMLElement;
 if(name.role==="prose"||ps.length!==2)return;
 const [first,last]=ps;
 const total=canon(text(copy)).length;
 const make=shape==="direct";
 let box=a;
 if(make){
  box=makeElement(d,"div");box.className="asu-passage asu-sequence";
  for(const p of ps){const cell=makeElement(d,"div");cell.append(p);box.append(cell)}
  copy.replaceChildren(box);
 }
 box.dataset.r6Line=name.role;
 const lens=ps.map(e=>canon(text(e)).length);
 const ratio=Math.max(.33,Math.min(.65,Math.sqrt(lens[0])/(Math.sqrt(lens[0])+Math.sqrt(lens[1]))));
 const across=name.role==="parallel"||name.role==="counter"&&total<234||name.role==="question"&&lens[0]>=20&&lens[1]<210;
 layoutStyles(box,{"display":"grid","align-items":"center","margin":"0","width":"100%","grid-template-columns":across?"minmax(0,"+ratio+"fr) minmax(0,"+(1-ratio)+"fr)":"minmax(0,1fr)","gap":(across?Math.min(85,width*.049):Math.max(20,Math.min(53,rate*.54)))+"px"});
 for(const p of ps){
   layoutStyles(p,{"margin":"0","min-width":"0","border":"0","background":"none","padding":"0","border-radius":"0"});
 }
 if(name.role==="voice"||name.role==="marked"||name.role==="turns")return placeField(box,ps,name,rate);
 if(name.role==="echo"&&name.key){
   if(!mark(first,name.key)||!mark(last,name.key))return false;
   layoutStyles(first,{"width":"90%"});layoutStyles(last,{"margin-left":"8%","border-top":"2px solid var(--key)","padding-top":".48em"});
 }else if(across){
   if(name.role==="parallel"){
     for(const p of ps){layoutStyles(p,{"border-top":".073em solid var(--accent)","padding-top":".52em"})}
     layoutStyles(box,{"align-items":"start"});
   }else{
     layoutStyles(last,{"border-left":".09em solid var(--accent)","padding-left":".72em"});
     const target=name.role==="question"?first:last;
     layoutStyles(target,{"font-weight":"650","color":"var(--key)"});
   }
 }else{
   layoutStyles(last,{"border-top":".061em solid var(--accent)","padding-top":".5em"});
   if(name.role==="counter")layoutStyles(last,{"font-weight":"610"});
 }
 return true;
}
function sound(before:Profile,after:Profile,aim:number){
 if(after.rows.length!==before.rows.length||after.floor<before.floor-.2||after.ceiling>118||after.fill>Math.max(before.fill,.77)||
    after.breaks>before.breaks||after.short>before.short||after.fill+.015<before.fill)return false;
 return after.rows.every((t,i)=>{
  const p=before.rows[i];
  return t.low>=p.low-.2&&t.high+.3>=p.high&&t.length===p.length&&
    t.lines<=Math.max(10,p.lines+4)&&t.height<1030&&t.short<=p.short;
 });
}
function goal(p:Profile,a:HTMLElement,count:number){
 const b=a.getBoundingClientRect(),chars=p.rows.reduce((n,x)=>n+x.length,0);
 const spacing=p.shape==="discourse"?.26:p.shape==="pair"?.28:.315;
 const estimate=Math.sqrt(b.width*b.height*spacing/Math.max(chars,1));
 const target=chars<45?95:chars<=110?80:chars<215?65:chars<350?53:45;
 if(p.fill>=.405||chars>445||chars<3)return p.floor;
 const topAllowed=p.shape==="discourse"?Math.min(target,55):target;
 const room=estimate*(count>2?.95:1);
 return Math.max(p.floor,Math.min(topAllowed,Math.floor(room),Math.floor(102*p.floor/p.ceiling)));
}
const summary=(v:Profile)=>({min:Math.round(v.floor*10)/10,max:Math.round(v.ceiling*10)/10,area:+v.fill.toFixed(3),lines:v.rows.map(t=>t.lines),breaks:v.breaks,short:v.short});
export function finishProse(area:HTMLElement,html:string,blocks:Block[],limit:number,trial:(s:string)=>boolean,valid:()=>boolean,trace:PageTrace|undefined){
 const shape=stock(area);if(!shape||!limit||limit<0)return;
 const ps=collect(area),visible=text(area),size=canon(visible).length;
 if(!ps.length||ps.length!==blocks.length||ps.length>4||size<3||size>540||!/[가-힣]/u.test(visible)||canon(ps.map(text).join(""))!==canon(visible))return;
 // Only unedited, intact, purely textual stock paragraphs; no import,
 // clone, clipping or rebinding of any semantically locked object.
 const bold=Array.from(area.querySelectorAll("strong"));
 const marked=bold.length===1&&ps.length===2&&ps[0].lastElementChild===bold[0]&&ps[0].children.length===1&&
  !ps[1].children.length&&!bold[0].attributes.length&&!bold[0].children.length&&/[?？]$/u.test(text(bold[0]))&&
  text(ps[0]).endsWith(text(bold[0]))?text(bold[0]):undefined;
 if(bold.length&&marked===undefined)return;
 if(area.querySelector("a,em,b,i,u,mark,code,pre,sub,sup,br,svg,img,video,canvas,iframe,math,table,figure,blockquote,hr,ul,ol,.r6,.asu-prose-view,[data-figure],[data-variant],[data-viz],[contenteditable=true],[data-font-lock],[style*='position: absolute']"))return;
 for(const [j,b] of blocks.entries()){
   if(b.kind!=="flow"||!b.html||!/^<p(?:\s|>)/u.test(b.html)||b.semantics?.graph?.callout)return;
   const original=new DOMParser().parseFromString(b.html,"text/html").body;
   if(marked!==undefined&&j===0&&(original.querySelectorAll("strong").length!==1||
     original.querySelector("strong")?.textContent!==marked))return;
   if(original.childElementCount!==1||original.firstElementChild?.tagName!=="P"||
     canon(original.textContent??"")!==canon(text(ps[j])))return;
 }
 const pre=physical(area,shape);if(!pre||pre.floor<10||pre.ceiling>106)return;
 const meta=cue(blocks,ps,shape,marked);
 if(marked!==undefined&&field({value:text(ps[0]),units:blocks[0].semantics?.graph?.units??[]},
    {value:text(ps[1]),units:blocks[1].semantics?.graph?.units??[]},marked)?.role!=="marked")return;
 const intended=goal(pre,area,ps.length);
 if(trace){trace.extent=shape;trace.before=summary(pre);trace.cue=meta.role;trace.intended=intended}
 const rise=intended-pre.floor;
 if(rise<3&&meta.role==="prose")return;
 const immutable=area.cloneNode(true) as HTMLElement;
 const before=ps.map(e=>parseFloat(area.ownerDocument.defaultView!.getComputedStyle(e).fontSize));
 const w=area.getBoundingClientRect().width;
 const budget=Math.min(5,limit);
 const trials:{target:number;name:Cue}[]=[];
 const lower=pre.floor;
 function offer(target:number,name:Cue){
  if(target<lower||target<=lower+2&&name.role==="prose")return;
  if(trials.some(t=>t.target===target&&t.name.role===name.role))return;
  trials.push({target,name});
 }
 const base:Cue={role:"prose"};
 offer(intended,meta);
 if(rise>6)offer(Math.round(pre.floor+.76*rise),meta);
 if(rise>8&&meta.role!=="prose")offer(intended,base);
 if(rise>3)offer(Math.round(pre.floor+.54*rise),meta);
 if(meta.role!=="prose"&&pre.floor>=28)offer(pre.floor,meta);
 if(rise>10)offer(Math.round(pre.floor+.34*rise),base);
 let n=0;const problems:string[]=[];
 for(const {target,name} of trials.slice(0,budget)){
  const copy=immutable.cloneNode(true) as HTMLElement,raw=collect(copy);
  if(name.role!=="prose"&&spread(copy,shape,name,raw,target,w)===false)continue;
  const multiplier=target/pre.floor;
  for(const [i,p] of raw.entries()){
   if(multiplier>1.01){
    const px=Math.ceil(before[i]*multiplier);
    layoutStyles(p,{"font-size":px+"px","line-height":target>58?"1.34":"1.42","letter-spacing":target>58?"-.033em":"-.021em","word-break":"keep-all","overflow-wrap":"anywhere","text-wrap":canon(text(p)).length<=78?"balance":"pretty"});
    if(shape==="direct"&&name.role==="prose")layoutStyles(p,{"margin-block":ps.length===1?"0":".24em"});
    p.dataset.r6Body=shape;
   }
  }
  paragraphs(copy).forEach(markInterval);
  const next=copy.innerHTML;
  n++;
  if(!trial(next)){problems.push("bounds");continue}
  if(canon(text(area))!==canon(visible)||ps.some((p,i)=>text(raw[i])!==text(p))||
    marked!==undefined&&(area.querySelectorAll("strong").length!==1||area.querySelector("strong")?.textContent!==marked)){problems.push("order");continue}
  const fresh=physical(area,stock(area)??shape);
  if(!fresh||!sound(pre,fresh,target)){problems.push("ink");continue}
  if(!valid()){problems.push("intent");continue}
  if(trace){trace.after=summary(fresh);trace.treatment=name.role;trace.tries=n;trace.problems=problems}
  return {html:next,measured:n,changed:true};
 }
 if(trace){trace.tries=n;trace.problems=problems}
 if(n&&!trial(html))throw Error("original prose surface could not be restored");
 return {html,measured:n,changed:false};
}
// Guide the eye along an explicitly named "from … to …" phrase. Keep
// the two printed units, owner, particles and predicate in the sentence.
// This is an inline reading aid. It supplies no direction, scale or fact.
export function namedInterval(before:string,left:string,between:string,right:string,after:string){
 const unit=(value:string)=>/^(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*(?:[십백천만억조]+\s*)?(원|달러|유로|엔|명|건|개|대|시간|분|초|개월|년|톤|km|kg|m|점|%|퍼센트)$/u.exec(value.trim())?.[1];
 const u=unit(left);
 if(!u||u!==unit(right)||between.trim()!=="에서"||!/^(?:으로|로)(?:\s|$)/u.test(after.trimStart()))return false;
 const lead=before.split(/[.!?。！？\n]/u).at(-1)??"";
 const tail=after.split(/[.。!\n]/u)[0];
 if(!/[가-힣a-zA-Z][가-힣a-zA-Z· ]{0,26}['’”」"]?(?:은|는|이|가)\s*$/u.test(lead))return false;
 return !/(?:[?？]|(?:거짓|가정|정정|철회|아니|않|오류|반박|취소|부인|부정|만약|바뀐다면)|(?:수|지도)\s*(?:있|없)|(?:^|\s)(?:안|못)\s)/u.test(lead+tail);
}
function markInterval(p:HTMLElement){
 const spans=p.querySelectorAll<HTMLElement>(":scope > .v4-quantity");
 if(spans.length!==2||p.querySelectorAll(".v4-quantity").length!==2)return;
 const a=spans[0],b=spans[1];
 if(a.nextSibling?.nodeType!==3||a.nextSibling.nextSibling!==b||a.previousSibling?.nodeType!==3||b.nextSibling?.nodeType!==3)return;
 if(namedInterval(a.previousSibling.textContent??"",text(a),a.nextSibling.textContent??"",text(b),b.nextSibling.textContent??""))
   p.dataset.r6Interval="phrase";
}
export const pageStyle=clauseStyle+`
.sheet .area p[data-r6-interval="phrase"]>.v4-quantity{
 text-decoration:underline;text-decoration-color:var(--accent);text-decoration-thickness:.085em;text-underline-offset:.13em;
 box-shadow:inset 0 -.34em color-mix(in srgb,var(--accent) 19%,transparent);
}
.sheet .r6-repeated{color:inherit;font-weight:inherit;word-break:keep-all;text-decoration:underline;text-decoration-color:var(--accent);text-decoration-thickness:.064em;text-underline-offset:.12em}
.sheet [data-r6-line] .r6-repeated{box-decoration-break:clone;-webkit-box-decoration-break:clone}
@media(max-width:1024px){
 #stage.reading .sheet .area p[data-r6-whole]{font-size:calc(clamp(18px,4.25vw,25px)*min(1.35,var(--r6-read-ratio,1)))!important;line-height:1.5!important;letter-spacing:-.018em!important}
 #stage.reading .sheet .area [data-r6-line] p, #stage.reading .sheet .area [data-r6-body]{font-size:clamp(18px,4.25vw,25px)!important;line-height:1.5!important;letter-spacing:-.018em!important}
 #stage.reading .sheet .area [data-r6-line]{display:grid!important;grid-template-columns:minmax(0,1fr)!important;gap:1em!important;align-items:start!important}
 #stage.reading .sheet .area [data-r6-line] p{width:100%!important;margin-left:0!important;max-width:100%!important}
 #stage.reading .sheet .area [data-r6-line] .r6-field-first{font-size:1.12em!important}
 #stage.reading .sheet .area [data-r6-line] .r6-repeated{white-space:normal;overflow-wrap:anywhere}
}
`;

/**
 * Function of the display, not of the creator of the outer container.
 * A complete, safe, purely textual paragraph can be inside a specialised
 * layout. Preserve the source, analytic role, order and inline emphasis.
 * No new display type or substitute wording is produced here.
 */
const rejectBody='a,img,video,audio,pre,code,svg,math,canvas,iframe,script,style,table,figure,blockquote,hr,ul,ol,li,h1,h2,h3,h4,h5,h6,.headline,.asu-callout,.lead,[data-font-lock],[data-r6-body],[data-r6-line],[data-r6-whole],[data-prose-view],[data-variant],[data-viz],[data-figure],.asu-prose-view,.asu-relation,[contenteditable=true],[style*="position: absolute"],[style*="position:absolute"]';
function paragraphs(a:HTMLElement){return Array.from(a.querySelectorAll<HTMLElement>("p"))}
function canProve(a:HTMLElement,ps:HTMLElement[],blocks:Block[]){
 if(!ps.length||ps.length>6||blocks.length!==ps.length||a.querySelector(rejectBody))return false;
 if(canon(text(a))!==canon(ps.map(text).join("")))return false;
 for(const [j,p] of ps.entries()){
  const b=blocks[j];
  if(b.kind!=="flow"||!b.html||b.semantics?.graph?.callout||!/^<p(?:\s|>)/u.test(b.html))return false;
  const tpl=new DOMParser().parseFromString(b.html,"text/html").body;
  if(tpl.childElementCount!==1||tpl.querySelector(rejectBody))return false;
  if(!canon(text(p))||canon(text(p))!==canon(tpl.textContent??""))return false;
  if(Array.from(p.querySelectorAll("*")).some(t=>!['BR','STRONG','EM','MARK','S','DEL','SPAN','B','I','U','SMALL'].includes(t.tagName)))return false;
  // A source line break is as binding as the emphasis that surrounds it.
  if(tpl.querySelectorAll("br").length!==p.querySelectorAll("br").length)return false;
 }
 return true;
}
function typeSignature(ps:HTMLElement[]){
 const d=ps[0].ownerDocument,w=d.defaultView!;
 return ps.flatMap((p,i)=>{
  const walk=d.createTreeWalker(p,4),data:{i:number;ink:string;px:number;color:string;weight:string}[]=[];
  for(let q=walk.nextNode();q;q=walk.nextNode()){
   const ink=canon(q.textContent??"");if(!ink||!q.parentElement)continue;
   const css=w.getComputedStyle(q.parentElement);
   data.push({i,ink,px:parseFloat(css.fontSize),color:css.color,weight:css.fontWeight});
  }
  return data;
 });
}
// Preserve the relation among paragraph boxes. A two-column reading
// sequence must not be converted to a vertical list by a CSS breakpoint.
function axes(ps:HTMLElement[]){
 const bb=ps.map(p=>p.getBoundingClientRect());
 const out:string[]=[];
 for(let i=0;i<bb.length;i++)for(let j=i+1;j<bb.length;j++){
  const a=bb[i],b=bb[j];
  if(a.right<=b.left+2)out.push("next");
  else if(a.bottom<=b.top+2)out.push("below");
  else return;
 }
 return out.join(".");
}
export function finishWhole(area:HTMLElement,html:string,blocks:Block[],limit:number,trial:(s:string)=>boolean,valid:()=>boolean,trace:PageTrace|undefined){
 const initial=paragraphs(area);
 if(!canProve(area,initial,blocks)){if(trace)trace.reason="source";return}
 const order=axes(initial),profile=physical(area,"article",initial);
 if(!profile||order===undefined||!isFinite(profile.floor)||profile.floor<10||profile.ceiling>102){if(trace)trace.reason="geometry";return}
 const intended=goal(profile,area,initial.length);
 if(trace){trace.before=summary(profile);trace.intended=intended;trace.groups=initial.length}
 if(intended-profile.floor<3)return;
 const w=area.ownerDocument.defaultView!,reference=typeSignature(initial),pSizes=initial.map(p=>parseFloat(w.getComputedStyle(p).fontSize));
 const saved=area.cloneNode(true) as HTMLElement;
 const authored=initial.map(p=>p.innerHTML);
 const rise=intended-profile.floor,attempts=new Set([1,.78,.55,.34].map(t=>Math.round(profile.floor+rise*t)));
 const log=(s:string)=>trace?.checks?.push(s);
 let measured=0;
 for(const aim of attempts){
   if(measured>=Math.min(limit,4)||aim<profile.floor+3)break;
   const factor=aim/profile.floor;
   const next=saved.cloneNode(true) as HTMLElement;
   for(const [i,p] of paragraphs(next).entries()){
    layoutStyles(p,{"font-size":(Math.round(pSizes[i]*factor*10)/10)+"px","word-break":"keep-all","overflow-wrap":"anywhere"});
    p.style.setProperty("--r6-read-ratio",String(Math.round(1000*pSizes[i]/profile.floor)/1000));
    p.setAttribute("data-r6-whole","prose");
    markInterval(p);
   }
   const raw=next.innerHTML;
   measured++;
   if(!trial(raw)){log("space");continue}
   const curr=paragraphs(area);
   if(curr.length!==authored.length||curr.some((p,j)=>p.innerHTML!==authored[j])||order!==axes(curr)){log("content-or-order");continue}
   const after=physical(area,"article",curr);
   if(!after||after.breaks>profile.breaks||after.short>profile.short||after.ceiling>105||after.floor<profile.floor+2||after.fill<profile.fill+.01){
     log("ink");continue;
   }
   const nextType=typeSignature(curr);
   if(nextType.length!==reference.length||nextType.some((u,i)=>{
     const t=reference[i];return t.ink!==u.ink||u.i!==t.i||t.color!==u.color||t.weight!==u.weight||Math.abs(u.px-t.px*factor)>.8;
   })){log("hierarchy");continue}
   if(!valid()){log("review");continue}
   if(trace){trace.after=summary(after);trace.ratio=factor;trace.kept=true}
   return {html:raw,measured};
 }
 if(measured&&!trial(html))throw Error("original paragraph layout lost");
 return {html,measured};
}
