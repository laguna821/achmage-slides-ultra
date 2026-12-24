import {projectVersion,validateExtras} from "./advanced";
import { strFromU8,strToU8,zipSync,unzipSync,type Zippable } from "fflate/browser";
import { chartNames,roles } from "../v3/profile";
import { kinds,uid,clone,type Deck,type Asset,type Assets,type Slide,type Item,type Template } from "./model";
const mimeTypes=["image/png","image/jpeg","image/gif","image/webp","video/mp4","video/webm","audio/mpeg","audio/wav","font/woff2"];
const maxBytes=160*1024*1024;
const validId=(x:unknown)=>typeof x==="string"&&/^[A-Za-z0-9_-]{1,100}$/.test(x);
const color=(x:string)=>typeof x==="string"&&/^#[0-9a-f]{6}$/i.test(x);
function check(test:unknown,msg="올바른 프로젝트 형식이 아닙니다."):asserts test {
  if(!test)throw Error(msg);
}
function unique(rows:{id:string}[]){
  check(rows.every(r=>validId(r.id))&&new Set(rows.map(r=>r.id)).size===rows.length,"잘못되었거나 중복된 식별자입니다.");
}
export async function putAsset(assets:Assets,mime:string,data:Uint8Array<ArrayBuffer>){
  check(mimeTypes.includes(mime)&&data.length<maxBytes,"지원하지 않는 자산 형식 또는 크기입니다.");
  const key="a"+Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),x=>x.toString(16).padStart(2,"0")).join("");
  assets.set(key,{mime,data});return key;
}
export function decodeBytes(content:string){return Uint8Array.from(atob(content),c=>c.charCodeAt(0))}
export function dataUrl(asset:Asset){
  let binary="";
  for(let i=0;i<asset.data.length;i+=8192)binary+=String.fromCharCode(...asset.data.subarray(i,i+8192));
  return "data:"+asset.mime+";base64,"+btoa(binary);
}
function checkSlot(e:Template["slots"][number]){
  check(kinds.includes(e.kind)&&["title","body","source"].includes(e.role)&&typeof e.variant==="string"&&e.variant.length<128);
  check([e.x,e.y,e.w,e.h,e.size,e.rotation,e.delay,e.duration].every(Number.isFinite));
  check(e.x>=0&&e.y>=0&&e.h>0&&e.w>0&&e.x+e.w<=100.01&&e.y+e.h<=100.01&&e.size>=8&&e.size<=200&&Math.abs(e.rotation)<=360);
  check(e.duration>=0&&e.duration<=30000&&e.delay>=0&&e.delay<=60000);
  check(color(e.color)&&(e.fill==="transparent"||color(e.fill))&&["auto","none","fade","rise","reveal"].includes(e.motion)&&["left","center","right"].includes(e.align));
}
function checkItem(e:Item,assets:Assets){
  checkSlot(e);validateExtras(e);
  check(typeof e.text==="string"&&typeof e.locked==="boolean"&&typeof e.hidden==="boolean");
  check(!e.asset||(validId(e.asset)&&assets.has(e.asset)));
  check(!e.chart||Object.hasOwn(chartNames,e.chart));
  check(!e.roles||e.roles.every(x=>Object.hasOwn(roles,x)));
  check(e.whole===undefined||typeof e.whole==="boolean");
  check(e.rows.length===e.rowIds.length&&e.rows.length<=2001&&e.rows.every(r=>Array.isArray(r)&&r.length<=100&&r.length===e.rows[0].length&&r.every(c=>typeof c==="string")));
  unique(e.rowIds.map(id=>({id})));
  if(e.tones!==undefined){
    check(e.tones!==null&&typeof e.tones==="object"&&!Array.isArray(e.tones));
    const rows=new Set(e.rowIds.map(id=>"row-"+id));
    for(const [key,value] of Object.entries(e.tones))check(color(value)&&(rows.has(key)||/^(?:ink|key|accent|border|head-ink|node-text|inside|stripe|series-(?:[1-4]|muted))$/.test(key)),"잘못된 색상 설정입니다.");
  }
  check(!e.widths||e.widths.every(w=>Number.isFinite(w)&&w>0&&w<=100));
  check(e.nodes.length<=500&&e.edges.length<=900);unique(e.nodes);unique(e.edges);
  check(e.nodes.every(n=>typeof n.label==="string"&&[n.x,n.y].every(v=>Number.isFinite(v)&&v>=0&&v<=100)&&(!n.color||color(n.color))));
  const ids=new Set(e.nodes.map(n=>n.id));
  check(e.edges.every(l=>ids.has(l.from)&&ids.has(l.to)&&typeof l.label==="string"&&(!l.target||e.edges.some(x=>x.id===l.target))));
}
export function validateDeck(d:Deck,assets:Assets) {
  check(validId(d.id)&&validId(d.revision)&&typeof d.source==="string"&&typeof d.title==="string"&&d.slides.length>0&&d.slides.length<=3000);
  if(d.publication)check(Number.isSafeInteger(d.publication.siteId)&&typeof d.publication.name==="string"&&[d.publication.id,d.publication.revision].every(x=>typeof x==="string"&&/^[0-9a-f]{16}$/.test(x)));
  unique(d.slides);unique(d.slides.flatMap(s=>s.items));
  for(const s of d.slides) {
    check(color(s.paper)&&color(s.accent)&&typeof s.layout==="string"&&s.items.length<=500);
    if(s.scene){
      const b=s.scene;
      check(typeof b.key==="string"&&b.key.length<=160&&color(b.ink)&&typeof b.mode==="string"&&b.mode.length<30);
      check([b.opacity,b.wash].every(n=>Number.isFinite(n)&&n>=0&&n<=1));
      check(!b.image||(validId(b.image)&&assets.get(b.image)?.mime.startsWith("image/")));
    }
    s.items.forEach(e=>checkItem(e,assets));
  }
  for(const t of d.templates){check(typeof t.name==="string"&&color(t.paper)&&color(t.accent)&&typeof t.layout==="string");t.slots.forEach(checkSlot)}
}
function projectFiles(d:Deck,assets:Assets) {
  validateDeck(d,assets);
  const files:Zippable={};
  const {source,...doc}=clone(d);
  const media:Record<string,string>={};
  for(const s of doc.slides)if(s.scene?.image)media[s.scene.image]=assets.get(s.scene.image)!.mime;
  for(const e of doc.slides.flatMap(s=>s.items)){
    if(e.rows.length){
      files["datasets/"+e.id+".json"]=strToU8(JSON.stringify(e.rows));e.rows=[];
    }
    if(e.asset)media[e.asset]=assets.get(e.asset)!.mime;
  }
  for(const [key,a] of assets)if(a.mime==="font/woff2")media[key]=a.mime;
  for(const key of Object.keys(media)) files["assets/"+key]=[assets.get(key)!.data,{level:0}];
  files["manifest.json"]=strToU8(JSON.stringify({format:"achmage-slides",version:projectVersion(d),revision:d.revision,media}));
  files["source.md"]=strToU8(source);
  files["deck.json"]=strToU8(JSON.stringify(doc));
  return files;
}
export function saveProject(d:Deck,assets:Assets) {
  const files=projectFiles(d,assets);
  const length=Object.values(files).reduce((n,v)=>n+(Array.isArray(v)?v[0] as Uint8Array:v as Uint8Array).length,0);
  check(length<maxBytes-1024*1024,"프로젝트 용량을 줄여 주세요.");
  return new Uint8Array(zipSync(files,{level:4}));
}
export async function openProject(bytes:Uint8Array){
  check(bytes.length<=maxBytes,"파일이 너무 큽니다.");
  let expanded=0;const names=new Set<string>();
  const files=unzipSync(bytes,{filter:f=>{
    check(/^(manifest\.json|deck\.json|source\.md|datasets\/[\w-]+\.json|assets\/a[0-9a-f]{64})$/.test(f.name)&&!names.has(f.name),"지원하지 않는 파일 경로입니다.");
    names.add(f.name);expanded+=f.originalSize;
    check(expanded<=maxBytes&&names.size<=10000,"압축 해제 크기 초과");return true;
  }});
  const json=(name:string):unknown=>{check(files[name]);return JSON.parse(strFromU8(files[name])) as unknown};
  const m=json("manifest.json") as {format:string;version:number;revision:string;media:Record<string,string>};
  check(m.format==="achmage-slides"&&Number.isInteger(m.version)&&m.version>=1,"알 수 없는 프로젝트입니다.");
  const assets:Assets=new Map();
  for(const [id,mime] of Object.entries(m.media)){
    const bytes=files["assets/"+id];
    check(bytes&&await putAsset(assets,mime,new Uint8Array(bytes))===id,"자산이 손상되었습니다.");
  }
  const d=json("deck.json") as Deck;
  check(files["source.md"]&&m.revision===d.revision);
  d.source=strFromU8(files["source.md"]);
  for(const e of d.slides.flatMap(s=>s.items)){
    const path="datasets/"+e.id+".json";
    if(files[path])e.rows=json(path) as string[][];
  }
  validateDeck(d,assets);
  return {deck:d,assets,version:m.version,readonly:m.version>2};
}
// A slide changed on both devices is never resolved by timestamps or array position.
export function merge(base:Deck,local:Deck,remote:Deck) {
  check(base.id===local.id&&base.id===remote.id,"같은 프로젝트만 비교할 수 있습니다.");
  const conflicts:string[]=[];
  const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
  function pick<T>(key:string,a:T,b:T,c:T):T {
    if(same(a,b))return c;
    if(!same(a,c)&&!same(b,c))conflicts.push(key);
    return b;
  }
  const merged=clone(local);
  merged.source=pick("원고",base.source,local.source,remote.source);
  merged.templates=pick("템플릿",base.templates,local.templates,remote.templates);
  merged.title=pick("제목",base.title,local.title,remote.title);
  const seq=(d:Deck)=>d.slides.map(s=>s.id);
  const order=pick("장표 순서",seq(base),seq(local),seq(remote));
  const index=(d:Deck)=>new Map(d.slides.map(s=>[s.id,s]));
  const a=index(base),b=index(local),c=index(remote);
  const slides=new Map<string,Slide>();
  for(const id of new Set([...a.keys(),...b.keys(),...c.keys()])){
    const result=pick(id,a.get(id),b.get(id),c.get(id));
    if(result)slides.set(id,result);
  }
  merged.slides=order.flatMap(id=>slides.get(id)??[]);
  merged.revision=uid();
  return {merged,conflicts};
}
