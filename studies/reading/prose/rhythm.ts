import type {Choice,Edge} from "../../document/planner";
import type {PassageProof} from "../proseViews";
export type MeasuredEdge=Edge & {
  proof?:PassageProof; originalInk?:string; foot?:string; aligned?:boolean; focusLoss?:number;
};
/** Presentation variants may only fill unused probe slots. The source,
 * proof, reading roles, page extent and ordinary layout costs are fixed.
 * A repeated shape is never evidence for a different semantic assertion. */
export type Ink={floor:number;orphans:number;longest:number;h:number;coverage:number};
export function measureInk(area:HTMLElement):Ink|undefined{
 const x=area.querySelector<HTMLElement>('.r6');if(!x)return;
 const range=area.ownerDocument.createRange(),win=area.ownerDocument.defaultView!;
 let low=Infinity,orphans=0,longest=0,height=0,ink=0;
 for(const e of Array.from(x.querySelectorAll<HTMLElement>("[data-prose-part]"))){
  const em=parseFloat(win.getComputedStyle(e).fontSize);
  if(!Number.isFinite(em)||em<16)return;
  range.selectNodeContents(e);low=Math.min(low,em);
  const r=range.getBoundingClientRect();if(!r.width||!r.height)return;
  const lines:{x:number;right:number;y:number}[]=[];
  for(const t of Array.from(range.getClientRects())){
    if(t.width<.5||t.height<.5)continue;
    const y=t.top+t.height/2;
    const q=lines.find(v=>Math.abs(v.y-y)<em*.43);
    if(q){q.x=Math.min(q.x,t.left);q.right=Math.max(q.right,t.right)}
    else lines.push({x:t.left,right:t.right,y});
  }
  lines.sort((a,b)=>a.y-b.y);
  const end=lines.at(-1);
  if(!end)return;
  if(lines.length>1&&end.right-end.x<em*1.55)orphans++;
  longest=Math.max(longest,lines.length);
  height=Math.max(height,r.height);
  ink+=lines.reduce((n,q)=>n+em*(q.right-q.x),0);
 }
 const b=area.getBoundingClientRect();
 if(!isFinite(low)||b.width*b.height<=0)return;
 return {floor:Math.round(10*low)/10,orphans,longest,h:Math.round(height),coverage:Math.round(ink*1000/(b.width*b.height))};
}
export function enlarge(area:HTMLElement,probe:(n:number)=>number|undefined,fit:number,fill:number,ceiling:number){
 const pre=measureInk(area);
 if(!pre||fill>=.485||fill<.04||fit>=ceiling)return;
 const cap=Math.min(ceiling,Math.floor(fit*1.22),Math.round(fit*Math.sqrt(.465/fill)));
 if(cap<=fit+2)return;
 // Keep the first accepted setting if there is no larger, legible trial.
 // Never use a probe failure as permission to shrink any other part.
 for(const n of new Set([cap,Math.floor((cap+fit)/2)])){
   if(n<=fit+2)continue;
   const x=probe(n);
   if(x===undefined||!Number.isFinite(x)||x<=fill||x>.70)continue;
   const p=measureInk(area);
   if(!p||p.floor<pre.floor||p.orphans>pre.orphans||p.longest>pre.longest+2||p.coverage<pre.coverage)continue;
   return {size:n,fill:x};
 }
 probe(fit);
}
function alternative<T extends Choice & {proof?:PassageProof}>(c:T){
 const t=c.composition;
 if(!t||t.plain||!c.html||c.retained||c.figure||c.extent||c.claims?.length)return;
 const how:"along"|"over"|"under"|""=t.kind==="lineup"&&t.rule==="even-sentences"?"along":
   t.kind==="keyline"?"over":t.kind==="questions"&&c.html.includes('data-lead="yes"')?"over":
   t.kind==="columns"?"under":t.kind==="reported"&&c.html.includes('data-treatment="aside"')?"over":
   t.kind==="pivot"&&c.html.includes('data-treatment="side"')?"over":"";
 if(!how)return;
 const count=c.proof?.spans?.length??0;
 if(how==="along"&&count!==3&&count!==4)return;
 // Keep every role and every original range. This must be the only
 // difference in the markup before a fresh fit.
 const html=c.html.replace('<div class="asu-relation','<div data-r6-layout="'+how+'" data-r6-count="'+count+'" class="asu-relation');
 return html===c.html?undefined:{...c,html,composition:{...t,option:how}};
}
export function flexSlots<T extends Choice>(original:T[],limit:number){
 if(original.length>=limit)return original;
 const work=original.slice();
 for(const c of original){
  if(work.length>=limit)break;
  const alt=alternative(c);if(alt)work.push(alt);
 }
 return work;
}
export function retainPeers<T extends MeasuredEdge>(choices:T[]){
 return choices.filter(c=>{
   const q=c.composition;
   if(!q?.option)return true;
   const a=choices.find(v=>v.composition&&!v.composition.option&&v.proof===c.proof&&v.start===c.start&&v.end===c.end);
   if(!a||!a.foot||!c.foot||a.foot===c.foot||c.aligned||c.retained||a.verdict?.status==="protected"||
      a.verdict?.status!==c.verdict?.status||a.verdict?.risk!==c.verdict?.risk||a.focusLoss!==c.focusLoss||
      c.verdict?.status==="violation"||a.cost!==c.cost||a.intent?.key!==c.intent?.key)return false;
   if(JSON.stringify(a.verdict?.satisfied)!==JSON.stringify(c.verdict?.satisfied)||
      JSON.stringify(a.verdict?.reasons)!==JSON.stringify(c.verdict?.reasons))return false;
   const pre=a.composition?.ink,now=q.ink;
   if(!pre||!now||now.floor<pre.floor||now.orphans>pre.orphans||now.longest>pre.longest+2||
       now.coverage<pre.coverage*.9)return false;
   q.alongside=a.foot;
   return true;
 });
}
// Scope: only a substitute that passed the above equality tests. Do not
// relabel an unaltered page as a fresh type and never move settled tables.
export function adjacentChoice(edge:MeasuredEdge,prior:readonly string[],penalty:(p:readonly string[],c:string)=>number){
 const x=edge?.composition;
 if(!x?.option)return true;
 if(!x.alongside||!edge.foot||!prior.length)return false;
 const old=x.alongside,now=edge.foot;
 const prev=prior.at(-1),before=prior.at(-2);
 if(!prev||prev.startsWith("columns:")||now.startsWith("columns:"))return false;
 const role=(k:string)=>k.includes("|")?k.split("|")[0]:"";
 if(["fixed","sequence","lookup","comparison","trend","contrast"].includes(role(now)))return false;
 const shape=(k:string)=>k.includes("|")?k.slice(k.indexOf("|")+1):k;
 if(shape(now)===shape(prev))return false;
 if(penalty(prior,old)>penalty(prior,now))return true;
 // Three consecutive monochrome passages can share the same semantic
 // role. Only a genuine change of band geometry qualifies as a choice.
 return !!before&&shape(before)===shape(prev)&&shape(prev)===shape(old)&&penalty(prior,now)===0;
}
export const rhythmStyle=`
.sheet .r6[data-r6-layout=along] .r6-lines{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start;gap:1em;border-top:.075em solid var(--r6-rule)}
.sheet .r6[data-r6-layout=along][data-r6-count="4"] .r6-lines{grid-template-columns:repeat(2,minmax(0,1fr))}
.sheet .r6[data-r6-layout=along] .r6-lines .line{border:0;padding:.55em 0 .35em;position:relative}
.sheet .r6[data-r6-layout=along] .r6-lines .line+.line:before{content:"";position:absolute;left:-.5em;top:.43em;height:calc(100% - .6em);width:2px;background:var(--r6-rule)}
.sheet .r6[data-r6-layout=along][data-r6-count="4"] .r6-lines .line:nth-child(3):before{display:none}
.sheet .r6[data-r6-layout=over]:not(.r6-plain) :is(.r6-two,.r6-address,.r6-aside),.sheet .r6[data-r6-layout=under] .r6-two{display:grid;grid-template-columns:minmax(0,1fr);gap:.82em}
.sheet .r6[data-r6-layout=under] .r6-run.line+.line{border-top:2px solid var(--r6-rule);padding-top:.6em}
.sheet .r6[data-r6-layout] .r6-two>.r6-run+.r6-run:before{display:none}
.sheet .r6[data-r6-layout=over].r6-questions[data-lead=yes]:not(.r6-plain){grid-template-columns:minmax(0,1fr);gap:.8em}
.sheet .r6[data-r6-layout=over].r6-questions .r6-run.stem{font-size:1.13em}
.sheet .r6[data-r6-layout=over].r6-keyline .r6-run.crest{font-size:1.38em;line-height:1.26;border-left:0;padding-inline-start:0}
@media screen and (max-width:1024px){
 #stage.reading .sheet .r6[data-r6-layout=along] .r6-lines{display:flex;flex-direction:column;gap:.4em}
 #stage.reading .sheet .r6[data-r6-layout=along] .r6-lines .line+.line:before{display:none}
}
`;
