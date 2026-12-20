import { safeAdjustment, surface, directMarkup, directStyle, startDirectEditor, type Adjustments } from "../v2/directRuntime";
import { checkDeck, cleanSlides, deckId, encoder, freshId, passThrough, playerVersion } from "./document";
import { escape } from "../v2/htmlEscape";
import { installTone } from "../v2/tone";
import type { Files } from "./github";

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
  startDirectEditor(document);
  const stage=document.getElementById("stage")!;
  const pages=Array.from(stage.querySelectorAll<HTMLElement>(":scope > .slide"));
  const buttons=Array.from(document.querySelectorAll<HTMLButtonElement>("#web-pager button[data-turn]"));
  let page=initial;
  const sheets=pages.map(row=>row.querySelector<HTMLElement>(":scope > .sheet")!);
  const tone=installTone(document,"auto",()=>sheets[page-1],()=>sheets,()=>false,
    ()=>!window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  function fit(){
    const scale=Math.min(stage.clientWidth/1920,stage.clientHeight/1080);
    stage.style.setProperty("--scale",String(scale));
    stage.style.setProperty("--w",1920*scale+"px");
    stage.style.setProperty("--h",1080*scale+"px");
  }
  function saveText() {
    if(document.querySelector("#direct-review:not([hidden]),#stage.dragging"))return false;
    if(document.querySelector(".typing"))document.querySelector<HTMLButtonElement>('[data-format="save"]')?.click();
    return !document.querySelector(".typing");
  }
  function show(next:number) {
    if(!saveText())return;
    page=Math.min(pages.length,Math.max(1,next));
    pages.forEach((el,i)=>el.hidden=i!==page-1);
    buttons[0].disabled=page===1;
    buttons[1].disabled=page===pages.length;
    document.getElementById("web-count")!.textContent=page+" / "+pages.length;
    document.dispatchEvent(new Event("pagechange"));
    tone.sync();
    parent.postMessage({ultra:"page",page},"*");
    fit();
  }
  buttons[0].onclick=()=>show(page-1);
  buttons[1].onclick=()=>show(page+1);
  window.addEventListener("resize",fit);
  window.addEventListener("message",e=>{
    const m=e.data as {flush?:string}|null;
    if(e.source===parent&&typeof m?.flush==="string")parent.postMessage({ultra:"flushed",id:m.flush,ok:saveText()},"*");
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
  show(initial);
}

export function mountEditor(container:HTMLElement, html:string, initial:number, saved:unknown,
    onChange:(snapshot:unknown)=>void,onActivity?:()=>void,expectedURL?:string) {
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
  let failed=false;
  const wait=new Map<string,(ok:boolean)=>void>();
  const snapshot=()=>structuredClone(edits);
  function receive(e:MessageEvent) {
    if(!frame.contentWindow || e.source!==frame.contentWindow || e.origin!=="null")return;
    const m=e.data as {ultra?:string;page?:number;id?:string;ok?:boolean;__achmage?:string;key?:string;items?:unknown}|null;
    if(!m)return;
    if(m.ultra==="page" && m.page && Number.isInteger(m.page) && m.page<=pages.length && m.page>0)page=m.page;
    if(m.ultra==="active")onActivity?.();
    if(m.ultra==="flushed" && m.id)wait.get(m.id)?.(m.ok===true && !failed);
    if(m.__achmage!=="adjust" || !m.key || !/^w(0|[1-9]\d{0,5})$/.test(m.key))return;
    try {
      const sheet=pages[Number(m.key.slice(1))];
      const patch=safeAdjustment(m.items);
      if(!sheet || !surface(sheet).accepts(patch))throw error();
      if(Object.keys(patch).length)edits[m.key]=patch;
      else delete edits[m.key];
      onChange(snapshot());
      failed=false;
      frame.contentWindow.postMessage({__achmage:"adjust-result",message:"변경사항 적용됨"},"*");
    } catch {
      failed=true;
      frame.contentWindow.postMessage({__achmage:"adjust-result",message:"변경사항을 확인하세요. 게시가 보류됩니다."},"*");
    }
  }
  win.addEventListener("message",receive);
  const plate=doc.getElementById("tone-plate")?.textContent??"";
  const alternate=plate && !/[<>]/.test(plate)?'<style id="tone-plate">'+plate+'</style>':"";
  frame.srcdoc='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="referrer" content="no-referrer">'+
    '<link rel="stylesheet" href="'+escape(href.href)+'" integrity="'+escape(stylesheet!.integrity)+'" crossorigin="anonymous">'+
    alternate+'<style>'+directStyle+'#stage{min-height:0;display:grid;align-items:center}#web-pager{display:flex;align-items:center;justify-content:center;gap:8px;background:#11151a;color:#f9ead1;padding:5px;z-index:3}#web-pager button{min-width:44px;min-height:44px;white-space:nowrap}#web-pager button:disabled{opacity:.4}body:has(.typing) #web-pager{visibility:hidden}</style></head><body>'+
    directMarkup(edits,bases)+stage.outerHTML+
    '<nav id="web-pager" data-page="'+page+'"><button data-turn aria-label="이전 장">←</button><span id="web-count"></span><button data-turn aria-label="다음 장">→</button><button id="tone">명암</button><button id="tone-auto">자동</button></nav>'+
    '<script src="'+escape(code.src)+'" integrity="'+escape(code.integrity)+'" crossorigin="anonymous"></script></body></html>';
  container.replaceChildren(frame);
  return {
    page:()=>page,snapshot,
    flush:()=>new Promise<void>((resolve,reject)=>{
      const id=freshId();
      const timer=win.setTimeout(()=>wait.get(id)?.(false),4000);
      wait.set(id,ok=>{win.clearTimeout(timer);wait.delete(id);if(ok)resolve();else reject(error())});
      frame.contentWindow?.postMessage({flush:id},"*");
    }),
    destroy(){
      win.removeEventListener("message",receive);
      for(const finish of wait.values())finish(false);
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
