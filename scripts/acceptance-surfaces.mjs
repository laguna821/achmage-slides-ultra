import assert from "node:assert/strict";
import {mkdirSync,writeFileSync} from "node:fs";
import {harness,sceneNames,tones} from "./acceptance-v5-view.mjs";
const dir="build/review51/"+(process.argv[2]||"verified");
mkdirSync(dir,{recursive:true});
const synthetic=[
 "# 종이와 빛",
 "## 독립 전시 일정",
 "~~~mermaid\ntimeline\n title 기록관 연간 전시\n section 보존\n 3월 : 세척\n 4월 : 건조\n section 공개\n 6월 : 전시\n 9월 : 반환\n~~~",
 "## 소장품 구성",
 "~~~pele\npie title 소재\n"+Array.from("ABCDEFGH",(x,i)=>'"'+x+'" : '+(i+3)).join("\n")+"\n~~~",
 "## 인쇄",
 "~~~mermaid\nflowchart LR\n A[준비] --> B[인쇄] --> C[종료]\n D[별색]\n style D fill:#b63389,stroke:#461434\n~~~",
 "## 작업 순서",
 "~~~mermaid\ngantt\n dateFormat YYYY-MM-DD\n section 자료\n 기록 :a1, 2025-01-02, 4d\n 검토 :crit, a2, after a1, 3d\n~~~",
].join("\n\n");
const {page,browser,errors,requests}=await harness();
const matrix=[];
try{
 await page.setViewportSize({width:1280,height:720});
 for(const brand of sceneNames)for(const tone of tones){
 const stats=await page.evaluate(async({md,brand,tone})=>{
  const settings={...defaults,cacheLayouts:false,defaultTheme:brand,tier3WashMode:tone,density:"dense",autoHideControls:true};
  const deck=await compose(md,{},settings,{},{sourcePath:"Example.md",editable:true});
  const iframe=document.createElement("iframe");iframe.id="demo";iframe.style="position:fixed;inset:0;width:100%;height:100%;border:none";
  document.body.replaceChildren(iframe);const ready=new Promise(r=>iframe.onload=r);
  iframe.srcdoc=deck.html;await ready;
  const w=iframe.contentWindow,doc=w.document,$=sel=>doc.querySelector(sel);
  await doc.fonts.ready;
  const timeline=$(".pele-timeline");
  if(!timeline)throw Error("no timeline");
  for(let i=0;i<deck.slideCount&&timeline.closest(".slide").hidden;i++)$("#next").click();
  const style=(x,el)=>w.getComputedStyle(x,el);
  const rgb=x=>{
    const c=doc.createElement("canvas").getContext("2d");
    c.fillStyle=x;c.fillRect(0,0,1,1);return Array.from(c.getImageData(0,0,1,1).data);
  };
  const lum=cs=>cs.slice(0,3).reduce((s,b,i)=>s+[.2126,.7152,.0722][i]*(b<11?b/255/12.92:((b/255+.055)/1.055)**2.4),0);
  const ratio=(a,b)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
  const read=(el,key)=>style(el).getPropertyValue(key).trim();
  const periods=[...timeline.querySelectorAll(".pele-period>rect")];
  const surface=rgb(style($("#tray")).backgroundColor);
  const rail=style($("#sections button[aria-current=true]"),"::before");
  const bar=rail.backgroundImage!=="none"&&style($("#sections button"),"::before").backgroundImage!=="none";
  const colors=Array.from({length:8},(_,i)=>read(timeline,"--pele-series-"+(i+1)));
  const computed=colors.map((_,i)=>{const e=doc.createElementNS("http://www.w3.org/2000/svg","rect");e.setAttribute("fill","var(--pele-series-"+(i+1)+")");timeline.append(e);const color=rgb(style(e).fill);e.remove();return color});
  const tones=periods.map(r=>rgb(style(r).fill));
  const matches=tones.length===4&&tones.every((tone,i)=>String(tone)===String(computed[i<2?0:1]));
  const paper=rgb(read(timeline,"--paper"));
  const min=Math.min(...computed.map(x=>ratio(x,paper)));
  const author=[...doc.querySelectorAll(".pele-flowchart rect, .pele-flowchart path, .pele-flowchart polygon")].some(el=>rgb(style(el).fill).slice(0,3).join()==="182,51,137");
  const controlRatio=node=>{
    const st=style(node),fill=rgb(st.backgroundColor);
    return ratio(fill[3]===255?fill:surface,rgb(st.color));
  };
  const trayContrast=Math.min(...Array.from(doc.querySelectorAll("#tray button,#count,#query,#jump-hint"),controlRatio));
  $("#dock").dispatchEvent(new w.PointerEvent("pointerenter",{pointerType:"mouse"}));
  $("#find").focus();
  const focusContrast=controlRatio($("#find"));
  const trayVisible=style($("#tray")).opacity==="1";
  const pinContrast=controlRatio($("#pin"));
  const fullControls=!!$("#compose-layout")&&!!$("#edit");
  return {brand,tone,fullControls,trayVisible,focusContrast,pinContrast,mode:timeline.closest(".sheet").classList.contains("dark")?"dark":"light",surface,bar,trayContrast,series:colors.filter(Boolean).length,unique:new Set(computed.map(String)).size,matches,min,tones:tones.filter((_,i)=>i%2===0),author,theme:doc.body.dataset.brand};
 },{md:synthetic,brand,tone});
 matrix.push(stats);
 {
   await page.waitForFunction(()=>{const d=document.querySelector("#demo")?.contentDocument; return d&&d.getAnimations().every(a=>a.effect?.getTiming().iterations===Infinity||a.playState!=="running")},null,{timeout:4200}).catch(()=>{});
   await page.waitForTimeout(1100);
   await page.screenshot({path:dir+"/"+brand+"-"+tone+".jpg",quality:90});
 }
 }
 writeFileSync(dir+"/palette.json",JSON.stringify(matrix,null,2));
 console.log(matrix.map(x=>[x.brand,x.tone,x.mode,x.surface[3],x.bar,x.series,x.unique,x.matches,x.min.toFixed(3),x.author].join(" ")).join("\n"));
 assert.ok(matrix.every(x=>x.surface[3]>245&&x.bar&&x.fullControls&&x.trayVisible&&x.focusContrast>=4.5&&x.pinContrast>=4.5&&x.trayContrast>=4.5&&x.theme===x.brand),"toolbar and rail");
 assert.ok(matrix.every(x=>x.series===8&&x.unique===8&&x.matches&&x.min>=4.5&&x.author),"palette, original styles, contrast");
 assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
}finally{await browser.close()}
