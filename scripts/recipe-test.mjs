import assert from "node:assert/strict";
import fs from "node:fs";
import {build} from "esbuild";
import {table} from "./atlas-fixtures.mjs";

const data=JSON.parse(fs.readFileSync("scripts/selection-catalog.json","utf8"));
const count=(obj,n,kind)=>assert.equal(Object.keys(obj??{}).length,n,kind);
count(data.pieces,476,"all pieces, including those without a shape");
count(data.templates,35,"slot layouts distinct from composition plans");
count(data.routes,10,"deck routes");
count(data.layouts,48,"recipes");
count(data.dictionary,201,"dictionary");
assert.equal(data.contracts.length,79);
const facts=new Set(data.rules.flatMap(x=>x.terms.flat().map(t=>t[0])));
assert.deepEqual(Object.keys(data.producers).sort(),[...facts].sort());
for(const [name,source] of Object.entries(data.producers)){
  assert.ok(["profile","reading","render","output","unavailable"].includes(source),name);
}
assert.equal(data.producers.thinBars,"render");
assert.equal(data.producers.lineOverlap,"render");
assert.equal(data.producers.staticOutput,"output");
assert.equal(data.producers.times,"profile");
assert.equal(data.producers.direction,"reading");
for(const [id,r] of Object.entries(data.layouts)){
  assert.ok(r.says&&r.useWhen&&r.avoid&&r.requires.length&&r.fallback,id);
  assert.ok(["partial","unsupported","supported"].includes(r.support),id);
  assert.equal(r.steps.filter(s=>s.role==="주인공").length,1,id);
  for(const s of r.steps){
    assert.ok(s.note&&s.required&&s.access&&data.pieces[s.piece],id+"."+s.slot);
    assert.ok(data.templates[r.layout].slots.some(slot=>slot.name===s.slot),id);
    for(const next of s.alternates)assert.ok(data.pieces[next],next);
  }
}
for(const [k,t] of Object.entries(data.dictionary))assert.ok(t.support&&t.fallback,k);
for(const p of Object.values(data.pieces))assert.ok(p.access&&p.support&&p.dataShape&&p.avoid&&p.useWhen,p.slug);
for(const r of Object.values(data.routes)){
  assert.equal(r.support,"reference-only");
  for(const slide of r.slides){
    assert.ok(slide.pieces.every(x=>data.pieces[x]));
    assert.ok(slide.layouts.every(x=>data.templates[x]));
    assert.ok(slide.recipes.every(x=>data.layouts[x]));
  }
}
assert.match(data.layouts["gap-to-target"].note,/2칸/);
assert.equal(data.layouts["segment-compare-multiples"].support,"partial");
assert.equal(data.layouts["before-after-two-up"].support,"supported");
assert.equal(data.layouts["oss-release-plan"].support,"unsupported");
assert.equal(data.pieces["oss-echarts-bar"].access,"reference-only");
assert.equal(data.layouts["segment-compare-multiples"].steps[0].role,"보조");
assert.ok(data.layouts["segment-compare-multiples"].requires.includes("matching-period-sums"));
console.log(JSON.stringify({recipes:48,slots:Object.values(data.layouts).flatMap(r=>r.steps).length,facts:facts.size,pieces:476,types:201,routes:10,layouts:35,bindings:79}));

