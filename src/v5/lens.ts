import type {makeElement} from "../v2/dom";

// Serialized as a closed function in the interactive player. The video path
// never sees this overlay or a second copy of a slide.
export function evidenceLens(doc:Document,make:typeof makeElement){
 const win=doc.defaultView!,stage=doc.getElementById("stage")!;
 const selector="table,.v4-notes,.table-note,.evidence,.v4-copy>.detail:not(.v5-anchor),.v4-copy>div+div:not(.v5-anchor),.v4-evidence-list,figcaption,.v4-source .v4-cell.note";
 const lens=make(doc,"aside"),plane=make(doc,"div");
 lens.id="asu-lens";lens.hidden=true;lens.inert=true;lens.setAttribute("aria-hidden","true");
 lens.append(plane);doc.body.append(lens);
 let target:HTMLElement|null=null,timer=0,frame=0,x=0,y=0,pointer=0;
 let interaction:"hover"|"hold"|"keys"|undefined;
 const host=win.frameElement?.ownerDocument;
 const outside=(e:KeyboardEvent)=>{if(e.key==="Escape")close()};
 function close(){
  host?.removeEventListener("keydown",outside,true);
  win.clearTimeout(timer);win.cancelAnimationFrame(frame);frame=0;pointer=0;
  delete stage.dataset.lensPointer;
  lens.hidden=true;plane.replaceChildren();target=null;interaction=undefined;
 }
 function index(){
  for(const el of Array.from(stage.querySelectorAll<HTMLElement>(selector))){
   if(!el.hasAttribute("tabindex"))el.tabIndex=0;
   if(!el.hasAttribute("aria-description"))el.setAttribute("aria-description","확대 · Enter, 방향키로 탐색, Esc로 닫기 / Enter to magnify, arrows to move, Escape to close");
  }
 }
 index();
 const clamp=(value:number,max:number)=>Math.max(0,Math.min(max,value));
 function position(){
  frame=0;
  if(!target||!target.isConnected||doc.querySelector("dialog[open]"))return close();
  const r=target.getBoundingClientRect();
  if(!r.width||!r.height)return close();
  const ratio=target.offsetWidth/r.width;
  const mag=Math.min(5,Math.max(1.3,24/parseFloat(win.getComputedStyle(target).fontSize),1.8/ratio));
  const w=lens.clientWidth,h=lens.clientHeight;
  const power=ratio*mag;
  let focusX=x;
  if(interaction!=="keys"&&target.matches("table")){
   const cell=doc.elementFromPoint(x,y)?.closest("td,th");
   if(cell&&target.contains(cell)){
    const range=doc.createRange();
    range.selectNodeContents(cell);
    const text=range.getBoundingClientRect();
    if(text.width&&text.width*power<w-32)focusX=text.left+text.width/2;
   }
  }
  const ox=(focusX-r.left)*power,oy=(y-r.top)*power;
  const offset=(p:number,extent:number,view:number)=>extent<view?(view-extent)/2:-clamp(p-view/2,extent-view);
  plane.style.setProperty("transform","translate("+offset(ox,r.width*power,w)+"px,"+offset(oy,r.height*power,h)+"px) scale("+mag+")");
  const left=clamp(x-w/2-10,win.innerWidth-w-24)+9;
  const top=y>h+48?y-h-32:y+32;
  lens.style.setProperty("transform","translate("+left+"px,"+(clamp(top-8,win.innerHeight-h-24)+8)+"px)");
 }
 function show(){
  if(!target||!target.isConnected||doc.querySelector(".chosen,[contenteditable=true]:focus")||doc.getSelection()?.toString())return close();
  const sheet=target.closest<HTMLElement>(".sheet");
  if(!sheet)return close();
  const style=win.getComputedStyle(sheet);
  lens.style.setProperty("--edge",style.getPropertyValue("--accent"));
  lens.style.setProperty("background",style.getPropertyValue("--paper"));
  const original=target;
  const echo=original.cloneNode(true) as HTMLElement;
  // Keep exact column widths and line wraps without cloning ancestor grids.
  // Content remains inert. Strip all identity and navigation attributes.
  const pairs=[original,...Array.from(original.querySelectorAll("*"))];
  for(const [i,node] of [echo,...Array.from(echo.querySelectorAll("*"))].entries()){
   const source=pairs[i],cs=win.getComputedStyle(source);
   for(const name of node.getAttributeNames())if(!["colspan","rowspan","span","dir","lang","start","value"].includes(name))node.removeAttribute(name);
   const out=(node as HTMLElement).style;
   if(!out)continue;
   for(const prop of ["display","color","font","font-family","font-weight","font-size","line-height","font-variant-numeric","letter-spacing","word-break","white-space","overflow-wrap","text-align","text-wrap","vertical-align","padding","margin","box-sizing","background-color","border","border-collapse","border-spacing","border-radius","column-gap","row-gap","flex-direction","grid-template-columns","grid-template-rows","width","height","table-layout","list-style-type"]){
    out.setProperty(prop,cs.getPropertyValue(prop));
   }
  }
  echo.querySelectorAll("img,script,style,iframe,object,embed,audio,video,svg,input,button").forEach(e=>e.remove());
  plane.style.setProperty("width",original.offsetWidth+"px");
  plane.replaceChildren(echo);
  host?.addEventListener("keydown",outside,true);
  lens.hidden=false;position();
 }
 function hit(e:Event){
  const el=e.target as Element;
  if(!el.closest||el.closest("button,a,input,textarea,select,[contenteditable=true],dialog,.chosen,.diagram"))return null;
  return el.closest<HTMLElement>(selector);
 }
 function point(e:PointerEvent) {
  x=e.clientX;y=e.clientY;
  if(!lens.hidden&&!frame)frame=win.requestAnimationFrame(position);
 }
 stage.addEventListener("pointermove",e=>{
  if(e.pointerType==="touch"){
   if(e.pointerId!==pointer)return;
   if(interaction!=="hold"&&Math.hypot(x-e.clientX,y-e.clientY)>9)return close();
   if(interaction==="hold")point(e);
   return;
  }
  const next=hit(e);
  if(!next||e.buttons){if(target)close();return;}
  if(target!==next||interaction!=="hover"){close();interaction="hover";target=next;timer=win.setTimeout(show,330);}
  point(e);
 });
 stage.addEventListener("pointerleave",()=>{if(interaction==="hover")close()});
 doc.addEventListener("pointerdown",e=>{
  close();
  const t=hit(e);
  if(!t||!stage.contains(t)||e.pointerType!=="touch"||!e.isPrimary)return;
  target=t;pointer=e.pointerId;stage.dataset.lensPointer=String(pointer);point(e);
  timer=win.setTimeout(()=>{interaction="hold";show()},430);
 },true);
 doc.addEventListener("pointerup",e=>{
  if(stage.dataset.lensPointer!==String(e.pointerId)||interaction==="hold")return;
  const tap=target?.contains(e.target as Node)&&Math.hypot(x-e.clientX,y-e.clientY)<=9;
  close();
  if(tap)e.target?.dispatchEvent(new Event("asu-evidence-tap",{bubbles:true}));
 },true);
 doc.addEventListener("click",e=>{if(interaction==="hold"&&target){if(target.contains(e.target as Node)){e.preventDefault();e.stopImmediatePropagation()}else close()}},true);
 doc.addEventListener("pointercancel",close,true);
 stage.addEventListener("focusout",()=>{if(interaction==="keys")close()});
 win.addEventListener("keydown",e=>{
  if(e.key==="Escape"&&target){close();e.preventDefault();e.stopImmediatePropagation();return;}
  if(e.altKey||e.metaKey||e.ctrlKey||e.shiftKey||doc.querySelector("dialog[open]"))return;
  if(e.key==="Enter"&&doc.activeElement?.matches(selector)&&stage.contains(doc.activeElement)){
   e.stopImmediatePropagation();e.preventDefault();
   if(interaction==="keys")return close();
   close();interaction="keys";target=doc.activeElement as HTMLElement;
   const r=target.getBoundingClientRect();x=r.left+1;y=r.top+1;show();
  }else if(interaction==="keys"&&target&&e.key.startsWith("Arrow")){
   const r=target.getBoundingClientRect();
   const step= Math.max(6,32*r.width/target.offsetWidth);
   x=r.left+clamp(x-r.left+(e.key==="ArrowRight"?step*3:e.key==="ArrowLeft"?-step*3:0),r.width);
   y=r.top+clamp(y-r.top+(e.key==="ArrowDown"?step:e.key==="ArrowUp"?-step:0),r.height);
   e.stopImmediatePropagation();e.preventDefault();position();
  }
 },true);
 win.addEventListener("pagehide",close);win.addEventListener("blur",close);win.addEventListener("resize",close);
 stage.addEventListener("scroll",close,true);
 const observer=new MutationObserver(changes=>{
  if(changes.some(m=>m.target===stage||(m.target as Element).classList?.contains("slide")||m.type==="childList"&&target&&!target.isConnected)){
   close();index();
  }
 });
 observer.observe(stage,{childList:true,subtree:true,attributes:true,attributeFilter:["hidden"]});
 new MutationObserver(()=>{if(doc.querySelector("dialog[open]"))close()}).observe(doc.body,{attributes:true,subtree:true,attributeFilter:["open"]});
}
export const lensCss=`
#asu-lens{pointer-events:none;position:fixed;inset:0 auto auto 0;width:min(490px,calc(100vw - 24px));height:min(212px,37vh);overflow:hidden;contain:strict;z-index:3000;border-radius:34px;border:3px solid var(--edge);box-shadow:0 12px 50px #0004,0 2px 8px #0003}
#asu-lens>div{transform-origin:0 0;position:absolute;inset:0 auto auto 0}
body[data-brand="mono"] #asu-lens{border-radius:0}
body[data-brand="oxide"] #asu-lens{border-radius:10px}
body[data-brand="bloom"] #asu-lens{border-radius:64px}
#stage .sheet :is(table,.v4-notes,.table-note,.evidence,.v4-copy>.detail,.v4-evidence-list,figcaption)[tabindex="0"]:focus-visible{outline:4px solid var(--accent);outline-offset:5px}
@media print{#asu-lens{display:none!important}}`;
