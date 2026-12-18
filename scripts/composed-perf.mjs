// Compare two real product hosts on this machine. A missing baseline is
// an error, never an opportunity to time the candidate against itself.
import {harness} from "./acceptance-v5-view.mjs";
import {mkdirSync,writeFileSync,realpathSync,existsSync} from "node:fs";
import {resolve,join} from "node:path";
import assert from "node:assert/strict";
const old=process.argv[2]??process.env.ASU_BASELINE;
assert(old&&existsSync(join(old,"src/v2/render.ts")),"provide the frozen P-066 root in ASU_BASELINE");
assert.notEqual(realpathSync(old),realpathSync("."));
const out=resolve(process.env.ASU_EVIDENCE??"build/composed-perf");mkdirSync(out,{recursive:true});
const manuscript=["## 안전 점검","창틀을 고쳐 소음을 줄였고, 통로를 넓혀 사고를 예방했으며, 바닥을 높여 침수를 방지했다.",
 "어떤 자료를 먼저 확인해야 할까? 확인한 자료를 어디에 보관해야 할까? 다음 담당자는 누구에게 물어야 할까?",
 "## 대조","업무 일지에는 같은 표현이 여러 차례 나타난다. 처음에는 어떤 상황에서 이 표현이 쓰이는지 알지 못했다. **기록의 순서를 따라 읽어야 실제로 무엇이 달라졌는지 보인다.**",
 "| 월 | 예상 | 실제 |\n| --- | ---: | ---: |\n| 3월 | 108 | 94 |\n| 4월 | 104 | 99 |",
 "## 진행 경로","~~~mermaid\nflowchart TD\n"+Array.from({length:24},(_,i)=>
  " N"+Math.floor(i/2)+" --> N"+(i+1)+"[단계 "+(i+1)+"]").join("\n")+"\n~~~"].join("\n\n");
