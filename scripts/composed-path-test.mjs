import assert from "node:assert/strict";
import {test} from "node:test";
import {build} from "esbuild";

const source=await build({stdin:{resolveDir:process.cwd(),contents:
  'export * from "./studies/reading/spread";export * from "./studies/reading/surface";export {refines} from "./studies/reading/prose/resolution";export {allocate,selection} from "./studies/reading/search"'},
  plugins:[{name:"test-host",setup(b){
    b.onResolve({filter:/^obsidian$/},()=>({path:"test",namespace:"host"}));
    b.onLoad({filter:/.*/,namespace:"host"},()=>({contents:"export class PluginSettingTab{};export class Setting{}"}));
  }}],footer:{js:"//# sourceURL=composed-path-test.js"},bundle:true,platform:"node",format:"esm",write:false});
const {readPath,selection,preservesFocus,refines}=await import(
  "data:text/javascript;base64,"+Buffer.from(source.outputFiles[0].contents).toString("base64"));

const pass={status:"pass",risk:0,reasons:[]};
const policy={measuredOnly:true};
const optics=[{block:0,from:17,to:34,size:72,weight:750,rest:46,restWeight:480,prominent:true}];
const lost=optics.map(x=>({...x,size:35,weight:460,prominent:false}));
const left={shape:"close",start:0,end:1,links:[{}],composition:{kind:"pivot"},optics,cost:15,verdict:pass};
const right={shape:"ordinary",start:1,end:2,cost:30,verdict:pass};
const merged={shape:"combined",start:0,end:2,cost:1,verdict:pass};
const choose=(choice,plan=policy)=>readPath([[left,choice],[right]],[],0,plan).map(x=>x.shape);
test("a neighbour cannot silently demote a supported clause",()=>{
 for(const view of [undefined,lost,[{...optics[0],block:1}]]){
  assert.deepEqual(choose({...merged,optics:view}),["close","ordinary"]);
 }
 assert.deepEqual(choose({...merged,optics}),["combined"]);
 assert(!preservesFocus(optics,[{...optics[0],from:14}]));
 assert(!preservesFocus(optics,[{...optics[0],to:30}]));
});
test("linked evidence stays together and the fallback remains reachable",()=>{
 assert.deepEqual(choose({...merged,optics:lost},{...policy,keep:new Set([1])}),["combined"]);
 assert.deepEqual(readPath([[merged],[]],[],0,policy),[merged]);
 assert.deepEqual(choose({...merged,optics},{...policy,fences:new Set([1])}),["close","ordinary"]);
});
test("a source partition needs all subpairs, in order, with unchanged closure",()=>{
 const part=(start,end,role,row)=>({start,end,role,row,block:0});
 const broad=[part(0,2,"head"),part(2,8,"item",1),part(8,14,"item",2),part(14,18,"crest")];
 const narrow=[broad[0],part(2,5,"ground",1),part(5,8,"return",1),part(8,9,"ground",2),part(9,14,"return",2),broad[3]];
 assert(refines(broad,narrow));
 for(const change of [{block:1},{row:1},{start:10},{role:"ground"},{role:"value"}]){
   const broken=narrow.slice();broken[4]={...broken[4],...change};assert(!refines(broad,broken));
 }
 assert(!refines(broad,[...narrow.slice(0,3),...broad.slice(2)]));
 assert(!refines(broad,narrow.slice(0,-1)));
});
test("all closed paths agree with exhaustive cost under candidate permutations",()=>{
 for(let n=1;n<=7;n++)for(let seed=1;seed<=15;seed++){
  const rows=Array.from({length:n},(_,i)=>Array.from({length:Math.min(3,n-i)},(_,k)=>({
    shape:"flow-"+i+"-"+k,start:i,end:i+k+1,cost:1+((11*i+23*k+seed*(i+k+7))%31),verdict:pass
  })));
  const all=i=>i===n?[0]:rows[i].flatMap(x=>all(x.end).map(v=>v+x.cost));
  const route=lines=>readPath(lines,[],0,policy);
  const a=route(rows),b=route(rows.map(x=>x.slice().reverse()));
  assert.equal(a.reduce((v,x)=>v+x.cost,0),Math.min(...all(0)));
  assert.deepEqual(a,b);
 }
});
test("one size family cannot consume the original and alternative seats",()=>{
 const rows=Array.from({length:80},(_,i)=>({start:0,end:1,html:"body"+i,shape:"generic",cost:i,benefit:25}));
 rows.push({...rows[0],html:"whole",shape:"native-source",end:2},
  {...rows[0],html:"independent",shape:"prose-r6-coda",composition:{source:"form"}},
  {...rows[0],html:"finer",shape:"prose-r6-pairs",composition:{source:"syntax"}});
 const {probes,considered}=selection(rows,undefined,true,63);
 assert.equal(considered,63);
 for(const h of ["whole","independent","finer"])assert(probes.slice(0,7).some(t=>t.html===h));
 assert.deepEqual(probes,selection(rows.reverse(),undefined,true,63).probes);
});
