// node rc-compare.cjs <working tree> <output.json>  (one version per process)
// Production NoteRenderer, SlidePreviewView, player, fonts, backgrounds and IDB.
// The host API and the contents of a local note are the only test substitutes.
"use strict";
const fs = require("node:fs"), path = require("node:path");
if (!process.argv[2] || !process.argv[3]) throw Error("Expected repo and JSON path");
const root = path.resolve(process.argv[2]), out = path.resolve(process.argv[3]);
const load = name => require(path.join(root, "node_modules", name));
const { build } = load("esbuild"), { chromium } = load("playwright-core");
const executablePath = [process.env.ACHMAGE_BROWSER, process.env.CHROME_PATH,
  path.join(process.env.LOCALAPPDATA || "", "ms-playwright/chromium_headless_shell-1234/chrome-headless-shell-win64/chrome-headless-shell.exe"),
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"].find(p => p && fs.existsSync(p));
const rounds = Number(process.env.ASU_COMPARE_ROUNDS || 5);
if (!Number.isInteger(rounds) || rounds < 1 || rounds > 20) throw Error("Invalid ASU_COMPARE_ROUNDS");
const md = Array.from({ length: 36 }, (_, i) => [
  "## 관찰 대상 " + (i+1) + "\n\n- 첫 번째 단서\n- 두 번째 단서\n- 세 번째 단서",
  "## 확인 순서 " + (i+1) + "\n\n접수 → 촬영 → 검토 → 공유",
  "## 조명 위치 " + (i+1) + "\n\n오후에는 **그림자**의 길이와 *방향*을 비교합니다.",
][i % 3]).join("\n\n");
const result = { version: JSON.parse(fs.readFileSync(path.join(root,"manifest.json"),"utf8")).version,
  fixture: "spectrum-dark / semantic-combined / 36 sections + file cover", chars: md.length,
  timing: "ms from active note change; first and next require two consecutive animation frames, final markup and source IDs. Ready includes edit and export. Click timings use actual Next; raf2 is a paint proxy.",
  rounds: [], errors: [], done: false };
const dump = () => fs.writeFileSync(out, JSON.stringify(result, null, 2));
const stats = xs => {
  const a = [...xs].sort((a,b) => a-b), n = a.length;
  return { n, median: (a[(n-1)>>1] + a[n>>1])/2, p95: a[Math.ceil(n*.95)-1] };
};
async function bundle() {
  const contents = [
    'import { DEFAULT_SETTINGS, choosePreset } from "./src/settingsDefaults";',
    'import { SlidePreviewView } from "./src/view/slidePreviewView";',
    'import { NoteRenderer } from "./src/v2/render";',
    'import { registerBundle } from "./src/v4/liveFonts";',
    'import { visuals } from "./src/assets/visuals";',
    'window.api = { DEFAULT_SETTINGS, choosePreset, SlidePreviewView, NoteRenderer, registerBundle, visuals };',
  ].join("\n");
  const host = [
    'export const normalizePath=x=>x, requestUrl=()=>{throw Error("offline")};',
    'export function debounce(f,ms){let id;return (...a)=>{clearTimeout(id);id=setTimeout(()=>f(...a),ms)}}',
    'export class Setting{} export class Notice{} export class PluginSettingTab{} export class TFile{}',
    'export class ItemView{constructor(leaf){Object.assign(this,leaf)} registerEvent(){}}',
    'export class SliderComponent{constructor(e){this.sliderEl=e.createEl("input")} setLimits(){return this} setInstant(){return this} setValue(){return this} onChange(){return this}}',
  ].join("\n");
  return (await build({ stdin:{ contents, resolveDir:root, loader:"ts" }, bundle:true, write:false,
    platform:"browser", target:"es2022", minify:true, loader:{".webp":"dataurl"},
    plugins:[{name:"local-host",setup(b){
      b.onResolve({filter:/^(obsidian|node:crypto)$/}, a => ({path:a.path,namespace:"mock"}));
      b.onLoad({filter:/.*/,namespace:"mock"}, a => ({contents:a.path==="obsidian" ? host :
        'export function createHash(){throw Error("unexpected node hash")}' }));
    }}] })).outputFiles[0].text;
}
async function init(markdown) {
  window.activeDocument = document;
  Object.defineProperty(Document.prototype, "win", { get(){return this.defaultView} });
  window.createEl = tag => document.createElement(tag);
  window.sleep = ms => new Promise(r => setTimeout(r,ms));
  Object.assign(HTMLElement.prototype, {
    empty(){ this.replaceChildren() }, addClass(c){ this.classList.add(c) }, removeClass(c){ this.classList.remove(c) },
    createDiv(cls){return this.createEl("div",{cls})}, createSpan(opts){return this.createEl("span",opts)},
    createEl(tag,{cls,text,attr,value}={}){
      const node=document.createElement(tag);
      if(cls)node.className=cls;
      if(text)node.textContent=text;
      if(value)node.value=value;
      for(const [k,v] of Object.entries(attr||{}))node.setAttribute(k,v);
      this.append(node); return node;
    },
  });
  const {DEFAULT_SETTINGS,choosePreset,SlidePreviewView,NoteRenderer,registerBundle,visuals} = window.api;
  const now=()=>performance.now(), raf=()=>new Promise(r=>requestAnimationFrame(r));
  const fontStart=now(), v=visuals();
  const faces=await Promise.all([["Pretendard Variable",v.pretendard,"100 900"],["Google Sans Flex",v.google,"100 900"],["JetBrains Mono",v.mono,"100 800"]]
    .map(async ([name,url,weight])=>{const f=await new FontFace(name,"url("+url+")",{weight,display:"block"}).load();document.fonts.add(f);return f}));
  registerBundle(document,faces);
  const fontMs=now()-fontStart, settings=structuredClone(DEFAULT_SETTINGS);
  choosePreset(settings,"spectrum",true);
  Object.assign(settings,{layoutEngine:"semantic",semanticSelection:"combined",fontChoice:"auto",autoHideControls:false,
    externalImages:false,motion:"auto",tier3WashMode:"dark",cacheLayouts:true,slideEdits:{}});
  const fingerprint = p => JSON.stringify([p.group,p.kind,p.plan?.sourceIds,
    p.html.replace(/^<section data-key="[^"]+" /,"<section ").replace(/ data-evidence-links="[^"]*"/g,"")]);
  const finalPage = p => p && !p.plan?.provisional && (!p.slideReview || p.slideReview.phase==="final");
  const visible = card => !!card && !card.hidden && !card.inert && card.firstElementChild?.getBoundingClientRect().width>0;
  async function next(doc,i){
    const cards=doc.querySelectorAll("#stage > .slide"), button=doc.getElementById("next");
    if(!visible(cards[i]) || !cards[i+1] || button.disabled)throw Error("Next unavailable at "+i);
    const t=now(); button.click();
    const handler=now()-t, ok=visible(cards[i+1]) && cards[i].hidden, flush=now()-t;
    await raf(); const raf1=now()-t; await raf();
    if(!ok || !visible(cards[i+1]))throw Error("Turn did not persist at "+i);
    return {handler,flush,raf1,raf2:now()-t};
  }
  window.measure = async (id,kind)=>{
    let file, start, complete;
    const events={}, on=(name,fn)=>events[name]=fn;
    const vault={on,getName:()=>"rc-compare",adapter:{getBasePath:()=>"/synthetic"},
      read:async()=>markdown,getAbstractFileByPath:p=>p===file?.path?file:null};
    const app={vault,workspace:{on,getActiveFile:()=>file,getLeavesOfType:()=>[]}};
    const containerEl=document.body.createDiv(); containerEl.createDiv(); containerEl.createDiv().style.height="800px";
    const renderer=new NoteRenderer(settings), render=renderer.renderMeasured.bind(renderer);
    const row={id,kind,nav:[]};
    renderer.renderMeasured=async(...args)=>{
      complete=await render(...args); row.composedMs=now()-start; row.layout=complete.layoutStats; return complete;
    };
    const view=new SlidePreviewView({app,containerEl},{settings,renderer,persistDisplay:async()=>{}});
    await view.onOpen();
    try {
      const frame=view.iframe;
      frame.style.cssText="display:block;flex:none;width:1344px;height:756px;border:0";
      await raf(); await raf();
      file={basename:"작업 관찰",extension:"md",path:"sample-"+id+"/작업 관찰.md"};
      start=now(); events["active-leaf-change"]();
      let prior, first, pair, turn, full;
      while(!full || !turn){
        await raf();
        const status=view.statusEl.textContent, m=view.mounted, doc=frame.contentDocument;
        if(now()-start>30000 || status.startsWith("Error:"))throw Error("Preview failed: "+status);
        if(!m || m.doc!==doc || frame.inert || doc.fonts.status!=="loaded" || !faces.every(f=>doc.fonts.has(f)))continue;
        const pages=m.state.pages, cards=doc.querySelectorAll("#stage > .slide");
        const ready=view.editable && !view.exportHtmlButton.disabled && !view.exportMp4Button.disabled &&
          !doc.getElementById("compose-layout")?.disabled && frame.getAttribute("aria-busy")==="false";
        if(ready && (pages.length!==37 || cards.length!==37 || !pages.every(finalPage)))
          throw Error("Incomplete final deck: "+pages.length+" pages, "+status);
        const a=!turn && visible(cards[0]) && finalPage(pages[0]) ? fingerprint(pages[0]) : null;
        const b=a && cards.length>=2 && !doc.getElementById("next")?.disabled && finalPage(pages[1]) ? fingerprint(pages[1]) : null;
        const at=now()-start, same=prior?.doc===doc;
        if(!first && a && same && prior.a===a){first=a;row.firstMs=at;row.firstCount=pages.length}
        if(!full && ready && same && prior.ready){full=m;row.readyMs=at}
        if(!turn && first && a && b && same && prior.a===a && prior.b===b){
          pair=[a,b];row.nextReadyMs=at;row.nextCount=pages.length;
          turn=next(doc,0).then(t=>{row.nextVisibleMs=now()-start;return t});
        }
        prior={doc,a,b,ready};
      }
      row.firstTurn=await turn;
      const final=full.state.pages, finalMarks=final.slice(0,2).map(fingerprint);
      row.verified=first===finalMarks[0] && pair.every((p,i)=>p===finalMarks[i]);
      if(!row.verified || !visible(full.doc.querySelectorAll("#stage > .slide")[1]))throw Error("First pages differ from the final deck or position was lost");
      if(row.layout.storage!==(kind==="cold"?"miss":"hit"))throw Error("Unexpected cache state "+row.layout.storage);
      row.pages=final.length;
      await sleep(350);
      for(let i=1;i<=12;i++){row.nav.push(await next(full.doc,i));await sleep(46)}
      return row;
    } finally {await view.onClose();containerEl.remove()}
  };
  return {fontMs,faces:faces.map(f=>[f.family,f.status]),viewport:[innerWidth,innerHeight]};
}
(async()=>{
  fs.mkdirSync(path.dirname(out),{recursive:true});dump();
  const js=await bundle();
  const browser=await chromium.launch({executablePath,headless:true,args:["--disable-background-networking","--disable-extensions","--disable-gpu","--renderer-process-limit=1"]});
  try {
    result.browser=browser.version();
    const page=await browser.newPage({viewport:{width:1344,height:820},serviceWorkers:"block"});
    page.on("pageerror",e=>result.errors.push(e.message.slice(0,400)));
    await page.route("**/*",r=>r.request().url()==="https://local.invalid/"?r.fulfill({contentType:"text/html",body:"<!doctype html><html><head></head><body></body></html>"}):r.abort());
    await page.goto("https://local.invalid/");await page.context().setOffline(true);
    const css=fs.readFileSync(path.join(root,"styles.css"),"utf8").replace(/\/\* ASU visuals:begin \*\/[\s\S]*?\/\* ASU visuals:end \*\//,"");
    await page.addStyleTag({content:css+"\nbody{margin:0}"});
    await page.addScriptTag({content:js});
    result.init=await page.evaluate(init,md);dump();
    for(let id=0;id<rounds;id++)for(const kind of ["cold","warm"]){
      const row=await page.evaluate(([id,kind])=>window.measure(id,kind),[id,kind]);
      result.rounds.push(row);dump();
      console.log(kind,id+1,row.firstMs,row.nextReadyMs,row.readyMs);
      if(result.errors.length)throw Error("Player errors: "+result.errors.join(" | "));
    }
    result.summary={};
    for(const kind of ["cold","warm"]){
      const rows=result.rounds.filter(r=>r.kind===kind), nav=rows.flatMap(r=>r.nav);
      const summary=result.summary[kind]={};
      for(const key of ["firstMs","nextReadyMs","nextVisibleMs","readyMs","composedMs"])summary[key]=stats(rows.map(r=>r[key]));
      for(const key of ["handler","flush","raf1","raf2"]){
        summary["firstTurn_"+key]=stats(rows.map(r=>r.firstTurn[key]));
        summary["nav_"+key]=stats(nav.map(r=>r[key]));
      }
    }
    result.done=true;dump();console.log(JSON.stringify(result.summary));
  } finally {await browser.close()}
})().catch(e=>{result.errors.push(String(e.stack).slice(0,1800));dump();console.error(e);process.exitCode=1});
