import {clamp,clone,geometry,type Item,type Assets,type Deck} from "./model";
import {defaultFrame,type Frame} from "./advanced";
import type {UI} from "./ui";
import {makeElement} from "../v2/dom";
import {escape as esc} from "../v2/htmlEscape";

const masks={rect:"사각형",oval:"타원",diamond:"마름모",hex:"육각형",triangle:"삼각형"};
const polys={diamond:[[50,0],[100,50],[50,100],[0,50]],hex:[[25,0],[75,0],[100,50],[75,100],[25,100],[0,50]],triangle:[[50,0],[100,100],[0,100]]};
function clip(f:Frame){
  if(f.mask==="rect")return "inset(0 round "+f.round+"%)";
  if(f.mask==="oval")return "ellipse(50% 50%)";
  return "polygon("+polys[f.mask].map(([x,y])=>x+"% "+y+"%").join(",")+")";
}
export function photo(e:Item,src:string){
  const f=e.frame;
  const alt=esc(e.text||e.alt||"");
  if(!f)return '<img src="'+esc(src)+'" alt="'+alt+'" style="object-fit:'+(e.variant==="cover"?"cover":"contain")+'">';
  const mask=clip(f);
  return '<div class="photo-frame" style="width:100%;height:100%;opacity:'+f.opacity/100+';filter:drop-shadow(0 .18cqw '+f.shadow/12.8+'cqw #0005)"><div style="width:100%;height:100%;clip-path:'+mask+';padding:'+f.border/12.8+'cqw;background:'+(f.border?f.line:"transparent")+'"><div style="height:100%;clip-path:'+mask+'"><img alt="'+alt+'" src="'+esc(src)+'" style="object-fit:cover;object-position:'+f.x+'% '+f.y+'%;transform-origin:'+f.x+'% '+f.y+'%;transform:scale('+f.zoom+') rotate('+f.angle+'deg) scale('+(f.flipX?-1:1)+','+(f.flipY?-1:1)+')"></div></div></div>';
}
export function picturePanel(ui:UI,root:HTMLElement,original:Item,src:string,save:(e:Item)=>void){
  const {el,row,modal,select,number,button,input}=ui;
  const {panel,close}=modal(root,"이미지 자르기와 마스크");
  const e=clone(original);
  const base=e.cropBase??=geometry(e);
  const area=el(panel,"div","edit-duo"),stage=el(area,"div","crop-stage"),preview=el(stage,"div","plate crop-preview");
  const fields=el(area,"div","edit-fields");
  let f=e.frame=clone(e.frame??defaultFrame);
  const controls=new Map<string,HTMLInputElement>();
  const paint=()=>{
    const ratio=e.w*16/(e.h*9);preview.style.aspectRatio=String(ratio);
    preview.style.width="min(100%,"+(ratio*34)+"dvh)";
    const fragment=new (root.ownerDocument.defaultView!.DOMParser)().parseFromString(photo(e,src),"text/html");
    preview.replaceChildren(fragment.body.firstElementChild!);
    for(const [key,input] of controls)input.value=String(+Number(f[key as keyof Frame]).toFixed(2));
  };
  function options(){
    fields.replaceChildren();controls.clear();const sizes=row(fields);
    for(const [name,k] of Object.entries({"자유":0,"1:1":1,"4:3":4/3,"16:9":16/9,"9:16":9/16})){
      button(sizes,name,()=>{
        const w=k?Math.min(original.w,original.h*k*9/16):original.w,h=k?w*16/9/k:original.h;
        if(Math.min(w,h)<3)throw Error("먼저 이미지를 조금 키워 주세요.");
        Object.assign(e,{w,h,x:original.x+(original.w-w)/2,y:original.y+(original.h-h)/2});paint();
      });
    }
    const section=row(fields);el(section,"span","","마스크");
    select(section,"마스크",masks,f.mask,v=>{f.mask=v as Frame["mask"];paint()});
    button(section,"원형",()=>{
      const w=Math.min(original.w,original.h*9/16),h=w*16/9;
      Object.assign(e,{w,h,x:original.x+(original.w-w)/2,y:original.y+(original.h-h)/2});
      f.mask="oval";options();
    });
    const sliders={zoom:["확대",1,10],x:["가로 초점",0,100],y:["세로 초점",0,100],round:["둥글기",0,50],border:["테두리",0,24],shadow:["그림자",0,50],opacity:["불투명도",0,100],angle:["내부 회전",-180,180]} as const;
    for(const key of Object.keys(sliders) as (keyof typeof sliders)[]){
      const [name,min,max]=sliders[key],line=row(fields);
      const range=input(line,String(f[key]),name+" 조절",undefined,"range");
      range.min=String(min);range.max=String(max);range.step=key==="zoom"?".01":"1";range.value=String(f[key]);range.className="grow";
      range.oninput=()=>{f[key]=+range.value;paint()};
      controls.set(key,range);
      const n=number(line,name,f[key],min,max,v=>{f[key]=v;paint()});
      n.onfocus=()=>{n.value=String(f[key])};
      range.addEventListener("input",()=>n.value=String(f[key]));
    }
    const line=row(fields);input(line,f.line,"테두리 색",v=>{f.line=v;paint()},"color");
    button(line,"좌우 반전",()=>{f.flipX=!f.flipX;paint()});button(line,"상하 반전",()=>{f.flipY=!f.flipY;paint()});
    paint();
  }
  const fingers=new Map<number,{x:number;y:number}>();
  const distance=()=>{const [a,b]=Array.from(fingers.values());return b?Math.hypot(b.x-a.x,b.y-a.y):0};
  preview.onpointerdown=ev=>{preview.setPointerCapture(ev.pointerId);fingers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY})};
  preview.onpointermove=ev=>{
    const prior=fingers.get(ev.pointerId);if(!prior)return;
    const old=distance(),box=preview.getBoundingClientRect();
    fingers.set(ev.pointerId,{x:ev.clientX,y:ev.clientY});
    if(old)f.zoom=clamp(f.zoom*distance()/old,1,10);
    else{f.x=clamp(f.x-(ev.clientX-prior.x)*100/box.width,0,100);f.y=clamp(f.y-(ev.clientY-prior.y)*100/box.height,0,100)}
    paint();
    for(const [key,el] of controls)if(["zoom","x","y"].includes(key))el.parentElement!.querySelector("input[type=number]")!.setAttribute("value",el.value);
  };
  preview.onpointerup=preview.onpointercancel=ev=>{fingers.delete(ev.pointerId);if(!fingers.size)options()};
  options();
  const footer=row(panel);
  button(footer,"원본으로 복원",()=>{Object.assign(e,base);delete e.cropBase;delete e.frame;e.variant="contain";save(e);close()});
  button(footer,"자르기 초기화",()=>{Object.assign(e,base);Object.assign(f,{zoom:1,x:50,y:50});options()});
  button(footer,"효과 초기화",()=>{const {x,y,zoom}=f;f=e.frame={...defaultFrame,x,y,zoom};options()});
  button(footer,"자르기 적용",()=>{save(e);close()},"primary");
}

