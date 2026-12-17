import assert from "node:assert/strict";
import {test} from "node:test";
import {build} from "esbuild";

const bundle=await build({
  stdin:{contents:[
    'export * from "./studies/reading/intent"',
    'export {license} from "./studies/reading/claim"',
    'export * from "./studies/reading/slide-intent"',
  ].join("\n"),resolveDir:process.cwd()},
  bundle:true,platform:"node",write:false,format:"esm",target:"es2022",
  footer:{js:"//# sourceURL=slide-intent-test.js"},
});
const api=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const series=[
  {label:"서울",values:[84,105,133]},
  {label:"부산",values:[121,104,89]},
  {label:"대전",values:[70,102,94]},
  {label:"제주",values:[65,81,115]},
];

test("changing the requested intervals changes the entire answer set",()=>{
  for(const [title,mode,labels] of [
    ["지역별 신청 추이","neutral",["서울","부산","대전","제주"]],
    ["두 구간 모두 감소한 지역은 어디인가","all",["부산"]],
    ["마지막 달에 감소한 지역은 어디인가","last",["부산","대전"]],
    ["Which groups declined in both intervals?","all",["부산"]],
    ["Which groups decreased in the final month?","last",["부산","대전"]],
    ["Which series rose every period?","all",["서울","제주"]],
    ["마지막 구간에 늘어난 집단은?","last",["서울","제주"]],
  ])assert.deepEqual(api.trendFocus(title,series),{mode,labels},title);
});

test("non-strict, contradictory, conditional and ungrounded tasks have no winner",()=>{
  for(const title of [
    "Which groups did not decline in the last month?",
    "Which groups may decline in the last month?",
    "마지막 달에 감소하지 않은 지역은?", "두 구간 모두 오르거나 하락한 지역",
    "If adjusted, which series declined in both intervals?",
    "마지막 달에 10% 이상 감소한 그룹은?", "Which groups declined most in the last month?",
    "최근 두 달 모두 감소한 지역은?", "감소한 지역은 어디인가?", "지난달 대비 3월, 4월 모두 감소한 집단",
  ])assert.deepEqual(api.trendFocus(title,series),{mode:"unknown",labels:[]},title);
});

test("interval count, ties, absent points, repeated names and row order cannot invent a trend",()=>{
  const task="Which series fell in both intervals?";
  for(const values of [[0,0,-1],[0,1,-1],[0,-1,-1]])
    assert.deepEqual(api.trendFocus(task,[{label:"X",values}]),{mode:"all",labels:[]});
  assert.deepEqual(api.trendFocus(task,[{label:"X",values:[2,0,-1]}]),{mode:"all",labels:["X"]});
  assert.deepEqual(api.trendFocus("Which series fell in the last period?",[...series].reverse()),
    {mode:"last",labels:["대전","부산"]});
  for(const sample of [[],[...series,series[0]],[{label:"x",values:[3,2]}],[{label:"y",values:[5,4,3,2]}],
    [...series,{label:"new",values:[5,4]}],[{label:"x",values:[5,NaN,3]}]])
    assert.deepEqual(api.trendFocus(task,sample),{mode:"unknown",labels:[]});
});

test("a month is not interchangeable with a year or a gap in the calendar",()=>{
  const question="Which regions fell in the last month?";
  assert.deepEqual(api.trendFocus(question,series,["2025-12","2026-01","2026-02"]),{mode:"last",labels:["부산","대전"]});
  for(const periods of [["2024","2025","2026"],["2025-12","2026-01","2026-03"],["2025-12","2026-02","2026-01"]])
    assert.deepEqual(api.trendFocus(question,series,periods),{mode:"unknown",labels:[]});
  assert.deepEqual(api.trendFocus("Which groups decreased in both intervals?",series,["2024","2025","2027"]),
    {mode:"all",labels:["부산"]});
});

