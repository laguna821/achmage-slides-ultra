import assert from "node:assert/strict";
import {build} from "esbuild";
import {after,test} from "node:test";
const bundle=await build({
  stdin:{resolveDir:process.cwd(),contents:`
    export {DEFAULT_SETTINGS} from "./src/settingsDefaults";
    export {parseNote} from "./src/v2/source";
    export {prepare} from "./studies/document/projection";
    export {readingLedger} from "./studies/reading/intent";
    export {closeLanguage,tagPassages} from "./src/v4/language";
    export {collect} from "./src/v6/materials/collect";
    export {interpret} from "./studies/document/claims";
    export {license} from "./studies/reading/claim";
  `},
  plugins:[{name:"offline",setup(b){
    b.onResolve({filter:/^obsidian$/},({path})=>({path,namespace:"offline"}));
    b.onLoad({filter:/.*/,namespace:"offline"},()=>({contents:
      "export class PluginSettingTab{};export class Setting{};export class TFile{};export class Notice{};"+
      "export const normalizePath=x=>x;export function requestUrl(){throw Error('network')}"
    }));
  }}],
  platform:"node",format:"esm",target:"es2022",bundle:true,write:false,
  footer:{js:"//# sourceURL=relation-tests.js"},
});
const {DEFAULT_SETTINGS,parseNote,prepare,readingLedger,closeLanguage,tagPassages,collect,interpret,license}=
  await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
