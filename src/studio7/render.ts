import {markers,stepper} from "./sequence";
import {tableMetrics} from "./cells";
import {photo,flattenPhotos} from "./pictures";
import { videoCard,mountVideos,playerCss } from "./links";
import { stageMotion } from "../v2/motion";
import { runStudioEffects } from "./effects";
import {installAtlas,atlasSkin} from "../v3/explorer";
import {makeElement} from "../v2/dom";
import { diagrams } from "../v2/diagrams";
import { escape as esc } from "../v2/htmlEscape";
import { paintChart } from "../v3/visual";
import { compatible,chartReason,valueOfCell } from "./design";
import { type Assets,type Item,type Slide,type Deck,clamp } from "./model";
import { dataUrl } from "./project";

export const pageStyle=playerCss+`
.plate{position:relative;width:100%;aspect-ratio:16/9;container-type:inline-size;overflow:hidden;background:var(--paper);--ink:#172e47;--border:#cbd5df;--muted:#667b91;--key:#cf6542;font-family:StudioFont,Pretendard,"Malgun Gothic",system-ui,sans-serif;line-height:1.32;letter-spacing:-.025em;color:var(--ink);isolation:isolate}
.plate>.backdrop,.plate>.wash,.plate>.original{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;pointer-events:none}
.plate>.wash{background-color:color-mix(in srgb,var(--paper) var(--wash),transparent)}
.plate>.wash.blend{background-image:linear-gradient(90deg,var(--paper),color-mix(in srgb,var(--paper) 94%,transparent) 32%,color-mix(in srgb,var(--paper) 84%,transparent) 56%,transparent 83%)}
.plate>.wash.wash-light{background-image:linear-gradient(105deg,color-mix(in srgb,var(--paper) 34%,transparent),transparent 84%)}
.plate>.wash.tone{background-image:linear-gradient(110deg,color-mix(in srgb,var(--paper) 55%,transparent),transparent)}
.plate>.box.native>:not(.handle){visibility:hidden}.plate>.box.native{background:transparent!important;animation:none!important}
.plate *{box-sizing:border-box}.plate .box{position:absolute;display:flex;align-items:center;justify-content:center;min-width:0;overflow:hidden;overflow-wrap:anywhere}
.plate .words{width:100%;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere}
.plate .shape{display:grid;place-items:center;width:100%;height:100%;white-space:pre-wrap;padding:1cqw}
.plate .ellipse{border-radius:50%}.plate .callout{border-radius:2cqw;clip-path:polygon(0 0,100% 0,100% 85%,35% 85%,22% 100%,22% 85%,0 85%)}
.plate .arrow{clip-path:polygon(0 38%,74% 38%,74% 5%,100% 50%,74% 95%,74% 62%,0 62%)}.plate .diamond{clip-path:polygon(50% 0,100% 50%,50% 100%,0 50%)}.plate .line{height:.35cqw}
.plate .parts{display:grid;width:100%;height:100%;gap:1.1cqw;grid-auto-rows:1fr}
.plate .part{border-radius:.85cqw;background:color-mix(in srgb,var(--accent) 8%,var(--paper));padding:1.3cqw;position:relative;display:flex;flex-direction:column;justify-content:center;white-space:pre-wrap;min-width:0}
.plate .part strong{font-size:1.42cqw;letter-spacing:.05em;color:var(--accent);margin-bottom:.8cqw}.plate .part.focus,.plate .compare .part:first-child{background:var(--accent);color:white}.plate .part.focus strong,.plate .compare .part:first-child strong{color:inherit}
.plate .steps .part{clip-path:polygon(0 0,92% 0,100% 50%,92% 100%,0 100%,8% 50%);padding-left:2.3cqw;border-radius:0}
.plate .timeline .part{border-top:.32cqw solid var(--accent);border-radius:0;background:transparent}
.plate .numbers .part{font-size:1.34em;font-weight:800;color:var(--accent)}.plate .quote .part{border-left:.4cqw solid var(--accent);background:transparent;font-style:italic}
.plate .pyramid .part{margin-inline:auto;text-align:center}.plate .cycle .part{border-radius:50%;aspect-ratio:1;align-self:center;align-items:center;border:.25cqw solid var(--accent)}
.plate .vertical .part{flex-direction:row;gap:1cqw;align-items:center;justify-content:flex-start}.plate .vertical strong{margin:0}
.plate table{table-layout:fixed;border-collapse:collapse;width:100%;max-height:100%;line-height:1.25;font-variant-numeric:tabular-nums;border-spacing:0}
.plate th,.plate td{padding:.45em .7em;text-align:right;border-bottom:.08cqw solid var(--border);overflow-wrap:anywhere;white-space:pre-wrap}
.plate th{text-align:right;background:var(--accent);color:var(--head-ink,white);font-weight:700}.plate :is(th,td):first-child{text-align:left;font-weight:650}
.plate tr:nth-child(odd) td{background-color:var(--stripe,color-mix(in srgb,var(--accent) 4%,var(--paper)))}
.plate .viz text[fill="var(--paper)"]{fill:var(--inside,var(--paper))}
.plate .viz figcaption{color:var(--ink)}.plate table{color:var(--ink)}
.plate td.hit,.plate tr.hit td{box-shadow:inset 0 0 0 .16cqw var(--accent);font-weight:bold}
.plate .booktabs-text th,.plate .sources th,.plate .glossary th{background:none;color:var(--ink);border-block:.14cqw solid var(--ink)}
.plate :is(.booktabs-text,.sources,.glossary,.spec-sheet,.changelog) td{text-align:left;background:none;border:0}
.plate :is(.booktabs-text,.sources,.glossary) tr:last-child{border-bottom:.18cqw solid var(--ink)}
.plate :is(.spec-sheet,.glossary,.tree-rollup,.quote-invoice) td:first-child{color:var(--accent);width:32%}
.plate :is(.calendar-month,.timetable,.gantt-grid,.raci,.feature-check,.band-header-options,.pricing-plans,.benchmark-matrix,.matrix) :is(td,th){text-align:center;border:.08cqw solid var(--border)}
.plate :is(.calendar-month,.timetable) td{height:3.2em;vertical-align:top}.plate .calendar-month td:first-child{color:#b34136}
.plate :is(.pricing-plans,.band-header-options) th{padding:1.1em}.plate .pricing-plans tr:nth-child(2){font-size:1.3em;font-weight:700}
.plate tr.total td{font-weight:bold;border-top:.19cqw solid var(--accent);background:color-mix(in srgb,var(--accent) 12%,var(--paper))}
.plate .badge{display:inline-block;padding:.18em .58em;border-radius:.4em;font-weight:650;background:var(--tag);color:#142538}
.plate figure{display:flex;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%;margin:0}
.plate figcaption{font-size:1.4cqw;font-weight:600;line-height:1.3}.plate svg,.plate img,.plate video{display:block;width:100%;height:100%;min-height:0;object-fit:contain;max-width:100%;max-height:100%}
.plate audio{width:90%}.plate .unfit{font-size:1.45cqw;color:#8d3517;white-space:pre-wrap}
.plate .active-mark{filter:drop-shadow(0 0 .28cqw var(--accent))}.plate a{color:var(--accent)}
.playing .box[data-phase]{animation:none!important}.playing .box[data-fx=fade]{animation-name:asu-fade}.playing .box[data-fx=rise]{animation-name:asu-rise}.playing .box[data-fx=reveal]{animation-name:asu-reveal}.playing .box{animation-fill-mode:both}
@keyframes asu-fade{from{opacity:0}}@keyframes asu-rise{from{translate:0 3cqw;opacity:0}}@keyframes asu-reveal{from{clip-path:inset(0 100% 0 0)}to{clip-path:inset(0)}}
@media(prefers-reduced-motion:reduce){.playing .box{animation:none}}
`;
const safe=(v:string)=>/^[a-z0-9-]+$/i.test(v)?v:"normal";
export function renderTable(e:Item){
  const v=e.variant;
  const rows=e.rows, cols=rows[0]?.length??0;
  const extra=tableMetrics(e);
  const maxima=Array.from({length:cols},(_,i)=>Math.max(1,...rows.slice(1).map(row=>Math.abs(valueOfCell(row[i])??0))));
  const font=Math.min(e.size/12.8,e.h*.5625/Math.max(1,rows.length)/2.28,e.w/Math.max(1,cols)/4.1);
  function cell(s:string,i:number,j:number){
    const tag=i?"td":"th";let style="",content=esc(s),color="";
    const val=valueOfCell(s);
    if(i>0&&j>0){
      if(val!==undefined&&["top-n-detail","funnel-steps","survey-distribution","base-numeric","scoreboard","period-summary"].includes(v)){
        const width=clamp(Math.abs(val)/maxima[j]*100,0,100);
        style="background-image:linear-gradient(90deg,color-mix(in srgb,var(--accent) 18%,transparent) "+width+"%,transparent "+width+"%)";
      }
      if(v==="gantt-grid"&&s.trim())style="background:var(--accent);color:white";
      if(v==="benchmark-matrix"&&val!==undefined)style="background:color-mix(in srgb,var(--accent) "+Math.min(55,Math.abs(val)/maxima[j]*55)+"%,var(--paper))";
      if((v==="delta-arrows"&&j===cols-1||v==="before-after"&&j===2)&&val!==undefined){
        const base=v==="before-after"?valueOfCell(rows[i][1]):0;
        if(base!==undefined)content=(val===base?"＝ ":val>base?"↑ ":"↓ ")+content;
      }
      if(["checklist-status","scorecard-rag","raci","feature-check","risk-register","changelog"].includes(v)&&s){
        color=/^(위험|지연|미완료|R|×)$/.test(s)?"#f7d9d6":/^(완료|양호|✓|A)$/.test(s)?"#baeadb":/^(진행|주의|C)$/.test(s)?"#fce8bd":"";
        if(v==="risk-register"&&j===3&&val!==undefined)color=val>=6?"#f8d2ca":"#f8e8b6";
        if(color)content='<span class="badge" style="--tag:'+color+'">'+content+"</span>";
      }
      if(v==="pivot-totals"&&j===cols-1)style="font-weight:bold;border-left:.12cqw solid var(--accent)";
    }
    const rowTone=e.tones?.["row-"+e.rowIds[i]];
    if(rowTone)style+=";background-color:"+rowTone;
    const changes=extra(i,j,s);
    if(changes.span==="skip")return "";
    if(changes.display)content=esc(changes.display);
    return "<"+tag+changes.span+' style="'+style+changes.css+'">'+content+"</"+tag+">";
  }
  return '<table class="'+(v.startsWith("2x")?"matrix":safe(v))+'" style="font-size:'+font+'cqw">'+
    (e.widths?"<colgroup>"+e.widths.map(w=>'<col style="width:'+w+'%">').join("")+"</colgroup>":"")+
    rows.map((row,i)=>'<tr '+(e.sheet?.heights[e.rowIds[i]]?'style="height:'+e.sheet.heights[e.rowIds[i]]/12.8+'cqw" ':"")+'data-row="'+e.rowIds[i]+'" class="'+(e.focus===e.rowIds[i]?"hit ": "")+(/^(총계|합계|소계|total)$/i.test(row[0])?"total":"")+'">'+row.map((s,j)=>cell(s,i,j)).join("")+"</tr>").join("")+"</table>";
}
function renderGraph(e:Item,id:string){
  const node=(id:string)=>e.nodes.find(n=>n.id===id)!;
  const w=Math.min(192,840/Math.max(3,e.nodes.length)),h=74;
  const pt=(id:string)=>({x:node(id).x*10,y:node(id).y*5});
  const path=e.edges.map((l,idx)=>{
    const a=pt(l.from),b=pt(l.to),target=e.edges.find(edge=>edge.id===l.target);
    if(target){b.x=(pt(target.from).x+pt(target.to).x)/2;b.y=(pt(target.from).y+pt(target.to).y)/2}
    const dx=b.x-a.x,dy=b.y-a.y,scale=Math.min(.45,1/Math.max(.01,Math.abs(dx)/(w/2+4),Math.abs(dy)/(h/2+4)));
    const a1=a.x+dx*scale,b1=a.y+dy*scale,a2=b.x-(target?0:dx*scale),b2=b.y-(target?0:dy*scale);
    const n=e.edges.slice(0,idx).filter(t=>t.from===l.from&&t.to===l.to).length;
    const x=(a1+a2)/2,y=(b1+b2)/2-36*n;
    return '<g data-edge="'+l.id+'"><path d="M'+a1+' '+b1+' Q'+x+' '+y+" "+a2+" "+b2+'" stroke="var(--accent)" fill="none" stroke-width="3" marker-end="url(#'+id+')" '+(l.dashed?'stroke-dasharray="9 6"':"")+'/><text x="'+x+'" y="'+(y-10)+'" text-anchor="middle" font-size="19" fill="currentColor">'+esc(l.label)+'</text></g>';
  }).join("");
  return '<svg viewBox="0 0 1000 500"><defs><marker id="'+id+'" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="7" markerHeight="7" orient="auto"><path d="M0 0L10 5L0 10Z" fill="var(--accent)"/></marker></defs>'+path+
    e.nodes.map(n=>'<g data-node="'+n.id+'" transform="translate('+n.x*10+" "+n.y*5+')"><rect x="'+(-w/2)+'" y="-37" width="'+w+'" height="74" rx="12" fill="'+(n.color??"var(--accent)")+'"/><text y="7" text-anchor="middle" fill="var(--node-text,white)" font-size="'+Math.min(23,(w-12)/Math.max(1,Array.from(n.label).length))+'">'+esc(n.label)+'</text></g>').join("")+"</svg>";
}
export function renderItem(e:Item,id:string,url:(key:string)=>string){
  switch(e.kind){
    case "chart":{
      if(!e.chart)return renderTable(e);
      const p=compatible(e,e.chart);const focus=e.rowIds.indexOf(e.focus??"")-1;
      const html=p&&paintChart(p,e.chart,id,{kind:e.chart,focus:focus>=0?focus:undefined},undefined,false,undefined,false,undefined,undefined,
        e.tones?i=>e.tones?.["row-"+e.rowIds[i+1]]:undefined,e.chartStyle);
      if(!html)return '<div class="unfit">'+esc(chartReason(e.chart))+"</div>";
      return html;
    }
    case "table":return renderTable(e);
    case "graph":return renderGraph(e,id);
    case "mermaid":try{
      return diagrams(e.text,id,"sans-serif",23,1000,540)[0]?.html.replace(/ style="height:\d+px"/,"")??'<div class="unfit">도식 문법을 확인해 주세요.</div>';
    }catch{return '<div class="unfit">도식 문법을 확인해 주세요. 원문은 보존했습니다.</div>'}
    case "image":return e.asset?photo(e,url(e.asset)):'<span class="unfit">이미지를 선택하세요.</span>';
    case "media":{
      if(e.variant==="url"||!e.asset)return videoCard(e,url);
      if(e.asset){const tag=e.variant==="audio"?"audio":"video";return "<"+tag+' controls preload="metadata" src="'+esc(url(e.asset))+'"></'+tag+">"}

      return '<span class="unfit">HTTPS 주소 또는 미디어 파일이 필요합니다.</span>';
    }
    case "shape":return '<div class="shape '+safe(e.variant)+'" style="background:'+(e.fill==="transparent"?"var(--accent)":e.fill)+'">'+esc(e.text)+'</div>';
    case "list":{
      const lines=e.text.split("\n");
      const cols=["matrix","compare","swot"].includes(e.variant)?2:["vertical","pyramid","quote"].includes(e.variant)?1:Math.min(4,Math.max(1,lines.length));
      return '<div class="parts '+safe(e.variant)+'" style="grid-template-columns:repeat('+cols+',minmax(0,1fr))">'+lines.map((s,i)=>'<div class="part '+(e.focus===String(i)?"focus":"")+'" style="'+(e.variant==="pyramid"?"width:"+(45+55*(i+1)/lines.length)+"%":"")+'"><strong>'+(e.variant==="swot"?["S","W","O","T"][i]??String(i+1):e.variant==="quote"?"“":String(i+1).padStart(2,"0"))+'</strong>'+esc(s)+'</div>').join("")+"</div>";
    }
    default:return '<div class="words">'+esc(e.text)+'</div>';
  }
}
function localColor(e:Item){
  const vars=Object.entries(e.tones??{}).filter(([k])=>!k.startsWith("row-")).map(([key,value])=>"--"+key+":"+value+";").join("");
  const font=e.font&&e.font!=="default"?"font-family:"+({serif:'Georgia,Batang,serif',mono:'Consolas,monospace',sans:'system-ui,sans-serif'})[e.font]+";":"";
  return vars+font+(e.stroke?"outline:"+e.stroke/12.8+"cqw solid "+(e.outline??e.color)+";outline-offset:-"+e.stroke/12.8+"cqw;":"")+(e.shadow?"box-shadow:0 .2cqw "+e.shadow/12.8+"cqw #0004;":"")+(e.tones?.ink?"color:"+e.tones.ink+";":"");
}
export function renderSlide(s:Slide,url:(key:string)=>string,prefix="a") {
  const scene=s.scene,cues=markers(s);
  const wash=scene?.mode==="blend"?"blend":scene?.mode==="tone"?"tone":scene?.mode==="wash"?"wash-light":"";
  const bg=scene?.image?'<img alt="" class="backdrop" style="opacity:'+scene.opacity+'" src="'+esc(url(scene.image))+'"><div class="wash '+wash+'" style="--wash:'+scene.wash*100+'%"></div>':"";
  return '<section class="plate sheet" style="--paper:'+s.paper+';--accent:'+s.accent+(scene?';--ink:'+scene.ink:"")+'">'+bg+s.items.filter(e=>!e.hidden).map(e=>
    '<div class="box" data-id="'+e.id+'"'+(cues.get(e.id)??"")+' data-fx="'+e.motion+'" style="'+localColor(e)+'left:'+e.x+'%;top:'+e.y+'%;width:'+e.w+'%;height:'+e.h+'%;color:'+(e.tones?.ink??e.color)+';background:'+(e.kind==="shape"?"transparent":e.fill)+';text-align:'+e.align+';font-weight:'+(e.bold?750:450)+';font-size:'+e.size/12.8+'cqw;rotate:'+e.rotation+'deg;animation-duration:'+e.duration+'ms;animation-delay:'+e.delay+'ms">'+renderItem(e,prefix+e.id,url)+'</div>').join("")+"</section>";
}
export function markup(doc:Document,html:string) {
  const parser=new (doc.defaultView?.DOMParser??DOMParser)();
  const body=parser.parseFromString('<!doctype html><body>'+html,"text/html").body;
  const root=body.firstElementChild;
  if(!root||root.querySelector("script,object,iframe,embed,link,style,form,foreignObject"))throw Error("안전하지 않은 요소입니다.");
  return doc.importNode(root,true) as HTMLElement;
}
export function checkFit(page:HTMLElement){
  return Array.from(page.querySelectorAll<HTMLElement>(".box")).filter(b=>{
    if(!b.offsetWidth)return false;
    const r=b.getBoundingClientRect();
    return !!b.querySelector(".unfit")||Array.from(b.querySelectorAll(".part,.words,table,.shape,figure")).some(n=>{
      const q=n.getBoundingClientRect();
      return q.left<r.left-2||q.right>r.right+2||q.top<r.top-2||q.bottom>r.bottom+2||n.scrollWidth>n.clientWidth+2||n.scrollHeight>n.clientHeight+2;
    });
  });
}
export async function exportPresentation(deck:Deck,assets:Assets,editingAt?:number,owner?:Document){
  const needsCrop=deck.slides.some(s=>s.items.some(e=>!e.hidden&&e.frame&&e.kind==="image"));
  if(needsCrop&&!owner)throw Error("자른 사진을 내보내려면 편집기에서 열어 주세요.");
  const cropped=needsCrop&&owner?await flattenPhotos(owner,deck,assets):undefined;
  if(cropped)deck=cropped.deck;
  const urls=cropped?.urls??new Map<string,string>();
  const url=(id:string)=>{if(!urls.has(id))urls.set(id,dataUrl(assets.get(id)!));return urls.get(id)!};
  const pages=deck.slides.map((s,i)=>renderSlide(s,url,"p"+i+"a")).join("");
  if(pages.includes('class="unfit"'))throw Error("표시할 수 없는 도식이나 차트를 먼저 고쳐 주세요.");
  const font=Array.from(assets).find(([,a])=>a.mime==="font/woff2");
  const code='const motion=('+stageMotion.toString()+')(document,null,()=>false);const animate=('+runStudioEffects.toString()+');const media=('+mountVideos.toString()+');const stepper=('+stepper.toString()+');const make=('+makeElement.toString()+');'+`
    const pages=Array.from(document.querySelectorAll(".plate")),out=document.querySelector("output");
    let i=0,steps,stop,start=0,swiped=false;
    function go(n,last=false){
      stop?.();steps?.stop();document.dispatchEvent(new Event("pagechange"));
      i=Math.max(0,Math.min(pages.length-1,n));
      const edit=document.getElementById("ultra-edit");
      if(edit){const url=new URL(edit.href);url.searchParams.set("page",String(i+1));edit.href=url.href}
      pages.forEach((p,j)=>{p.hidden=j!==i;p.classList.remove("playing");if(j!==i)p.querySelectorAll("audio,video").forEach(v=>v.pause())});
      const p=pages[i];void p.offsetWidth;p.classList.add("playing");
      stop=media(p,make);
      steps=stepper(p,()=>animate(p,motion.enterDiagram),(phase,total)=>{out.textContent=(i+1)+" / "+pages.length+(total?" · 단계 "+phase+"/"+total:"")},last?-1:0);
    }
    function shift(d){if(!steps.step(d)&&i+d>=0&&i+d<pages.length)go(i+d,d<0)}
    const interactive=t=>t.closest?.("button,a,video,audio,input,select,iframe,[data-vm],.studio-video,.atlas-hint");
    document.onkeydown=e=>{
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||e.isComposing||e.target.closest?.("input,select,video,audio"))return;
      if(e.key===" "&&interactive(e.target))return;
      if(["ArrowRight","ArrowDown","PageDown"," "].includes(e.key))shift(1);
      else if(["ArrowLeft","ArrowUp","PageUp"].includes(e.key))shift(-1);
      else if(e.key==="Home")go(0);else if(e.key==="End")go(pages.length-1,true);else return;
      e.preventDefault();
    };
    document.ontouchstart=e=>{start=e.touches[0].clientX;swiped=false};
    document.ontouchend=e=>{const d=e.changedTouches[0].clientX-start;if(!interactive(e.target)&&Math.abs(d)>60){swiped=true;shift(-Math.sign(d))}};
    document.onclick=e=>{if(swiped){swiped=false;return}if(!e.defaultPrevented&&e.target.closest(".plate")&&!interactive(e.target))shift(1)};
    document.querySelector("#prev").onclick=()=>shift(-1);
    document.querySelector("#next").onclick=()=>shift(1);
    document.querySelector("#full").onclick=()=>document.documentElement.requestFullscreen?.();
    document.querySelector("#studio-edit")?.addEventListener("click",()=>parent.postMessage({studioEdit:i},"*"));
    document.querySelector("#again").onclick=()=>go(i);
  `+'go('+String(Math.max(0,Math.floor(editingAt??0)))+');('+installAtlas.toString()+')(document,()=>{},[],make);';
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(code));
  const hash=btoa(String.fromCharCode(...new Uint8Array(digest)));
  return '<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\';script-src \'sha256-'+hash+'\';style-src \'unsafe-inline\';font-src data:;img-src data:;media-src data: https:;frame-src https://www.youtube-nocookie.com https://player.vimeo.com;base-uri \'none\'"><title>'+esc(deck.title)+'</title><style>'+pageStyle+atlasSkin+(font?'@font-face{font-family:StudioFont;src:url('+url(font[0])+')}':'')+
   'body{margin:0;background:#101820;height:100dvh;display:grid;place-items:center}.plate{width:min(100vw,177.77778dvh)}nav{position:fixed;bottom:8px;right:8px;background:#172e47;color:white;padding:5px;border-radius:16px;opacity:.86}nav:hover,nav:focus-within{opacity:1}nav button{background:none;border:0;color:white;font-size:18px;padding:8px}@page{size:16in 9in;margin:0}@media print{body{display:block;height:auto}nav{display:none}.plate,.plate[hidden]{display:block;width:100vw;break-after:page;print-color-adjust:exact}.plate .box{animation:none}}</style><body>'+pages+'<nav><button id="prev" aria-label="이전">‹</button><output></output><button id="next" aria-label="다음">›</button>'+(editingAt===undefined?"":'<button id="studio-edit">편집</button>')+'<button id="again" aria-label="다시 재생">↻</button><button id="full" aria-label="전체 화면">⛶</button></nav><script>'+code+'</script></body></html>';
}
