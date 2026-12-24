import { clip,videoImage } from "../v5/videoLinks";
import {webImage} from "../v4/media";
import {escape as esc} from "../v2/htmlEscape";
import type {makeElement} from "../v2/dom";
import type {Asset,Item} from "./model";

export type ImageLoader=(url:string)=>Promise<Asset>;
export function publicLink(text:string){
  const src=webImage(text.trim());
  if(!src||!src.startsWith("https://"))return;
  return src;
}
export function videoLink(text:string){
  const src=publicLink(text);
  if(!src)return;
  const c=clip(text.trim()),url=new URL(src);
  if(c)return {src,brand:"YouTube",poster:videoImage(c.id),embed:"https://www.youtube-nocookie.com/embed/"+c.id+"?playsinline=1&autoplay=1"+(c.start?"&start="+c.start:"")};
  const vimeo=/^\/(?:video\/)?(\d+)\/?$/.exec(url.pathname);
  if(vimeo&&/^(?:www\.|player\.)?vimeo\.com$/.test(url.hostname))
    return {src,brand:"Vimeo",embed:"https://player.vimeo.com/video/"+vimeo[1]+"?autoplay=1"};
  if(/\.(?:mp4|webm|m4v|ogv)$/i.test(url.pathname))return {src,brand:"동영상",direct:src};
  return {src,brand:url.hostname};
}

export function videoCard(e:Item,url:(key:string)=>string){
  const info=videoLink(e.text);
  if(!info)return '<span class="unfit">공개 HTTPS 동영상 주소를 확인하세요.</span>';
  const poster=e.asset?'<img alt="" src="'+esc(url(e.asset))+'">':"";
  const control=info.embed||info.direct?'<button type="button" class="play-link" aria-label="'+info.brand+' 재생" '+(info.embed?'data-player="'+esc(info.embed)+'"':'data-stream="'+esc(info.direct!)+'"')+'>▶</button>':"";
  return '<div class="studio-video">'+poster+control+'<div class="video-label"><b>'+esc(info.brand)+'</b><a href="'+esc(info.src)+'" target="_blank" rel="noopener noreferrer">'+(control?"원본 열기 ↗":"사이트에서 재생 ↗")+'</a></div></div>';
}

// This handler is also serialized into offline presentations. It never accepts
// an embedded document supplied by an author or from a project archive.
export function mountVideos(root:HTMLElement,create:typeof makeElement){
  const doc=root.ownerDocument;
  function play(event:MouseEvent){
    const button=(event.target as Element)?.closest<HTMLButtonElement>("button.play-link");
    const card=button?.closest<HTMLElement>(".studio-video");
    if(!button||!card||!root.contains(button))return;
    event.preventDefault();event.stopPropagation();
    const {player,stream}=button.dataset;
    if(player&&/^https:\/\/(?:www\.youtube-nocookie\.com\/embed\/[\w-]{11}|player\.vimeo\.com\/video\/\d+)\?/.test(player)){
      const frame=create(doc,"iframe");frame.title=button.getAttribute("aria-label")??"동영상";
      frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";frame.allowFullscreen=true;
      frame.referrerPolicy="strict-origin-when-cross-origin";frame.src=player;card.prepend(frame);
    }else if(stream&&stream.startsWith("https://")){
      const video=create(doc,"video");video.src=stream;video.controls=true;video.playsInline=true;card.prepend(video);
      void video.play().catch(()=>{});
    }else return;
    button.hidden=true;
    const close=create(doc,"button");close.type="button";close.className="stop-link";close.textContent="재생 닫기";
    close.onclick=()=>{card.querySelector("iframe,video")?.remove();button.hidden=false;close.remove();button.focus()};
    card.querySelector(".video-label")?.prepend(close);
  }
  root.addEventListener("click",play);
  return ()=>{root.removeEventListener("click",play);
    root.querySelectorAll(".studio-video iframe,.studio-video video,.stop-link").forEach(n=>n.remove());
    root.querySelectorAll<HTMLButtonElement>(".play-link").forEach(b=>b.hidden=false);
  };
}
export const playerCss=`
.studio-video{position:relative;display:grid;place-items:center;width:100%;height:100%;min-height:0;background:linear-gradient(145deg,#1c3154,#090f23);border-radius:.7cqw;overflow:hidden;container-type:size;color:#fff}
.plate .studio-video img{position:absolute;inset:0;object-fit:cover;opacity:.77}
.studio-video .play-link{z-index:1;display:grid;place-items:center;min-height:0;min-width:0;width:clamp(28px,17cqw,88px);aspect-ratio:1.45;color:white;background:#e42832;border:0;cursor:pointer;border-radius:22%/32%;font:700 clamp(13px,6cqw,32px) system-ui;padding:0 0 0 3%;box-shadow:0 2px 14px #0005}
.studio-video .play-link[hidden]{display:none}
.studio-video .video-label{position:absolute;inset:auto 0 0;display:flex;gap:6px;align-items:center;justify-content:space-between;flex-wrap:wrap;background:#091125eb;font:600 clamp(10px,3.6cqw,20px) system-ui;padding:1.5cqw 3cqw;z-index:2}
.studio-video .stop-link{min-height:0;font:inherit;color:white;background:transparent;border:0;cursor:pointer;padding:0}
.plate .studio-video a{color:white;pointer-events:auto}
.plate .studio-video :is(iframe,video){position:absolute;inset:0 0 auto;width:100%;height:calc(100% - max(30px,8cqw));z-index:1;border:0;pointer-events:auto;background:#000}
`;
