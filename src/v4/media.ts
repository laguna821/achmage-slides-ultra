import type { Vault, TFile, MetadataCache } from "obsidian";
export interface Medium {
  src: string;
  label: string;
  width?: number;
  height?: number;
  actualWidth?: number;
  actualHeight?: number;
  unavailable?: boolean;
  revision?: string;
}
export function medium(src: string, alt: string): Medium {
  const parts = /^(?:(.*)\|)?(\d{1,5})(?:x(\d{1,5}))?$/u.exec(alt);
  return {
    src,
    label: (parts ? parts[1] : alt) || (/^https?:/i.test(src)?"External image":""),
    ...(parts
      ? {
          width: +parts[2] || undefined,
          height: parts[3] ? +parts[3] : undefined,
        }
      : {}),
  };
}
const images = new WeakMap<Vault, Map<string, Resource>>();
const changes = new WeakMap<Vault, Map<string, string>>();
export function clearMedia(vault: Vault) {
  images.delete(vault);
}

/** Register once with the plugin's lifetime. Events also cover changes that
 * preserve both file size and mtime. Hosts without events use stat stamps. */
const links = new WeakMap<Vault, MetadataCache>();
export function attachMediaEvents(vault: Vault, metadata?: MetadataCache, request?:ImageRequest) {
  if(request)sources.set(vault,{request,pending:new Map()});
  function dispose(){sources.delete(vault);links.delete(vault);clearMedia(vault);}
  if (metadata) links.set(vault, metadata);
  if (typeof vault.on !== "function" || typeof vault.offref !== "function")
    return dispose;
  const generations = new Map<string, string>();
  changes.set(vault, generations);
  let event = 0;
  const update = (path: string) => {
    if (!/\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(path)) return;
    generations.set(path, Date.now() + "/" + ++event);
    const cache = images.get(vault);
    if (cache) for (const [k, value] of cache)
      if (value.path === path) cache.delete(k);
  };
  const refs = [
    vault.on("create", (file) => update(file.path)),
    vault.on("modify", (file) => update(file.path)),
    vault.on("delete", (file) => update(file.path)),
    vault.on("rename", (file, old) => { update(old); update(file.path); }),
  ];
  return () => {
    for (const ref of refs) vault.offref(ref);
    dispose();
    changes.delete(vault);
  };
}