const script=await build({stdin:{resolveDir:process.cwd(),contents:[
  'export {profile} from "./src/v3/profile"',
  'export {chooseVisuals,facetSafe} from "./src/v3/selection"',
  'export {paintChart} from "./src/v3/visual"',
  'export {prepareCharts} from "./src/v3/panels"',
  'export {FigureBook} from "./src/v2/edits"',
  'export {parseNote} from "./src/v2/source"',
  'export {DEFAULT_SETTINGS} from "./src/settingsDefaults"',
  'export * from "./src/v3/decision"',
  'export {rules} from "./src/v3/selectionIndex"'
].join("\n")},bundle:true,format:"esm",write:false,platform:"node",footer:{js:"//# sourceURL=recipe-engine.js"},plugins:[{name:"host",setup(b){
  b.onResolve({filter:/^obsidian$/},()=>({path:"host",namespace:"test"}));
  b.onLoad({filter:/.*/,namespace:"test"},()=>({contents:"export class App{};export class PluginSettingTab{};export class Setting{};export class Notice{};export const normalizePath=x=>x;export class TFile{};export const requestUrl=()=>{throw Error('unexpected network')}"}));
}}]});
const api=await import("data:text/javascript;base64,"+Buffer.from(script.outputFiles[0].contents).toString("base64"));
const decide=(head,rows,heading)=>{
 const p=api.profile(head,rows,undefined,undefined,true);
 assert.ok(p,head.join("/"));
 const choices=api.chooseVisuals(p,p.candidates,heading,"combined");
 assert.deepEqual(choices,api.chooseVisuals(p,[...p.candidates,...p.candidates].reverse(),heading,"combined"));
 return [p,choices];
};
async function prepare(head,rows,heading,extra={}){
 const book=new api.FigureBook({});
 book.anchor="recipe";
 return api.prepareCharts({kind:"table",head,rows,tablePolicy:true,...extra},"test",book,heading,0,"sparse",false,"combined");
}
const heading="두 구간 모두 감소한 지역은 어디인가";
const series=[["서울",84,105,133],["부산",121,104,89],["대전",70,102,94],["제주",65,81,115]];
const months=["2026-01","2026-02","2026-03"];
const history=series.flatMap(([label,...values])=>[2,0,1].map(i=>[label,months[i],String(values[i])]));
const head=["항목","월","신청(명)"];
const [profile,partials]=decide(head,history,heading);
for(const regional of ["지역","Region"]){
 const [p,d]=decide([regional,"월","신청(명)"],history,heading);
 assert(api.facetSafe(p));
 assert.deepEqual(d.focus?.labels,["부산"]);
 const actual=await prepare([regional,"월","신청(명)"],history,heading);
 assert(actual.candidates.some(h=>h.includes('data-variant="small-multiples"')),"region field was rejected after selection");
}
assert.equal(partials.recipe,undefined,"a grid of trends has no verified total strip");
assert.equal(partials.recipeCheck.status,"partial");
assert.ok(partials.recipeCheck.missing.includes("matching-period-sums"));
assert.ok(partials.recipeCheck.missing.includes("muted-total-strip"));
const [,rates]=decide(["항목","월","전환율(%)"],history,heading);
assert.ok(rates.recipeCheck.missing.includes("additive-measure"));
const targets=[["서울","84","95"],["부산","121","120"],["대전","70","90"],["제주","65","80"]];
const [,bullet]=decide(["항목","실적(명)","목표(명)"],targets,"목표와 실적");
assert.equal(bullet.recipe,undefined,"a bullet does not prove monthly gaps and daily median");
assert.equal(bullet.recipeCheck.status,"partial");
assert.ok(bullet.recipeCheck.missing.includes("daily-median"));
assert.ok(bullet.recipeCheck.missing.includes("monthly-gaps"));
for(const [context,mode,names] of [
 ["지역별 신청 추이","neutral",[]],
 [heading,"all",["부산"]],
 ["마지막 달에 감소한 지역은 어디인가","last",["부산","대전"]],
 ["Which regions fell in the last month?","last",["부산","대전"]],
 ["Which regions declined in both intervals?","all",["부산"]],
 ["Which regions fell by more than 5% in the last month?","unknown",[]]
]){
 const panel=await prepare(head,history,context);
 assert.equal(panel.selection.focus.mode,mode,context);
 const html=panel.candidates[0];
 assert.ok(html.includes('data-variant="small-multiples"'),context);
 assert.equal((html.match(/data-vm=/g)??[]).length,history.length);
 assert.equal((html.match(/data-domain="65,133"/g)??[]).length,4);
 const panels=html.split('<g data-series-panel=').slice(1);
 assert.equal(panels.length,4);
 for(const [j,segment] of panels.entries()){
  const label=series[j][0], selected=names.includes(label);
  assert.equal(/font-weight="820"/.test(segment),selected,context+"/"+label);
  const lines=[...segment.matchAll(/<path data-trace-start=[^>]*stroke-width="([\d.]+)"/g)].map(m=>Number(m[1]));
  assert.deepEqual(lines,selected?(mode==="last"?[3,5.5]:[5.5,5.5]):[3,3],context+"/"+label);
  assert.equal((segment.match(/<circle [^>]*r="7"/g)??[]).length,selected?(mode==="last"?2:3):0);
  if(mode==="last")assert.ok(segment.includes(">2026-02</text>"));
 }
}
const [,few]=decide(head,history.slice(0,9),"Which regions declined in both intervals?");
assert.ok(few.ordered[0].facets);
assert.equal(api.facetSafe({...profile,observations:{...profile.observations,per:profile.observations.per.slice().reverse()}}),false,"same coordinates in the wrong periods");
assert.equal(api.facetSafe({...profile,observations:{...profile.observations,offsets:[0,.5,.8]}}),false,"mismatched date axis");
assert.equal(api.facetSafe({...profile,unit:["","","%"]}),false,"unit must agree with original cells or header");
assert.equal((await prepare(head,history,heading,{tableProtected:true})).selection,undefined);
console.log(JSON.stringify({neutral:1,windows:4,unknown:1,coordinates:history.length,partialRecipes:2}));

