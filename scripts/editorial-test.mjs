import assert from "node:assert/strict";
import {build} from "esbuild";


const source = await build({stdin:{resolveDir:process.cwd(),contents:[
  'export {structured,listOverview,listChoice} from "./studies/reading/editorial"',
  'export {parseNote} from "./src/v2/source"',
  'export {DEFAULT_SETTINGS} from "./src/settingsDefaults"',
  'export {combine} from "./studies/section/compose"',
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
const treatments=blocks=>api.readingPolicy(doc(blocks)).editorial(blocks.map(b=>b.html),new Set(),28)[0];
const textOf=html=>html.replace(/<[^>]*>/gu,"");
function composed(blocks,locked=()=>undefined){
 const g=doc(blocks.map((b,i)=>({...b,node:{source:{start:i,end:i+1,tokenLevel:0,token:"paragraph_open"},...b.node}})));
 g.structure50={tree:{from:-1,own:blocks.map((_,i)=>i),children:[]},charts:[],breaks:[]};
 g.sectionIndex={owners:blocks.map(()=>-1),families:[],cues:{}};
 const policy=api.readingPolicy(g);
 return policy.rank(api.combine(blocks.map(()=>[]),g,28,"adaptive",i=>"b"+i,locked,new Map(),[],policy))[0];
}
check("a short standalone author paragraph has measured typography without a new assertion",()=>{
 const body=flow("A quiet afternoon beside the river.");
 const picks=treatments([body]).filter(c=>c.shape==="editorial-turn");
 assert.ok(picks.length>=2);
 assert.ok(picks.every(c=>!c.figure&&textOf(c.html)===textOf(body.html)));
 // The shipped 5.2.0 lead is a DIV containing a P. Both names are part
 // of the stored identity and text run map, even when the prose is short.
 for(const candidate of [body,flow("The <strong>nearest</strong> station.")]){
   const turns=treatments([candidate]).filter(c=>c.shape==="editorial-turn");
   assert.ok(turns.length);
   assert.ok(turns.every(c=>/^<div\b[^>]*><p\b[^>]*>[^]*<\/p><\/div>$/u.test(c.html)));
   assert.ok(turns.every(c=>textOf(c.html)===textOf(candidate.html)));
 }
 for(const b of [flow("According to Alex, the river is quiet."),flow("<code>answer</code>"),{...body,restricted:true},{...body,superseded:true}])
   assert.equal(treatments([b]).length,0);
 assert.equal(treatments([body,flow("The trees cast shadows.")]).length,0);
});
check("a paragraph with several sentences keeps the passage layout available",()=>{
 for(const text of ["Light crossed the window. The shadow reached the door.",
     "물이 먼저 빠졌다. 모래가 천천히 드러났다."]){
   const group=doc([flow(text)]);
   assert.equal(api.readingPolicy(group).standalone.has(0),false);
   assert.ok(!treatments(group.blocks).some(c=>c.shape==="editorial-turn"));
 }
 assert.ok(api.readingPolicy(doc([flow("The rope is 1.5 metres long.")])).standalone.has(0));
});
check("inline emphasis stays precisely on the authored words and keeps its links",()=>{
 for(const tag of ["strong","mark","em"]){
   const marked='<'+tag+'>coastal route</'+tag+'>';
   const blocks=[flow("Start here."),flow('Walk the <a href="#map">'+marked+'</a> after lunch.'),flow("Finish here.")];
   const pick=treatments(blocks).find(c=>c.end===3&&c.shape==="editorial-proof");
   assert.ok(pick);
   assert.equal(textOf(pick.html),blocks.map(b=>textOf(b.html)).join(""));
   assert.ok(pick.html.includes('href="#map"'));
   // The editor uses the enclosing tag sequence to reattach saved text runs.
   assert.ok(pick.html.replace(/<(strong|em|mark) [^>]*>/gu,"<$1>").includes('<a href="#map">'+marked+'</a>'));
   assert.match(pick.html,/Walk the [\s\S]*asu-focus[\s\S]*coastal route/);
   assert.doesNotMatch(pick.html,/<p class="asu-focus"/);
 }
});
check("long same-owner prose can flow into two columns without inventing a comparison",()=>{
 const paragraphs=["Morning","Midday","Afternoon","Evening"].map(t=>flow(t+" notes from the field. A second observation remains part of the same entry and has its own emphasis."));
 const exact=composed(paragraphs).find(x=>x.shape==="s51-split"&&x.end===4);
 assert.ok(exact&&!exact.figure&&!exact.claims?.length);
 assert.equal(textOf(exact.html),paragraphs.map(b=>textOf(b.html)).join(""));
 assert.equal(exact.html.match(/class="s51-card"/gu)?.length,2);
 assert.ok(!composed(paragraphs.slice(0,2)).some(x=>x.shape==="s51-split"));
 const locked=paragraphs.map((p,i)=>i===1?{...p,restricted:true}:p);
 assert.ok(!composed(locked).some(x=>x.end===4));
});
check("sibling quotations and callouts keep their own frames at the same width",()=>{
 for(const callout of [false,true]){
   const blocks=["First witness","A much longer account from the second witness"].map(label=>({
     kind:"flow",restricted:true,html:'<blockquote'+(callout?' class="asu-callout"':'')+'><p>'+label+'</p></blockquote>',
     ...(callout?{semantics:{graph:{callout:"note",units:[]}}}:{})
   }));
   const pick=composed(blocks).find(c=>c.shape==="s51-even"&&c.end===2);
   assert.ok(pick);
   assert.match(pick.html,/--s51-left:50fr;--s51-right:50fr/);
   assert.equal(textOf(pick.html),blocks.map(b=>textOf(b.html)).join(""));
   assert.ok(blocks.every(b=>pick.html.includes(b.html))&&!pick.figure);
   assert.ok(!composed(blocks,(_,i)=>i===1?{kind:"approved",length:1}:undefined).some(c=>c.end===2));
 }
});
check("a page bond allows columns while qualifications and captions stay with their owner",()=>{
 const list={kind:"list",start:4,items:["North","South"]};
 const blocks=[flow("Which sites?"),list];
 assert.deepEqual(api.readingPolicy(doc(blocks)).together,[1]);
 const pick=composed(blocks).find(c=>c.shape==="s51-split"&&c.end===2);
 assert.ok(pick);
 assert.match(pick.html,/<ol start="4"><li>North<\/li><li>South<\/li><\/ol>/);
 assert.ok(pick.html.indexOf("Which sites?")<pick.html.indexOf("North"));
 const image={kind:"flow",html:'<img alt="Map">',media:[{actualWidth:540,actualHeight:420}]};
 for(const pair of [[list,flow("Only on weekends.")],[image,flow("Survey map.")]])
   assert.ok(!composed(pair).some(c=>c.extent?.columns>1));
});
check("a list overview shows every complete item once, with no longest-item award",()=>{
 const b={kind:"list",start:null,node:{role:"definition"},items:["A: <em>First</em>","B: A much longer detail","C: End"]};
 const html=api.listOverview(b);
 assert.equal(textOf(html),b.items.map(textOf).join(""));
 assert.equal(html.match(/role="listitem"/g)?.length,3);
 assert.doesNotMatch(html,/item key/);
 const grid={...edge(2,3,"ordered-grid"),html:"grid"};
 assert.equal(api.listChoice(b,[grid])?.html,html);
 assert.equal(api.listChoice(b,[]),undefined);
 assert.equal(api.listChoice(b,[{...grid,figure:{}}]),undefined);
 assert.equal(api.listChoice(b,[{...grid,end:4}]),undefined);
 for(const change of [{start:2},{branches:[{}]},{restricted:true},{media:[{}]}])
   assert.equal(api.listOverview({...b,...change}),undefined);
});
const specimens=await api.parseNote([
 "## Notes","A **short** line with ==two== marks.","## Accounts",
 "> [!note] North\n> First report.","> [!tip] South\n> Second report.",
 "## Definitions","- Delta: One\n- Foxtrot: Two\n- Golf: Three"
].join("\n\n"),{},{...api.DEFAULT_SETTINGS,externalImages:false});
check("the Markdown parser preserves two accents, distinct callout owners and intact list entries",()=>{
 const [paragraph,accounts,definitions]=specimens;
 const turn=treatments(paragraph.blocks)[0];
 assert.equal(turn?.html.match(/class="asu-focus"/g)?.length,2);
 assert.equal(textOf(turn.html),"A short line with two marks.");
 const cols=composed(accounts.blocks).find(c=>c.shape==="s51-even");
 assert.ok(cols&&accounts.blocks.every(b=>cols.html.includes(b.html)));
 assert.equal(cols.html.match(/data-callout=/g)?.length,2);
 assert.equal(textOf(api.listOverview(definitions.blocks[0])),"Delta: OneFoxtrot: TwoGolf: Three");
});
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
