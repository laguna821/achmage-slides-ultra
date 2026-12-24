import type { Files, Repo } from "./github";
import { makeElement } from "../v2/dom";
import { brandPath } from "./web";
import { encoder } from "./document";

declare const __ULTRA_STUDIO_ARCHIVE__: string;

async function brand(doc:Document,svg:string) {
  const image=makeElement(doc,"img");
  const file=URL.createObjectURL(new Blob([svg],{type:"image/svg+xml"}));
  try {
    image.src=file;
    await image.decode();
    const canvas=makeElement(doc,"canvas");
    canvas.width=1200;canvas.height=600;
    const context=canvas.getContext("2d");
    if(!context || image.naturalWidth!==1200 || image.naturalHeight!==600)throw Error("대표 이미지 확인이 필요합니다.");
    context.drawImage(image,0,0,1200,600);
    const png=await new Promise<Blob>((resolve,reject)=>canvas.toBlob(b=>b?resolve(b):reject(Error("PNG 변환 실패")),"image/png"));
    return new Uint8Array(await png.arrayBuffer());
  } finally { URL.revokeObjectURL(file); }
}

/** Installed once on the owner's site. No personal secrets enter this archive. */
async function unpack(repo:Repo) {
  if(typeof __ULTRA_STUDIO_ARCHIVE__!=="string")throw Error("공유용 배포 빌드를 사용하세요.");
  const bytes=Uint8Array.from(atob(__ULTRA_STUDIO_ARCHIVE__),v=>v.charCodeAt(0));
  const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
  const [source,svg]=JSON.parse(await new Response(stream).text()) as [string,string];
  const code=encoder.encode(source);
  const fingerprint=btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256",code))));
  // Both the top-level page and its sandbox accept just this exact bundle.
  const policy="default-src 'none'; base-uri 'none'; form-action 'none'; script-src 'sha256-"+fingerprint+
    "'; style-src 'self' "+new URL(repo.root).origin+" 'unsafe-inline'; connect-src https://api.github.com 'self'; img-src data: blob: https:; media-src data: blob: https:; font-src data: blob: 'self' "+new URL(repo.root).origin+" https://achmage-fonts.laguna821-c08.workers.dev; frame-src 'self' blob: https://www.youtube-nocookie.com https://player.vimeo.com; object-src 'none'";
  const index='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">'+
    '<meta http-equiv="Content-Security-Policy" content="'+policy+'"><meta name="referrer" content="no-referrer"><meta name="robots" content="noindex,nofollow"><meta name="ultra-studio" content="7">'+
    '<title>슬라이드 편집 · Achmage Slides Ultra</title><script type="application/json" id="studio-config">'+
    JSON.stringify(repo).replaceAll("<","\\u003c")+'</script><script defer id="studio-code" integrity="sha256-'+fingerprint+
    '" src="./studio-6.js?v='+encodeURIComponent(fingerprint.slice(0,14))+'"></script></head><body>편집기를 준비하고 있습니다.</body></html>';
  return {files:{"studio/index.html":encoder.encode(index),"studio/studio-6.js":code},svg};
}

export async function studioFiles(repo:Repo):Promise<Files> {
  return (await unpack(repo)).files;
}

export async function siteFiles(repo:Repo,doc:Document):Promise<Files> {
  const {files,svg}=await unpack(repo);
  return {...files,[brandPath]:await brand(doc,svg)};
}
