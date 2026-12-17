// Public synthetic manuscripts only. No selector labels or private documents.
import {harness} from "./acceptance-v5-view.mjs";
import {mkdirSync,writeFileSync} from "node:fs";
import {resolve,join} from "node:path";
import assert from "node:assert/strict";
const root=resolve(process.argv[2]??"."), out=resolve(process.argv[3]??"build/editorial");
const render=process.argv.includes("--screens");
mkdirSync(out,{recursive:true});
const rows=["서울","부산","대전","제주"].flatMap((city,i)=>["01","02","03"].map((m,j)=>"| "+city+" | 2026-"+m+" | "+[[84,105,133],[121,104,89],[70,102,94],[65,81,115]][i][j]+" |")).join("\n");
const data="| 지역 | 월 | 신청(명) |\n| --- | --- | ---: |\n"+rows;
const cases=[
 ["accent","## Near the river\n\nA **short** line with ==two== marks."],
 ["voices","## Accounts\n\n> [!note] North\n> First report.\n\n> [!tip] South\n> Second report."],
 ["inventory","## Definitions\n\n- Delta: One\n- Foxtrot: Two\n- Golf: Three"],
 ["sequence","## 숫자 뒤에 있는 것\n\n세 달 동안 같은 지역을 관찰했습니다.\n\n## 두 구간 모두 감소한 지역은 어디인가?\n\n"+data+"\n\n## 마지막 달에 감소한 지역은 어디인가?\n\n"+data+"\n\n## 질문을 바꾸면\n\n**같은 자료도 다르게 읽힌다.**"],
 ["turn","## 시간이 어디로 갔을까?\n\n과제를 내기까지는 사흘이 걸렸다.\n\n제출하기까지는 삼 초가 걸렸다.\n\n---\n\n**딸깍.**\n\n---\n\n## 그다음에는 무엇을 물어야 할까?\n\n정답을 제출한 사람이 자신의 선택을 설명할 수 있는가?"],
 ["ending","## What did both teams find?\n\nThe first site saved 42 hours.\n\nThe second site saved 31 hours.\n\nTherefore we must approve the expansion.\n\nOnly if the trial is renewed."],
 ["questions","## Field report\n\nWhat changed?\n\nVolume rose 12%.\n\nWho was affected?\n\nThe sample included 76 people."],
 ["dense","## 어디에 시간을 써야 할까?\n\n### 접수\n\n신청서 접수에는 하루가 걸렸다.\n\n### 검토\n\n자료 검토에는 일주일이 걸렸다.\n\n단, 긴급 신청은 이 절차에서 제외한다.\n\n### 통보\n\n결과를 전달하기까지 이틀이 걸렸다.\n\n결론은 검토 시간을 단축해야 한다는 것이다."],
 ["structure","## 조직 설명\n\n기록실 아래에 표본반과 인쇄반이 있고 인쇄반에는 복제조와 검수조가 있다."],
 ["prose","## 비용\n\n동관의 예산은 30억 원이고 서관의 예산은 20억 원이다.\n\n단, 공사비는 제외한다."],
 ["repeat","## Workshop Workshop Workshop\n\n**Again.**\n\n**Again.**"],
 ["long","## 점검 원장\n\n| 참조 | 열람 건수 |\n|---|---:|\n"+Array.from({length:50},(_,i)=>"| REF"+(100+i)+" | "+(300+i)+" |").join("\n")],
 ["branches","## 보관 순서\n\n- 첫째 묶음\n  - 원고\n  - 표지\n  - 목록\n  - 색인\n  - 부록\n  - 번역\n- 둘째 묶음\n  - 사진\n  - 자료"],
 ["owners","## Decisions\n\n### North\n\nRiver access.\n\nOnly on weekdays.\n\n### South\n\nRail access.\n\nOnly in winter."],
];
const errorsSeen=[],results=[];
const {browser,page,errors,requests}=await harness(root);
const screen=await browser.newPage({viewport:{width:1920,height:1080}});
await screen.route(/^https?:/,r=>{requests.push("external");return r.abort()});
try {
 const titles=await page.evaluate(async()=>{
   const present=async(origin,text,engine="semantic",settings=defaults)=>{
     const r=await compose(text,{}, {...settings,layoutEngine:engine,cacheLayouts:false,externalImages:false}, {},
       {title:"File title",titleOrigin:origin,sourcePath:"File title.md",livePreview:true,editable:true});
     return r.preview.pages.map(p=>new DOMParser().parseFromString(p.html,"text/html").querySelector(".area")?.textContent??"").join("").split("File title").length-1;
   };
   const body="## First section\n\nA clear line.";
   const restored=swapSnapshot(migrate({settingsVersion:14,layoutEngine:"semantic",externalImages:false}));
   return [await present("file",body),await present("explicit",body),await present("file","# File title\n\n"+body),await present("file",body,"blocks"),await present("file",body,"semantic",{...defaults,semanticSelection:"baseline"}),
     await present("file",body,"semantic",restored)];
 });
 // The layout-only branch predates schema 15. On upgrade, also check the
 // restored schema-14 file cover through the production settings migration.
 const expected=await page.evaluate(()=>defaults.settingsVersion>=15?"0,1,1,1,1,1":"0,1,1,1,1,0");
 if(titles.join(",")!==expected)errorsSeen.push(["semantic","title","file, explicit, authored, blocks, document, restored",titles]);
 for(const density of ["adaptive","dense","sparse"])for(const [id,md] of cases){
  const deck=await page.evaluate(async({md,density})=>{
   const s={...defaults,layoutEngine:"semantic",semanticSelection:"combined",externalImages:false,density,motion:"reduce",cacheLayouts:false};
   const r=await compose(md,{},s,{},{editable:true,livePreview:true,sourcePath:"public.md"});
   return {css:r.preview.css,pages:r.preview.pages.map(p=>p.html),tracks:r.preview.pages.map(p=>p.direction52)};
  },{md,density});
  const record={id,density,pages:[]};results.push(record);
  for(const [k,html] of deck.pages.entries()){
   await screen.setContent("<!doctype html><html lang='ko'><head><style>"+deck.css+"</style></head><body style='margin:0'>"+html+"</body></html>");
   await screen.evaluate(()=>document.fonts.ready);
   const name=id+"-"+density+"-"+k+".png";
   if(render)await screen.locator(".sheet").first().screenshot({path:join(out,name),animations:"disabled"});
   const v=await screen.evaluate(()=>{
    const area=document.querySelector(".area");
    const range=document.createRange(), el=[...area.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,th,td")].filter(x=>x.getBoundingClientRect().width>0);
    const lines=el.map(x=>{const r=x.getBoundingClientRect(),s=getComputedStyle(x);return {text:x.innerText.trim(),x:r.x,y:r.y,w:r.width,h:r.height,size:parseFloat(s.fontSize),weight:s.fontWeight}});
    const originalText=area.innerText;
    const broken=el.some(node=>Array.from(node.childNodes).some(t=>t.nodeType===3&&Array.from(t.textContent.matchAll(/Workshop/g)).some(m=>{range.setStart(t,m.index);range.setEnd(t,m.index+8);return new Set(Array.from(range.getClientRects(),r=>Math.round(r.top))).size>1})));
    const frame=area.getBoundingClientRect(),head=area.querySelector("table")?.rows[0];
    const columns=head?Array.from(head.cells,c=>Math.round((c.getBoundingClientRect().left-frame.left)*1000/frame.width)):[];
    const rects=(sel)=>[...area.querySelectorAll(sel)].map(e=>{
      const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      return {text:e.innerText.trim(),x:r.x,y:r.y,w:r.width,h:r.height,size:parseFloat(s.fontSize),weight:s.fontWeight};
    }).filter(x=>x.w>0&&x.h>0);
    const accents=rects("strong,mark"),voices=rects("[data-callout]"),items=rects('[role="listitem"],li');
    return {lines,columns,broken,accents,voices,items,branchCount:originalText.split("첫째 묶음").length-1,figures:area.querySelectorAll("figure").length,svg:area.querySelectorAll("svg").length};
   });
   if(id==="owners"){
    // Independently specified ground truth. Use the nearest preceding heading
    // on the same vertical track. Mutate painted strings, never selector IDs.
    v.controls=await screen.evaluate(()=>{
      const area=document.querySelector(".area");
      const items=[...area.querySelectorAll("p,h1,h2,h3,h4,h5,h6")].filter(el=>el.getBoundingClientRect().width);
      const mappings=[["River access.","North"],["Rail access.","South"],["Only on weekdays.","North"],["Only in winter.","South"]];
      const text=el=>el.innerText.trim(),get=value=>items.find(el=>text(el)===value);
      const heads=["North","South"].map(get);
      if(heads.includes(undefined)||mappings.some(([s])=>!get(s)))return null;
      const inspect=()=>mappings.every(([s,owner])=>{
        const box=get(s).getBoundingClientRect();
        const ranked=heads.map(el=>({el,b:el.getBoundingClientRect()})).filter(({b})=>b.bottom<=box.top+1&&
          Math.min(b.right,box.right)>Math.max(b.left,box.left)).sort((u,v)=>v.b.top-u.b.top);
        return text(ranked[0]?.el??area)===owner;
      });
      const original=inspect();items.forEach((node,i)=>{node.dataset.purpose=String(i);node.dataset.owner="unrelated";node.dataset.satisfied="false"});
      const labelsOnly=inspect();
      const swap=(a,b)=>{const x=get(a),y=get(b);[x.innerHTML,y.innerHTML]=[y.innerHTML,x.innerHTML]};
      swap(mappings[0][0],mappings[1][0]);const swapped=inspect();swap(mappings[0][0],mappings[1][0]);
      swap(mappings[2][0],mappings[3][0]);const exceptions=inspect();swap(mappings[2][0],mappings[3][0]);
      return {original,labelsOnly,swapped,exceptions};
    });
   }
   record.pages.push({name,...v});
  }
  const all=record.pages.flatMap(p=>p.lines),texts=all.map(x=>x.text);
  const check=(ok,msg)=>{if(!ok)errorsSeen.push([density,id,msg])};
  if(id==="accent"){
    const marks=record.pages.flatMap(p=>p.accents),body=all.find(x=>x.text.includes("line with"));
    check(marks.map(x=>x.text).join(" ")==="short two"&&body&&marks.every(x=>x.size>body.size),"only authored words gain size");
  }
  if(id==="voices"){
    const voices=record.pages.flatMap(p=>p.voices),[a,b]=voices;
    check(voices.length===2&&a.text.includes("First report.")&&b.text.includes("Second report.")&&
      record.pages.some(p=>p.voices.length===2)&&Math.abs(a.y-b.y)<3&&Math.abs(a.w-b.w)<3&&a.x+a.w<=b.x+1,
      "parallel accounts must share a row without merging the speakers");
  }
  if(id==="inventory"){
    const items=record.pages.flatMap(p=>p.items);
    check(items.map(x=>x.text).join("|")==="Delta: One|Foxtrot: Two|Golf: Three","each whole list item once, in order");
  }
  if(id==="owners")check(record.pages.some(({controls:c})=>c?.original&&c.labelsOnly&&!c.swapped&&!c.exceptions),"ownership controls");
  if(id==="dense"&&density!=="sparse"){
    const closing=all.find(x=>x.text.startsWith("결론은")),labels=all.filter(x=>["접수","검토","통보"].includes(x.text));
    check(record.pages.length===1&&labels.length===3&&closing&&labels.every(l=>l.y+l.h<closing.y)&&
      closing.size>Math.max(...all.filter(x=>x.text.includes("걸렸다")).map(x=>x.size)),"parallel evidence and closing focus");
  }
  if(id==="turn"){
    const hook=all.find(x=>x.text==="딸깍."),context=all.find(x=>x.text.includes("사흘"));
    check(hook&&context&&hook.size>=2.5*context.size,"authored isolated turn has no visual stress");
  }
  if(id==="branches")check(record.pages.reduce((n,p)=>n+p.branchCount,0)===1,"duplicated or missing parent list title");
  if(id==="long"){
   for(let i=0;i<50;i++)check(texts.filter(t=>t==="REF"+(100+i)).length===1,"missing/duplicated row "+i);
   const tracks=record.pages.flatMap(({columns},i)=>{
    if(!columns.length)return [];
    const receipt=deck.tracks[i];
    check(receipt?.startsWith("columns:"),"missing physical column record");
    if(!receipt?.startsWith("columns:"))return [];
    const [owner,positions]=JSON.parse(receipt.slice(8));
    check(columns.length===positions.length&&columns.every((x,j)=>Math.abs(x-positions[j])<=2),"stale column positions");
    return [owner];
   });
   check(tracks.length>1&&new Set(tracks).size===1,"unrelated continuation or a missing table");
  }
  if(id==="structure"){
    check(texts.filter(t=>t.includes("복제조와 검수조")).length===1,"missing hierarchy text");
    check(!record.pages.some(p=>p.figures||p.svg),"unapproved hierarchy inference");
  }
  if(id==="prose")check(!record.pages.some(p=>p.figures||p.svg),"unrequested visual");
  if(id==="repeat"){check(!record.pages.some(p=>p.broken),"Workshop split");check(texts.filter(t=>t==="Again.").length===2,"literal repetition")}
  if(id==="ending"){
   const evidence=["The first","The second","Therefore","Only if"];
   const intact=record.pages.some(({lines})=>{
    const hits=evidence.map(prefix=>lines.find(x=>x.text.startsWith(prefix)));
    return hits.every(Boolean)&&hits[2].size>Math.max(hits[0].size,hits[1].size)&&
      hits.every((x,i)=>!i||x.y>hits[i-1].y);
   });
   check(intact,"evidence, emphasized conclusion and qualification must share one ordered page");
   check(all.filter(x=>x.text.startsWith("Therefore")).length===1,"conclusion occurrence");
  }
  if(id==="questions"){
   const index=x=>record.pages.findIndex(p=>p.lines.some(l=>l.text.startsWith(x)));
   check(index("What changed")>=0&&index("What changed")===index("Volume")&&index("Who was")===index("The sample")&&index("What changed")<index("Who was"),"independent supported questions");
  }
  if(id==="sequence")check(record.pages.filter(p=>p.lines.some(l=>l.text==="부산")&&p.svg).length>=2,"expected two source tables with plots");
 }
 assert.equal(errors.length+requests.length,0);
}finally{await browser.close();writeFileSync(join(out,"results.json"),JSON.stringify({results,errorsSeen},null,2))}
console.log(JSON.stringify({cases:results.length,failed:errorsSeen.length,details:errorsSeen.slice(0,22)}));
if(errorsSeen.length)process.exitCode=1;
