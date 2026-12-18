import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

import { mkdirSync,writeFileSync } from "node:fs";
import {createHash} from "node:crypto";
import {resolve} from "node:path";
import {pathToFileURL} from "node:url";
export const sceneNames=["signature","hallym","spectrum","bloom","mono","oxide"];
export const policies=["adaptive","dense","sparse"];
export const tones=["light","dark"];
export const fixture=`# 빛의 기록

## 표면을 읽는 시간

동관의 예산은 30억 원이고 서관의 예산은 20억 원이다.

| 구분 | 예산 | 기간 | 표본 |
| --- | ---: | ---: | ---: |
| 동관 | 30억 원 | 6개월 | 1,200건 |
| 서관 | 20억 원 | 6개월 | 1,140건 |

같은 기간에 접수한 표본만 포함한다.

## 서로 다른 속도

채집 → 분류 → 복원 → 공개

문서의 표면을 빛에 비추어 보고 원본과 사본의 가장자리를 맞춘다.

| 순번 | 기호 | 점검 수 | 검토 수 | 일자 | 분류 |
| ---: | --- | ---: | ---: | --- | --- |
${Array.from({length:26},(_,i)=>"| "+(i+1)+" | F-"+(200+i)+" | "+(411+i)+" | "+(109+i)+" | 7월 "+(i+1)+"일 | "+(i%2?"재생지":"한지")+" |").join("\n")}

## 무엇을 남길 것인가?

> 빛이 사라지고 나서야 종이의 결이 보였다.

- 기록의 선명도
- 필름의 습도
- 노출의 방향
- 복원한 범위

## 둘을 구분하는 기준

결론은 원래의 색을 남기는 것이다.

## A second reading

The weight of Cotton and Linen was 12 kg and 18 kg, respectively.

| Material | Weight | Batch |
| --- | ---: | --- |
| Cotton | 12 kg | R2 |
| Linen | 18 kg | R3 |

## 표식과 소속

기획·개발·실증 순서로 진행하며 각 단계의 예산은 각각 10억 원, 20억 원, 30억 원이다.

| 공정 | 예산 |
| --- | ---: |
| 기획 | 10억 원 |
| 개발 | 20억 원 |
| 실증 | 30억 원 |

## 검토 일지

1. 노출을 기록한다.
2. 이전 측정치와 대조한다.

\`\`\`js
const channel = "archival";
\`\`\`
`;
// Keep the exported comparison corpus stable. These structured inputs belong to this view check.
const viewFixture=fixture+`
## 공정별 예산

| 구역 | 예산 |
|---|---|
| 동관 | 30억 원 |
| 서관 | 20억 원 |

## 목표와 실적

| 항목 | 실적(명) | 목표(명) |
|---|---:|---:|
| 서울 | 84 | 95 |
| 부산 | 121 | 120 |
| 대전 | 70 | 90 |

---

**어디에서 달라졌을까?**
`;
export async function harness(root=process.cwd(),{sealed=false}={}){
const bundle = await build({
  stdin: {
    contents: `import { compose } from './src/v2/render';
    import {DEFAULT_SETTINGS as defaults,migrate,swapSnapshot} from "./src/settingsDefaults";
    import {parseNote} from './src/v2/source';
    import {attachMediaEvents} from "./src/v4/media";
    import {fitPassage} from "./src/v5/density";
    Object.assign(window,{fitPassage,attachMediaEvents,defaults,compose,parseNote,migrate,swapSnapshot});`,
    resolveDir: root,
  },
  plugins: [
    {
      name: "host",
      setup(b) {
        b.onResolve({ filter: /^node:crypto$/ }, () => ({
          path: "crypto",
          namespace: "mock",
        }));
        b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
          contents:
            'export function createHash(){throw Error("node-only hash")}',
        }));
        b.onResolve({ filter: /^obsidian$/ }, () => ({
          path: "host",
          namespace: "test",
        }));
        b.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents:
            'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export const requestUrl=()=>{throw Error("remote request")};',
        }));
      },
    },
  ],
  bundle: true,
  loader: { ".webp": "dataurl" },
  write: false,
  platform: "browser",
  target: "es2022",
  minify: true,
});
const executablePath = [
  process.env.ACHMAGE_BROWSER,
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((x) => x && existsSync(x));
const browser = await chromium.launch({ executablePath, headless: true });

const errors = [],
  requests = [];
const css=readFileSync(root+"/styles.css", "utf8"),js=bundle.outputFiles[0].text;
async function fresh(){
const page = await browser.newPage({ viewport: { width: 1440, height: 900 },serviceWorkers:"block" });
page.on("pageerror", (e) => errors.push(sealed?"browser":e.message));
await page.route("https://local.invalid/", (r) =>
  r.fulfill({
    contentType: "text/html",
    body: "<!doctype html><html><body></body></html>",
  }),
);
await page.goto("https://local.invalid/");
await page.evaluate(() => {
  Object.defineProperty(Document.prototype, "win", {
    get() {
      return this.defaultView;
    },
  });
  window.activeDocument = document;
  window.createSpan = () => {
    const el = document.createElement("span");
    el.setCssStyles = (styles) => Object.assign(el.style, styles);
    return el;
  };
  window.createEl = (tag) => document.createElement(tag);
  window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
});
await page.route(sealed?"**/*":/^https?:/, (route) => {
  requests.push(sealed?"blocked":route.request().url());
  return route.abort();
});
if(sealed){
  await page.context().setOffline(true);
  await page.routeWebSocket("**/*",ws=>ws.close());
}
await page.addStyleTag({content:css});
await page.addScriptTag({content:js});
return page;
}
const page=await fresh();
return {page,browser,errors,requests,...(sealed?{
  fresh,proof:{css:createHash("sha256").update(css).digest("hex"),js:createHash("sha256").update(js).digest("hex")}
}:{})};
}

