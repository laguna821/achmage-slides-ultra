import {deckUrl,type Repo,type Files} from "./github";
import {deckId,encoder,freshId} from "./document";
import {blank,clone,type Item,type Slide,type Assets} from "../studio7/model";
import {dataUrl,decodeBytes,putAsset,validateDeck} from "../studio7/project";
import {exportPresentation} from "../studio7/render";
import {flattenPhotos} from "../studio7/pictures";
import type {Project} from "../studio7/scene";
import {escape} from "../v2/htmlEscape";
import {publicFont,registered} from "./web";

// Only public, visible presentation data crosses this boundary. Do not ship a
// project archive, the note, the design library or source-to-element bindings.
function visible(e:Item):Item {
  const {id,kind,role,variant,x,y,w,h,color,fill,size,bold,align,motion,delay,duration,rotation,locked,
    tones,group,subgroups,shadow,outline,stroke,font,cue}=e;
  const item:Item={id,kind,role,variant,x,y,w,h,color,fill,size,bold,align,motion,delay,duration,rotation,
    locked,tones,group,subgroups,shadow,outline,stroke,font,cue,hidden:false,
    text:"",rows:[],rowIds:[],nodes:[],edges:[]};
  if(kind==="chart"||kind==="table"){
    item.rows=e.rows.map(r=>r.slice());item.rowIds=e.rowIds;item.focus=e.focus;
    if(kind==="chart"){
      item.roles=e.roles;item.whole=e.whole;item.chart=e.chart;item.chartStyle=e.chartStyle?.hideTitle?{...e.chartStyle,name:undefined}:e.chartStyle;
    }else{
      item.widths=e.widths;item.sheet=e.sheet;
      // Merging hides the non-anchor cells, which may still have private values.
      if(e.sheet)for(const span of e.sheet.spans)for(const r of span.rows)for(const c of span.cols){
        if(r!==span.rows[0]||c!==span.cols[0])item.rows[e.rowIds.indexOf(r)][e.sheet.cols.indexOf(c)]="";
      }
    }
  }else if(kind==="graph"){
    item.nodes=e.nodes.map(({id,label,x,y,color})=>({id,label,x,y,color}));
    item.edges=e.edges.map(({id,from,to,dashed,label,target})=>({id,from,to,dashed,label,target}));
  }else if(kind==="image"||kind==="media"){
    item.asset=e.asset;
    if(kind==="media"&&(variant==="url"||!e.asset))item.text=e.text;
    if(kind==="image"&&e.alt&&!/(?:[/\\]|\.md$|\.(?:png|jpe?g|gif|webp)$)/i.test(e.alt))item.alt=e.alt;
  }else{
    item.text=e.text;
    if(kind==="list")item.focus=e.focus;
  }
  return item;
}

function projection(slides:Slide[]):Slide[]{
  return slides.map(({id,paper,accent,layout,scene,items},index)=>({
    id,paper,accent,layout,scene:scene&&{image:scene.image,ink:scene.ink,opacity:scene.opacity,
      wash:scene.wash,mode:scene.mode,key:"w"+index},items:items.filter(e=>!e.hidden).map(visible)
  }));
}

const marker='<meta name="ultra-player" content="7">';
export function isPublic7(html:string){return html.slice(0,4096).includes(marker)}
const unsafe=/(?:obsidian:\/\/|file:\/\/\/|github_pat_[a-z0-9_]{30,}|gh[pousr]_[a-z0-9]{26,})/i;
const media=/data:(image\/(?:jpeg|png|webp|gif)|video\/(?:mp4|webm)|audio\/(?:mpeg|wav)|font\/woff2);base64,([a-z0-9+/=]+)/gi;

export async function publicPresentation(doc:Document,project:Project,title=project.deck.title){
  validateDeck(project.deck,project.assets);
  const {deck,urls}=await flattenPhotos(doc,project.deck,project.assets);
  const assets=new Map(project.assets);
  for(const e of deck.slides.flatMap(s=>s.items)){
    const cropped=e.asset&&urls.get(e.asset);
    if(cropped)e.asset=await putAsset(assets,"image/png",decodeBytes(cropped.split(",")[1]));
  }
  const clean=blank(title.trim());
  clean.slides=projection(deck.slides);
  if(!clean.title||clean.title.length>240)throw Error("공개 제목을 1~240자로 입력하세요.");
  validateDeck(clean,assets);
  const model=JSON.stringify(clean.slides).replaceAll("<","\\u003c").replaceAll(">","\\u003e").replaceAll("&","\\u0026");
  if(unsafe.test(model))throw Error("공개할 수 없는 경로나 인증 정보가 있습니다.");
  let html=await exportPresentation(clean,assets,undefined,doc);
  const font=[...assets].find(([,v])=>v.mime==="font/woff2");
  if(!font||font[0]==="a"+registered){
    html=html.replace("font-src data:;","font-src data: "+new URL(publicFont).origin+";");
    if(font)html=html.replace(dataUrl(font[1]),publicFont);
    else html=html.replace("</style><body>",'@font-face{font-family:StudioFont;src:url("'+publicFont+'");font-display:swap}</style><body>');
  }
  // Repeated full-size backgrounds would otherwise grow with every slide.
  const shared=new Map<string,string>();
  html=html.replace(/<img alt="" class="backdrop" style="opacity:([^"]+)" src="(data:image\/[^"]+)">/g,(_,opacity:string,url:string)=>{
    if(!shared.has(url))shared.set(url,"shared-bg-"+shared.size);
    return '<div class="backdrop '+shared.get(url)+'" style="opacity:'+opacity+'"></div>';
  });
  const style=Array.from(shared,([url,key])=>"."+key+"{background:center/cover no-repeat url("+url+")}").join("");
  html=html.replace("</style><body>",()=>style+'</style><body><template id="public-slides-7">'+model+'</template>');
  if(unsafe.test(html))throw Error("공개할 수 없는 경로나 인증 정보가 있습니다.");
  return html;
}