const pairs=[{label:"North",before:100,after:120},{label:"East",before:1,after:4},{label:"West",before:42,after:10}];
test("before and after absolute differences retain direction, ties and unknown denominators",()=>{
  for(const [question,mode,labels] of [
    ["전후 비교에서 가장 크게 증가한 항목은 무엇인가","increase",["North"]],
    ["Which category had the largest increase from before to after?","increase",["North"]],
    ["전후 최대 감소 항목","decrease",["West"]],
    ["Before and after comparison","neutral",["North","East","West"]],
    ["Which category had the largest percentage increase from before to after?","unknown",[]],
    ["전후 가장 크게 감소하지 않은 항목","unknown",[]],
    ["Before and after, East had the largest increase.","unknown",[]],
    ["전후 비교에서 East가 가장 크게 증가했다.","unknown",[]],
  ])assert.deepEqual(api.pairedFocus(question,pairs),{mode,labels});
  assert.deepEqual(api.pairedFocus("전후 최대 증가 항목",[...pairs,{label:"South",before:0,after:20}]),
    {mode:"increase",labels:["North","South"]});
});

const flow=(text,tag="p")=>({kind:"flow",html:"<"+tag+">"+text+"</"+tag+">"});
const group=(name,blocks)=>({heading:name?"<h2>"+name+"</h2>":"",name,blocks});
const longTable=()=>({
  kind:"table",head:["항목","월","신청(명)"],
  rows:series.flatMap(({label,values})=>values.map((value,i)=>[label,"2026-0"+(i+1),String(value)])),
});
const read=(g,start=0,end=g.blocks.length)=>{
  const intent=api.slideIntent(g,start,end);
  assert.ok(intent,"source-level intent must be available");
  return intent;
};

test("native continuations compare only the owned source rows without changing the group",()=>{
 const g=group("Register",[{kind:"list",items:["Oak","Birch","Willow","Pine"],start:null}]);
 const first=api.slideIntent(g,0,1,[{block:0,from:0,to:2}]);
 const second=api.slideIntent(g,0,1,[{block:0,from:2,to:4}]);
 assert.deepEqual(first.peers,["Oak","Birch"]);assert.deepEqual(second.peers,["Willow","Pine"]);
 assert.notEqual(first.key,second.key);assert.equal(read(g).peers.length,4);
 assert.equal(api.slideIntent(g,0,1,[{block:0,from:1,to:5}]).status,"unknown");
});
test("a page of a divided table never recomputes the winner from incomplete rows",()=>{
 const g=group("마지막 달에 감소한 지역은 어디인가",[longTable()]);
 const partial=api.slideIntent(g,0,1,[{block:0,from:0,to:6,columns:[0,1,2]}]);
 assert.equal(partial.status,"unknown");
 assert(partial.reasons.includes("continued-table"));
 assert.deepEqual(partial.primary,read(g).primary);
 assert.equal(api.slideIntent(g,0,1,[{block:0,from:0,to:6,columns:[1,5]}]).status,"unknown");
});
test("a condition after a table needs a proven owner before choosing a focus",()=>{
 const r=read(group("지역별 신청 추이",[longTable(),flow("단, 긴급 접수는 제외한다.")]));
 assert.equal(r.status,"unknown");assert(r.reasons.includes("unattached-qualification"));
});
test("a whole table retains its axis, coordinates and explicit answer obligations",()=>{
  const table=longTable();
  const source=group("지역별 신청 추이",[table]);
  const before=structuredClone(source);
  const neutral=read(source);
  assert.equal(neutral.status,"resolved");
  assert.equal(neutral.purpose,"trend");
  assert.deepEqual(neutral.primary,[]);
  assert.deepEqual(neutral.peers,["서울","부산","대전","제주"]);
  assert.deepEqual(source,before);
  const all=read(group("두 구간 모두 감소한 지역은 어디인가",[table]));
  const last=read(group("마지막 달에 감소한 지역은 어디인가",[table]));
  assert.equal(new Set([neutral.key,all.key,last.key]).size,3);
  assert.deepEqual([all.window,last.window,last.direction],["all","last","down"]);
  assert.deepEqual(all.primary,["부산"]);
  assert.deepEqual(last.primary,["부산","대전"]);
  assert.deepEqual(last.forbidden,["서울","제주"]);
  assert.deepEqual(last.task.periods,["2026-02","2026-03"]);
  assert.deepEqual(last.task.rows,[[4,5],[7,8]]);
  assert.equal(last.task.column,2);
  assert.equal(last.task.table,0);
  assert.ok(!last.key.includes("서울"));
  const reversed=read(group("마지막 달에 감소한 지역은 어디인가",[{...table,rows:[...table.rows].reverse()}]));
  assert.deepEqual(reversed.primary,["대전","부산"]);
  assert.deepEqual(reversed.task.rows,[[4,3],[7,6]]);
});

