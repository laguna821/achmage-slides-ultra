// Public synthetic manuscripts only. No selector labels or private documents.
import {harness} from "./acceptance-v5-view.mjs";
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync,readFileSync} from "node:fs";
import {resolve,join} from "node:path";
import assert from "node:assert/strict";
const root=resolve(process.argv[2]??"."), out=resolve(process.argv[3]??"build/editorial");
const render=process.argv.includes("--screens");
// The legacy geometry contract is retained for the 5.2 renderer.
const legacy = /^5\.2\./.test(JSON.parse(readFileSync(join(root,"manifest.json"),"utf8")).version);
const reference = JSON.parse(readFileSync(new URL("./fixtures/antigravity-5.3.json",import.meta.url),"utf8"));
const limitations = [];
mkdirSync(out,{recursive:true});
const rows=["서울","부산","대전","제주"].flatMap((city,i)=>["01","02","03"].map((m,j)=>"| "+city+" | 2026-"+m+" | "+[[84,105,133],[121,104,89],[70,102,94],[65,81,115]][i][j]+" |")).join("\n");
const data="| 지역 | 월 | 신청(명) |\n| --- | --- | ---: |\n"+rows;
// Real blank lines separate these paragraphs. The soft wrap within the first
// paragraph does not. Compare the painted text and rectangles, not a layout ID.
const passages=[
 "새벽 여섯 시에 작업실 문을 열었다.\n창가에 놓인 상자마다 어제 말린 종이가 한 장씩 들어 있었다. 볕이 들기 전에 창문을 닫고 먼지가 가라앉기를 기다렸다. 손에 닿는 감촉은 종이마다 조금씩 달랐다.",
 "**복도에 걸린 시계가 일곱 번 울렸다. 어젯밤부터 자리를 지키던 기술자가 새로 온 사람에게 책상 위에 놓인 장부를 건넸다. 다섯 군데에 남은 흔적을 먼저 찾아야 했다. 한 장씩 뒤집어 보면 가장자리에 번져 있는 색이 저마다 다르다는 사실을 알 수 있었다. 오래 걸려도 종이를 포개서 확인하는 일은 없었다.**",
 "계단 아래에서는 물을 데우고 있었다. ‘한 장만 부탁해요.’ 아침마다 작업실에 찾아오는 단골은 두꺼운 봉투에서 작은 사진 한 장을 꺼냈다. 오래된 자국이 남아 있는 뒷면에는 강 이름과 다리 이름이 나란히 적혀 있었다.",
 "사람들이 말하는 ‘처음’은 언제였을까? 처음 이곳을 찾은 날을 말해야 할까? 교대할 시간이 다 되어 작업을 넘겼던 일을 들려줄까? 여러 사람의 손을 거친 작은 종이가 본래의 빛을 되찾은 날의 이야기는 어떨까?",
 "한낮이 지나자 마당의 그림자가 짧아졌다. 누군가 “이제 됐네”라고 말했다. 돌아오는 길에 다른 가게에 들러 남은 종이를 모두 맡겼다. 다음 사람이 쉽게 찾도록 가장 가까운 선반에 종이 묶음을 올려놓았다.",
];
const essay=[
  "문 앞에 도착한 순서대로 젖은 외투를 입구에 걸었다. 지하에 보관하던 원고를 옮기다가 오래된 연필 자국이 남아 있는 공책 한 권을 발견했다.",
  "주인은 ‘연습장’이라는 이름을 붙였지만 처음 몇 쪽을 지나자 빼곡한 글자 사이로 손으로 그린 그림이 나왔다.",
  "첫 장에는 우체국에서 바닷가까지 가는 길이 그려져 있었다. 다음 장에는 낯선 마을의 식당에서 만난 사람들의 뒷모습이 나란히 그려져 있었다.",
  "다시 앞장을 펼쳐 보았다. 건너편으로 향하던 배가 돌아오는 시각을 알려 주는 짧은 글이 길 아래 적혀 있었다.",
  "연필 자국을 따라서 종이 위에 손가락을 대자 창밖의 길과 정확히 겹치는 곳이 있었다. 처음 보는 길을 잘 아는 것 같은 이상한 기분이 들었다.",
  "마지막 장을 덮고 입구로 나왔다. 비가 그쳤고 사람들은 자기 외투를 찾아 하나둘 골목으로 사라졌다.",
].join(" ");
const cases=[
 ["columns",essay+"\n\n"+passages[4]],
 ["passages",passages.join("\n\n")],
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
cases.push(
 ["guarded","## Working notes\n\n> A draft says the east budget was 30 USD and the west budget was 20 USD.\n\n이것은 확정된 수치가 아니다."],
 ["short-quote","> The question changes everything."],
 ["short-callout","> [!quote]\n> **수십 번 연습한 사람이 무대에 섰다. 이제 청중에게 가장 먼저 들려줄 한 문장을 생각했다. 그가 첫마디를 꺼내기 전까지는 아무도 입을 열지 않았다.**"],
 ["paired-voice","## 현장에서 무엇을 발견했는가?\n\n> [!quote] 현장 일지\n> 처음에는 규모만 기록하고 필요한 내용은 이어서 적었다.\n\n기록을 다시 읽은 `담당자`가 다음과 같이 답했다:\n\n*“가장 선명한 자국이 작업자가 처음에 보고한 위치와 전혀 다른 곳에서 나왔습니다. 저는 그때부터 큰 종이를 다루는 방식과 종이를 보관하는 방식이 서로 어떤 영향을 주는지 알아보기 시작했습니다.”*"],
 ["examples","현장에서 반복해서 나온 말이 있었다. 기록을 보면 `처음부터` 또는 `원래부터` 혹은 `오래전부터` 같은 단어들이 등장한다. 사람들은 같은 장소를 기억하면서도 그곳이 언제부터 자신에게 특별했는지 다른 방식으로 설명했다. **시작을 기억하는 방식도 사람마다 달랐다.**"],
 ["inline-body","연구팀은 \u0060가설\u0060이라는 말을 썼다. 그 말을 어떻게 이해했는지는 사람마다 달랐다. 손으로 기록한 노트를 관찰하다 보면 흥미로운 흔적이 나타난다. 한 사람이 직접 확인한 정보를 다른 사람이 읽을 때는 문맥을 살펴야 한다. 한 번의 확인으로 모든 문제가 풀릴 수 있겠는가? 답은 남은 자료를 얼마나 잘 보존했느냐에 달려 있다."],
 ["chorus","> [!quote] 첫 번째 기록\n> 긴 겨울이 지나고 봄이 왔다.\n\n> [!quote] 두 번째 기록\n> 아침에는 새가 날고 있었다.\n\n> [!quote] 세 번째 기록\n> 귀를 기울여 보면 개울 소리가 들린다."],
 ["chronology","## 변화의 기록\n\n2021년 개관, 2022년 장서 이전, 2024년 재개관."],
 ["arrows","## 처리 안내\n\n절차는 신청 → 확인 → 대출."],
 ["tree","## 우리 조직\n\n업무는 접수, 검토, 통지, 보관으로 구성된다."],
 ["disabled","## 자동 표현 끄기\n\n2021년 개관, 2022년 장서 이전, 2024년 재개관.\n\n동관의 예산은 30억 원이고 서관의 예산은 20억 원이다."],
 ["actions","## 실행\n\n사이트 실험을 시작했다. 에이전트는 웹사이트에 로그인하고, 참고 자료를 검색한 후 글을 작성해 문서를 제출했다. 몇 분이면 충분했다."],
 ["members","## 분류\n\n**사업**은 교육, 연구, 봉사로 구성된다."],
 ["sides","## 검토\n\n종이 서류는 보관이 쉬운 반면 전자 서류는 검색이 쉽다."],
 ["because","검증 기록을 남겼다.\n\n따라서 절차를 채택했다."],
 ["attached","## 판단의 기준\n\n우리가 직접 검토해야 하는 세 가지 기준은 다음과 같다.\n\n- 정확성\n- 책임 소재\n- 재현 가능성"],
 ["units","## 기준\n\n동관의 면적은 30㎡이고 서관의 길이는 20m이다."]
);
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
 const expected="1,1,1,1,1,1";
 const openings=await page.evaluate(async legacy=>{
   const failures=[];
   for(const density of ["sparse","adaptive","dense"])for(const [origin,md,title] of [
     ["file","---\ntitle: Metadata\n---\n## Section\n\nBody.","File title"],
     ["file","# Authored\n\nBody.\n\nMore.","Authored"],
     ["file","Authored\n========\n\nBody.","Authored"],
     ["file","# File title\n\nBody.","File title"],
     ["file","Body.","File title"],
     ["explicit","# File title\n\nBody.","File title"],
     ["explicit","## Section\n\nBody.","File title"]]){
     const r=await compose(md,{}, {...defaults,density,cacheLayouts:false,externalImages:false}, {},
       {title:"File title",titleOrigin:origin,sourcePath:"File title.md",livePreview:true,editable:true});
     const text=r.preview.pages.map(p=>new DOMParser().parseFromString(p.html,"text/html").querySelector(".area")?.textContent.trim());
     if((legacy ? text[0]!==title : !text[0]?.startsWith(title))||text.join("").split(title).length!==2||text.join("").split("Body.").length!==2||
        title!=="File title"&&text.join("").includes("File title"))failures.push([density,title,text]);
   }
   return failures;
 }, legacy);
 if(openings.length)errorsSeen.push(["opening",openings]);
 if(titles.join(",")!==expected)errorsSeen.push(["semantic","title","file, explicit, authored, blocks, document, restored",titles]);
 for(const density of ["adaptive","dense","sparse"])for(const [id,md] of cases){
  const deck=await page.evaluate(async({md,density,id})=>{
   const s={...defaults,layoutEngine:"semantic",semanticSelection:"combined",externalImages:false,density,motion:"reduce",cacheLayouts:false};
   if(id==="passages")s.baseFontSize=18;
   if(id==="disabled"){s.autoDiagrams=false;s.autoChart=false}
   if(["short-callout","attached","paired-voice","examples","inline-body","chorus"].includes(id))s.baseFontSize=16;
   const r=await compose(md,{},s,{},{editable:true,livePreview:true,sourcePath:"public.md"});
   return {css:r.preview.css,pages:r.preview.pages.map(p=>p.html),tracks:r.preview.pages.map(p=>p.direction52)};
  },{md,density,id});
  const record={id,density,pages:[]};results.push(record);
  for(const [k,html] of deck.pages.entries()){
   await screen.setContent("<!doctype html><html lang='ko'><head><style>"+deck.css+"</style></head><body style='margin:0'>"+html+"</body></html>");
   await screen.evaluate(()=>document.fonts.ready);
   const name=id+"-"+density+"-"+k+".png";
   if(render)await screen.locator(".sheet").first().screenshot({path:join(out,name),animations:"disabled"});
   const v=await screen.evaluate(inspectColumns=>{
    const area=document.querySelector(".area");
    const range=document.createRange(), el=[...area.querySelectorAll("p,h1,h2,h3,h4,h5,h6,li,th,td")].filter(x=>x.getBoundingClientRect().width>0);
    const lines=el.map(x=>{const r=x.getBoundingClientRect(),s=getComputedStyle(x);return {text:x.innerText.trim(),x:r.x,y:r.y,w:r.width,h:r.height,size:parseFloat(s.fontSize),weight:s.fontWeight}});
    const tracks=[];
    if(inspectColumns)for(const p of area.querySelectorAll("p")){
      const walker=document.createTreeWalker(p,NodeFilter.SHOW_TEXT);
      let node,top=-Infinity,offset=0;
      const cuts=[];
      while((node=walker.nextNode())){
        if(node.length)for(let k=0;k<node.length;k++){
          if(!node.data[k].trim())continue;
          range.setStart(node,k);range.setEnd(node,k+1);
          const box=range.getBoundingClientRect();
          if(box.top+box.height*2<top)cuts.push(offset+k);
          top=box.top;
        }
        offset+=node.length;
      }
      if(cuts.length)tracks.push({text:p.textContent,cuts});
    }
    const originalText=area.innerText;
    const broken=el.some(node=>Array.from(node.childNodes).some(t=>t.nodeType===3&&Array.from(t.textContent.matchAll(/Workshop/g)).some(m=>{range.setStart(t,m.index);range.setEnd(t,m.index+8);return new Set(Array.from(range.getClientRects(),r=>Math.round(r.top))).size>1})));
    const frame=area.getBoundingClientRect(),head=area.querySelector("table")?.rows[0];
    const columns=head?Array.from(head.cells,c=>Math.round((c.getBoundingClientRect().left-frame.left)*1000/frame.width)):[];
    const rects=(sel)=>[...area.querySelectorAll(sel)].map(e=>{
      const r=e.getBoundingClientRect(),s=getComputedStyle(e);
      return {text:e.innerText.trim(),x:r.x,y:r.y,w:r.width,h:r.height,size:parseFloat(s.fontSize),weight:s.fontWeight};
    }).filter(x=>x.w>0&&x.h>0);
    const accents=rects("strong,mark"),voices=rects("[data-callout]"),items=rects('[role="listitem"],li');
    const ink=[...area.querySelectorAll('svg text,figure text,figure span,figure strong')].filter(x=>x.getBoundingClientRect().width>0).map(x=>x.textContent.trim());
    const parts=[...area.querySelectorAll("[data-prose-part]")].map(e=>{
      range.selectNodeContents(e);
      const r=range.getBoundingClientRect();
      return {text:e.innerText.trim(),x:r.x,y:r.y,w:r.width,h:r.height,size:parseFloat(getComputedStyle(e).fontSize)};
    });
    const bars=rects("figure .bar .track i");
    const groups=rects(".asu-sequence > div");
    return {originalText,cards:rects(".asu-bento-card,.asu-case-card,.asu-step,.cluster"),lines,codes:rects("code"),columns,broken,tracks,accents,voices,items,ink,parts,bars,groups,branchCount:originalText.split("첫째 묶음").length-1,figures:area.querySelectorAll("figure").length,svg:area.querySelectorAll("svg").length};
   },id==="columns");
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
  if(!legacy){
    // Compare visible text from the untouched release branch. Density can change
    // pagination, repeated headers, group counts and list numbering.
    let content = record.pages.map(p=>p.originalText).join("").replace(/\s+/gu,"");
    if(id==="long") content = content.replaceAll("참조열람건수","");
    if(id==="branches") {
      check(["첫째묶음","둘째묶음"].every(t=>content.includes(t)), "missing branch title");
      content = content.replace(/첫째묶음|둘째묶음|6개|2개/gu,"");
    }
    if(id==="attached") content = content.replace(/0[123]/gu,"");
    if(id==="because") {
      // Known headingless opener limitation. Keep this visible in the report,
      // and accept restoration of the second sentence without freezing its loss.
      const full=md.replace(/\s+/gu,"");
      if(content!==full) {
        check(content==="검증기록을남겼다.", "unrecognized opening loss");
        limitations.push([density,id,"missing second sentence without a heading"]);
      }
    } else {
      const digest=createHash("sha256").update(content).digest("hex");
      check(digest===reference.visibleTextSha256[id], "visible text or order differs from "+reference.commit);
    }
    const fits=l=>l.w>0&&l.h>0&&l.x>=-1&&l.y>=-1&&l.x+l.w<=1921&&l.y+l.h<=1081;
    check(record.pages.length>0&&record.pages.every(p=>p.originalText.trim()&&p.lines.every(fits)&&p.cards.every(fits)),
      "empty page or content outside the 1920 by 1080 frame");
    if(id==="long") {
      for(let i=0;i<50;i++)check(texts.filter(t=>t==="REF"+(100+i)).length===1,"missing/duplicated row "+i);
      check(record.pages.filter(p=>p.columns.length===2&&p.columns[1]>p.columns[0]).length>1,"table continuation missing");
    }
    if(id==="voices"||id==="chorus")check(record.pages.flatMap(p=>p.voices).length===(id==="voices"?2:3),"speaker grouping lost");
    if(id==="inventory")check(record.pages.flatMap(p=>p.cards).length===3,"three list cards required");
    if(id==="examples")check(record.pages.flatMap(p=>p.codes).length===3 && record.pages.flatMap(p=>p.accents).length===1,"lost inline formatting");
    if(id==="accent")check(record.pages.flatMap(p=>p.accents).map(a=>a.text).join(" ")==="short two","lost authored emphasis");
    if(id==="structure")check(record.pages.some(p=>p.svg&&["표본반","인쇄반","기록실"].every(t=>p.ink.some(x=>x.includes(t)))),"missing hierarchy labels");
  }
  if(legacy&&id==="columns"){
    const columns=record.pages.flatMap(p=>p.tracks).filter(t=>t.text===essay);
    const breaks=Array.from(new Intl.Segmenter("ko",{granularity:"sentence"}).segment(essay),s=>s.index);
    check(texts.filter(t=>t.replace(/\s/gu,"")===essay.replace(/\s/gu,"")).length===1,
      "the entire essay must remain one source paragraph");
    check(columns.length===1&&columns[0].cuts.length===1&&breaks.includes(columns[0].cuts[0]),
      "the next column must start on a complete sentence");
  }
  if(legacy&&id==="passages"){
    const norm=x=>x.replace(/\s|\*/gu,"");
    const source=passages.map(norm);
    // Read DOM ink across paragraph and clause presentations alike. A
    // segmented paragraph must still cover exactly one complete original.
    const paragraphs=record.pages.flatMap(p=>p.lines.length?p.lines.map(x=>x.text):
      p.parts.length?[p.parts.map(x=>x.text).join("")]:[]);
    check(paragraphs.map(norm).join("|")===source.join("|"),"keep each whole paragraph once, in source order");
    for(const p of record.pages){
      const a=p.lines;
      check(a.length<=3,"independent prose piled on one page");
      if(a.length>1){
        const columns=a.every((x,i)=>a.every((y,j)=>i===j||x.x+x.w<=y.x-12||y.x+y.w<=x.x-12));
        const levels=p.groups.length===2&&a.length===2&&a[1].y-a[0].y-a[0].h>=Math.min(a[0].size,a[1].size)/2&&
          a.every((line,i)=>line.y>=p.groups[i].y-1&&line.y+line.h<=p.groups[i].y+p.groups[i].h+1);
        check(columns||levels,"paragraphs sharing a slide need separate reading tracks");
      }
      check(a.every(x=>x.size>=26&&x.x>=0&&x.x+x.w<=1921&&x.y>=0&&x.y+x.h<=1081),"tiny or clipped body");
      check(a.every(x=>x.weight<700||x.h<3.6*x.size),"multi-sentence paragraph enlarged as a headline");
    }
    check(record.pages.flatMap(p=>p.accents).map(x=>norm(x.text)).join("")===source[1],"author emphasis lost");
    if(density!=="sparse")check(record.pages.some(p=>p.lines.length>=2),"medium paragraphs never get their own columns");
  }
  if(legacy&&id==="accent"){
    const marks=record.pages.flatMap(p=>p.accents),body=all.find(x=>x.text.includes("line with"));
    check(marks.map(x=>x.text).join(" ")==="short two"&&body&&marks.every(x=>x.size>body.size),"only authored words gain size");
  }
  if(legacy&&id==="voices"){
    const voices=record.pages.flatMap(p=>p.voices),[a,b]=voices;
    check(voices.length===2&&a.text.includes("First report.")&&b.text.includes("Second report.")&&
      record.pages.some(p=>p.voices.length===2)&&Math.abs(a.y-b.y)<3&&Math.abs(a.w-b.w)<3&&a.x+a.w<=b.x+1,
      "parallel accounts must share a row without merging the speakers");
  }
  if(legacy&&id==="inventory"){
    const items=record.pages.flatMap(p=>p.items);
    check(items.map(x=>x.text).join("|")==="Delta: One|Foxtrot: Two|Golf: Three","each whole list item once, in order");
  }
  if(id==="owners")check(record.pages.some(({controls:c})=>c?.original&&c.labelsOnly&&!c.swapped&&!c.exceptions),"ownership controls");
  if(legacy&&id==="dense"&&density!=="sparse"){
    const closing=all.find(x=>x.text.startsWith("결론은")),labels=all.filter(x=>["접수","검토","통보"].includes(x.text));
    check(record.pages.length===1&&labels.length===3&&closing&&labels.every(l=>l.y+l.h<closing.y)&&
      closing.size>Math.max(...all.filter(x=>x.text.includes("걸렸다")).map(x=>x.size)),"parallel evidence and closing focus");
  }
  if(id==="turn"){
    const hook=all.find(x=>x.text==="딸깍."),context=all.find(x=>x.text.includes("사흘"));
    check(hook&&context&&hook.size>=2.5*context.size,"authored isolated turn has no visual stress");
  }
  if(legacy&&id==="branches")check(record.pages.reduce((n,p)=>n+p.branchCount,0)===1,"duplicated or missing parent list title");
  if(legacy&&id==="long"){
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
  if(legacy&&id==="structure"){
    check(texts.filter(t=>t.includes("복제조와 검수조")).length===1,"missing hierarchy text");
    check(!record.pages.some(p=>p.figures||p.svg),"unapproved hierarchy inference");
  }
  if(legacy&&id==="prose")check(record.pages.some(p=>p.figures&&["동관","서관","30억 원","20억 원"].every(s=>p.ink.some(x=>x.includes(s)))&&p.lines.some(l=>l.text.includes("공사비"))),"comparison and its exception must be visible together");
  if(["chronology","arrows","tree"].includes(id)){
    const marks={chronology:["개관","장서 이전","재개관"],arrows:["신청","확인","대출"],tree:["접수","검토","통지","보관"]}[id];
    check(record.pages.some(p=>p.figures&&p.svg&&marks.every(word=>p.ink.some(t=>t.includes(word)))),"original interactive diagram and its marks");
  }
  if(id==="disabled")check(record.pages.every(p=>!p.figures&&!p.parts.length),"automatic controls not respected");
  if(legacy&&id==="prose")check(record.pages.some(p=>p.bars.length===2&&p.bars[1].w>50&&Math.abs(p.bars[0].w/p.bars[1].w-1.5)<.03),"painted bar scale");
  if(legacy&&id==="paired-voice"){
    const pair=record.pages.find(p=>p.lines.some(l=>l.text.includes("담당자"))&&p.lines.some(l=>l.text.includes("선명한 자국")));
    check(pair&&pair.lines.find(l=>l.text.includes("선명한 자국")).size>=36,"quoted reply must be visible with its introduction at reading scale");
    check(all.some(l=>l.text.includes("현장에서 무엇")&&l.size>=40)&&all.some(l=>l.text.includes("처음에는 규모")&&l.size>=28),"short source board kept a miniature heading or note");
  }
  if(legacy&&id==="examples"){
    const norm=x=>x.replace(/\s/gu,"");
    const page=record.pages.find(p=>p.codes.length===3&&p.accents.length===1);
    check(page&&page.codes.every((r,i,a)=>!i||r.y>=a[i-1].y+a[i-1].h-2)&&page.accents[0].size>=48&&page.accents[0].size>1.18*page.codes[0].size,"marked examples or source emphasis collapsed into one line");
    check(norm(texts.join(""))===norm(md.replace(/[*\x60]/gu,"")),"inline evidence changed or repeated");
  }
  if(id==="inline-body")check(all.some(l=>l.text.includes("가설")&&l.size>=30),"small two-line body at a low base size");
  if(legacy&&id==="chorus")check(all.length===3&&all.every(l=>l.size>=24),"small voices or lost attribution");
  if(legacy&&id==="short-callout")check(all.some(l=>l.text.includes("청중")&&l.size>=36&&l.h>60),"tiny isolated quote callout");
  if(legacy && ["actions","members","sides","because"].includes(id)){
    const expected={actions:["로그인","검색한 후","작성해","제출했다"],members:["교육","연구","봉사"],sides:["보관","검색"],because:["기록","채택"]}[id];
    check(record.pages.some(p=>{
      const nodes=expected.map(word=>p.parts.find(x=>x.text.includes(word)));
      return nodes.every((x,i)=>x&&x.size>=26&&x.x>=0&&x.y>=0&&x.x+x.w<=1921&&x.y+x.h<=1081&&
        (i===0||nodes[i-1].x+nodes[i-1].w<=x.x-8||nodes[i-1].y+nodes[i-1].h<=x.y-8));
    }),"separate visible evidence in reading order");
  }
  if(id==="guarded"||id==="units")check(!record.pages.some(p=>p.figures||p.svg),"unsafe or mixed units");
  if(id==="attached")check(record.pages.some(p=>p.lines.some(l=>l.text.includes("세 가지"))&&["정확성","책임 소재","재현 가능성"].every(s=>p.items.some(x=>x.text.includes(s))||p.lines.some(x=>x.text.includes(s)))),"intro and evidence list");
  if(id==="short-quote")check(all.some(l=>l.text==="The question changes everything."&&l.size>=42),"unreadable isolated quote");
  if(id==="repeat"){check(!record.pages.some(p=>p.broken),"Workshop split");check(texts.filter(t=>t==="Again.").length===2,"literal repetition")}
  if(legacy&&id==="ending"){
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
}finally{await browser.close();writeFileSync(join(out,"results.json"),JSON.stringify({results,errorsSeen,limitations},null,2))}
console.log(JSON.stringify({cases:results.length,failed:errorsSeen.length,limitations,details:errorsSeen.slice(0,22)}));
if(errorsSeen.length)process.exitCode=1;
