import {build} from "esbuild";
import assert from "node:assert/strict";
const result=await build({stdin:{resolveDir:process.cwd(),contents:[
  'export * from "./studies/section/task-layout";',
  'export {slideIntent} from "./studies/reading/slide-intent";',
  'export {slideVerdict} from "./studies/reading/slide-verdict";',
].join("\n")},bundle:true,format:"esm",platform:"node",write:false});
const {taskLayouts,groupBody,slideIntent,slideVerdict}=await import("data:text/javascript;base64,"+Buffer.from(result.outputFiles[0].contents).toString("base64"));
const part=(block,role="detail")=>({block,text:"text "+block,role});
const branch=start=>({start,end:start+2,label:"node "+start,parts:[part(start,"heading"),part(start+1)],children:[]});
const branches=[branch(0),branch(2),branch(4)];
const tree={start:0,end:7,status:"resolved",branches,lead:[],tail:[part(6,"claim")],relations:[{block:6,owners:[0,2,4],role:"claim",status:"resolved"}]};
const plans=t=>taskLayouts(t,()=>1);
assert(plans(tree).length>0);
assert(plans(tree).every(x=>x.kind==="join"));
assert.deepEqual(plans(tree).map(p=>p.mode),["parallel","wrap"]);
assert(plans(tree).every(x=>x.widths.length===3));
const illegal={...tree,relations:[...tree.relations,{block:1,role:"condition",owners:[2],status:"resolved"}]};
assert.equal(plans(illegal).length,0);
assert.equal(plans({...tree,status:"unknown"}).length,0);
assert.equal(plans({...tree,status:"conflict"}).length,0);
assert.equal(plans({...tree,relations:[{...tree.relations[0],owners:[4]}]}).length,0);
assert.equal(plans({...tree,relations:[{...tree.relations[0],owners:[0,0,4]}]}).length,0);
assert.equal(plans({...tree,branches:[branch(0),branch(3),branch(4)]}).length,0);
assert.equal(plans({...tree,branches:[branch(0),branch(2)]}).length,0);
const nested={...tree,branches:[{...branches[0],parts:[part(0,"heading")],children:[{...branch(1),end:2,parts:[part(1,"heading")]}]},...branches.slice(1)]};
const render=parts=>parts.map(x=>"["+x.block+"]").join("");
assert(groupBody(nested.branches[0],render,false).includes("[1]"));
assert.deepEqual(plans({...tree,lead:[],tail:[],end:6,relations:[]}).map(x=>x.kind).slice(0,1),["peers"]);
console.log("PASS composition rules, coverage, unique owners and nested source order");
const flow=(text,tag="p")=>({kind:"flow",html:"<"+tag+">"+text+"</"+tag+">"});
const blocks=["Moisture","Pressure"].flatMap(x=>[flow(x+"?","h3"),flow("Read the meter.")]);
const source=(...ending)=>({name:"Readings",blocks:[...blocks,...ending.map(x=>flow(x))]});
const joint="Conclusion: review Moisture and Pressure together.";
const chain="Based on that conclusion, we approve the workshop.";
const individual="Conclusion: Moisture and Pressure each independently support opening.";
const read=g=>slideIntent(g,0,g.blocks.length);
for(const [g,kinds,primary] of [[source(joint),["joint"],4],[source(individual),["individual","individual"],4],
  [source(joint,chain),["joint","chain"],5]]){
  const scope=read(g).hierarchy;
  assert.equal(scope.status,"resolved");
  assert.deepEqual(scope.scope.support.map(s=>s.kind),kinds);
  assert(plans(scope).length>0);
  for(const layout of plans(scope))assert.deepEqual(layout.principal,[primary]);
  const missing=structuredClone(scope);
  missing.scope.coverage[0].required.push(g.blocks.length);
  assert.deepEqual(plans(missing),[]);
  const cycle=structuredClone(scope);
  cycle.scope.support.push({kind:"chain",from:[primary],to:4});
  assert.deepEqual(plans(cycle),[]);
}
const appendix=source(joint);
appendix.blocks.push(flow("Appendix","h3"),flow("The instrument was made in May."));
const slice=slideIntent(appendix,0,5);
assert(plans(slice.hierarchy).every(layout=>layout.widths.length===2&&layout.kind==="join"));
const run=(text,x,y,w,size=18)=>({kind:"text",text,size,box:{x,y,w,h:size},weight:500,contrast:8});
const visible={width:800,height:400,frames:[{x:0,y:0,w:385,h:220},{x:405,y:0,w:385,h:220},{x:0,y:240,w:790,h:100}],
  items:[run("Moisture?",20,25,120,24),run("Read the meter.",20,83,140),
    run("Pressure?",425,25,120,24),run("Read the meter.",425,83,140),run(joint,20,265,520,28)],images:[],marks:[]};
assert.equal(slideVerdict(slice,visible).status,"pass");
assert.deepEqual(slideVerdict(slice,visible).satisfied,slice.hierarchy.scope.obligations.map(o=>o.id));
for(const mutation of [
  v=>{v.items[1].box.y=26;},
  v=>{v.items[1].box.y=40;},
  v=>{v.items.push(run("Another line.",20,83,140));},
  v=>{v.items[1].lineBoxes=[v.items[1].box,{...v.items[1].box}];},
  v=>{v.items[1].size=v.items[1].box.h=1;v.items[1].box.w=10;},
  v=>{v.items[3].box.x=20;},
  v=>{v.frames[2].w=390;v.items[4].box.w=260;},
  v=>{v.items[2].text="Missing";},
  v=>{v.items[1].size=70;},
  v=>{v.items[3].box.x=730;},
  v=>{v.items[1].cropped=true;},
]){
  const modified=structuredClone(visible);
  mutation(modified);
  const review=slideVerdict(slice,modified);
  assert.equal(review.status,"violation",String(mutation));
  assert.deepEqual(review.satisfied,[]);
}
console.log("PASS joint, individual and chain support, partial family, clipped, obscured and misplaced evidence");