test("time across columns and explicit questions above the table bind to the same operation",()=>{
  const matrix={kind:"table",head:["지역","1월","2월","3월"],rows:series.map(s=>[s.label,...s.values.map(String)])};
  const ask=group("현황",[flow("마지막 달에 감소한 지역은 어디인가?"),matrix]);
  const i=read(ask);
  assert.deepEqual(i.primary,["부산","대전"]);
  assert.deepEqual(i.keep,[1]);
  assert.deepEqual(i.task.periods,["2월","3월"]);
  assert.deepEqual(i.task.columns,[2,3]);
  assert.deepEqual(i.task.rows,[[1,1],[2,2]]);
  assert.deepEqual(read(group("Which groups declined in both intervals?",[matrix])).primary,["부산"]);
});

test("a malformed, qualified or ambiguous source grid must not assign a winner",()=>{
  const question="Which groups declined in both intervals?";
  for(const change of [
    t=>t.rows.pop(),
    t=>t.rows.push(t.rows[1]),
    t=>t.rows[1][2]="20%",
    t=>t.rows[1][2]="90명 미만",
    t=>t.rows[1][2]="",
    t=>t.rows[1][2]="9007199254740993",
    t=>t.head[2]="관리번호",
    t=>{t.head.push("점수");for(const row of t.rows)row.push("13")},
  ]){
    const table=longTable();
    change(table);
    const intent=read(group(question,[table]));
    assert.equal(intent.status,"unknown",JSON.stringify(table));
    assert.deepEqual(intent.primary,[]);
  }
  const protectedIntent=read(group(question,[{...longTable(),tableProtected:true}]));
  assert.equal(protectedIntent.status,"protected");
  assert.deepEqual(protectedIntent.primary,[]);
  const ambiguous=read(group("이번 달 추이",[flow("Which groups declined in both intervals?"),flow("Which rose in the last month?"),longTable()]));
  assert.notEqual(ambiguous.status,"resolved");
  assert.deepEqual(ambiguous.primary,[]);
});

test("before/after tables use one compatible measure and no implicit percentage calculation",()=>{
  const table={kind:"table",head:["사업","이전(명)","실적(명)"],rows:pairs.map(p=>[p.label,String(p.before),String(p.after)])};
  const i=read(group("전후 비교에서 가장 크게 증가한 항목은 무엇인가",[table]));
  assert.deepEqual(i.primary,["North"]);
  assert.deepEqual(i.forbidden,["East","West"]);
  assert.equal(i.purpose,"comparison");
  table.head[2]="실적(건)";
  assert.equal(read(group("전후 최대 증가 항목",[table])).status,"unknown");
  assert.equal(read(group("업무 목록",[{kind:"table",head:["날짜","행사"],rows:[["1월","등록"],["2월","개선"]]}])).purpose,"lookup");
});

test("same-scope edits, title changes and duplicate occurrences cannot share a stale intent",()=>{
  const g=group("마지막 달에 감소한 지역은 어디인가",[longTable()]);
  const original=read(g);
  assert.deepEqual(read(g),original);
  g.blocks[0].rows[8][2]="105";
  const edited=read(g);
  assert.notEqual(edited.key,original.key);
  assert.deepEqual(edited.primary,["부산"]);
  g.heading="<h2>두 구간 모두 감소한 지역은 어디인가</h2>";
  assert.notEqual(read(g).key,edited.key);
  const copy=flow("결론은 속도를 낮추어야 한다.");
  const owner=group("안전",[copy,structuredClone(copy)]);
  const a=read(owner,0,1),b=read(owner,1,2);
  assert.notEqual(a.key,b.key);
  assert.deepEqual([a.scope.start,a.scope.end,b.scope.start,b.scope.end],[0,1,1,2]);
});

