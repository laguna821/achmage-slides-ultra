// Local only. This comparator packs the public synthetic fixtures and contains no vault entry point.
import { harness, study, fixture, sceneNames, tones, policies } from "./acceptance-v5-view.mjs";
import { resolve } from "node:path";
import { pathToFileURL } from "node:url";
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { gzipSync } from "node:zlib";
import assert from "node:assert/strict";

const destination = resolve("build/v5");
const output = resolve(destination, "compare.html");
const original = resolve(process.argv[2] || "build/v5/pre401");
assert.ok(existsSync(resolve(original, "src/v2/render.ts")), "Supply the extracted 4.0.1 source with its generated linguistic bundle");
mkdirSync(destination, {recursive:true});
const md = study + "\n\n" + fixture.slice(fixture.indexOf("## "));
const headings = md.split("\n").filter(x=>/^#{1,2} /.test(x)).map(x=>x.replace(/^#+ /,""));
const assets = new Map(), packs = {};
async function collect(root, version, eligible) {
  const {page,browser,errors,requests}=await harness(root);
  try {
    for(const theme of eligible) for (const tone of tones) for(const density of policies) {
      const html = await page.evaluate(async ({theme,tone,density,md})=>{
        const deck=await compose(md,{}, {...defaults,cacheLayouts:false,defaultTheme:theme,tier3WashMode:tone,density}, {}, {sourcePath:"Print.md"});
        return deck.html;
      },{theme,tone,density,md});
      const slim=html.replace(/data:(?:font|image|application)\/[\w.+-]+;base64,[\da-z+/=]+/gi, url=>{
        if(!assets.has(url)) assets.set(url,assets.size);
        return "@@file-"+assets.get(url)+"@@";
      });
      packs[[version,theme,tone,density].join(".")] = gzipSync(slim).toString("base64");
    }
    assert.deepEqual(errors,[]);
    assert.deepEqual(requests,[]);
  }finally{await browser.close()}
}
// Assertions are part of the deliverable. Exercise the built file over file://, not the renderer harness.
async function check(){
  const {page,browser,errors,requests}=await harness();
  try{
    const settled=async()=>{
      await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>requestAnimationFrame(()=>r())))));
      await page.waitForFunction(()=>Array.from(document.querySelectorAll("iframe")).every(f=>!f.contentDocument.querySelector(".entry-fx,[data-motion-part]")));
    };
    await page.setViewportSize({width:1600,height:780});
    await page.goto(pathToFileURL(output).href);
    await page.waitForSelector('body[data-ready="signature.light.dense.1"]');
    assert.deepEqual(await page.evaluate(()=>[...document.querySelectorAll("iframe")].map(f=>f.contentDocument.querySelector(".slide:not([hidden]) .sheet").dataset.section)),["1","1"]);
    await settled();
    await page.screenshot({path:destination+"/compare.jpg",quality:92});
    await page.frameLocator("#current").locator("#read").evaluate(x=>x.click());
    await page.selectOption("#part","2");
    await page.waitForSelector('body[data-ready="signature.light.dense.2"]');
    await page.selectOption("#theme","oxide");
    await page.selectOption("#tone","dark");
    await page.selectOption("#part","4");
    await page.waitForSelector('body[data-ready="oxide.dark.dense.4"]');
    assert.equal(await page.evaluate(()=>document.querySelector("#current").contentDocument.body.dataset.brand),"oxide");
    await page.setViewportSize({width:411,height:860});
    await page.selectOption("#density","adaptive");
    await page.waitForSelector('body[data-ready="oxide.dark.adaptive.4"]');
    assert.ok(await page.evaluate(()=>document.body.scrollWidth<=innerWidth));
    await settled();
    await page.screenshot({path:destination+"/compare-mobile.jpg",quality:90});
    assert.deepEqual(requests,[]);
    assert.deepEqual(errors,[]);
  }finally{await browser.close()}
}

