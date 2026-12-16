// Exercise the real exported player, not a headless mock of the animation calls.
import {harness} from "./acceptance-v5-view.mjs";
import {cases,table} from "./atlas-fixtures.mjs";
import {pathToFileURL} from "node:url";
import path from "node:path";
import fs from "node:fs";
import assert from "node:assert/strict";
const out=path.resolve(process.env.ASU_EVIDENCE||"build/decision-player");
fs.mkdirSync(out,{recursive:true});
const rows=["서울","부산","대전","제주"].flatMap((name,i)=>["2026-01","2026-02","2026-03"].map((month,j)=>[name,month,String([[84,105,133],[121,104,89],[70,102,94],[65,81,115]][i][j])]));
const source=["## 지역별 신청 추이",table(["항목","월","신청(명)"],rows),
 "## 목표와 실적",table(["항목","실적(명)","목표(명)"],[["서울","84","95"],["부산","121","120"],["대전","70","90"],["제주","65","80"]]),
 "## 검토 절차","~~~pele\nflowchart LR\n A[신청] --> B{확인}\n B -->|충족| C[등록]\n B -->|보완| D[재검토]\n~~~"].join("\n\n");
const {page,browser,errors,requests}=await harness();
const file=path.join(out,"presentation.html");
const evidence={};
const save=()=>fs.writeFileSync(path.join(out,"player.json"),JSON.stringify({...evidence,errors,requests},null,2));
try {
 const result=await page.evaluate(async md=>{
   const s={...defaults,cacheLayouts:false,autoHideControls:false,density:"sparse",externalImages:false,motion:"auto"};
   const d=await compose(md,{},s,{},{sourcePath:"Entry.md"});
   const p=await compose(md,{},s,{},{sourcePath:"Entry.md",livePreview:true,editable:true});
   return {html:d.html,pages:d.slideCount,traces:p.preview.pages.map(x=>x.selectionTrace??[])};
 },source);
 fs.writeFileSync(file,result.html);
 evidence.pages=result.pages;evidence.traces=result.traces;save();
 assert(result.pages>=3);assert(result.html.includes("data-trace-start"));
 const live=await browser.newPage({viewport:{width:1400,height:845},reducedMotion:"no-preference"});
 live.on("pageerror",e=>errors.push(e.message));
 await live.route(/^https?:/,r=>{requests.push("external");return r.abort()});
 await live.goto(pathToFileURL(file).href);
 const snapshot=async()=>live.evaluate(()=>{
   const current=[...document.querySelectorAll(".sheet")].find(s=>!s.parentElement.hidden);
   const animations=document.getAnimations().filter(a=>a.id.startsWith("asu-"));
   const seg=current?.querySelector("path[data-trace-start]");
   return {type:current?.querySelector("figure")?.getAttribute("data-viz"),
    disabled:document.querySelector("#replay").disabled,panels:current?.querySelectorAll("[data-series-panel]").length,
    canvas:document.querySelectorAll(".entry-fx").length,ids:animations.map(a=>a.id),
    hiddenRunning:animations.filter(a=>a.effect?.target?.closest("[hidden]")).length,
    offset:seg?getComputedStyle(seg).strokeDashoffset:undefined};
 });
 const waitDraw=async()=>live.waitForFunction(()=>document.getAnimations().some(a=>a.id==="asu-small-multiples-draw"),null,{timeout:5000});
 await waitDraw();evidence.initial=await snapshot();save();
 const click=id=>live.evaluate(id=>document.getElementById(id).click(),id);
 await click("replay");await waitDraw();
 evidence.replay=await snapshot();
 evidence.middle=await (await live.waitForFunction(()=>{
   const a=document.getAnimations().find(a=>a.id==="asu-small-multiples-draw");
   if(!a)return false;
   const line=a.effect.target,offset=getComputedStyle(line).strokeDashoffset,n=line.getTotalLength();
   const progress=a.effect.getComputedTiming().progress;
   if(progress>.05&&progress<.99&&parseFloat(offset)>0&&parseFloat(offset)<n*.96)
     return {offset,progress,n,elapsed:a.currentTime,delay:a.effect.getTiming().delay};
   return false;
 },null,{timeout:5000})).jsonValue();save();
 assert(evidence.replay.ids.includes("asu-small-multiples-point"));
 assert.notEqual(evidence.replay.offset,evidence.middle.offset);
 await live.screenshot({path:path.join(out,"playing.png")});
 await click("next");await live.waitForTimeout(165);evidence.next=await snapshot();
 assert.equal(evidence.next.hiddenRunning,0);
 await click("prev");await waitDraw();evidence.back=await snapshot();save();
 assert.equal(evidence.back.canvas,1);
 await click("replay");await click("replay");await waitDraw();
 assert.equal((await snapshot()).canvas,1);
 await click("read");evidence.read=await snapshot();assert(evidence.read.disabled&&!evidence.read.canvas&&!evidence.read.ids.length);
 await click("read");await click("replay");await waitDraw();
 await live.emulateMedia({reducedMotion:"reduce"});await live.waitForFunction(()=>document.querySelector("#replay").disabled);
 evidence.reduce=await snapshot();assert(!evidence.reduce.canvas&&!evidence.reduce.ids.length);
 await live.emulateMedia({reducedMotion:"no-preference"});await live.waitForFunction(()=>!document.querySelector("#replay").disabled);
 await live.reload();await waitDraw();evidence.reload=await snapshot();
 await live.waitForFunction(()=>!document.querySelector(".entry-fx"));evidence.settled=await snapshot();
 assert.equal(evidence.settled.ids.length,0);assert.equal(evidence.settled.panels,4);
 await live.screenshot({path:path.join(out,"settled.png")});await live.close();save();
 const pairSource="## 전후 비교에서 가장 크게 증가한 항목은 무엇인가\n\n"+
   table(["항목","변경 전(명)","변경 후(명)"],[["북부","50","57"],["중부","65","93"],["남부","80","73"]]);
 const paired=await page.evaluate(async md=>{
   const deck=await compose(md,{}, {...defaults,semanticSelection:"combined",density:"sparse",motion:"auto",
     cacheLayouts:false,autoHideControls:false},{},{sourcePath:"Paired.md"});
   return {html:deck.html,review:deck.slideReviews};
 },pairSource);
 const pairedFile=path.join(out,"paired.html");
 fs.writeFileSync(pairedFile,paired.html);
 const comparison=await browser.newPage({viewport:{width:1440,height:850},reducedMotion:"no-preference"});
 comparison.on("pageerror",e=>errors.push(e.message));
 await comparison.route(/^https?:/,r=>{requests.push("external");return r.abort()});
 await comparison.goto(pathToFileURL(pairedFile).href);
 const playPair=async()=>{
   await comparison.waitForFunction(()=>document.getAnimations().filter(a=>a.id==="asu-before-after-two-up-extend").length===6,null,{timeout:4000});
   return comparison.evaluate(()=>document.getAnimations().filter(a=>a.id==="asu-before-after-two-up-extend")
     .map(a=>[a.effect.target.getAttribute("data-vi"),a.effect.getTiming().delay]));
 };
 evidence.pair={initial:await playPair(),review:paired.review};
 await comparison.evaluate(()=>document.querySelector("#replay").click());
 evidence.pair.replay=await playPair();
 await comparison.evaluate(()=>document.querySelector("#read").click());
 evidence.pair.read=await comparison.evaluate(()=>document.getAnimations().filter(a=>a.id.startsWith("asu-")).length);
 await comparison.close();save();
 for(const rows of [evidence.pair.initial,evidence.pair.replay]){
   assert.equal(rows.length,6);
   for(const [key,delay] of rows)assert.equal(rows.filter(([k,t])=>k===key&&t===delay).length,2);
 }
 assert.equal(evidence.pair.read,0);assert(paired.review?.every(r=>r.status==="pass"));
 const prose=await page.evaluate(async()=>{
  const text=["## 사업별 참여 인원","동관의 참여자는 120명이고 서관의 참여자는 85명이다.","### 현장 실습","참여 기관은 신청서를 제출한다.","### 결과 확인","담당자는 출석 기록을 확인한다.","## Workshop","In 2025, enrollment was 80 people in Seoul and 95 people in Busan.","> The original claim is retained.","- First group","- Second group",
    "## 항목별 예산","| 구역 | 예산 |\n|---|---|\n| 동관 | 30억 원 |\n| 서관 | 20억 원 |"].join("\n\n");
  const options={sourcePath:"Policy.md",editable:true,livePreview:true};
  const run=async mode=>(await compose(text,{}, {...defaults,semanticSelection:mode,cacheLayouts:false,externalImages:false}, {},options)).preview.pages;
  const a=await run("baseline"),b=await run("combined"),c=await run("combined");
  const traces=b.flatMap(p=>p.selectionTrace??[]);
  return {baseline:a.length,current:b.length,deterministic:b.map(x=>x.html).join("")===c.map(x=>x.html).join(""),
    repeatedProof:JSON.stringify(traces)===JSON.stringify(c.flatMap(p=>p.selectionTrace??[])),
    kinds:[...new Set(traces.map(x=>x.structure))],traces};
 });
 evidence.prose=prose;save();
 assert(prose.deterministic&&prose.repeatedProof&&prose.kinds.includes("paragraph")&&prose.kinds.includes("quote")&&prose.kinds.includes("list"));
 const obligations=prose.traces.flatMap(t=>t.path?[t.path]:[]);
 assert(obligations.some(p=>p.kind==="prose"&&p.authorization==="licensed"&&!p.shown&&!p.chosen));
 assert(!obligations.some(p=>p.kind==="prose"&&p.shown));
 assert(obligations.some(p=>p.kind==="table"&&p.stage==="visible"&&p.authorization==="licensed"&&p.chosen&&p.fit&&p.probed&&p.generated));
 assert(obligations.some(p=>p.authorization==="refused"&&!p.shown&&!p.chosen));
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log(JSON.stringify({pages:result.pages,initial:evidence.initial.ids.length,replay:evidence.replay.ids.length,back:evidence.back.ids.length,prose:prose.kinds}));
 if(process.argv.includes("--atlas")){
  const atlas=[];
  for(const ex of cases){
   const row=await page.evaluate(async ex=>{
     const sourcePath="Atlas.md",md="## "+ex.title+"\n\n"+ex.md,options={sourcePath};
     const settings={...defaults,cacheLayouts:false,externalImages:false,motion:"auto",autoHideControls:false};
     if(ex.provider==="ztd"){
       const original=await compose(md,{},settings,{}, {...options,editable:true});
       const entry=original.editorEntries.find(x=>x.visual);
       if(!entry)return {missing:"editor"};
       settings.figureEdits={[sourcePath]:{[entry.key]:{kind:ex.kind,hidden:false}}};
     }
     const deck=await compose(md,{},settings,{},options);
     const f=document.createElement("iframe");f.style="width:1300px;height:790px;position:fixed;inset:0;";
     document.body.replaceChildren(f);
     const ready=new Promise(resolve=>f.onload=resolve);f.srcdoc=deck.html;await ready;
     try{
       const doc=f.contentDocument;await doc.fonts.ready;
       const fig=doc.querySelector('[data-viz="'+ex.provider+':'+ex.kind+'"]');
       if(!fig)return {missing:"figure"};
       const index=[...doc.querySelectorAll(".sheet")].indexOf(fig.closest(".sheet"));
       for(let i=0;i<index;i++)doc.getElementById("next").click();
       doc.getElementById("replay").click();
       await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
       const owned=fig.getAnimations({subtree:true}).filter(a=>a.id.startsWith("asu-"));
       const clip=!!fig.closest("[data-motion-part]")||!!fig.querySelector("[data-motion-part]");
       const active=owned.length>0||clip;
       const count=doc.querySelectorAll(".entry-fx").length;
       doc.getElementById("read").click();
       return {active,count,kind:owned.length?"marks":clip?"geometry":"none",restored:!doc.querySelector(".entry-fx")&&!doc.getAnimations().some(a=>a.id.startsWith("asu-"))};
     }finally{f.remove()}
   },ex);
   atlas.push({provider:ex.provider,id:ex.kind,...row});
   evidence.atlas=atlas;
   if(atlas.length%10===0)save();
  }
  save();const failed=atlas.filter(r=>!r.active||!r.restored||r.count!==1);
  console.log(JSON.stringify({total:atlas.length,failed,errors,requests}));
  assert.equal(atlas.length,79);assert.equal(failed.length,0);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 }
}finally{save();await browser.close()}
