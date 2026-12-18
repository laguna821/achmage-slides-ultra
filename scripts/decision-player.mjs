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
 "## 검토 절차","~~~mermaid\nflowchart LR\n A[신청] --> B{확인}\n B -->|충족| C[등록]\n B -->|보완| D[재검토]\n C --> E[보관]\n D -.-> E\n~~~",
 "## 트리",["~~~mermaid","flowchart TD",...Array.from({length:24},(_,i)=>
   " N"+Math.floor(i/2)+" --> N"+(i+1)+"[단계 "+(i+1)+"]"),"~~~"].join("\n")].join("\n\n");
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
 await live.screenshot({path:path.join(out,"settled.png")});
 // Inspect the real exported SVG. Count samples, not wall time, so slower CI is comparable.
 evidence.network=await live.evaluate(async()=>{
   const [branch,tree]=document.querySelectorAll(".sheet .diagram svg[data-network][data-depth]");
   const click=id=>document.getElementById(id).click();
   const enter=async svg=>{
     const index=[...document.querySelectorAll(".sheet")].indexOf(svg.closest(".sheet"));
     for(let i=0;i<index&&svg.closest(".sheet").parentElement.hidden;i++)click("next");
     await document.fonts.ready;
   };
   const owned=el=>el.getAnimations({subtree:true}).filter(a=>a.id.startsWith("asu-"));
   const at=el=>owned(el)[0]?.effect.getTiming().delay;
   const node=id=>branch.querySelector('.pele-node[data-id="'+id+'"]');
   const edge=to=>branch.querySelector('.pele-edge[data-to="'+to+'"]');
   const line=e=>e.querySelector("path:not(.pele-marker)");
   const dashed=line(branch.querySelector('.pele-edge[data-from="D"]'));
   const original=branch.outerHTML,originalTree=tree.outerHTML,pattern=getComputedStyle(dashed).strokeDasharray;
   const sample=SVGGeometryElement.prototype.getPointAtLength;
   let points=0;
   SVGGeometryElement.prototype.getPointAtLength=function(n){points++;return sample.call(this,n)};
   try{
     await enter(branch);
     const split=edge("C"),path=line(split),arrow=split.querySelector(".pele-marker");
     const label=branch.querySelector('.pele-edge-label[data-id="'+split.dataset.id+'"]');
     const order={nodes:[..."ABCDE"].map(id=>at(node(id))),edges:["B","C","D","E"].map(id=>at(edge(id))),
       label:at(label),marker:at(arrow),points};
     const draw=owned(path)[0];
     if(draw){
       const {delay,duration}=draw.effect.getTiming();
       for(const a of owned(branch)){a.pause();a.currentTime=delay+duration/2}
       order.midDraw=parseFloat(getComputedStyle(path).strokeDashoffset)/path.getTotalLength();
       order.midMarker=getComputedStyle(arrow).opacity;
       order.midNodes=["A","C"].map(id=>getComputedStyle(node(id)).opacity);
       const dotted=owned(dashed)[0];
       if(dotted){
         const t=dotted.effect.getTiming();
         dotted.currentTime=t.delay+t.duration/2;
       }
     }
     order.pattern=pattern;order.during=getComputedStyle(dashed).strokeDasharray;
     click("read");
     order.restored=branch.outerHTML===original&&!owned(branch).length&&!document.querySelector(".entry-fx");
     click("read");
     points=0;await enter(tree);
     const first={points,active:owned(tree).length};
     points=0;click("replay");
     const replay={points,active:owned(tree).length};
     // Both missing support and a failure after some animations started must
     // leave the original canvas route intact, with no competing SVG effects.
     const forceFallback=(el,animate)=>{
       points=0;el.animate=animate;
       try{
         click("replay");
         return {points,active:owned(tree).length,clip:tree.closest("figure").dataset.motionPart};
       }finally{delete el.animate}
     };
     const fallback=forceFallback(tree,undefined);
     const interrupted=forceFallback(tree.querySelector(".pele-marker"),()=>{throw Error("marker unavailable")});
     click("replay");
     const recovered=tree.outerHTML===originalTree&&owned(tree).length===first.active&&
       !tree.closest("figure").hasAttribute("data-motion-part");
     return {order,first,replay,fallback,interrupted,recovered};
   }finally{SVGGeometryElement.prototype.getPointAtLength=sample}
 });
 await live.emulateMedia({reducedMotion:"reduce"});
 await live.waitForFunction(()=>document.querySelector("#replay").disabled);
 evidence.network.reduce=await snapshot();
 await live.close();save();
 const {order,first,replay,fallback,interrupted,recovered,reduce}=evidence.network;
 const [a,b,c,d,e]=order.nodes,[ab,bc,bd,ce]=order.edges;
 assert(a<ab&&ab<b&&b<bc&&bc<c&&c<ce&&ce<e,"Mermaid must enter from the root through the merge");
 assert.equal(c,d);assert.equal(bc,bd);
 assert(bc<order.label&&order.label<=c&&bc<order.marker&&order.marker<=c);
 assert(order.midDraw>0&&order.midDraw<1);assert.equal(order.midMarker,"0");
 assert.deepEqual(order.midNodes,["1","0"]);
 assert.notEqual(order.pattern,"none");assert.equal(order.during,order.pattern);assert(order.restored);
 assert.equal(order.points,0);assert.equal(first.points,0);assert.equal(replay.points,0);
 assert(first.active>=49);assert.deepEqual(first,replay);
 assert.equal(fallback.active,0);assert(fallback.points>0);assert.equal(fallback.clip,"diagram");
 assert.deepEqual(interrupted,fallback);assert(recovered);
 assert(reduce.disabled&&!reduce.canvas&&!reduce.ids.length);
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
 // Trigger the public player, not a synthetic invocation of the effect.
 const activeText=await page.evaluate(async()=>{
   const md=["## 처리 순서","담당자는 사내 도구에 접속하고 문서를 읽고 목록을 정리한 뒤 청구서를 발송했다.",
     "## 검토 기준","세 가지 기준은 다음과 같다.","- 공개성\n- 일관성\n- 완전성",
     "## 사업비","동관의 예산은 30억 원이고 서관의 예산은 20억 원이다.","단, 공사비는 제외한다."].join("\n\n");
   const deck=await compose(md,{}, {...defaults,cacheLayouts:false,externalImages:false,motion:"auto",autoHideControls:false}, {},{sourcePath:"Active.md"});
   return deck.html;
 });
 const actionFile=path.join(out,"actions.html");
 fs.writeFileSync(actionFile,activeText);
 const action=await browser.newPage({viewport:{width:1440,height:850},reducedMotion:"no-preference"});
 await action.route(/^https?:/,r=>{requests.push("external");return r.abort()});
 action.on("pageerror",e=>errors.push(e.message));
 await action.goto(pathToFileURL(actionFile).href);
 const steps='[data-prose-part="step"]';
 for(const mode of ["entry","replay"]){
   if(mode==="replay")await action.evaluate(()=>document.getElementById("replay").click());
   await action.waitForFunction(q=>document.querySelectorAll(q+'[data-motion-part="step"]').length>=2,steps,{timeout:5000});
 }
 await action.waitForFunction(()=>!document.querySelector(".entry-fx"));
 const target=action.locator(steps).nth(1);
 await target.hover();
 await action.waitForFunction(()=>document.querySelector('[data-prose-part="step"][data-point]')&&
   document.querySelector('[data-prose-part="actor"].motion-peer'),null,{timeout:3200});
 await action.evaluate(()=>document.getElementById("next").click());
 await action.waitForFunction(()=>document.querySelector(".asu-linked-list li[data-motion-part]"));
 await action.evaluate(()=>document.getElementById("read").click());
 await action.setViewportSize({width:390,height:840});
 evidence.activeText=await action.evaluate(()=>{
   const nodes=[...document.querySelectorAll(".asu-linked-list,.asu-measure,.asu-prose-view")];
   return {roles:nodes.length,stacked:nodes.every(n=>n.getBoundingClientRect().width<=390&&
      n.getBoundingClientRect().width>=220&&getComputedStyle(n).gridTemplateColumns.trim().split(/ +/).length===1),
     stopped:!document.querySelector(".entry-fx,[data-motion-part]")};
 });
 save();assert.deepEqual(evidence.activeText,{roles:3,stacked:true,stopped:true});
 await action.close();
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
 assert(obligations.some(p=>p.kind==="prose"&&p.authorization==="licensed"&&p.stage==="visible"&&p.shown));
 assert(obligations.filter(p=>p.kind==="prose"&&p.shown).every(p=>p.authorization==="licensed"&&p.generated&&p.probed&&p.fit&&p.chosen));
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
