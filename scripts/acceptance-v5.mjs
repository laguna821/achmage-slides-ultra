import assert from "node:assert/strict";
import {build} from "esbuild";
import {pathToFileURL} from "node:url";
const out="build/v5/resolve.mjs";
await build({entryPoints:["src/v4/evidence.ts"],bundle:true,platform:"node",format:"esm",outfile:out});
const {relations}=await import(pathToFileURL(out));
const active=text=>relations(text).filter(f=>f.status==="confirmed");
for(const [source,labels,amounts] of [
 ["동관의 예산은 30억 원이고 서관의 예산은 20억 원이다.",["동관","서관"],["30억 원","20억 원"]],
 ["East’s cost was 35 million EUR and West’s cost was 28 million EUR.",["East","West"],["35 million EUR","28 million EUR"]],
 ["기획·개발·실증 순서로 진행하며 각 단계의 예산은 각각 10억 원, 20억 원, 30억 원이다.",["기획","개발","실증"],["10억 원","20억 원","30억 원"]],
 ["**제작**과 **검수**의 소요 시간은 각각 30분, 12분이다.",["제작","검수"],["30분","12분"]]
]){
 const fs=active(source), fact=fs.find(f=>f.kind==="comparison");
 assert.deepEqual(fact?.labels,labels);assert.deepEqual(fact.observations,amounts);
 assert.equal(fact.slots.length,labels.length);
 for(const [i,b] of fact.slots.entries()){
  assert.equal(source.slice(b.owner.start,b.owner.end),labels[i]);
  assert.equal(source.slice(b.amount.start,b.amount.end),amounts[i]);
 }
 if(labels.length===3)assert.deepEqual(fs.find(f=>f.kind==="sequence")?.labels,labels);
}
for(const source of ["동관의 예산은 10억 원이고 서관의 매출은 20억 원이다.","동관의 예산은 10억 원이고 서관의 예산은 20만 원이다.","동관과 서관의 예산은 각각 10억 원, 20억 원, 30억 원이다.","동관과 서관의 예산은 각각 10억 원, 20억 원이 아니다.","The cost of West and East was 9 kg and 8 kg, respectively, if approved.","`East’s cost was 35 kg and West’s cost was 28 kg.`"])assert.equal(active(source).length,0,source);
const independent=active("기획·개발·실증 순서로 진행하며 본부·지사·공장의 예산은 각각 10억 원, 20억 원, 30억 원이다.");
assert.ok(!independent.some(f=>f.kind==="comparison"&&f.labels.includes("기획")),"Order cannot borrow the owners of a different measure");
console.log("V5 binding, provenance, coexisting roles and scope passed");
