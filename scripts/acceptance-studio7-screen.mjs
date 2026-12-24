import {build} from "esbuild";
import { chromium } from "playwright-core";
import { existsSync,readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";
import assert from "node:assert/strict";
const executablePath=[process.env.CHROME_PATH,"C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe","/usr/bin/chromium","/usr/bin/google-chrome","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p=>p&&existsSync(p));
const browser=await chromium.launch({executablePath,headless:true,args:["--disable-background-networking","--disable-gpu","--renderer-process-limit=2"]});
const dir=resolve("build/studio7"),url=pathToFileURL(resolve(dir,"Slides-Studio-7.html")).href;
const errors=[],network=[];
try{
  for(const mobile of [false,true]){
    const p=await browser.newPage({acceptDownloads:true,hasTouch:mobile,isMobile:mobile,offline:true,viewport:mobile?{width:390,height:844}:{width:1360,height:848}});
    p.setDefaultTimeout(6000);
    p.on("pageerror",e=>{errors.push(e.message);console.error("pageerror",e.message)});
    p.on("console",m=>{if(m.type()==="error")console.log("console",m.text().slice(0,140))});
    p.on("request",r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
    const button=(name,scope=p)=>scope.getByRole("button",{name,exact:true});
    const click=async(name,scope=p)=>{const b=button(name,scope).first();await(mobile?b.tap():b.click())};
    const file=async name=>{await click("파일");const chooser=p.waitForEvent("filechooser");await click("파일 열기 · .asu / Markdown");await (await chooser).setFiles(resolve(dir,name))};
    const download=async(fn,name)=>{const d=p.waitForEvent("download");await fn();await (await d).saveAs(resolve(dir,name))};
    await p.goto(url);await p.locator(".stage .plate").waitFor();
    const screen=async name=>p.screenshot({path:resolve(dir,name+(mobile?"-phone":"-desktop")+".png")});
    await screen("editor");
    const positions=await p.evaluate(()=>{const ui=document.getElementById("studio7").shadowRoot;return [ui.querySelector(".tools").getBoundingClientRect().top,ui.querySelector(".stage").getBoundingClientRect().bottom]});
    assert.ok(positions[0]>=positions[1]-1,"editing tools are below slide");
    if(mobile){
      await file("round.asu");await p.locator(".stage .viz").waitFor();
      await p.locator(".stage .box:has(.viz)").tap();await click("데이터 편집");
      const field=p.locator(".matrix tr").nth(1).locator("input").nth(1);
      assert.equal(await field.inputValue(),"41");await field.fill("55");await click("적용");
      await download(()=>click("저장"),"phone.asu");
      await p.locator(".bottom small",{hasText:"저장됨"}).waitFor();
      await p.reload();await p.locator(".stage .viz").waitFor();
      assert.equal(await p.locator(".bottom span").first().textContent(),"2 / 2");
      await click("발표");
      const player=p.frameLocator(".player iframe");
      await player.locator(".plate:not([hidden]) .viz").waitFor();
      await player.locator("#prev").tap();await player.locator("#studio-edit").tap();
      await p.locator(".player").waitFor({state:"detached"});
      assert.equal(await p.locator(".bottom span").first().textContent(),"1 / 2");
      await click("발표");await p.frameLocator(".player iframe").locator(".plate").first().waitFor();await click("발표 종료");
      await p.close();continue;
    }
    const name=p.getByRole("textbox",{name:"프로젝트 이름",exact:true});
    await name.fill("한글 프로젝트");
    await download(()=>name.press("Control+s"),"shortcut.asu");
    await p.locator(".bottom small",{hasText:"저장됨"}).waitFor();
    await p.reload();await p.locator(".stage .plate").waitFor();
    assert.equal(await name.inputValue(),"한글 프로젝트","save includes the active title without clicking outside");
    await click("＋ 삽입");
    const lookup=p.locator(".search");
    await lookup.dispatchEvent("keydown",{key:"Escape",code:"Escape",isComposing:true,bubbles:true});
    assert.equal(await lookup.count(),1,"a composing IME Escape must not dismiss the editor");
    await lookup.press("Escape");await lookup.waitFor({state:"detached"});
    await p.locator(".stage .parts").click({button:"right"});await click("항목 하나 더");assert.equal(await p.locator(".stage .part").count(),4);
    await click("실행 취소");assert.equal(await p.locator(".stage .part").count(),3);await click("다시 실행");
    await click("표현 바꾸기");await p.locator(".search").fill("가로 흐름");await p.locator(".choice").first().click();
    assert.equal(await p.locator(".stage [data-node]").count(),4);await click("실행 취소");
    await click("표현 바꾸기");await p.locator(".search").fill("비교");await p.locator(".choice").first().click();
    assert.equal(await p.locator(".stage .compare").count(),1);
    await click("＋ 새 장표");
    await click("＋ 삽입");await p.locator(".search").fill("이름 × 숫자 열 표");await p.locator(".choice").first().click();
    await click("데이터 편집");
    const basis=p.getByRole("combobox",{name:"비율의 기준"});
    await basis.selectOption("no");await click("적용");await click("데이터 편집");
    assert.equal(await basis.inputValue(),"no");await click("적용");await click("데이터 편집");
    assert.equal(await basis.inputValue(),"no");
    await p.locator(".matrix tr").nth(1).locator("input").nth(1).fill("41");
    assert.equal(await basis.inputValue(),"");await click("적용");
    await click("표현 바꾸기");await p.locator(".search").fill("막대");await screen("search");
    await p.locator(".choice:has(.viz)").first().click();await p.locator(".stage .viz").waitFor();
    await click("잠금");assert.ok(await button("잠금 해제").count());await click("잠금 해제");
    await download(()=>click("저장"),"round.asu");
    await click("파일");await download(()=>click("발표용 HTML 저장"),"test.slides.html");
    if(process.argv.includes("--movie")||process.env.STUDIO7_MOVIE==="1"){
      await click("파일");await click("MP4 저장 · 데스크톱");await p.locator(".panel input[type=number]").fill("1");
      const done=p.waitForEvent("download",{timeout:40000});await click("영상 만들기");
      await Promise.race([done,p.locator(".toast").filter({hasNotText:"다운로드"}).waitFor({timeout:40000}).then(async()=>{throw Error(await p.locator(".toast").innerText())})]);
      await(await done).saveAs(resolve(dir,"sample.mp4"));
      const bytes=readFileSync(resolve(dir,"sample.mp4"));assert.equal(bytes.subarray(4,8).toString(),"ftyp");
      const video=await browser.newPage({offline:true,viewport:{width:960,height:540}});
      await video.goto(pathToFileURL(resolve(dir,"sample.mp4")).href);
      const frames=[];
      for(const time of [.45,1.45,1.06,1.96]){
        const size=await video.evaluate(async t=>{const v=document.querySelector("video");v.pause();v.controls=false;v.currentTime=t;await new Promise(res=>v.onseeked=res);return [v.videoWidth,v.videoHeight,Math.round(v.duration*10)]},time);
        assert.deepEqual(size,[1920,1080,20]);frames.push(await video.screenshot({path:resolve(dir,"mp4-"+time+".png")}));
      }
      assert.ok(!frames[0].equals(frames[1]));assert.ok(!frames[2].equals(frames[3]));await video.close();console.log("MP4 decoded 1920x1080 2s bytes",bytes.length);
    }
    assert.ok(!readFileSync(resolve(dir,"test.slides.html"),"utf8").includes("source.md"));
    await click("＋ 새 장표");await click("＋ 삽입");await p.locator(".search").fill("매개효과");await p.locator(".choice").first().click();
    await click("도식 편집");await click("노드 +");await click("연결");await click("도식 적용");
    assert.equal(await p.locator(".stage [data-node]").count(),4);
    await click("＋ 새 장표");await click("＋ 삽입");await p.locator(".search").fill("Mermaid");await screen("diagram");assert.ok(await p.locator(".choice .diagram").evaluateAll(list=>list.length>0&&list.every(d=>d.getBoundingClientRect().height<=d.parentElement.getBoundingClientRect().height+2)));await p.locator(".choice:has(svg)").first().click();
    await p.locator(".stage svg").waitFor();await p.close();
  }
  // Exercise public URLs without sending requests or original material off the test host.
  for(const mobile of [false,true]){
    const p=await browser.newPage({acceptDownloads:true,hasTouch:mobile,isMobile:mobile,viewport:mobile?{width:390,height:844}:{width:1320,height:860}});
    p.setDefaultTimeout(6000);
    p.on("pageerror",e=>{errors.push(e.message);console.error("pageerror",e.message)});
    const seen=[];
    p.on("requestfailed",r=>errors.push("Media fixture failed "+r.failure()?.errorText));
    await p.route(/^https?:/,async route=>{
      const u=new URL(route.request().url());seen.push(u.hostname);
      if(["i.ytimg.com","images.example.org"].includes(u.hostname))return route.fulfill({contentType:"image/png",headers:{"Access-Control-Allow-Origin":"*"},body:readFileSync(resolve(dir,"editor-phone.png"))});
      if(u.hostname==="www.youtube-nocookie.com")return route.fulfill({contentType:"text/html",body:"<title>video fixture</title><p>Player mounted</p>"});
      return route.abort();
    });
    await p.goto(url);const tap=async b=>mobile?b.tap():b.click();
    const button=name=>p.getByRole("button",{name,exact:true}).first();
    const click=name=>tap(button(name));
    const add=async name=>{
      if(mobile){await click("장표");await click("새 장표")}else await click("＋ 새 장표");
      await click("＋ 삽입");await p.locator(".search").fill(name);
      await tap(p.locator(".choice").filter({hasText:name}).first());
    };
    await add("단위 구성");
    const effects=()=>p.locator(".stage .plate").evaluate(el=>el.getAnimations({subtree:true}).map(a=>[a.id,a.effect.getTiming().duration]));
    let motion=await effects();assert.ok(motion.some(([id,span])=>id.startsWith("asu-waffle-")&&span>50),JSON.stringify(motion));
    await click("↻ 재생");assert.ok((await effects()).some(([id])=>id.startsWith("asu-waffle-")));
    await p.getByLabel("등장 효과",{exact:true}).selectOption("none");
    await click("↻ 재생");assert.ok(!(await effects()).some(([id])=>id.startsWith("asu-waffle-")));
    await p.getByLabel("등장 효과",{exact:true}).selectOption("auto");
    assert.ok((await effects()).some(([id])=>id.startsWith("asu-waffle-")));
    await click("데이터 편집");
    assert.match(await p.locator(".input-guide strong").innerText(),/단위 구성/);
    const field=p.locator(".matrix tr").nth(1).locator("input").nth(1);
    await field.fill("40%");assert.match(await p.locator(".condition").innerText(),/98%.*2%p 부족/);assert.equal(await button("적용").isDisabled(),true);
    await p.screenshot({path:resolve(dir,"condition-"+(mobile?"mobile":"pc")+".png")});
    await field.fill("42%");assert.equal(await button("적용").isEnabled(),true);await click("적용");
    await click("색상 편집");await p.getByLabel("이 항목 HEX",{exact:true}).fill("#e30072");
    await p.screenshot({path:resolve(dir,"palette-"+(mobile?"mobile":"pc")+".png")});await click("색상 적용");
    const markColor=()=>p.locator('.stage [data-vi="0"] rect').first().evaluate(n=>getComputedStyle(n).fill);
    assert.equal(await markColor(),"rgb(227, 0, 114)");
    await add("계층별 면적");await click("데이터 편집");assert.match(await p.locator(".panel .input-guide").innerText(),/합계 100% 제한은 없습니다/);await click("적용");
    await click("색상 편집");await p.getByLabel("이 항목 HEX",{exact:true}).fill("#e30072");await click("색상 적용");
    assert.equal(await markColor(),"rgb(227, 0, 114)");
    await add("외부 이미지 링크");await p.getByLabel("이미지 주소",{exact:true}).fill("https://images.example.org/example.png");await click("이미지 추가");await p.locator(".stage .box img").waitFor().catch(async err=>{console.log(seen,await p.locator(".link-info,.toast").allTextContents());throw err});
    assert.ok(await p.locator(".stage .box img").evaluate(el=>el.src.startsWith("blob:")&&el.naturalWidth>0));
    await add("외부 동영상 링크");const address=p.getByLabel("동영상 주소",{exact:true});
    await address.fill("javascript:alert(1)");await click("동영상 추가");assert.match(await p.locator(".link-info").innerText(),/HTTPS/);
    await address.fill("https://youtu.be/abcdefghijk?t=1m2s");await click("동영상 추가");
    await p.locator(".stage .play-link").waitFor();assert.equal(await p.locator(".stage iframe").count(),0);
    assert.ok(!seen.includes("www.youtube-nocookie.com"));
    assert.ok(await p.locator(".stage .studio-video img").evaluate(el=>el.naturalWidth>0));
    await p.screenshot({path:resolve(dir,"video-card-"+(mobile?"mobile":"pc")+".png"),animations:"disabled"});
    await tap(p.locator(".stage .play-link"));await p.locator(".stage iframe").waitFor();
    assert.match(await p.locator(".stage iframe").getAttribute("src"),/^https:\/\/www\.youtube-nocookie\.com\/embed\/abcdefghijk\?.*start=62/);
    await p.frameLocator(".stage iframe").getByText("Player mounted").waitFor();
    await tap(p.locator(".stage .stop-link"));assert.equal(await p.locator(".stage iframe").count(),0);
    const saved=p.waitForEvent("download");await click("저장");await(await saved).saveAs(resolve(dir,"media-test.asu"));
    await p.locator(".bottom small",{hasText:"저장됨"}).waitFor();
    await p.reload();await p.locator(".stage .play-link").waitFor();
    await click("발표");const player=p.frameLocator(".player iframe");await player.locator(".plate:not([hidden]) .play-link").click();
    await player.frameLocator(".studio-video iframe").getByText("Player mounted").waitFor();
    await player.locator("#prev").click();assert.equal(await player.locator(".studio-video iframe").count(),0);
    await player.locator("#prev").click();assert.equal(await player.locator(".plate:not([hidden]) [data-vi='0'] rect").first().evaluate(n=>getComputedStyle(n).fill),"rgb(227, 0, 114)");
    assert.ok(await player.locator(".plate:not([hidden])").evaluate(el=>el.getAnimations({subtree:true}).some(a=>a.id.startsWith("asu-treemap-"))));
    await click("발표 종료");await p.close();
    console.log("PASS · video fixture, poster, HTTPS image, diagram motion, color persistence, live validation",mobile?"touch":"PC");
  }
  const p=await browser.newPage({offline:true});
  await p.goto(pathToFileURL(resolve(dir,"test.slides.html")).href);
  assert.equal(await p.locator("output").textContent(),"1 / 2");await p.keyboard.press("ArrowRight");assert.equal(await p.locator("output").textContent(),"2 / 2");
  await p.locator(".plate:visible [data-vm]").first().click();await p.locator("#atlas-hint:not([hidden])").waitFor({timeout:3000});
  const api=await import(pathToFileURL(resolve(dir,"contracts.mjs")));
  const phone=await api.openProject(readFileSync(resolve(dir,"phone.asu")));
  assert.equal(phone.deck.slides[1].items[0].rows[1][1],"55");
  const mod=await build({entryPoints:[resolve(dir,"contracts.mjs")],platform:"browser",format:"iife",globalName:"testStudio",bundle:true,write:false});
  const bench=await browser.newPage({offline:true});
  await bench.addScriptTag({content:mod.outputFiles[0].text});
  const results=await bench.evaluate(()=>{
    const api=window.testStudio;
    const styles=document.createElement("style");styles.textContent=api.pageStyle;document.head.append(styles);
    const d=api.blank("20장 구성 확인");d.slides=[];
    const families={},failures=[];const start=performance.now();
    for(const kind of ["mermaid","table","chart","list","graph","shape"]){
      const unique=new Set();for(const choice of api.search("","insert",undefined,kind)){
        if(unique.has(choice.id))continue;unique.add(choice.id);
        const s=api.slide(),e=api.insert(choice);s.items=[e];
        const page=api.markup(document,api.renderSlide(s,()=>""));document.body.replaceChildren(page);
        if(page.querySelector(".unfit")||((kind==="mermaid"||kind==="chart")&&!page.querySelector("svg")))failures.push(choice.id);
        if(d.slides.length<20)d.slides.push(s);
      }
      families[kind]=unique.size;
    }
    const elapsed=Math.round(performance.now()-start);
    const t=api.insert(api.search("","insert",undefined,"table").find(c=>c.id==="base-numeric"));
    const samples=[];for(let i=0;i<20;i++){const time=performance.now();api.search(i%2?"막대":"구성","convert",t);samples.push(performance.now()-time)}
    samples.sort((x,y)=>x-y);
    return {families,failures,elapsed,median:samples[10],count:d.slides.length};
  });
  console.log("Browser drawings",JSON.stringify(results));
  assert.deepEqual(results.failures,[]);assert.equal(results.families.mermaid,32);assert.equal(results.families.chart,47);assert.equal(results.families.table,30);
  assert.deepEqual(network,[]);assert.deepEqual(errors,[]);
  console.log("PASS · offline Chromium desktop / touch 390x844 · table-chart .asu 41 → 55 · 2-slide HTML keys · graph · Mermaid");
}finally{await browser.close()}