after(()=>closeLanguage());
const settings={...DEFAULT_SETTINGS,layoutEngine:"semantic",semanticSelection:"combined",cacheLayouts:false,externalImages:false};
async function approvals(raw){
  const groups=await parseNote(raw,{},settings);
  await prepare(groups,raw,settings);
  return groups.flatMap(g=>readingLedger(g).report(0,g.blocks.length)).filter(t=>t.authorization==="licensed");
}
const examples=[
  ["In the same period, the fee for the short trip was £45, compared with £60 for the long trip.",["short trip","long trip"],["45","60"],"£"],
  ["주별 평균 대기 시간은 일반형 12분, 단축형 8분, 간편형 5분 순으로 나타났다.",["일반형","단축형","간편형"],["12","8","5"],"분"],
  ["당일 이용자 수는 지점별로 다음과 같다.\n\n- 청솔점: 124명\n- 한빛점: 93명",["청솔점","한빛점"],["124","93"],"명"],
  ["The cost was lowest in the green shed at £50, followed by the red hall at £62.",["green shed","red hall"],["50","62"],"£"],
  ["The team using carts took 16 minutes per load, against 23 minutes per load for the team using boxes.",["team using carts","team using boxes"],["16","23"],"minutes per load"],
  ["We counted 11 errors per thousand lines on desktop and 14 per thousand on mobile.",["desktop","mobile"],["11","14"],"errors per thousand lines"],
  ["The survey ranked the gates by average queue length on weekdays. The square had 14 people waiting, the tower 11 and the arch 7.",["square","tower","arch"],["14","11","7"],"people"],
  ["Average amounts at the eastern desk and the western desk were 18 kg and 22 kg respectively.",["eastern desk","western desk"],["18","22"],"kg"],
  ["For each division, the mean processing time was 42 minutes for the first team and 38 for the second team.",["first team","second team"],["42","38"],"minutes"],
  ["지점별 월평균 대기 시간은 파랑반이 22분으로 노랑반의 34분보다 짧았다.",["파랑반","노랑반"],["22","34"],"분"],
  ["지점별 평균 온도는 동쪽 지점 24.1도, 서쪽 지점 15.2도였다.",["동쪽 지점","서쪽 지점"],["24.1","15.2"],"도"],
  ["지난달 평균 비용은 재활용 34만 원, 회수 18만 원, 운송 21만 원이었다.",["재활용","회수","운송"],["34","18","21"],"만 원"],
  ["두 팀의 평균 거리는 노란 팀이 16km였다. 초록 팀은 23km로 더 길었다.",["노란 팀","초록 팀"],["16","23"],"km"],
  ["중앙값은 첫 기기에서 6초였다. 두 번째 기기에서는 9초로 늘었다.",["첫 기기","두 번째 기기"],["6","9"],"초"],
  ["측정 시점의 평균 속도는 도심 구간과 해안 구간이 각각 24km/h와 33km/h였다.",["도심 구간","해안 구간"],["24","33"],"km/h"],
  ["이번 달 건수를 지사별로 보면 동부 37건, 중부 34건, 서부 41건이었다.",["동부","중부","서부"],["37","34","41"],"건"],
  ["지역별 건수는 다음과 같다.\n\n- 중앙 250건\n- 외곽 180건\n- 북부 90건",["중앙","외곽","북부"],["250","180","90"],"건"],
  ["The mean duration was shorter for the new line than for the old line, at 19 minutes and 23 minutes respectively.",["new line","old line"],["19","23"],"minutes"],
  ["The average demand was highest at the north yard at 92 kWh, followed by the south yard at 88 kWh and the west yard at 75 kWh.",["north yard","south yard","west yard"],["92","88","75"],"kWh"],
  ["The lab compared the weight of material from each workshop. Maple supplied 37 kg, Pine 30 kg and Elm 22 kg.",["Maple","Pine","Elm"],["37","30","22"],"kg"],
  ["The review compared the total hours by location. Red Hill logged 72 hours, Upper Field 65 and Low Field 51.",["Red Hill","Upper Field","Low Field"],["72","65","51"],"hours"],
  ["The cost was £55 for the express service and £38 for the local service.",["express service","local service"],["55","38"],"£"],
  ["For the same week, the rate was 14% on mobile versus 8% online.",["mobile","online"],["14","8"],"%"],
  ["The error rate was highest in the eastern district at 9%. The corresponding figures were 7% in the city and 6% in the west.",["eastern district","city","west"],["9","7","6"],"%"],
  ["We compared the weight collected by each team.\n\nThe north team collected 31 kg. The west team collected 26 kg. The south team collected 15 kg.",["north team","west team","south team"],["31","26","15"],"kg"],
  ["The mean number of visits to each branch was as follows.\n\n- Upper branch — 216 visits\n- Lower branch — 166 visits",["Upper branch","Lower branch"],["216","166"],"visits"],
  ["The small unit took 21 minutes per batch, against 17 minutes per batch for the large unit.",["small unit","large unit"],["21","17"],"minutes"],
  ["The average cost was £18 for the first team versus £18 for the other team.",["first team","other team"],["18","18"],"£"],
];
const controls=[
  "The team using carts took 16 minutes per load, against 23 minutes per hour for the team using boxes.",
  "The weight was 18 kg for each team and 31 kg in total.",
  "A draft projected the weight as 19 kg for North and 16 kg for South.",
  "We counted 11 errors per thousand lines on desktop and 14 per hundred on mobile.",
  "We counted 11 errors per thousand lines on desktop and 14 per thousand words on mobile.",
  "We counted 11 errors per thousand lines on desktop and 14 repairs per thousand on mobile.",
  "The new group logged 17 minutes per day and the old group logged 12 minutes per week.",
  "The first team might have recorded 19 kg. The second team recorded 13 kg.",
  "The mean latency was 14 minutes for the north team and 16 minutes for the south team, excluding delays.",
  "The duration was 12 kg for the red car versus 9 kg for the blue car.",
  "The average rate was 19% for the entire pool in spring and 16% for the entire pool in autumn.",
  "The average duration was 11 minutes for the first trial and 14 minutes for the second trial. These were only estimates.",
  "If the claim is approved, the duration was 19 hours for the eastern division versus 16 hours for the western division.",
  "현장 측정 결과 평균 비용은 재활용 34만 원, 회수 18만 원이었다. 두 수치는 실제값이 아닌 가정이다.",
  "동쪽과 서쪽이 각각 6분과 8분이라고 주장했다.",
  "가구별 방문 건수는 동부 15건, 서부 6건이었다. 집계 기간이 달라 비교할 수 없다.",
  "기대 수익은 북부 83만 원, 남부 56만 원이었다.",
  "평균 비용은 북부 83만 원, 남부 56만 원이라는 의견이었다.",
  "지난달 평균 비용은 북부 83만 원, 지난주 남부 56만 원이었다.",
  "강사는 평균 비용은 북부 83만 원, 남부 56만 원이었다고 설명했다.",
  "이 수치는 실적이 아닌 예시다. 평균 비용은 북부 83만 원, 남부 56만 원이었다.",
  "중앙값은 첫 기기에서 6초였다. 다른 기기에서는 9초였다고 했다.",
  "지역별 건수는 다음과 같다.\n\n- 중앙 250건\n- 외곽 180건\n  - 그중 30건\n- 북부 90건",
  "The mean duration was shorter for the new line than for the old line, at 19 minutes and 23 seconds respectively.",
  "The mean duration was shorter for the new line than for the old line, at 19, 21 and 23 minutes respectively.",
  "The average cost was £18 for the first team versus $18 for the other team.",
  "The total was 16 kg for the first team or 19 kg for the other team.",
  "The average cost was £18 per hour for the first team versus £18 per day for the other team.",
  "The small unit took 21 minutes per batch, against 17 minutes per item for the large unit.",
  "The small unit took 21 minutes, against over 17 minutes for the large unit.",
  "The lab compared the mass of the samples. Maple supplied 37 kg, Pine 30 litres and Elm 22 kg.",
  "The lab compared the mass of the samples. Maple supplied 37 kg, Pine rejected 30 kg and Elm 22 kg.",
  "The lab compared the mass of the samples. Maple supplied 37 kg, Pine 30 and Elm 22 kg per batch.",
  "The price went from £32 to £47, a change of £15.",
  "The north team collected 31 kg in May. The west team collected 26 kg in July.",
  "The north team collected 31 kg. The west team rejected 26 kg.",
  "The north team collected 31 kg. The west team could collect 26 kg.",
  "The previous quarter saw 90 arrivals, including 42 first visits.",
  "The process starts at 8 hours and ends at 12 hours.",
  "The average cost was £18 for the first team versus £18 for the same team.",
  "The lab compared examples.\n\n- Alpha 9 kg\n- Beta 5 kg\n- A record is missing",
  "The mean number of visits to each branch was as follows.\n\n- Upper branch — 216 visits\n- Lower branch — 166 people",
  "The weight was 19 kg for North and 16 kg for South before calibration.",
  "The weight was 19 kg for North and 16 kg for South, according to a vendor.",
  "‘The weight was 19 kg for North and 16 kg for South,’ said the vendor.",
  "두 팀의 평균 거리는 노란 팀이 16km였다. 초록 팀은 23분으로 더 길었다.",
  "지역별 건수는 다음과 같다.\n\n- 중앙 250건\n- 외곽 180명\n- 북부 90건",
  "이번 달 건수를 지사별로 보면 동부 37건, 중부 약 34건, 서부 41건이었다.",
  "측정 시점의 평균 속도는 도심 구간과 해안 구간이 각각 24km/h와 33km였다.",
  "지난달 평균 비용은 재활용 34만 원, 회수 18억 원, 운송 21만 원이었다.",
  "평균 시간은 오전반이 11분이었다. 오후반은 지난달 16분이었다.",
  "총 신청 인원은 43명으로, 이 가운데 16명은 재신청자였다.",
  "담당자는 “평균 비용은 실내 18만 원, 야외 26만 원이었다”고 말했다.",
  "집계 기간은 동부가 4월 3일, 서부가 6월 8일이었다.",
];
for (const prefix of ["Suppose ", "Forecast: ", "The vendor said ", "According to the pilot, ", "As an example, ", "If approved, ", "It is estimated that ", "The projection suggests ", "If funded, ", "The rough target is "])
  controls.push(prefix+"the weight was 19 kg for North and 16 kg for South.");
