import assert from "node:assert/strict";
import {mkdirSync} from "node:fs";
import {harness,sceneNames,tones} from "./acceptance-v5-view.mjs";
const {page,browser,errors,requests}=await harness();
const out="build/review51/controls";
mkdirSync(out,{recursive:true});
try {
 const input=[
 "# Field notes", "## 현장 노트",
 "> [!NOTE] **결을 살펴보기**\n> 빛의 방향을 바꾸면 표면의 결이 보인다.",
 "> [!Important]- 기록의 조건\n> 표본은 늘 같은 조도에서 촬영한다.\n> 1. 광원을 고정한다.\n> 2. 촬영한다.",
 "> [!tip] 관찰 요령\n> 렌즈를 천천히 돌린다.",
 "> [!WARNING]+ 보관 주의\n> 직사광선을 피한다.",
 "## More",
 "> An ordinary quotation.", "> [!success]\n> done\n>\n> > [!custom-name] Nested\n> > body",
 "> [!danger] Checks\n>\n> ~~~js\n> const ok = true;\n> ~~~",
 "> [!info] Bounds\n>\n> | id | note |\n> |---|---|\n> | row | cell |",
 "~~~md\n> [!note] literal\n~~~","> [!example] 긴 기록\n> "+Array.from({length:95},(_,i)=>"단락"+i+"번의 흔적을 남긴다. ".repeat(6)).join("\n> "),
 "## Video", "https://youtu.be/aqz-KE-bpKQ?t=1m02s",
 "[상영](https://www.youtube.com/watch?v=XqZsoesa55w)", "설명과 https://www.youtube.com/shorts/M7lc1UVf-VE 링크가 있다.",
 "- [공개 영상](https://www.youtube.com/live/ScMzIvxBSi4)",
 "![](https://www.youtube.com/embed/dQw4w9WgXcQ)",
 "~~~\nhttps://youtu.be/aqz-KE-bpKQ\n~~~", "https://www.youtube.com.example.com/watch?v=XqZsoesa55w",
 ].join("\n\n");
 const matrix=[];
 for (const brand of sceneNames) for(const tone of tones){
 const result=await page.evaluate(async({input,brand,tone})=>{
 const settings={...defaults,cacheLayouts:false,defaultTheme:brand,tier3WashMode:tone,density:"dense",autoHideControls:false};
 const deck=await compose(input,{},settings,{}, {sourcePath:"Sample.md"});
 const iframe=document.createElement("iframe");iframe.id="demo";iframe.style="position:fixed;inset:0;width:100%;height:100%;border:none";
 document.body.replaceChildren(iframe);const ready=new Promise(r=>iframe.onload=r);iframe.srcdoc=deck.html;await ready;
 const w=iframe.contentWindow,d=w.document;await d.fonts.ready;
 const all=s=>Array.from(d.querySelectorAll(s));
 const q=all(".asu-callout"),areas=all(".area"),body=areas.map(x=>x.textContent).join("");
 const labels=all(".asu-callout-title"),videos=all(".asu-video");
 const clicked=new Set();
 for(let i=0;i<deck.slideCount&&q[0]?.closest(".slide").hidden;i++){d.querySelector("#next").click();clicked.add(i)}
 return {brand,tone,heads:labels.length,types:new Set(q.map(n=>n.dataset.callout)).size,
 styles:new Set(labels.map(n=>w.getComputedStyle(n).color)).size,
 title:labels.some(n=>n.querySelector("strong")?.textContent==="결을 살펴보기"),markers:q.some(n=>n.textContent.includes("[!")),
 text:/An ordinary quotation/.test(body)&&body.includes("[!note] literal")&&body.includes("촬영한다.")&&body.includes("row")&&body.includes("const ok"),
 numbered:q.some(x=>x.querySelectorAll("ol li").length===2),long:Array.from({length:95},(_,i)=>body.split("단락"+i+"번").length===2).every(Boolean),
 vids:videos.map(v=>v.dataset.video),full:videos.every(v=>v.closest(".area").querySelectorAll(".asu-video").length===1&&v.closest(".area").querySelectorAll("p,table,ul").length===0),
 inline:body.includes("설명과")&&body.includes("공개 영상"),start:videos[0]?.dataset.start,
 loaded:all("iframe").length};
 },{input,brand,tone});
 matrix.push(result);
 {
 await page.waitForTimeout(1050);
 await page.screenshot({path:out+"/"+brand+"-"+tone+".jpg",quality:90});
 }
 }
 console.log(matrix[0]);console.log(matrix.map(x=>[x.brand,x.tone,x.heads,x.types,x.styles,x.title,x.numbered,x.long,x.markers,x.text,x.vids.length].join(" ")).join("\n"));

 const media=await page.evaluate(async()=>{
 const vault={}, requests=[];
 const png=document.createElement("canvas");png.width=120;png.height=80;
 const bytes=Uint8Array.from(atob(png.toDataURL().split(",")[1]),x=>x.charCodeAt(0));
 const off=attachMediaEvents(vault,undefined,async url=>{
 requests.push(new URL(url).pathname);
 if(url.endsWith("/nope"))throw Error("offline");
 const bad=url.endsWith("/file");
 return {status:200,headers:{"content-type":bad?"text/html":"image/png"},arrayBuffer:bytes.buffer}
 });
 const note=["![외부 이미지](https://img.example/photo?rev=2026)","![](https://img.example/photo?rev=2026)","![오프라인](https://img.example/nope)","![유형](https://img.example/file)","![로컬](http://127.0.0.1/secret)","![](http://[::1]/other)","![](https://user:pass@img.example/notpublic)"].join("\n\n");
 const read=async opts=>{
 const deck=await compose(note,vault,{...defaults,cacheLayouts:false,...opts},{},{sourcePath:"Samples.md"});
 const html=new DOMParser().parseFromString(deck.html,"text/html");
 return [html.querySelectorAll("img.asu-media[src^='data:image/png']").length,html.querySelectorAll(".missing").length,html.body.textContent.includes("pass@")];
 };
 const documentMode={semanticSelection:"baseline",externalImages:true};
 const migrated=migrate({settingsVersion:14,layoutEngine:"semantic",externalImages:true});
 const presentation=await read({}),restored=await read(migrated);
 const on=await read(documentMode),disabled=await read({...documentMode,externalImages:false});
 const big=document.createElement("canvas");big.width=3840;big.height=2160;
 const pngBig=Uint8Array.from(atob(big.toDataURL().split(",")[1]),x=>x.charCodeAt(0));
 const testVault={};
 const detach=attachMediaEvents(testVault,undefined,async ()=>({status:200,headers:{"Content-Type":"image/png"},arrayBuffer:pngBig.buffer}));
 const large=await compose("## Large\n\n![](https://img.example/cover?signature=private_test_987)",testVault,{...defaults,...documentMode,cacheLayouts:false},{},{sourcePath:"Capture.md",captureVideoArtifact:true});
 if(large.html.includes("private_test_987")||JSON.stringify(large.videoArtifactDraft).includes("private_test_987")||!large.html.includes("v4-screen-crop"))throw Error("remote image query in a detail");
 const clip="## Large\n\n![](https://img.example/cover?signature=private_test_987)";
 const shown=await compose(clip,testVault,{...migrated,cacheLayouts:false},{},{sourcePath:"Capture.md",captureVideoArtifact:true});
 const doc=new DOMParser().parseFromString(shown.html,"text/html");
 if(doc.querySelectorAll("img.asu-media").length!==1||doc.querySelector(".v4-screen-crop")||
    shown.slideCount!==1||shown.videoArtifactDraft?.frames.length!==1||shown.html.includes("private_test_987")||
    JSON.stringify(shown.videoArtifactDraft).includes("private_test_987"))
   throw Error("Presentation must keep one original and one export frame without address leakage");
 detach();
 off();const isolated=await read(documentMode);
 return {presentation,restored,on,disabled,isolated,requests}
 });
 console.log(media);
 assert.deepEqual(media.presentation,[0,7,false]);
 assert.deepEqual(media.restored,[2,5,false]);
 assert.deepEqual(media.on,[2,5,false]);
 assert.deepEqual(media.disabled,[0,7,false]);
 assert.deepEqual(media.isolated,[0,7,false]);
 assert.deepEqual(media.requests.sort(),["/file","/file","/nope","/nope","/photo"]);
 assert.ok(matrix.every(x=>x.heads>=9&&x.types===9&&x.styles>=4&&x.title&&!x.markers&&x.text&&x.numbered&&x.long),"callout title, structure and preservation");
 assert.ok(matrix.every(x=>x.vids.join()==="aqz-KE-bpKQ,XqZsoesa55w,M7lc1UVf-VE,ScMzIvxBSi4,dQw4w9WgXcQ"&&x.full&&x.start==="62"&&!x.loaded&&x.inline),"full-slide video order");


 const prefix=await page.evaluate(async()=>{
   const settings={...defaults,cacheLayouts:false,defaultTheme:"signature",density:"dense"};
   const deck=await compose("## 인쇄실\n\n시험 문단",{},settings,{},{sourcePath:"Test.md"});
   const outer=document.createElement("iframe");outer.style="position:fixed;left:-3000px;width:1920px;height:1080px";
   document.body.append(outer);
   outer.setAttribute("sandbox","allow-same-origin");
   const ready=new Promise(r=>outer.onload=r);outer.srcdoc=deck.html;await ready;
   const d=outer.contentDocument;
   const area=d.querySelector(".area");
   d.body.replaceChildren(area.closest(".sheet"));
   await d.fonts.ready;
   const rows=[];
   for(const header of ["<p>구경 <math><mi>d</mi></math></p>","<h3>전시</h3><blockquote>지난 기록을 확인한다.</blockquote>","<p>Item</p><p>빈 공간</p>"]){
     for(const columns of ["contrast","columns"]){
       const html=header+'<div class="prose '+columns+'"><div>색을 정하기 전에 <strong>빛의 방향</strong>을 확인한다.</div><div>그다음 벽면에 비친 빛의 밝기를 기록한다.</div></div>';
       area.innerHTML=html;
       const keep=area.textContent,height=()=>area.lastElementChild.clientHeight;
       const original=height(),prior=area.firstElementChild.clientHeight;
       const trial=value=>{
          area.innerHTML=value;
          const a=area.getBoundingClientRect();
          return [...area.children].every(el=>{
            const b=el.getBoundingClientRect();
            return b.top>=a.top-.1&&b.bottom<=a.bottom+.1&&el.scrollWidth<=el.clientWidth+1;
          });
       };
       const result=fitPassage(area,html,28,8,trial);
       rows.push({columns,original,final:height(),saved:area.textContent===keep&&prior===area.firstElementChild.clientHeight,checks:result?.measured??0,fit:trial(result?.html??html)});
     }
   }
   outer.remove();return rows;
 });
 console.log("reserved prefix",prefix.map(r=>r.original+"/"+r.final).join(" "));
 assert.ok(prefix.every(r=>r.saved&&r.fit&&r.final>r.original&&r.checks>0&&r.checks<=8),"reserve the prefix and improve the remaining reading panel");
 const edges=await page.evaluate(async()=>{
   const marker="https://youtu.be/aqz-KE-bpKQ";
   const link="[상영][vid]";
   const text=["## "+link,"Intro text for this section.","설명과 "+link+" 내용.","~~~mermaid\nflowchart LR\n A[Start] --> B[Done]\n~~~","![공개][vid]","[vid]: "+marker].join("\n\n");
   const opts={...defaults,cacheLayouts:false,density:"dense"};
   const first=await compose(text,{},opts,{},{sourcePath:"References.md",editable:true});
   const read=d=>new DOMParser().parseFromString(d.html,"text/html");
   const doc=read(first),sheets=[...doc.querySelectorAll(".sheet")];
   const index=sheets.findIndex(x=>x.querySelector(".diagram"));
   const clipped=sheets.filter(x=>x.querySelector(".asu-video")).length;
   const figures=first.editorEntries?.map(e=>e.page);
   const note=Array.from({length:57},(_,i)=>"> "+(i+7)+". 기록항목"+(i+7)+"의 바깥쪽과 종이의 재질을 함께 확인한다.").join("\n");
   const cases=["# Inventory","> [!important] **확인 조건**\n> ### 관찰 결과\n"+note,"> [!warning] 음영과 빛\n> 1. 처음 목록\n>\n> ~~~text\n> light\n> ~~~\n>\n> 3. 이어진 목록\n>\n> | 구분 | 명칭 |\n> |---|---|\n> | 순서 | 바탕색 |"];
   const deck=await compose(cases.join("\n\n"),{},opts,{}, {sourcePath:"Lists.md"});
   const output=read(deck);
   const items=Array.from(output.querySelectorAll(".asu-callout ol>li")).filter(li=>li.textContent.includes("기록항목"));
   const wrong=items.filter((li,n)=>(li.hasAttribute("value")?li.value:li.parentNode.start+[...li.parentNode.children].indexOf(li))!==n+7);
   const empty=Array.from(output.querySelectorAll(".asu-callout li")).filter(li=>!li.textContent.trim()).length;
   const attached=["처음 목록","이어진 목록"].every(label=>[...output.querySelectorAll(".asu-callout")].some(c=>c.textContent.includes(label)));
   return {index,figures,clipped,items:items.length,wrong:wrong.length,empty,attached,
     off:!swapSnapshot({...opts,externalImages:false,upgradeSnapshot:{externalImages:true}}).externalImages&&!migrate({...opts,externalImages:false,previousSettings:{externalImages:true}},true).externalImages};
 });
 console.log(edges);
 assert.ok(edges.off&&edges.index>=0&&edges.figures.includes(edges.index)&&edges.clipped===3,"editor and reference links");
 assert.ok(edges.items===57&&edges.wrong===0&&edges.empty===0&&edges.attached,"numbered callout across frames and code");
 const stream=[];
 await page.route("https://www.youtube-nocookie.com/embed/**",route=>{
   stream.push(route.request().url());
   return route.fulfill({status:200,contentType:"text/html",body:"<!doctype html><title>Offline player test</title>"});
 });
 const d=page.frameLocator("#demo");
 const openVideo=()=>page.evaluate(()=>{
   const doc=document.querySelector("#demo").contentDocument, v=doc.querySelector(".asu-video");
   const slides=[...doc.querySelectorAll(".slide")],i=slides.indexOf(v.closest(".slide"));
   for(let k=0;k<slides.length&&v.closest(".slide").hidden;k++)doc.querySelector("#next").click();
   const frame=v.closest(".sheet"),box=v.getBoundingClientRect(),outer=frame.getBoundingClientRect();
   return {i,size:box.width*box.height/(outer.width*outer.height),overflow:v.scrollHeight-v.clientHeight,
    folios:[...doc.querySelectorAll(".folio")].every((el,index)=>Number(el.textContent)===index+1)};
 });
 const geom=await openVideo();console.log("video geometry",geom);
 assert.ok(geom.i>0&&geom.size>.59&&geom.overflow<=1);
 await page.waitForTimeout(1400);
 await page.screenshot({path:out+"/youtube-poster.jpg",quality:90});
 await d.locator(".asu-play").first().click({timeout:5000});
 await d.locator(".asu-watch iframe").waitFor({timeout:3000});
 await page.waitForFunction(()=>document.querySelector("#demo").contentDocument.querySelector(".asu-watch iframe")?.clientWidth>500);
 assert.ok((await d.locator(".asu-watch iframe").boundingBox()).width>=1400);
 await d.locator(".asu-watch button").click();
 await d.locator(".asu-play").first().press("Enter");
 await d.locator(".asu-watch iframe").waitFor({timeout:3000});
 await page.evaluate(()=>{const d=document.querySelector("#demo").contentDocument;d.dispatchEvent(new Event("previewpending"));});
 assert.equal(await d.locator(".asu-watch").count(),0);
 await d.locator(".asu-play").first().press("Enter");
 await d.locator(".asu-watch iframe").waitFor({timeout:3000});
 await page.evaluate(()=>document.querySelector("#demo").contentDocument.querySelector("#next").click());
 assert.equal(await d.locator(".asu-watch").count(),0);
 assert.ok(stream.length>0&&stream.every(x=>x==="https://www.youtube-nocookie.com/embed/aqz-KE-bpKQ?playsinline=1&autoplay=1&start=62"));
 assert.ok(geom.folios,"folio order after companion clips");
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 console.log("verified",matrix.length);
}finally{await browser.close()}
