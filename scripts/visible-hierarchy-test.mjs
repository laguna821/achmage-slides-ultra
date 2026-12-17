import assert from "node:assert/strict";
import {test} from "node:test";
import {build} from "esbuild";

const bundle=await build({stdin:{resolveDir:process.cwd(),contents:
  'export * from "./studies/section/visible-hierarchy";export * from "./studies/section/visible-structure"'},
  bundle:true,write:false,format:"esm",platform:"node"});
const {checkHierarchy,visibleStructure}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

const box=(x,y,w,h)=>({x,y,w,h});
const run=(text,x,y,size=18,weight=440,w=150)=>({kind:"text",text,box:box(x,y,w,size),size,weight,contrast:8});
function fixture(){
  const tree={start:0,end:0,status:"resolved",lead:[],tail:[],branches:[],relations:[]};
  const v={width:1000,height:620,items:[],frames:[box(10,10,980,85)],marks:[],images:[]};
  const at=[];
  function add(parts,role,label,...args){
    const block=tree.end++;
    parts.push({block,text:label,role});
    at[block]=run(label,...args);
    v.items.push(at[block]);
  }
  function branch(parts,label,x,y,size){
    const b={start:tree.end,end:0,label,parts:[],children:[]};
    parts.push(b);
    add(b.parts,"heading",label,x,y,size,740);
    return b;
  }
  add(tree.lead,"heading","세 항목을 어떻게 판단할까?",30,20,31,760,360);
  add(tree.lead,"detail","같은 기간을 비교한다.",30,62);
  for(const [i,label] of ["접수","심사","통보"].entries()){
    const x=30+330*i;
    v.frames.push(box(x-20,110,320,345));
    const b=branch(tree.branches,label,x,130,26);
    const a=branch(b.children,"검사 기준",x,188,21);
    add(a.parts,"detail",label+" 건을 확인했다.",x,222);
    add(a.parts,"detail","서류를 검토했다.",x,251);
    a.end=tree.end;
    const c=branch(b.children,"제외 대상",x,305,21);
    add(c.parts,"condition",label+" 중 긴급 건은 제외한다.",x,352);
    tree.relations.push({block:tree.end-1,role:"condition",owners:[c.start],status:"resolved"});
    c.end=b.end=tree.end;
  }
  v.frames.push(box(10,467,980,135));
  add(tree.tail,"claim","모든 절차를 단축한다.",691,490,27,770,215);
  add(tree.tail,"condition","단, 휴일은 모두 제외한다.",691,545,18,440,252);
  for(const {block,role} of tree.tail)tree.relations.push({block,role,owners:tree.branches.map(b=>b.start),status:"resolved"});
  return {tree,v,at};
}
function verdict({tree,v}){
  const result=checkHierarchy(tree,v);
  assert.deepEqual(Object.keys(result).sort(),["risk","unknown","violations"]);
  assert(Number.isInteger(result.risk)&&result.risk>=0);
  for(const {text} of v.items)if(text.length>3)assert(!JSON.stringify(result).includes(text));
  return result;
}
function pass(f){
  const result=verdict(f);
  assert.deepEqual(result.violations,[]);
  assert.deepEqual(result.unknown,[]);
  return result;
}
function rejects(f,reason){
  const result=verdict(f);
  assert(result.violations.includes(reason),JSON.stringify(result));
}

