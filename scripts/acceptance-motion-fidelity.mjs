
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright-core";

// The same player, editor surface and publishing pipeline used by the plugin.
const bundlePlugins = [{name: "obsidian", setup(b) {
    b.onResolve({filter:/^obsidian$/},a=>({path:a.path,namespace:"host"}));
    b.onLoad({filter:/.*/,namespace:"host"},()=>({contents:
      'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export const requestUrl=()=>{throw Error("network")};'
    }));
  }}];
const bundle = await build({
  stdin: { contents: `
    export {design} from "./src/v2/presets";
    export {player} from "./src/v2/player";
    export {DEFAULT_SETTINGS,choosePreset} from "./src/settingsDefaults";
  `, resolveDir: process.cwd() },
  write: false, bundle: true, target: "es2022", platform: "node", format: "cjs",
  minify: true, loader: { ".webp": "dataurl" },
  plugins:bundlePlugins,
});
const mod = { exports: {} };
Function("module","exports",bundle.outputFiles[0].text)(mod,mod.exports);
const {design,player,DEFAULT_SETTINGS,choosePreset} = mod.exports;
function trial(groups,name) {
  const s = structuredClone(DEFAULT_SETTINGS);
  choosePreset(s,name,true);
  s.tier3WashMode = "auto";
  s.tier3Backgrounds = false;
  s.fontChoice = "pretendard";
  const d = design(s,{});
  const pages = groups.map(([name,cls,role],i)=>({
   group:i,title:cls,key:'family-'+i,html:d.sheet("body",i,"검사",i+1,i,
    '<div class="'+name+'">'+[0,1].map(n=>'<div class="'+cls+'" data-index="'+n+'" '+(role?'data-role="'+role+'"':'')+'><span>카드 '+(n+1)+'</span></div>').join("")+'</div>')
  }));
  return player({ css:d.css, tone:d.tone, pages, energy:d.energy, reduce:false,
    actions:{}, bases:{}, hideControls:true, live:false });
}
const executablePath = [
  process.env.ACHMAGE_BROWSER, process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
].find(p=>p&&existsSync(p));

// The first five component types use both lift and press transforms.
const groups = [
  ["asu-bento", "asu-bento-card", "card"],
  ["asu-case-grid", "asu-case-card", "card"],
  ["asu-code-grid", "asu-code-card", "card"],
  ["asu-timeline", "asu-step", "step"],
  ["clusters", "cluster", ""],
  ["asu-kpi-strip", "asu-kpi", "metric"],
  ["asu-versus", "asu-versus-col", "panel"],
  ["asu-ledger", "asu-ledger-row", "row"],
  ["asu-callout-layout", "asu-callout-anchor", "quote"],
  ["asu-callout-layout", "asu-callout-main", "panel"],
  ["asu-code-split", "asu-code-copy", "panel"],
  ["asu-code-split", "asu-code-frame", "panel"],
  ["tiles", "item", ""],
  ["branch-list", "branch-probe", ""],
];
const helper = (await build({
  stdin: {contents: `
    import {surface} from "./src/v2/directRuntime";
    import {motionEngine} from "./src/v2/motion";
    import {webFiles} from "./src/share/web";
    import {buildWebUpdate} from "./src/share/frame";
    Object.assign(window,{surface,engine:motionEngine(),webFiles,buildWebUpdate});
  `, resolveDir:process.cwd()},
  write:false, bundle:true, minify:true, target:"es2022", plugins:bundlePlugins,
})).outputFiles[0].text;

async function publish({root, id, html, groups}) {
  const {files}=await webFiles({root},id,"편집 후 재생",html);
  const index="d/"+id+"/index.html";
  const initial=new TextDecoder().decode(files[index]);
  const doc=new DOMParser().parseFromString(initial,"text/html");
  const edits={};
  for(const [i,sheet] of [...doc.querySelectorAll(".slide > .sheet")].entries()) {
    const view=surface(sheet);
    const j=view.blocks.indexOf(sheet.querySelector("."+groups[i][1]));
    const k=view.runs[j].findIndex(run=>!run.locked);
    edits[sheet.dataset.key]={[j]:{card:view.keys[j],runMap:view.runMap(j),text:{[k]:"수정 1"},
      // Verify that actual transformations compose with pointer feedback.
      ...(i<5 ? {x:3,scale:.96,scaleY:.93} : {})}};
  }
  Object.assign(files,await buildWebUpdate(initial,edits,id));
  return Object.fromEntries(Object.entries(files).map(([k,v])=>{
    let s="";
    for(let i=0;i<v.length;i+=8192) s+=String.fromCharCode(...v.subarray(i,i+8192));
    return [new URL(k,root).href,btoa(s)];
  }));
}