for(const prefix of ["예상 ", "가령 ", "조건부 ", "예시로 ", "예측한 ", "협회에 따르면 ", "전망치인 "])
  controls.push(prefix+"지난달 평균 비용은 재활용 34만 원, 회수 18만 원, 운송 21만 원이었다.");
for(const prefix of ["This is only a forecast.", "These are target figures.", "They are not actual data.",
    "Each source covers a different period.", "The auditor reported:", "The following are examples.",
    "For illustration only.", "The two counts are not comparable.", "These are hypothetical estimates."]){
  controls.push(prefix+" The weight was 19 kg for North and 16 kg for South.");
  controls.push(prefix+" North logged 19 hours, South logged 16 hours.");
}
for(const prefix of ["전문가는 다음과 같이 말했다.", "아직 확정되지 않은 시나리오다.", "다음 수치는 계획 중인 값이다.",
    "단위와 기간이 다르다.", "다음은 모의 수치다.", "관측값이 아니다."])
  controls.push(prefix+" 평균 시간은 노란 팀 6분, 초록 팀 8분이었다.");
for (const [source,labels,numbers,unit] of examples) test("addresses for "+source,async()=>{
  const md="## Measurements\n\n"+source,rows=await approvals(md);
  assert.equal(rows.length,1);
  const text=ref=>ref&&md.slice(ref[1],ref[2]);
  assert.deepEqual(rows[0].bindings.map(b=>text(b.axis)),labels);
  assert.deepEqual(rows[0].bindings.map(b=>text(b.value)),numbers);
  assert.ok(rows[0].bindings.every(b=>text(b.unit)?.startsWith(unit)));
  assert.ok(rows[0].bindings.every(b=>text(b.field)));
});
test("permuting or repeating candidate paths cannot change the licensed source or fabricate evidence", async()=>{
  for (const [source] of examples.filter(([s])=>/respectively|각각|평균 비용은|per thousand|as follows/u.test(s))){
    const md="## Measurements\n\n"+source,doc=await collect(md,tagPassages,true);
    const accepted=opts=>{
      const {traces,certificates}=interpret(md,doc,opts);
      return traces.map(t=>license(md,t,doc,certificates)).filter(x=>x.ok)
        .map(x=>x.representationId).sort();
    };
    const expected=accepted({});
    assert.equal(expected.length,1,source);
    assert.deepEqual(accepted({rotate:1,duplicate:true}),expected);
    assert.equal(accepted({limit:1}).length,0,source);
  }
});
test("alternatives, scopes, changed dimensions and attributed claims stay unlicensed",async()=>{
  const failures=[];
  for (const source of controls) {
    const rows=await approvals("## Measurements\n\n"+source);
    if(rows.length)failures.push(source);
  }
  assert.deepEqual(failures,[]);
});

