import assert from "node:assert/strict";
import {test} from "node:test";
import {build} from "esbuild";

const source=await build({stdin:{resolveDir:process.cwd(),contents:
  'export * from "./studies/reading/spread";export {allocate,selection} from "./studies/reading/search"'},
  plugins:[{name:"test-host",setup(b){
    b.onResolve({filter:/^obsidian$/},()=>({path:"test",namespace:"host"}));
    b.onLoad({filter:/.*/,namespace:"host"},()=>({contents:"export class PluginSettingTab{};export class Setting{}"}));
  }}],footer:{js:"//# sourceURL=rhythm-test.js"},bundle:true,platform:"node",format:"esm",write:false});
const {footprint,readPath,allocate,rhythmCost,selection}=await import(
  "data:text/javascript;base64,"+Buffer.from(source.outputFiles[0].contents).toString("base64"));

const pass={status:"pass",risk:0,reasons:[]};
const role=purpose=>({purpose,status:"resolved",primary:[]});
const edge=(shape,foot,changes={})=>({shape,foot,start:0,end:1,cost:0,verdict:pass,...changes});
const choose=(prior,row,policy={})=>readPath([row],prior,0,{measuredOnly:true,compact:true,...policy})[0];
const box=(left,top,width,height=100)=>({getBoundingClientRect:()=>
  ({left,top,width,height,right:left+width,bottom:top+height})});
const two=[box(0,0,490),box(510,0,490)];
const down=[box(0,0,1000),box(0,120,1000)];
const wide=[box(0,0,610),box(630,0,370)];
function area(selector,children,parts=[]){
  const has=s=>s.split(",").map(x=>x.trim()).includes(selector);
  const root={matches:has,children,querySelectorAll:s=>s.includes("[data-prose-part]")?parts:[]};
  return {querySelectorAll:s=>has(s)?[root]:[],querySelector:s=>has(s)?root:null};
}
const sample=(cells,purpose="context")=>footprint(area(".asu-passages",cells),true,role(purpose));