const beforeAfter="Which category had the largest increase from before to after?";
const pairHead=["Name","Before","After"];
const pairs=[["North","50","57"],["Central","65","93"],["South","80","73"]];
{
 const head=["항목","변경 전(명)","변경 후(명)"], q="전후 비교에서 가장 크게 증가한 항목은 무엇인가";
 const proofs=[1,2].map(column=>({ok:true,scope:"body",sourceOccurrenceId:"test"+column,
   labels:pairs.map(r=>r[0]),values:pairs.map(r=>r[column]+"명"),
   coordinates:pairs.map((r,i)=>({row:i+1,column})),marks:pairs.map(r=>({n:Number(r[column]),unit:"명"}))}));
 const choose=async verifiedSeries=>(await prepare(head,pairs,q,{verifiedSeries})).selection?.recipe;
 assert.equal(await choose(proofs),"before-after-two-up");
 for(const edit of [l=>l.coordinates.reverse(),l=>l.labels.reverse(),l=>l.marks[1].n++,l=>l.marks[0].unit="kg",l=>l.scope="quote"]){
   const altered=structuredClone(proofs);edit(altered[1]);assert.equal(await choose(altered),undefined);
 }
}
for(const [columns,context,row] of [
 [pairHead,beforeAfter,1],
 [["Name","Previous","Actual"],"Which category had the largest decrease from before to after?",2],
 [["항목","변경 전(명)","변경 후(명)"],"전후 비교에서 가장 크게 증가한 항목은 무엇인가",1]
]){
 const p=await prepare(columns,pairs,context);
 assert.ok(p?.selection,"admitted channel "+columns.join("/"));
 const html=p.candidates[0]??"";
 assert.equal(p.selection.recipe,"before-after-two-up",columns.join("/"));
 assert.equal(p.selection.recipeCheck.status,"complete");
 assert.deepEqual(p.selection.recipeCheck.missing,[]);
 assert.ok(html.includes('data-recipe="before-after-two-up"'));
 assert.equal((html.match(/data-vm=/g)??[]).length,pairs.length*2);
 const sides=html.split("<g data-compare-side=").slice(1);
 assert.equal(sides.length,2);
 const widths=[];
 for(const [side,content] of sides.entries()){
  assert.ok(content.includes(">"+columns[side+1]+"</text>"));
  const bars=content.split("<g data-vm=").slice(1);
  assert.equal(bars.length,pairs.length);
  for(const [i,b] of bars.entries()){
   assert.ok(b.includes('data-vi="'+i+'"')&&b.includes('data-vc="'+(side+1)+'"'));
   assert.ok(b.includes(">"+pairs[i][0]+"</text>"));
   assert.ok(b.includes(">"+pairs[i][side+1]+"</text>"));
   assert.equal(/font-weight="820"/.test(b),i===row);
   const width=Number(b.match(/<rect [^>]*width="([\d.]+)"/)?.[1]);
   assert.ok(width>0);
   widths.push(width/Number(pairs[i][side+1]));
  }
 }
 assert.ok(Math.max(...widths)-Math.min(...widths)<.001,"one physical zero scale across the two sides");
}
for(const [columns,rows,context] of [
 [pairHead,pairs,"Before and after"],
 [pairHead,pairs,"Which category had the largest percentage increase from before to after?"],
 [pairHead,[["A","5","10"],["B","3","8"]],beforeAfter],
 [pairHead,[["A","-1","10"],["B","7","5"]],beforeAfter],
 [pairHead,[["A","1","500"],["B","2","700"]],beforeAfter],
 [pairHead,[["A","10","10"],["B","12","10"]],beforeAfter],
 [["Name","Before (kg)","After (m)"],pairs,beforeAfter],
 [["Name","Before","Forecast"],pairs,beforeAfter],
 [["Name","Before","After (kg)"],pairs,beforeAfter],
 [["Name","Before (°C)","After (°C)"],pairs,beforeAfter],
 [["Name","Previous owner","After"],pairs,beforeAfter],
 [["항목","기준값","실적"],pairs,"전후 비교에서 가장 크게 증가한 항목은 무엇인가"]
]){
 const p=await prepare(columns,rows,context);
 assert.equal(p?.selection?.recipe,undefined,columns.join("/"));
 assert.ok(!p?.candidates.some(s=>s.includes("data-recipe")),columns.join("/"));
}
const afterOnly=api.profile(["Name","After"],pairs.map(([name,,v])=>[name,v]),undefined,undefined,true);
assert.notEqual(afterOnly?.sourceRoles[1],"value","paired header aliases must not create stray comparison rights");
console.log(JSON.stringify({completePairs:3,counterexamples:12,aliases:"contextual"}));

