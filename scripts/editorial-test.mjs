import assert from "node:assert/strict";
import {build} from "esbuild";


const source = await build({stdin:{resolveDir:process.cwd(),contents:[
  'export {structured} from "./studies/reading/editorial"',
  'export {readingPolicy} from "./src/v3/readingPolicy"',
  'export {selection,allocate,stageTask,reopenWindows} from "./studies/reading/search"',
  'export {taskGaps} from "./studies/reading/task-tree"',
  'export {slideIntent} from "./studies/reading/slide-intent"',
  'export {nativeSurfaces,prefixSurfaces} from "./studies/reading/reserve"',
  'export {readPath,footprint} from "./studies/reading/spread"',
].join("\n")},plugins:[{name:"test-host",setup(b){
  b.onResolve({filter:/^obsidian$/},()=>({path:"test",namespace:"host"}));
  b.onLoad({filter:/.*/,namespace:"host"},()=>({contents:"export class PluginSettingTab{};export class Setting{};export class Notice{};export const normalizePath=x=>x;export class TFile{};export const requestUrl=()=>{throw Error('remote request')}"}));
}}],footer:{js:"//# sourceURL=page-routing-test.js"},bundle:true,format:"esm",platform:"node",write:false});
const api=await import("data:text/javascript;base64,"+Buffer.from(source.outputFiles[0].contents).toString("base64"));
let failed=0;
function check(name,test){
 try {test();console.log("PASS",name)}
 catch(e){failed++;console.log("FAIL",name,e.message.slice(0,240))}
}
const flow=html=>({kind:"flow",html:"<p>"+html+"</p>"});
const doc=blocks=>({heading:"",name:"",blocks});
const edge=(start,end,shape,cost=0)=>({start,end,shape,cost,html:shape,benefit:0,foot:shape});
check("same editorial alignment can win on three consecutive pages",()=>{
 const path=api.readPath([[edge(0,1,"aligned"),edge(0,1,"other",2)]],["aligned","aligned"]);
 assert.equal(path[0].shape,"aligned");
});
check("an unrendered reservation cannot win against an observed route",()=>{
 const path=api.readPath([[{start:0,end:1,cost:0,shape:"",verdict:{status:"unknown",reasons:["native-pending"],risk:0}},edge(0,1,"observed",340)]],[],0,{measuredOnly:true});
 assert.equal(path[0].shape,"observed");
});
check("no synthetic page if every native region has yet to be priced",()=>{
 const trail=[],review={keep:new Set(),obligations:[],fences:new Set(),measuredOnly:true,assess(){throw Error("no probes expected")}};
 const path=api.allocate([[],[]],[],()=>undefined,[],[],{},"dense",trail,true,undefined,review);
 assert.equal(path.length,0);
 const measured=review.realize([{start:0,end:2,pageEnds:[1,1,2],verdict:{status:"pass",risk:0,reasons:[]}}],[]);
 assert.deepEqual(measured.flatMap(e=>e.pageEnds),[1,1,2]);
});
check("plain numbers do not license an automatic drawing",()=>{
 const source=doc([flow("Hours fell from 23 to 14.")]);
 source.structure50={tree:{from:-1,own:[0],children:[]},charts:[{first:0,last:0,reading:{kind:"prose"},license:{ok:true,sourceOccurrenceId:"foo",labels:["AA","BB"],values:[23,14]}}],breaks:[]};
 assert.equal(api.readingPolicy(source).admit("foo"),false);
});
check("a shared decision stays with its two premises and its limitation",()=>{
 const g=doc([flow("The first site saved 42 hours."),flow("The second site saved 31 hours."),flow("Therefore we must approve the expansion."),flow("Only if the trial is renewed.")]);
 const r=api.readingPolicy(g);assert.deepEqual(r.together,[1,2,3]);assert.deepEqual(r.boundaries,[]);
});
check("a closing line can be emphasized without being extracted or copied",()=>{
 const g=doc([flow("Evidence A"),flow("Evidence B"),flow("Therefore we must approve the expansion.")]);
 const r=api.readingPolicy(g);
 const row=r.editorial?.(g.blocks.map(b=>b.html),new Set(),28)?.[0]??[];
 const pick=row.find(x=>x.end===3&&x.html.includes("asu-focus"));
 assert.ok(pick,"missing measured in-place emphasis");
 assert.equal(pick.html.replace(/<[^>]*>/gu,""),"Evidence AEvidence BTherefore we must approve the expansion.");
 assert.ok(pick.html.indexOf("asu-focus")>pick.html.indexOf("Evidence B"));
});
check("a question introducing data stays attached and cannot be an independent hook",()=>{
 const g=doc([flow("Which one?"),flow("A 42%"),flow("B 37%")]);
 const r=api.readingPolicy(g);assert.ok(r.together.includes(1));
 assert.ok(!(r.editorial?.(g.blocks.map(b=>b.html),new Set(),28)?.[0]??[]).some(x=>x.end===1&&x.shape==="editorial-turn"));
});
check("new question with its own following support creates a real transition",()=>{
 const g=doc([flow("What changed?"),flow("Volume rose 12%."),flow("Who was affected?"),flow("The sample included 76 people.")]);
 const r=api.readingPolicy(g);assert.deepEqual(r.boundaries,[2]);assert.deepEqual(r.together,[1,3]);
});
check("a bare question mark and a quotation cannot force an unproved boundary",()=>{
 const g=doc([flow("Why?"),{kind:"flow",html:"<blockquote>Who approved it?</blockquote>"}]);
 assert.deepEqual(api.readingPolicy(g).boundaries,[]);
});
check("a locked source gap cannot be annexed by a neighboring composition",()=>{
 const r=api.readingPolicy(doc([flow("A"),flow("B"),flow("C")]));
 assert.ok(!(r.editorial?.(["<p>A</p>",undefined,"<p>C</p>"],new Set(),28)?.[0]??[]).some(x=>x.end>1));
});
check("parallel sections can close on one in-place line without putting it under the last owner",()=>{
 const g={...doc([{kind:"flow",html:"<h3>Count</h3>"},flow("We observed the crowd."),{kind:"flow",html:"<h3>Duration</h3>"},flow("The interval was stable."),flow("Therefore we must approve the new service.")]),heading:"<h2>What did we learn?</h2>"};
 const policy=api.readingPolicy(g),r=policy.editorial(g.blocks.map(b=>b.html),new Set(),28);
 assert.ok(r[0].some(x=>x.end===5&&x.shape==="editorial-series"),"missing whole parallel treatment");
 assert.deepEqual(policy.together,[1,2,3,4]);
});
check("the same final recommendation must not annex the prior independent request",()=>{
 const g={...doc([{kind:"flow",html:"<h3>Water</h3>"},flow("We must approve the river survey."),{kind:"flow",html:"<h3>Trains</h3>"},flow("The interval was stable."),flow("Therefore we must approve the new service.")]),heading:"<h2>What did we learn?</h2>"};
 const r=api.readingPolicy(g).editorial(g.blocks.map(b=>b.html),new Set(),28);
 assert.ok(!r[0].some(x=>x.shape==="editorial-series"));
});
check("a complete comparison list and a verified tabular island retain their original rights",()=>{
 const list={kind:"list",start:null,items:["N 34%","S 13%"]};
 const g=doc([flow("Share by site:"),list]);
 const p={first:0,last:1,siblings:true,reading:{kind:"list",rows:[{},{}]},license:{ok:true,labels:["N","S"],values:[34,13]}};
 assert.equal(api.structured(g,p),true);
 assert.equal(api.structured(g,{...p,item:0}),false);
 assert.equal(api.structured({...g,blocks:[flow("Share"),{...list,items:[...list.items,"E"]}]},p),false);
 assert.equal(api.structured({...g,blocks:[{...flow("Share"),restricted:true},list]},p),false);
 assert.equal(api.structured(doc([flow("N S")]),{...p,last:0,siblings:undefined,card:{count:2},reading:{kind:"table"}}),true);
 assert.equal(api.structured(doc([flow("N S")]),{...p,last:0,siblings:undefined,reading:{kind:"table"}}),false);
});
check("a claim local to the last branch stays there without an explicit wrap-up",()=>{
 const g={...doc([{kind:"flow",html:"<h3>Rivers</h3>"},flow("The river was safe."),{kind:"flow",html:"<h3>Trains</h3>"},flow("The interval was stable."),flow("We must improve train access.")]),heading:"<h2>What did we learn?</h2>"};
 const r=api.readingPolicy(g).editorial(g.blocks.map(b=>b.html),new Set(),28);
 assert.ok(!r[0].some(x=>x.shape==="editorial-series"));
});
check("manual permission is scoped to the saved assertion",()=>{
 const g=doc([flow("Hours fell from 23 to 14."),flow("Hours fell from 21 to 15.")]);
 g.structure50={tree:{from:-1,own:[0,1],children:[]},charts:["a","b"].map((key,i)=>({first:i,last:i,reading:{kind:"prose"},license:{ok:true,sourceOccurrenceId:key,labels:["AA","BB"],values:[23,14]}})),breaks:[]};
 const r=api.readingPolicy(g,new Set(["b"]));
 assert.equal(r.admit("a"),false);assert.equal(r.admit("b"),true);
});
if(failed)process.exitCode=1;