const caseText="The average cost was £18 for the first team versus £18 for the other team.";
const koText="지난달 평균 비용은 재활용 34만 원, 회수 18만 원, 운송 21만 원이었다.";
for(const [base,withdrawals,other] of [
  [caseText,["Do not compare these figures.","These values are wrong.","The figures should not be compared.",
    "Disregard these amounts.","Those numbers were withdrawn."],"Do not compare the unrelated proposals."],
  [koText,["두 수치를 비교하지 마세요.","이 값은 틀렸다.","이 수치는 잘못된 값이다.",
    "위 금액의 비교를 금지한다.","이 수치를 철회한다."],"다른 제안은 비교하지 마세요."],
])test("comparison vetoes refer to their own adjacent figures in "+base,async()=>{
  const failures=[];
  for(const suffix of withdrawals)for(const gap of [" ","\n\n"]){
    if((await approvals("## Review\n\n"+base+gap+suffix)).length)failures.push(suffix);
  }
  assert.deepEqual(failures,[]);
  assert.equal((await approvals("## Review\n\n"+base+" "+other)).length,1);
  assert.equal((await approvals("## Review\n\n"+base+"\n\n## Separate\n\n"+withdrawals[0])).length,1);
});

for(const [source,condition,count] of [
  ["The rate per patient was highest in the eastern district at 9%. The corresponding figures were 7% in the city and 6% in the west.","per patient",3],
  ["The cost per patient was lower for the new line than for the old line, at £19 and £23 respectively.","per patient",2],
  ["환자당 평균 비용은 재활용 34만 원, 회수 18만 원, 운송 21만 원이었다.","환자당",3],
])test("every member witnesses the common denominator in "+source,async()=>{
  const raw="## Review\n\n"+source,rows=await approvals(raw);
  assert.equal(rows.length,1);
  const from=raw.indexOf(condition);
  assert.deepEqual(rows[0].bindings.map(b=>b.condition?.slice(1)),Array.from({length:count},()=>[from,from+condition.length]));
});

