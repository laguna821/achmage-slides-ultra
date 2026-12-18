import {harness,study} from "./acceptance-v5-view.mjs";
import {resolve} from "node:path";
import {mkdirSync} from "node:fs";
import assert from "node:assert/strict";
const ref=process.argv.includes("--reference"),mode=ref?"4.0.1":"5.0.0";
const save=process.argv.includes("--capture");
const out="build/v5/screens/"+mode;
if(save)mkdirSync(out,{recursive:true});
const {page,browser,errors,requests}=await harness(resolve(ref?"build/v5/pre401":"."));
try{
const results=await page.evaluate(async({study,save})=>{
 const docs=study.split("\n## ").slice(1).map(s=>"## "+s);
 const dry=docs[0].split("\n\n").slice(1);
 const cases=[...docs,"## Reading a sign\n\n"+Array.from({length:12},(_,i)=>"**Item "+(i+1)+".** The paper rests under glass while the fibers slowly dry. Its edge shows a different pattern each morning.").join("\n\n"),"## 복합 문단\n\n"+dry.join(" "),"## 기록\n\n"+dry.slice(0,2).join("\n\n")+"\n\n### 작은 변화\n\n"+dry.slice(2,5).join("\n\n")+"\n\n### 다음 관찰\n\n"+dry.slice(5).join("\n\n")];

 const print="인쇄소 안쪽 창가의 작업대 위에 얇은 무늬가 있는 종이와 두꺼운 무늬가 있는 종이를 겹쳐 두고 각각의 두께에 따라 뒷면의 무늬가 얼마나 드러나는지 살폈다. 무늬가 있는 종이와 받침대 사이의 가느다란 틈으로 스며든 빛이 무늬가 있는 종이의 가장자리를 타고 조용히 흘러서 벽에 빛줄기를 만들었다.";
 cases.push("## 한낮의 작업대\n\n"+print, "## 풍경\n\n"+print.replaceAll("무늬가 있는 ",""),"## Summer light\n\nWe put a thick sheet behind a thinner one to check how much of the pattern a reader could see through both layers in direct sunlight. A narrow strip of evening light crossed the table before it came to rest on the opposite wall, leaving only the bottom edge of the photograph in the shade.");
 const snapshots=[];
 const records=[];
 for(const [i,md] of cases.entries()){
  const deck=await compose(md,{}, {...defaults,density:"dense",motion:"reduce",cacheLayouts:false}, {}, {sourcePath:"Study.md",editable:true,livePreview:true});
  const {pages,css}=deck.preview;
  const texts=[],rows=[];
  for(const [j,p] of pages.entries()){
    const iframe=document.createElement("iframe");
    iframe.width="1920";iframe.height="1080";iframe.style="display:block;position:relative;border:none";
    document.body.appendChild(iframe);
    const doc=iframe.contentDocument;
    doc.head.innerHTML="<style>body{margin:0}"+css+"</style>";doc.body.innerHTML=p.html;
    await Promise.all([...doc.fonts].map(face=>face.load()));
    await doc.fonts.ready;
    const area=doc.querySelector(".area");
    const b=area.getBoundingClientRect();
    const items=Array.from(area.querySelectorAll("p,li,th,td,pre,h1,h2,h3,h4,h5,blockquote"));
    const boxes=items.map(x=>x.getBoundingClientRect());
    const overflow=boxes.filter(r=>r.left<b.left-1||r.right>b.right+1||r.bottom>b.bottom+1||r.top<b.top-1).length;
    texts.push(area.textContent.replace(/\s+/gu,""));
    const plan=deck.plans[j];
    const typeSizes=items.map(e=>parseFloat(doc.defaultView.getComputedStyle(e).fontSize));
    rows.push({peak:Math.max(...typeSizes),type:plan.decision.grammar,paragraphs:area.querySelectorAll("p").length,items:items.length,coverage:Math.round(100*plan.decision.height/plan.decision.capacity),overflow});
    if(save) snapshots.push([i,j,iframe]);else iframe.remove();
  }
  const visible=texts.join("");
  const expected=md.replace(/^#{1,6} /gmu,"").replace(/\n\|[-: |]+\|/g,"").replace(/^[->] /gmu,"").replace(/[|*\s]/gu,"");
  if(visible!==expected)throw Error("Content mismatch at "+i+" "+visible.slice(0,60)+" != "+expected.slice(0,60)+" lengths "+visible.length+" "+expected.length);
  records.push(rows);
 }
 if(save){
   document.body.style.margin="0";window.snapshots=snapshots;
   snapshots.forEach(([, ,f])=>f.style.display="none");
 }
 return records;
},{study,save});
console.log(mode,JSON.stringify(results));
if(save){
 await page.setViewportSize({width:1920,height:1080});
 for(const [i,r] of results.entries())for(const j of r.keys()){
  await page.evaluate(([i,j])=>window.snapshots.forEach(([a,b,f])=>f.style.display=a===i&&b===j?"block":"none"),[i,j]);
  await page.screenshot({path:out+"/"+i+"-"+j+".jpg",quality:88});
 }
}
assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
assert.equal(results.flat().reduce((n,p)=>n+p.overflow,0),0);
if (!process.argv.includes('--reference')) {
assert.equal(results[0].length,1,"All eight short paragraphs fit the dense frame");
assert.equal(results[1].length,1,"Keep related note, quote, list and table together");
assert.ok(results[2][0].coverage>=70,"Two short statements in their own section need a clear type hierarchy");
assert.equal(results[3].length,1,"Do not break 12 short notes into independent pairs");
assert.equal(results[4].length,1,"Variable paragraphs and sentence runs share the same physical area");
for (const r of results.slice(6)) {
  assert.equal(r.length,1,"Keep the complete prose run together");
  const frame=r[0];
  if(frame.type==="hero"){
    // The unmodified 5.3 hero uses 65% of the frame for one focal paragraph.
    assert.equal(frame.paragraphs,1);
    assert.ok(frame.peak>=40 && frame.coverage>=65,"Hero text lost its reading scale: "+JSON.stringify(frame));
  } else assert.ok(frame.coverage>=70,"Unexpected whitespace: "+JSON.stringify(frame));
}
assert.equal(results[5].length,1,"Keep subheadings and related details together");
}
}finally{await browser.close()}
