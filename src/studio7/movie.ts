import {schedule} from "./sequence";
import { BufferTarget,Quality,CanvasSource,Mp4OutputFormat,Output,canEncodeVideo } from "mediabunny";
import { layoutStyles,makeElement } from "../v2/dom";
import { playItems } from "./effects";
import { pageStyle,renderSlide,markup } from "./render";
import { type Assets,type Deck,type Slide } from "./model";
import { dataUrl } from "./project";

// Desktop-only silent video. Rasterize each static SVG layer once per slide.
export async function movie(doc:Document,deck:Deck,assets:Assets,hold:number,progress:(n:number)=>void,signal:AbortSignal,wait=1000){
  const quality=new Quality({bitrate:8000000,bitrateMode:"variable"});
  if(!await canEncodeVideo("avc",{width:1920,height:1080,quality}))throw Error("이 기기에서는 H.264 인코더를 사용할 수 없습니다.");
  if(deck.slides.some(s=>s.items.some(e=>!e.hidden&&e.kind==="media")))throw Error("영상·오디오는 HTML 발표로 내보내 주세요.");
  const canvas=makeElement(doc,"canvas");canvas.width=1920;canvas.height=1080;
  const ctx=canvas.getContext("2d",{alpha:false});if(!ctx)throw Error("영상 캔버스를 만들 수 없습니다.");
  const source=new CanvasSource(canvas,{codec:"avc",quality,keyFrameInterval:2});
  const out=new Output({target:new BufferTarget(),format:new Mp4OutputFormat()});
  out.addVideoTrack(source,{frameRate:30});
  const font=Array.from(assets.values()).find(a=>a.mime==="font/woff2");
  const rules=pageStyle+(font?'@font-face{font-family:StudioFont;src:url('+dataUrl(font)+')}':"")+".plate{background:transparent;width:1920px;height:1080px}";
  const probe=makeElement(doc,"div");
  layoutStyles(probe,{position:"fixed",top:"0",left:"-30000px",width:"1920px",opacity:"0","pointer-events":"none"});
  const root=probe.attachShadow({mode:"closed"});
  function build(s:Slide){
    const page=markup(doc,renderSlide(s,key=>dataUrl(assets.get(key)!),"video"));
    const style=makeElement(doc,"style");style.textContent=rules;page.prepend(style);
    return page;
  }
  async function raster(page:HTMLElement){
    const svg='<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080"><foreignObject width="100%" height="100%">'+new XMLSerializer().serializeToString(page)+'</foreignObject></svg>';
    const image=makeElement(doc,"img");image.src="data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
    await image.decode();return image;
  }
  // Sample the very same marks used by Studio. Only animated layers are
  // rerasterized, and only while their entry effect is running.
  function sample(page:HTMLElement){
    root.append(page);
    const stop=playItems(page);
    const motions=page.getAnimations({subtree:true});
    if(!motions.length||motions.some(a=>!a.commitStyles)){stop();page.remove();return}
    const targets=new Map<Element,string|null>();
    for(const a of motions){
      a.pause();
      const target=(a.effect as KeyframeEffect).target!;
      targets.set(target,target.getAttribute("style"));
    }
    return {
      async frame(ms:number){
        for(const a of motions)a.currentTime=ms;
        try{
          for(const a of motions)if(a.effect!.getComputedTiming().progress!==null)a.commitStyles();
          return await raster(page);
        }finally{
          for(const [n,css] of targets)if(css===null)n.removeAttribute("style");else n.setAttribute("style",css);
        }
      },
      close:()=>{stop();page.remove()}
    };
  }
  const plans=new Map(deck.slides.map(s=>[s,s.items.some(e=>e.cue)?schedule(s,wait):[]]));
  const duration=(s:Slide)=>{
    const plan=plans.get(s)!;
    const end=plan.length?Math.ceil(Math.max(...plan.map(t=>t.finish))*.03):Math.max(0,...s.items.filter(e=>!e.hidden&&e.motion!=="none").map(e=>Math.ceil((e.delay+e.duration)*.03)));
    return end<=hold*30?hold*30:end+15;
  };
  const frames=deck.slides.reduce((n,s)=>n+duration(s),0);
  let count=0;
  const cleanup=new Set<()=>void>();
  await out.start();
  try{
    doc.body.append(probe);
    for(const s of deck.slides){
      signal.throwIfAborted();
      const layers:{bitmap:HTMLImageElement;item?:Slide["items"][number];motion?:ReturnType<typeof sample>;timing?:ReturnType<typeof schedule>[number]}[]=[];
      const visible=s.items.filter(e=>!e.hidden);
      if(visible.some(e=>e.motion!=="none"||e.cue)){
        if(s.scene?.image)layers.push({bitmap:await raster(build({...s,items:[]}))});
        for(const item of visible){
          const page=build({...s,scene:s.scene?{...s.scene,image:undefined}:undefined,items:[item]});
          const timing=plans.get(s)!.find(t=>t.items.includes(item));
          if(timing){
            const b=page.querySelector<HTMLElement>(".box")!;
            Object.assign(b.dataset,{abs:String(timing.abs),phase:"0",accent:timing.cue.accent,exit:timing.cue.exit,hold:String(timing.cue.hold),fx:timing.first.motion});
            b.style.animationDuration=timing.first.duration+"ms";
          }
          const bitmap=await raster(page);
          const motion=timing||item.motion==="auto"&&["chart","graph","list","table","mermaid"].includes(item.kind)?sample(page):undefined;
          if(motion)cleanup.add(motion.close);
          layers.push({bitmap,item,motion,timing});
        }
      }else layers.push({bitmap:await raster(build(s))});
      for(let i=0;i<duration(s);i++){
        signal.throwIfAborted();
        ctx.fillStyle=s.paper;ctx.fillRect(0,0,1920,1080);
        for(const {bitmap,item:e,motion,timing} of layers){
          const ms=i*1000/30;
          if(timing&&(ms<timing.abs||timing.cue.exit!=="none"&&ms>=timing.finish))continue;
          if(e&&!timing&&motion&&ms<e.delay)continue;
          if(e&&motion&&ms<(timing?.finish??e.delay+e.duration)){
            const frame=await motion.frame(ms);
            ctx.drawImage(frame,0,0);frame.removeAttribute("src");continue;
          }
          ctx.save();
          let dy=0;
          if(e&&!motion&&!timing&&e.motion!=="none"){
            const t=Math.min(1,Math.max(0,(i*1000/30-e.delay)/Math.max(1,e.duration)));
            if(e.motion==="reveal"){ctx.beginPath();ctx.rect(e.x*19.2,0,e.w*19.2*t,1080);ctx.clip()}
            else ctx.globalAlpha=t;
            if(e.motion==="rise")dy=57.6*(1-t);
          }
          ctx.drawImage(bitmap,0,dy);ctx.restore();
        }
        await source.add(count/30,1/30,{keyFrame:count%60===0});count++;
        if(count%10===0)progress(count/frames);
      }
      for(const layer of layers)layer.bitmap.removeAttribute("src");
      for(const close of cleanup)close();cleanup.clear();
    }
    source.close();await out.finalize();if(!out.target.buffer)throw Error("MP4 저장에 실패했습니다.");
    return new Uint8Array(out.target.buffer);
  }catch(err){await out.cancel().catch(()=>undefined);throw err}
  finally{for(const close of cleanup)close();probe.remove();canvas.width=canvas.height=1}
}
