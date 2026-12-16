// Synthetic arguments only. This exercise does not read a private document or vault.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {harness} from "./acceptance-v5-view.mjs";
import {createHash} from "node:crypto";
import {execFileSync} from "node:child_process";
const dir=path.join(process.env.ASU_EVIDENCE||"build","compositions");
fs.mkdirSync(dir,{recursive:true});
const sum=s=>createHash("sha256").update(s).digest("hex");
const topics=[
 ["색상","조명에 따라 종이의 흰색이 달라 보인다.","표준 조명에서 색상표를 대조한다.","주변 빛을 가린다.","견본의 방향을 맞춘다."],
 ["선명도","번진 잉크가 가는 선 사이의 틈을 가린다.","확대경으로 가장 얇은 선을 확인한다.","원본과 같은 배율로 본다.","가장자리를 따로 살핀다."],
 ["위치","제본 뒤에는 안쪽 여백이 좁아진다.","접지선에서 첫 글자까지 여백을 잰다.","한 묶음을 접어 본다.","안팎의 여백을 함께 잰다."]];
const claim="결론은 인쇄 견본 한 장으로 세 검사를 함께 진행하는 것이다.";
const exception="단, 코팅한 용지는 별도로 확인한다.";
const intro="## 견본의 인쇄 상태를 어떻게 확인하는가?";
const groups=(nested=false)=>topics.map(([label,why,how,a,b])=>"### "+label+"\n\n"+why+"\n\n"+(nested?"#### 확인 방법\n\n":"")+how+"\n\n- "+a+"\n- "+b).join("\n\n");
const join=(...parts)=>parts.join("\n\n");
const fixtures=[
 {key:"overview",md:join(intro,claim,exception,groups()),notes:"One declared operation and a common exception, followed by parallel evidence."},
 {key:"nested",md:join(intro,claim,exception,groups(true)),notes:"The same source with one extra heading level in each group."},
 {key:"synthesis",md:join(intro,groups(),claim,exception),notes:"An authored ending follows the evidence. It may not be reassigned to an earlier chapter."},
 {key:"local",md:join(intro,claim,groups().replace(topics[0][2],topics[0][2]+"\n\n"+exception)),notes:"Only the first topic carries the exception."},
 {key:"separate",md:join("## 제작 회의","견본 재인쇄를 승인해야 한다.","다음 분기 창고 임대료 인상안을 검토해야 한다."),notes:"Independent procedural decisions."}
];
const compact=s=>s.normalize("NFKC").replace(/\s+/gu,"");
const results=[];
const root=process.cwd(),edition="058";
const failures=[];
{
 const {page,browser,errors,requests}=await harness(root);
 const sha=execFileSync("git",["rev-parse","HEAD"],{cwd:root,encoding:"utf8"}).trim();
 const screen=await browser.newPage({viewport:{width:1920,height:1080}});
 await screen.route(/^https?:/,route=>{requests.push("network");return route.abort()});
 try{
  for(const density of ["dense","adaptive","sparse"])for(const {key,md} of fixtures){
   const deck=await page.evaluate(async ({md,density})=>{
    const s={...defaults,density,layoutEngine:"semantic",semanticSelection:"combined",cacheLayouts:false,
      motion:"reduce",externalImages:false,defaultTheme:"signature",tier3WashMode:"light"};
    const d=await compose(md,{},s,{}, {editable:true,livePreview:true,sourcePath:"Composition.md"});
    return {css:d.preview.css,costs:d.preview.pages.flatMap(p=>p.allocation52??[]).filter(Boolean),
      pages:d.preview.pages.map(p=>({html:p.html,review:p.slideReview,rule:p.plan?.decision?.grammar}))};
   },{md,density});
   const labels=key==="separate"?md.split("\n\n").slice(1):[claim,exception,...topics.flatMap(r=>r.slice(1))];
   const pages=[];
   for(const [i,p] of deck.pages.entries()){
    await screen.setContent("<!doctype html><html lang='ko'><head><style>"+deck.css+"</style></head><body style='margin:0'>"+p.html+"</body></html>");
    await screen.evaluate(async()=>await document.fonts.ready);
    const area=screen.locator(".sheet .area").first(),file=edition+"-"+density+"-"+key+"-"+(i+1)+".png";
    const png=await screen.locator(".sheet").first().screenshot({path:path.join(dir,file),animations:"disabled"});
    const text=compact(await area.innerText());
    const ids=labels.flatMap((v,i)=>text.includes(compact(v))?[i]:[]);
    const metrics=await area.evaluate((a,texts)=>{
     const box=a.getBoundingClientRect();
     const pos=el=>{const r=el.getBoundingClientRect();return [r.x-box.x,r.y-box.y,r.width,r.height].map(Math.round)};
     const owner=t=>[...a.querySelectorAll(".s51-card")].filter(c=>c.textContent.includes(t)).map(c=>({bounds:pos(c),headings:[...c.querySelectorAll("h1,h2,h3,h4,h5,h6")].map(h=>h.textContent)}));
     const r=a.getBoundingClientRect();
     const items=[...a.querySelectorAll("p,li,h3,h4,h5,h6")];
     const clipped=items.some(t=>{const z=t.getBoundingClientRect();return z.top<r.top-1||z.left<r.left-1||z.right>r.right+1||z.bottom>r.bottom+1});
     return {claim:owner(texts[0]),exception:owner(texts[1]),clipped,frame:pos(a),cards:[...a.querySelectorAll(".s51-card,.cluster,.s51-part,.doc-panel")].map(pos),
       overflow:Math.max(a.scrollWidth-a.clientWidth,a.scrollHeight-a.clientHeight,0)};
    },[claim,exception]);
    pages.push({file,sha:sum(png),ids,metrics,rule:p.rule,review:p.review?.status,reasons:p.review?.reasons});
   }
   const map=labels.map((_,i)=>pages.flatMap((p,j)=>p.ids.includes(i)?[j+1]:[]));
   const missing=map.flatMap((v,i)=>v.length?[]:[i]);
   const owners=key==="separate"?[0,1]:key==="local"?[3,1]:[0,1];
   const together=map[owners[0]].some(i=>map[owners[1]].includes(i));
   const check=(ok,why)=>{if(!ok)failures.push([density,key,why])};
   check(!missing.length&&map.every(x=>x.length===1),"exact source occurrence");
   check(!pages.some(p=>p.metrics.overflow>2||p.metrics.clipped),"content outside area");
   if(density!=="sparse"){
    if(key==="separate")check(!together&&pages.length>=2,"independent requests combined");
    else{
     const m=pages[0].metrics;
     check(pages.length===1,"complete judgement split");
     check(pages[0].review==="pass","scope not proven");
     check(m.claim.length===1&&m.claim[0].bounds[2]>.89*m.frame[2]&&!m.claim[0].headings.length,"common conclusion trapped");
     check(m.exception.length===1&&(key==="local"?m.exception[0].headings.includes(topics[0][0]):m.exception[0].bounds[2]>.89*m.frame[2]&&!m.exception[0].headings.length),"wrong condition scope");
     if(key==="synthesis"&&m.claim[0])check(m.claim[0].bounds[1]>m.cards[0][1],"authored order");
    }
   }
   check(deck.costs.every(c=>c.shortlist<=64&&c.probes<=8),"probe budget");
   results.push({density,edition,sha,key,hash:sum(md),pages,map,missing,together,costs:deck.costs});
   console.log(JSON.stringify({density,edition,key,n:pages.length,together,missing:missing.length,status:pages.map(p=>p.review)}));
  }
  const demo=await page.evaluate(async md=>{
    const s={...defaults,density:"adaptive",layoutEngine:"semantic",semanticSelection:"combined",
      cacheLayouts:false,motion:"auto",externalImages:false,defaultTheme:"signature",tier3WashMode:"light"};
    const d=await compose(md,{},s,{}, {editable:false,sourcePath:"Hierarchy.md"});
    return {html:d.html,count:d.slideCount,reviews:d.slideReviews?.map(r=>r.status)};
  },fixtures.map(x=>x.md).join("\n\n"));
  fs.writeFileSync(path.join(dir,"hierarchy.html"),demo.html);
  console.log(JSON.stringify({standalone:demo.count,reviews:demo.reviews}));
  assert.equal(demo.count,6);
  assert.equal(demo.reviews?.filter(r=>r==="pass").length,6);
  assert(demo.html.includes("s58-task"));
  if(errors.length||requests.length)throw Error("unexpected browser or network event");
 }finally{await browser.close()}
}
fs.writeFileSync(path.join(dir,"comparisons.json"),JSON.stringify({mode:"local synthetic only",fixtures,results},null,2));
assert.deepEqual(failures,[]);
