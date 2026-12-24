import { cleanSlides, encoder, freshId, passThrough, playerVersion } from "./document";
import { deckUrl, type Files, type Repo } from "./github";
import { makeElement } from "../v2/dom";

export const registered = "9599f12fd42fc0bce1cd50b47a0c022e108d7aa64dd0d1bb0ed44f3282d900b4";
export const publicFont="https://achmage-fonts.laguna821-c08.workers.dev/fonts/"+registered+".woff2";
export const brandPath = "assets/brand/titanium-gold.png";

async function digest(bytes: Uint8Array) {
  const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",new Uint8Array(bytes)));
  return { hex:Array.from(hash,b=>b.toString(16).padStart(2,"0")).join(""),
    integrity:"sha256-"+btoa(String.fromCharCode(...hash)) };
}

function launch() {
  document.getElementById("ultra-edit")!.addEventListener("click",()=>{
    const url = new URL(document.querySelector<HTMLMetaElement>('meta[property="og:url"]')!.content);
    const id=url.pathname.split("/").at(-2)!;
    const editor = new URL("../../studio/", url);
    editor.searchParams.set("deck",id);
    editor.searchParams.set("page", String((window as Window & {achmageSlideNumber?:number}).achmageSlideNumber ?? 1));
    window.open(editor.href,"_blank","noopener,noreferrer");
  });
}

/** Called only by the local exporter, never by a page containing credentials.
 * Split media and fonts before parsing so long base64 attributes aren't doubled. */
export async function webFiles(repo:Repo, id:string, title:string, offline:string) {
  const url = deckUrl(repo,id);
  const files:Files={};
  const revision=freshId();
  if (!title.trim() || title.length>240) throw Error("공개 제목을 1~240자로 입력하세요.");
  const addresses=new Map<string,string>();
  const pattern=/data:(font\/woff2?|image\/(?:png|jpeg|webp|gif|avif|svg\+xml));base64,([A-Za-z0-9+/=]+)/g;
  // Never publish inline SVG as an executable document on the credential origin.
  for (const [data,mime,encoded] of offline.matchAll(pattern)) {
    if (addresses.has(data) || mime.endsWith("svg+xml")) continue;
    const bytes=Uint8Array.from(atob(encoded),c=>c.charCodeAt(0));
    const {hex}=await digest(bytes);
    if (hex===registered) {
      addresses.set(data,publicFont);
      continue;
    }
    const path="assets/player/v6-"+hex+"."+mime.split("/")[1];
    files[path]=bytes;
    addresses.set(data,new URL(path,repo.root).href);
  }
  const doc=new DOMParser().parseFromString(offline.replace(pattern,v=>addresses.get(v)??v),"text/html");
  const programs=doc.querySelectorAll("script");
  const original=programs[0];
  if (programs.length!==1 || !original?.textContent || original.parentElement!==doc.body || original.hasAttribute("src"))
    throw Error("발표 플레이어를 확인하세요.");
  const code=encoder.encode(original.textContent+"\n;("+launch.toString()+")();");
  const hash=await digest(code);
  const codePath="assets/player/v6-"+hash.hex+".js";
  files[codePath]=code;
  original.textContent="";
  original.src=new URL(codePath,repo.root).href;
  original.integrity=hash.integrity;
  original.crossOrigin="anonymous";
  doc.title=title.trim();
  doc.head.querySelectorAll("meta[http-equiv]").forEach(e=>e.remove());
  const meta=(key:string,value:string,attr="name")=>{
    const tag=makeElement(doc,"meta");
    tag.setAttribute(attr,key);
    tag.content=value;
    doc.head.prepend(tag);
  };
  const csp="default-src 'none'; img-src data: https:; font-src 'self' data: https://achmage-fonts.laguna821-c08.workers.dev; style-src 'self' 'unsafe-inline'; script-src '"+hash.integrity+"'; base-uri 'none'; object-src 'none'; form-action 'none'; frame-src https://www.youtube-nocookie.com";
  const button=makeElement(doc,"button");
  button.id="ultra-edit";
  button.textContent="슬라이드 편집";
  button.type="button";
  doc.querySelector("#tone-auto")!.after(button);
  const baseStyle=doc.head.querySelector<HTMLStyleElement>("style:not([id])")!;
  const styleBytes=encoder.encode(baseStyle.textContent + "\n#tray #ultra-edit{white-space:nowrap;touch-action:manipulation;min-height:44px}#dock #tray{overflow-x:auto;max-width:calc(100vw - 12px)}");
  const sheetHash=await digest(styleBytes);
  const path="assets/player/v6-"+sheetHash.hex+".css";
  files[path]=styleBytes;
  const stylesheet=makeElement(doc,"link");
  stylesheet.rel="stylesheet";
  stylesheet.href=new URL(path,repo.root).href;
  stylesheet.integrity=sheetHash.integrity;
  stylesheet.crossOrigin="anonymous";
  baseStyle.replaceWith(stylesheet);
  cleanSlides(doc);
  for (const [name,content] of Object.entries({title:title.trim(),url,type:"website",image:new URL(brandPath,repo.root).href,
      "image:width":"1200","image:height":"600","image:type":"image/png","image:alt":"Achmage Slides Ultra","site_name":"Achmage Slides Ultra"}))
    meta("og:"+name,content,"property");
  meta("referrer","no-referrer");
  meta("ultra-player",playerVersion);
  meta("ultra-published",new Date().toISOString());
  meta("ultra-revision",revision);
  meta("Content-Security-Policy",csp,"http-equiv");
  doc.head.prepend(doc.querySelector("meta[charset]")!);
  const first=doc.querySelectorAll<HTMLImageElement>("#stage .slide img");
  first.forEach(image=>{
    const parent=image.closest(".slide");
    const urgent=parent && !parent.previousElementSibling?.previousElementSibling;
    image.loading=urgent?"eager":"lazy";
    image.decoding="async";
    if (urgent) image.fetchPriority="high";
  });
  const result=passThrough(doc);
  if (/(?:obsidian:\/\/|file:\/\/\/|github_pat_[a-z0-9_]{30,}|gh[pousr]_[a-z0-9]{26,})/i.test(result))
    throw Error("공개할 수 없는 경로나 인증 정보가 들어 있습니다. 발표 내용을 확인하세요.");
  // Never upload an attachment which disappeared during sanitization.
  const styles=new TextDecoder().decode(styleBytes);
  for (const name of Object.keys(files)) {
    if (!result.includes(name) && !styles.includes(name)) delete files[name];
  }
  files["d/"+id+"/index.html"]=encoder.encode(result);
  return {files,revision,url};
}
