// Local regression fixtures, never counted as unseen manuscripts.
import {harness} from "./acceptance-v5-view.mjs";
import {table} from "./atlas-fixtures.mjs";
import fs from "node:fs";
import assert from "node:assert/strict";
import path from "node:path";
const matrix=process.argv.includes("--matrix");
const out=process.env.ASU_EVIDENCE||"build/selection";
fs.mkdirSync(out,{recursive:true});
const sample=(heading,head,rows)=>({heading,head,rows,md:"## "+heading+"\n\n"+table(head,rows)+"\n"});
const cases=[
 sample("부서별 추이",["항목","월","실적(명)"],["해솔","가온","예담","누리"].flatMap((s,j)=>["2026-03","2026-01","2026-02"].map((t,i)=>[s,t,String([70,80,-20][i]+j*15)]))),
 sample("개별 합격률 비교",["항목","합격률(%)"],[["해솔","35"],["누리","25"],["다온","40"]]),
 sample("Target gap",["Name","Actual","Target"],[["East","80","95"],["West","60","65"],["North","75","85"]]),
 sample("Quarterly change",["Name","Date","Value"],["North","East","West","South"].flatMap((s,j)=>["2024","2025","2026"].map((t,i)=>[s,t,String([11,15,8][i]+j*8)]))),
];
const dims=matrix?[["signature","hallym","spectrum","bloom","mono","oxide"],["sparse","adaptive","dense"],["light","dark"]]:[["signature"],["sparse"],["light"]];
const modes=["baseline","rules","forms","combined"];
const {page,browser,errors,requests}=await harness();
const result=[];
const log=path.join(out,matrix?"matrix.json":"smoke.json");
try {
 for(const defaultTheme of dims[0])for(const density of dims[1])for(const tier3WashMode of dims[2]){
  const rows=await page.evaluate(async({defaultTheme,density,tier3WashMode,cases,modes,matrix})=>{
   const s={...defaults,defaultTheme,density,tier3WashMode,cacheLayouts:false,externalImages:false,motion:"reduce"};
   const results=[];
   for(const [idx,item] of cases.entries())for(const mode of modes){
    const {md}=item;
    const run=async settings=>compose(md,{},settings,{},{editable:true,livePreview:true,sourcePath:"Fixture.md"});
    const start=performance.now();
    const deck=await run({...s,semanticSelection:mode});
    const ms=Math.round(performance.now()-start);
    const html=deck.preview.pages.map(p=>p.html).join("");
    const doc=new DOMParser().parseFromString(html,"text/html");
    const charts=Array.from(doc.querySelectorAll("figure"));
    const variants=charts.map(f=>f.dataset.variant??f.dataset.viz??f.dataset.channel??f.className);
    const panels=Array.from(doc.querySelectorAll("[data-series-panel]"));
    const issues=[];
    const traces=deck.preview.pages.flatMap(p=>p.selectionTrace??[]);
    if(!html||/NaN[,"]|Infinity[,"]/.test(html))issues.push("non-finite");
    if(idx===1&&(mode==="rules"||mode==="combined")&&variants.some(v=>/pie|donut|waffle|segmented/.test(v)))issues.push("false-whole");
    if(panels.length){
     if(!traces.some(t=>t.verified==="marks"&&t.choices.includes("small-multiples")&&!t.recipe))issues.push("missing-proof");
     const coords=panels.flatMap(g=>Array.from(g.querySelectorAll("[data-vi]")));
     if(panels.length!==4||new Set(panels.map(p=>p.dataset.domain)).size!==1)issues.push("independent-domain");
     if(new Set(coords.map(c=>c.dataset.vi)).size!==item.rows.length||coords.length!==item.rows.length)issues.push("coordinates");
     for(const c of coords){
      const r=item.rows[Number(c.dataset.vi)];
      if(!r||c.dataset.vc!=="2"||!r.every(v=>c.dataset.vl.includes(v)))issues.push("source-mismatch");
     }
     const svg=panels[0].closest("svg");
     const mounted=document.importNode(svg,true);
     mounted.setAttribute("width","800");mounted.setAttribute("height","430");document.body.appendChild(mounted);
     const boxes=Array.from(mounted.querySelectorAll("text")).map(t=>t.getBBox());
     if(boxes.some(b=>b.x<-.5||b.x+b.width>800.5||b.y<-.5||b.y+b.height>430.5))issues.push("label-bounds");
     for(let i=0;i<boxes.length;i++)for(let j=0;j<i;j++){
      const a=boxes[i],b=boxes[j];
      if(a.x+1<b.x+b.width&&b.x+1<a.x+a.width&&a.y+2<b.y+b.height&&b.y+2<a.y+a.height)issues.push("label-overlap");
     }
     mounted.remove();
    }
    const content=Array.from(doc.querySelectorAll("table tbody tr")).map(r=>Array.from(r.querySelectorAll("td")).map(c=>c.textContent.trim()));
    const source=item.rows.every(r=>content.some(s=>r.every((v,i)=>s[i]===v)));
    if(!source)issues.push("source-table");
    if(!matrix && mode==="baseline"){
      const bare=await run({...s,semanticSelection:undefined});
      if(bare.preview.pages.map(p=>p.html).join("")!==html)issues.push("baseline-change");
    }
    if(!matrix && mode==="combined"){
      const again=await run({...s,semanticSelection:mode});
      if(again.preview.pages.map(p=>p.html).join("")!==html)issues.push("nonrepeatable");
    }
    results.push({defaultTheme,density,tier3WashMode,mode,idx,pages:deck.preview.pages.length,variants,panels:panels.length,traces,source,issues:[...new Set(issues)],ms});
   }
   return results;
  },{defaultTheme,density,tier3WashMode,cases,modes,matrix});
  result.push(...rows);
  fs.writeFileSync(log,JSON.stringify({result,errors,requests},null,2));
 }
 const failed=result.filter(x=>x.issues.length);
 const multiple=result.filter(x=>x.panels).length;
 console.log(JSON.stringify({total:result.length,failed:failed.length,examples:failed.slice(0,2),multiple,errors,requests}));
 assert.equal(result.length,matrix?576:16);
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 assert.equal(failed.length,0);
 assert(multiple>0,"the experiment must reach the live document composer");
 assert(!result.some(x=>x.panels&&["baseline","rules"].includes(x.mode)));
}finally{await browser.close()}