export function publicIndex(repo:Repo,id:string,revision:string,html:string){
  const url=deckUrl(repo,id);
  if(!deckId.test(revision)||!html.includes('<template id="public-slides-7">'))throw Error("공개본을 확인하세요.");
  const title=html.match(/<title>([^<]*)<\/title>/)?.[1]??"Slides";
  const head='<head><meta charset="utf-8"><meta name="ultra-revision" content="'+revision+'">'+marker+
    '<meta name="ultra-published" content="'+new Date().toISOString()+'"><meta name="referrer" content="no-referrer">'+
    '<meta property="og:title" content="'+title+'"><meta property="og:type" content="website">'+
    '<meta property="og:url" content="'+escape(url)+'"><meta property="og:image" content="'+escape(repo.root+'assets/brand/titanium-gold.png')+'">';
  const link='<a id="ultra-edit" target="_blank" rel="noopener noreferrer" style="color:inherit;padding:8px;white-space:nowrap" href="../../studio/?deck='+id+'">슬라이드 편집</a>';
  return html.replace('<meta charset="utf-8">',()=>head).replace("</style><body>","</style></head><body>").replace("</nav><script>",()=>link+"</nav><script>");
}

export async function sharedFiles(doc:Document,repo:Repo,id:string,project:Project,title?:string):Promise<Files>{
  const html=await publicPresentation(doc,project,title);
  return {["d/"+id+"/index.html"]:encoder.encode(publicIndex(repo,id,freshId(),html))};
}

export async function openPublic7(html:string,url:string):Promise<Project>{
  // Read data only. Never attach an element or execute code from a published page.
  const head=html.slice(0,html.indexOf("</head>"));
  if(!isPublic7(html)||!head.includes('<meta property="og:url" content="'+escape(url)+'">'))throw Error("공개 주소가 일치하지 않습니다.");
  const match=/<template id="public-slides-7">([^<]*)<\/template>/.exec(html);
  if(!match)throw Error("편집용 장표 구성을 확인하세요.");
  const title=new DOMParser().parseFromString(head.match(/<title>[^<]*<\/title>/)?.[0]??"","text/html").title;
  const deck=blank(title),assets:Assets=new Map();
  deck.slides=JSON.parse(match[1]) as Slide[];
  const seen=new Set<string>();
  for(const [uri,mime,raw] of html.replace(match[0],"").matchAll(media)){
    if(seen.has(uri))continue;
    seen.add(uri);await putAsset(assets,mime,decodeBytes(raw));
  }
  validateDeck(deck,assets);
  deck.slides=projection(deck.slides);
  validateDeck(deck,assets);
  return {deck,assets};
}

// Device-only drafts retain hidden elements, cropped sources and undoable settings.
// Binary data is encoded once per content hash, not once per element.
export type FullDraft={studio7:true;checkpoint?:boolean;deck:Project["deck"];media:Record<string,string>};
export function fullDraft(project:Project):FullDraft{
  const {deck,assets}=project;
  validateDeck(deck,assets);
  const used=new Set(deck.slides.flatMap(s=>[s.scene?.image,...s.items.map(e=>e.asset)]));
  const media=Object.fromEntries([...assets].filter(([id,a])=>used.has(id)||a.mime==="font/woff2").map(([id,a])=>[id,dataUrl(a)]));
  return {studio7:true,deck:clone(deck),media};
}
export function isDraft7(value:unknown):value is FullDraft{return !!value&&typeof value==="object"&&"studio7" in value&&value.studio7===true}
export async function restoreDraft7(value:FullDraft):Promise<Project>{
  const assets:Assets=new Map();
  for(const [key,uri] of Object.entries(value.media)){
    const [header,bytes]=uri.split(",");
    if(!bytes||await putAsset(assets,header.slice(5,-7),decodeBytes(bytes))!==key)throw Error("초안의 첨부 파일을 확인하세요.");
  }
  const deck=clone(value.deck);
  validateDeck(deck,assets);
  return {deck,assets};
}
