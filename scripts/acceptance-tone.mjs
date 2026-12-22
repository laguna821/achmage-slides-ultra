import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright-core";

// Exercise the exported player itself, offline, with all stock image pairs.
const bundle = await build({
  stdin: { contents: `
    export {design} from "./src/v2/presets";
    export {player} from "./src/v2/player";
    export {DEFAULT_SETTINGS,choosePreset} from "./src/settingsDefaults";
  `, resolveDir: process.cwd() },
  write: false, bundle: true, target: "es2022", platform: "node", format: "cjs",
  minify: true, loader: { ".webp": "dataurl" },
  plugins: [{name: "obsidian", setup(b) {
    b.onResolve({filter:/^obsidian$/},a=>({path:a.path,namespace:"host"}));
    b.onLoad({filter:/.*/,namespace:"host"},()=>({contents:
      'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export const requestUrl=()=>{throw Error("network")};'
    }));
  }}]
});
const mod = { exports: {} };
Function("module","exports",bundle.outputFiles[0].text)(mod,mod.exports);
const {design,player,DEFAULT_SETTINGS,choosePreset} = mod.exports;
function trial(name, mode = "auto", assets = {}, art = true) {
  const s = structuredClone(DEFAULT_SETTINGS);
  choosePreset(s,name,true);
  s.tier3WashMode = mode;
  s.tier3Backgrounds = art;
  s.fontChoice = "pretendard";
  const d = design(s,assets);
  const pages = ["cover","body","dense"].map((kind,i)=>({
    group:i,title:name+i,key:"test-"+i,html:d.sheet(kind,i,"모드",i+1,i,
      '<h2 class="headline">한글 시험</h2><div class="lead">반응 시간을 봅니다.</div>')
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
const browser=await chromium.launch({executablePath,headless:true});
try {
  const page=await browser.newPage({viewport:{width:390,height:844},hasTouch:true,isMobile:true,reducedMotion:"reduce"});
  const errors=[];
  page.setDefaultTimeout(4000);
  page.on("pageerror",e=>errors.push(e.message));
  await page.route(/^https?:/,r=>{errors.push(r.request().url());return r.abort()});
  const tone=()=>page.evaluate(()=>document.body.dataset.tone);
  for(const name of ["signature","hallym","spectrum","bloom","mono","oxide"]) {
    const html=trial(name);
    assert.equal((html.match(/data:image\/webp;base64,/g)||[]).length,2,name);
    assert.ok(!html.includes('id="tweak"')&&!html.includes('id="editor-data"'));
    await page.setContent(html);
    assert.deepEqual(errors,[]);
    assert.equal(await tone(),"auto",name);
    const initial=await page.evaluate(()=>{
      window.sheets=Array.from(document.querySelectorAll(".sheet"));
      window.image=()=>getComputedStyle(document.querySelector(".slide:not([hidden]) .scene")).backgroundImage;
      window.firstImage=image();
      window.ink=getComputedStyle(sheets[0]).color;
      return sheets.map(s=>s.classList.contains("dark"));
    });
    const next=initial[0]?"light":"dark";
    await page.locator("#tone").tap();
    await page.waitForFunction(next=>document.body.dataset.tone===next,next);
    assert.equal(await tone(),next,name+" first tap");
    assert.equal(await page.evaluate(()=>image()!=="none"&&image()!==firstImage&&getComputedStyle(sheets[0]).color!==ink),true,name+" palette and plate");
    await page.evaluate(()=>{
      for(const options of [{isComposing:true},{ctrlKey:true},{repeat:true},{altKey:true},{metaKey:true},{shiftKey:true}])
        document.body.dispatchEvent(new KeyboardEvent("keydown",{key:"d",code:"KeyD",bubbles:true,...options}));
      const field=document.createElement("input");
      document.body.append(field);
      field.dispatchEvent(new KeyboardEvent("keydown",{key:"d",code:"KeyD",bubbles:true}));
      field.remove();
    });
    assert.equal(await tone(),next,name+" IME & modifiers");
    await page.keyboard.press("ArrowRight");
    assert.ok(await page.evaluate(next=>!sheets[1].parentElement.hidden && sheets[1].classList.contains(next),next));
    await page.evaluate(()=>document.getElementById("read").click());
    assert.ok(await page.evaluate(next=>sheets.every(s=>s.classList.contains(next)),next));
    await page.keyboard.press("d");
    assert.equal(await tone(),initial[0]?"dark":"light");
    await page.evaluate(()=>document.getElementById("tone-auto").click());
    assert.deepEqual(await page.evaluate(()=>Array.from(document.querySelectorAll(".sheet"),(s,i)=>s===sheets[i]&&s.classList.contains("dark"))),initial);
    assert.equal(await page.evaluate(()=>sheets[0].querySelector(".scene-clip").getAnimations().length),0);
    await page.evaluate(()=>document.getElementById("read").click());
    assert.deepEqual(errors,[]);
    await page.goto("about:blank");
  }
  await page.emulateMedia({reducedMotion:"no-preference"});
  await page.setViewportSize({width:1320,height:744});
  await page.setContent(trial("signature","light"));
  await page.waitForTimeout(800);
  const moved=await page.evaluate(()=>{
    const key=(k,code)=>document.body.dispatchEvent(new KeyboardEvent("keydown",{key:k,code,bubbles:true}));
    key("ㅇ","KeyD");
    const active=document.getAnimations().filter(a=>a.effect.getTiming().duration===180);
    key("ArrowRight","ArrowRight");
    return [active.length>0,active.every(a=>a.playState==="idle"),document.querySelector(".slide:not([hidden]) .sheet").classList.contains("dark")];
  });
  assert.deepEqual(moved,[true,true,true],"cancel tone effects on navigation");
  assert.ok(!trial("mono","auto",{},false).includes('id="tone-plate"'));
  assert.ok(!trial("mono","auto",{mono:"data:image/png;base64,AA=="}).includes('id="tone-plate"'));
  assert.deepEqual(errors,[]);
  console.log("Offline presentation: 6 image pairs, first tap, KeyD, IME, reading, reset, reduced motion, custom artwork and interrupted transitions passed.");
} finally { await browser.close(); }