test("passages, relations and heading lists reflect the painted arrangement",()=>{
  const pair=sample(two);
  assert.notEqual(pair,sample(down));
  assert.notEqual(pair,sample(wide));
  assert.equal(pair,sample([box(0,0,492),box(512,2,488)]));
  assert.equal(pair,sample([box(0,20,490,60),box(510,0,490)]));
  const left=[box(0,0,490,220),box(510,0,490),box(510,120,490)];
  const right=[box(0,0,490),box(0,120,490),box(510,0,490,220)];
  assert.notEqual(sample(left),sample(right));
  assert.notEqual(sample(left),sample([...two,box(0,120,490),box(510,120,490)]));
  assert.equal(pair,footprint(area(".s51",two),true,role("context")));
  assert.equal(pair,footprint(area(".asu-relation",[box(0,0,1000)],two),true,role("context")));
  assert.equal(pair,footprint(area(".asu-linked-list",two),true,role("context")));
  assert.equal(sample(wide,"comparison"),footprint(area(".asu-measure",wide),true,role("context")));
  const paragraph={...box(0,0,1000),children:two};
  assert.equal(pair,footprint(area(".asu-passage",[paragraph]),true,role("context")));
});
test("a measured change of role or an accidental prose grid repeat can break a tie",()=>{
  const same=edge("a",sample(two)),other=edge("b",sample(wide));
  assert.equal(choose([sample(two)],[same,other]),other);
  assert.equal(choose([sample(two)],[other,same]),other);
  const claim=edge("a",sample(down,"claim")),proof=edge("b",sample(two,"claim"));
  assert.equal(choose([sample(down,"question")],[claim,proof],{fences:new Set([0])}),proof);
  assert.equal(choose([sample(down,"claim")],[claim,proof]),claim);
  assert.equal(choose([sample(two)],[same,{...other,cost:1}]),same);
  assert.equal(choose([sample(two)],[same,{...other,focusLoss:1}]),same);
  assert.equal(choose([sample(two)],[same,{...other,verdict:{...pass,risk:1}}]),same);
  assert.equal(choose([sample(two)],[same,{...other,verdict:{...pass,status:"violation"}}]),same);
  assert.deepEqual(readPath([[same,other]],[sample(two)],0,{documentRhythm:true}),[other]);
  assert.ok(rhythmCost([sample(two)],same.foot)>rhythmCost([sample(two)],other.foot));
});
test("controlled comparisons, sequences, authored pages and same-table columns stay aligned",()=>{
  for(const purpose of ["comparison","contrast","sequence","lookup","trend"]){
    const same=edge("z",sample(two,purpose)),other=edge("a",sample(wide,purpose));
    assert.equal(choose([same.foot],[other,same]),same,purpose);
  }
  const fixed=footprint(area(".asu-passages",two),true,{purpose:"context",status:"protected"});
  assert.equal(rhythmCost([fixed],sample(two)),0);
  assert.equal(rhythmCost([sample(two)],fixed),0);
  const saved=edge("z",sample(two),{retained:1});
  assert.equal(choose([saved.foot],[edge("a",sample(wide)),saved]),saved);
  const table=(owner,x)=>"columns:"+JSON.stringify([owner,[x,620]]);
  const stable=edge("z",table(12,50),{cost:1}),moved=edge("a",table(12,305));
  assert.equal(choose([stable.foot],[moved,stable]),stable);
  assert.equal(choose([table(13,50)],[moved,stable]),moved);
});
test("native multi-sheet edges use the actual last sheet across a restart",()=>{
  const prior=sample(two,"question");
  const native=edge("native-measured","",{end:2,pageEnds:[1,2],sheets:[
    {foot:sample(wide),verdict:{...pass,first:0,end:1}},
    {foot:prior,verdict:{...pass,first:1,end:2}}
  ]});
  const same=edge("a",sample(two,"claim"),{start:2,end:3});
  const other=edge("b",sample(wide,"claim"),{start:2,end:3});
  const rows=[[native],[],[same,other]];
  assert.deepEqual(readPath(rows,[],0,{measuredOnly:true}),[native,other]);
  assert.deepEqual(readPath(rows,[],0,{measuredOnly:true,resume:{at:2,prior:[sample(wide,"question")]}}),[native,same]);
});
test("a report may count sheets but an otherwise equal presentation has no page-count tiebreak",()=>{
  const many=edge("a","",{end:2,pageEnds:[1,2]}),one=edge("b","",{end:2,pageEnds:[2]});
  const rows=[[one,many],[]];
  let stats;
  assert.equal(readPath(rows,[],0,{measuredOnly:true,compact:true,summary:s=>stats=s})[0],many);
  assert.equal(stats.pages,2);
  assert.equal(readPath(rows,[],0,{compact:true})[0],one);
  assert.equal(readPath([[{...many,cost:1},one],[]],[],0,{measuredOnly:true,compact:true})[0],one);
});
test("realized native runs pay for reading defects, independently of physical sheet count",()=>{
  const review={keep:new Set(),obligations:[],measuredOnly:true,assess:()=>pass};
  allocate([[],[]],[],()=>undefined,[],[],{},"dense",[],true,undefined,review);
  const native=(pageEnds,proseCost)=>({start:0,end:2,pageEnds,proseCost,verdict:pass});
  const path=review.realize([native([2],1),native([1,2],0)],[]);
  assert.deepEqual(path[0].pageEnds,[1,2]);
});
test("two measured prose pages sharing only generic uncertainty can win on readability",()=>{
  const verdict={status:"unknown",reasons:["unresolved-intent"],risk:11};
  const full=edge("flat","stream",{verdict,end:2,cost:100});
  const a=edge("left","stream",{verdict,cost:10}),b=edge("right","stream",{verdict,start:1,end:2,cost:10});
  const rows=[[full,a],[b]];
  assert.deepEqual(readPath(rows,[],0,{measuredOnly:true,compact:true}),[a,b]);
  assert.deepEqual(readPath(rows,[],0,{measuredOnly:true,keep:new Set([1])}),[full]);
  assert.deepEqual(readPath([[full,{...a,verdict:pass}],[b]],[],0,{measuredOnly:true}),[full]);
});
test("recovering a native source fragment does not change its price",()=>{
  const custom={shape:"s51-even",start:0,end:1,html:"source",cost:1,benefit:0};
  const area={querySelector:()=>null,querySelectorAll:()=>[]};
  for(const pageEnds of [[1],[1,1]]){
    const review={keep:new Set(),obligations:[],assess:()=>pass};
    allocate([[custom]],[],()=>.8,[],[],area,"adaptive",[],true,undefined,review);
    const [best]=review.realize([{start:0,end:1,pageEnds,verdict:pass}],[]);
    assert.deepEqual(best.pageEnds,pageEnds);
  }
});
test("a split cannot multiply a treatment's benefit or incur a per-page fee",()=>{
  const candidate=(start,end,benefit)=>({shape:"s51-even",start,end,html:"x"+end,cost:0,benefit});
  const surface={children:[],querySelector:()=>null,querySelectorAll:()=>[],getBoundingClientRect:()=>({width:1000})};
  function selected(whole){
    const review={keep:new Set(),obligations:[],measuredOnly:true,assess:()=>pass};
    const rows=[[candidate(0,2,whole),candidate(0,1,40)],[candidate(1,2,40)]];
    allocate(rows,[],()=>.8,[],[],surface,"adaptive",[],true,undefined,review);
    return review.realize([],[]).map(e=>e.end);
  }
  assert.deepEqual(selected(39),[1,2]);
  assert.deepEqual(selected(41),[2]);
});
test("different compositions are measured before cosmetic repeats under the native probe budget",()=>{
  const proposal=(shape,end,retained=0)=>({start:0,end,shape,html:shape+end,cost:0,benefit:20,retained});
  const common=[...Array.from({length:10},(_,i)=>proposal("editorial-proof",i+3)),
    proposal("native-source",12),proposal("s51-even",8)];
  for(const extra of [
    [proposal("saved",2,1),proposal("editorial-comparison",2),proposal("prose-sequence",1),proposal("editorial-linked-list",2)],
    [proposal("passage-pair",2),proposal("passage-stack",2),proposal("passage-single",1),proposal("prose-contrast",1)]
  ]){
    const rows=[...common,...extra];
    const names=rows=>selection(rows,undefined,true,63).probes.slice(0,7).map(c=>c.shape);
    const actual=names(rows);
    assert.deepEqual(actual,names([...rows].reverse()));
    for(const candidate of [...extra,...common.slice(-2)])assert.ok(actual.includes(candidate.shape),candidate.shape);
  }
});