// Remove all unused pixels before publishing. Never serialize the source blob as a CSS crop.
export async function flattenPhotos(doc:Document,d:Deck,assets:Assets){
  const deck=clone(d),urls=new Map<string,string>();
  for(const e of deck.slides.flatMap(s=>s.items)){
    if(e.hidden||e.kind!=="image"||!e.frame||!e.asset)continue;
    const f=e.frame,a=assets.get(e.asset);if(!a)throw Error("원본 이미지를 찾을 수 없습니다.");
    const image=makeElement(doc,"img"),object=URL.createObjectURL(new Blob([a.data],{type:a.mime}));
    try{image.src=object;await image.decode()}finally{URL.revokeObjectURL(object)}
    const canvas=makeElement(doc,"canvas"),w=canvas.width=Math.max(1,Math.round(e.w*19.2)),h=canvas.height=Math.max(1,Math.round(e.h*10.8));
    const ctx=canvas.getContext("2d");if(!ctx)throw Error("이미지를 저장할 수 없습니다.");
    function path(x:number,y:number,w:number,h:number){
      ctx!.beginPath();
      if(f.mask==="rect")ctx!.roundRect(x,y,w,h,[{x:w*f.round/100,y:h*f.round/100}]);
      else if(f.mask==="oval")ctx!.ellipse(x+w/2,y+h/2,w/2,h/2,0,0,Math.PI*2);
      else for(const [u,v] of polys[f.mask])ctx!.lineTo(x+w*u/100,y+h*v/100);
      ctx!.closePath();
    }
    const p=Math.min(f.border*1.5,(w-1)/2,(h-1)/2);
    ctx.globalAlpha=f.opacity/100;
    path(0,0,w,h);
    if(p||f.shadow){ctx.fillStyle=p?f.line:"#0002";ctx.shadowBlur=f.shadow*1.5;ctx.shadowColor=f.shadow?"#0006":"transparent";ctx.fill();ctx.shadowColor="transparent"}
    const iw=w-p*2,ih=h-p*2;
    path(p,p,iw,ih);ctx.clip();
    const scale=Math.max(iw/image.naturalWidth,ih/image.naturalHeight);
    const aX=f.x/100,aY=f.y/100,dx=aX*iw,dy=aY*ih;
    ctx.translate(p+dx,p+dy);ctx.rotate(f.angle*Math.PI/180);ctx.scale(f.zoom*(f.flipX?-1:1),f.zoom*(f.flipY?-1:1));
    ctx.beginPath();ctx.rect(-dx,-dy,iw,ih);ctx.clip();
    const width=image.naturalWidth*scale,height=image.naturalHeight*scale;
    ctx.drawImage(image,-aX*width,-aY*height,width,height);
    const result=canvas.toDataURL("image/png");if(!result.startsWith("data:image/png"))throw Error("이미지 자르기 출력에 실패했습니다.");
    e.asset="cropped-"+e.id;urls.set(e.asset,result);delete e.frame;e.variant="contain";
  }
  return {deck,urls};
}
