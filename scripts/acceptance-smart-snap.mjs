import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";
import { chromium } from "playwright-core";

export async function withEditor(test) {
  const js = (await build({
    stdin: {
      contents:'import * as tools from "./src/v2/direct";window.tools=tools;',
      resolveDir:process.cwd()
    },
    bundle:true, write:false, target:"es2022", minify:true, loader:{".webp":"dataurl"},
    plugins:[{name:"fixture", setup(b){
      b.onResolve({filter:/^(?:obsidian|node:crypto)$/},a=>({path:a.path,namespace:"fixture"}));
      b.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:
        'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export function createHash(){throw Error("node-only hash")};export const requestUrl=()=>{throw Error("remote disabled")};'
      }));
    }}]
  })).outputFiles[0].text;
  const executablePath = [
    process.env.ACHMAGE_BROWSER, process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome", "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
  ].find(x=>x&&existsSync(x));
  const browser=await chromium.launch({executablePath,headless:true});
  try {
    const page=await browser.newPage({viewport:{width:1400,height:830},reducedMotion:"reduce"});
    page.setDefaultTimeout(3500);
    const errors=[];
    page.on("pageerror",e=>errors.push(e.message));
    await page.context().setOffline(true);
    const open=async (scale=.5, patches={})=>{
      await page.goto("about:blank");
      await page.addScriptTag({content:js});
      await page.evaluate(({scale,patches})=>{
        const style=document.createElement("style");
        window.fixtureCSS="body{margin:0} *{box-sizing:border-box}.sheet{width:1920px;height:1080px;position:relative;font:36px/1.3 sans-serif;--paper:white;--ink:black}.area{position:absolute;inset:90px}.asu-bento{position:absolute;inset:80px 60px;display:flex;gap:100px;align-items:start}.asu-bento-card{background:#efefef;width:420px;height:240px;padding:12px}.asu-bento-idx{font-size:20px}.asu-bento-copy{display:block}#stage .sheet{transform:scale("+scale+");transform-origin:0 0}";
        style.textContent=window.fixtureCSS+tools.directStyle;
        document.head.appendChild(style);
        window.base='<section class="sheet" data-key="sample"><div class="area"><div class="asu-bento">'+
          ["한글 편집","이웃 카드","끝 카드"].map((t,i)=>'<article class="asu-bento-card" data-index="'+i+'"><span class="asu-bento-idx">0'+(i+1)+'</span><div class="asu-bento-copy">'+t+'</div></article>').join("")+'</div></div></section>';
        document.body.innerHTML='<main id="stage">'+window.base+'</main>'+tools.directMarkup(patches,patches.sample?{sample:window.base}:{});
        window.adjust=[];
        addEventListener("message",event=>{if(event.data?.__achmage==="adjust")window.adjust.push(event.data)});
        const runner=document.createElement("script");
        runner.textContent=tools.directScript();
        document.body.appendChild(runner);
      },{scale,patches});
      return page.locator(".asu-bento-card").first();
    };
    await test(page,open);
    assert.deepEqual(errors,[]);
  } finally {
    await browser.close();
  }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) await withEditor(async (page,open)=>{
  const act=op=>page.locator('[data-op="'+op+'"]').click();
  for (const zoom of [.5,.66]) {
    const card=await open(zoom);
    await card.click();
    assert.equal(await page.locator(".asu-bento.chosen").count(),1);
    await card.click();
    assert.equal(await page.locator(".asu-bento-card.chosen").count(),1);
    await act("position");
    await page.locator("#direct-x").fill("20");
    await page.locator("#direct-y").fill("20");
    await act("move");
    await page.waitForFunction(()=>window.adjust.length===1);
    const saved=await page.evaluate(()=>window.adjust.at(-1));
    assert.ok(saved.items[1].card);
    assert.equal(saved.items[1].x,20);
    assert.equal(await page.locator(".asu-bento-card").nth(1).evaluate(n=>n.style.transform),"");
    await act("undo");
    assert.equal(await card.evaluate(n=>n.style.transform),"");
    await act("redo");
    await act("position");
    const box=await card.boundingBox();
    const x=box.x+40,y=box.y+40;
    await page.mouse.move(x,y);
    await page.mouse.down();
    const move=async delta=>{
      await page.mouse.move(x,y+delta);
      await page.evaluate(()=>new Promise(requestAnimationFrame));
    };
    await move(-20*zoom+4);
    await move(-20*zoom+2);
    assert.equal(await page.locator("#direct-y-guide.attached:visible").count(),1);
    await move(-20*zoom+6);
    assert.equal(await page.locator("#direct-y-guide.attached:visible").count(),1);
    await move(-20*zoom+10);
    assert.equal(await page.locator("#direct-y-guide.attached:visible").count(),0);
    await page.keyboard.down("Control");
    await move(-20*zoom+2);
    assert.equal(await page.locator("#direct-y-guide:visible").count(),0);
    await page.mouse.up();
    await page.keyboard.up("Control");
    assert.ok(await card.evaluate(n=>!n.style.transform.includes(", 0px)")));
    const restored=await open(zoom,{sample:saved.items});
    assert.ok(await restored.evaluate(n=>n.style.transform.includes("20px")));
    await restored.click();await restored.click();
    await act("position");
    await page.locator("#direct-x").fill("420");
    await act("move");
    assert.equal(await page.locator("#toast:visible").count(),1);
    assert.ok(await restored.evaluate(n=>n.style.transform.includes("20px")&&!n.style.transform.includes("420px")));
    await act("group");
    assert.equal(await page.locator(".asu-bento.chosen").count(),1);
    await act("position");
    await page.locator("#direct-y").fill("12");await act("move");
    assert.ok(await page.locator(".asu-bento").evaluate(n=>n.style.transform.includes("12px")));
    assert.ok(await restored.evaluate(n=>n.style.transform.includes("20px")));
    const held=await page.evaluate(async edits=>{
      const bad=structuredClone(edits);
      bad[1].card+="changed";
      return (await tools.adjusted([{key:"sample",html:window.base}],{sample:bad},document,window.fixtureCSS)).held;
    },saved.items);
    assert.equal(held,1);
  }
  console.log("Direct editing: child identity, grouping, zoom, hysteresis, bypass, overlap and restore passed");
});