assert.equal(typeof api.measuredDecisions,"function","real output can revise a layout recommendation");
const box=(left,top,width,height)=>({left,top,width,height});
const thin=Array.from({length:31},(_,i)=>box(10,i*6,30,2));
const assess=(id,facts)=>api.evaluate(id,facts).active.map(x=>x.id);
assert.deepEqual(assess("bar-horizontal",api.measuredFacts("bar-horizontal",thin)),[4]);
assert.deepEqual(assess("bar-horizontal",api.measuredFacts("bar-horizontal",thin.map(t=>({...t,height:5})))),[]);
assert.equal(api.measuredFacts("bar-horizontal",[]).thinBars,undefined);
assert.equal(api.measuredFacts("bar-horizontal",[box(0,0,0,0)]).thinBars,undefined);
assert.equal(api.measuredFacts("marimekko",[box(0,0,5,4)]).tinyCells,true);
assert.equal(api.measuredFacts("scatter",[box(1,1,8,8),box(4,3,8,8)]).overlapPoints,true);
assert.equal(api.measuredFacts("scatter",[box(1,1,8,8),box(10,10,8,8)]).overlapPoints,false);
const lines=Array.from({length:7},(_,i)=>[[10,10*i],[20,10*i+2]]);
assert.deepEqual(assess("line",api.measuredFacts("line",[],lines)),[]);
lines[0][1][1]=45;
assert.deepEqual(assess("line",api.measuredFacts("line",[],lines)),[77]);
assert.equal(api.measuredFacts("line",[],[[[1,1]],[]]).lineOverlap,undefined);
const chart={dataset:{viz:"ztd:barRace"},querySelectorAll:()=>[],querySelector:()=>null};
const area={querySelectorAll:()=>[chart]};
assert.ok(api.measuredDecisions(area,true).reasons.includes("veto:72"));
assert.deepEqual(api.measuredDecisions(area,false).reasons,[]);
assert.equal(api.measuredDecisions(area).checks.find(c=>c.id===72).state,"unknown");
const sides=[0,1].map(side=>({heading:pairHead[side+1],rows:pairs.map(([name,...v],i)=>({
 name,cell:v[side],x:10+side*400,y:i*40+90,width:Number(v[side])*2,height:18,
 emphasized:i===1,visible:true
}))}));
const [pairedSource]=decide(pairHead,pairs,beforeAfter);
const pairedProof={profile:pairedSource,pair:{row:1,maximum:93}};
assert.deepEqual(api.compareSides(sides,pairedProof),[]);
assert.ok(api.compareSides(sides.slice(1),pairedProof).includes("recipe:both-sides"));
for(const [change,why] of [
 [{x:10},"alignment"],[{cell:"56"},"source"],[{name:"wrong"},"source"],
 [{emphasized:true},"same-focus"],[{width:48},"common-zero-scale"],[{visible:false},"hidden"]
]){
 const changed=structuredClone(sides);
 Object.assign(changed[1].rows[0],change);
 assert.ok(api.compareSides(changed,pairedProof).includes("recipe:"+why),why);
}
const differentUnit=structuredClone(sides);
differentUnit[1].heading="After (kg)";
assert.ok(api.compareSides(differentUnit,pairedProof).includes("recipe:source"));
const bothWrong=structuredClone(sides);
bothWrong.forEach(s=>s.rows.forEach((r,i)=>{r.emphasized=i===0}));
assert.ok(api.compareSides(bothWrong,pairedProof).includes("recipe:same-focus"));
console.log(JSON.stringify({observedRules:[4,72,77],pairedCounterexamples:9,staticOutput:"tri-state"}));

