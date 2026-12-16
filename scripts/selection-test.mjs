import assert from "node:assert/strict";
import fs from "node:fs";
import {build} from "esbuild";
import {table,charts,peleCases} from "./atlas-fixtures.mjs";
const data=JSON.parse(fs.readFileSync(new URL("./selection-catalog.json",import.meta.url)));
const b=await build({stdin:{contents:[
 'export {profile} from "./src/v3/profile"',
 'export {chooseVisuals,facetSafe,oneHop} from "./src/v3/selection"',
 'export {alternatives,recipes} from "./src/v3/selectionIndex"',
 'export {paintChart} from "./src/v3/visual"',
 'export {prepareCharts} from "./src/v3/panels"',
 'export {parseNote} from "./src/v2/source"',
 'export {FigureBook,validateEdit} from "./src/v2/edits"',
 'export {DEFAULT_SETTINGS} from "./src/settingsDefaults"',
 'export {selection} from "./studies/reading/search"',
].join("\n"),resolveDir:process.cwd()},plugins:[{name:"host",setup(b){
 b.onResolve({filter:/^obsidian$/},()=>({path:"host",namespace:"test"}));
 b.onLoad({filter:/.*/,namespace:"test"},()=>({contents:"export class App{};export class PluginSettingTab{};export class Setting{};export class Notice{};export const normalizePath=x=>x;export class TFile{};export const requestUrl=()=>{throw Error('remote request')}"}));
}}],bundle:true,format:"esm",platform:"node",write:false,target:"es2022",footer:{js:"//# sourceURL=chart-selection.js"}});
const {profile,chooseVisuals,facetSafe,oneHop,alternatives,recipes,paintChart,prepareCharts,parseNote,FigureBook,validateEdit,DEFAULT_SETTINGS,selection}=await import("data:text/javascript;base64,"+Buffer.from(b.outputFiles[0].contents).toString("base64"));
const take=(head,rows,context="",mode="combined")=>{
 const p=profile(head,rows,undefined,undefined,true);
 assert(p,head.join("|"));
 const a=chooseVisuals(p,p.candidates,context,mode);
 assert.deepEqual(a,chooseVisuals(p,[...p.candidates,...p.candidates].reverse(),context,mode));
 assert.deepEqual(a,chooseVisuals(p,p.candidates,context,mode));
 return [p,a];
};
assert.equal(data.bindings.length,charts.length+peleCases.length);
assert.equal(data.edges.length,429);
assert.equal(data.rules.length,429);
assert.equal(data.contracts.length,79);
for(const x of [...data.contracts,...Object.values(data.layoutContracts)])for(const k of ["says","encoding","useWhen","avoidWhen","pitfalls","expression"])assert(x[k],x.kind+" "+k);
assert.equal(data.rules.filter(x=>x.status==="compiled"&&x.terms.length).length,429);
assert.equal(Object.keys(alternatives).length,201);
assert.equal(Object.keys(data.layouts).length,48);
assert.equal(Object.values(alternatives).flat().length,427);
assert.equal(data.edges.filter(([a,b])=>!alternatives[a].includes(b)).length,0);
assert.equal(Object.entries(alternatives).reduce((n,[k,l])=>n+l.filter(x=>alternatives[x].includes(k)).length,0),114);
assert.deepEqual(oneHop(["a","a"],{a:["b","b","a"],b:["a","c"]}),["b"]);
assert.equal(recipes["segment-compare-multiples"].steps[1].piece,"small-multiples-lines");
assert.equal(DEFAULT_SETTINGS.semanticSelection,"combined");
const simple=[["A","35"],["B","25"],["C","40"]];
const pair=[["A","80","95"],["B","60","65"],["C","75","85"]];
const examples=[];
for(const [head,q,want] of [
 [["항목","실적(명)","목표(명)"],"목표와의 격차","bullet"],
 [["항목","실적(명)","이전(명)"],"변화 방향","slope"],
 [["항목","실적(명)","이전(명)"],"격차","dumbbell"],
 [["Name","Actual","Target"],"target gap","bullet"],
 [["항목","비중(%)"],"점유율","pie"],
 [["항목","합격률(%)"],"전체 구성비","bar"],
 [["Group","Pass rate (%)"],"Pass rate","bar"],
 [["Group","Share (%)"],"Composition","pie"],
 [["항목","단순 비율(%)"],"","bar"],
]){
 const [,result]=take(head,head.length===3?pair:simple,q);
 assert.equal(result.ordered[0]?.kind,want,head.join("/")+" "+q);
 examples.push([head,q,want,result.rejected.map(x=>x.reason)]);
}
// The oracle assigns roles only. It cannot bypass mismatched units or invent data.
const opaque=["항목","실적(명)","대조(명)"];
const oracle=profile(opaque,pair,["label","value","target"],undefined,true);
assert(oracle);
assert.equal(chooseVisuals(oracle,oracle.candidates,"","combined").ordered[0].kind,"bullet");
const rawProfile=profile(opaque,pair,undefined,undefined,true);
assert(!rawProfile?.candidates.some(x=>x.kind==="bullet"));
const badOracle=profile(["항목","실적(명)","대조(건)"],pair,["label","value","target"],undefined,true);
assert(!badOracle?.candidates.some(x=>x.kind==="bullet"));
const same=[["A","33"],["B","33"],["C","34"]];
const [,near]=take(["항목","구성비(%)"],same);
assert(!near.ordered.some(c=>["pie","donut"].includes(c.kind)));
const [,r]=take(["항목","합격률(%)"],simple);
assert(!r.ordered.some(c=>["pie","donut","waffle","segmented"].includes(c.kind)));
assert(r.advice.includes("bar-vertical"));
assert(!r.rejected.some(x=>x.instead.includes("bar-vertical")),"vertical is not installed as an independent renderer");
assert.equal(take(["항목","합격률(%)"],simple,"","forms")[1].ordered[0].kind,"pie");
assert.equal(profile(["항목","실적(명)","이전(건)"],pair,undefined,undefined,true)?.candidates.some(c=>c.kind==="dumbbell")??false,false);
const head=["항목","월","실적(명)"];
const rows=["A","B","C","D"].flatMap((s,j)=>["2026-03","2026-01","2026-02"].map((t,i)=>[s,t,String([70,80,-20][i]+j*15)]));
const [p,m]=take(head,rows,"부서별 추이");
assert(facetSafe(p));assert.equal(m.ordered[0].kind,"line");assert(m.ordered[0].facets);
assert.equal(take(head,rows,"한 축에서 비교")[1].ordered[0].facets,false);
assert.equal(take(head,rows,"추이","rules")[1].ordered[0].facets,false);
assert(!profile(head,rows.slice(1),undefined,undefined,true)?.observations);
assert(!profile(head,rows.concat([rows[0]]),undefined,undefined,true)?.observations);
const html=paintChart(p,"line","a",{},undefined,true,undefined,true);
assert.equal((html.match(/data-series-panel="/g)||[]).length,4);
assert.equal(new Set(Array.from(html.matchAll(/data-domain="([^"]+)"/g),m=>m[1])).size,1);
assert.equal((html.match(/data-vm=/g)||[]).length,12);
for(const [i,[name,t,y]] of rows.entries()){
 const row=html.match(new RegExp('<g [^>]*data-vr="a-'+i+'"[^>]*>'))?.[0];
 assert(row&&row.includes('data-vc="2"')&&row.includes(name+" · "+t+" · "+y),[i,row].join(" "));
}
const board=await parseNote("## 부서별 추이\n\n"+table(head,rows),{},{...DEFAULT_SETTINGS,externalImages:false});
const group=board.find(g=>g.blocks.some(b=>b.kind==="table"));
const block=group.blocks.find(b=>b.kind==="table");
async function panel(mode,saved={}){
 const book=new FigureBook(saved);book.anchor=group.semantic.id;
 return prepareCharts(block,"chart",book,group.heading,0,"sparse",false,mode);
}
const base=await panel("baseline"),current=await panel("combined");
assert.deepEqual((await panel(undefined)).candidates,base.candidates);
assert.equal(current.entry.key,base.entry.key);
assert(current.candidates[0].includes('data-variant="small-multiples"'));
assert(current.alternates[0].html.includes('data-viz="ztd:line"'));
const saved={[base.entry.key]:validateEdit(base.entry,{kind:"line",focus:1})};
assert.deepEqual((await panel("combined",saved)).candidates,(await panel("baseline",saved)).candidates);
const hidden={[base.entry.key]:validateEdit(base.entry,{hidden:true})};
assert.equal((await panel("combined",hidden)).candidates.length,0);
const licenses=["a","b","c"].map(sourceOccurrenceId=>({license:{ok:true,sourceOccurrenceId}}));
const probePool=Array.from({length:100},(_,i)=>({start:1,end:i<90?9:4,html:"x"+i,benefit:200-i,shape:"val"+(i%4),cost:i,figure:licenses[i<90?0:i<99?1:2]}));
const budget=selection(probePool,undefined,true);
assert.equal(budget.probes.length,8);assert.equal(budget.considered,64);assert.equal(new Set(budget.probes.map(x=>x.figure)).size,3);
assert.deepEqual(budget.probes,selection(probePool.reverse(),undefined,true).probes);
console.log(JSON.stringify({ok:true,examples,bindings:data.bindings.length,cycles:57,edges:data.edges.length,coordinates:rows.length,profiles:4,probes:budget.probes.length,eligible:budget.considered}));
