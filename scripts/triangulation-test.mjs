import assert from "node:assert/strict";
import {harness} from "./acceptance-v5-view.mjs";
import {build} from "esbuild";
const cases=[
  ["표 3의 4월 농도는 4%와 7%였다.", "### 표 3","관측소","4월 농도","서부","동부"],
  ["Table 3 reports April humidity of 4% and 7%.","### Table 3","Station","April humidity","West","East"]
];
const {page,browser,errors,requests}=await harness();
try{
const run=async (arm,params,changes={})=>await page.evaluate(async ([meaning,params,changes])=>{
 const [line,caption,key,metric,west,east]=params;
 const rows=[[west,"7%","A"],[east,"4%","B"]];
 if(changes.reverse)rows.reverse();
 const tab=caption+"\n\n| "+key+" | "+metric+" | Zone |\n| --- | --- | --- |\n"+rows.map(r=>"| "+r.join(" | ")+" |").join("\n");
 const md="# X\n\n## Y\n\n"+(changes.guard?"> [!note]\n> ":"")+line+"\n\n"+tab+(changes.duplicate?"\n\n"+tab:"");
 const groups=await parseNote(md,{},{...defaults,externalImages:false,__tri6:{meaning,layout:"A"}});
 const bs=groups.flatMap(g=>g.blocks);
 const b=bs.find(b=>b.kind==="flow");
 return {md,facts:b?.semantics.relations.filter(f=>f.status==="confirmed"),trace:b?.semantics.triangulation};
},[arm,params,changes]);
for(const p of cases){
  for(const arm of ["A","B","C"])assert.equal((await run(arm,p)).facts.length,0,arm+" must not infer station names");
  for(const reverse of [false,true]){
    const {facts,trace,md}=await run("D",p,{reverse});
    assert.equal(facts.length,1,"a uniquely named remote table can restore the two owners");
    const f=facts[0]; assert.deepEqual(f.labels,[p[5],p[4]]);
    assert.deepEqual(f.observations,["4%","7%"]);
    assert.deepEqual(f.proof.labels.map(s=>md.slice(s.start,s.end)),f.labels);
    assert.deepEqual(f.proof.values.map(s=>md.slice(s.start,s.end)),f.observations);
    assert.ok(trace.some(t=>t.status==="confirmed"&&t.origins.length>=2&&t.footprint.owners.length===2));
  }
  for(const changes of [{duplicate:true},{guard:true}])assert.equal((await run("D",p,changes)).facts.length,0);
  for(const [from,to] of [["4%","9%"],["4%","4kg"],["4%","7%"]])
    assert.equal((await run("D",[p[0].replace(from,to),...p.slice(1)])).facts.length,0);
  const altered=p.slice();altered[3]="Other metric";
  assert.equal((await run("D",altered)).facts.length,0);
}
for(const claim of ["Table 3a reports flow of 4% and 7%.","Table 3 reports overflow of 4% and 7%."]){
 const r=await run("D",[claim,"### Table 3","Station","flow","West","East"]);
 assert.ok(!r.trace.some(t=>t.status==="confirmed"&&t.readers.includes("discourse")),"partial reference");
}
const roles=[
  ["사서가 먼저 표지를 검토한다. 다음으로 쪽수를 기록한다. 마지막으로 문집을 보관한다.","sequence",["표지를 검토한다","쪽수를 기록한다","문집을 보관한다"],"사서"],
  ["The archivist first checks the cover, then counts the pages, and finally files the book.","sequence",["checks the cover","counts the pages","files the book"],"The archivist"],
  ["The oak and the cedar are members of the grove.","hierarchy",["the grove","The oak","the cedar"]],
  ["The collection includes copper plates, brass handles and silver keys.","hierarchy",["The collection","copper plates","brass handles","silver keys"]],
  ["구름반과 별빛반은 저학년부에 속한다.","hierarchy",["저학년부","구름반","별빛반"]],
  ["표지를 확인한다. 제목을 확인한다. 자료를 기록한다."],
  ["The oak and the cedar might be members of the grove."],
  ["The collection does not include copper plates, brass handles and silver keys."],
  ["The collection includes copper plates or silver keys."],
  ["> [!important]\n> The collection includes copper plates and silver keys."],
  ["1. Amber\n2. Silver\n3. Bronze"]
];
for(const [md,kind,labels,actor] of roles){
 const facts=await page.evaluate(async text=>(await parseNote(text,{},{...defaults,externalImages:false,__tri6:{meaning:"D",layout:"A"}}))
   .flatMap(g=>g.blocks.flatMap(b=>b.semantics?.relations.filter(f=>f.status==="confirmed")??[])),md);
 assert.deepEqual(facts.map(f=>[f.kind,f.labels,f.subject]),kind?[[kind,labels,actor]]:[],md);
}
for(const [columns,want] of [
  [["Mass","Yield","Code"],["Mass","Yield"]],
  [["질량","수율","식별자"],["수율","질량"]],
  [["Mass","Mass","Code"],[]]
]){
 const facts=await page.evaluate(async columns=>{
   const md="| Site | "+columns.join(" | ")+" |\n|---|---|---|---|\n| A | 2 kg | 25% | 101 |\n| B | 3 kg | 40% | 102 |";
   const groups=await parseNote(md,{},{...defaults,externalImages:false,__tri6:{meaning:"C",layout:"A"}});
   return groups.flatMap(g=>g.blocks.flatMap(b=>b.semantics?.relations.filter(f=>f.status==="confirmed").map(f=>md.slice(f.proof.field.start,f.proof.field.end))??[]));
 },columns);
 assert.deepEqual(facts.sort(),want.sort(),"Facts that share owners need not share a measurement column");
}
// The nominal event, the action supplying its evidence and the actor can
// all have different extents. Changing the domain must not change this.
const eventCases=[
 ["먼저 무대 점검을 마치고 다음으로 음향 확인을 거친 뒤 마지막으로 관객 안내를 실시한다.",["무대 점검","음향 확인","관객 안내"]],
 ["먼저 영수증을 보관하고 다음으로 표지를 검토한다.",["영수증을 보관","표지를 검토"]],
 ["문을 연 뒤 상자를 옮긴다.",["문을 연","상자를 옮긴"]],
 ["칠이 마른 뒤에도 창틀은 희미하게 빛났다.",[]],
 ["다음 강의를 준비할 때에는 수업에 쓸 책을 먼저 구할 필요가 있다.",[]],
 ["작가가 문을 닫은 뒤 원래 모인 자리에 조명이 남아 있는 동안을 휴식 시간으로 정해 다시 촬영을 시작했다.",[]]
];
const eventRows=await page.evaluate(async cases=>Promise.all(cases.map(async ([text])=>{
 const groups=await parseNote(text,{},{...defaults,externalImages:false});
 return groups.flatMap(g=>g.blocks.flatMap(b=>b.semantics?.relations.filter(f=>f.kind==="sequence"&&f.status==="confirmed")
  .map(f=>[f.labels,f.proof.labels.map(s=>text.slice(s.start,s.end)),f.binding.rows.map(r=>r.action&&text.slice(r.action.start,r.action.end))])??[]));
})),eventCases);
assert.deepEqual(eventRows.map(rows=>rows.flatMap(r=>r[0])),eventCases.map(c=>c[1]));
for(const rows of eventRows)for(const [labels,literals] of rows)assert.deepEqual(literals,labels);
assert.ok(eventRows[0][0][2].every((act,i)=>act.length>eventCases[0][1][i].length));
assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
}finally{await browser.close()}
const b=await build({entryPoints:["src/v6/evidenceGraph.ts"],bundle:true,format:"esm",write:false,platform:"node"});
const {propagate}=await import("data:text/javascript;base64,"+Buffer.from(b.outputFiles[0].contents).toString("base64"));
const domains=[["1","2"],["1","2","3"],["2","3"]], edges=[{left:0,right:1,allowed:[["1","2"],["2","3"]]},{left:1,right:2,allowed:[["1","2"],["2","3"]]}];
assert.deepEqual(propagate(domains,edges),[["1"],["2"],["3"]]);
assert.deepEqual(propagate(domains,edges.toReversed()),propagate(domains,edges));
const tri=await build({entryPoints:["src/v6/triangulation.ts"],bundle:true,format:"esm",write:false,platform:"node"});
const {resolveReadings}=await import("data:text/javascript;base64,"+Buffer.from(tri.outputFiles[0].contents).toString("base64"));
const observation=(condition)=>({fact:{kind:"sequence",start:0,end:20,labels:["prepare","scan"],condition,status:"confirmed",rule:"scope"},atoms:[]});
for(const order of [[0,1],[1,0]]){
 const readings=resolveReadings(order.map(observation));
 assert.equal(readings.length,2);
 assert.ok(readings.every(r=>r.fact.status!=="confirmed"&&r.blocked!=="subsumed"),"different condition positions may not shadow one another");
}
assert.equal(resolveReadings([observation(1),observation(1)]).length,1);
for(const key of ["subject","field","conditions"]){
 const row=start=>{
   const c=observation(0);
   const span={start,end:start+2};
   c.fact.proof={span:{start:0,end:20},labels:[{start:3,end:9},{start:15,end:19}],values:[],
     [key]:key==="conditions"?[span]:span};
   return c;
 };
 const summary=order=>resolveReadings(order.map(row)).map(r=>[r.fact.status,r.fact.proof[key]]);
 const first=summary([0,11]);
 assert.deepEqual(first,summary([11,0]));
 assert.equal(first.length,2);
 assert.ok(first.every(([s])=>s!=="confirmed"),"distinct role positions must remain visible");
}
console.log("OK · bilingual ownership, order invariance, identifier collision, scope, units and propagation");
