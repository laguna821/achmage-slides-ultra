import assert from "node:assert/strict";
import fs from "node:fs";
import {build} from "esbuild";
const result=await build({stdin:{resolveDir:process.cwd(),contents:[
 'export * from "./src/v3/decision"',
 'export * from "./src/v3/selectionIndex"',
 'export * from "./src/v3/readingPolicy"',
 'export * from "./studies/reading/intent"',
].join("\n")},bundle:true,platform:"node",write:false,format:"esm"});
const api=await import("data:text/javascript;base64,"+Buffer.from(result.outputFiles[0].contents).toString("base64"));
const {rules,check,route,evaluate,dictionary,readingPolicy,readingIntent,recordReading,settle,readingLedger}=api;
const master=JSON.parse(fs.readFileSync("scripts/selection-catalog.json","utf8"));
const evidence=[];
function prove(clause){
 const f={};
 for(const [field,op,n] of clause){
  if(!op){f[field]=true;continue}
  const range=clause.filter(t=>t[0]===field);
  f[field]=Array.from({length:1001},(_,i)=>i).find(x=>range.every(([,c,v])=>(
    c==="="?x===v:c===">"?x>v:c==="<"?x<v:c===">="?x>=v:x<=v)));
  assert.notEqual(f[field],undefined,op+n);
 }
 return f;
}
assert.equal(Object.keys(dictionary).length,201);
assert.equal(Object.keys(api.recipes).length,48);
assert.equal(rules.length,429);
let branches=0;
for(const [i,r] of rules.entries()){
 assert.deepEqual([r.from,r.to,r.when],master.edges[i]);
 assert.equal(api.explain(r.from).avoidWhen.find(a=>a.id===r.id).use,r.to);
 assert.equal(check(r,{}).state,"unknown");
 assert.equal(check(r,Object.fromEntries(r.terms.flat().map(([k])=>[k,"true"]))).state,"unknown");
 for(const clause of r.terms){
  const f=prove(clause);branches++;
  assert.equal(check(r,f).state,"yes",r.id+" "+r.when);
  const no=Object.fromEntries(r.terms.flat().map(([k,op,n])=>[k,!op?false:op==="="?(n+1):op.startsWith(">")?0:n+1]));
  if(r.terms.length===1&&clause.length>1&&check(r,no).state!=="no"){
    const [k,op,n]=clause[0];no[k]=!op?false:op.startsWith(">")?0:n+5;
  }
  assert.equal(check(r,no).state,"no",r.id+" "+r.when);
  const primary=evaluate(r.from,f);
  const target=evaluate(r.to,{});
  assert.deepEqual(route(primary,[]),[]);
  assert.equal(route(primary,[target]).includes(r.to),true);
  assert.deepEqual(route(primary,[{...target,blocked:true}]),[]);
  assert.deepEqual(route(primary,[target]),route(primary,[target,target]));
 }
 evidence.push([r.id,r.from,r.to,r.facets,r.terms.length]);
}
assert(!evaluate("waterfall",{categories:12}).active.length);
assert(evaluate("waterfall",{categories:13}).active.some(x=>x.id===50));
assert(evaluate("funnel",{branches:true}).blocked);
assert(!evaluate("line",{times:3}).blocked);
assert(readingIntent("업무 인계와 담당자별 책임").ownership);
assert.equal(readingIntent("추이 비교를 하지 않음").trend,undefined);
const blocks=[{kind:"flow",html:"<p>Lead</p>"},...["A","B","C"].flatMap(name=>[
 {kind:"flow",html:"<h3>"+name+"</h3>"},{kind:"flow",html:"<p>body</p>"}])];
const tree={level:0,from:-1,own:[0],children:[1,3,5].map(from=>({from,level:3,children:[],own:[from+1]}))};
const g={blocks,name:"Group",structure50:{tree,breaks:[2,3,4],charts:[]}};
const p=readingPolicy(g);
assert.deepEqual(p.together,[2,4,6]);
assert.deepEqual(p.breaks,[3]);
const sourceOnly=readingPolicy({...g,blocks:blocks.map((b,i)=>i===0?{...b,readWithNext:true}:b)});
assert.deepEqual(sourceOnly.together,[1,2,4,6]);
const choice={shape:"records-3",start:0,end:7,cost:0,benefit:1,html:"fixture"};
const ranked=p.rank([[choice,{...choice,end:6},{...choice,shape:"records-feature"}]])[0];
assert.equal(ranked.length,2);assert.equal(ranked[0].benefit,21);assert(ranked[1].cost>ranked[0].cost);
const witness=(start)=>({owner:1,start,end:start+1,text:"n"});
const trace={start:10,end:19,kind:"prose",scope:"body",status:"confirmed",rows:[10,18].map(i=>({value:witness(i),candidates:[]})),shared:[],reasons:[]};
const proof={ok:true,sourceOccurrenceId:"10-11_18-19",scope:"body",values:["2","3"]};
const row=recordReading(g,2,2,trace);
settle(row,undefined,"missing-axis");assert.equal(readingLedger(g).report(0,6)[0].stage,"authorization");
settle(row,proof,""); const l=readingLedger(g);
const shape={...choice,figure:{license:proof}};
assert.equal(l.report(0,6)[0].stage,"generation");
for(const [event,state] of [["generated","selection"],["probed","measurement"],["fit","allocation"],["chosen","commit"]]){
 l.count(shape,event);l.count({...shape,html:"other font size"},event);
 assert.equal(l.report(0,6)[0].stage,state);assert.equal(l.report(0,6)[0][event],1);
}
l.visible("wrong");assert.equal(l.report(0,6)[0].stage,"commit");
l.visible(proof.sourceOccurrenceId);assert.equal(l.report(0,6)[0].stage,"visible");
const licensedSource={...g,structure50:{tree,breaks:[2,3,4],charts:[
 {first:2,last:3,license:{...proof,labels:["A","B"]},reading:{kind:"prose"}}]}};
const linked=readingPolicy(licensedSource);
assert.deepEqual(linked.breaks,[]);
assert(!linked.admit(proof.sourceOccurrenceId),"A prose license cannot grant automatic display");
const edited=readingPolicy(licensedSource,new Set([proof.sourceOccurrenceId]));
assert(edited.admit(proof.sourceOccurrenceId));
assert(!edited.admit("nonexistent"));
assert(!linked.admit("nonexistent"));
const grid=readingLedger({name:"Separate table",blocks:[{kind:"table",verifiedSeries:[proof]}]});
assert.equal(grid.report(0,0)[0].kind,"table");
assert.equal(l.report(2,2)[0].kind,"prose");
for(const stage of ["generated","probed","fit","chosen"]){
 grid.series([proof,proof],stage);
 assert.equal(grid.report(0,0)[0][stage],1);
}
assert.equal(grid.report(0,0)[0].stage,"commit");
const summary={rules:rules.length,branches,states:["yes","no","unknown"],types:Object.keys(dictionary).length,recipes:Object.keys(api.recipes).length,existing:master.contracts.length,decisionStages:8};
console.log(JSON.stringify(summary));
if(process.env.ASU_EVIDENCE){fs.mkdirSync(process.env.ASU_EVIDENCE,{recursive:true});fs.writeFileSync(process.env.ASU_EVIDENCE+"/decision.json",JSON.stringify({summary,evidence},null,2))}