test("one heading cannot collapse independent decisions but an explicit reason reconnects the evidence",()=>{
  const waiting=flow("시범사업 1차 접수에서 처리 10일 중 7일은 심사 대기였다.");
  const waitTable={kind:"table",head:["단계","기간"],rows:[["접수","1일"],["심사 대기","7일"],["통보","2일"]]};
  const scope=flow("단, 긴급 건은 제외했다.");
  const decision=flow("예산 증액을 요청한다.");
  const independent=read(group("사업 현황",[waiting,waitTable,scope,decision]));
  assert.equal(independent.status,"conflict");
  assert.deepEqual(independent.boundaries,[3]);
  assert.deepEqual(independent.keep,[1,2]);
  assert.deepEqual(independent.primary,[]);
  const linked=read(group("사업 현황",[waiting,waitTable,scope,flow("이 대기 시간을 근거로 예산 증액을 요청한다.")]));
  assert.equal(linked.status,"resolved");
  assert.equal(linked.purpose,"decision");
  assert.ok(linked.primary[0].includes("예산 증액"));
  assert.deepEqual(linked.keep,[1,2,3]);
  assert.equal(linked.links[0].to,"단, 긴급 건은 제외했다.");
  assert.deepEqual(linked.boundaries,[]);
  assert.deepEqual(linked.qualifiers,["단, 긴급 건은 제외했다."]);
});

test("heads, conditions and local proof stay on their own side of a split",()=>{
  const g=group("Status",[
    flow("Context"),flow("Costs","h3"),flow("We recommend approving the budget."),
    flow("Only for the pilot cohort."),flow("Facilities","h3"),flow("We request a new room."),
  ]);
  const whole=read(g,1,6);
  assert.equal(whole.status,"conflict");
  assert.deepEqual(whole.boundaries,[4]);
  assert.deepEqual(whole.keep,[2,3,5]);
  const first=read(g,1,4);
  assert.deepEqual(first.primary,["We recommend approving the budget."]);
  assert.deepEqual(first.links,[{from:"We recommend approving the budget.",to:"Only for the pilot cohort."}]);
  assert.equal(first.spans.find(s=>s.block===2).parent,1);
  assert.deepEqual(read(g,4,6).primary,["We request a new room."]);
  assert.equal(read(g,3,4).status,"unknown");
});

test("an authored contrast groups opposed recommendations without granting either priority",()=>{
  for(const [title,left,right] of [
    ["찬반 비교","노선을 연장해야 한다.","노선을 폐지해야 한다."],
    ["Options","We should build a bridge.","By contrast, we should expand the ferry."],
  ]){
    const i=read(group(title,[flow(left),flow(right)]));
    assert.equal(i.purpose,"contrast");
    assert.equal(i.status,"resolved");
    assert.deepEqual(i.primary,[]);
    assert.deepEqual(i.peers,[left,right]);
    assert.deepEqual(i.keep,[1]);
    assert.deepEqual(i.boundaries,[]);
  }
  const unrelated=read(group("사업 현황",[flow("예산 증액을 승인해야 한다."),flow("개관 일정을 보고한다.")]));
  assert.deepEqual(unrelated.boundaries,[1]);
});

test("quotation, example, definition, procedure, cover and image retain the author's role",()=>{
  const box=read(group("Opinions",[flow("We should close the gallery. — Visitor","blockquote")]));
  assert.equal(box.purpose,"quotation");
  assert.deepEqual(box.primary,[]);
  assert.equal(box.spans.find(s=>s.block===0).voice,"quotation");
  assert.equal(read(group("Reporting",[flow("The reviewer said, “We should stop.”")])).purpose,"quotation");
  const definition=read(group("용어",[flow("정의: 표본은 모집단의 일부다."),flow("예를 들어, 조사한 34명이 표본이다.")]));
  assert.equal(definition.purpose,"definition");
  assert.deepEqual(definition.keep,[1]);
  assert.deepEqual(definition.primary,["정의: 표본은 모집단의 일부다."]);
  assert.deepEqual(definition.evidence,["예를 들어, 조사한 34명이 표본이다."]);
  assert.equal(read(group("Tasks",[{kind:"list",start:1,items:["Open it","File it"]}])).purpose,"sequence");
  assert.equal(read(group("Topics",[{kind:"list",start:null,items:["Dogs","Cats"]}])).purpose,"lookup");
  assert.equal(read({...group("고객 조사",[]),cover:true}).purpose,"cover");
  assert.equal(read(group("Next chapter",[])).purpose,"transition");
  assert.equal(read(group("Photograph",[{kind:"flow",html:'<img alt="landscape">',media:[{}]}])).status,"unknown");
  assert.equal(read(group("Process",[{kind:"code",lang:"mermaid",text:"A-->B"}])).status,"protected");
});

