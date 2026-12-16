// Synthetic reader checks against the actual HTML player. No network or vault.
import { harness, sceneNames, tones, policies } from "./acceptance-v5-view.mjs";
import { mkdirSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";

const dates = ["2023-01-01", "2024-01-01", "2026-01-01"];
const line = [
  ["A", dates[0], "0.00010 m"], ["B", "2023/1/1", "0.00052 m"],
  ["A", dates[1], "0.00018 m"], ["B", "2024/1/1", "0.00046 m"],
  ["B", "2026/1/1", "0.00061 m"], ["A", dates[2], "0.00032 m"],
];
const target = ["A","B"].flatMap((name,i)=>dates.slice(0,2).map((d,j)=>[
  name,d,String(12+i*11+j*4),"42"
]));
// Reverse the same observations. The largest value now exceeds every goal.
const varied = [...target].reverse().map(([name,date,value],i)=>[
  name,date,value,["19","23","24","8"][i]
]);
const targetHead=["Name","Date","Value","Target"];
const cases = [
  { id:"line", kind:"line", heading:"세 시점의 두 계열", head:["Name","Date","Amount"], rows:line },
  { id:"bullet", kind:"bullet", heading:"목표와 연간 관측치", head:targetHead, rows:target },
  { id:"duplicate", kind:"", heading:"겹치는 날짜", head:["Name","Date","Value"], rows:[
    ["C","2024-01-01","14"],["C","2024/1/1","18"],
    ["D","2024-01-01","31"],["D","2024/1/1","32"]
  ] },
  { id:"bullet-varied", kind:"bullet", heading:"연도별 목표 달성 여부", head:targetHead, rows:varied }
];
const markdown=items=>"# 관측 기록\n\n"+items.map(q=>"## "+q.heading+"\n\n"+
  [q.head,q.head.map(()=>"---"),...q.rows].map(r=>"| "+r.join(" | ")+" |").join("\n")
).join("\n\n")+"\n";
const md=markdown(cases);

// 5.0.1 stored every label even when the user changed only the channels.
const legacy=[
  { heading:"기준값이 있는 연도별 기록", head:["Date","Name","Group","Value","Before"],
    rows:[["2024","A","East","1","20"],["2025","A","East","2","30"],
      ["2024","B","West","3","40"],["2025","B","West","4","50"]],
    patch:{kind:"line",channels:["time","ignore","label","value","ignore"],labels:["A","A","B","B"]},
    aliases:["Point","A","Coast","Coast"],expected:["Point","East","Coast","Coast"] },
  { heading:"서로 다르게 적은 연도", head:["Date","Name","Group","Value"],
    rows:[["2024","A","East1","1"],["2025","A","East2","2"],
      ["2024년","B","West1","3"],["2025년","B","West2","4"]],
    patch:{kind:"bar",channels:["ignore","ignore","label","value"],labels:["2024","2025","2024년","2025년"]},
    aliases:["2024","River","2024년","2025년"],expected:["East1","River","West1","West2"] }
];

async function replayStoredLabels({legacy,md,layoutEngine}){
  const opts={sourcePath:"Legacy.md"};
  const settings={...defaults,cacheLayouts:false,externalImages:false,layoutEngine,
    autoChart:true,autoDiagrams:true,motion:"reduce",headingDivider:[1,2],density:"sparse"};
  const first=await compose(md,{},settings,{},{...opts,editable:true});
  const keys=legacy.map(q=>first.editorEntries.find(e=>
    JSON.stringify(e.visual?.rows)===JSON.stringify(q.rows)).key);
  const faults=[];
  for(const mode of ["unchanged","aliases"]){
    const patches=Object.fromEntries(legacy.map((q,i)=>[keys[i],
      mode==="unchanged"?q.patch:{...q.patch,labels:q.aliases}]));
    const stored=JSON.stringify(patches);
    if(layoutEngine==="blocks"){
      const upgraded=await compose(md,{},{...settings,layoutEngine:"semantic",figureEdits:{[opts.sourcePath]:patches}},{},opts);
      for(const key of keys)if(!upgraded.heldKeys.includes(key))faults.push(mode+" unproven legacy edit applied");
    }
    const deck=await compose(md,{},{...settings,figureEdits:{[opts.sourcePath]:patches}},{},opts);
    if(JSON.stringify(patches)!==stored)faults.push(mode+" edited stored patches");
    const frame=document.createElement("iframe");
    frame.style="position:fixed;inset:0;width:100vw;height:100vh;border:0";
    try{
      const ready=new Promise(r=>frame.onload=r);
      frame.srcdoc=deck.html;
      document.body.append(frame);
      await ready;
      const doc=frame.contentDocument;
      for(const [i,q] of legacy.entries()){
        const kind=q.patch.kind, tag=layoutEngine+" "+mode+" "+kind;
        if(deck.heldKeys.includes(keys[i]))faults.push(tag+" held edit");
        const selector='[data-figure="'+keys[i]+'"]';
        const table=doc.querySelector("#stage table"+selector);
        const cells=Array.from(table?.rows??[],r=>Array.from(r.cells,c=>c.textContent.trim()));
        if(JSON.stringify(cells)!==JSON.stringify([q.head,...q.rows]))faults.push(tag+" changed source");
        const figures=doc.querySelectorAll('#stage figure[data-viz="ztd:'+kind+'"]'+selector);
        const svg=figures[0]?.querySelector("svg");
        if(figures.length!==1||!svg){faults.push(tag+" missing or duplicate chart");continue;}
        const names=mode==="unchanged"?q.rows.map(r=>r[2]):q.expected;
        if(kind==="line"){
          // A single point alias leaves the legend intact. Renaming all of West changes it.
          const legend=Array.from(svg.querySelectorAll('text[text-anchor="start"]'),t=>t.textContent);
          const expected=["East",mode==="unchanged"?"West":"Coast"];
          if(JSON.stringify(legend)!==JSON.stringify(expected))faults.push(tag+" legend "+legend);
        }
        for(const [j,row] of q.rows.entries()){
          const mark=svg.querySelector('[data-vi="'+j+'"]');
          const tip=(kind==="line"?[names[j],row[0],"Value",row[3]]:[names[j],row[3]]).join(" · ");
          if(mark?.dataset.vl!==tip||mark.getAttribute("aria-label")!==tip)
            faults.push(tag+" row "+j+" expected "+tip+", got "+mark?.dataset.vl);
          if(kind==="line"?mark?.dataset.vg!==row[2]:mark?.querySelector("text")?.textContent!==names[j])
            faults.push(tag+" row "+j+" wrong group or printed name");
        }
      }
    } finally {
      frame.remove();
    }
  }
  return faults;
}
const output="build/series-view";
mkdirSync(output,{recursive:true});
const {page,browser,requests,errors}=await harness();
const all = [];
const replay=[],screenshots=new Set();
try{
  await page.setViewportSize({width:1920,height:1080});
  await page.emulateMedia({reducedMotion:"reduce"});
  for(const layoutEngine of ["blocks","semantic"])
    replay.push(...await page.evaluate(replayStoredLabels,{legacy,md:markdown(legacy),layoutEngine}));
  console.log("stored labels",replay);
  for(const theme of sceneNames)for(const tone of tones)for(const density of policies){
    const id=[theme,tone,density].join("-");
    const result=await page.evaluate(async({theme,tone,density,cases,md})=>{
      const opts={sourcePath:"Series.md"};
      const settings={...defaults,defaultTheme:theme,tier3WashMode:tone,density,
        cacheLayouts:false,externalImages:false,layoutEngine:"semantic",autoChart:true,
        autoDiagrams:true,motion:"reduce",headingDivider:[1,2]};
      const first=await compose(md,{},settings,{},{...opts,editable:true});
      const entries=first.editorEntries.filter(e=>e.visual);
      const patches={},byKey=new Map();
      const faults=[];
      for(const q of cases){
        const entry=entries.find(e=>JSON.stringify(e.visual.rows)===JSON.stringify(q.rows));
        if(!entry)faults.push("missing editor "+q.heading);
        else {
          byKey.set(entry.key,q);
          if(q.kind)patches[entry.key]={kind:q.kind};
        }
      }
      settings.figureEdits={[opts.sourcePath]:patches};
      const deck=await compose(md,{},settings,{},opts);
      const f=document.createElement("iframe");
      f.id="reader";
      f.style="position:fixed;inset:0;width:100vw;height:100vh;border:0";
      document.body.replaceChildren(f);
      const ready=new Promise(r=>f.onload=r);
      f.srcdoc=deck.html;
      await ready;
      const doc=f.contentDocument;
      const win=f.contentWindow;
      await Promise.all(Array.from(doc.fonts,font=>font.load()));
      await doc.fonts.ready;
      const sheets=Array.from(doc.querySelectorAll("#stage>.slide"));
      const tables=[],charts=[];
      const rect=e=>e.getBoundingClientRect();
      const within=(a,b)=>a.width>0&&a.height>0&&a.left>=b.left-1&&a.top>=b.top-1&&a.right<=b.right+1&&a.bottom<=b.bottom+1;
      // Resolve computed color-mix() and other CSS colors to the same sRGB space.
      const canvas=doc.createElement("canvas");
      canvas.width=canvas.height=1;
      const ctx=canvas.getContext("2d",{willReadFrequently:true});
      let roleColors;
      function paint(el,property,tag){
        const css=win.getComputedStyle(el);
        ctx.clearRect(0,0,1,1);
        ctx.fillStyle="transparent";
        ctx.fillStyle=css[property];
        ctx.fillRect(0,0,1,1);
        const [r,g,b,a]=ctx.getImageData(0,0,1,1).data;
        if(a!==255||+css[property+"Opacity"]!==1||+css.opacity!==1||
           !el.checkVisibility({opacityProperty:true,visibilityProperty:true}))
          faults.push(tag+" hidden or translucent "+property);
        return [r,g,b];
      }
      function luminance(rgb){
        const [r,g,b]=rgb.map(n=>n/255).map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
        return .2126*r+.7152*g+.0722*b;
      }
      function contrast(a,b){
        const x=luminance(a),y=luminance(b);
        return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);
      }
      function measureBullet(svg,q){
        const limits=q.rows.flatMap(row=>row.slice(2).map(Number));
        const max=Math.max(0,...limits),min=Math.min(0,...limits);
        // In the 800 × 430 frame the plot runs from 190 to 660, rows from 56 to 396.
        // Compare actual screen bounds, independently of chart metadata and helpers.
        const matrix=svg.getScreenCTM();
        const x=n=>matrix.e+matrix.a*(190+470*(n-min)/(max-min));
        const readings=[];
        for(const [j,[name,date,value,goal]] of q.rows.entries()){
          const tag=q.id+" row "+j;
          const mark=svg.querySelector('[data-vi="'+j+'"]');
          const title=[name,date,value,q.head[3]+" "+goal].join(" · ");
          const labels=Array.from(mark?.querySelectorAll("text")??[],t=>t.textContent);
          if(mark?.dataset.vl!==title||mark.getAttribute("aria-label")!==title||
             mark.dataset.vg!==name||labels.join(" ")!==[name,date,value].join(" "))
            faults.push(tag+" expected "+title+", got "+mark?.dataset.vl+" / "+labels.join(" "));
          const [track,bar]=mark?.querySelectorAll("rect")??[];
          const strokes=Array.from(mark?.querySelectorAll("path")??[]);
          const core=strokes.at(-1),halo=strokes.at(-2);
          if(!track||!bar||!core){faults.push(tag+" missing comparison shapes");continue;}
          const y=matrix.f+matrix.d*(56+340*(j+.5)/q.rows.length);
          const near=(a,b)=>Math.abs(a-b)<.25;
          const centered=box=>near((box.top+box.bottom)/2,y);
          const t=rect(track),b=rect(bar);
          if(!within(t,rect(svg))||!within(b,t)||!centered(t)||!centered(b)||
             !near(t.left,x(min))||!near(t.right,x(max))||
             !near(b.left,x(Math.min(0,+value)))||!near(b.right,x(Math.max(0,+value))))
            faults.push(tag+" wrong track or value span "+b.left+".."+b.right);
          const width=el=>parseFloat(win.getComputedStyle(el).strokeWidth)*matrix.a;
          for(const stroke of strokes){
            const s=rect(stroke);
            // A split marker may leave the center of a tied bar unobstructed.
            // Both arms still have to reach the fill, including the halo.
            const local=stroke.getScreenCTM().inverse();
            const covers=offset=>stroke.isPointInStroke(
              new win.DOMPoint(s.left,y+offset*b.height).matrixTransform(local));
            if(!near(s.left,x(+goal))||!near(s.right,x(+goal))||
               !covers(-.4)||!covers(.4)||!centered(s)||!(width(stroke)>=1)||
               !(bar.compareDocumentPosition(stroke)&win.Node.DOCUMENT_POSITION_FOLLOWING))
              faults.push(tag+" expected goal at "+x(+goal)+", got "+s.left+".."+s.right);
          }
          const colors={track:paint(track,"fill",tag),bar:paint(bar,"fill",tag),
            core:paint(core,"stroke",tag),halo:halo&&paint(halo,"stroke",tag)};
          roleColors??=colors;
          if(JSON.stringify(colors)!==JSON.stringify(roleColors))faults.push(tag+" role colors changed");
          const ratio=contrast(colors.bar,colors.track);
          if(ratio<3)faults.push(tag+" bar/track "+ratio.toFixed(3));
          // A halo only counts if its two edges are exposed and separate the
          // marker from the underlying fill. A tie crosses both backgrounds.
          const edge=halo&&(width(halo)-width(core))/2>=1;
          const markerContrast=background=>Math.max(contrast(colors.core,background),
            edge?Math.min(contrast(colors.halo,background),contrast(colors.halo,colors.core)):0);
          const onTrack=markerContrast(colors.track);
          const onBar=+value>=+goal?markerContrast(colors.bar):null;
          if(onTrack<3||(onBar!==null&&onBar<3))faults.push(tag+" indistinct goal marker");
          readings.push({name,date,value,goal,barWidth:b.width,goalOffset:rect(core).left-t.left,
            contrast:ratio,onTrack,onBar});
        }
        return {readings,minContrast:Math.min(...readings.map(r=>r.contrast))};
      }
      for(const [i,slide] of sheets.entries()){
        if(slide.hidden)doc.getElementById("next").click();
        await new Promise(r=>win.requestAnimationFrame(()=>win.requestAnimationFrame(r)));
        if(slide.hidden){faults.push("navigation "+i);continue;}
        const area=slide.querySelector(".sheet");
        for(const table of slide.querySelectorAll("table")){
          const cells=Array.from(table.rows,row=>Array.from(row.cells,cell=>{
            if(!within(rect(cell),rect(area)))faults.push("cell "+i);
            return cell.innerText.trim();
          }));
          tables.push(cells);
        }
        for(const figure of slide.querySelectorAll("figure[data-viz]")){
          const kind=figure.dataset.viz.split(":").pop();
          const svg=figure.querySelector("svg");
          if(!svg||!within(rect(svg),rect(area))){faults.push("frame "+i);continue;}
          const text=Array.from(svg.querySelectorAll("text")).filter(el=>rect(el).width);
          for(const [j,el] of text.entries()){
            const a=rect(el);
            if(!within(a,rect(svg)))faults.push(kind+" outside "+el.textContent);
            for(const prev of text.slice(0,j)){
              const b=rect(prev);
              if(Math.min(a.right,b.right)>Math.max(a.left,b.left)+2&&
                 Math.min(a.bottom,b.bottom)>Math.max(a.top,b.top)+2)
                faults.push(kind+" text collision "+el.textContent+"/"+prev.textContent);
            }
          }
          const marks=Array.from(figure.querySelectorAll("[data-vi]"),n=>({
            index:n.dataset.vi,x:+n.dataset.vx,group:n.dataset.vg,text:n.dataset.vl
          }));
          const caption=figure.querySelector("figcaption")?.innerText??"";
          const q=byKey.get(figure.dataset.figure);
          if(!q||q.kind!==kind){faults.push("unexpected chart "+kind+" for "+q?.id);continue;}
          const chart={id:q.id,page:i,kind,caption,marks:marks.length};
          if(kind==="bullet"){
            if(marks.length!==q.rows.length)faults.push(q.id+" mark count "+marks.length);
            if(!caption.includes("Target"))faults.push(q.id+" target header");
            Object.assign(chart,measureBullet(svg,q));
          }
          if(kind==="line"){
            // Single-row point marks and multi-row series paths share data-vi.
            const keys=text.filter(t=>["A","B"].includes(t.textContent));
            const legend=new Map(keys.map(t=>[t.textContent,t.previousElementSibling?.localName]));
            if(keys.length!==2||legend.size!==2||new Set(legend.values()).size!==2)
              faults.push("indistinguishable keys");
            if(marks.length!==q.rows.length+2)faults.push("line mark count "+marks.length);
            for(const name of legend.keys()){
              const ids=q.rows.flatMap((row,j)=>row[0]===name?[j]:[]).join(" ");
              if(!marks.some(m=>m.group===name&&m.index===ids))faults.push("series path "+name);
            }
            for(const [j,row] of q.rows.entries()){
              const el=marks.find(m=>m.index===String(j));
              if(el?.group!==row[0]||!row.every(v=>el.text.includes(v)))faults.push(kind+" mark "+j);
              const point=svg.querySelector('[data-vi="'+j+'"]')?.firstElementChild;
              if(!point||point.localName!==legend.get(row[0])||rect(point).width<2||rect(point).height<2)
                faults.push("wrong mark "+j);
            }
            if(!caption.includes("(m)"))faults.push("unit");
            const at=[0,2,5].map(n=>marks.find(m=>m.index===String(n))?.x);
            if(!(Math.abs((at[1]-at[0])/(at[2]-at[0])-365/1096)<.002))faults.push("calendar intervals");
            const ticks=text.filter(e=>e.getAttribute("text-anchor")==="end"&&+e.getAttribute("y")>30);
            if(ticks.length!==5||new Set(ticks.map(t=>Number(t.textContent))).size!==5)faults.push("numeric ticks");
          }
          charts.push(chart);
        }
      }
      for(const q of cases){
        if(!tables.some(t=>JSON.stringify(t)===JSON.stringify([q.head,...q.rows])))faults.push("source "+q.heading);
        if(q.kind&&charts.filter(x=>x.id===q.id).length!==1)faults.push("count "+q.id);
      }
      return {faults,sheets:sheets.length,charts,tables:tables.length,roleColors};
    },{theme,tone,density,cases,md});
    all.push({id,...result});
    console.log(id,result.sheets,result.tables,result.charts.map(x=>x.id).join(","),result.faults.slice(0,4));
    if(process.argv.includes("--probe"))break;
    const player=page.frameLocator("#reader");
    for(const item of result.charts){
      await player.locator("#stage").evaluate((stage,i)=>{
        const cards=Array.from(stage.children);
        for(let n=0;n<cards.length&&cards[i]?.hidden;n++){
          const which=cards.findIndex(x=>!x.hidden)>i?"prev":"next";
          stage.ownerDocument.getElementById(which).click();
        }
        if(!cards[i]||cards[i].hidden)throw Error("Could not navigate to slide "+i);
      },item.page);
      const path=output+"/"+id+"-"+item.id+".png";
      await player.locator("#stage>.slide:not([hidden]) .sheet").first().screenshot({path,animations:"disabled"});
      screenshots.add(path);
    }
  }
} finally {
  await browser.close();
  const minContrast=Math.min(...all.flatMap(r=>r.charts.filter(c=>c.kind==="bullet").map(c=>c.minContrast)));
  console.log("minimum bar/track contrast",minContrast);
  writeFileSync(output+"/report.json",JSON.stringify({all,replay,minContrast,screenshots:screenshots.size,errors,requests:requests.length},null,2));
}
assert.deepEqual(errors,[]);
assert.equal(requests.length,0);
assert.deepEqual(replay,[]);
if(process.argv.includes("--probe")){
  assert.equal(all.length,12);
  assert.equal(screenshots.size,0);
}else{
  assert.equal(all.length,36);
  assert.equal(screenshots.size,108);
}
assert.equal(all.filter(x=>x.faults.length).length,0);
