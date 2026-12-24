import { safeAdjustment, surface, directMarkup, directStyle, startDirectEditor, type Adjustments } from "../v2/directRuntime";
import { checkDeck, cleanSlides, deckId, encoder, freshId, passThrough, playerVersion } from "./document";
import { escape } from "../v2/htmlEscape";
import { installTone } from "../v2/tone";
import { makeElement } from "../v2/dom";
import { motionEngine, stageMotion } from "../v2/motion";
import { installInteractions } from "../v2/interaction";
import { installAtlas } from "../v3/explorer";
import { installRoutes } from "../v3/routes";
import type { Files } from "./github";
import { captureScene, type Project } from "../studio7/scene";
import { dataUrl,validateDeck } from "../studio7/project";

// The credentials and the rendered slide elements never share a JS realm.
// The only data accepted from the sandbox are bounded edits to known sheets.
function parse(html:string) {
  const doc=new DOMParser().parseFromString(html,"text/html");
  const revision=doc.querySelector<HTMLMetaElement>('meta[name="ultra-revision"]');
  if (!revision || !deckId.test(revision.content) ||
      doc.querySelector<HTMLMetaElement>('meta[name="ultra-player"]')?.content!==playerVersion)
    throw Error("이 발표는 현재 편집기와 호환되지 않습니다.");
  const stage=checkDeck(doc);
  const pages=Array.from(stage.querySelectorAll<HTMLElement>(":scope > .slide > .sheet"));
  if (pages.some((sheet,i)=>sheet.dataset.key!=="w"+i)) throw Error("공개본의 장 구성이 바뀌었습니다.");
  return {doc,stage,pages,revision};
}

function adjustments(pages:HTMLElement[],raw:unknown) {
  if (raw===undefined || raw===null) return {};
  if (typeof raw!=="object" || Array.isArray(raw)) throw Error("임시 저장본을 읽을 수 없습니다.");
  const result:Adjustments={};
  for(const [key,items] of Object.entries(raw)) {
    if (!/^w(0|[1-9]\d{0,5})$/.test(key) || !pages[Number(key.slice(1))]) throw Error("슬라이드가 변경되었습니다.");
    const patch=safeAdjustment(items);
    if (Object.keys(patch).length) result[key]=patch;
  }
  return result;
}

