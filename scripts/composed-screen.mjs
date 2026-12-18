// Public synthetic reading controls. Only source text and visible rectangles
// are admissible observations. Candidate identity and verdicts are not inputs.
import {harness} from "./acceptance-v5-view.mjs";
import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
const out=resolve(process.env.ASU_EVIDENCE??"build/composed-screen");
mkdirSync(out,{recursive:true});
const q=["어떤 자료를 먼저 확인해야 할까?","확인한 자료를 어디에 보관해야 할까?","다음 담당자는 누구에게 물어야 할까?"];
const responses=["기록 담당자는 원본을 확인했다.","검수 담당자는 사본을 보존했다."];
const lines=["창틀을 고쳐 소음을 줄였고, 통로를 넓혀 사고를 예방했으며, 바닥을 높여 침수를 방지했다.",q.join(" "),...responses];
const {page,browser,errors,requests}=await harness();
const receipts=[];
try{
 const display=await browser.newPage({viewport:{width:1920,height:1080}});
 await display.route(/^https?:/,r=>{requests.push("external");return r.abort()});
 for(const density of ["adaptive","dense","sparse"]){
  const data=await page.evaluate(async({lines,density})=>{
   const vault={getName:()=>"screen-proof-"+density};
   const s={...defaults,semanticSelection:"combined",layoutEngine:"semantic",density,externalImages:false,cacheLayouts:true,motion:"reduce"};
   const render=async(input,settings=s)=>compose(input,vault,settings,{},{editable:true,livePreview:true,sourcePath:"checks.md"});
   const text=lines.join("\n\n---\n\n");
   const continuous=await render(lines.join("\n\n"));
   const prose=continuous.preview.pages.map(p=>new DOMParser().parseFromString(p.html,"text/html")
    .querySelector(".area")?.textContent??"").join("").replace(/\s/gu,"");
   if(prose!==lines.join("").replace(/\s/gu,""))throw Error("continuous passage changed source");
   const a=await render(text),b=await render(text),c=await render(text+"\n\n---\n\n달라진 기록을 확인했다.");
   const compare=x=>x.preview.pages.map(p=>p.html);
   const off=await render(lines[1],{...s,autoDiagrams:false,autoChart:false});
   return {css:a.preview.css,pages:compare(a),warm:b.layoutStats.storage,
    same:JSON.stringify(compare(a))===JSON.stringify(compare(b)),
    edited:c.layoutStats.storage,updated:compare(c).join("").includes("달라진"),
    forced:compare(off).some(p=>p.includes("data-prose-view="))};
  },{lines,density});
  assert.equal(data.warm,"hit");assert(data.same);assert.notEqual(data.edited,"hit");assert(data.updated);assert(!data.forced);
  const ink=[];
  let verified=0;
  for(const [i,html] of data.pages.entries()){
   await display.setContent('<!doctype html><html lang="ko"><style>'+data.css+'</style><body style="margin:0">'+html+'</body></html>');
   const row=await display.evaluate(async q=>{
    await document.fonts.ready;
    const area=document.querySelector(".area");
    const clean=s=>s.normalize("NFC").replace(/\s+/gu,"");
    const text=clean(area.innerText);
    const read=()=>{
     const scan=document.createTreeWalker(area,NodeFilter.SHOW_TEXT),runs=[];
     let ink="";
     while(scan.nextNode()){
      const n=scan.currentNode,p=n.parentElement,s=getComputedStyle(p),val=clean(n.textContent);
      if(!val||p.closest("style,script,svg")||s.visibility!=="visible"||+s.opacity===0||
        p.checkVisibility&&!p.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
      const range=document.createRange();range.selectNodeContents(n);
      const r=range.getBoundingClientRect(),box=area.getBoundingClientRect();
      if(!r.width||!r.height||r.top<box.top-3||r.left<box.left-3||r.right>box.right+3||r.bottom>box.bottom+3)continue;
      runs.push({start:ink.length,end:ink.length+val.length,x:r.left,y:r.top,right:r.right,bottom:r.bottom});
      ink+=val;
     }
     const points=q.map(clean).map(v=>{
      const k=ink.indexOf(v);if(k<0||ink.lastIndexOf(v)!==k)return null;
      const found=runs.filter(r=>r.start<k+v.length&&r.end>k);
      return {k,x:Math.min(...found.map(r=>r.x)),y:Math.min(...found.map(r=>r.y)),
       right:Math.max(...found.map(r=>r.right)),bottom:Math.max(...found.map(r=>r.bottom))};
     });
     return points.every((p,k)=>p&&(!k||p.k>points[k-1].k&&
       (p.y>=points[k-1].bottom-2||p.x>=points[k-1].right-1||p.y>points[k-1].y+1)));
    };
    if(!q.every(t=>text.includes(clean(t))))return {text};
    // 5.3 may typeset several questions within one paragraph. Wrap only the
    // exact text ranges in neutral inline spans for the position/mutation probes.
    // Check the unchanged document before adding any labels or moving ink.
    const before=area.innerText;
    const scan=document.createTreeWalker(area,NodeFilter.SHOW_TEXT),nodes=[];
    while(scan.nextNode())nodes.push(scan.currentNode);
    for(const n of nodes){
      const offsets=q.map(t=>({t,k:n.data.indexOf(t)})).filter(o=>o.k>=0).sort((a,b)=>b.k-a.k);
      for(const {t,k}of offsets){
        const part=n.splitText(k);part.splitText(t.length);
        const tag=document.createElement("span");tag.style.display="inline";
        part.replaceWith(tag);tag.append(part);
      }
    }
    if(area.innerText!==before)return {text,valid:false,reason:"range probes changed text"};
    const pick=t=>[...area.querySelectorAll("*")].reverse().find(e=>clean(e.textContent)===clean(t));
    const [first,second,third]=q.map(pick);
    if(!first||!second||!third)return {text,valid:false,reason:"no separate visible targets"};
    const valid=read();const copy=area.innerHTML;
    first.dataset.intent="wrong";second.dataset.sourceBlock="999";third.dataset.association="0";
    const labelled=read();
    const a=first.innerHTML,b=second.innerHTML;
    // Move only the boundary. The concatenated text stays byte-identical.
    const cut=q[1].indexOf(" ")+1;
    first.textContent=q[0]+q[1].slice(0,cut);second.textContent=q[1].slice(cut);
    const moved=read();
    first.innerHTML=b;second.innerHTML=a;
    const swapped=read();first.innerHTML=a;second.innerHTML=b;
    third.style.visibility="hidden";const missing=read();third.style.visibility="";
    third.style.position="relative";third.style.left="3000px";const beyond=read();third.style.left="";
    second.style.position="relative";second.style.top="-500px";const inverted=read();
    area.innerHTML=copy;
    return {text,valid,labelled,swapped,missing,beyond,inverted,moved};
   },q);
   ink.push(row.text);
   if(row.valid!==undefined){
    if(!row.valid){
     console.error(JSON.stringify({density,reason:row.reason??"positions",ink:row.text.length}));
     await display.screenshot({path:join(out,"failed-"+density+".png")});
    }
    assert.equal(row.valid,true,"unanswered questions have distinct visible positions");
    assert(row.labelled&&!row.moved&&!row.swapped&&!row.missing&&!row.beyond&&!row.inverted);
    verified++;
    await display.screenshot({path:join(out,"questions-"+density+".png")});
   }
  }
  assert.equal(ink.join(""),lines.join("").replace(/\s+/gu,""));
  assert.equal(verified,1);
  receipts.push({density,verified,warm:data.warm,edit:data.edited,stable:data.same});
 }
 // Falsify association and qualification checks without relying on class names.
 const controls=await display.evaluate(()=>{
  document.body.innerHTML='<table><tbody><tr><td>봄</td><td>12명</td></tr><tr><td>겨울</td><td>7명 이하</td></tr></tbody></table>'+
   '<p>위원은 “잠정 승인”이라고 말했다.</p><p>기관은 최종 승인하지 않았다.</p>';
  const tr=[...document.querySelectorAll("tr")],p=[...document.querySelectorAll("p")];
  const intact=()=>tr.every((r,i)=>r.innerText.replace(/\s+/gu,"")===(i?"겨울7명이하":"봄12명"))&&
   tr[0].getBoundingClientRect().bottom<=tr[1].getBoundingClientRect().top+1&&
   p[0].innerText==="위원은 “잠정 승인”이라고 말했다."&&p[1].innerText==="기관은 최종 승인하지 않았다.";
  const result=[intact()];
  tr[0].dataset.ground="winter";result.push(intact());
  tr[0].cells[1].textContent="7명 이하";tr[1].cells[1].textContent="12명";result.push(intact());
  tr[0].cells[1].textContent="12명";tr[1].cells[1].textContent="7명 이하";
  tr[0].parentNode.append(tr[0]);result.push(intact());tr[1].parentNode.append(tr[1]);
  tr[1].cells[1].textContent="7명";result.push(intact());tr[1].cells[1].textContent="7명 이하";
  p[0].textContent=p[0].innerText.replace("위원","기관");result.push(intact());
  p[0].textContent="위원은 “잠정 승인”이라고 말했다.";p[1].textContent="기관은 최종 승인했다.";result.push(intact());
  return result;
 });
 assert.deepEqual(controls,[true,true,false,false,false,false,false]);
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
 writeFileSync(join(out,"screen.json"),JSON.stringify({receipts,controls},null,2));
 console.log(JSON.stringify({receipts,controls}));
}finally{await browser.close()}