export const study="# 잉크가 마르는 동안\n\n## 밤의 인쇄소\n\n**한 장을 오래 보는 일**은 아주 작은 차이를 알아보는 데서 시작된다. 불을 끄고 잠시 기다렸다가 다시 켜면 종이가 품고 있던 색이 비로소 눈에 들어온다.\n\n서쪽 창의 유리에는 가는 금이 있다. 햇빛이 그 자리를 지나면 종이 한쪽에 푸른빛이 번진다. 빛이 옮겨 간 뒤에도 같은 색으로 보일까?\n\n작업자는 첫 인쇄물을 봉투에 따로 보관했다. 활자와 활자 사이에 고인 잉크가 어떻게 마르는지 보기 위해서였다.\n\n**여백의 농도**도 기록에 포함했다. 종이 자체에 남은 얼룩과 인쇄 중에 묻은 자국은 돋보기 아래에서 전혀 다르게 보였다.\n\n벽에 걸린 견본은 덮개가 있어 색이 거의 바래지 않았다. 손으로 넘긴 책의 가장자리는 이미 회색에 가까웠다.\n\n그러나 인쇄가 끝난 날의 색만으로 책의 수명을 가늠하기는 어렵다. 제본을 마친 뒤 종이가 얼마나 자주 공기에 닿는지도 중요했다.\n\n종이를 두 손가락으로 들어 보았다. 전등을 등지면 희미한 무늬가 드러났다. 물결처럼 보이는 선은 종이의 방향을 알려 주었다.\n\n결국 가장 오래 남는 기록은 같은 장소에서 여러 번 나란히 들여다본 결과였다.\n\n## 다른 재료\n\n> 종이와 빛의 조합은 같은 악보를 연주하는 서로 다른 악기와 닮아 있다.\n\n**직물**의 경우에는 빛이 엇갈린 실 틈으로 스며든다. 정면에서 보면 일정해 보이던 무늬가 측면에서는 층을 이룬다.\n\n- 자연광 아래서 읽은 기록\n- 전등을 옮긴 뒤의 기록\n- 시각을 달리한 대조 기록\n\n마지막 사진에는 종이의 방향을 확인할 수 있도록 자를 한쪽에 놓았다.\n\n| 재질 | 보관 구역 | 조건 |\n| --- | --- | --- |\n| 천 | 남측 | 그늘 |\n| 종이 | 북측 | 간접광 |\n\n**보관 조건**은 시료마다 별도 기록에 남겨야 한다.\n\n## 다음 날\n\n바닥에 떨어진 종이 조각이 있었다. 어제 눈에 들어오지 않던 작은 창이었다.\n\n조각을 뒤집으니 활자 한 줄이 거꾸로 비쳤다. 글자는 빛이 있는 쪽을 향해 있었다.";