const directional=[
  ["The mean duration was shorter for the new line than for the old line, at 19 minutes and 23 minutes respectively.","19","29"],
  ["The mean duration was longer for the new line than for the old line, at 29 minutes and 23 minutes respectively.","29","19"],
  ["The cost per patient was lower for the new line than for the old line, at £19 and £23 respectively.","19","23"],
  ["The error rate was highest in the eastern district at 9%. The corresponding figures were 7% in the city and 6% in the west.","9%","2%"],
  ["The average demand was lowest at the north yard at 52 kWh, followed by the south yard at 88 kWh and the west yard at 75 kWh.","52","93"],
  ["지점별 월평균 대기 시간은 파랑반이 22분으로 노랑반의 34분보다 짧았다.","22","42"],
  ["두 팀의 평균 거리는 노란 팀이 16km였다. 초록 팀은 23km로 더 길었다.","23","13"],
  ["지난달 평균 비용은 재활용 34만 원, 회수 18만 원, 운송 21만 원으로 재활용이 가장 높았다.","34","14"],
];
for(const [source,value,inconsistent] of directional)test("direction agrees with every cited value in "+source,async()=>{
  const raw="## Review\n\n"+source;
  assert.equal((await approvals(raw)).length,1);
  assert.equal((await approvals(raw.replace(value,inconsistent))).length,0);
});

for(const [heading,inner,source] of [
  ["Forecast","Measurements","The cost was £55 for the express service and £38 for the local service."],
  ["예측치","지역별 측정",koText],
])test("ancestor veto survives nested headings and expires at its sibling in "+heading,async()=>{
  const raw="## "+heading+"\n\n### "+inner+"\n\n"+source;
  assert.equal((await approvals(raw)).length,0);
  const completed=raw+"\n\n## Confirmed\n\n### "+inner+"\n\n"+source;
  const rows=await approvals(completed);
  assert.equal(rows.length,1);
  assert.ok(rows[0].source[0]>raw.length);
});
for(const [source,inconsistent] of [
  ["The average speed was 22 km/h for the blue car and 13 km/h for the green car.","The average speed was 22 kg for the blue car and 13 kg for the green car."],
  ["지난달 평균 온도는 동쪽 34도, 서쪽 18도, 남쪽 21도였다.","지난달 평균 온도는 동쪽 34명, 서쪽 18명, 남쪽 21명이었다."],
])test("an identical wrong unit cannot support the named dimension in "+source,async()=>{
  const raw="## Review\n\n"+source;
  assert.equal((await approvals(raw)).length,1);
  assert.equal((await approvals("## Review\n\n"+inconsistent)).length,0);
});
test("a following repudiation of authenticity or a shared currency blocks the earlier comparison",async()=>{
  for(const [source,withdrawal] of [
    ["The mean demand was highest at the north yard at 92 kWh, followed by the south yard at 88 kWh and the west yard at 75 kWh.","These are fabricated numbers."],
    ["The mean cost was £18 for the first team versus £18 for the other team.","The two values use different currencies."],
    [koText,"이 수치는 조작된 숫자다."],[koText,"두 값에 사용된 통화가 서로 다르다."],
  ]){
    const raw="## Review\n\n"+source;
    assert.equal((await approvals(raw)).length,1);
    assert.equal((await approvals(raw+" "+withdrawal)).length,0,withdrawal);
  }
});
test("a new temporal denominator cannot overwrite the shared cohort in the lead",async()=>{
  const raw="## Review\n\nThe error rate per admission was highest in the eastern district at 9%. The corresponding figures were 7% a day in the city and 6% a day in the west.";
  assert.equal((await approvals(raw)).length,0);
});
