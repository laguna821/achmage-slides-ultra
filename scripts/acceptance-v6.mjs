import assert from "node:assert/strict";
import "./seal-v5.mjs";
import { harness } from "./acceptance-v5-view.mjs";
import { readFileSync } from "node:fs";

const cases = [
  ["나무의 무게는 17 kg이고 돌의 무게는 31 kg이다.", ["나무","돌"],["17 kg","31 kg"]],
  ["동쪽과 서쪽의 유량은 각각 140 L, 110 L였다.", ["동쪽","서쪽"],["140 L","110 L"]],
  ["상행은 40분이 걸렸고 하행은 25분이 걸렸다.", ["상행","하행"],["40분","25분"]],
  ["박물관 → 도서관 → 수목원", ["박물관","도서관","수목원"]],
  ["일정은 답사, 채록, 전시 순서로 진행한다.",["답사","채록","전시"]],
  ["먼저 절단하고 이어서 조립한 뒤 포장한다.",["절단","조립","포장"]],
  ["The weight of Linen and Felt was 32 kg and 18 kg, respectively.",["Linen","Felt"],["32 kg","18 kg"]],
  ["Morning attendance was 53 people, compared with 38 people in the afternoon.",["Morning","afternoon"],["53 people","38 people"]],
  ["North shipped 28 crates and South shipped 15 crates.",["North","South"],["28 crates","15 crates"]],
  ["Receiving → Shelving → Lending",["Receiving","Shelving","Lending"]],
  ["The stages are inspection, polishing and packing, in that order.",["inspection","polishing","packing"]],
  ["First we calibrate, then we expose and finally we scan.",["calibrate","expose","scan"]],
  ...["박물관 → 도서관 → 수목원일까","기록 예시: 접수 → 심사 → 종료","촬영 → 보정 → 게시 순으로 하자는 뜻은 아니다.","비가 오면 답사 → 채록 → 전시가 가능할 수 있다.","오전 18명, 오후 31시간을 비교할 수 없다.","달과 해의 거리가 각각 21 km, 32 km일까?",
  "What if we tried Receiving → Shelving → Lending?","Don't assume Inspect → Polish → Pack.","For example: East → West → North.","If granted, Draft → Review → Publish might work.","The weight for branch A is 25 kg and the height of branch B is 19 m.","Is it true that North shipped 28 crates and South shipped 15 crates?"].map(s=>[s]),
];
const prefix = "## Source 🍀\r\n\r\n";
const {page, browser, errors, requests} = await harness();
try {
 const parse = md=>page.evaluate(async md=>{
   const groups=await parseNote(md,{},{...defaults,externalImages:false});
   return groups.map(g=>({document:g.document,blocks:g.blocks.map(b=>({relations:b.semantics?.relations??[],frames:b.semantics?.frames,source:b.node?.source,readWithNext:b.readWithNext,links:b.links}))}));
 },md);
 const confirmed=g=>g.flatMap(s=>s.blocks.flatMap(b=>b.relations.filter(f=>f.status==="confirmed")));
 const failures=[];
 for(const [i,[line,labels,amounts]] of cases.entries()){
   const fs=confirmed(await parse(prefix+line));
   try {
     assert.deepEqual(fs.map(f=>[f.kind,f.labels,f.observations]),labels?[[amounts?"comparison":"sequence",labels,amounts]]:[]);
   } catch{ failures.push(i+1); }
 }
 console.log("opened development, exact",cases.length-failures.length,"/ 24, misses",failures);
 const fixed=JSON.parse(readFileSync("build/v5/sealed.json","utf8"));
 const key=f=>JSON.stringify([f.kind,f.labels,(f.obs??f.observations??[]).map(x=>x.replace(/\s+/gu,""))]);
 const drift=[];
 for (const [i,r] of fixed.entries()){
   const fs=confirmed(await parse("## Test\n\n"+r.line));
   if(JSON.stringify(fs.map(key).sort())!==JSON.stringify(r.expected.map(key).sort()))drift.push(i);
 }
 console.log("prior 360 exact",fixed.length-drift.length,"drift",drift.slice(0,10));
 assert.deepEqual(drift,[]);
 const md=prefix+"First we calibrate, then we expose and finally we scan.";
 const seq=confirmed(await parse(md))[0];
 assert.equal(seq.subject,"we");
 assert.deepEqual(seq.labels,["calibrate","expose","scan"]);
 assert.deepEqual(seq.proof.labels.map(({start,end})=>md.slice(start,end)),seq.labels);
 assert.equal(md.slice(seq.proof.subject.start,seq.proof.subject.end),"we");
 const actors=confirmed(await parse(prefix+"First Lena opens the file, then Ming checks the rows and finally Luka saves the record."))[0];
 assert.deepEqual(actors.labels,["Lena opens the file","Ming checks the rows","Luka saves the record"]);
 const ko="**북쪽**의 길이는 15 km이고 [남쪽](https://example.org/x) 의 길이는 24 km이다.";
 for(const marker of ["","- ","1. "]){
   const txt=prefix+marker+ko.replace(") 의",")의");
   const f=confirmed(await parse(txt))[0];
   assert.deepEqual(f.labels,["북쪽","남쪽"]);
   assert.deepEqual(f.proof.labels.map(s=>txt.slice(s.start,s.end)),f.labels);
   assert.deepEqual(f.proof.values.map(s=>txt.slice(s.start,s.end)),["15 km","24 km"]);
 }
 for(const tag of ["note","important","warning","custom"]){
   const doc=await parse(prefix+"> [!"+tag+"]\n> "+cases[0][0]);
   assert.equal(confirmed(doc).length,0);
   assert.ok(doc.some(g=>g.blocks.some(b=>b.relations.some(x=>x.status==="suggested"))));
 }
 const initial="## 1. 관측\n\n동관의 예산은 30억 원이고 서관의 예산은 20억 원이다.\n\n";
 const revision="## 2. 정정\n\n1절의 동관 예산 30억 원은 오류다. 동관의 확정 예산은 22억 원이다.";
 assert.equal(confirmed(await parse(initial)).length,1);
 const changed=await parse(initial+revision);
 assert.equal(confirmed(changed).length,0,"retracted value must not remain an automatic chart");
 assert.equal(changed[0].document.links[0].kind,"correction");
 assert.equal(changed[1].document.links[0].target,0);
 assert.equal(confirmed(await parse(initial+revision.replace("1절의 ",""))).length,1,"shared names do not authorize a link");
 const schema=await parse("## A\n\n| ID | Result |\n|---|---|\n| M-12 | Pass |\n| M-13 | Fail |\n\n## B\n\n| ID | Detail |\n|---|---|\n| M-12 | Accepted |\n| M-14 | Pending |");
 assert.equal(schema[0].document.links.filter(a=>a.kind==="identity").length,1);
 assert.ok(schema.every(s=>s.document.schemas.length));
 const uncertain=await parse("## A\n\n| ID | Result |\n|---|---|\n| M-12 | Pass |\n| M-12 | Fail |\n\n## B\n\n| ID | Detail |\n|---|---|\n| M-12 | Accepted |\n");
 assert.equal(uncertain[0].document.links.filter(a=>a.kind==="identity").length,0);
 const shipment="## 1. Shipments\n\n| Area | Shipments |\n| --- | ---: |\n| East | 20 kg |\n| West | 10 kg |\n\n## 2. Review\n\n";
 for(const claim of ["Correction to Section 1: East's new capacity is 20 kg.","Correction to Section 1: Eastborough was 120 kg.","Section 1 lists shipments for East."]){
   const previous=await parse(shipment+claim);
   assert.equal(confirmed(previous).length,1,"distinct or incomplete correction");
   assert.ok(!previous[0].document.links.some(l=>l.kind==="correction"&&l.status==="confirmed"));
 }
 for(const name of ["ID","Postal Code","Identifier","관리번호"])assert.equal(confirmed(await parse("| Key | "+name+" |\n|---|---|\n| Blue | 101 |\n| Red | 102 |")).length,0);
 for(const text of ["Temperature in Seoul was -15 C, compared with 10 C in Busan.","The increase in sales was 25 percent, compared with 15 percent in April."]){
   assert.equal(confirmed(await parse(text)).length,0,"ambiguous role or signed value");
 }
 assert.deepEqual(confirmed(await parse("Visits in June were 12%, compared with 25% in July."))[0]?.labels,["June","July"]);
 assert.deepEqual(confirmed(await parse("First we inspect the next room, then we leave."))[0]?.labels,["inspect the next room","leave"]);
 const change=confirmed(await parse("First Alice starts, then Bob stops."))[0];
 assert.ok(!change?.subject);
 const repeat="The order is order, review and route in sequence.";
 assert.equal(confirmed(await parse(repeat))[0]?.proof.labels[0].start,13);
 for(const lines of ["East: 20 kg, West: 30 kg","- East: 20 kg\n- West: 30 kg","1. **East**: 20 kg\n2. **West**: 30 kg","East: 20 kg\n\nWest: 30 kg"]){
   const facts=confirmed(await parse(prefix+lines));
   assert.deepEqual(facts.map(f=>[f.kind,f.labels,f.observations]),[["comparison",["East","West"],["20 kg","30 kg"]]],"parallel records across Markdown");
 }
 for(const lines of ["- East: 20 kg\n- West: 30 m","- East: 20 kg\n- East: 30 kg","- East: 20 kg\n- [ ] West: 30 kg","- East: 20 kg\n- West: 30 kg\n- Central: pending"]){
   assert.equal(confirmed(await parse(prefix+lines)).length,0,"do not certify partial series");
 }
 // Invariance to position of the shared actor and presence of punctuation.
 for(const actor of ["설계팀","담당자","제작사"]){
   for(const join of [", "," "]){
     const line=actor+(actor==="설계팀"?"은":"는")+" 먼저 도면을 작성하고"+join+"이어서 시안을 검토하고"+join+"마지막으로 시료를 제출한다.";
     const [plan]=confirmed(await parse(prefix+line));
     assert.equal(plan?.subject,actor);
     assert.deepEqual(plan.labels,["도면을 작성","시안을 검토","시료를 제출"]);
     assert.equal(line.slice(plan.proof.subject.start-prefix.length,plan.proof.subject.end-prefix.length),actor);
   }
 }
 for(const line of ["The weight of Oak was 10 kg and the weight of Birch was 23 kg.","The weight of Oak was 10 kg and that of Birch was 23 kg."]){
   const [plan]=confirmed(await parse(prefix+line));
   assert.deepEqual(plan?.labels,["Oak","Birch"]);
   assert.equal(plan.measure,"weight");
   assert.deepEqual(plan.observations,["10 kg","23 kg"]);
 }
 for(const line of ["The weight of Oak was 10 kg and the capacity of Birch was 23 kg.","2022년과 2023년의 기록을 대조했다.","우리는 원본을 먼저 복사하고, 이후 필름을 확인하고, 끝으로 봉투를 봉인한다."]){
   assert.equal(confirmed(await parse(prefix+line)).length,0,"a shared predicate or discontinuous operand is not a closed set");
 }
 // The final assertion may evaluate a reported clause without asserting
 // any of its embedded events. Distinct matrix nouns are deliberately used.
 for(const line of ["2021년에 발굴을, 2022년에 이전을 마쳤다는 주장은 허구다.","2019년에 기록을, 2020년에 제출을 했다는 내용은 사실이다."]){
   const doc=await parse(prefix+line);
   assert.deepEqual(confirmed(doc),[],"a matrix assertion cannot be a timeline label");
   assert.equal(doc[0].blocks[0].relations[0].binding?.state,"scoped");
 }
 const plainTimeline=confirmed(await parse(prefix+"2021년에 인쇄를 시작했고 2022년에 판매를 마쳤다."))[0];
 assert.equal(plainTimeline.kind,"time");
 assert.equal(plainTimeline.binding.state,"bound");
 assert.equal(plainTimeline.binding.rows.length,2);
 const school=await parse("## Finding\n\nThe observed result changed.\n\nHowever, the sample size did not.");
 assert.equal(school[0].document.reading[0].purpose,"contrast");
 assert.equal(school[0].blocks[0].readWithNext,3);
 const ref=await page.evaluate(async md=>{
   const deck=await compose(md,{},{...defaults,externalImages:false,cacheLayouts:false},{});
   const frame=document.createElement("iframe");document.body.append(frame);
   await new Promise(ok=>{frame.onload=ok;frame.srcdoc=deck.html;});
   try{
     const doc=frame.contentDocument,button=doc.querySelector("#evidence-links");
     if(!button||button.hidden)return {shown:false};
     const text=button.textContent;
     button.click();
     const result=doc.querySelector("#evidence-list button");
     const label=result?.textContent;result?.click();
     return {shown:true,text,label,now:doc.querySelector("#count")?.textContent};
   }finally{frame.remove()}
 },initial+revision);
 assert.ok(ref.shown&&ref.label.includes("정정")&&ref.now.startsWith("2 /"),"original position must link to the correction");
 assert.deepEqual(failures,[]);
 assert.deepEqual(requests,[]);assert.deepEqual(errors,[]);
 console.log("v6 semantic path passed");
} finally {await browser.close()}