async function verify(){
 const out="build/v5/view";
 mkdirSync(out,{recursive:true});
 const {page,browser,errors,requests}=await harness();
 const details=[];
 try{
  await page.setViewportSize({width:1440,height:810});
  await page.emulateMedia({reducedMotion:"reduce"});
  const invariants=await page.evaluate(async ()=>{
    const outcomes={};
    const source="[동관](https://example.org/동관)의 예산은 30억 원이고 서관의 예산은 20억 원이다.";
    for(const [label,line] of [["inline",source],["list","- 관찰 내용\n- "+source],["cell","| 요약 | 구분 |\n|---|---|\n| 시작. "+source+" | X |"]]){
      const block=(await parseNote("## 기록\n\n"+line,{},defaults)).flatMap(g=>g.blocks)[0];
      const binding=block.semantics.relations.find(f=>f.slots?.length)?.slots[0];
      outcomes[label]=!!binding&&["owner","field","amount"].every((key,i)=>{
        const literal=["동관","예산","30억 원"][i],b=binding[key];
        return b.start===line.indexOf(literal)&&line.slice(b.start,b.end)===literal;
      });
    }
    const disjoint="기획·개발·실증 순서로 진행하며 본부·지사·공장의 예산은 각각 10억 원, 20억 원, 30억 원이다.";
    const group=(await parseNote("## 계획\n\n"+disjoint,{},defaults)).flatMap(g=>g.blocks);
    outcomes.owner=!group[0].semantics.relations.some(f=>f.kind==="comparison"&&f.status==="confirmed"&&f.labels.join("/")!=="본부/지사/공장");
    const backup=t=>({settingsVersion:12,slideEdits:{note:{id:{title:t}}}});
    const old=migrate({...backup("previous"),upgradeSnapshot:backup("earlier")});
    old.slideEdits.note.id.title="now";
    const titles=s=>[s,s.upgradeSnapshot,s.priorUpgradeSnapshot].map(v=>v?.slideEdits?.note?.id?.title).join("/");
    const twice=swapSnapshot(swapSnapshot(migrate(JSON.parse(JSON.stringify(old))),true));
    outcomes.recover=titles(old)==="now/previous/earlier"&&titles(twice)==="previous/earlier/now"&&titles(swapSnapshot(swapSnapshot(twice),true))===titles(old);
    const vault={getName:()=>"test-gallery"};
    const cache=[];
    for(const custom of [false,true,true,false]){
      const deck=await compose("## 기록\n\n서로 다른 활자에 대해.",vault,{...defaults,defaultTheme:"mono",cacheLayouts:true},custom?{mono:"data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="}:{},{sourcePath:"cache.md"});
      const node=new DOMParser().parseFromString(deck.html,"text/html");
      cache.push([!!node.querySelector(".v5-plate"),deck.layoutStats.storage]);
    }
    outcomes.artwork=cache[2][1]==="hit"&&cache.map(x=>Number(x[0])).join("")==="1001";
    const note="## 검토\n\n재질이 다른 봉투를 쓴다.\n\n| 이름 | 재질 |\n|---|---|\n| 첫째 | 종이 |\n| 둘째 | 천 |\n\n빛을 피해서 보관한다.\n\n~~~js\nconst dim = 1;\n~~~";
    const sample=await compose(note,{}, {...defaults,cacheLayouts:false,density:"dense"}, {}, {});
    const owner=sample.plans.at(-1).sourceIds.at(-1);
    outcomes.ownership=!!owner&&sample.plans.filter(p=>p.sourceIds.includes(owner)).length===1;
    return outcomes;
  });
  console.log("Source and migration invariants",invariants);
  assert.ok(Object.values(invariants).every(Boolean));
  if(process.argv.includes("--invariants"))return;
  const gestures=await page.evaluate(async ()=>{
    const results=[];
    for(const editable of [false,true]){
      const deck=await compose("## Guide\n\n| Item | Location |\n|---|---|\n| Ink | Box |\n| Pen | Case |\n\n## Appendix\n\nFinished.",{}, {...defaults,cacheLayouts:false}, {},{sourcePath:"Touch.md",editable,livePreview:editable});
      const f=document.createElement("iframe");f.style="width:1250px;height:700px;border:none";
      const ready=new Promise(r=>f.onload=r);
      f.srcdoc=deck.html;document.body.replaceChildren(f);await ready;
      const doc=f.contentDocument;
      const table=doc.querySelector(".sheet table"),cell=table.querySelector("td"),sheet=table.closest(".slide");
      if(sheet.hidden)doc.querySelector("#next").click();
      const press=(kind,x)=>cell.dispatchEvent(new f.contentWindow.PointerEvent("pointer"+kind,{pointerType:"touch",pointerId:18,isPrimary:true,button:0,bubbles:true,clientX:x,clientY:310}));
      press("down",580);
      await new Promise(r=>setTimeout(r,610));
      const shown=!doc.querySelector("#asu-lens").hidden;
      press("move",456);press("up",456);
      const held=!sheet.hidden&&!doc.querySelector(".chosen");
      press("down",580);press("move",450);press("up",450);
      results.push({editable,shown,held,swiped:sheet.hidden});
    }
    return results;
  });
  console.log("Touch paths",gestures);
  assert.ok(gestures.every(g=>g.shown&&g.held&&g.swiped));
  const get=async(theme,tone,density,extra={})=>page.evaluate(async({theme,tone,density,md,extra})=>{
   const settings={...defaults,cacheLayouts:false,defaultTheme:theme,tier3WashMode:tone,density,...extra};
   const deck=await compose(md,{},settings,{},{sourcePath:"Synthetic.md"});
   const frame=document.createElement("iframe");
   frame.id="viewer";frame.style="position:fixed;inset:0;width:100vw;height:100vh;border:0";
   document.body.replaceChildren(frame);
   const ready=new Promise(r=>frame.onload=r);
   frame.srcdoc=deck.html;await ready;
   const doc=frame.contentDocument,win=frame.contentWindow;
   await Promise.all(Array.from(doc.fonts,f=>f.load()));await doc.fonts.ready;
   const cards=Array.from(doc.querySelectorAll("#stage>.slide"));
   const goto=i=>{if(cards.findIndex(x=>!x.hidden)!==i)doc.getElementById("next").click()};
   const issue=[],sizes=[],renders=[];
   if(cards.length!==deck.slideCount||!doc.getElementById("asu-lens"))throw Error("player markup");
   const samples=[];
   for(let i=0;i<cards.length;i++){
    goto(i);
    const c=cards[i],sheet=c.querySelector(".sheet");
    if(c.hidden||!sheet.classList.contains(theme)||!sheet.classList.contains(tone))throw Error("wrong theme / frame");
    const area=c.querySelector(".area"),bounds=area.getBoundingClientRect();
    for(const el of area.querySelectorAll("p,li,h1,h2,h3,h4,td,th,figure,pre,.v4-cell,.v4-plot")){
     const r=el.getBoundingClientRect();
     if(!r.width||!r.height||r.left<bounds.left-1||r.top<bounds.top-1||r.right>bounds.right+1||r.bottom>bounds.bottom+1)issue.push([i,el.tagName]);
    }
    for(const el of area.querySelectorAll("table"))sizes.push(parseFloat(win.getComputedStyle(el).fontSize));
    if(area.querySelector(".v4-board, .measured-table, .chart-context, .s52-axis, table") && area.querySelector("figure"))renders.push(i);
    for(const focus of area.querySelectorAll(".v5-anchor,.asu-focus,.hero,.headline,.asu-topic,.asu-arch strong"))samples.push(Math.round(parseFloat(win.getComputedStyle(focus).fontSize)));
   }
   for(let i=1;i<cards.length;i++)doc.getElementById("prev").click();
   const text=doc.getElementById("stage").textContent;
   const kept=["동관의 예산은 30억 원이고 서관의 예산은 20억 원이다.","F-225","F-200","R3","검토 일지",'const channel = "archival";'].every(s=>text.includes(s));
   return {theme,tone,density,kept,issue,charts:renders.length,frames:cards.length,small:Math.min(...sizes),display:samples,brand:doc.body.dataset.brand,contours:!!doc.querySelector(".v5-plate"),table:cards.findIndex(c=>c.querySelector("table"))};
  },{theme,tone,density,md:viewFixture,extra});
  // Browser touch arbitration can emit pointercancel even when the
  // synthetic event dispatch above has a correct down/move/up timeline.
  const session=await page.context().newCDPSession(page);
  try{
   await session.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:2});
   await get("mono","light","dense");
   const frame=page.frameLocator("#viewer");
   const next=()=>frame.locator("#next").evaluate(e=>e.click());
   // The long source table moves when document composition packs captions.
   const slides=frame.locator("#stage .slide");
   const target=await slides.evaluateAll(nodes=>nodes.findIndex(n=>n.querySelector("tbody tr:nth-child(8) td:nth-child(4)")));
   assert.ok(target>=0,"The long source table must be present");
   for(let i=0;i<target;i++)await next();
   const index=()=>frame.locator("#stage").evaluate(s=>[...s.children].findIndex(e=>!e.hidden));
   const before=await index();
   const cell=frame.locator(".slide:not([hidden]) tbody tr:nth-child(8) td:nth-child(4)").first();
   const r=await cell.boundingBox();
   assert.ok(r&&r.width&&r.height);
   const dispatch=(type,dx=0)=>session.send("Input.dispatchTouchEvent",{type,touchPoints:type==="touchEnd"?[]:[{x:r.x+r.width/2-dx,y:r.y+r.height/2}]});
   const bar=frame.locator("#asu-lens");
   const swipe=async hold=>{
    await dispatch("touchStart");
    if(hold)await bar.waitFor({state:"visible",timeout:2500});
    for(const n of [2,12,42,84,106]){
     await dispatch("touchMove",n);
     await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    }
    await dispatch("touchEnd");
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>resolve())));
    return [await bar.isVisible(),await index()];
   };
   const pinned=await swipe(true),moved=await swipe(false);
   console.log("Browser touch",{before,pinned,moved});
   assert.deepEqual(pinned,[true,before],"Held pan retains the lens and slide");
   assert.deepEqual(moved,[false,before+1],"Short swipe navigates");
   await frame.locator("#read").evaluate(e=>e.click());
   assert.equal(await frame.locator("#stage").evaluate(s=>getComputedStyle(s).touchAction),"auto");
  }finally{
   await session.send("Emulation.setTouchEmulationEnabled",{enabled:false});
   await session.detach();
  }
  if(process.argv.includes("--touch"))return;
  const testLens=async n=>{
   const frame=page.frameLocator("#viewer"),bar=frame.locator("#asu-lens");
   for(let j=0;j<n;j++)await frame.locator("#next").evaluate(el=>el.click());
   const table=frame.locator(".slide:not([hidden]) table").first();
   const cell=table.locator("tbody td").first();
   await cell.hover();
   const label=bar.locator("tbody td").first();
   await bar.waitFor({state:"visible",timeout:2400});
   assert.ok((await bar.textContent()).includes("30억 원"));
   assert.ok(await bar.evaluate(el=>el.inert&&el.getAttribute("aria-hidden")==="true"&&!el.querySelector("[id]")));
   await page.screenshot({path:out+"/hover.jpg",quality:92});
   assert.ok(await label.evaluate(td=>{const r=document.createRange();r.selectNodeContents(td);return r.getBoundingClientRect().left>=td.closest("aside").getBoundingClientRect().left}),"Magnify a cell’s text even over blank padding");
   await page.keyboard.press("Escape");
   await bar.waitFor({state:"hidden",timeout:1000});
   await table.focus();await page.keyboard.press("Enter");
   await bar.waitFor({state:"visible",timeout:1000});
   const initial=await bar.locator("div").first().evaluate(e=>e.style.transform);
   await page.keyboard.press("ArrowRight");
   assert.ok(initial&&await table.isVisible());
   await page.keyboard.press("Escape");assert.equal(await bar.isVisible(),false);
   await cell.dispatchEvent("pointerdown",{pointerType:"touch",isPrimary:true,pointerId:16,clientX:290,clientY:380});
   await bar.waitFor({state:"visible",timeout:2200});
   await cell.dispatchEvent("pointerup",{pointerType:"touch",pointerId:16});
   await frame.locator("#next").evaluate(el=>el.click());
   await bar.waitFor({state:"hidden",timeout:1000});
   assert.equal(await frame.locator("body").evaluate(b=>b.classList.contains("reactive")),false);
   await page.setViewportSize({width:390,height:840});
   await frame.locator("#read").evaluate(el=>el.click());
   assert.equal(await frame.locator("#stage.reading").count(),1);
   const ok=await frame.locator("#stage.reading table").evaluateAll(ts=>ts.every(e=>parseFloat(getComputedStyle(e).fontSize)>=16));
   assert.ok(ok,"Reading restores legible tables");
   await page.setViewportSize({width:1440,height:810});
  };
  for(const theme of sceneNames)for(const tone of tones)for(const density of policies){
   const x=await get(theme,tone,density);details.push(x);console.log(JSON.stringify(x));
   assert.deepEqual(x.issue,[]);assert.ok(x.kept&&x.small>=10&&x.brand===theme);
   if(["mono","oxide"].includes(theme))assert.equal(x.contours,true);
   if(density==="dense"){
    assert.ok(x.charts>=3);assert.ok(x.display.some(p=>p>=54));
    const stage=page.frameLocator("#viewer");
    assert.ok(await stage.locator(".area figure .bar strong").evaluateAll(list=>list.some(t=>t.textContent==="30억 원")),"Keep the exact currency spelling on the bar");
    await page.mouse.move(2,2);
      const photo=async n=>page.screenshot({path:out+"/"+theme+"-"+tone+"-"+n+".jpg",quality:90});
    await photo(0);
    for(let i=1;i<=2;i++){await stage.locator("#next").evaluate(e=>e.click());await photo(i)}
    for(let i=1;i<=2;i++)await stage.locator("#prev").evaluate(e=>e.click());
    if(theme==="signature"&&tone==="light")await testLens(x.table);
   }
  }
  const audit=await page.evaluate(async md=>{
   const s={...defaults,density:"dense",cacheLayouts:false,defaultTheme:"oxide",tier3WashMode:"dark"};
   const keys=[],coverage=[];
   for(let i=0;i<10;i++){
    const deck=await compose(md,{},s,{}, {sourcePath:"A.md",captureVideoArtifact:i===0});
    const shape=deck.plans.map(p=>[p.sourceIds,p.boxes,p.decision.grammar,p.resolved?.components]);
    keys.push(Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(JSON.stringify(shape))))).join("-"));
    if(!i){
     const video=deck.videoArtifactDraft;
     if(video.frames.length!==deck.slideCount||JSON.stringify(video).includes("asu-lens"))throw Error("video contract");
    }
    coverage.push(deck.slideCount);
   }
   return {hashes:new Set(keys).size,frames:coverage};
  },viewFixture);
  assert.equal(audit.hashes,1);
  console.log("Repeated layout",audit);
  assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  writeFileSync(out+"/matrix.json",JSON.stringify({details,audit,errors,requests},null,2));
 }finally{await browser.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await verify();
