import { layoutStyles } from "../../../src/v2/dom";
/**
 * Measure the actual heading letters, not the size inherited by a wrapper.
 * This never changes the source, a manual placement, an image footprint,
 * an existing chart or the order of the document. It only grows fonts.
 */
type Role='headline'|'caption'|'body';
type Spec={at:number;role:Role;size:number;goal:number;line:number};
type Trace={role:Role;from:number;to:number};
const omit="figure.chart,svg:not(.asu-callout-title svg),math,pre,code,ul,ol,table,video,canvas,.diagram,.r6,.asu-prose-view,.asu-editorial,.atlas-board,.s51-card,.missing,.hero,.v4-poster,[data-grid-owner],[data-viz],[style*='position: absolute'],[contenteditable=true]";
const width=(s:string)=>s.replace(/\s+/gu,'').length;
const select='.headline :is(h1,h2,h3,h4,h5,h6),.v4-caption p,.asu-callout p,.asu-passage p,.lead p,:scope>p';
const head='.headline :is(h1,h2,h3,h4,h5,h6)';
const nodes=(a:HTMLElement)=>Array.from(a.querySelectorAll<HTMLElement>(select));
const roles=(e:HTMLElement):Role=>e.matches(head)?'headline':e.closest('.v4-caption')?'caption':'body';
function cm(e:Element){return e.ownerDocument.defaultView!.getComputedStyle(e)}
const font=(e:Element)=>parseFloat(cm(e).fontSize);
const max=(a:number[])=>Math.max(0,...a);
const round=(x:number)=>Math.ceil(x/2)*2;
function sizes(a:HTMLElement){
 const out:number[]=[];
 const walk=a.ownerDocument.createTreeWalker(a,4);
 for(let t=walk.nextNode();t;t=walk.nextNode()){
  if(!t.textContent?.trim()||!t.parentElement||t.parentElement.closest('.headline,.asu-callout-title,svg,script,style'))continue;
  out.push(font(t.parentElement));
 }
 return out;
}
export function scales(a:HTMLElement,base:number){
 if(a.querySelector(omit)||a.querySelectorAll('.headline').length>1)return [];
 const all=nodes(a),len=width(a.textContent??"");
 const mass=all.reduce((n,x)=>n+(roles(x)==='body'?width(x.textContent??""):0),0);
 if(!len||len>510||!all.length||all.length>8)return [];
 const largest=max(sizes(a)),scene=a.getBoundingClientRect();
 if(!Number.isFinite(largest)||largest<10||largest>100||!scene.width||!scene.height)return [];
 const desired=Math.min(54,Math.max(26,round(Math.sqrt(scene.width*scene.height/(Math.max(1,len)*3.2)))));
 const choices:Spec[]=[];
 for(const [at,e] of all.entries()){
  const role=roles(e),size=font(e),text=e.textContent??"";
  if(!text.trim()||!Number.isFinite(size)||size<10||e.querySelector('img,video,pre,math')||e.closest('[data-font-lock]'))continue;
  let goal=0;
  if(role==='caption'){
   const w=e.parentElement?.getBoundingClientRect().width??0;
   if(!a.querySelector('.v4-screen.beside .v4-shot img')||w<240||width(text)>210)continue;
   goal=Math.min(44,round(Math.sqrt(w*scene.height/(2.15*Math.max(1,width(text))))));
  }else if(role==='body'){
   if(!e.closest('blockquote.asu-callout,.lead')&&!a.querySelector(head))continue;
   if(mass>390||size>=40||size>=base*1.25&&size>=32)continue;
   goal=desired;
  }
  if(goal>=size+4)choices.push({at,role,size,goal,line:role==="caption"?1.5:1.41});
 }
 const hi=Math.max(largest,...choices.filter(t=>t.role==='body').map(t=>t.goal));
 const title=all.findIndex(e=>roles(e)==='headline');
 if(title>=0&&hi){
  const h=all[title],size=font(h),n=width(h.textContent??"");
  if(n>0&&n<=126&&Number.isFinite(size)&&size<Math.max(30,hi*.91)){
   const goal=Math.min(74,Math.max(base,round(hi*(n>60?1.08:1.16))));
   if(goal>=size+4)choices.push({at:title,role:"headline",size,goal,line:1.21});
  }
 }
 return choices;
}
function media(a:HTMLElement){
 const area=a.getBoundingClientRect();
 return Array.from(a.querySelectorAll('img'),e=>{
  const r=e.getBoundingClientRect();
  return [r.x-area.x,r.y-area.y,r.width,r.height];
 });
}
function contains(a:HTMLElement,before:number[][]){
 const images=media(a);
 if(before.length!==images.length||images.some((r,j)=>r.some((x,k)=>Math.abs(x-before[j][k])>1.0)))return false;
 const box=a.getBoundingClientRect(),all=nodes(a),bounds:DOMRect[]=[];
 const range=a.ownerDocument.createRange();
 const tests:Array<{role:Role;size:number}>=[];
 for(const e of all){
  if(!e.textContent?.trim())continue;
  range.selectNodeContents(e);
  const rec=range.getBoundingClientRect(),f=font(e);
  if(!rec.width||!rec.height||!Number.isFinite(f)||rec.x<box.x-2||rec.right>box.right+2||rec.top<box.top-2||rec.bottom>box.bottom+2)return false;
  if(bounds.some(p=>Math.min(p.right,rec.right)>Math.max(p.x,rec.x)+2&&Math.min(p.bottom,rec.bottom)>Math.max(p.y,rec.y)+2))return false;
  const limit=e.getBoundingClientRect();
  if(rec.left<limit.x-3||rec.right>limit.right+3)return false;
  bounds.push(rec);tests.push({role:roles(e),size:f});
 }
 const lead=tests.find(x=>x.role==="headline");
 if(lead&&lead.size<.94*max(sizes(a)))return false;
 return true;
}
export function fitRoles(area:HTMLElement,html:string,base:number,trial:(s:string)=>boolean,stillValid:()=>boolean){
 // The document already chose the scale before measuring this candidate.
 if(area.parentElement?.hasAttribute("data-ultra-type"))return;
 const specs=scales(area,base);if(!specs.length)return;
 const saved=area.cloneNode(true) as HTMLElement;
 const shape=media(area),oldText=area.textContent;
 const rounds=[1,.86,.72,.58,.44,.30];
 for(const fraction of rounds){
   const copy=saved.cloneNode(true) as HTMLElement,els=nodes(copy);
   const log:Trace[]=[];
   for(const t of specs){
     const e=els[t.at];
     if(!e||roles(e)!==t.role)continue;
     const px=round(t.size+fraction*(t.goal-t.size));
     if(px<=t.size+2)continue;
     layoutStyles(e,{"font-size":px+"px","line-height":""+t.line});
     e.dataset.r6Measured=t.role;
     layoutStyles(e,{"word-break":"keep-all","overflow-wrap":"anywhere"});
     if(t.role==='headline')layoutStyles(e,{"text-wrap":"balance"});
     const label=e.querySelector<HTMLElement>(':scope > .asu-callout-title');
     if(label&&label.style.fontSize==='')layoutStyles(label,{"font-size":".93em"});
     log.push({role:t.role,from:Math.round(t.size*10)/10,to:px});
   }
   if(!log.length)break;
   const next=copy.innerHTML;
   if(!trial(next)||area.textContent!==oldText||!contains(area,shape)||!stillValid())continue;
   if(log.some(t=>t.to<=t.from))continue;
   return {html:next,log};
 }
 trial(html);
 return;
}
