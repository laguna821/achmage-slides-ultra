// Use production composition, video normalization, compositor and AVC encoding.
// Only the file transaction and Obsidian UI are replaced by a local test sink.
import {harness} from "./acceptance-v5-view.mjs";
import {table} from "./atlas-fixtures.mjs";
import {build} from "esbuild";
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
const out=process.env.ASU_EVIDENCE||"build/selection-output";
fs.mkdirSync(out,{recursive:true});
const bundle=await build({stdin:{resolveDir:process.cwd(),contents:[
 'import {normalizeVideoDeckArtifact} from "./src/video/videoArtifact"',
 'import {VideoFrameCompositor} from "./src/video/videoCompositor"',
 'import {createVideoTimeline,sampleVideoTimeline} from "./src/video/videoTimeline"',
 'import {encodeVideoToPartialFile} from "./src/video/videoEncoder"',
 'Object.assign(window,{normalizeVideoDeckArtifact,VideoFrameCompositor,createVideoTimeline,sampleVideoTimeline,encodeVideoToPartialFile})'
].join("\n")},plugins:[{name:"ui",setup(b){
 b.onResolve({filter:/^(obsidian|node:crypto)$/},({path})=>({path,namespace:"stub"}));
 b.onLoad({filter:/.*/,namespace:"stub"},()=>({contents:"export const normalizePath=x=>x;export class TFile{};export class Notice{};export const requestUrl=()=>{throw Error('offline')};export const createHash=()=>{throw Error('unused Node validation')}"}));
}}],bundle:true,write:false,target:"chrome138",platform:"browser"});
const data=["서울","부산","대전","제주"].flatMap((name,i)=>["2026-01","2026-02","2026-03"].map((month,j)=>
 [name,month,String([[84,105,133],[121,104,89],[70,102,94],[65,81,115]][i][j])]));
