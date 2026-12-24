import type MarkdownIt from "markdown-it";

type Token = ReturnType<MarkdownIt["parse"]>[number];
export type Clip = { id:string; start:number; label:string; href:string; poster?:string };

export function clip(raw:string,label=""):Clip|undefined {
  if(!/^https?:\/\//i.test(raw))return;
  try{
    const url=new URL(raw);
    if(url.port||url.username||url.password)return;
    const host=url.hostname.toLowerCase().replace(/^www\./,"");
    const path=url.pathname.split("/").filter(Boolean);
    const watch=["youtube.com","m.youtube.com","music.youtube.com"].includes(host);
    const id=host==="youtu.be"&&path.length===1?path[0]:
      watch&&path.length===1&&path[0]==="watch"?url.searchParams.get("v"):
      path.length===2&&((watch&&["shorts","embed","live","v"].includes(path[0]))||
        (host==="youtube-nocookie.com"&&path[0]==="embed"))?path[1]:null;
    if(!id||!/^[A-Za-z0-9_-]{11}$/.test(id))return;
    const time=url.searchParams.get("t")||url.searchParams.get("start")||
      url.searchParams.get("time_continue")||new URLSearchParams(url.hash.slice(1)).get("t")||"";
    const parts=/^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s?)?$/i.exec(time);
    const seconds=parts?Number(parts[1]||0)*3600+Number(parts[2]||0)*60+Number(parts[3]||0):0;
    return {id,label:label.trim(),href:url.href,start:Number.isSafeInteger(seconds)?seconds:0};
  }catch{return}
}

// Work from the parsed link destination, never from escaped HTML. Code, math
// and text inside another link cannot accidentally become a player.
export function videoLinks(inline:Token){
  const clips:Clip[]=[];
  const images:Token[]=[];
  let other=false;
  const kids=inline.children??[];
  for(let i=0;i<kids.length;i++){
    const k=kids[i];
    if(k.type==="link_open"||k.type==="image"){
      let title=k.type==="image"?k.content:"";
      if(k.type==="link_open"){
        while(i+1<kids.length&&kids[i+1].type!=="link_close"){
          const part=kids[++i];
          if(part.type!=="text")other=true;
          title+=part.content;
        }
        i++;
      }
      const item=clip(k.attrGet(k.type==="image"?"src":"href")??"",title);
      if(item){clips.push(item);if(k.type==="image")images.push(k);}else other=true;
    }else if(k.type==="text"){
      let consumed=0;
      for(const m of k.content.matchAll(/https?:\/\/[^\s<>"'`]+/giu)){
        if (m.index && !/[\s([<]/u.test(k.content[m.index - 1])) continue;
        const raw=m[0].replace(/[.,;:!?)\]}。]+$/u,"");
        const item=clip(raw);
        if(!item)continue;
        if(k.content.slice(consumed,m.index).trim())other=true;
        clips.push(item);consumed=m.index+raw.length;
      }
      if(k.content.slice(consumed).trim())other=true;
    }else if(!["softbreak","hardbreak"].includes(k.type))other=true;
  }
  return {clips,images,only:clips.length>0&&!other&&clips.every(c=>c.label.length<=80)};
}
export const videoImage=(id:string)=>"https://i.ytimg.com/vi/"+id+"/hqdefault.jpg";
export function videoPanel(c:Clip,escape:(s:string)=>string){
  const name=escape(c.label&&c.label.length<=80?c.label:"YouTube");
  const poster=c.poster?' style="background-image:url('+c.poster+')"':"";
  return '<div class="asu-video" data-video="'+c.id+'" data-start="'+c.start+'">'+
    '<div class="asu-poster"'+poster+'></div>'+
    '<button class="asu-play" type="button" aria-label="YouTube 재생 · Play video"><svg aria-hidden="true" viewBox="0 0 50 50"><path d="M19 12 39 25 19 38z" fill="currentColor"/></svg></button>'+
    '<div class="asu-video-caption"><span>'+name+'</span><a target="_blank" rel="noopener noreferrer" href="'+escape(c.href)+'">YouTube ↗</a></div></div>';
}
export const videoCss=`
.sheet .area .asu-video{flex:1 1 0;position:relative;isolation:isolate;min-height:300px;display:grid;place-items:center;border-radius:18px;overflow:hidden;background:radial-gradient(ellipse at 68% 10%,color-mix(in srgb,var(--series-2) 54%,#0c131d),transparent 75%),linear-gradient(140deg,color-mix(in srgb,var(--series-1) 54%,#080f22),#091322);color:white}
.sheet .asu-poster{position:absolute;inset:0;z-index:-1;background-position:center;background-size:contain;background-repeat:no-repeat}
.sheet .asu-play{display:grid;place-items:center;padding:0;background:#111c;color:white;width:clamp(54px,10vw,136px);aspect-ratio:1;border:3px solid #fffb;border-radius:50%;cursor:pointer}
.sheet .asu-play svg{width:78%;height:auto}
.sheet .asu-play:is(:hover,:focus-visible){background:var(--series-1);color:var(--paper);border-color:currentColor}
.sheet .asu-video-caption{position:absolute;inset:auto 0 0;display:flex;gap:1em;align-items:end;justify-content:space-between;background:linear-gradient(transparent,#050a13ed);padding:2em 1em .8em;font-size:1.15em;font-weight:650}
.sheet .asu-video-caption a{color:white;text-decoration:underline;text-underline-offset:.2em;white-space:nowrap}
.sheet .asu-video-caption span{min-width:0;overflow-wrap:anywhere}
#stage.reading .sheet .asu-video{width:100%;aspect-ratio:16/9;min-height:210px;flex:none}
#stage.reading .asu-video-caption{font-size:.86em;position:relative;align-self:end;width:100%;box-sizing:border-box;flex-wrap:wrap;padding:.7em;gap:.3em}
#stage.reading .sheet .asu-video{aspect-ratio:auto;min-height:230px;grid-template-rows:minmax(140px,1fr) auto}
@media print{.asu-watch{display:none!important}}
body[data-brand] dialog.asu-watch[open]{position:fixed;inset:0;width:100%;height:100%;max-width:none;max-height:none;box-sizing:border-box;padding:0;margin:0;border:0;border-radius:0;z-index:1000;display:grid;grid-template-rows:minmax(0,1fr) auto;background:#000}
.asu-watch iframe{display:block;width:100%;height:100%;border:0}
.asu-watch>div{display:flex;align-items:center;justify-content:center;gap:2em;background:var(--rail,#182231);padding:4px 12px}
.asu-watch button,.asu-watch a{font-size:15px;color:white;cursor:pointer;padding:.5em 1em}
.asu-watch a{text-decoration:underline;text-underline-offset:.25em}
`;