function app({headings,assets,packs}){
  const $=id=>document.getElementById(id);
  const names=["Signature","Hallym","Energy Spectrum","Energy Bloom","Mono","Oxide"];
  headings.forEach((x,i)=>$("part").add(new Option((i===0?"표지":String(i).padStart(2,"0"))+"   "+x, String(i))));
  $("part").value="1";
  let stamp=0;
  const map=new Map();
  async function unpack(key) {
    const bytes=Uint8Array.from(atob(packs[key]),x=>x.charCodeAt(0));
    const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream("gzip"));
    return (await new Response(stream).text()).replace(/@@file-(\d+)@@/g,(_,n)=>assets[Number(n)]);
  }
  async function open(side,key,part,id){
    const pane=$(side);
    if(!map.has(side)||map.get(side)!==key){
      const html=await unpack(key);
      if(stamp!==id)return;
      const frame=document.createElement("iframe");
      frame.title=pane.title;frame.id=side;frame.allowFullscreen=true;
      const loaded=new Promise(resolve=>frame.addEventListener("load",resolve,{once:true}));
      frame.srcdoc=html;
      pane.replaceWith(frame);map.delete(side);
      await loaded;
      if(stamp!==id)return;
      const doc=frame.contentDocument;
      await Promise.all(Array.from(doc.fonts,face=>face.load()));
      await doc.fonts.ready;
      if(stamp!==id)return;
      map.set(side,key);
    }
    const doc=$(side).contentDocument;
    if(doc.querySelector("#stage.reading"))doc.getElementById("read").click();
    const slides=Array.from(doc.querySelectorAll("#stage>.slide"));
    const current=()=>slides.findIndex(x=>!x.hidden);
    const destination=slides.findIndex(x=>x.querySelector(".sheet").dataset.section===part);
    if(destination<0)throw Error("No source anchor");
    const dir=destination-current();
    for(let i=0;i<Math.abs(dir);i++)doc.getElementById(dir<0?"prev":"next").click();
    if(current()!==destination)throw Error("Page sync");
    const show=()=>$(side+"Count").textContent=(current()+1)+" / "+slides.length;
    const version=key.split(".")[0];
    $(side+"Theme").textContent=names[Array.from($("theme").options).findIndex(o=>o.value===key.split(".")[1])];
    show();
    if(!doc.body.dataset.watched){
      new MutationObserver(show).observe(doc.getElementById("stage"),{subtree:true,attributes:true,attributeFilter:["hidden"]});
      doc.body.dataset.watched=version;
    }
  }
  async function draw(){
    const id=++stamp;
    const theme=$("theme").value,part=$("part").value;
    const pair=$("tone").value+"."+$("density").value;
    const old=["mono","oxide"].includes(theme)?"signature":theme;
    document.body.removeAttribute("data-ready");
    $("status").textContent="같은 구간을 불러오는 중…";
    $("back").disabled=part==="0";$("forward").disabled=Number(part)===headings.length-1;
    try{
      await Promise.all([open("previous","4."+old+"."+pair,part,id),open("current","5."+theme+"."+pair,part,id)]);
      if(stamp!==id)return;
      document.body.dataset.ready=theme+"."+pair+"."+part;
      $("status").textContent=theme!==old?"왼쪽은 4.0.1 기본 테마로 표시합니다.":"두 화면을 같은 원문 구간에 맞췄습니다.";
    }catch{if(stamp===id)$("status").textContent="비교를 열 수 없습니다. 최신 Chrome 또는 Edge로 열어 주세요."}
  }
  document.querySelectorAll("select").forEach(el=>el.onchange=draw);
  for (const [id,step] of [["back",-1],["forward",1]])$(id).onclick=()=>{$("part").selectedIndex+=step;void draw()};
  $("sync").onclick=draw;
  for(const side of ["previous","current"])$(side+"Full").onclick=()=>$(side).requestFullscreen();
  draw();
}