const frames=async p=>p.evaluate(async()=>{
 const stamps=[];
 for(let k=0;k<22;k++)stamps.push(await new Promise(r=>requestAnimationFrame(r)));
 return stamps.slice(1).map((n,i)=>n-stamps[i]);
});
const measure=async(h,i)=>h.page.evaluate(async({md,i})=>{
 const s={...defaults,cacheLayouts:true,layoutEngine:"semantic",semanticSelection:"combined",externalImages:false};
 const vault={getName:()=>"local-performance"};
 const result={};
 for(const phase of ["cold","warm"]){
  let first,delivered=false,previous=performance.now(),max=0,run=true;
  function tick(now){max=Math.max(max,now-previous);previous=now;if(run)requestAnimationFrame(tick)}
  requestAnimationFrame(tick);
  const t=performance.now();
  const d=await compose(md,vault,s,{},{
    sourcePath:"manuscript-"+i+".md",livePreview:true,editable:true,
    onFirstSection:()=>{first??=performance.now()-t;delivered=true}
  });
  const done=performance.now()-t;run=false;
  await new Promise(r=>requestAnimationFrame(r));
  // A cache hit may carry old receipts. Never count them as work done on reopen.
  const cached=d.layoutStats.storage==="hit";
  const costs=cached?[]:d.preview.pages.flatMap(p=>p.allocation52??[]).filter(Boolean);
  const count=field=>costs.some(r=>Number.isFinite(r[field]))?costs.reduce((n,r)=>n+(r[field]??0),0):null;
  const work=cached?null:{starts:costs.length,domTrials:count("domTrials"),resumes:count("resumes"),
    unmeasured:count("unmeasured"),incomplete:costs.filter(t=>t.route?.exact===false).length,
    shortlist:Math.max(0,...costs.map(r=>r.shortlist)),trials:Math.max(0,...costs.map(r=>r.probes+(r.nativeTrials??0)))};
  result[phase]={ready:first??done,partial:delivered,done,longest:max,storage:d.layoutStats.storage,work};
 }
 return result;
},{md:manuscript,i});
const mount=async h=>{
 const deck=await h.page.evaluate(async md=>(await compose(md,{},{
  ...defaults,cacheLayouts:false,externalImages:false,autoHideControls:false,motion:"auto"
 },{},{sourcePath:"motion.md"})).html,manuscript);
 const p=await h.browser.newPage({viewport:{width:1400,height:845}});
 p.on("pageerror",e=>h.errors.push(e.message));
 await p.route(/^https?:/,r=>{h.requests.push("external");return r.abort()});
 await p.setContent(deck,{waitUntil:"load"});
 await p.evaluate(async()=>{
  const svg=document.querySelector(".sheet .diagram svg[data-network][data-depth]");
  if(!svg)throw Error("missing diagram");
  const sheet=svg.closest(".sheet");
  for(let k=0;k<document.querySelectorAll(".sheet").length&&sheet.parentElement.hidden;k++)
    document.getElementById("next").click();
  await document.fonts.ready;
  if(sheet.parentElement.hidden)throw Error("unreachable diagram");
 });
 return p;
};
const replay=p=>p.evaluate(async()=>{
 const sheet=document.querySelector(".sheet .diagram svg[data-network][data-depth]").closest(".sheet");
 document.getElementById("prev").click();
 await new Promise(r=>requestAnimationFrame(r));
 const t=performance.now();
 document.getElementById("next").click();
 for(let j=0;j<60;j++){
  await new Promise(r=>requestAnimationFrame(r));
  if(sheet.parentElement.hidden)continue;
  const nodes=sheet.querySelectorAll("svg .pele-node");
  if(Array.from(nodes).some(n=>n.getBoundingClientRect().width>0&&n.checkVisibility({opacityProperty:true,visibilityProperty:true})))return performance.now()-t;
 }
 throw Error("no visible diagram on re-entry");
});
const percentile=(a,q)=>a.slice().sort((a,b)=>a-b)[Math.ceil(a.length*q)-1];
const hosts=[],samples=[[],[]],motion=[[],[]],cycles=[];
const order=i=>i%2?[1,0]:[0,1];
try{
 for(const root of [old,process.cwd()])hosts.push(await harness(root));
 for(let i=0;i<=20;i++)for(const j of order(i)){
  const s=await measure(hosts[j],i);
  assert.notEqual(s.cold.storage,"hit");assert.equal(s.warm.storage,"hit");
  if(i)samples[j].push(s);
 }
 const players=[];
 for(const h of hosts){
  const p=await mount(h);players.push(p);cycles.push(...await frames(p));
 }
 for(let i=0;i<=20;i++)for(const j of order(i)){
  const value=await replay(players[j]);if(i)motion[j].push(value);
 }
 const metrics=[];
 for(const phase of ["cold","warm"])for(const field of ["ready","done","longest"])for(const q of [.5,.95]){
  const [before,after]=samples.map(rows=>percentile(rows.map(s=>s[phase][field]),q));
  metrics.push({phase,field,q,before,after,ratio:after/before,pass:field==="longest"||after<=(q===.5?1.20:1.35)*before});
 }
 const frame=percentile(cycles,.5),[a,b]=motion.map(xs=>percentile(xs,.95));
 const diagram={frame,before:a,after:b,pass:b<=a+frame};
 const observed=samples[1].map(t=>t.cold.work);
 const budget={tracked:observed.every(c=>c?.domTrials>0),
   shortlist:Math.max(...observed.map(r=>r?.shortlist??0)),trials:Math.max(...observed.map(r=>r?.trials??0))};
 const pass=metrics.every(m=>m.pass)&&diagram.pass&&budget.tracked&&budget.shortlist<=64&&budget.trials<=8;
 writeFileSync(join(out,"timing.json"),JSON.stringify({samples,motion,cycles,metrics,diagram,budget,pass},null,2));
 console.log(JSON.stringify({pass,metrics,diagram,budget}));
 for(const h of hosts){assert.deepEqual(h.errors,[]);assert.deepEqual(h.requests,[])}
 assert(pass,"performance budget exceeded, see timing.json");
}finally{for(const h of hosts)await h.browser.close()}
