import assert from "node:assert/strict";
import {build} from "esbuild";


const source = await build({stdin:{resolveDir:process.cwd(),contents:[
  'export {agrees,provedGroups,replayComponents,physicalEvidence} from "./studies/reading/physical"',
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

const pass=(...satisfied)=>({status:"pass",reasons:[],risk:0,satisfied});
const task={id:"t",start:0,end:2,required:[0,1]};
const sheet=(first,end,ids=[],slices)=>({verdict:{first,end,slices,...pass(...ids)}});
function route(sheets,duty=task){
 let stats;
 const end=sheets.at(-1).verdict.end;
 const measured={start:0,end,shape:"native-measured",cost:0,pageEnds:sheets.map(s=>s.verdict.end),sheets,verdict:pass("t")};
 const rows=Array.from({length:end},(_,k)=>k?[]:[measured]);
 const path=api.readPath(rows,[],0,{measuredOnly:true,requireReceipt:true,obligations:[duty],summary:r=>{stats=r}});
 assert.equal(path.length,1);
 return stats;
}
assert.equal(route([sheet(0,2,["t"]),sheet(1,3)]).split,1,"overlap inside an occurrence is a physical split even for different end points");
assert.equal(route([sheet(0,2,[]),sheet(2,3,["t"])]).unresolved,1,"a summary or a different sheet cannot certify the first sheet");
assert.equal(route([sheet(0,2,["t"]),sheet(2,3)]).unresolved,0,"one intact obligation need not occupy the whole run");
assert.equal(route([sheet(0,2,["t"],[{block:1,from:0,to:2}]),sheet(1,2,["t"],[{block:1,from:2,to:4}])]).unresolved,1);
assert.equal(route([sheet(0,2,["t"]),sheet(1,2),sheet(1,2)]).pages,3);
const notes=["What changed?","Volume rose 12%.","Only on weekends."].map(t=>({kind:"flow",html:"<p>"+t+"</p>"}));
const group={name:"",heading:"",blocks:notes};
const policy=api.readingPolicy(group);
assert.ok(policy.obligations.some(x=>x.start===0&&x.end===3&&x.required.length===3),"the question and its qualified evidence have one identity");
const choice=(start,end,cost,foot)=>({start,end,shape:"table",foot,verdict:pass(),cost});
const at=(owner,x)=>"columns:"+JSON.stringify([owner,[x,600]]);
const first=choice(0,1,0,at("a",100));
const next=(owner)=>api.readPath([[first],[choice(1,2,0,at(owner,370)),choice(1,2,1,at(owner,100))]],[],0,{measuredOnly:true})[1].foot;
assert.equal(next("a"),at("a",100));
assert.equal(next("b"),at("b",370));
const item=(text,x,y)=>({text,kind:"text",size:24,weight:400,box:{x,y,w:80,h:20}});
const groupProof={id:"joint",sharedClosing:true,branches:[0,2],words:["west","1","east","2","both"]};
const ink=[item("West",0,0),item("1",0,30),item("East",120,0),item("2",120,30),item("Both",0,80)];
assert.deepEqual(api.provedGroups([groupProof],ink),["joint"]);
const stolen=structuredClone(ink);stolen[1].box.x=120;stolen[3].box.x=0;
assert.deepEqual(api.provedGroups([groupProof],stolen),[],"CSS-only evidence swap");
assert.deepEqual(api.provedGroups([groupProof],ink.slice(0,-1)),[]);
assert.deepEqual(api.provedGroups([groupProof],[...ink.slice(0,-1),item("Both",240,20)]),[]);
assert.deepEqual(api.provedGroups([{id:"note",words:["1","2"],conditions:[1]}],[ink[1],ink[3]]),[]);
const goal={id:"w",words:["a","b","c","d"],conditions:[3]};
const order=coords=>api.provedGroups([goal],coords.map(([x,y],i)=>item(goal.words[i],x,y)));
assert.deepEqual(order([[0,115],[0,80],[0,10],[0,45]]),[],"conclusion placed before support");
assert.deepEqual(order([[0,45],[0,10],[0,80],[0,115]]),[],"reversed premises");
assert.deepEqual(order([[100,0],[100,40],[0,0],[0,40]]),[],"right column placed first");
assert.deepEqual(order([[0,0],[0,40],[100,0],[100,40]]),["w"],"two ordered tracks");
assert.equal(api.agrees([sheet(0,2,["t"])],[sheet(0,2,[])]),false);
assert.equal(api.agrees([sheet(0,1,[],[{block:0,from:0,to:2}])],[sheet(0,1,[],[{block:0,from:2,to:4}])]),false);
assert.deepEqual([...api.replayComponents([{start:0,end:1},{start:1,end:2},{start:2,end:4}],new Set([1,2]),new Set([2]))],[[0,2],[2,4]]);
assert.equal(api.physicalEvidence([sheet(0,1),sheet(2,3)],0,3,[1,3]),undefined);
assert.equal(api.physicalEvidence([sheet(0,1,[],[{block:0,from:0,to:NaN}])],0,1,[1]),undefined);
console.log("PASS physical page receipts, fragments, evidence ownership and compatible column tracks");
