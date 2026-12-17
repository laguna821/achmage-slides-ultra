import assert from "node:assert/strict";
import {build} from "esbuild";


const source = await build({stdin:{resolveDir:process.cwd(),contents:[
  'export {antecedentGuard} from "./studies/reading/comparisons"',
  'export {crosscheckColumn} from "./studies/document/projection"',
  'export {FigureBook} from "./src/v2/edits"',
  'export {slideVerdict} from "./studies/reading/slide-verdict"',
  'export {openTail,preservesJoin,agrees,provedGroups,replayComponents,physicalEvidence} from "./studies/reading/physical"',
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


// A table can verify an entire displayed series without licensing every
// numeral in the caption. An unbound assertion must never leave its table.
{
 const sample={head:["Week","Volume","Revenue"],rows:[["W1","120","330"],["W2","84","225"],["W3","60","187"]]};
 const labels=["W1","W3"],values=["120","60"];
 assert.deepEqual(api.crosscheckColumn(sample,"Volume",labels,values),{column:1,rows:[0,2]});
 assert.equal(api.crosscheckColumn(sample,"Volume",labels,["60","120"]),undefined);
 assert.equal(api.crosscheckColumn(sample,"Revenue",labels,values),undefined);
 assert.equal(api.crosscheckColumn(sample,"Volume",["W1","W1"],["120","120"]),undefined);
 assert.equal(api.crosscheckColumn({...sample,rows:[...sample.rows,sample.rows[0]]},"Volume",labels,values),undefined);
 assert.equal(api.crosscheckColumn({...sample,head:["Week","Volume","Volume"]},"Volume",labels,values),undefined);
 const units={head:["Site","Distance","Unit"],rows:[["N","8","m"],["S","13","m"]]};
 assert.equal(api.crosscheckColumn(units,"Distance",["N","S"],["8km","13km"]),undefined);
 assert.deepEqual(api.crosscheckColumn(units,"Distance",["N","S"],["8m","13m"]),{column:1,rows:[0,1]});
 const rate={head:["Batch","Retention rate"],rows:[["N","82%"],["S","97%"],["All","89%"]]};
 for(const prior of ["Do not compare these figures.","These values are wrong.","The figures were withdrawn.","These figures are hypothetical.","서로 다른 분모를 적용했습니다.","서로 다른 단위로 표시합니다."]){
   assert.equal(api.antecedentGuard(prior,true),"qualified-antecedent");
 }
 assert.equal(api.antecedentGuard("두 팀은 서로 다른 작업실에서 근무했다.",true),"detached-contrast");
 assert.equal(api.antecedentGuard("두 팀은 서로 다른 작업실에서 근무했다.",false),"qualified-antecedent");
 assert.equal(api.crosscheckColumn({...rate,head:["Batch","Corporate"]},"Rate",["N","S"],["82%","97%"]),undefined);
 assert.equal(api.crosscheckColumn({head:["Site","Rate","Failure rate"],rows:[["North","18%","82%"],["South","3%","97%"]]},"Rate",["North","South"],["82%","97%"]),undefined);
 assert.deepEqual(api.crosscheckColumn(rate,"Rate",["N","S"],["82%","97%"]),{column:1,rows:[0,1]});
 assert.equal(api.crosscheckColumn(rate,"Failure rate",["N","S"],["82%","97%"]),undefined);
 assert.equal(api.crosscheckColumn(rate,"Rate",["N","S"],["82","97"]),undefined);
 assert.equal(api.crosscheckColumn({...rate,head:["Batch","Rate","Share"],rows:rate.rows.map(([k,v])=>[k,v,v])},"Rate",["N","S"],["82%","97%"]),undefined);
}

const pass=(...satisfied)=>({status:"pass",reasons:[],risk:0,satisfied});
// A page transition already has a price. A resolved slide must not win
// solely because it crams the entire interval onto one sheet.
{
 const edge=(start,end,cost,shape,foot)=>({start,end,cost,shape,foot,verdict:pass(),pageEnds:[end]});
 const flat=edge(0,2,177,"native-source","stream"),left=edge(0,1,38,"s51-split","pair"),right=edge(1,2,35,"s51-siblings","matrix");
 const routeFor=(cost,extra={})=>api.readPath([[{...flat,cost},left],[right]],[],0,{measuredOnly:true,compact:true,...extra});
 assert.deepEqual(routeFor(177),[left,right]);
 assert.equal(routeFor(73).length,1);
 assert.equal(routeFor(177,{keep:new Set([1])}).length,1);
 assert.equal(routeFor(177,{fences:new Set([1])}).length,2);
 const unresolved={...edge(0,1,139,"plain","stream"),verdict:{status:"unknown",reasons:["unresolved-intent"],risk:11}};
 const move=e=>({...e,start:e.start+1,end:e.end+1,pageEnds:[e.end+1]});
 const choices=[[unresolved],[move(flat),move(left)],[move(right)]];
 assert.deepEqual(api.readPath(choices,[],0,{measuredOnly:true,compact:true,fences:new Set([1])}),
   [unresolved,move(left),move(right)]);
}
// Different boundaries for one treatment must not crowd every neutral
// geometry out of the seven trials ahead of the native paginator.
{
 const proposal=(shape,end,retained=0)=>({start:0,end,html:shape+end,shape,retained,cost:10,benefit:20});
 const rows=[proposal("saved",2,1),proposal("saved",3,1),proposal("native-source",8),
  ...[8,7,6,5,4].map(n=>proposal("editorial-proof",n)),proposal("s51-even",3)];
 const shortlist=list=>api.selection(list,undefined,true,63).probes.slice(0,7).map(x=>x.shape);
 const first=shortlist(rows);
 assert.deepEqual(first,shortlist([...rows].reverse()));
 for(const name of ["saved","native-source","editorial-proof","s51-even"])assert.ok(first.includes(name),name);
}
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
const inkGroup={id:"reading/0/2",words:["left","right"],start:0,end:2,required:[0,1]};
const proofIntent={status:"resolved",purpose:"claim",primary:["right"],peers:[],qualifiers:[],forbidden:[],readingGroups:[inkGroup]};
const visible=items=>({width:500,height:500,items,images:[],marks:[],frames:[]});
const missing=api.slideVerdict(proofIntent,visible([item("right",0,40)]));
assert.equal(missing.status,"unknown");
assert.ok(missing.reasons.includes("incomplete-reading-group"));
const clipped=api.slideVerdict(proofIntent,visible([{...item("left",0,0),cropped:true},item("right",0,40)]));
assert.equal(clipped.status,"unknown");
const full=api.slideVerdict(proofIntent,visible([item("left",0,0),item("right",0,40)]));
assert.equal(full.status,"pass");
assert.deepEqual(full.satisfied,[inkGroup.id]);
const spec=()=>({family:"bar",labels:["left","right"],values:[5,8]});
const legacy=new api.FigureBook({});
const old=[await legacy.add(spec(),"Heading","source",0),await legacy.add(spec(),"Heading","source",1)];
for(const [i,{key}] of old.entries()){
 const b=new api.FigureBook({[key]:{hidden:true}}),reserve=b.trial(),slots=[spec(),spec()];
 const candidates=await Promise.all(slots.map(s=>reserve.add(s,"Heading","source",0,true)));
 assert.deepEqual(candidates.map(c=>c.hidden),i?[false,true]:[true,false]);
 const actual=await b.trial().add(slots[i],"Heading","source",2);
 assert.equal(actual.key,key,"a suppressed duplicate must not shift a saved key");
}
// Saved visibility belongs to the source even when it is normally chartable.
for(const [kind,extra] of [["prose",{}],["list",{siblings:true}],["table",{card:{count:2}}]]){
 const proof={ok:true,sourceOccurrenceId:"occ/"+kind,metric:"Distance",labels:["N","S"],values:["8","13"]};
 const projection={license:proof,first:0,last:kind==="list"?1:0,reading:{kind},...extra,assertion:"now/"+kind,previousAssertion:"old/"+kind};
 const create=(book,assertion)=>book.add({family:"bar",labels:proof.labels,values:proof.values,assertion},"Heading",JSON.stringify([proof.metric,proof.labels,proof.values]),0);
 const oldKey=(await create(new api.FigureBook({}),projection.previousAssertion)).key;
 const newKey=(await create(new api.FigureBook({}),projection.assertion)).key;
 for(const alsoNew of [false,true]){
  const book=new api.FigureBook({[oldKey]:{hidden:true},...(alsoNew?{[newKey]:{hidden:false}}:{})});
  const found=await book.savedClaims([projection],"Heading",0);
  assert.deepEqual([...found.sources],[proof.sourceOccurrenceId]);
  const slot=await create(book,found.assertions.get(projection.assertion));
  assert.equal(slot.key,alsoNew?newKey:oldKey);assert.equal(slot.hidden,!alsoNew);
  const invalid={...projection,license:{...proof,ok:false}};
  assert.equal((await book.savedClaims([invalid],"Heading",0)).sources.size,0);
  assert.equal((await book.savedClaims([projection],"A different section",0)).assertions.size,0);
 }
}
const right={start:2,end:3,shape:"source",cost:1,html:"body",verdict:pass("b")};
const left=sheet(1,2,["a"]),earlier=sheet(0,1,["other"]);
const seam=(prev,next=right,fences=[])=>api.openTail([earlier,prev],[earlier],1,next,new Set(fences));
assert.equal(seam(left),left);
  const follow=api.replayComponents([{start:1,end:2},right,{start:3,end:4}],new Set([3]),new Set());
  assert.equal(api.openTail([earlier,left],[earlier],1,right,new Set(),follow.get(2)),undefined);
  assert.equal(api.openTail([earlier,left],[earlier],1,right,new Set(),3),left);
assert.equal(seam(left,right,[2]),undefined);
assert.equal(seam(left,{...right,shape:"editorial-turn"}),undefined);
assert.equal(seam(left,{...right,retained:1}),undefined);
assert.equal(seam({...left,foot:"columns:[1,[12,200]]"}),undefined);
assert.equal(seam(sheet(1,2,[],[{block:1,from:0,to:1}])),undefined);
assert.equal(api.openTail([earlier,left],[],1,right,new Set()),undefined);
assert.equal(api.preservesJoin(left,right.verdict,pass("a","b")),true);
assert.equal(api.preservesJoin(left,right.verdict,pass("b")),false);
assert.equal(api.preservesJoin(left,right.verdict,{...pass("a","b"),status:"unknown"}),false);
assert.equal(api.preservesJoin(left,right.verdict,{...pass("a","b"),risk:1}),false);
// A "keep" edge protects a boundary. It is not another claim whose
// meaning the slide has to infer. Subdividing the page must not improve it.
const unknown={status:"unknown",reasons:["unresolved-intent"],risk:11};
const wholeRun={...choice(0,6,70,"stream"),verdict:unknown};
const fragment=(i,end)=>({...choice(i,end,1,"stream"),verdict:i===4?unknown:pass()});
const options=[[wholeRun,fragment(0,2)],[],[fragment(2,4)],[],[fragment(4,6)],[]];
const keep={measuredOnly:true,compact:true,keep:new Set([1,3])};
assert.deepEqual(api.readPath(options,[],0,keep),[wholeRun]);
assert.equal(api.readPath(options,[],0,{...keep,fences:new Set([2])}).length,3);
{
 const unresolved={status:"unknown",reasons:["incomplete-reading-group"],risk:11,satisfied:[]};
 const edges=options.map(row=>row.map(edge=>edge.verdict===unknown?{...edge,verdict:unresolved}:edge));
 let stats;
 const chosen=api.readPath(edges,[],0,{...keep,obligations:[{id:"reading/4/6",start:4,end:6,required:[4,5]}],summary:r=>{stats=r}});
 assert.deepEqual([chosen.length,stats.unresolved,stats.split],[1,1,0]);
}
const pairA=choice(0,1,1,"pair"),pairB=choice(0,1,3,"matrix");
assert.equal(api.readPath([[pairA,pairB]],["pair"],0,{documentRhythm:true})[0],pairB);
assert.equal(api.readPath([[pairA,pairB]],["pair"],0,{measuredOnly:true})[0],pairA);
const normal=choice(0,1,0,"plain");
const restored={...normal,shape:"saved",retained:1,cost:200};
assert.equal(api.readPath([[normal,restored]],[])[0].shape,"saved");
assert.equal(api.readPath([[normal,{...restored,verdict:{status:"violation",risk:99,reasons:["wrong-owner"]}}]],[])[0].shape,"table");
console.log("PASS physical page receipts, fragments, evidence ownership and compatible column tracks");