test("unasserted, negative and hypothetical decisions are not asserted as author actions",()=>{
  for(const sentence of ["We do not request funding.","The team might request funding.","예산을 요청하지 않는다.",
    "예산을 요청할 가능성이 있다.","If staffing improves, we may approve expansion."]){
    const intent=read(group("Discussion",[flow(sentence)]));
    assert.deepEqual(intent.primary,[],sentence);
    assert.notEqual(intent.purpose,"decision",sentence);
  }
  const request=flow("재조사를 요청한다.");
  const guarded=read(group("기록",[request,{...flow("다만 섬 지역은 제외한다."),restricted:true}]));
  assert.equal(guarded.status,"protected");
  assert.deepEqual(guarded.keep,[1]);
});

function bindings(){
  const raw="Attendance: North 12 people, South 15 people.";
  const ref=(token,start=0)=>{
    const at=raw.indexOf(token,start);
    assert.ok(at>=0);
    return {owner:0,start:at,end:at+token.length,text:token};
  };
  const doc={blocks:[{kind:"paragraph",start:0,end:raw.length,scope:"body",issues:[],atoms:[]}]};
  const field=ref("Attendance");
  const rows=[["North","12"],["South","15"]].map(([name,number])=>{
    const value=ref(number);
    return {field,axis:ref(name),value,unit:ref("people",value.end),candidates:[{role:"field",ref:field,via:"syntax"}],domain:[]};
  });
  const trace={kind:"prose",scope:"body",status:"confirmed",start:0,end:raw.length,rows,reasons:[],
    shared:[{role:"field",donor:field,receivers:[0,1]}]};
  return {raw,doc,trace};
}

test("a borrowed label needs a unique donor at the original address and an actual receiving row",()=>{
  const {raw,doc,trace}=bindings();
  assert.equal(api.license(raw,trace,doc,[]).ok,true);
  for(const tamper of [
    x=>x.rows[1].candidates.push({role:"field",ref:x.rows[1].axis,via:"context"}),
    x=>x.shared[0].donor=x.rows[0].axis,
    x=>x.shared[0].receivers.push(2),
    x=>x.rows[1].condition=x.rows[0].axis,
  ]){
    const changed=structuredClone(trace);
    tamper(changed);
    assert.equal(api.license(raw,changed,doc,[]).ok,false);
  }
});

test("refused interpretations survive approval of a distinct reading without disclosing source text",()=>{
  const {raw,doc,trace}=bindings();
  const accepted=api.license(raw,trace,doc,[]);
  const held=structuredClone(trace);
  held.status="suggested";
  held.reasons=["ambiguous-field"];
  delete held.rows[1].field;
  const examine=order=>{
    const g={blocks:[flow(raw)],structure50:{charts:[]}};
    for(const t of order){
      const row=api.recordReading(g,0,0,t);
      api.settle(row,t===trace?accepted:undefined,"unresolved-binding");
    }
    return api.readingLedger(g).report(0,0)[0];
  };
  const a=examine([trace,held]),b=examine([held,trace]);
  assert.deepEqual(a,b);
  assert.equal(a.authorization,"licensed");
  assert.equal(a.alternatives?.length,2);
  assert.ok(a.alternatives.some(x=>x.authorization==="refused"&&x.missing.includes("field")));
  assert.deepEqual(a.bindings[0].value,[0,18,20]);
  assert.deepEqual(a.bindings[1].field,[0,0,10]);
  assert.ok(!JSON.stringify(a).includes("Attendance"));
  const row=api.recordReading({structure50:{charts:[]}},0,0,trace);
  api.settle(row,{...accepted,scope:"quote"},"speaker-change");
  assert.equal(row.authorization,"refused");
});

