// Independent product check. Read painted glyphs from the live preview and
// exported player. No candidate scores, layout receipts or plan IDs are inputs.
import { mkdirSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { harness, policies, sceneNames, tones } from "./acceptance-v5-view.mjs";

const out = resolve(process.env.ASU_TYPE_OUT ?? "build/typography-screen");
mkdirSync(out, { recursive: true });
const quick = process.argv.includes("--quick");
const capture = process.argv.includes("--capture-only");
const scales = {minorSecond:1.067, majorSecond:1.125, minorThird:1.2, majorThird:1.25,
  perfectFourth:1.333, augmentedFourth:1.414, perfectFifth:1.5, goldenRatio:1.618};
const label = "거리의 시간";
const short = "먼저 살펴볼 거리";
const long = "같은 거리를 지나는 사람은 지난해보다 크게 늘었는데, 동네 가게를 찾는 단골손님은 왜 계속 줄었을까?";
const returnTitle = "다시 걷는 골목";
const mixed = "거리의 기록을 함께 읽는 시민 Workshop 참가자에게 어떤 자료를 먼저 보여 주어야 할까?";
const number = "19,920톤", hook = "딸깍.", date = "2026년 12월 18일", pair = "동쪽은 37톤, 서쪽은 29톤";
const body = [
  "저녁에 거리를 지나는 보행자와 가게를 직접 방문한 사람을 나누어 기록했다.",
  "같은 시간에 관측한 두 기록을 나란히 놓아야 그 차이를 확인할 수 있다.",
  "비가 내린 날은 관측 지점에 머무는 시간이 평소보다 길었다.",
  "가게마다 문을 닫는 시각이 달라 같은 구간을 두 차례 걸었다.",
];
const chapter = (name, index) => "## "+name+"\n\n"+body[index];
const sequence = ["# "+label,chapter(short,0),number,chapter(returnTitle,1),chapter(long,2),
  hook,chapter(mixed,3),date,pair].join("\n\n---\n\n");
const many = Array.from({length:18},(_,i)=>"관찰 기록 "+String(i+1).padStart(2,"0")+"번. "+
  body[i%4]+" 시계를 맞춘 뒤 각자 다른 출입구에서 관찰한 내용을 원문 순서대로 대조했다.");
const unheaded = "바람이 거센 날은 오래 머무는 사람이 적었다. 개방된 공간에서 보행자들이 머무는 시간을 비교할 때는 그날의 날씨를 함께 기록해야 한다.";
const normalize = s => s.normalize("NFC").replace(/\s/gu,"");
const find = (rows, text) => rows.find(r=>normalize(r.text).includes(normalize(text)));
const close = (a,b,tolerance=.6) => Number.isFinite(a)&&Math.abs(a-b)<=tolerance;
const errors = [];
const log = {version:1, quick, capture, decks:[], scales:[], checks:0, errors};
function check(value,key,detail) {
  log.checks++;
  if(value)return;
  errors.push({key,detail});
  if(errors.length<=12)console.error("TYPE",key,JSON.stringify(detail)?.slice(0,325));
}
const save=()=>writeFileSync(join(out,"report.json"),JSON.stringify(log,null,2)+"\n");
const env=await harness(), {page,browser}=env;
try {
  await page.setViewportSize({width:1920,height:1080});
  await page.emulateMedia({reducedMotion:"reduce"});
  await page.evaluate(()=>{
    // Observe actual text nodes. A wrapper may retain its declared size while
    // nested strong, link or chart text has different metrics.
    window.readSheet = sheet=>{
      const doc=sheet.ownerDocument, win=doc.defaultView;
      const box=sheet.getBoundingClientRect(), scale=box.width/1920;
      const pos=(r)=>[r.left-box.left,r.top-box.top,r.width,r.height].map(v=>Math.round(v/scale*10)/10);
      const root=sheet.querySelector(".area");
      const heading=sheet.querySelector(".asu-topic, .headline");
      const running=sheet.querySelector(".running"),folio=sheet.querySelector(".folio");
      function read(el) {
        if(!el)return null;
        const walker=doc.createTreeWalker(el,NodeFilter.SHOW_TEXT),range=doc.createRange();
        const rows=[],runs=[];
        const split=[];
        while(walker.nextNode()){
          const n=walker.currentNode,e=n.parentElement;
          if(!n.textContent.trim()||e.closest("script,style,svg")||
            !e.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
          const style=win.getComputedStyle(e);
          range.selectNodeContents(n);
          const rects=[...range.getClientRects()].filter(r=>r.width>0&&r.height>0);
          if(!rects.length)continue;
          const size=parseFloat(style.fontSize);
          const ink=rects.map(pos);
          runs.push({text:n.textContent,px:size,weight:+style.fontWeight,ink});
          for(const r of ink){
            const center=r[1]+r[3]/2;
            if(!rows.some(y=>Math.abs(y-center)<size*.4))rows.push(center);
          }
          for(const m of n.textContent.matchAll(/[A-Za-z]+|[0-9]+(?:[,\.][0-9]+)*(?:톤|kg|%)/gu)){
            range.setStart(n,m.index);range.setEnd(n,m.index+m[0].length);
            const rects=[...range.getClientRects()].filter(r=>r.width>0);
            if(rects.length>1&&rects.at(-1).top-rects[0].top>size/2)split.push(m[0]);
          }
        }
        const text=runs.map(r=>r.text).join("");
        const rect=el.getBoundingClientRect();
        return {text,box:!runs.length&&!rect.width&&!rect.height?null:pos(rect),lines:rows.length,split,
          sizes:[...new Set(runs.map(r=>r.px))],runs};
      }
      const area=read(root),topic=read(heading),focal=read(sheet.querySelector("[data-focal]"));
      const top=read(running),foot=read(folio);
      const text=(heading&&!root.contains(heading)?topic.text:"")+area.text;
      const bad=[...area.runs,...topic?.runs??[],...top?.runs??[],...foot?.runs??[]].flatMap(run=>
        run.ink.some(([x,y,w,h])=>x<-1||y<-1||x+w>1921||y+h>1081)?[run.text]:[]);
      return {text,topic,top,foot,focal,area,bad};
    };
    window.makeProof=async({md,settings,retain})=>{
      const s={...defaults,layoutEngine:"semantic",semanticSelection:"combined",
        externalImages:false,motion:"reduce",cacheLayouts:false,...settings};
      const deck=await compose(md,{getName:()=>"typography-test"},s,{},
        {sourcePath:"observation.md",editable:true,livePreview:true,title:"거리의 시간",titleOrigin:"file"});
      if(retain){
        const exported=await compose(md,{getName:()=>"typography-test"},s,{},
          {sourcePath:"observation.md",title:"거리의 시간",titleOrigin:"file"});
        window.exportedProof=exported.html;
        const captured=await compose(md,{getName:()=>"typography-test"},s,{},
          {sourcePath:"observation.md",title:"거리의 시간",titleOrigin:"file",captureVideoArtifact:true});
        window.capturedProof=captured.videoArtifactDraft;
      }
      const {css,pages}=deck.preview;
      document.getElementById("proof")?.remove();
      const frame=document.createElement("iframe");
      frame.id="proof";
      frame.style.cssText="display:block;border:0;width:1920px;height:1080px;position:absolute;left:0;top:0";
      document.body.append(frame);
      const d=frame.contentDocument;
      d.documentElement.lang="ko";
      const style=d.createElement("style");style.textContent=css;d.head.append(style);
      d.body.style.margin=0;
      const parser=new DOMParser();
      for(const page of pages){
        const shell=parser.parseFromString(page.html,"text/html").querySelector(".sheet");
        d.body.append(d.importNode(shell,true));
      }
      d.body.getBoundingClientRect();
      await d.fonts.ready;
      return Array.from(d.querySelectorAll(".sheet"),window.readSheet);
    };
  });
  const render=(md,settings={},retain=false)=>page.evaluate(args=>window.makeProof(args),{md,settings,retain});
  async function shot(i,file){
    if(i<0)return;
    await page.frameLocator("#proof").locator(".sheet").nth(i).screenshot({path:join(out,file+".png"),timeout:10000});
  }
  const signature=r=>[r.text,r.topic?.box,r.area.box,r.top?.box,r.foot?.box,
    ...[r.area,r.topic,r.top,r.foot].flatMap(el=>el?.runs.map(x=>[x.text,x.px,x.ink])??[])];
  const ordinary=(deck,key,title,lines=1)=>{
    const r=find(deck,title);
    check(r&&normalize(r.topic?.text??"")===normalize(title),key+"/title",r?.topic?.text);
    if(!r)return;
    check(r.topic?.sizes.length===1&&r.topic.sizes[0]===48&&r.topic.lines===lines,key+"/type",{sizes:r.topic?.sizes,lines:r.topic?.lines});
    check(r.top?.text.trim()&&r.top.sizes.every(px=>px===16)&&r.foot?.sizes[0]===16,key+"/folio",[r.top?.text,r.top?.sizes,r.foot?.sizes]);
    check(close(r.top?.box[0],84)&&close(r.top?.box[1],56)&&close(r.foot?.box[1]+r.foot?.box[3],1056,2),key+"/chrome",[r.top?.box,r.foot?.box]);
    check(!r.topic?.split.length,key+"/word",r.topic?.split);
  };
  const reference=new Map();
  for(const density of quick?["adaptive"]:policies)for(const tone of quick?["auto"]:tones){
    for(const theme of sceneNames){
      const key=[density,tone,theme].join("-"),first=theme===sceneNames[0];
      const rows=await render(sequence,{density,tier3WashMode:tone,defaultTheme:theme},first&&(quick||density===policies.at(-1)&&tone===tones.at(-1)));
      log.decks.push({key,rows});
      check(rows[0]?.text.trim()===label,key+"/cover",rows[0]?.text);
      for(const piece of [...body,number,hook,date,pair]){
        const count=normalize(rows.map(r=>r.text).join("")).split(normalize(piece)).length-1;
        check(count===1,key+"/source",[piece,count]);
      }
      for(const [i,row] of rows.entries()){
        check(!row.bad.length,key+"/offscreen-"+i,row.bad);
        check(row.foot?.text.trim()===String(i+1).padStart(2,"0"),key+"/page-"+i,row.foot?.text);
      }
      ordinary(rows,key+"/before",short);ordinary(rows,key+"/after",returnTitle);
      ordinary(rows,key+"/long",long,2);
      const a=find(rows,short),b=find(rows,returnTitle),c=find(rows,long),english=find(rows,mixed);
      check(english?.topic&&!english.topic.split.length,key+"/workshop",english?.topic?.split);
      check(a&&b&&c&&close(a.topic?.box[1],b.topic?.box[1])&&close(a.topic?.box[1],c.topic?.box[1])&&
        close(a.topic?.box[0],84),key+"/baseline",[a?.topic?.box,b?.topic?.box,c?.topic?.box]);
      const headroom=r=>r?.topic?.box[1]+r?.topic?.box[3];
      check(close(headroom(c)-headroom(a),54,2),key+"/two-rows",[headroom(c),headroom(a)]);
      for(const value of [number,hook]){
        const r=find(rows,value);
        check(r?.focal?.text.trim()===value&&Math.min(...r.focal.sizes)>100*4/3&&!r.focal.split.length&&!r.topic?.text.trim(),
          key+"/display-"+value,[r?.focal?.sizes,r?.topic?.text]);
      }
      for(const value of [date,pair]){
        const r=find(rows,value);
        check(r&&!r.focal?.text.trim()&&Math.max(...r.area.sizes)<100*4/3,key+"/ordinary-"+value,[r?.focal?.text,r?.area.sizes]);
      }
      if(first)reference.set(density,rows.map(signature));
      const base=reference.get(density);
      check(base.length===rows.length&&rows.every((r,i)=>JSON.stringify(signature(r))===JSON.stringify(base[i])),
        key+"/theme-geometry",rows.map((r,i)=>JSON.stringify(signature(r))===JSON.stringify(base[i])?null:i+1).filter(Boolean));
      if((quick||density==="adaptive"&&tone===tones[0])){
        for(const [i,r] of rows.entries())if(first||r===c||r===find(rows,number))await shot(i,key+"-"+String(i+1).padStart(2,"0"));
      }
      save();
    }
  }
  const referenceDeck=log.decks.at(-sceneNames.length).rows;
  log.frozen=await page.evaluate(async()=>{
    const d=document.getElementById("proof").contentDocument;
    const {sharedCss,frames}=window.capturedProof;
    d.head.querySelector("style").textContent=sharedCss;
    d.body.replaceChildren();
    const parser=new DOMParser();
    for(const frame of frames){
      const xml=parser.parseFromString(frame.svg,"image/svg+xml");
      const section=xml.querySelector(".sheet");
      if(!section)throw Error("No actual sheet in the captured frame");
      d.body.appendChild(d.importNode(section,true));
    }
    d.body.getBoundingClientRect();
    await d.fonts.ready;
    return Array.from(d.querySelectorAll(".sheet"),window.readSheet);
  });
  check(log.frozen.length===referenceDeck.length&&log.frozen.every((r,i)=>
    JSON.stringify(signature(r))===JSON.stringify(signature(referenceDeck[i]))),"static/frozen",
    log.frozen.map((r,i)=>referenceDeck[i]&&JSON.stringify(signature(r))===JSON.stringify(signature(referenceDeck[i]))?null:i+1).filter(Boolean));
  await page.evaluate(async()=>{
    const player=document.createElement("iframe");
    player.id="player";player.style="position:fixed;inset:0;width:100vw;height:100vh;border:0";
    document.body.replaceChildren(player);
    const ready=new Promise(resolve=>player.onload=resolve);
    player.srcdoc=window.exportedProof;
    await ready;
    const doc=player.contentDocument;
    await doc.fonts.ready;
  });
  async function current(){
    return page.evaluate(async()=>{
      const d=document.getElementById("player").contentDocument;
      await d.fonts.ready;
      const frame=()=>new Promise(r=>d.defaultView.requestAnimationFrame(r));
      await frame();await frame();
      const el=d.querySelector("#stage>.slide:not([hidden])>.sheet");
      return el?window.readSheet(el):null;
    });
  }
  const playerReport=[];
  for(let i=0;i<Math.min(4,referenceDeck.length);i++){
    if(i)await page.frameLocator("#player").locator("#next").evaluate(e=>e.click());
    const r=await current(),expected=referenceDeck[i];
    playerReport.push(r);
    check(r&&normalize(r.text)===normalize(expected.text)&&
      JSON.stringify(r.topic?.sizes)===JSON.stringify(expected.topic?.sizes)&&
      JSON.stringify(r.focal?.sizes)===JSON.stringify(expected.focal?.sizes)&&
      r.topic?.lines===expected.topic?.lines&&close(r.area.box[1],expected.area.box[1],1),
      "player/"+i,[r?.text,r?.area?.box,expected.area.box]);
  }
  log.player=playerReport;
  const returnTo=playerReport.at(-1);
  if(returnTo){
    await page.setViewportSize({width:1280,height:720});
    await page.mouse.move(620,360,{steps:5});
    const small=await current();
    check(small&&small.text===returnTo.text&&small.topic?.lines===returnTo.topic?.lines&&
      close(small.area.box[0],returnTo.area.box[0],1)&&close(small.area.box[1],returnTo.area.box[1],1),
      "player/resize",[small?.area.box,returnTo.area.box]);
    await page.frameLocator("#player").locator("#prev").evaluate(e=>e.click());
    await current();
    await page.frameLocator("#player").locator("#next").evaluate(e=>e.click());
    const again=await current();
    check(again&&again.text===returnTo.text&&again.topic?.lines===returnTo.topic?.lines&&
      JSON.stringify(again.topic?.sizes)===JSON.stringify(returnTo.topic?.sizes),"player/reentry",again?.text);
  }
  await page.evaluate(()=>document.getElementById("player").remove());
  await page.setViewportSize({width:1920,height:1080});
  const prose=await render("## 관찰의 순서\n\n"+many.join("\n\n")+"\n\n---\n\n"+unheaded);
  log.prose=prose;
  const continuous=normalize(prose.map(r=>r.text).join(""));
  let prev=-1;
  for(const paragraph of many){
    const at=continuous.indexOf(normalize(paragraph));
    check(at>prev&&at===continuous.lastIndexOf(normalize(paragraph)),"prose/source",[paragraph.slice(0,11),at]);
    prev=at;
  }
  const continued=prose.filter(r=>r.text.includes("관찰 기록"));
  check(continued.length>1&&continued.every(r=>r.topic?.text.trim()&&r.topic.sizes[0]===48),
    "prose/continuation",continued.map(r=>r.topic?.text));
  const generated=find(prose,unheaded.slice(-20));
  check(generated?.topic?.text.trim()&&normalize(unheaded).includes(normalize(generated.topic.text))&&
    normalize(generated.text)===normalize(unheaded),"prose/derived",generated?.topic?.text);
  log.proseEnd=generated;
  await shot(prose.indexOf(generated),"unheaded");
  await shot(prose.indexOf(continued[1]),"continuation");
  const fixed=await render("## 고정 크기\n\n"+body[0],{typographyMode:"fixed",baseFontSize:32,typographicScale:"minorThird"});
  log.fixed=fixed;
  const fixedPage=find(fixed,body[0]);
  check(fixedPage&&!fixedPage.focal?.text&&fixedPage.area.runs.some(run=>run.text.includes("보행자")&&run.px===32),
    "fixed/body",fixedPage?.area.sizes);
  // Technical regressions only. Reuse public words, never private manuscripts.
  const quoted=["## "+short,"> [!note]\n> "+body[0],"---","## "+returnTitle,
    "> [!quote]\n> "+body[1]+"\n>\n> "+body[2]].join("\n\n");
  let quoteBoxes;
  for(const theme of sceneNames){
    const rows=await render(quoted,{defaultTheme:theme});
    const sig=JSON.stringify(rows.map(signature));
    if(!quoteBoxes)quoteBoxes=sig;
    check(sig===quoteBoxes,"callout/geometry-"+theme,theme);
    const solo=find(rows,body[0]);
    check(solo&&Math.max(...solo.area.sizes)>=40&&!solo.bad.length,"callout/standalone-"+theme,solo?.area.sizes);
    if(theme===sceneNames[0])await shot(rows.indexOf(solo),"short-callout");
  }
  // Compare painted body runs. The title, the icon and empty card padding do
  // not count towards the space occupied by the words.
  const span = runs => {
    const rects=runs.flatMap(r=>r.ink);
    return rects.length?Math.max(...rects.map(r=>r[1]+r[3]))-Math.min(...rects.map(r=>r[1])):0;
  };
  const extract=(deck,items)=>deck.flatMap(row=>row.area.runs.filter(run=>
    items.some(s=>normalize(run.text).includes(normalize(s)))));
  const one=body[0].split(" ").slice(0,6).join(" ");
  const cards=body.slice(0,3);
  const examples=["## "+short,"> [!note]\n> "+one,"---","## "+returnTitle,
    cards.map(c=>"- **"+c+"**").join("\n")].join("\n\n");
  const shortSet=await render(examples);
  const noteInk=extract(shortSet,[one]),cardInk=extract(shortSet,cards);
  check(noteInk.length===1&&noteInk[0].px>70&&span(noteInk)>160,"body/one-line",noteInk.map(r=>r.px));
  check(cardInk.length===3&&Math.min(...cardInk.map(r=>r.px))>36&&span(cardInk)>340,
     "body/card-ink",[cardInk.map(r=>r.px),span(cardInk)]);
  check(shortSet.every(r=>!r.bad.length),"body/no-clip",shortSet.map(r=>r.bad));
  log.bodyFit=shortSet;
  // Check the actual sheet edge independently of the child's own scroll box.
  const boardFits=await page.evaluate(()=>{
    const d=document.getElementById("proof").contentDocument;
    const sheet=d.querySelector(".sheet[data-ultra-type]");
    const area=sheet.querySelector(".area");
    const board=d.createElement("article");board.className="atlas-board";
    area.replaceChildren(board);
    const rect=sheet.getBoundingClientRect(),body=area.getBoundingClientRect();
    return body.height>0&&body.top>=rect.top+212-1&&body.bottom<=rect.bottom-54+1;
  });
  check(boardFits,"frame/board-insets");
  const annotation="<!-- nonprinting -->";
  const annotated=await render([annotation,"## "+short,body[0],"~~~",annotation,"~~~"].join("\n\n"));
  check(annotated.map(r=>r.text).join("").split(annotation).length===2,"source/comments");
  const bases=quick?[28]:Array.from({length:25},(_,i)=>16+i);
  for(const [typographicScale,ratio] of Object.entries(scales)){
    for(const baseFontSize of bases){
      const rows=await render("## 관찰\n\n"+body[1],{typographicScale,baseFontSize,tier3Backgrounds:false});
      const r=find(rows,body[1]);
      const title=Math.round(baseFontSize*ratio**3);
      let k=-3;
      while(k<0&&Math.round(baseFontSize*ratio**k)<16)k++;
      const meta=Math.round(baseFontSize*ratio**k);
      const row={typographicScale,baseFontSize,title,meta,heading:r?.topic?.sizes,top:r?.top?.sizes,foot:r?.foot?.sizes};
      log.scales.push(row);
      check(r?.topic?.sizes.length===1&&r.topic.sizes[0]===title&&r.top?.sizes[0]===meta&&r.foot?.sizes[0]===meta,
        "scale/"+typographicScale+"/"+baseFontSize,row);
    }
    save();
  }
  check(!env.errors.length&&!env.requests.length,"browser",[env.errors,env.requests]);
  console.log(JSON.stringify({quick,capture,decks:log.decks.length,scales:log.scales.length,checks:log.checks,failures:errors.length,out}));
  if(!capture&&errors.length)process.exitCode=1;
} catch(e){
  log.exception=String(e.stack||e);
  throw e;
} finally{
  save();
  await browser.close();
}
