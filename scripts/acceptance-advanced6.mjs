import assert from "node:assert/strict";
import { withEditor } from "./acceptance-free-transform.mjs";

// The same minified, serialized directScript runs inside both hosts. These
// fixtures contain no raw notes, source AST, remote assets or editor entries.
await withEditor(async (page, open) => {
  const op = name => page.locator('[data-op="' + name + '"]');
  const click = name => op(name).click();
  const card = i => page.locator(".asu-bento-card").nth(i);
  const option = value => page.locator('[data-op="preview"][data-value="' + value + '"]');
  const pick = async i => { await card(i).click(); await card(i).click(); };
  const speed = async () => page.evaluate(() => new Promise(requestAnimationFrame));
  const latest = async () => {
    await speed();
    return page.evaluate(() => window.adjust.at(-1)?.items ?? {});
  };
  const geometry = () => page.locator(".asu-bento-card").evaluateAll(cards =>
    cards.map(card => {
      const {x,y,width,height}=card.getBoundingClientRect();
      return {x,y,width,height};
    }));
  const prepare = html => page.evaluate(html => {
    document.querySelector(".area").innerHTML=html;
    window.base=document.querySelector(".sheet").outerHTML;
  },html);
  const render = patch => page.evaluate(async patch => {
    const state = await tools.adjusted([{key:"sample",html:window.base}],
      {sample:patch},document,window.fixtureCSS);
    const inert = new DOMParser().parseFromString(window.base,"text/html");
    const s = tools.surface(inert.querySelector(".sheet"));
    const clean=tools.safeAdjustment(patch);
    const accepts=s.accepts(clean);
    if (accepts) {s.draw(clean);s.finalize()}
    return {held:state.held,html:state.output[0].html,accepts,inert:inert.body.innerHTML};
  },patch);
  await open();
  await card(1).evaluate(el=>{el.style.marginLeft="40px";el.style.marginTop="30px"});
  await pick(0);
  await card(1).click({modifiers:["Shift"]});
  assert.equal(await page.locator(".chosen").count(),2);
  const before=await geometry();
  await page.keyboard.press("Shift+ArrowDown");
  const moved=await geometry();
  assert.deepEqual(moved.map((r,i)=>r.y-before[i].y),[5,5,0]);
  await page.keyboard.press("Control+z");
  assert.deepEqual(await geometry(),before);
  await page.keyboard.press("Control+y");
  assert.deepEqual(await geometry(),moved);
  const point = await card(0).boundingBox();
  await page.mouse.move(point.x+20,point.y+15);
  await page.mouse.down();
  await page.mouse.move(point.x+20,point.y+53,{steps:3});
  await page.mouse.up();
  const dragged=await geometry();
  assert.deepEqual(dragged.map((r,i)=>r.y-moved[i].y),[38,38,0]);
  await card(2).click({modifiers:["Shift"]});
  await click("position");
  await page.locator('[data-op="align"][data-edge="top"]').click();
  await page.locator('[data-op="distribute"][data-edge="horizontal"]').click();
  const [a,b,c]=await geometry();
  assert.equal(a.y,b.y);
  assert.equal(a.y,c.y);
  assert.ok(Math.abs((b.x-a.x-a.width)-(c.x-b.x-b.width))<.6);
  await click("reset");
  assert.deepEqual(await geometry(),before);

  await open();
  await card(0).click({button:"right"});
  assert.equal(await card(0).evaluate(el=>el.classList.contains("chosen")),true);
  await click("variants");
  await option("rounded").click();
  assert.equal(await card(0).evaluate(el=>el.style.borderRadius),"32px");
  assert.deepEqual(await latest(),{});
  await click("before");
  assert.equal(await card(0).evaluate(el=>el.style.borderRadius),"");
  await click("before");
  await click("commit");
  const rounded=await latest();
  assert.equal(rounded[1].shape,"rounded");
  assert.equal((await render(rounded)).held,0);
  await click("more");await click("lock");
  assert.equal(await op("text").isDisabled(),true);
  await page.keyboard.press("ArrowDown");
  assert.equal((await latest())[1].y,undefined);
  await click("lock");
  await click("duplicate");
  assert.equal(await page.locator(".asu-bento-card").count(),4);
  const clone=await latest();
  assert.equal(clone[4].copy.of,1);
  assert.equal((await render(clone)).held,0);
  await page.keyboard.press("Control+z");
  assert.equal(await page.locator(".asu-bento-card").count(),3);
  await page.keyboard.press("Control+y");
  assert.equal(await page.locator(".asu-bento-card").count(),4);
  await open(.5,{sample:clone});
  assert.equal(await page.locator(".asu-bento-card").count(),4);
  await card(1).click({button:"right"});
  await click("hide");
  const hidden=await latest();
  assert.equal(await card(1).isVisible(),false);
  const published=await render(hidden);
  assert.equal(published.held,0);
  assert.equal(published.accepts,true);
  for (const html of [published.inert,published.html]) {
    assert.doesNotMatch(html,/이웃 카드|contenteditable|runMap|direct-format/);
    assert.match(html,/한글 편집/);
  }
  await page.locator("#direct-reveal").click();
  assert.equal(await card(1).isVisible(),true);
  await click("group");
  await click("more");await click("variants");
  assert.equal(await option("comparison").isVisible(),false);
  await option("vertical").click();
  assert.equal(await option("vertical").isDisabled(),true);
  assert.equal(await page.locator("#direct-review").isVisible(),false);
  assert.equal(await page.locator(".asu-bento").evaluate(el=>el.style.display),"");

  await open();
  await page.locator(".asu-bento-copy").first().evaluate(el=>{
    el.innerHTML="한글 <strong>편집</strong> 연습";
    window.base=document.querySelector(".sheet").outerHTML;
  });
  await pick(0);
  await page.keyboard.press("F2");
  const typing=page.locator(".typing");
  assert.equal(await typing.textContent(),"한글 편집 연습");
  await typing.evaluate(el=>{
    const range=document.createRange();
    range.setStart(el.firstChild,1);range.setEnd(el.firstChild,7);
    const s=getSelection();s.removeAllRanges();s.addRange(range);
  });
  await page.keyboard.press("Control+u");
  assert.equal(await page.evaluate(()=>getSelection().toString()),"글 편집 연");
  await page.keyboard.press("Control+z");
  assert.equal(await page.evaluate(()=>getSelection().toString()),"글 편집 연");
  await page.keyboard.press("Control+Shift+z");
  await page.locator('[data-format="save"]').click();
  const rich=await latest();
  assert.deepEqual(Object.keys(rich[1].formats),["1","2","3"]);
  assert.ok(Object.values(rich[1].formats).every(m=>m[0].flags===4));
  assert.equal((await render(rich)).held,0);
  await page.keyboard.press("F2");
  await typing.evaluate(el=>{
    el.dispatchEvent(new CompositionEvent("compositionstart",{bubbles:true}));
    el.textContent="한글 조합 입력";
    el.dispatchEvent(new InputEvent("input",{bubbles:true,isComposing:true}));
    el.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",bubbles:true,isComposing:true}));
  });
  assert.equal(await typing.count(),1);
  await typing.evaluate(el=>el.dispatchEvent(new CompositionEvent("compositionend",{bubbles:true})));
  await page.keyboard.press("Enter");
  assert.equal(await card(0).locator(".asu-bento-copy").textContent(),"한글 조합 입력");
  await page.keyboard.press("F2");
  await typing.evaluate(el=>{
    const data=new DataTransfer();
    data.setData("text/html",'<img src=x onerror="throw Error()">');
    data.setData("text/plain","붙여넣기 <img>");
    el.dispatchEvent(new ClipboardEvent("paste",{clipboardData:data,bubbles:true,cancelable:true}));
  });
  await page.keyboard.press("Enter");
  assert.equal(await card(0).locator(".asu-bento-copy").textContent(),"붙여넣기 <img>");
  assert.equal(await card(0).locator("img").count(),0);
  assert.equal((await render(await latest())).held,0);

  for (const [kind,child,count,variant] of [
    ["asu-versus","asu-versus-col",2,"comparison"],
    ["asu-timeline","asu-step",3,"sequence"]
  ]) {
    await open();
    await prepare('<div class="'+kind+'" style="display:grid;gap:20px">'+
      Array.from({length:count},(_,i)=>'<article class="'+child+'" data-index="'+i+'">'+
      '<span class="asu-step-badge">'+(i+1)+'</span> 자료 '+(i+1)+'</article>').join("")+"</div>");
    const group=page.locator("."+kind), source=await group.textContent();
    await group.click();
    await click("more");await click("variants");await option(variant).click();await click("commit");
    assert.equal((await latest())[0].layout,variant);
    assert.equal(await group.textContent(),source);
    const wrong=structuredClone(await latest());
    wrong[0].layout=variant==="sequence" ? "comparison" : "sequence";
    assert.equal((await render(wrong)).held,1);
  }

  const chart=unit=>'<figure class="chart" aria-label="비율"><figcaption>비율</figcaption>'+
    [10,20].map((n,i)=>'<div class="bar" style="display:grid;grid-template-columns:1fr 2fr 1fr" data-row="r'+i+'"><span>항목 '+i+
      '</span><span class="track" style="position:relative;height:.8em"><i style="left:0%;width:'+n*5+
      '%"></i><b style="left:0%"></b></span><strong>'+n+(i ? unit : "%")+"</strong></div>").join("")+"</figure>";
  await open();
  await prepare(chart("%"));
  await page.locator("figcaption").click({button:"right"});
  await click("variants");
  const values=await page.locator(".bar").allTextContents();
  for (const value of ["dots","table","bars"]) {
    await option(value).click();
    assert.equal(await op("commit").isVisible(),true,JSON.stringify(await page.evaluate(value=>{
      const el=document.querySelector(".chart");
      return {value,reason:document.querySelector("#toast").textContent,scroll:[el.scrollWidth,el.scrollHeight],client:[el.clientWidth,el.clientHeight]};
    },value)));
    await click("commit");
    assert.equal((await latest())[0].chart,value);
    assert.deepEqual(await page.locator(".bar").allTextContents(),values);
    assert.equal((await render(await latest())).held,0);
    if (value==="dots") assert.equal(await page.locator(".asu-endpoint").count(),2);
    if (value==="table") assert.equal(await page.locator(".track:visible").count(),0);
    await click("more");await click("variants");
  }
  await open();
  await prepare(chart("명"));
  await page.locator("figcaption").click({button:"right"});
  await click("variants");
  assert.equal(await option("table").isVisible(),false);
  assert.equal(await page.locator("#direct-no-choice").isVisible(),true);
  assert.equal((await render({0:{chart:"table",runMap:"[]"}})).held,1);

  const bad=await page.evaluate(()=>[
    {shape:"url(javascript:alert(1))"},{layout:"arbitrary"},{chart:"pie"},{locked:"1"},
    {hide:[0,800]},{hide:[800,2000]},{copy:{of:2,left:0,top:0,width:3,height:3}},
    {x:2000},{style:"position:fixed"},{html:"<script>throw Error()</script>"}
  ].map(change=>{try {tools.safeAdjustment({1:change});return false}catch {return true}}));
  assert.ok(bad.every(Boolean));

  await page.setViewportSize({width:390,height:740});
  await open(.2);
  const device=await page.context().newCDPSession(page);
  await device.send("Emulation.setTouchEmulationEnabled",{enabled:true,maxTouchPoints:1});
  const tap=async el=>{
    const b=await el.boundingBox();
    await device.send("Input.dispatchTouchEvent",{type:"touchStart",touchPoints:[{x:b.x+b.width/2,y:b.y+b.height/2}]});
    await device.send("Input.dispatchTouchEvent",{type:"touchEnd",touchPoints:[]});
    await speed();
  };
  await tap(card(0));
  assert.equal(await page.locator("#tweak.bottom").isVisible(),true);
  await tap(op("multi"));await tap(card(1));
  assert.equal(await page.locator(".chosen").count(),2);
  await tap(op("multi"));await tap(op("zoom"));
  assert.equal(await op("zoom").textContent(),"150%");
  await tap(op("more"));await tap(op("variants"));await tap(option("stripe"));
  await tap(op("commit"));
  assert.deepEqual(Object.values(await latest()).map(p=>p.shape),["stripe","stripe"]);
  const toolbar=await page.locator("#tweak").boundingBox();
  assert.ok(toolbar.y+toolbar.height<=740 && toolbar.x+toolbar.width<=390);
  await device.detach();
  await open();
  await card(0).click({button:"right"});
  await click("variants");
  await option("rounded").click();
  await page.keyboard.press("F2");
  await page.locator(".typing").fill("최근 문구");
  await page.keyboard.press("Enter");
  assert.ok((await card(0).textContent()).includes("최근 문구"));
  assert.ok(!await op("commit").isVisible(),"a stale preview could overwrite the new text");
  console.log("Ultra 6 editor passed multi-selection, free movement, touch tools, shape and chart guards, hidden exports, multi-run Korean text and recovery.");
});