// Runs only in the opaque-origin frame. It never receives a token, password,
// repository settings, or access to the parent's document or storage.
export function startFrame() {
  const initial=Number(document.getElementById("web-pager")!.dataset.page);
  // Restore the draft before installing controls on the final chart nodes.
  const editor=startDirectEditor(document);
  const stage=document.getElementById("stage")!;
  const pages=Array.from(stage.querySelectorAll<HTMLElement>(":scope > .slide"));
  const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>("#web-pager button[data-turn]"));
  const replay=document.querySelector<HTMLButtonElement>("#web-pager #replay")!;
  let page=initial;
  const sheets=pages.map(row=>row.querySelector<HTMLElement>(":scope > .sheet")!);
  const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
  const reduced=stage.dataset.reduceMotion==="true";
  const enabled=()=>!reduced && !motion.matches && !document.hidden && !editor.pending();
  const tone=installTone(document,"auto",()=>sheets[page-1],()=>sheets,()=>false,enabled);
  // Use the same playback layers as the viewer. Navigation and drag gestures
  // belong to this editor, so we don't load the public document's script.
  const entrance=stageMotion(document,motionEngine(),enabled,makeElement);
  installAtlas(document,entrance.stop,[],makeElement);
  const graph=installRoutes(document,entrance.stop,makeElement);
  const clearParts=installInteractions(document,enabled,entrance.stop);
  function stop() {
    entrance.stop();
    tone.cancel();
    graph.clear();
    clearParts();
  }
  function updateMotion() {
    const active=enabled();
    document.body.classList.toggle("active",active);
    document.body.classList.toggle("reactive",active);
    replay.disabled=!active;
    if(!active)stop();
  }
  let editing=false;
  function editState() {
    const pending=editor.pending();
    if(pending===editing)return;
    editing=pending;
    updateMotion();
    parent.postMessage({ultra:"editing",pending},"*");
  }
  document.addEventListener("asu-edit-state",editState);
  document.addEventListener("visibilitychange",updateMotion);
  motion.addEventListener("change",updateMotion);
  window.addEventListener("pagehide",stop);
  replay.onclick=()=>{
    if(!enabled())return;
    stop();
    entrance.start(sheets[page-1]);
  };
  function fit(){
    const scale=Math.min(stage.clientWidth/1920,stage.clientHeight/1080);
    stage.style.setProperty("--scale",String(scale));
    stage.style.setProperty("--w",1920*scale+"px");
    stage.style.setProperty("--h",1080*scale+"px");
  }
  function flush() {
    const ok=editor.flush();
    editState();
    return ok && !editing;
  }
  function show(next:number) {
    if(!flush())return;
    entrance.stop();
    document.dispatchEvent(new Event("pagechange"));
    page=Math.min(pages.length,Math.max(1,next));
    pages.forEach((el,i)=>el.hidden=el.inert=i!==page-1);
    buttons[0].disabled=page===1;
    buttons[1].disabled=page===pages.length;
    document.getElementById("web-count")!.textContent=page+" / "+pages.length;
    tone.sync();
    parent.postMessage({ultra:"page",page},"*");
    fit();
    entrance.start(sheets[page-1]);
  }
  buttons[0].onclick=()=>show(page-1);
  buttons[1].onclick=()=>show(page+1);
  window.addEventListener("resize",fit);
  window.addEventListener("message",e=>{
    const m=e.data as {flush?:string;capture?:string;css?:string;title?:string;media?:Record<string,string>}|null;
    if(e.source===parent&&m?.capture&&typeof m.css==="string"&&m.media){
      const {capture,css,media,title}=m;
      stop();
      const images=Array.from(stage.querySelectorAll("img"),img=>({img,src:img.getAttribute("src")}));
      const original=getComputedStyle(sheets.find(s=>s.dataset.backdrop)??sheets[0]).getPropertyValue("--plate").trim();
      const background=original.replace(/https?:[^"')\s]+/g,value=>media[value]??value);
      for(const {img,src} of images)if(src&&media[src])img.src=media[src];
      void captureScene({doc:document,published:true,state:{css,background,pages,reduce:reduced}},"",title??"발표").then(({project})=>{
        if(project.deck.slides.some((s,i)=>!s.items.length&&sheets[i].querySelector(".area")?.textContent?.trim()))throw Error();
        validateDeck(project.deck,project.assets);
        parent.postMessage({ultra:"captured",id:capture,project},"*");
      }).catch(()=>parent.postMessage({ultra:"captured",id:capture},"*")).finally(()=>{
        for(const {img,src} of images)if(src)img.setAttribute("src",src);
      });
    }
    if(e.source===parent&&typeof m?.flush==="string")parent.postMessage({ultra:"flushed",id:m.flush,ok:flush()},"*");
  });
  for(const type of ["pointerdown","keydown","input"]) document.addEventListener(type,e=>{
    if(e.isTrusted) parent.postMessage({ultra:"active"},"*");
  },true);
  document.addEventListener("keydown",e=>{
    if (!e.defaultPrevented && !e.isComposing && !e.ctrlKey && !e.metaKey && !e.altKey &&
      e.code==="KeyD" && !e.repeat && !document.querySelector(".typing") &&
      !(e.target as Element)?.closest("input,textarea,select,[contenteditable]")) {
      e.preventDefault();
      tone.flip();
      return;
    }
    if(e.defaultPrevented || document.querySelector(".typing,.chosen") || (e.target as Element)?.closest("input,textarea,select"))return;
    if(e.key==="ArrowRight"||e.key==="PageDown")show(page+1);
    if(e.key==="ArrowLeft"||e.key==="PageUp")show(page-1);
  });
  updateMotion();
  show(initial);
}

export function mountEditor(container:HTMLElement, html:string, initial:number, saved:unknown,
    onChange:(snapshot:unknown)=>void,onActivity?:()=>void,expectedURL?:string,onEditing?:(pending:boolean)=>void) {
  const {doc,stage,pages}=parse(html);
  if(expectedURL && doc.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content!==expectedURL)
    throw Error("주소와 공개본이 일치하지 않습니다.");
  const host=container.ownerDocument;
  const win=host.defaultView!;
  const code=host.querySelector<HTMLScriptElement>("#studio-code");
  if(!code?.integrity || !code.src)throw Error("편집기 설치 상태를 확인하세요.");
  // Never copy a script or event attribute from the published document.
  cleanSlides(doc);
  const edits:Adjustments=adjustments(pages,saved);
  const bases:Record<string,string>={};
  for (const [key,patch] of Object.entries(edits)) {
    const sheet=pages[Number(key.slice(1))];
    if(!surface(sheet).accepts(patch))throw Error("임시 저장본의 원본이 다릅니다.");
    bases[key]=sheet.outerHTML;
  }
  const stylesheet=doc.querySelector<HTMLLinkElement>('link[rel="stylesheet"]');
  const href=new URL(stylesheet?.getAttribute("href")||"about:blank");
  const root=new URL("../",win.location.href);
  if (href.origin!==root.origin || !href.href.startsWith(root.href+"assets/player/v6-") ||
      !/\/v6-[a-f0-9]{64}\.css$/.test(href.pathname) || !/^sha256-[a-zA-Z0-9+/]+=*$/.test(stylesheet?.integrity||""))
    throw Error("발표 스타일이 올바르지 않습니다.");
  const frame=host.createElement("iframe");
  frame.setAttribute("sandbox","allow-scripts");
  frame.referrerPolicy="no-referrer";
  frame.title="슬라이드 편집";
  const error=()=>Error("편집 중인 내용을 먼저 적용하거나 취소하세요.");
  let page=Math.min(pages.length,Math.max(1,Math.trunc(initial)||1));
  const rejected=new Set<string>();
  const wait=new Map<string,(ok:boolean)=>void>();
  const captures=new Map<string,(p?:Project)=>void>();
  const snapshot=()=>structuredClone(edits);
  function receive(e:MessageEvent) {
    if(!frame.contentWindow || e.source!==frame.contentWindow || e.origin!=="null")return;
    const m=e.data as {ultra?:string;page?:number;id?:string;ok?:boolean;pending?:boolean;__achmage?:string;key?:string;items?:unknown}|null;
    if(!m)return;
    if(m.ultra==="captured"&&m.id)captures.get(m.id)?.((e.data as {project?:Project}).project);
    if(m.__achmage!=="adjust") {
      if(m.ultra==="page" && m.page && Number.isInteger(m.page) && m.page<=pages.length && m.page>0)page=m.page;
      if(m.ultra==="active")onActivity?.();
      if(m.ultra==="editing" && typeof m.pending==="boolean")onEditing?.(m.pending);
      // A successful edit on a different slide cannot clear a rejected patch.
      if(m.ultra==="flushed" && m.id)wait.get(m.id)?.(m.ok===true && rejected.size===0);
      return;
    }
    const sheet=typeof m.key==="string" && /^w(0|[1-9]\d{0,5})$/.test(m.key) ? pages[Number(m.key.slice(1))] : undefined;
    const key=sheet?.dataset.key;
    try {
      if(!sheet || !key)throw error();
      const patch=safeAdjustment(m.items);
      if(!surface(sheet).accepts(patch))throw error();
      if(Object.keys(patch).length)edits[key]=patch;
      else delete edits[key];
      onChange(snapshot());
      rejected.delete(key);
      frame.contentWindow.postMessage({__achmage:"adjust-result",message:"변경사항 적용됨"},"*");
    } catch {
      rejected.add(key ?? "unknown");
      frame.contentWindow.postMessage({__achmage:"adjust-result",message:"변경사항을 확인하세요. 게시가 보류됩니다."},"*");
    }
  }
  win.addEventListener("message",receive);
  const plate=doc.getElementById("tone-plate")?.textContent??"";
  const alternate=plate && !/[<>]/.test(plate)?'<style id="tone-plate">'+plate+'</style>':"";
  frame.srcdoc='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer">'+
    '<link rel="stylesheet" href="'+escape(href.href)+'" integrity="'+escape(stylesheet!.integrity)+'" crossorigin="anonymous">'+
    alternate+'<style>'+directStyle+'#stage{min-height:0;display:grid;align-items:center}#web-pager{display:flex;align-items:center;justify-content:safe center;gap:clamp(2px,1.5vw,8px);background:#11151a;color:#f9ead1;padding:5px;z-index:3;white-space:nowrap;overflow-x:auto}#web-pager button{min-width:44px;min-height:44px;padding-inline:9px;flex:none}#web-pager button:disabled{opacity:.4}body:has(.typing) #web-pager{visibility:hidden}</style></head><body>'+
    directMarkup(edits,bases)+stage.outerHTML+
    '<nav id="web-pager" data-page="'+page+'"><button data-turn aria-label="이전 장">←</button><span id="web-count"></span><button data-turn aria-label="다음 장">→</button><button id="replay" title="이 장의 동작 다시 재생" aria-label="동작 다시 재생">↻</button><button id="tone">명암</button><button id="tone-auto">자동</button></nav>'+
    '<script src="'+escape(code.src)+'" integrity="'+escape(code.integrity)+'" crossorigin="anonymous"></script></body></html>';
  container.replaceChildren(frame);
  return {
    page:()=>page,snapshot,
    async capture(){
      // Same-origin, content-addressed presentation assets only. Never send authorization.
      const response=await win.fetch(href.href,{integrity:stylesheet!.integrity,credentials:"omit",redirect:"error"});
      if(!response.ok)throw Error("발표 스타일을 읽을 수 없습니다.");
      const css=await response.text();
      const media:Record<string,string>={};
      const addresses=new Set((css+"\n"+plate+"\n"+stage.outerHTML).match(/https?:\/\/[^"'\s()<>]+\/assets\/player\/v6-[a-f0-9]{64}\.(?:png|jpeg|webp|gif)/g));
      for(const url of addresses){
        if(!url.startsWith(root.href+"assets/player/"))continue;
        const match=/\/v6-([a-f0-9]{64})\.(png|jpeg|webp|gif)$/.exec(url)!;
        const digest=btoa(String.fromCharCode(...match[1].match(/../g)!.map(v=>parseInt(v,16))));
        const result=await win.fetch(url,{credentials:"omit",redirect:"error",integrity:"sha256-"+digest});
        if(!result.ok)throw Error("공개 이미지 파일을 읽을 수 없습니다.");
        media[url]=dataUrl({mime:"image/"+match[2],data:new Uint8Array(await result.arrayBuffer())});
      }
      return new Promise<Project>((resolve,reject)=>{
        const id=freshId();
        const timer=win.setTimeout(()=>captures.get(id)?.(),45000);
        captures.set(id,project=>{
          win.clearTimeout(timer);captures.delete(id);
          try{
            if(!project||project.deck.slides.length!==pages.length)throw Error();
            validateDeck(project.deck,project.assets);resolve(project);
          }catch{reject(Error("기존 장표 전체를 불러오지 못했습니다. 기존 편집본은 유지됩니다."))}
        });
        frame.contentWindow?.postMessage({capture:id,css,title:doc.title,media},"*");
      });
    },
    flush:()=>new Promise<void>((resolve,reject)=>{
      const id=freshId();
      const timer=win.setTimeout(()=>wait.get(id)?.(false),4000);
      wait.set(id,ok=>{win.clearTimeout(timer);wait.delete(id);if(ok)resolve();else reject(error())});
      frame.contentWindow?.postMessage({flush:id},"*");
    }),
    destroy(){
      win.removeEventListener("message",receive);
      for(const finish of wait.values())finish(false);
      for(const finish of captures.values())finish();
      frame.remove();
    },
  };
}

export async function buildWebUpdate(html:string,saved:unknown,id:string):Promise<Files> {
  const {doc,pages,revision}=parse(html);
  const canonical=doc.querySelector<HTMLMetaElement>('meta[property="og:url"]')?.content;
  if(!deckId.test(id) || !canonical || !new URL(canonical).pathname.endsWith("/d/"+id+"/"))
    throw Error("공유 주소가 일치하지 않습니다.");
  for(const [key,patch] of Object.entries(adjustments(pages,saved))){
    const sheet=pages[Number(key.slice(1))];
    const state=surface(sheet);
    if(!state.accepts(patch))throw Error("이 슬라이드의 내용이 변경되었습니다.");
    state.draw(patch);
    state.finalize();
  }
  cleanSlides(doc);
  revision.content=freshId();
  const published=doc.querySelector<HTMLMetaElement>('meta[name="ultra-published"]');
  if(published)published.content=new Date().toISOString();
  return {["d/"+id+"/index.html"]:encoder.encode(passThrough(doc))};
}
