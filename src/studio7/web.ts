import { mountStudio } from "./editor";
import { openProject } from "./project";
import { uid } from "./model";

const host=window.document.getElementById("studio7");
const font=(window.document.getElementById("studio-font") as HTMLTemplateElement|null)?.content.textContent;
const tabKey="studio-7-saved-tab";
// Only this editor tab can auto-resume its own explicit save. Public players
// never open the project store. Remove expired recovery copies on the next save.
function storeBytes(key:string,bytes?:Uint8Array<ArrayBuffer>){
  return new Promise<Uint8Array<ArrayBuffer>|undefined>((resolve,reject)=>{
    const request=indexedDB.open("achmage-slides-studio",1);
    request.onerror=()=>reject(request.error??Error('저장소 오류'));
    request.onblocked=()=>reject(Error("보관함을 열 수 없습니다."));
    request.onupgradeneeded=()=>request.result.createObjectStore("saved");
    request.onsuccess=()=>{
      const db=request.result,tx=db.transaction("saved",bytes?"readwrite":"readonly"),store=tx.objectStore("saved");
      const now=Date.now(),expires=now-86400000;
      let restored:Uint8Array<ArrayBuffer>|undefined;
      if(bytes){
        const keys=store.openKeyCursor();
        keys.onsuccess=()=>{
          const cursor=keys.result;if(!cursor)return;
          if(typeof cursor.key==='string'&&Number(cursor.key.split("_")[0])<expires)store.delete(cursor.key);
          cursor.continue();
        };
        const previous=sessionStorage.getItem(tabKey);
        if(previous&&previous!==key)store.delete(previous);
        store.put(bytes,key);
      }else{
        const read=store.get(key);
        read.onsuccess=()=>{if(Number(key.split("_")[0])>=expires)restored=read.result as Uint8Array<ArrayBuffer>|undefined};
      }
      tx.oncomplete=()=>{db.close();resolve(restored)};
      tx.onabort=()=>{db.close();reject(tx.error??Error('저장이 취소되었습니다.'))};
    };
  });
}
async function start(container:HTMLElement){
  let initial:Awaited<ReturnType<typeof openProject>>|undefined;
  try{
    const key=sessionStorage.getItem(tabKey);
    const saved=key&&await storeBytes(key);
    if(saved){const project=await openProject(saved);if(!project.readonly)initial=project}
  }catch{ /* Storage is optional in private and local-file contexts. */ }
  mountStudio(container,{font:font??undefined,initial,linked:!!initial,page:initial?.deck.slides.findIndex(s=>s.id===initial?.deck.cursor),
    remoteImage:async url=>{
      const ctrl=new AbortController(),timer=window.setTimeout(()=>ctrl.abort(),15000);
      try{
        const response=await window.fetch(url,{credentials:"omit",referrerPolicy:"no-referrer",signal:ctrl.signal});
        if(!response.ok||Number(response.headers.get("content-length"))>16*1024*1024)throw Error();
        const blob=await response.blob();
        if(!/^image\/(png|jpeg|webp|gif)$/.test(blob.type)||blob.size>16*1024*1024)throw Error();
        const picture=new Image(),object=URL.createObjectURL(blob);
        try{picture.src=object;await picture.decode();if(picture.naturalWidth*picture.naturalHeight>64000000)throw Error()}finally{URL.revokeObjectURL(object)}
        return {mime:blob.type,data:new Uint8Array(await blob.arrayBuffer())};
      }catch{throw Error("브라우저가 이미지를 가져올 수 없습니다. 공개 이미지 주소 또는 16MB 이하의 파일을 사용하세요.")}
      finally{window.clearTimeout(timer)}
    },
    afterDownload:async bytes=>{
      try{
        const key=String(Date.now())+"_"+uid();
        await storeBytes(key,bytes);sessionStorage.setItem(tabKey,key);
        return "저장됨 · 이 탭에서 새로고침해도 편집을 이어갑니다.";
      }catch{return "다운로드를 요청했습니다. 이 브라우저에서는 .asu 파일을 다시 열어 주세요."}
    },
    resetTab:()=>{try{sessionStorage.removeItem(tabKey)}catch{ /* Optional storage. */ }},
  });
}
if(host)void start(host);
if(location.protocol==="https:"&&"serviceWorker" in navigator&&window.document.querySelector("meta[name=studio-offline]")){
  void navigator.serviceWorker.register("./sw.js",{scope:"./"}).catch(()=>{ /* Local file remains available. */ });
}