// The capability exists only for a live plugin. Parsing, offline tests and
// HTML playback never acquire network access just by importing the module.
type ImageRequest = (url:string) => Promise<{
  status:number; headers:Record<string,string>; arrayBuffer:ArrayBuffer;
}>;
interface RemoteSource {
  request: ImageRequest;
  pending: Map<string,Promise<Resource|undefined>>;
}
const sources=new WeakMap<Vault,RemoteSource>();
export function webImage(key:string){
  if(!/^https?:\/\//i.test(key))return;
  try {
    const u=new URL(key);
    const host=u.hostname.toLowerCase().replace(/\.$/,"");
    if(u.username||u.password||!host.includes(".")||host.includes(":")||
      /(?:^|\.)(?:localhost|local|internal|home|lan|arpa|onion)$/u.test(host))return;
    if(/^\d+\.\d+\.\d+\.\d+$/u.test(host)){
      const [a,b]=host.split(".").map(Number);
      if(a===0||a===10||a===127||a>=224||(a===169&&b===254)||
         (a===100&&b>=64&&b<128)||(a===172&&b>=16&&b<=31)||
         (a===192&&b===168)||(a===198&&(b===18||b===19))) return;
    }
    u.hash="";
    return u.href;
  }catch{return}
}

function asData(bytes:Uint8Array,mime:string){
  let data="";
  for(let i=0;i<bytes.length;i+=16384)
    data+=String.fromCharCode(...bytes.subarray(i,i+16384));
  return "data:"+mime+";base64,"+btoa(data);
}
async function download(url:string, source:RemoteSource):Promise<Resource|undefined>{
  try{
    const response=await source.request(url);
    if(response.status!==200)return;
    const bytes=new Uint8Array(response.arrayBuffer);
    if(!bytes.length||bytes.length>16*1024*1024)return;
    const header=Object.entries(response.headers).find(([k])=>k.toLowerCase()==="content-type")?.[1];
    const declared=header?.split(";")[0].trim().toLowerCase();
    if(declared&&declared!=="application/octet-stream"&&!declared.startsWith("image/"))return;
    const start=String.fromCharCode(...bytes.subarray(0,16));
    const mime=start.startsWith("\x89PNG\r\n\x1a\n")?"png":
      start.startsWith("\xff\xd8\xff")?"jpeg":
      /^GIF8[79]a/u.test(start)?"gif":
      start.startsWith("RIFF")&&start.slice(8,12)==="WEBP"?"webp":
      /^ftypavi[fs]/u.test(start.slice(4))?"avif":
      start.startsWith("BM")?"bmp":declared==="image/svg+xml"?"svg+xml":undefined;
    if(!mime)return;
    let uri=asData(bytes,"image/"+mime);
    const img=new Image();
    img.src=uri;
    await img.decode();
    const {naturalWidth:width,naturalHeight:height}=img;
    if(!width||!height||width*height>64000000)return;
    // Keep untrusted XML out of the serialized deck, even for a valid image.
    if(mime==="svg+xml"){
      const canvas=new OffscreenCanvas(width,height);
      const ctx=canvas.getContext("2d");
      if(!ctx)return;
      ctx.drawImage(img,0,0);
      const result=await canvas.convertToBlob();
      if(result.size>16*1024*1024)return;
      uri=asData(new Uint8Array(await result.arrayBuffer()),"image/png");
    }
    const hash=new Uint8Array(await crypto.subtle.digest("SHA-256",bytes));
    return {path:url,uri,width,height,revision:"web:"+Array.from(hash).join(".")};
  }catch{return}
}

async function fromWeb(url:string,source:RemoteSource,cache:Map<string,Resource>,until:number,signal?:AbortSignal){
  if(until<=Date.now()||signal?.aborted)return;
  let pending=source.pending.get(url);
  if(!pending){
    if(source.pending.size>=12)return;
    pending=download(url,source).finally(()=>source.pending.delete(url));
    source.pending.set(url,pending);
  }
  let timer:number|undefined;
  let cancel:()=>void=()=>{};
  const timeout=new Promise<undefined>(resolve=>{
    cancel=()=>resolve(undefined);
    timer=window.setTimeout(cancel, Math.min(8000,until-Date.now()));
    signal?.addEventListener("abort",cancel,{once:true});
  });
  const value=await Promise.race([pending,timeout]).finally(()=>{
    window.clearTimeout(timer);
    signal?.removeEventListener("abort",cancel);
  });
  if(value&&value.uri.length<2000000){
    while(cache.size>=48){
      const oldest:unknown=cache.keys().next().value;
      if(typeof oldest!=="string")break;
      cache.delete(oldest);
    }
    value.expires=Date.now()+10*60*1000;
    cache.set(url,value);
  }
  return value;
}

type Resource = {
  expires?:number;
  path: string;
  uri: string;
  revision: string;
  width?: number;
  height?: number;
};
export function filesFor(vault: Vault, path: string) {
  return (key: string) => {
    let raw: string;
    try {
      raw = decodeURIComponent(key).split("#")[0].replaceAll("\\", "/");
    } catch {
      return;
    }
    if (!raw || /[:?]/.test(raw) || raw.includes("\0") || raw.startsWith("/"))
      return;
    const folder = path.split("/").slice(0, -1);
    for (const p of raw.split("/")) {
      if (p === "..") {
        if (!folder.length) return;
        folder.pop();
      } else if (p !== ".") {
        if (p.startsWith(".")) return;
        folder.push(p);
      }
    }
    if (!/\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(raw)) return;
    const target = vault.getFileByPath?.(folder.join("/")) ??
      (!raw.includes("..") && vault.getFileByPath?.(raw));
    if (target) return target;
    const linked = links.get(vault)?.getFirstLinkpathDest(raw, path);
    return linked && /\.(?:png|jpe?g|gif|webp|avif|svg)$/i.test(linked.name) ? linked : undefined;
  };
}
export const revision = (file: TFile, vault: Vault) =>
  JSON.stringify([file.path, file.stat?.mtime, file.stat?.size, changes.get(vault)?.get(file.path)]);
export async function loadResources(
  vault: Vault,
  sourcePath: string,
  keys: string[],
  signal?: AbortSignal,
  external=true,
  dispositions?: Map<string, "cached" | "blocked">,
) {
  const remote=external?sources.get(vault):undefined;
  const until=Date.now()+20000;
  const resources = new Map<string, Resource>();
  if (!keys.length) return resources;
  const resolve = filesFor(vault, sourcePath);
  let cache = images.get(vault);
  if (!cache) images.set(vault, (cache = new Map<string, Resource>()));
  const loaded = new Map<string, Promise<Resource | undefined>>();
  async function read(file: TFile) {
    const key = revision(file, vault);
    try {
      const bytes = new Uint8Array(await vault.readBinary(file));
      const ext = file.name.split(".").pop()!.toLowerCase();
      const uri=asData(bytes,"image/"+(ext==="svg"?"svg+xml":ext==="jpg"?"jpeg":ext));
      const r: Resource = { path: file.path, uri, revision: key };
      if (typeof Image !== "undefined") {
        const img = new Image();
        img.src = uri;
        await img.decode();
        r.width = img.naturalWidth;
        r.height = img.naturalHeight;
      }
      if (file.stat && uri.length < 2000000 && key === revision(file, vault)) {
        while (cache!.size >= 48) {
          const oldest: unknown = cache!.keys().next().value;
          if (typeof oldest !== "string") break;
          cache!.delete(oldest);
        }
        cache!.set(key, r);
      }
      return r;
    } catch {
      return;
    }
  }
  let cursor = 0;
  await Promise.all(
    Array.from({ length: Math.min(keys.length, 4) }, async () => {
      while (cursor < keys.length) {
        signal?.throwIfAborted();
        const k = keys[cursor++];
        if(/^https?:/i.test(k)){
          const url = remote && webImage(k);
          if (remote && url) {
            const hit = cache.get(url);
            const valid = hit?.expires && hit.expires > Date.now();
            if (valid) dispositions?.set(k, "cached");
            const result = valid ? hit : await fromWeb(url,remote,cache,until,signal);
            signal?.throwIfAborted();
            if(result)resources.set(k,result);
          } else dispositions?.set(k, "blocked");
          continue;
        }
        const f = resolve(k);
        if (!f) continue;
        const known = f.stat && cache.get(revision(f, vault));
        if (known) {
          resources.set(k, known);
          dispositions?.set(k, "cached");
          continue;
        }
        if (!loaded.has(f.path)) loaded.set(f.path, read(f));
        const value = await loaded.get(f.path);
        if (value) resources.set(k, value);
      }
    }),
  );
  return resources;
}

/** object-fit:contain leaves empty bands. Only the fitted rectangle counts. */
export function containedSize(w: number, h: number, width: number, height: number) {
  const scale = w && h ? Math.min(width / w, height / h) : 0;
  return { width: scale * w, height: scale * h, scale };
}

/** Keep a full overview and overlap neighboring crops by at least 8%.
 * The overview can share its page with a list, a heading or a caption. */
export function detailTiles(m: Medium, width: number, height: number, shownScale?: number) {
  const w = m.actualWidth ?? 0,
    h = m.actualHeight ?? 0;
  const W = Math.floor(width * 0.96),
    H = Math.floor(height * 0.86);
  if (!w || !h || !W || !H) return [];
  const overview = shownScale ?? Math.min(W / w, H / h);
  if (overview >= 0.52) return [];
  const cols = Math.min(3, Math.ceil((w * 0.83) / W)),
    rows = Math.min(3, Math.ceil((h * 0.83) / H));
  const scale = Math.min(
    1,
    ((1 + 0.91 * (cols - 1)) * W) / w,
    ((1 + 0.91 * (rows - 1)) * H) / h,
  );
  if (scale < 1.3 * overview) return [];
  const bw = Math.max(1, Math.floor(scale * w)),
    bh = Math.max(1, Math.floor(scale * h));
  const dx = Math.min(W, bw),
    dy = Math.min(H, bh);
  const nx = bw > dx ? cols : 1,
    ny = bh > dy ? rows : 1;
  return Array.from({ length: nx * ny }, (_, i) => ({
    w: dx,
    h: dy,
    size: bw + "px " + bh + "px",
    position:
      (100 * (i % nx)) / Math.max(1, nx - 1) +
      "% " +
      (100 * Math.floor(i / nx)) / Math.max(1, ny - 1) +
      "%",
    index: i + 1 + " / " + nx * ny,
  }));
}