async function inspect({groups, published}) {
  await document.fonts.ready;
  const nextFrame=()=>new Promise(resolve=>requestAnimationFrame(resolve));
  const results=[];
  for(const [i,[,cls]] of groups.entries()) {
    if(i) document.querySelector("#next").click();
    const sheet=document.querySelector(".slide:not([hidden]) > .sheet");
    const t=sheet.querySelector("."+cls);
    function send(kind,buttons=0,target=t,pointerType="mouse") {
      const {left,top}=target.getBoundingClientRect();
      target.dispatchEvent(new PointerEvent(kind,{bubbles:true,pointerType,pointerId:3,
        button:kind==="pointermove"?-1:0,buttons,clientX:left+5,clientY:top+5}));
    }
    send("pointerdown",1,sheet);
    send("pointercancel",0,sheet);
    const state=surface(sheet),j=state.blocks.indexOf(t);
    function role(node) {
      const {plan,targets}=engine.measure(sheet);
      return plan.parts.filter((part,k)=>targets[k]===node&&!part.edge).map(part=>part.role);
    }
    function read() {
      for(const a of t.getAnimations()) if(a instanceof CSSTransition) a.finish();
      const css=getComputedStyle(t);
      return [t.dataset.point??"",css.transform];
    }
    async function sample() {
      send("pointercancel");
      const base=read();
      send("pointermove");
      await nextFrame();
      const over=read();
      send("pointerdown",1);
      const press=read();
      send("pointercancel");
      const restored=read();
      send("pointerdown",1,t,"touch");
      send("pointerup",0,t,"touch");
      send("pointerleave",0,document.getElementById("stage"),"touch");
      t.nextElementSibling.dispatchEvent(new FocusEvent("focusout",{bubbles:true,relatedTarget:t}));
      await nextFrame();
      if(t.dataset.point!=="over") throw Error(cls+" tap ended before paint");
      send("pointercancel",0,t,"touch");
      if(t.dataset.point) throw Error(cls+" cancelled tap still visible");
      return {role:role(t),over:over[0],press:press[0],lifted:over[1]!==base[1],
        pressed:press[1]!==base[1],restored:restored[1]===base[1]};
    }
    const before=await sample();
    if (!published) {
      const k=state.runs[j].findIndex(run=>!run.locked);
      const patch={[j]:{card:state.keys[j],runMap:state.runMap(j),text:{[k]:"수정 1"}}};
      if(!state.accepts(patch)) throw Error(cls+" text rejected");
      state.draw(patch);
      if(!state.valid()) throw Error(cls+" text invalid");
    }
    const after=published ? before : await sample();
    const text=t.textContent, transform=t.style.transform;
    const hide={[j]:{card:state.keys[j],hide:[t.offsetWidth,t.offsetHeight]}};
    if(!state.accepts(hide)) throw Error(cls+" hide rejected");
    state.draw(hide);
    state.finalize();
    const slot=sheet.querySelector("."+cls+"[inert]");
    results.push({before,after,text,transform,hidden:!!slot && role(slot).length===0});
  }
  return results;
}

const root="https://local.invalid/share/",id="1234567890abcdef";
const browser=await chromium.launch({executablePath,headless:true,args:["--disable-gpu","--disable-dev-shm-usage","--disable-software-rasterizer","--js-flags=--max-old-space-size=165"]});
const timeout=setTimeout(()=>{console.error("Motion test timed out");void browser.close()},125000);
try {
  const themes=process.argv.slice(2);
  for(const name of themes.length?themes:["spectrum","signature","bloom","mono","oxide","hallym"]) {
    const html=trial(groups,name);
    const page=await browser.newPage({viewport:{width:1320,height:812},hasTouch:true,reducedMotion:"no-preference"});
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    let resources={};
    await page.route("**/*",r=>{
      const url=r.request().url();
      if(url===root)return r.fulfill({contentType:"text/html; charset=utf-8",body:html});
      if(!resources[url])return r.abort();
      const type=url.endsWith(".js")?"text/javascript":url.endsWith(".css")?"text/css":"text/html";
      return r.fulfill({contentType:type+"; charset=utf-8",body:Buffer.from(resources[url],"base64")});
    });
    console.log(name,"loading player");
    await page.goto(root,{waitUntil:"domcontentloaded",timeout:15000});
    await page.evaluate(helper);
    resources=await page.evaluate(publish,{root,id,html,groups});
    console.log(name,"publishing pipeline ready");
    const live=await page.evaluate(inspect,{groups,published:false});
    console.log(name,"original and edits ready");
    await page.goto(root+"d/"+id+"/index.html",{waitUntil:"domcontentloaded",timeout:15000});
    await page.evaluate(helper);
    const published=await page.evaluate(inspect,{groups,published:true});
    for(const [i,[,cls]] of groups.entries()) {
      const row=live[i], web=published[i], label=name+" "+cls;
      assert.ok(row.before.role.length,label+" entry");
      assert.deepEqual(row.before,{role:row.before.role,over:"over",press:"press",
        lifted:i<5,pressed:i<5,restored:true},label+" baseline");
      assert.deepEqual(row.after,row.before,label+" edited");
      assert.deepEqual(web.after,row.before,label+" republished");
      assert.equal(row.text,"수정 1",label);
      assert.equal(web.text,row.text,label);
      assert.ok(row.hidden && web.hidden,label+" hidden");
      if(i<5)assert.match(web.transform,/scale\(0\.96, 0\.93\)/,label);
    }
    assert.deepEqual(errors,[]);
    await page.close();
    console.log(name,groups.length,"entries, hover, press, restore and hide passed before/after edits and web republish");
  }
} finally {
  clearTimeout(timeout);
  await browser.close();
}
