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
    const page=await browser.newPage({viewport:{width:1400,height:830},reducedMotion:"reduce",hasTouch:true});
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
    await move(-20*zoom+2);
    await page.mouse.up();
    assert.equal(await page.locator("#direct-y-guide,#direct-x-guide").count(),0);
    const free=await card.boundingBox();
    assert.ok(Math.abs((free.y-box.y)-(-20*zoom+2))<.8);
    assert.equal(await page.locator("[data-resize]:visible").count(),8);
    const drag=async(dir,dx,dy)=>{
      const h=await page.locator('[data-resize="'+dir+'"]').boundingBox();
      const x=h.x+h.width/2,y=h.y+h.height/2;
      await page.mouse.move(x,y);
      await page.mouse.down();
      await page.mouse.move(x+dx,y+dy,{steps:3});
      await page.mouse.up();
    };
    for(const dir of ["e","w","n","s","nw","ne","se","sw"]) {
      await drag(dir,dir.includes("w")?12:dir.includes("e")?-12:0,
        dir.includes("n")?10:dir.includes("s")?-10:0);
      const b=await card.boundingBox();
      const horizontal=/[ew]/.test(dir), vertical=/[ns]/.test(dir);
      assert.ok(horizontal ? b.width<free.width-5 : Math.abs(b.width-free.width)<1,dir+" width");
      assert.ok(vertical ? b.height<free.height-3 : Math.abs(b.height-free.height)<1,dir+" height");
      assert.ok(Math.abs(free.x-b.x+(dir.includes("w")?free.width-b.width:0))<1,dir+" anchor X");
      assert.ok(Math.abs(free.y-b.y+(dir.includes("n")?free.height-b.height:0))<1,dir+" anchor Y");
      if (dir.length===2) assert.ok(Math.abs(b.width/b.height-free.width/free.height)<.01);
      await act("undo");
    }
    await drag("s",0,-12);
    await page.waitForFunction(()=>window.adjust.at(-1).items[1].scaleY<1);
    const resized=await page.evaluate(()=>window.adjust.at(-1).items);
    const resizedCard=await open(zoom,{sample:resized});
    const afterReload=await resizedCard.boundingBox();
    assert.ok(Math.abs(afterReload.width-free.width)<1 && Math.abs(afterReload.height-free.height+12)<1);
    assert.equal(await page.evaluate(()=>[0,2.1,NaN,"1",null].every(scaleY=>{
      try{tools.safeAdjustment({0:{scaleY}});return false}catch{return true}
    })),true);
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
  // RC1 treated a 100% heading as a page full of ink and undid the drag.
  for (const dx of [-90,-24,24,90]) {
    await open(.66);
    await page.locator(".area").evaluate(area=>{
      area.innerHTML='<div class="hero" style="text-align:center;width:100%;margin-top:90px"><h1>HUSH ONE</h1></div>';
    });
    const title=page.locator(".hero"), old=await title.boundingBox();
    const x=old.x+old.width/2,y=old.y+old.height/2;
    await page.mouse.move(x,y);
    await page.mouse.down();
    await page.mouse.move(x+dx,y-10,{steps:5});
    await page.mouse.up();
    const moved=await title.boundingBox();
    assert.ok(Math.abs(moved.x-old.x-dx)<.8 && Math.abs(moved.y-old.y+10)<.8);
    assert.equal(await page.locator(".typing").count(),0);
  }
  await open();
  await page.locator(".sheet").evaluate(sheet=>{
    sheet.classList.add("chart");
    sheet.querySelector(".area").innerHTML='<h2 class="headline">차트 제목</h2>'+
      '<figure class="chart"><figcaption>읽기 전용</figcaption></figure>';
  });
  const hit=async selector=>page.locator(selector).first().evaluate(el=>{
    const range=document.createRange();
    const w=document.createTreeWalker(el,NodeFilter.SHOW_TEXT), node=w.nextNode();
    range.setStart(node,0);range.setEnd(node,1);
    const r=range.getBoundingClientRect();
    return {x:r.left+r.width/2,y:r.top+r.height/2};
  });
  const clickText=async selector=>{const {x,y}=await hit(selector);await page.mouse.click(x,y)};
  const edit=page.locator(".typing");
  await page.evaluate(()=>{
    window.events=[];
    for (const kind of ["pointerdown","pointerup","click"]) document.addEventListener(kind,e=>{
      const p=document.caretPositionFromPoint?.(e.clientX,e.clientY);
      window.events.push([kind,e.target.tagName,e.target.className,e.target.dataset.resize,e.pointerType,e.detail,p?.offsetNode?.textContent?.slice(0,8),p?.offset,!!document.querySelector(".chosen")]);
    },true);
  });
  await clickText(".headline");
  assert.equal(await edit.count(),1,JSON.stringify(await page.evaluate(()=>window.events)));
  assert.equal(await page.locator("#format-px").inputValue(),"54");
  await edit.fill("수정한 제목");
  await page.locator("#format-px").fill("60");
  await page.locator('[data-format="save"]').click();
  assert.equal(await page.locator(".headline").textContent(),"수정한 제목");
  assert.equal(await page.locator(".headline").evaluate(el=>Math.round(parseFloat(getComputedStyle(el.querySelector("span span")).fontSize))),60);
  await clickText(".headline");
  assert.equal(await page.locator("#format-px").inputValue(),"60");
  await page.locator('[data-format="size-up"]').click();
  assert.equal(await page.locator("#format-px").inputValue(),"61");
  await page.keyboard.press("Escape");
  await clickText("figcaption");
  assert.equal(await edit.count(),0);

  // A short line box can have visible glyph overflow. Count the overflow
  // vertically even if the text is much narrower than the full heading.
  await open();
  const inkBounds=await page.evaluate(()=>{
    const sheet=document.querySelector(".sheet");
    sheet.querySelector(".area").innerHTML=
      '<div class="headline" style="height:60px"><h2 style="margin:0;height:72px">시점별 순위</h2></div>'+
      '<div style="position:absolute;top:95px;width:350px;height:180px">다음 박스</div>';
    const st=tools.surface(sheet);
    st.draw({0:{text:{0:"바꾼 제목"}}});
    const accepted=st.valid();
    st.blocks[1].style.top="65px";
    const overlap=st.valid();
    st.blocks[1].style.top="95px";
    st.blocks[0].style.overflow="hidden";
    return [accepted,overlap,st.valid()];
  });
  assert.deepEqual(inkBounds,[true,false,false]);

  await page.setViewportSize({width:390,height:844});
  await open(.19);
  await page.locator(".area").evaluate(area=>{
    area.innerHTML='<div class="v4-screen" style="display:flex;gap:100px">'+
      '<figure class="v4-shot" style="width:550px;height:400px">사진</figure>'+
      '<div class="v4-caption"><h3>설명 제목</h3><p>두 번째 문구</p></div></div>';
  });
  const touch=await hit(".v4-caption p");
  await page.touchscreen.tap(touch.x,touch.y);
  assert.equal(await page.locator(".v4-caption.chosen").count(),1);
  await page.locator('[data-op="text"]').tap();
  const choices=page.locator("#direct-text-list [data-run]");
  assert.equal(await choices.count(),2);
  await choices.nth(1).tap();
  await edit.fill("헤드폰 설명");
  await page.locator('[data-format="save"]').tap();
  assert.equal(await page.locator(".v4-caption p").textContent(),"헤드폰 설명");
  assert.equal(await page.locator(".v4-shot").textContent(),"사진");
  console.log("Direct editing: child identity, grouping, zoom, free dragging, all eight resize handles, anchored edges, axis restore, overlap and restore passed");
});
