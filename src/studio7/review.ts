import {stepper} from "./sequence";
import { mountVideos } from "./links";
import { playItems } from "./effects";
import { makeElement } from "../v2/dom";
import { markup,pageStyle,renderSlide } from "./render";
import type { Project,Decoration } from "./scene";
import { clamp } from "./model";

export function mountReview(host:HTMLElement,project:Project,edit:(index:number)=>void,back:()=>void,decorate?:Decoration,start?:number,present=false){
  const {deck,assets}=project,doc=host.ownerDocument;
  const root=host.attachShadow({mode:"open"}),style=makeElement(doc,"style");
  const urls=new Map<string,string>();
  const url=(key:string)=>{
    const a=assets.get(key);if(!a)return "";
    if(!urls.has(key))urls.set(key,URL.createObjectURL(new Blob([a.data],{type:a.mime})));
    return urls.get(key)!;
  };
  const font=Array.from(assets).find(([,a])=>a.mime==="font/woff2");
  style.textContent=pageStyle+(font?'@font-face{font-family:StudioFont;src:url("'+url(font[0])+'")}':"")+
    `:host{display:flex;flex:1;min-width:0;min-height:0;width:100%;height:100%;background:#0d1121;color:#fff;container-type:size}
    main{display:grid;align-content:center;justify-items:center;position:relative;width:100%;height:100%;outline:none}
    .plate{width:min(100cqw,177.7778cqh)}nav{position:absolute;bottom:max(8px,env(safe-area-inset-bottom));display:flex;gap:4px;align-items:center;flex-wrap:wrap;justify-content:center;background:#171c3af2;color:white;border:1px solid #ffffff40;border-radius:20px;padding:5px 9px;max-width:96%;box-shadow:0 2px 16px #0002;font:600 13px/1.3 StudioFont,system-ui}
    output{padding:0 5px}button{border:0;border-radius:14px;color:inherit;font:inherit;background:transparent;min-height:38px;min-width:38px;padding:5px 10px;cursor:pointer;touch-action:manipulation}button:disabled{opacity:.4}button:hover,button:focus-visible{background:#363c68}button.edit{color:#061334;background:#87e3ff}button.edit:hover{background:#bcefff}small{color:#bcc9ed}@container(max-width:550px){small{display:none}button{padding:4px 8px}nav{gap:1px}}`;
  const main=makeElement(doc,"main"),bar=makeElement(doc,"nav"),count=makeElement(doc,"output");
  main.tabIndex=0;root.append(style,main);main.append(bar);
  const add=(name:string,fn:()=>void,label=name)=>{
    const b=makeElement(doc,"button");b.textContent=name;b.title=label;b.setAttribute("aria-label",label);b.onclick=fn;bar.append(b);return b;
  };
  const stopVideo=mountVideos(main,makeElement);
  let steps:ReturnType<typeof stepper>|undefined;
  function shift(d:number){if(!steps?.step(d)&&index+d>=0&&index+d<deck.slides.length)go(index+d,d<0)}
  let index=0,dispose:void|(()=>void);
  const prev=add("‹",()=>shift(-1),"이전 장표");bar.append(count);
  const next=add("›",()=>shift(1),"다음 장표");
  add("편집",()=>edit(index)).className="edit";
  add("↻",()=>go(index),"다시 재생");
  if(!present){
    const toggle=add("자동 렌더링으로 돌아가기",back);
    toggle.title="저장한 편집본을 보관하고 이 기기에서 자동 렌더링을 계속 봅니다.";
  }
  const status=makeElement(doc,"small");status.textContent=present?"":"현재 · 저장한 편집본";bar.append(status);
  add("⛶",()=>{if(doc.fullscreenElement)void doc.exitFullscreen();else void host.parentElement?.requestFullscreen?.()},"전체 화면");
  function go(n:number,last=false){
    steps?.stop();dispose?.();main.querySelector(".plate")?.remove();
    index=clamp(n,0,deck.slides.length-1);
    const slide=deck.slides[index],plate=markup(doc,renderSlide(slide,url,"review"));
    main.prepend(plate);plate.classList.add("playing");dispose=decorate?.(plate,slide,true);steps=stepper(plate,()=>playItems(plate),(step,total)=>{
      count.textContent=(index+1)+" / "+deck.slides.length+(total?" · 단계 "+step+"/"+total:"");
      prev.disabled=index===0&&!step;next.disabled=index===deck.slides.length-1&&step>=total;
    },last?-1:0);
  }
  main.onkeydown=ev=>{
    if(ev.altKey||ev.metaKey||ev.ctrlKey||ev.isComposing)return;
    if(ev.key===" "&&(ev.target as Element).closest("button"))return;
    const k=ev.key;
    if(["ArrowRight","ArrowDown","PageDown"," "].includes(k))shift(1);
    else if(["ArrowLeft","ArrowUp","PageUp"].includes(k))shift(-1);
    else if(k==="Home")go(0);else if(k==="End")go(deck.slides.length-1);else return;
    ev.stopPropagation();ev.preventDefault();
  };
  main.oncontextmenu=ev=>{if((ev.target as Element).closest(".plate")){ev.preventDefault();edit(index)}};
  let x=0,y=0,swiped=false;
  const interact=(t:EventTarget|null)=>(t as Element)?.closest("button,input,select,video,audio,a,.studio-video,[data-vm]");
  main.onclick=e=>{if(swiped){swiped=false;return}if(!e.defaultPrevented&&!interact(e.target)&&(e.target as Element).closest(".plate"))shift(1)};
  main.ontouchstart=e=>{swiped=false;x=e.touches[0].clientX;y=e.touches[0].clientY};
  main.ontouchend=e=>{const dx=e.changedTouches[0].clientX-x;if(!interact(e.target)&&Math.abs(dx)>60&&Math.abs(dx)>Math.abs(e.changedTouches[0].clientY-y)){swiped=true;shift(-Math.sign(dx))}};
  go(start??Math.max(0,deck.slides.findIndex(s=>s.id===deck.cursor)));
  return {index:()=>index,focus:()=>main.focus(),destroy(){stopVideo();steps?.stop();dispose?.();for(const u of urls.values())URL.revokeObjectURL(u);host.remove()}};
}
