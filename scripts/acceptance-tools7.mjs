import {build} from "esbuild";
import {chromium} from "playwright-core";
import {existsSync,writeFileSync,readFileSync} from "node:fs";
import {pathToFileURL} from "node:url";
import {resolve} from "node:path";
import {zipSync,unzipSync} from "fflate";
import assert from "node:assert/strict";
import * as api from "../build/studio7/contracts.mjs";
const dir=resolve("build/studio7"),url=pathToFileURL(resolve(dir,"Slides-Studio-7.html")).href;
const path=n=>resolve(dir,n),empty=new Map(),blank=api.blank(),s=blank.slides[0];
const original=api.saveProject(blank,empty);
assert.equal((await api.openProject(original)).version,1);
const [a,b]=s.items;
a.cue=api.baseCue(0);a.duration=300;
b.cue={...api.baseCue(1),when:"click",accent:"pulse",exit:"fade",hold:100};b.duration=200;b.delay=140;
const timeline=api.schedule(s,400);
assert.deepEqual(timeline.map(t=>[t.abs,t.finish,t.stage]),[[0,300,0],[840,1890,1]]);
assert.deepEqual(api.schedule(s,0).map(t=>t.start),[0,140]);
const v2=api.saveProject(blank,empty),again=await api.openProject(v2);
assert.equal(again.version,2);assert.equal(again.readonly,false);assert.deepEqual(again.deck,blank);
assert.equal((await api.openProject(original)).version,1);
const z=unzipSync(v2);z["manifest.json"]=Buffer.from(JSON.stringify({...JSON.parse(Buffer.from(z["manifest.json"])),version:3}));
assert.equal((await api.openProject(zipSync(z))).readonly,true);
const group=[0,1,2].map((n)=>({...api.createElement("shape","원자료"),x:20+n*15,y:40,w:10,h:10}));
api.regroup(group.slice(0,2),"group");const inner=group[0].group;api.regroup(group,"group");
assert.equal(api.members(group).length,1);assert.equal(api.schedule({...s,items:group}).length,1);
const copy=api.copySlide({...s,items:group});assert.notEqual(copy.items[0].subgroups[0],inner);
api.scaleSet(group,.8);api.rotateSet(group,20);assert.ok(group.every(e=>e.rotation===20));
api.regroup(group,"ungroup");assert.equal(group[0].group,inner);assert.equal(group[2].group,undefined);
assert.equal(api.guide({x:45.2,y:0,w:10,h:10},[],"x",1000).at,50);
assert.equal(api.guide({x:41,y:0,w:10,h:10},[],"x",1000),undefined);
const item=(kind,id)=>api.insert(api.search("","insert").find(c=>c.kind===kind&&c.id===id));
const chart=item("chart","bar"),table=item("table","base-numeric");
chart.chartStyle={name:"PRIVATE TITLE",axisX:"PRIVATE AXIS",names:["PRIVATE LEGEND"],grid:"dotted",hi:932014,precision:2,unit:"PRIVATE UNIT"};
chart.tones={["row-"+chart.rowIds[1]]:"#112233","series-2":"#ee4444"};chart.text="PRIVATE CONTENT";chart.source="PRIVATE SOURCE";
assert.ok(api.domainIssue({...chart,chartStyle:{hi:0}}));
const td=api.ensureSheet(table);
td.cells[table.rowIds[1]+":"+td.cols[1]]={format:"won",decimals:2,rule:"gt",threshold:0,highlight:"#0551ee"};
td.spans.push({rows:[table.rowIds[0]],cols:td.cols.slice(0,2)});
const tableHtml=api.renderTable(table);assert.match(tableHtml,/colspan="2"/);assert.match(tableHtml,/₩/);assert.match(tableHtml,/#0551ee/);
for(const [kind,count] of [["chart",47],["table",30]]){
 const all=api.search("","insert",undefined,kind);
 assert.equal(all.length,count);
 for(const candidate of all){
  const e=api.insert(candidate),before=JSON.stringify(e.rows);
  if(kind==="chart"){
   const special={donut:{ring:28,center:"도넛 예시"},waffle:{gap:8,radius:2},treemap:{noGroup:true},line:{dots:4,dash:true},bar:{gap:34,weight:14,angle:18,grid:"dashed",axisX:"변경한 축"}};
   e.chartStyle={name:"설정 "+candidate.id,titleSize:22,titleColor:"#882244",labelSize:13,...special[candidate.id]};
   const html=api.renderItem(e,"x",()=>"");
   assert.ok(html.includes("<svg")&&html.includes("설정 "+candidate.id)&&html.includes("#882244")&&!html.includes("NaN"),candidate.id);
   if(candidate.id==="bar")assert.ok(html.includes("변경한 축")&&html.includes("stroke-dasharray"));
   if(candidate.id==="donut")assert.ok(html.includes("도넛 예시"));
   e.chartStyle.hideTitle=true;assert.ok(!api.renderItem(e,"x",()=>"").includes("<figcaption"),candidate.id);
  }else{
   const t=api.ensureSheet(e);
   t.cells[e.rowIds[1]+":"+t.cols[0]]={bg:"#630abd",ink:"#eeffff",bold:true,align:"center",pad:7,line:"dotted",side:"right",border:"#cc33dd"};
   assert.ok(api.renderTable(e).includes("#630abd"),candidate.id);
   const slot=api.decodeDesign(api.encodeDesign([api.makeDesign({...s,items:[e]},"x")]))[0].slots[0];
   const other=api.insert(candidate);api.paint(other,slot,"all");assert.ok(api.renderTable(other).includes("#630abd"));
  }
  assert.equal(JSON.stringify(e.rows),before);
 }
}
const cycle=structuredClone(table);api.convertElement(cycle,"chart","bar");api.convertElement(cycle,"table","base-numeric");
assert.deepEqual(cycle.sheet,table.sheet);assert.deepEqual(cycle.rows,table.rows);
const steps=structuredClone(s);steps.items.push({...api.createElement("text"),cue:api.baseCue(2),duration:1300});
assert.deepEqual(api.schedule(steps,100).map(t=>[t.abs,t.stage]),[[0,0],[1540,1],[0,0]]);
console.log("PASS · style variants on 47 charts, 30 tables, table-chart-table, independent start and click");
const confidential={...s,items:[chart,table,...group]};
const preset=api.makeDesign(confidential,"예시",["보고"]);
const raw=api.encodeDesign([preset]);for(const secret of ["PRIVATE",chart.rowIds[1],inner,"932014","원자료","threshold","source","asset","dataset"])assert.ok(!raw.includes(secret),secret);
assert.deepEqual(api.decodeDesign(raw),[preset]);
assert.throws(()=>api.decodeDesign(raw.replace('"slots":[{','"slots":[{"text":"NO",')));
const recipient=structuredClone(confidential);recipient.items[0].chartStyle={name:"대상 제목",hi:42345};
recipient.items[1].locked=true;const frozen=structuredClone(recipient.items[1]);
api.useDesign(recipient,preset);assert.equal(recipient.items[0].chartStyle.name,"대상 제목");assert.equal(recipient.items[0].chartStyle.hi,42345);
assert.equal(recipient.items[0].chartStyle.grid,"dotted");assert.deepEqual(recipient.items[1],frozen);
const demo=api.blank().slides[0];demo.paper="#102436";demo.accent="#63dec9";demo.items[0].color="#6deadc";demo.items[1].color="#ffffff";
demo.items[1].fill="#183b53";demo.items[1].variant="steps";demo.items[1].cue={...api.baseCue(1),when:"click"};
const sample=api.makeDesign(demo,"강의 · 단계별 공개",["발표","순서"]);sample.id="lecture-steps";sample.used=0;
const demoBytes=api.encodeDesign([sample]);api.decodeDesign(demoBytes);assert.equal(readFileSync(path("Studio-example.asudesign"),"utf8"),demoBytes);
const fixture=(name,e,assets=empty)=>{const d=api.blank();d.slides[0].items=[e];writeFileSync(path(name+".asu"),api.saveProject(d,assets))};
const inputChart=item("chart","bar");fixture("tools-chart",inputChart);fixture("tools-table",item("table","base-numeric"));
console.log("PASS · nested groups, snap, timeline, v1/v2/v3, cell spans/values, safe design exchange, protected fields");
// Probe in a separate file origin context with the production codec and options.
// A timeout, unexpected message or encoding error on a capable host must fail.
async function avcSupport(browser){
 const probe=await browser.newPage({offline:true});
 try{
  const test=await build({stdin:{resolveDir:process.cwd(),contents:`import {Quality,canEncodeVideo} from "mediabunny";
   window.avc=canEncodeVideo("avc",{width:1920,height:1080,quality:new Quality({bitrate:8000000,bitrateMode:"variable"})});`},bundle:true,write:false,platform:"browser"});
  writeFileSync(path("codec-probe.html"),"<!doctype html><meta charset=utf-8>");
  await probe.goto(pathToFileURL(path("codec-probe.html")).href);
  await probe.addScriptTag({content:test.outputFiles[0].text});
  const supported=await probe.evaluate(()=>window.avc);
  assert.equal(typeof supported,"boolean");return supported;
 }finally{await probe.close()}
}
const executablePath=[process.env.ACHMAGE_BROWSER,process.env.CHROME_PATH,"C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe","/usr/bin/google-chrome","/usr/bin/chromium","/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"].find(p=>p&&existsSync(p));
const browser=await chromium.launch({executablePath,headless:true,args:["--disable-background-networking","--disable-gpu","--renderer-process-limit=2"]});
const errors=[],network=[];
let active;
try{
 for(const mobile of [false,true]){
  const suffix=mobile?"phone":"pc";
  const p=active=await browser.newPage({acceptDownloads:true,hasTouch:mobile,isMobile:mobile,offline:true,viewport:mobile?{width:390,height:844}:{width:1360,height:848}});
  p.setDefaultTimeout(5300);p.on("pageerror",e=>{errors.push(e.message);console.log("Browser error",e.message)});
  p.on("request",r=>{if(/^https?:/.test(r.url()))network.push(r.url())});
  const press=async loc=>mobile?loc.tap():loc.click();
  const btn=(name,scope=p)=>scope.getByRole("button",{name,exact:true}).first(),click=(name,scope)=>press(btn(name,scope));
  const label=name=>p.getByLabel(name,{exact:true}).last();
  const capture=async name=>p.screenshot({path:path("tools-"+name+"-"+suffix+".png")});
  const download=async(fn,n,ms=7000)=>{const out=p.waitForEvent("download",{timeout:ms});await fn();await(await out).saveAs(path(n))};
  const file=async n=>{await click("파일");const chooser=p.waitForEvent("filechooser");await click("파일 열기 · .asu / Markdown");await(await chooser).setFiles(path(n+".asu"))};
  const library=async()=>{await click("내 디자인");await click("개인 디자인 보관함");await p.locator(".library-grid").waitFor()};
  await p.goto(url);await p.locator(".stage .plate").waitFor();
  await click("애니메이션");await press(p.locator(".time-name").nth(1));await label("시작 방식").selectOption("click");
  await label("강조 효과").selectOption("pulse");await click("▶ 재생");await click("일시정지");await capture("timeline");
  await click("순서만 보기");assert.equal(await p.locator(".time-block").first().isVisible(),false);
  if(mobile){
    await p.setViewportSize({width:844,height:390});await capture("rotation");
    await p.setViewportSize({width:390,height:844});
  }
  await click("타임라인 펼치기");
  await click("순서 적용");await click("발표");
  const player=p.frameLocator(".player iframe"),step=player.locator('.box[data-phase="1"]');
  await step.waitFor({state:"attached"});assert.equal(await step.evaluate(el=>el.inert),true);
  await press(player.locator("#next"));assert.equal(await step.evaluate(el=>el.inert),false);
  await press(player.locator("#prev"));assert.equal(await step.evaluate(el=>el.inert),true);
  await click("발표 종료");await p.locator(".player").waitFor({state:"detached"});
  await download(()=>click("저장"),"timeline-"+suffix+".asu");
  const saved=await api.openProject(readFileSync(path("timeline-"+suffix+".asu")));assert.equal(saved.deck.slides[0].items[1].cue.when,"click");
  await library();await label("디자인 이름").focus();await p.keyboard.insertText("내 수업");assert.equal(await label("디자인 이름").inputValue(),"내 수업");await label("태그 · 쉼표로 구분").fill("수업, 연구");
  await click("장표 저장");await p.locator(".design-card").waitFor();await click("즐겨찾기 추가");await btn("즐겨찾기 해제").waitFor();
  await download(()=>click("전체 내보내기"),"exchange-"+suffix+".asudesign");
  assert.equal(api.decodeDesign(readFileSync(path("exchange-"+suffix+".asudesign"),"utf8"))[0].favorite,true);
  await p.reload();await p.locator(".stage .plate").waitFor();await library();await btn("즐겨찾기 해제").waitFor();
  const chooser=p.waitForEvent("filechooser");await click("가져오기");await(await chooser).setFiles(path("Studio-example.asudesign"));
  const card=p.locator(".design-card").filter({hasText:"강의 · 단계별 공개"});await card.waitFor();await capture("library");await click("적용",card);
  await p.locator(".library-grid").waitFor({state:"detached"});await press(p.locator(".stage .box").first());await click("서식 복사");await click("색상",p.locator(".panel"));await press(p.locator(".stage .box").last());
  await click("복사 종료 · 색상");assert.equal(await p.locator(".stage .box").last().evaluate(e=>e.style.color),"rgb(109, 234, 220)");
  await click("실행 취소");await download(()=>click("저장"),"design-"+suffix+".asu");
  await file("tools-chart");await p.locator(".stage .viz").waitFor();await press(p.locator(".stage .box").first());
  await click("차트 세부 설정");await label("차트 제목").fill("변경한 제목");await label("최댓값").fill("1");assert.ok(await btn("차트 설정 적용").isDisabled());
  await label("최댓값").fill("");await label("격자선").selectOption("dashed");await label("가로축 제목").fill("측정값");
  await capture("chart");await click("차트 설정 적용");assert.match(await p.locator(".stage .viz").innerText(),/변경한 제목/);
  await download(()=>click("저장"),"axes-"+suffix+".asu");const c=(await api.openProject(readFileSync(path("axes-"+suffix+".asu")))).deck.slides[0].items[0];
  assert.deepEqual(c.rows,inputChart.rows);assert.equal(c.chartStyle.axisX,"측정값");
  await file("tools-table");await p.locator(".stage table").waitFor();await press(p.locator(".stage .box").first());
  await click("데이터 편집");await click("셀 서식");await click("행 전체");await click("셀 병합");await capture("cells");
  await click("셀 서식 적용");await click("적용");await p.locator(".stage [colspan]").first().waitFor();
  await download(()=>click("저장"),"cells-"+suffix+".asu");
  const merged=await api.openProject(readFileSync(path("cells-"+suffix+".asu")));assert.deepEqual(merged.deck.slides[0].items[0].rows,table.rows);
  await click("데이터 편집");await click("셀 서식");await click("행 전체");await click("병합 해제");await click("셀 서식 적용");await click("적용");
  assert.ok(!(await p.locator(".stage table [colspan]").count()));await click("실행 취소");
  const image=api.createElement("image"),assets=new Map(),bitmap=await p.locator(".stage").screenshot();
  image.asset=await api.putAsset(assets,"image/png",bitmap);fixture("tools-photo",image,assets);
  await file("tools-photo");await p.locator(".stage img").waitFor();await press(p.locator(".stage .box").first());
  if(mobile)await click("이미지 편집");else await p.locator(".stage .box").first().dblclick();await label("마스크").selectOption("oval");await click("좌우 반전");await capture("crop");await click("자르기 적용");
  await download(()=>click("저장"),"crop-"+suffix+".asu");
  const photo=await api.openProject(readFileSync(path("crop-"+suffix+".asu")));
  assert.equal(photo.deck.slides[0].items[0].frame.mask,"oval");assert.ok(Buffer.from(photo.assets.get(image.asset).data).equals(bitmap));
  await click("파일");await download(()=>click("발표용 HTML 저장"),"crop-"+suffix+".html");
  const out=readFileSync(path("crop-"+suffix+".html"),"utf8");assert.ok(!out.includes(bitmap.toString("base64")));assert.ok(out.includes("data:image/png;base64,"));
  if(!mobile){
   await file("timeline-pc");await p.locator('.stage [data-phase="1"]').waitFor();await click("파일");await click("MP4 저장 · 데스크톱");
   await label("장표당 초").fill("1");await label("클릭 대기 초").fill("0.5");await label("장표당 초").focus();
   const unsupported=async why=>{
    let downloaded=false;
    const unexpected=()=>{downloaded=true};p.on("download",unexpected);
    await click("영상 만들기");
    const message=p.locator(".toast").filter({hasNotText:"다운로드"});await message.waitFor();
    assert.equal(await message.innerText(),"이 기기에서는 H.264 인코더를 사용할 수 없습니다.");
    assert.ok(await btn("영상 만들기").isEnabled());
    await click("닫기",p.locator(".panel"));await p.locator(".panel").waitFor({state:"detached"});
    p.off("download",unexpected);assert.equal(downloaded,false);
    const filename="unavailable-"+why+".asu";
    await download(()=>click("저장"),filename);
    assert.equal((await api.openProject(readFileSync(path(filename)))).deck.slides[0].items[1].cue.when,"click");
   };
   const available=await avcSupport(browser);
   console.log("Studio AVC 1920x1080 support",available,browser.version());
   if(!available){
    await unsupported("native");
    assert.notEqual(process.env.STUDIO7_MOVIE,"1","Explicit movie qualification requires native H.264");
    console.log("PASS · native AVC unavailable, exact notice, no movie and project save. No decode on this host.");
   }else{
    const result=p.waitForEvent("download",{timeout:60000});
    const failure=p.locator(".toast").filter({hasNotText:"다운로드"});
    await click("영상 만들기");
    const completed=await Promise.race([result,failure.waitFor({timeout:60000}).then(async()=>{throw Error(await failure.innerText())})]);
    await completed.saveAs(path("click-movie.mp4"));
    const movie=await browser.newPage({offline:true});await movie.setContent("<video muted></video>");
    await movie.evaluate(data=>{const video=document.querySelector("video");video.src=URL.createObjectURL(new Blob([Uint8Array.from(atob(data),c=>c.charCodeAt(0))],{type:"video/mp4"}))},readFileSync(path("click-movie.mp4")).toString("base64"));
    await movie.waitForFunction(()=>document.querySelector("video")?.duration>0);
    const frames=[];
    for(const t of [1.15,2.7]){
     const size=await movie.evaluate(async t=>{const v=document.querySelector("video");v.pause();v.currentTime=t;await new Promise(res=>v.onseeked=res);
      const can=document.createElement("canvas");can.width=192;can.height=108;const ctx=can.getContext("2d");ctx.drawImage(v,0,0,192,108);
      return [v.videoWidth,v.videoHeight,v.duration,ctx.getImageData(0,30,192,72).data.filter((c,i)=>i%4!==3&&c<225).length]},t);
     assert.deepEqual(size.slice(0,2),[1920,1080]);assert.ok(size[2]>3&&size[2]<3.2,JSON.stringify(size));frames.push(size[3]);
    }
    assert.ok(frames[1]>frames[0]+100,JSON.stringify(frames));console.log("PASS · H.264 click wait, before and after pixels",frames);await movie.close();
   }
   // Exercise the negative path even on a workstation with a working encoder.
   await p.addInitScript(()=>Object.defineProperty(window,"VideoEncoder",{value:undefined}));
   await p.reload();await p.locator(".stage .plate").waitFor();
   await file("timeline-pc");await p.locator('.stage [data-phase="1"]').waitFor();
   await click("파일");await click("MP4 저장 · 데스크톱");
   await unsupported("missing");console.log("PASS · missing VideoEncoder, notice and continued project save");
  }
  await p.close();console.log("PASS ·",suffix,"timeline, player, device library, brush, chart, merge, image, portable file");
 }
 assert.deepEqual(errors,[]);assert.deepEqual(network,[]);
} catch(err){
 if(active&&!active.isClosed()){
  console.log("Visible feedback:",await active.locator(".toast,.panel h2").allTextContents());
  await active.screenshot({path:path("tools-error.png")});
 }
 throw err;
}finally{await browser.close()}