await collect(original,"4",sceneNames.slice(0,4));
await collect(process.cwd(),"5",sceneNames);
const shell=`<!doctype html><html lang="ko"><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>원문과 조판 · Achmage Slides Ultra</title>
<style>
*{box-sizing:border-box}body{margin:auto;background:#f3f5f6;color:#1b2d43;padding:clamp(16px,3vw,55px);font:15px/1.5 "Pretendard Variable","Malgun Gothic",system-ui,sans-serif;max-width:2260px}
header,nav,.actions,.move,section>div,footer{display:flex;align-items:center;gap:10px;flex-wrap:wrap}
header,footer{justify-content:space-between}header{margin-bottom:28px}
header small{display:block;letter-spacing:.1em;color:#087967;font-weight:750}h1{letter-spacing:-.055em;line-height:1.15;font-size:clamp(24px,2.45vw,40px);margin:7px 0}
button,select{background:white;border:1px solid #d7dee6;border-radius:10px;font:inherit;font-weight:600;color:inherit;padding:10px 14px;cursor:pointer;max-width:100%}
button:hover,select:hover{border-color:#16847a}button:disabled{opacity:.38}button:focus-visible,select:focus-visible{outline:3px solid #16847a;outline-offset:3px}
nav{gap:6px}nav select{border-radius:8px;padding:9px}main{display:grid;gap:clamp(12px,1.8vw,30px);grid-template-columns:repeat(2,minmax(0,1fr))}
section>div{margin-bottom:12px;gap:9px}b{font-size:21px;letter-spacing:-.025em}section+section b{color:#007969}span{font-variant-numeric:tabular-nums;color:#53687c}output{margin-left:auto;font-variant-numeric:tabular-nums}
section button{font-size:13px;padding:6px 11px}iframe{border:0;border-radius:12px;background:white;box-shadow:0 7px 24px #18384f12;display:block;width:100%;aspect-ratio:16/9}iframe:fullscreen{height:100vh;border-radius:0}
footer{border-top:1px solid #d8dfe6;margin-top:28px;padding:18px 0}.move{gap:6px}.move select{min-width:236px}#sync{background:#12314d;color:white}p{margin:3px 0;color:#627588;font-size:14px}
@media(max-width:970px){main{grid-template-columns:minmax(0,1fr);gap:20px}header{margin-bottom:17px}footer{margin-top:16px}.move{display:grid;grid-template-columns:44px minmax(0,1fr) 44px 58px;width:100%}.move select{min-width:0;width:100%}.move button,.move select{padding:7px 5px}body{font-size:14px}section>div{margin-bottom:5px}}
</style>
<header><div><small>ACHMAGE SLIDES ULTRA　 /　 가상 원고</small><h1>잉크가 마르는 동안</h1></div>
<nav><select id="theme" aria-label="테마"><option value="signature">Signature</option><option value="hallym">Hallym</option><option value="spectrum">Energy Spectrum</option><option value="bloom">Energy Bloom</option><option value="mono">Mono</option><option value="oxide">Oxide</option></select>
<select id="tone" aria-label="밝기"><option value="light">라이트</option><option value="dark">다크</option></select>
<select id="density" aria-label="밀도"><option value="dense">고밀도</option><option value="adaptive">혼합형</option><option value="sparse">저밀도</option></select></nav></header>
<main>
<section><div><b>4.0.1</b><span id="previousTheme"></span><output id="previousCount"></output><button id="previousFull">전체 화면</button></div><iframe title="이전 버전" id="previous"></iframe></section>
<section><div><b>5.0.0</b><span id="currentTheme"></span><output id="currentCount"></output><button id="currentFull">전체 화면</button></div><iframe title="새 버전" id="current"></iframe></section>
</main>
<footer><div class="move"><button id="back" aria-label="이전 구간">←</button><select id="part" aria-label="원문 구간"></select><button id="forward" aria-label="다음 구간">→</button><button id="sync">정렬</button></div>
<div><div id="status" role="status"></div><p>각 화면에서 장을 넘길 수 있습니다. 정렬을 누르면 선택한 구간의 처음으로 돌아옵니다.</p></div></footer>`;
writeFileSync(output,shell+"<script>("+app.toString()+")("+JSON.stringify({headings,assets:[...assets.keys()],packs}).replaceAll("<","\\u003c")+");</script></html>");
await check();
console.log("Compared",Object.keys(packs).length,"offline HTML players",headings.length,"sections",assets.size,"unique assets.");
