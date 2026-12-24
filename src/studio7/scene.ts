import {chartNames,type ChartKind} from "../v3/profile";
import {compatible} from "./design";
import { makeElement,layoutStyles } from "../v2/dom";
import { motionEngine,stageMotion } from "../v2/motion";
import type { PlayerState } from "../v2/player";
import { blank,clamp,createElement,fitBox,slide,updateDataset,type Assets,type Deck,type Item,type Slide } from "./model";
import { decodeBytes,putAsset } from "./project";

export type Project={deck:Deck;assets:Assets};
export type Decoration=(plate:HTMLElement,s:Slide,play:boolean)=>void|(()=>void);
export type SourceFrame={doc:Document;state:PlayerState};
type NativePage={sheet:HTMLElement;model:Slide};
const hex=(value:string,fallback:string)=>{
  const v=value.trim();
  if(/^#[a-f0-9]{6}$/i.test(v))return v;
  const rgb=/^rgba?\((\d+),\s*(\d+),\s*(\d+)/.exec(v);
  return rgb?"#"+rgb.slice(1,4).map(n=>Number(n).toString(16).padStart(2,"0")).join(""):fallback;
};
function blocks(sheet:HTMLElement,published=false){
  const result:HTMLElement[]=[];
  for(const n of Array.from(sheet.querySelectorAll<HTMLElement>(".area > :not([hidden])"))){
    if((n.matches(".tiles,.clusters,.asu-cluster-wrap,.pair")||published&&n.matches(".asu-bento,.v4-story,.asu-coalesced-lead"))&&n.children.length)result.push(...Array.from(n.querySelectorAll<HTMLElement>(":scope > :not([hidden])")));
    else result.push(n);
  }
  if(published)for(const n of Array.from(sheet.querySelectorAll<HTMLElement>(":scope > .running > span,:scope > .folio"))){
    if(n.innerText.trim())result.push(n);
  }
  return result;
}
// The editable file contains only typed content and media. Never restore HTML,
// event handlers or CSS from a project into an Obsidian window.
function cleanSheet(doc:Document,original:HTMLElement){
  const copy=doc.importNode(original,true);
  for(const node of Array.from(copy.querySelectorAll("script,iframe,object,embed,link,style,form,foreignObject,.entry-fx,.direct-handle,.direct-overlay,.direct-toolbar")))node.remove();
  for(const node of [copy,...Array.from(copy.querySelectorAll("*"))]){
    for(const a of Array.from(node.attributes)){
      if(/^on/i.test(a.name)||a.name==="srcset"||(/^(?:xlink:href|href|src|poster)$/i.test(a.name)&&!a.value.startsWith("#")&&!a.value.startsWith("data:")))node.removeAttribute(a.name);
    }
    node.classList.remove("chosen","direct-selected");
  }
  for(const n of Array.from(copy.querySelectorAll<HTMLElement>("[data-motion-part],[data-rail]"))){
    delete n.dataset.motionPart;delete n.dataset.rail;
    for(const key of ["opacity","transform","translate","clip-path","filter"])n.style.removeProperty(key);
  }
  return copy;
}
async function picture(assets:Assets,src:string) {
  const match=/^data:(image\/(?:png|jpeg|gif|webp));base64,/.exec(src);
  if(!match)return undefined;
  return putAsset(assets,match[1],decodeBytes(src.slice(match[0].length)));
}
// Keep the rendered marks when there is no unambiguous editable source.
// Only the resulting pixels enter the file, never imported SVG or live HTML.
async function keepFigure(chart:HTMLElement,assets:Assets,e:Item){
  const svg=chart.querySelector("svg"),doc=chart.ownerDocument,win=doc.defaultView!;
  if(!svg)return;
  const frame=chart.getBoundingClientRect(),box=svg.getBoundingClientRect();
  if(!box.width||!box.height||!frame.width||!frame.height)return;
  const copy=svg.cloneNode(true) as SVGSVGElement;
  const originals=Array.from(svg.querySelectorAll("*"));
  copy.querySelectorAll("*").forEach((node,i)=>{
    const computed=win.getComputedStyle(originals[i]);
    for(const prop of ["color","fill","stroke","stroke-width","stroke-dasharray","font-family","font-weight","font-size","text-anchor","opacity"]){
      const value=computed.getPropertyValue(prop);
      if(value&&!value.includes("url("))node.setAttribute(prop,value);
    }
  });
  copy.querySelectorAll("image,use,script,style,foreignObject").forEach(n=>n.remove());
  copy.setAttribute("width",String(box.width));copy.setAttribute("height",String(box.height));
  const caption=chart.querySelector("figcaption"),title=caption?.textContent?.trim(),cs=caption&&win.getComputedStyle(caption);
  const color=cs?.color,size=cs?.fontSize,font=cs?.fontFamily;
  const canvas=makeElement(doc,"canvas"),ctx=canvas.getContext("2d");
  if(!ctx)return;
  canvas.width=Math.min(2400,Math.ceil(frame.width));canvas.height=Math.min(1600,Math.ceil(frame.height));
  ctx.scale(canvas.width/frame.width,canvas.height/frame.height);
  const img=makeElement(doc,"img");img.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(new XMLSerializer().serializeToString(copy));
  await img.decode();ctx.drawImage(img,box.left-frame.left,box.top-frame.top,box.width,box.height);
  if(title&&size&&font&&color){
    ctx.fillStyle=color;ctx.font="600 "+size+" "+font;ctx.textAlign="center";ctx.textBaseline="top";
    ctx.fillText(title,frame.width/2,0,frame.width);
  }
  const id=await picture(assets,canvas.toDataURL("image/png"));
  if(id){e.kind="image";e.asset=id;e.alt=title||"도표";e.text=""}
}
function equalItem(a:Item,b:Item){
  const snapshot=(v:Item)=>JSON.stringify({...v,id:"",locked:false,rowIds:[]});
  return snapshot(a)===snapshot(b);
}
export function visiblePage(frame:SourceFrame){
  const sheets=Array.from(frame.doc.querySelectorAll<HTMLElement>("#stage .slide > .sheet"));
  return Math.max(0,sheets.findIndex(s=>!s.parentElement?.hidden));
}

export async function captureScene(frame:{doc:Document;state:Pick<PlayerState,"css"|"faceLength"|"background"|"reduce"|"entries">&{pages:{length:number}};published?:boolean},source:string,title:string){
  const {doc,state}=frame,owner=doc.defaultView?.frameElement?.ownerDocument??doc;
  const win=owner.defaultView!;
  const originals=Array.from(doc.querySelectorAll<HTMLElement>("#stage .slide > .sheet"));
  if(!originals.length||originals.length!==state.pages.length)throw Error("전체 장표가 준비된 후 편집할 수 있습니다.");
  const deck=blank(title),assets:Assets=new Map();
  deck.slides=[];deck.source=source;
  const native=new Map<string,NativePage>();
  const engine=motionEngine();
  const background=/^url\(["']?(data:image\/[^"')]+)["']?\)$/.exec(state.background??"")?.[1];
  const image=background?await picture(assets,background):undefined;
  const css=state.css.slice(state.faceLength??0).replaceAll(":root",":host")+"\n:host{display:block;--scale:1}.sheet{transform:none!important;position:relative;box-sizing:border-box}.sheet *{box-sizing:border-box}.entry-fx{position:absolute;inset:0;width:1920px;height:1080px;pointer-events:none}";
  const createRoot=(box:HTMLElement)=>{
    const shadow=box.attachShadow({mode:"open"}),style=makeElement(owner,"style");
    style.textContent=css;shadow.append(style);
    if(state.background)box.style.setProperty("--preview-plate",state.background);
    return shadow;
  };
  const probe=makeElement(owner,"div");
  layoutStyles(probe,{position:"fixed",left:"-32000px",top:"0",width:"1920px",opacity:"0","pointer-events":"none"});
  const root=createRoot(probe);
  owner.body.append(probe);
  const pending:Promise<void>[]=[];
  try{
    for(const [i,original] of originals.entries()){
      const sheet=cleanSheet(owner,original);
      root.append(sheet);
      const s=slide(),style=win.getComputedStyle(sheet),rect=sheet.getBoundingClientRect();
      if(!rect.width||!rect.height)throw Error("장표의 실제 크기를 확인할 수 없습니다.");
      const key=original.dataset.key??"page-"+i;
      const mode=sheet.dataset.backdrop??"";
      const veil=sheet.querySelector(".veil");
      const shade=veil?win.getComputedStyle(veil).backgroundColor:"";
      const alpha=/(?:\/\s*|,\s*)([01]?(?:\.\d+)?)\)$/.exec(shade)?.[1];
      s.paper=hex(style.backgroundColor,hex(style.getPropertyValue("--paper"),s.paper));
      s.accent=hex(style.getPropertyValue("--accent"),s.accent);
      s.layout="manual";
      s.scene={image:mode?image:undefined,key,ink:hex(style.color,"#172e47"),mode,
        opacity:clamp(parseFloat(style.getPropertyValue("--power"))||1,0,1),
        wash:clamp(alpha?Number(alpha):mode==="blend"?.15:.8,0,1)};
      const motion=state.reduce?undefined:engine.measure(sheet);
      for(const [j,n] of blocks(sheet,frame.published).entries()){
        const box=n.getBoundingClientRect();
        if(!box.width||!box.height||win.getComputedStyle(n).display==="none"||win.getComputedStyle(n).visibility==="hidden")continue;
        const label=n.querySelector<HTMLElement>("h1,h2,h3,h4,h5,h6,p,strong,li")??n;
        const cs=win.getComputedStyle(label),text=n.innerText.trim()||n.textContent?.trim()||"";
        const table=n.matches("table")?n:n.querySelector("table");
        const img=n.querySelector("img");
        const video=n.matches(".asu-video")?n:n.querySelector<HTMLElement>(".asu-video[data-video]");
        const e=createElement(table?"table":img&&!text?"image":"text",text);
        if(table)updateDataset(e,Array.from(table.querySelectorAll("tr"),r=>Array.from(r.cells,c=>c.innerText)));
        const chart=n.matches("figure.chart")?n:n.querySelectorAll("figure.chart").length===1&&!table?n.querySelector<HTMLElement>("figure.chart"):null;
        const entry=chart&&state.entries?.find(v=>v.key===chart.dataset.figure&&!v.hidden);
        const vis=entry?.visual;
        const kind=chart?.dataset.viz?.split(":")[1]??chart?.dataset.channel??"bar";
        if(vis&&Object.hasOwn(chartNames,kind)&&!chart?.dataset.recipe&&vis.rows.length&&vis.head.length){
          const sample=createElement("chart");sample.chart=kind as ChartKind;
          updateDataset(sample,[vis.head,...vis.rows].map(row=>row.slice()));
          if(vis.patch.channels)sample.roles=vis.patch.channels.slice();
          if(vis.sourceMeasurement)sample.whole=false;
          if(compatible(sample,sample.chart)){
            Object.assign(e,sample);e.text="";
            if(vis.patch.focus!=null)e.focus=e.rowIds[vis.patch.focus+1];
          }
        }
        if(chart&&e.kind==="text"){
          e.variant="unlinked-figure";
          pending.push(keepFigure(chart,assets,e).catch(()=>{ /* native layer and text remain available */ }));
        }
        if(img&&e.kind==="image"){
          e.alt=img.alt;
          pending.push(picture(assets,img.src).then(id=>{if(id)e.asset=id;else{e.kind="text";e.text=e.alt||"이미지"}}));
        }
        if(video?.dataset.video&&/^[\w-]{11}$/.test(video.dataset.video)){
          e.kind="media";e.variant="url";e.text="https://youtu.be/"+video.dataset.video+"?t="+(Number(video.dataset.start)||0);
          const poster=video.querySelector<HTMLElement>(".asu-poster")?.style.backgroundImage;
          const data=poster&&/^url\(["']?(data:image\/[^"')]+)["']?\)$/.exec(poster)?.[1];
          if(data)pending.push(picture(assets,data).then(id=>{if(id)e.asset=id}));
        }
        e.role=n.matches(".hero,.headline")?"title":"body";
        e.source="frame-"+j;e.locked=!!n.closest("[data-locked],.direct-locked");
        e.x=(box.left-rect.left)*100/rect.width;e.y=(box.top-rect.top)*100/rect.height;
        e.w=box.width*100/rect.width;e.h=box.height*100/rect.height;fitBox(e);
        e.size=clamp(parseFloat(cs.fontSize)*1280/rect.width,8,200);
        if(frame.published){
          if(n.closest(".running,.folio")){e.role="source";e.locked=true}
          const fill=win.getComputedStyle(n).backgroundColor;
          if(/^rgb\(/.test(fill))e.fill=hex(fill,"transparent");
        }
        e.color=hex(cs.color,s.scene.ink);e.bold=parseInt(cs.fontWeight)>=600;
        e.align=cs.textAlign==="center"?"center":cs.textAlign==="right"?"right":"left";
        const part=motion?.plan.parts.find((_,k)=>n.contains(motion.targets[k]));
        if(motion&&motion.plan.duration){
          e.motion=e.kind==="chart"?"auto":e.role==="title"?"rise":"fade";
          e.delay=clamp(part?.start??j*80,0,60000);e.duration=clamp(part?.ms??420,1,30000);
        }
        s.items.push(e);
      }
      sheet.remove();native.set(key,{sheet,model:s});deck.slides.push(s);
    }
  }finally{probe.remove()}
  await Promise.all(pending);
  const decorate:Decoration=(plate,s,play)=>{
    const basis=s.scene&&native.get(s.scene.key);
    if(!basis||basis.model.paper!==s.paper||basis.model.accent!==s.accent||basis.model.scene?.image!==s.scene?.image)return;
    const layer=makeElement(owner,"div");layer.className="original";layer.setAttribute("aria-hidden","true");
    const inner=createRoot(layer),wrapper=makeElement(owner,"div"),sheet=basis.sheet.cloneNode(true) as HTMLElement;
    layoutStyles(wrapper,{position:"relative",width:"1920px",height:"1080px","transform-origin":"0 0"});
    const nodes=blocks(sheet,frame.published);
    for(const item of basis.model.items){
      const node=nodes[Number(item.source?.split("-")[1])];
      const actual=s.items.find(e=>e.source===item.source&&!e.hidden);
      if(!node)continue;
      if(!actual||actual.kind==="media"||!equalItem(item,actual))layoutStyles(node,{visibility:"hidden"});
      else plate.querySelector('.box[data-id="'+actual.id+'"]')?.classList.add("native");
    }
    wrapper.append(sheet);inner.append(wrapper);
    plate.insertBefore(layer,plate.querySelector(".box"));
    const scale=()=>wrapper.style.setProperty("transform","scale("+plate.clientWidth/1920+")");
    scale();
    const resize=new win.ResizeObserver(scale);resize.observe(plate);
    const animation=play&&!state.reduce&&!win.matchMedia("(prefers-reduced-motion: reduce)").matches?
      stageMotion(owner,engine,()=>layer.isConnected,makeElement):undefined;
    animation?.start(sheet);
    return ()=>{
      resize.disconnect();
      if(animation){animation.stop();win.removeEventListener("beforeprint",animation.stop)}
    };
  };
  return {project:{deck,assets},decorate};
}