for(const [columns,rows,context,expected] of [
 [pairHead,pairs,beforeAfter,"before-after-two-up"],
 [["항목","변경 전(명)","변경 후(명)"],pairs,"전후 비교에서 가장 크게 증가한 항목은 무엇인가","before-after-two-up"],
 [head,history,"**마지막 달**에 감소한 지역은 어디인가","last"],
 [head,history,"Which regions fell in the last month?","last"],
 [["지역","월","신청(명)"],history,"마지막 달에 감소한 지역은 어디인가?","last"],
 [["Region","월","신청(명)"],history,"마지막 달에 감소한 지역은 어디인가?","last"],
 [["항목","변경 전(명)","변경 후(명)"],[["북부","50","57"],["중부","65","93"],["남부","80","73"]],"전후 비교에서 가장 크게 증가한 항목은 무엇인가","before-after-two-up"]
]){
 const groups=await api.parseNote("## "+context+"\n\n"+table(columns,rows),{},{...api.DEFAULT_SETTINGS,externalImages:false});
 const group=groups.find(g=>g.blocks.some(b=>b.kind==="table")),block=group.blocks.find(b=>b.kind==="table");
 const book=new api.FigureBook({});
 book.anchor=group.semantic.id;
 const result=await api.prepareCharts(block,"chart",book,group.heading,0,"sparse",false,"combined");
 assert.equal(result.selection.recipe??result.selection.focus?.mode,expected,group.heading);
 if(expected==="last")assert.deepEqual(result.selection.focus.labels,["부산","대전"]);
}
console.log(JSON.stringify({parsedHeadings:7}));