const variants=[
  {name:"small-multiples",md:"## 마지막 달에 감소한 지역은 어디인가?\n\n"+table(["항목","월","신청(명)"],data),panels:4,marks:12,rows:12},
  {name:"before-after-two-up",md:"## 전후 비교에서 가장 크게 증가한 항목은 무엇인가\n\n"+
    table(["항목","변경 전(명)","변경 후(명)"],[["북부","50","57"],["중부","65","93"],["남부","80","73"]]),panels:2,marks:6,rows:3},
];
const {page,browser,errors,requests}=await harness();
try {
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 await page.setViewportSize({width:1920,height:1080});
 for(const {md,name,panels,marks,rows} of variants){
 const deck=await page.evaluate(async ({md,name})=>{
  const d=await compose(md,{}, {...defaults,semanticSelection:"combined",density:"sparse",cacheLayouts:false,externalImages:false,motion:"auto",autoHideControls:false}, {},{editable:false,captureVideoArtifact:true,sourcePath:"Synthetic.md"});
  if(!d.html.includes(`data-variant="${name}"`)||!d.videoArtifactDraft||d.slideReviews?.some(r=>r.status!=="pass"))throw Error(name+" not verified for video");
  window.draft=d.videoArtifactDraft;
  return {html:d.html,pages:d.slideCount};
 },{md,name});
 const file=path.join(out,name+".html");
 fs.writeFileSync(file,deck.html);
 const proof=await page.evaluate(async()=>{
  const art=await normalizeVideoDeckArtifact(draft,{activeDocument:document,vault:{getFileByPath:()=>null}});
  const engine=new VideoFrameCompositor(art,{activeDocument:document});
  try{
   const time=createVideoTimeline(art.frames,2);
   const canvas=await engine.render(sampleVideoTimeline(time,0));
   let bytes=new Uint8Array(0),length=0;
   const output={partialPath:"in-memory.mp4",getSize:async()=>length,assertIdentity:async()=>{if(length>bytes.length)throw Error("sink")},sync:async()=>{},
    writeAt:async(b,pos)=>{if(!Number.isSafeInteger(pos)||pos<0||pos+b.byteLength>32e6)throw Error("invalid write");
     if(pos+b.byteLength>bytes.length){const next=new Uint8Array(Math.max(2*bytes.length,pos+b.byteLength));next.set(bytes);bytes=next}
     bytes.set(b,pos);length=Math.max(length,pos+b.byteLength);
    }};
   await encodeVideoToPartialFile({output,canvas,totalFrames:time.totalFrames,renderFrame:async i=>{await engine.render(sampleVideoTimeline(time,i))}});
   const packed=bytes.slice(0,length);const player=document.createElement("video");
   const blob=new Blob([packed],{type:"video/mp4"}),url=URL.createObjectURL(blob);
   try{
    await new Promise((ok,no)=>{player.onloadeddata=ok;player.onerror=()=>no(Error("decode"));player.src=url;player.load()});
    const index=time.totalFrames-2;
    await new Promise((ok,no)=>{player.onseeked=ok;player.onerror=()=>no(Error("seek"));player.currentTime=(index+.1)/30});
    await engine.render(sampleVideoTimeline(time,index));
    const copy=document.createElement("canvas");copy.width=player.videoWidth;copy.height=player.videoHeight;
    const pen=copy.getContext("2d");pen.drawImage(player,0,0);
    const pixels=pen.getImageData(0,0,copy.width,copy.height).data;
    const ref=canvas.getContext("2d").getImageData(0,0,copy.width,copy.height).data;
    let sum=0,ink=0;for(let i=0;i<pixels.length;i+=4){sum+=Math.abs(pixels[i]-ref[i])+Math.abs(pixels[i+1]-ref[i+1])+Math.abs(pixels[i+2]-ref[i+2]);if(pixels[i]<130)ink++}
    const encoded=await new Promise((ok,no)=>{let reader=new FileReader();reader.onload=()=>ok(reader.result.split(",")[1]);reader.onerror=no;reader.readAsDataURL(blob)});
    return {encoded,framePng:copy.toDataURL("image/png").split(",")[1],index,width:copy.width,height:copy.height,duration:player.duration,frames:time.totalFrames,ink,meanChannelError:sum/(3*copy.width*copy.height)};
   }finally{URL.revokeObjectURL(url)}
  }finally{engine.dispose()}
 });
 const mp4=Buffer.from(proof.encoded,"base64");delete proof.encoded;
 fs.writeFileSync(path.join(out,name+"-decoded.png"),Buffer.from(proof.framePng,"base64"));delete proof.framePng;
 console.log(JSON.stringify(proof));
 fs.writeFileSync(path.join(out,name+"-decode-diagnostics.json"),JSON.stringify(proof,null,2));
 assert.equal(mp4.toString("ascii",4,8),"ftyp");
 assert.equal(proof.width,1920);assert.equal(proof.height,1080);
 assert(proof.ink>1200&&proof.meanChannelError<8&&Math.abs(proof.duration-proof.frames/30)<.05);
 fs.writeFileSync(path.join(out,name+".mp4"),mp4);
 const frame=await page.evaluate(async ({html,name})=>{
  const f=document.createElement("iframe");f.style="position:fixed;inset:0;width:100vw;height:100vh;border:0";
  document.body.replaceChildren(f);const ready=new Promise(r=>f.onload=r);f.srcdoc=html;await ready;
  const doc=f.contentDocument;await doc.fonts.ready;
  const plot=doc.querySelector(`figure[data-variant="${name}"]`);
  return {panels:plot?.querySelectorAll("[data-series-panel],[data-compare-side]").length,marks:plot?.querySelectorAll("[data-vm]").length,rows:doc.querySelectorAll("table tbody tr").length};
 },{html:deck.html,name});
 assert.deepEqual(frame,{panels,marks,rows});
 await page.waitForFunction(()=>!document.querySelector("iframe")?.contentDocument?.querySelector(".entry-fx"));
 await page.screenshot({path:path.join(out,name+".png")});
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 const report={...proof,frame,mp4Sha:createHash("sha256").update(mp4).digest("hex"),pages:deck.pages,errors,requests};
 fs.writeFileSync(path.join(out,name+"-roundtrip.json"),JSON.stringify(report,null,2));console.log(JSON.stringify(report));
 }
}finally{await browser.close()}