test("repeated headings and details are distinct occurrences inside visible regions",()=>{
  const f=fixture(),before=pass(f);
  f.v.frames.push(box(0,0,f.v.width,f.v.height));
  for(const [i,t] of f.v.items.entries())Object.assign(t,{kind:i%2?"heading":"label",role:"principal",owner:0});
  f.v.items.reverse();
  f.v.frames.reverse();
  assert.deepEqual(pass(f),before);
  for(const rect of [...f.v.frames,...f.v.items.map(t=>t.box)])for(const d of ["x","y","w","h"])rect[d]*=.43;
  for(const item of f.v.items)item.size*=.43;
  f.v.width*=.43;f.v.height*=.43;
  assert.deepEqual(pass(f),before);
});
test("a deeply indented detail below another subheading needs independent proof",()=>{
  const f=fixture(),a=f.tree.branches[0].children[0];
  f.at[a.start+1].box=box(222,344,70,18);
  const v=verdict(f);
  assert(v.unknown.length||v.violations.length);
});
test("a condition and conclusion cannot switch reading order inside their shared band",()=>{
  const f=fixture();
  const [a,b]=f.at.slice(-2);
  [a.box.y,b.box.y]=[b.box.y,a.box.y];
  rejects(f,"hierarchy-order");
});
test("a full-width ending cannot precede the evidence even if its frame is correct",()=>{
  const f=fixture();
  pass(f);
  for(const t of f.at)if(t.box.y>=467)t.box.y-=467;
  f.v.frames[4].y=0;
  rejects(f,"hierarchy-order");
});
test("a border alone can trap a common decision or exception in the last local card",()=>{
  const f=fixture();
  pass(f);
  f.v.frames[3].h=492;
  f.v.frames[4]=box(682,472,300,120);
  rejects(f,"scope-narrowed");
  const g=fixture();
  g.v.frames[3].h=417;
  g.v.frames[4]=box(10,530,980,72);
  rejects(g,"scope-narrowed");
  const h=fixture();
  h.at[h.tree.tail[1].block].box.y=402;
  rejects(h,"scope-narrowed");
});
test("a common start and a common end must cover the same owners",()=>{
  const f=fixture();
  const claim=f.tree.tail[0],p=f.at[claim.block];
  f.tree.tail.shift();f.tree.lead.push(claim);
  f.v.frames[0].h=92;p.box.y=42;
  pass(f);
  p.box.y=397;
  rejects(f,"scope-narrowed");
});
test("a local exception in a common band broadens scope, a neighboring card changes it",()=>{
  const f=fixture(),note=f.at[f.tree.branches[1].end-1];
  note.box=box(30,546,210,18);
  rejects(f,"scope-expanded");
  note.box=box(30,405,210,18);
  rejects(f,"hierarchy-misbound");
});
test("the actual owner set limits a common-looking strip",()=>{
  const f=fixture();
  f.tree.relations.at(-1).owners=f.tree.branches.slice(0,2).map(b=>b.start);
  rejects(f,"scope-expanded");
  f.v.frames[4].w=635;
  f.at[f.tree.tail[0].block].box.x=100;
  f.at[f.tree.tail[1].block].box.x=100;
  rejects(f,"scope-narrowed");
});
test("nested rows bind locally even when the outer card is unchanged",()=>{
  const f=fixture(),b=f.tree.branches[0];
  const first=f.at[b.children[0].start+1],second=f.at[b.children[1].start+1];
  [first.box.y,second.box.y]=[second.box.y,first.box.y];
  rejects(f,"hierarchy-misbound");
  const g=fixture();
  g.v.frames.push(box(20,175,300,105),box(20,292,300,142));
  pass(g);
  g.at[b.children[1].start+1].box.y=200;
  rejects(g,"hierarchy-misbound");
});
test("changing only a nested relation must change the verdict within the same card",()=>{
  const f=fixture();
  f.tree.relations[0].owners=[f.tree.branches[0].children[0].start];
  rejects(f,"hierarchy-misbound");
});
test("swapping complete local sections preserves their content but breaks reading order",()=>{
  const f=fixture(),[a,b]=f.tree.branches[0].children;
  for(const {block} of a.parts)f.at[block].box.y+=109;
  for(const {block} of b.parts)f.at[block].box.y-=109;
  rejects(f,"hierarchy-order");
});
test("a local table remains inside its enclosing branch",()=>{
  const f=fixture(),b=f.tree.branches[1],part=b.children[0].parts[1],item=f.at[part.block];
  part.text="Month Count\nMarch 22";
  f.v.frames.push(box(352,213,287,40));
  Object.assign(item,run("Month",360,215,15,700,80));
  f.v.items.push(run("Count",470,215,15,700,80),run("March",360,234,15,440,80),run("22",470,234,15,440,80));
  f.at[b.children[0].end-1].box.y=265;
  pass(f);
  f.v.items.at(-1).box.x=760;
  assert(verdict(f).violations.length);
});
test("no missing or misplaced duplicate can borrow another occurrence",()=>{
  const f=fixture(),i=f.tree.branches[1].children[0].end-1;
  f.v.items.splice(i,1);
  rejects(f,"hierarchy-incomplete");
  const g=fixture();
  g.at[i].box.x=30;
  rejects(g,"hierarchy-misbound");
});
test("a cropped, faint or tiny exception cannot establish its relation",()=>{
  for(const style of [{cropped:true},{contrast:1.1},{size:4}]){
    const f=fixture();
    Object.assign(f.at[f.tree.branches[0].end-1],style);
    rejects(f,"hierarchy-unreadable");
  }
});
test("dense siblings can share emphasis but a dominant local heading or body competes",()=>{
  const f=fixture();
  pass(f);
  f.at[f.tree.branches[1].start].size=51;
  rejects(f,"competing-focus");
  const g=fixture();
  g.at[g.tree.branches[1].children[0].end-1].size=53;
  rejects(g,"competing-focus");
});
test("list lines and inline runs share no evidence with neighboring groups",()=>{
  const f=fixture(),b=f.tree.branches[0],part=b.children[0].parts[1],item=f.at[part.block];
  part.text="첫 항목\n둘째 항목";
  item.text="첫 항목";item.box.y=215;
  f.v.items.push(run("둘째 항목",30,234,15));
  f.at[b.children[0].end-1].box.y=265;
  const main=f.at[f.tree.tail[0].block];
  main.text="모든 절차를 ";main.flow=100;main.box.w=120;
  f.v.items.push({...run("단축한다.",813,490,27,770,100),flow:100});
  pass(f);
  f.v.items.at(-2).box.x=360;
  assert(verdict(f).violations.length);
});
test("uncertain source and invisible grouping are never certified",()=>{
  const f=fixture();
  f.tree.relations[0].status="unknown";
  assert(verdict(f).unknown.length>0);
  const g=fixture();
  g.v.frames=[];
  assert(verdict(g).unknown.length>0);
  g.v.items=[];
  assert(verdict(g).unknown.length>0);
});
test("a transparent border supplies no visible region even with nonzero width",()=>{
  const css={display:"block",opacity:"1",visibility:"visible",overflowX:"visible",overflowY:"visible",
    backgroundColor:"rgba(0, 0, 0, 0)",backgroundImage:"none",borderTopWidth:"1px",borderBottomWidth:"1px"};
  const rect=()=>({left:0,top:0,width:300,height:200});
  const card={nodeType:1,localName:"div",getBoundingClientRect:rect};
  const root={localName:"div",isConnected:true,getBoundingClientRect:rect,firstChild:card,
    ownerDocument:{createRange:()=>({}),defaultView:{getComputedStyle:()=>css}}};
  css.borderTopColor=css.borderBottomColor="rgba(0, 0, 0, 0)";
  assert.equal(visibleStructure(root).frames.length,0);
  css.borderTopColor=css.borderBottomColor="rgb(12, 48, 96)";
  assert.equal(visibleStructure(root).frames.length,1);
});