const factsFor=(head,rows)=>{
 const p=api.profile(head,rows,undefined,undefined,true);
 assert.ok(p,head.join("/"));
 return api.profileFacts(p,{},false,false);
};
const flow=rows=>factsFor(["From","To","Count"],rows);
const chain=[["B","C","7"],["A","B","10"],["C","D","4"]];
const sequence=flow(chain);
assert.equal(sequence.onePath,true);
assert.equal(sequence.onlyLoss,true);
assert.equal(sequence.cycle,false);
assert.equal(sequence.returns,false);
assert.equal(sequence.oneWayStages,true);
assert.ok(assess("sankey",sequence).includes(194));
assert.deepEqual(sequence,flow(chain.slice().reverse()));
assert.equal(flow([["A","B","10"],["B","C","11"]]).onlyLoss,false);
assert.equal(flow([["A","B","10"]]).onlyLoss,undefined);
assert.equal(flow([["A","B","10"],["C","D","4"]]).onePath,false);
const duplicate=flow([...chain,chain[0]]);
assert.equal(duplicate.branches,false);
assert.equal(duplicate.onlyLoss,undefined,"a repeated edge is not an additive claim");
const loop=flow([...chain,["D","A","2"]]);
assert.equal(loop.onePath,false);
assert.equal(loop.returns,true);
assert.equal(loop.cycle,true);
assert.equal(loop.oneWayStages,false);
assert.ok(assess("funnel",loop).includes(201));
const split=flow([...chain,["B","E","3"]]);
assert.equal(split.branches,true);
assert.equal(split.onePath,false);
assert.equal(split.cycle,false);
assert.equal(split.onlyLoss,undefined);
assert.equal(split.oneWayStages,true);
const merged=flow([["A","C","5"],["B","C","8"],["C","D","12"]]);
assert.equal(merged.branches,false);
assert.equal(merged.onePath,false);
assert.equal(merged.oneWayStages,true);
assert.equal(merged.onlyLoss,undefined);
const disjointLoops=flow([["A","B","5"],["B","A","4"],["C","D","9"],["D","C","1"]]);
assert.equal(disjointLoops.cycle,false,"two cycles must not be called a single circuit");
assert.equal(disjointLoops.returns,true);
assert.equal(flow([...chain,["A","D","4"]]).oneWayStages,false,"an edge skipping levels is not a staged link");
const repeated=Array.from({length:8},(_,i)=>[i<3?"A":"B",String(i+1)]);
const grouped=factsFor(["Group","Count"],repeated);
assert.equal(grouped.maxGroupCount,5);
assert.ok(assess("boxplot",grouped).includes(143));
assert.equal(factsFor(["Group","Count"],repeated.concat(Array.from({length:20},(_,i)=>["A",String(i+40)]))).maxGroupCount,23);
const grid=[["A","east","5"],["A","west","6"],["B","east","8"],["B","west","7"]];
assert.equal(factsFor(["Name","Group","Count"],grid).categoricalGrid,true);
assert.equal(factsFor(["Name","Group","Count"],grid.slice(1)).categoricalGrid,false);
assert.equal(factsFor(["Name","Parent"],[["A","X"],["B","X"],["C","Y"]]).levels,2);
const timeFields=["Name","Start","End"];
const days=[["A","2026-05-01","2026-05-01"],["B","2026-06-03","2026-06-03"]];
assert.equal(factsFor(timeFields,days).pointEvents,true);
assert.equal(factsFor(timeFields,days).duration,false);
const intervals=[["A","2026-05-01","2026-05-28"],["B","2026-06-03","2026-06-24"]];
assert.equal(factsFor(timeFields,intervals).duration,true);
assert.equal(factsFor(timeFields,intervals).pointEvents,false);
assert.equal(factsFor(timeFields,[days[0],intervals[1]]).duration,undefined);
assert.equal(factsFor(timeFields,[["A","2025","2025"],["B","2026","2026"]]).pointEvents,undefined);
assert.equal(factsFor(["Date","Open","High","Low","Close"],[["2026-03-01","21","25","20","23"],["2026-03-02","20","25","19","24"]]).financial,true);
assert.equal(factsFor(["Name","X","Y"],[["A","1","2"],["B","4","8"],["C","9","7"]]).observedBivariate,true);
assert.equal(factsFor(pairHead,pairs).observedBivariate,undefined);
assert.equal(api.measuredFacts("bubble",[box(2,3,12,12),box(7,9,12,12)]).circleOverlap,true);
assert.equal(api.measuredFacts("symbol-map",[box(1,3,10,10),box(11,3,10,10)]).circleOverlap,false);
assert.equal(api.measuredFacts("symbol-map",[]).circleOverlap,undefined);
for(const k of ["onePath","oneWayStages","returns","cycle","onlyLoss","maxGroupCount","categoricalGrid","levels","pointEvents","duration","financial","observedBivariate"])
 assert.equal(data.producers[k],"profile",k);
assert.equal(data.producers.circleOverlap,"render");
console.log(JSON.stringify({topology:"path, loss, branch, merge, return, duplicate",dates:"point, span, mixed, partial",grid:"complete, sparse",circleOverlap:"observed"}));