test("an unpaired measurement retains its scope, modality and missing roles without promotion",()=>{
  const raw="In 2026 the trial may not reach 12 out of 50.";
  const ref=token=>({owner:0,start:raw.indexOf(token),end:raw.indexOf(token)+token.length,text:token});
  const doc={blocks:[{kind:"paragraph",start:0,end:raw.length,scope:"body",
    atoms:[{...ref("2026"),kind:"time"}],issues:["guarded"]}]};
  const clause={start:0,end:raw.length,scope:"body",owner:0,guards:["protected-syntax"],
    amounts:[{value:ref("12")},{value:ref("50")}],dates:[ref("2026")]};
  const traces=api.retainObservations(raw,doc,[],[clause]);
  assert.equal(traces?.length,1);
  assert.equal(traces[0].status,"incomplete");
  const g={blocks:[flow(raw)],structure50:{charts:[]}};
  const row=api.recordReading(g,0,0,traces[0]);
  assert.deepEqual(row.missing,["axis","field","unit"]);
  assert.deepEqual(row.context.map(x=>x.role),["time","modality","negation","denominator"]);
  assert.equal(row.context.every(x=>x.source[1]>x.source[0]),true);
  assert.equal(api.license(raw,traces[0],doc,[]).ok,false);
  assert.equal(api.retainObservations(raw,doc,traces,[clause]).length,1);
});

test("two independent procedural decisions split unless the author connects the evidence",()=>{
  for(const [title,goal,other,proof] of [
    ["사업 현황","심사 대기 시간을 단축해야 한다.","다음 분기 예산 증액을 승인해야 한다.","근거: 전체 10일 중 대기 시간이 7일이다."],
    ["Program status","We must reduce waiting time.","We must approve the new budget.","Evidence: waiting accounts for 7 of 10 days."],
  ]){
    const separate=read(group(title,[flow(goal),flow(other)]));
    assert.equal(separate.status,"conflict");
    assert.deepEqual(separate.boundaries,[1]);
    const related=read(group(title,[flow(goal),flow(proof)]));
    assert.equal(related.status,"resolved");
    assert.deepEqual(related.keep,[1]);
    assert.deepEqual(related.primary,[goal]);
    assert.deepEqual(related.evidence,[proof]);
  }
});

test("a neutral lookup, quotation and ordered procedure have literal in-area witnesses",()=>{
  const tasks=[{kind:"list",start:1,items:["<strong>Review</strong>","File"]}];
  assert.deepEqual(read(group("Plan",tasks)).peers,["Review","File"]);
  const grid={kind:"table",head:["날짜","행사"],rows:[["1월","등록"],["2월","개선"]]};
  assert.deepEqual(read(group("업무 목록",[grid])).peers,["날짜","행사"]);
  const quote=read(group("Accounts",[flow("We need a break. — Pat","blockquote")]));
  assert.deepEqual(quote.primary,[]);
  assert.deepEqual(quote.peers,["We need a break. — Pat"]);
  const example=read(group("사례",[flow("예시: 오이는 채소다.")]));
  assert.deepEqual(example.peers,["예시: 오이는 채소다."]);
});

test("a named assertion cannot be silently replaced by the answer to an open question",()=>{
  for(const text of ["서울만 마지막 달에 감소했다.","서울은 두 구간 모두 하락했다.","Seoul fell in the last month."]){
    const result=read(group(text,[longTable()]));
    assert.equal(result.status,"unknown");
    assert.deepEqual(result.primary,[]);
    assert.deepEqual(result.forbidden,[]);
  }
  assert.deepEqual(api.trendFocus("Which groups declined in the most recent month?",series),
    {mode:"last",labels:["부산","대전"]});
});

test("siblings keep independent evidence addresses inside one shared lookup",()=>{
  const a="First team recorded 38 days.",b="Second team recorded 17 days.";
  const intent=read(group("Comparison",[flow("One","h3"),flow(a),flow("Two","h3"),flow(b)]));
  assert.deepEqual(intent.links,[{from:"One",to:a},{from:"Two",to:b}]);
  assert.deepEqual(intent.evidence,[a,b]);
});
test("a recommendation must expose the preceding measurement it cites",()=>{
  const fact="처리 10일 중 7일은 심사 대기였다.";
  const goal=read(group("심사 절차",[flow(fact),flow("이를 근거로 예산 증액을 요청한다.")]));
  assert.equal(goal.purpose,"decision");
  assert.deepEqual(goal.evidence,[fact]);
  assert.deepEqual(goal.keep,[1]);
});
