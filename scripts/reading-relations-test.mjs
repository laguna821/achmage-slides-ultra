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
    export * as constraints from "./src/v6/binding/constraints";
    export {frame,witness} from "./src/v6/binding/model";
    export {trial} from "./studies/joint/contracts";
    export {resolveRoleLinks} from "./studies/document/role-links";
    export {setReadingVariants} from "./studies/reading/comparison-en";
  `},
  plugins:[{name:"offline",setup(b){
    // Exercise the production adjudicator with independent grammar paths
    // in every discovery order. This adapter exists only in this bundle.
    b.onLoad({filter:/comparison-en\.ts$/},async({path})=>{
      const {readFile}=await import("node:fs/promises");
      const source=(await readFile(path,"utf8")).replace("export function englishReadings(","function alternatives(");
      return {loader:"ts",contents:source+
        "\nlet variants; export function setReadingVariants(v){variants=v}"+
        "\nexport function englishReadings(...args){const xs=alternatives(...args);"+
        "return variants&&xs.length?variants.map(reverse=>reverse==='field'?"+
        "{...xs[0],field:xs[0].members.at(-1).predicate,members:xs[0].members.map(m=>({predicate:m.predicate}))}:"+
        "reverse?{...xs[0],axis:xs[0].axis.slice().reverse()}:xs[0]):xs}"};
    });
    b.onResolve({filter:/^obsidian$/},({path})=>({path,namespace:"offline"}));
    b.onLoad({filter:/.*/,namespace:"offline"},()=>({contents:
      "export class PluginSettingTab{};export class Setting{};export class TFile{};export class Notice{};"+
      "export const normalizePath=x=>x;export function requestUrl(){throw Error('network')}"
    }));
  }}],
  platform:"node",format:"esm",target:"es2022",bundle:true,write:false,
  footer:{js:"//# sourceURL=relation-tests.js"},
});
const {DEFAULT_SETTINGS,parseNote,prepare,readingLedger,closeLanguage,tagPassages,collect,interpret,license,constraints,frame,witness,trial,resolveRoleLinks,setReadingVariants}=
  await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
after(()=>closeLanguage());
const settings={...DEFAULT_SETTINGS,layoutEngine:"semantic",semanticSelection:"combined",cacheLayouts:false,externalImages:false};
const cardinality=n=>n===0?"none":n===1?"unique":"multiple";
test("role matching agrees with complete enumeration of every three-by-three incidence matrix",()=>{
  for(let bits=0;bits<512;bits++)for(const ordered of [false,true]){
    const rows=Array.from({length:3},(_,i)=>[0,1,2].filter(j=>bits&(1<<(3*i+j))));
    const expected=rows.reduce((ps,xs)=>ps.flatMap(p=>xs.flatMap(x=>
      p.includes(x)||ordered&&p.length&&x<=p.at(-1)?[]:[[...p,x]])),[[]]);
    for(const d of [rows,rows.map(xs=>[...xs,...xs].reverse())]){
      const actual=constraints.matchDistinct(d,4096,ordered);
      assert.equal(actual.state,cardinality(expected.length));
      if(actual.state==="unique")assert.deepEqual(actual.mapping,expected[0]);
    }
  }
  assert.equal(constraints.matchDistinct([[0,1],[0,1]],3).state,"limit");
});
test("a unique alignment, ties, impossible fragments and interrupted search are separate outcomes",()=>{
  const words=n=>Array.from({length:2**n},(_,i)=>Array.from({length:n},(_,j)=>i&(1<<j)?"axis":"value"));
  for(let n=1;n<6;n++)for(let m=1;m<=n+1;m++)for(const full of words(n))for(const fragment of words(m)){
    const choices=fragment.reduce((ps,r)=>ps.flatMap(p=>full.flatMap((x,i)=>
      x===r&&i>(p.at(-1)??-1)?[[...p,i]]:[])),[[]]);
    const result=constraints.alignRoleSolutions(full,fragment);
    assert.equal(result.state,cardinality(choices.length));
    assert.deepEqual(constraints.alignRoles(full,fragment),choices.length===1?choices[0]:undefined);
  }
  assert.equal(constraints.alignRoleSolutions(["axis","value"],["value"],1).state,"limit");
});
test("sharing records every donor and only the recipients using its occurrence",()=>{
  const raw="Mass Oak 4 kg Ash 4 Yew 9 kg";
  const at=(x,k=0)=>witness(raw,0,raw.indexOf(x,k),raw.indexOf(x,k)+x.length);
  const g={source:"operands",start:0,end:raw.length,paths:[],why:[]};
  trial(g,"test","body",["Oak","Ash","Yew"].map((x,i)=>({axis:at(x),value:at(i===2?"9":"4",raw.indexOf(x)),
    field:at("Mass"),unit:at("kg",i===2?raw.indexOf(x):0)})),[]);
  const row=g.paths[0];
  assert.deepEqual(row.shared.find(x=>x.role==="unit")?.receivers,[0,1]);
  assert.deepEqual(row.shared.find(x=>x.role==="field")?.receivers,[0,1,2]);
});
test("a bare measurement without a unit cannot be licensed as a population by spelling",async()=>{
  for(const field of ["mass","thickness","weight","brightness","stress"]){
    const raw="## Measures\n\nThe "+field+" was 13 for Amber and 17 for Ivory.";
    assert.equal((await approvals(raw)).length,0,field);
  }
});
test("a retracted ordinal revokes all and only comparisons containing that observation",async()=>{
  const base="## Findings\n\nThe weight was 13 kg for Amber and 17 kg for Ivory. ";
  for(const after of ["We withdraw the second value.","We withdraw the second value, not the first.","The second value was wrong.","The former result was invalid.",
    "We withdraw the first measurement.","두 번째 값은 잘못되었다.","첫 번째 수치를 철회한다."]){
    assert.equal((await approvals(base+after)).length,0,after);
  }
  for(const after of ["We withdraw the third value.","We withdraw the second proposal.","We did not withdraw the second value."]){
    assert.equal((await approvals(base+after)).length,1,after);
  }
});
test("scoped arguments survive even when no complete comparison grammar accepts the clause",async()=>{
  for(const [text,wanted] of [
    ["Analysts counted 15 parcels per hour in storage.",[["actor","Analysts"],["count","parcels"],["denominator","per hour"]]],
    ["Of the applicants, 27% responded.",[["denominator","applicants"]]],
    ["응답자 중 43%가 동의했다.",[["denominator","응답자"]]],
    ["창고에서 직원이 상자 18개를 확인했다.",[["place","창고"],["count","상자"],["actor","직원"]]],
  ]){
    const raw="## Data\n\n"+text,doc=await collect(raw,tagPassages,true);
    const partial=interpret(raw,doc).traces.filter(t=>t.reasons.includes("partial-observation"));
    const refs=partial.flatMap(t=>t.rows.flatMap(r=>r.candidates));
    for(const [role,term] of wanted)
      assert.ok(refs.some(c=>c.role===role&&raw.slice(c.ref.start,c.ref.end)===term),role+"/"+term);
    assert.ok(!partial.some(t=>t.status==="confirmed"));
  }
});
test("a shared percentage cannot outlive a change in the population or denominator",async()=>{
  for(const sentence of [
    "집계한 응답률은 하늘이 21%, 바다가 24%였다. 두 값의 분모가 다르다.",
    "The rate was 18% for Ash and 20% for Oak. These percentages use different denominators.",
    "The cost was 21 dollars for Stone and 24 dollars for Timber. The amounts were measured on different bases."
  ])assert.equal((await approvals("## Data\n\n"+sentence)).length,0);
});
test("roles assemble a complete comparison independently of a successful sentence template",async()=>{
  // Switch off the complete-track proposals, leaving the local slot observers.
  setReadingVariants([]);
  try{
    for(const delim of [" ","\n\n"]){
      const raw="## Data\n\n"+["Granite weighed 13 kg.","Marble 17 kg.","Slate 19 kg."].join(delim);
      const doc=await collect(raw,tagPassages,true),{traces,certificates}=interpret(raw,doc);
      const match=traces.find(t=>t.search?.source==="observations"&&license(raw,t,doc,certificates).ok);
      assert.ok(match);
      assert.deepEqual(match.rows.map(r=>r.axis.text),["Granite","Marble","Slate"]);
      assert.deepEqual(match.shared.find(s=>s.role==="field").receivers,[0,1,2]);
      for(const change of ["Marble 17 litres.","Marble rejected 17 kg.","Marble 17 kg per day.","Marble 17.",
        "If available, Marble 17 kg.","Marble 17 kg yesterday.","Marble or Opal 17 kg."]){
        const altered=raw.replace("Marble 17 kg.",change);
        const evidence=interpret(altered,await collect(altered,tagPassages,true));
        assert.ok(!evidence.traces.some(t=>t.search?.source==="observations"&&t.status==="confirmed"),change);
      }
    }
  }finally{setReadingVariants(undefined)}
});
test("case-marked observations carry their own axes through a shared head in a separate paragraph",async()=>{
  const raw="## 측정\n\n무게는 초록반이 13kg이었다.\n\n파랑반은 17kg이었다.";
  const doc=await collect(raw,tagPassages,true),{traces}=interpret(raw,doc);
  const assembly=traces.find(t=>t.search?.source==="observations");
  assert.ok(assembly);
  assert.deepEqual(assembly.rows.map(r=>r.axis.text),["초록반","파랑반"]);
  assert.deepEqual(assembly.shared.find(s=>s.role==="field").receivers,[0,1]);
  assert.equal((await approvals(raw)).length,1);
});
test("an aggregate noun does not prove countability of its complement",async()=>{
  for(const noun of ["mass","revenue","weight","volume","energy"]){
    assert.equal((await approvals("## Data\n\nThe total of "+noun+" was 13 for Amber and 17 for Ivory.")).length,0);
  }
});
const nearby=[
  ["Silva weighed 13 kilograms.","Orion weighed 17 kilograms.",["Silva","Orion"]],
  ["Granite took 13 minutes.","Marble 17 minutes.",["Granite","Marble"]],
  ["The volume was 13 litres for Amber.","It was 17 litres for Ivory.",["Amber","Ivory"]],
  ["기록된 운행 시간은 하늘반이 13분이었다.","바다반은 17분이었다.",["하늘반","바다반"]],
  ["도착 건수는 북문이 13건이었다.","남문은 17건이었다.",["북문","남문"]],
];
for(const [a,b,names] of nearby)test("sentence and paragraph links recover the same roles for "+a,async()=>{
  for(const space of [" ","\n\n","\r\n\r\n"]){
    const raw="## Review\n\n"+a+space+b,accepted=await approvals(raw);
    assert.equal(accepted.length,1,raw);
    assert.deepEqual(accepted[0].bindings.map(r=>raw.slice(...r.axis.slice(1))),names);
  }
});
test("a contextual break vetoes propagation in both directions",async()=>{
  for(const [a,b] of nearby)for(const mid of [/\p{Script=Hangul}/u.test(a)?
    ["산정 기준을 변경했다.","다음은 예측치다.","## 새 항목","이 수치를 철회했다."]:
    ["The denominator changed.","The next figure is hypothetical.","## Separate","The figures were withdrawn."]].flat()){
    assert.equal((await approvals("## Review\n\n"+a+"\n\n"+mid+"\n\n"+b)).length,0,mid);
  }
});
test("attribute heads, counted populations and case-marked objects retain their own source",async()=>{
  for(const [s,labels,field] of [
    ["After testing, the peak tensile strength of the sheets was 19 MPa for Quartz and 21 MPa for Jasper.",["Quartz","Jasper"],"peak tensile strength"],
    ["At the same trial, Juniper carried 52 sealed parcels and Linden carried 43.",["Juniper","Linden"],"sealed parcels"],
    ["같은 크기의 묘목을 심고 성장률을 확인했다. 아람은 58%, 토리는 63%였다.",["아람","토리"],"성장률"],
    ["요청당 평균 지연 시간은 자작 42밀리초, 단풍 35밀리초였다.",["자작","단풍"],"평균 지연 시간"],
  ]){
    const raw="## Review\n\n"+s, rows=await approvals(raw);
    assert.equal(rows.length,1,s);
    assert.deepEqual(rows[0].bindings.map(b=>raw.slice(...b.axis.slice(1))),labels);
    assert.ok(rows[0].bindings.every(b=>raw.slice(...b.field.slice(1))===field),s);
  }
});
test("unresolved fragments keep source candidates and explain missing roles",async()=>{
  const raw="## Review\n\nSequoia weighed 16 kg. Myrtle weighed 19.";
  const doc=await collect(raw,tagPassages,true),{traces}=interpret(raw,doc);
  const open=traces.find(t=>t.rows.at(-1)?.missing?.unit==="ellipsis");
  assert.ok(open);
  assert.ok(open.rows.at(-1).candidates.some(c=>c.role==="axis"&&c.ref.text==="Myrtle"));
  assert.notEqual(open.status,"confirmed");
  assert.equal((await approvals(raw)).length,0);
});
test("source-occurrence alternatives and a second donor reopen the interpretation",()=>{
  const raw="Weight A 6 kg B 6 kg C 6 kg Weight";
  const at=(s,p=0)=>witness(raw,0,raw.indexOf(s,p),raw.indexOf(s,p)+s.length);
  const first=at("Weight"),other=at("Weight",1);
  const rows=["A","B","C"].map(x=>{
    const label=at(x),r=frame(at("6",label.end));
    r.domain.push(label);r.unit=at("kg",r.value.end);return r;
  });
  const links=[{role:"field",donor:first,receivers:[0,1]},{role:"field",donor:other,receivers:[2]}];
  const solved=resolveRoleLinks(rows,{links});
  assert.equal(solved.search.state,"unique");
  assert.deepEqual(solved.shared.map(x=>x.receivers),[[0,1]]);
  assert.deepEqual(solved.rows.map(r=>r.value.start),rows.map(r=>r.value.start));
  assert.equal(resolveRoleLinks(rows,{links,budget:2}).search.state,"limit");
  for(const proposal of [links,links.slice().reverse()]){
    assert.deepEqual(resolveRoleLinks(rows,{links:proposal}).shared,solved.shared);
    const competing=resolveRoleLinks(rows,{links:[...proposal,{role:"field",donor:other,receivers:[1]}]});
    assert.equal(competing.search.state,"multiple");
  }
  const conflict=resolveRoleLinks(rows,{links:[...links,{role:"unit",donor:rows[0].unit,receivers:[1]}]});
  assert.equal(conflict.search.state,"none");
  assert.equal(conflict.rows[1].unit.start,rows[1].unit.start);
  rows[0].domain.push(rows[1].domain[0]);rows[1].domain.push(rows[0].domain[0]);
  assert.equal(resolveRoleLinks(rows,{links}).search.state,"multiple");
  assert.equal(resolveRoleLinks(rows,{links,ordered:true}).search.state,"unique");
  const reversed=resolveRoleLinks(rows.slice().reverse(),{ordered:true,links:links.map(l=>({...l,receivers:l.receivers.map(i=>2-i)}))});
  assert.deepEqual(reversed.rows.map(r=>[r.value.start,r.axis?.start,r.field?.start]),solved.rows.map(r=>[r.value.start,r.axis.start,r.field.start]));
  assert.equal(resolveRoleLinks(rows,{}).search.state,"none");
  const duplicate=rows.map((r,i)=>i===1?{...r,value:rows[0].value}:r);
  assert.equal(resolveRoleLinks(duplicate,{links,ordered:true}).search.state,"none");
  const excluded=rows.map((r,i)=>({...r,candidates:[...r.candidates,...r.domain.map(ref=>({role:"axis",ref,via:"syntax",against:i===2?["forbidden"]:undefined}))]}));
  assert.equal(resolveRoleLinks(excluded,{links,ordered:true}).search.state,"none");
});
test("an accepted run exposes rejected alternatives and retains each repeated predicate occurrence",async()=>{
  const raw="## Readings\n\nCypress weighed 17 kg. Rowan weighed 19 kg.";
  const doc=await collect(raw,tagPassages,true),{traces}=interpret(raw,doc);
  const accepted=traces.find(t=>t.status==="confirmed");
  assert.ok(accepted);
  assert.deepEqual(accepted.rows.map(r=>r.predicate.start),[raw.indexOf("weighed"),raw.lastIndexOf("weighed")]);
  assert.ok(accepted.rows.some(r=>r.candidates.some(c=>c.against?.length)));
  assert.ok(traces.filter(t=>t.status==="incomplete").some(t=>t.rows.some(r=>r.missing&&r.domain.length>0)));
});
test("licensing rechecks original roles, value consumption and recipients after resolution",async()=>{
  const raw="## Review\n\nThe mean weight was 12 kg for Oak, 15 kg for Pine and 17 kg for Fir.";
  const doc=await collect(raw,tagPassages,true),{traces,certificates}=interpret(raw,doc);
  const approved=traces.find(t=>license(raw,t,doc,certificates).ok);
  assert.ok(approved);
  assert.equal(license(raw,approved,doc,[]).ok,false);
  assert.equal(license(raw,approved,doc,certificates.map(c=>({...c,quantities:c.quantities.slice(1)}))).ok,false);
  for(const mutate of [
    t=>{[t.rows[0].axis,t.rows[1].axis]=[t.rows[1].axis,t.rows[0].axis]},
    t=>{t.rows.splice(1,1);for(const edge of t.shared)edge.receivers=[0,1]},
    t=>{t.shared=[]},
    t=>{t.rows[1].value.owner=0},
    t=>{for(const row of t.rows)row.fieldParts=[row.field,t.rows[0].axis]},
  ]){
    const copy=structuredClone(approved);mutate(copy);
    assert.equal(license(raw,copy,doc,certificates).ok,false,mutate.toString());
  }
});
test("a relative-clause object cannot displace a matrix metric",async()=>{
  const raw="## Review\n\n검사 완료율을 장비를 수리한 업체 기준으로 집계했다. 새별은 72%, 다온은 81%였다.";
  const accepted=await approvals(raw);
  assert.equal(accepted.length,1);
  assert.ok(accepted[0].bindings.every(b=>raw.slice(...b.field.slice(1)).endsWith("완료율")));
});
test("one-sided overrides, source changes and unsupported shifts remain in prose",async()=>{
  for(const source of [
    "The fee per request was 21 dollars for Amber. It was 24 dollars per day for Ivory.",
    "Oak recorded 10 kg today. Elm recorded 15 kg yesterday.",
    "They weighed 14 kg for Oak. The foreman said Elm weighed 16 kg.",
    "Elm carried 15 sealed bags and Pine carried 20 damaged bags.",
    "점검당 수리 비용은 달빛이 19원이었다. 햇빛은 시간당 25원이었다.",
    "운송 비용은 북부가 13원이었다. 남부는 19원이 아니었다.",
    "배송 시간은 해안이 19분이었다. 강변은 지난주에 31분이었다.",
    "동쪽의 회수율은 38%였다. 둘째 지역의 보관량은 49%였다.",
  ])assert.equal((await approvals("## Review\n\n"+source)).length,0,source);
});
test("a later unit declaration must identify the closed set and extend display ownership",async()=>{
  for(const [base,unit,def,conflict] of [
    ["The weight was 12 for Oak and 14 for Ash.","kilograms","Both values are in kilograms.","The second value is in kilograms."],
    ["무게는 청반 12, 백반 14였다.","킬로그램","두 값의 단위는 킬로그램이다.","두 번째 값의 단위는 킬로그램이다."],
  ]){
    const lead="## Results\n\n"+base;
    for(const suffix of [""," "+conflict,"\n\n## Elsewhere\n\n"+def])assert.equal((await approvals(lead+suffix)).length,0,lead+suffix);
    for(const gap of [" ","\n\n"]){
      const raw=lead+gap+def;
      const rows=await approvals(raw);
      assert.equal(rows.length,1,raw);
      const addr=raw.indexOf(unit);
      assert.ok(rows[0].bindings.every(r=>r.unit[1]===addr&&r.unit[2]===addr+unit.length));
      assert.ok(rows[0].source[1]>=addr+unit.length);
    }
  }
});
test("denominator occurrences are local even when they have equal text",async()=>{
  const raw="## Counts\n\nThe small unit took 22 minutes per packet, against 19 minutes per packet for the large unit.";
  const result=await approvals(raw);
  assert.equal(result.length,1);
  assert.deepEqual(result[0].bindings.map(b=>b.denominator?.[1]),[raw.indexOf("per packet"),raw.lastIndexOf("per packet")]);
});
test("a withdrawal or conflicting shared unit follows the active set through intervening sentences",async()=>{
  for(const [base,interlude,withdraw,passive,unrelated,conflict] of [
    ["Redwood weighed 13 kilograms. Acacia weighed 17 kilograms.","The operator checked the log.","We retract both figures.","Both measurements were withdrawn.","We withdrew both proposals.","Both values are in minutes."],
    ["도착 건수는 정문이 13건이었다. 후문은 17건이었다.","기록부를 다시 확인했다.","담당자는 두 수치를 철회했다.","앞의 두 값은 철회되었다.","담당자는 두 제안을 철회했다.","두 값의 단위는 킬로그램이다."],
  ]){
    const start="## Review\n\n"+base;
    assert.equal((await approvals(start)).length,1);
    for(const suffix of [withdraw,passive,conflict])for(const mid of [" ","\n\n"+interlude+"\n\n"])
      assert.equal((await approvals(start+mid+suffix)).length,0,start+mid+suffix);
    for(const suffix of [unrelated,"## Separate\n\n"+withdraw,"> "+withdraw])
      assert.equal((await approvals(start+"\n\n"+suffix)).length,1,suffix);
  }
  const declared="The distance was 21 for Red and 23 for Blue. Both values are in metres.";
  assert.equal((await approvals("## Review\n\n"+declared+" We withdraw these measurements.")).length,0);
});
test("antecedent requires a grammatical link and separate time and place modifiers keep their address",async()=>{
  const unrelated="The office measured the monthly cost. Kestrel earned 21 dollars. Thrush earned 27 dollars.";
  for(const t of await approvals("## Review\n\n"+unrelated))
    assert.ok(t.bindings.every(r=>r.field[1]>("## Review\n\n"+unrelated).indexOf("cost")));
  for(const [source,role,needle] of [
    ["On Tuesday, Kestrel weighed 13 kg. Thrush weighed 17 kg.","time","Tuesday"],
    ["At the depot, Kestrel weighed 13 kg. Thrush weighed 17 kg.","place","depot"],
    ["지난주 접수 건수는 동쪽이 12건이었다. 서쪽은 17건이었다.","time","지난주"],
  ]){
    const raw="## Review\n\n"+source;
    for(const t of await approvals(raw))assert.ok(t.bindings.every(r=>r[role]&&raw.slice(...r[role].slice(1)).includes(needle)),source);
  }
});
test("a fresh event closes only its own component and does not consume its neighbours",async()=>{
  for(const [a,b,c,d] of [
    ["Sequoia weighed 12 kg.","Willow weighed 19 kg.","Lapis took 6 minutes.","Jade took 7 minutes."],
    ["접수 건수는 동문이 12건이었다.","서문은 19건이었다.","평균 점검 시간은 여름반이 6분이었다.","겨울반은 7분이었다."],
  ])for(const [parts,n] of [[[a,b,c,d],2],[[a,b,c],1],[[a,c,d],1]]){
    const raw="## Records\n\n"+parts.join("\n\n");
    assert.equal((await approvals(raw)).length,n,raw);
  }
});
test("the decision object and future subject must refer to the same recipient",async()=>{
  for(const prior of ["The board fixed the door.","The board approved the price of fuel.","The board approved a fee for Alder."]){
    const raw="## Cost\n\n"+prior+"\n\nIvory will cost £23.\n\nAmber will cost £26.";
    assert.equal((await approvals(raw)).length,0,raw);
  }
  const raw="## Cost\n\nThe lab compared the average registration cost. Ivory earned 23 dollars. Amber earned 26 dollars.";
  for(const t of await approvals(raw))assert.ok(t.bindings.every(r=>r.field[1]>raw.lastIndexOf("cost")));
});
test("parallel restrictive clauses expose the local object, event and the matrix denominator",async()=>{
  const raw="## 재료\n\n봉투당 재료비를 비교했다. 종이를 쓴 경우 21원, 직물을 쓴 경우 26원이었다.";
  const rows=await approvals(raw),text=ref=>ref&&raw.slice(...ref.slice(1));
  assert.equal(rows.length,1);
  assert.deepEqual(rows[0].bindings.map(b=>[text(b.axis),text(b.field),text(b.denominator),text(b.predicate)]),
    [["종이","재료비","봉투당","쓴"],["직물","재료비","봉투당","쓴"]]);
  assert.equal((await approvals(raw.replace("직물을 쓴","직물을 버린"))).length,0);
});
test("bounded search reports only complete assignments actually reached",()=>{
  const raw="Cost A B 7 kg 8 kg",at=(x,start=0)=>witness(raw,0,raw.indexOf(x,start),raw.indexOf(x,start)+x.length);
  const rows=["7","8"].map(x=>{
    const row=frame(at(x));row.field=at("Cost");row.unit=at("kg",row.value.end);
    row.domain=[at("A"),at("B")];return row;
  });
  const solve=budget=>resolveRoleLinks(rows,{budget}).search;
  assert.deepEqual([solve(1).solutions,solve(11).solutions,solve(50).solutions],[0,1,2]);
  assert.equal(solve(11).state,"limit");
});
test("independent observed axis alternatives survive parser order and duplicates",async()=>{
  const raw="## Measurements\n\nTamarack weighed 11 kg. Jasmine weighed 13 kg.";
  const doc=await collect(raw,tagPassages,true);
  try{
    for(const v of [[false,true],[true,false],[false,true,false],[true,false,true]]){
      setReadingVariants(v);
      const {traces,certificates}=interpret(raw,doc);
      const live=traces.filter(t=>license(raw,t,doc,certificates).ok);
      assert.equal(live.length,0);
      assert.ok(traces.some(t=>t.search?.state==="multiple"&&t.search.solutions===2&&t.rows.every(r=>r.domain.length===2)));
    }
    for(const v of [[false,"field"],["field",false],[false,"field",false],["field",false,"field"]]){
      setReadingVariants(v);
      const {traces,certificates}=interpret(raw,doc);
      assert.equal(traces.filter(t=>license(raw,t,doc,certificates).ok).length,0);
      assert.equal(traces.filter(t=>t.reasons.includes("competing-bindings")&&t.search?.solutions===2).length,2);
    }
  }finally{setReadingVariants(undefined)}
});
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
