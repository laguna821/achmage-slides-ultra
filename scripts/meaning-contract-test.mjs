import assert from "node:assert/strict";
import {after,test} from "node:test";
import {build} from "esbuild";

const bundle=await build({
  stdin:{resolveDir:process.cwd(),contents:[
    'export {parseNote} from "./src/v2/source"',
    'export {DEFAULT_SETTINGS} from "./src/settingsDefaults"',
    'export {closeLanguage} from "./src/v4/language"',
    'export {namedInterval} from "./studies/reading/prose/page"',
    'export {proseViews,matchesPassage} from "./studies/reading/proseViews"'
  ].join("\n")},
  plugins:[{
    name:"offline-host",
    setup(b){
      b.onResolve({filter:/^obsidian$/},({path})=>({path,namespace:"offline"}));
      b.onLoad({filter:/.*/,namespace:"offline"},()=>({
        contents:'export class PluginSettingTab{}; export class Setting{}; export class TFile{};'+
          'export class Notice{}; export const normalizePath=x=>x; export function requestUrl(){throw Error("network")}'
      }));
    }
  }],
  bundle:true,write:false,platform:"node",format:"esm",target:"es2022",
  footer:{js:"//# sourceURL=prose-views-test.js"}
});
const {parseNote,DEFAULT_SETTINGS,closeLanguage,proseViews,namedInterval,matchesPassage}=await import(
  "data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
after(()=>closeLanguage());

async function parse(md){
  const groups=await parseNote(md,{},DEFAULT_SETTINGS);
  return groups.find(g=>g.blocks.length);
}

async function proposals(text){
 const g=await parse(text);
 const views=proseViews(g,g.blocks.map(b=>b.html),new Set(),24,{width:1776,height:960,density:"adaptive"}).flat();
 for(const v of views) {
   const spans=v.proof.spans;
   for(let j=1;j<spans.length;j++) if(spans[j].block===spans[j-1].block)
     assert.equal(spans[j-1].end,spans[j].start);
   assert.equal(v.html.replace(/<[^>]*>/gu,"").replace(/\s/gu,""),text.replace(/\s/gu,""));
 }
 return views;
}
test("open questions have distinct starts and no invented answer",async()=>{
 const vs=await proposals("어떤 자료를 먼저 확인해야 할까? 확인한 자료를 어디에 보관해야 할까? 다음 담당자는 누구에게 물어야 할까?");
 const qs=vs.find(v=>v.proof.kind==="questions");
 assert.ok(qs,"unanswered questions need an editorial alternative");
 assert.equal(qs.proof.spans.filter(x=>x.role==="query").length,3);
 assert.equal(qs.proof.spans.some(x=>x.role==="answer"),false);
});
test("an auxiliary, negation or hypothetical is not a series of steps",async()=>{
 for(const s of ["담당자가 보고서를 읽고 있다. 아직 결론을 내리지 않았다.","도서관이 문을 열고 있었다면 열람실에 들어갈 수 있었을 것이다.","The author did not announce a timeline or a new plan."])
   assert.equal((await proposals(s)).some(v=>["sequence","pairs","actions"].includes(v.proof.kind)),false);
});
test("a single terminal sentence is not an editorial conclusion",async()=>{
 const vs=await proposals("사진은 자료실에서 제공했다.");
 assert.equal(vs.some(x=>["coda","pivot","range"].includes(x.proof.kind)),false);
});

test("a short credit is not a conclusion merely because it comes last",async()=>{
 const vs=await proposals("교통량의 변화를 다른 계절의 기록과 함께 살펴보았다. 조사팀은 날짜별로 주변 환경과 도로 상태를 함께 확인했다. 원자료는 별책에 실렸다.");
 assert(!vs.some(x=>x.proof.spans.some(t=>t.role==="crest")));
});
test("equal words in distinct questions keep their original offsets",async()=>{
 const q="기록을 남길 수 있을까? 기록을 남길 수 있을까? 언제까지 보관할까?";
 const a=(await proposals(q)).find(x=>x.proof.kind==="questions");
 assert(a);
 assert.equal(new Set(a.proof.spans.map(p=>p.start)).size,3);
 assert(a.links?.length);
 assert(a.links.every(link=>link.right!=="encode"));
});
test("reported questions, denial and correction do not create a causal diagram",async()=>{
 for(const md of ["작가는 “결정했습니까?”라고 물었다. 편집자는 아직 결정하지 않았다고 말했다.",
  "앞선 수치는 취소되었다. 새로 집계할 예정이다.","수정안은 아직 채택되지 않았다. 조건이 맞으면 검토할 수 있다."]){
   const g=await parse(md);
   const views=proseViews(g,g.blocks.map(b=>b.html),new Set(),24,{width:1776,height:960,density:"adaptive"}).flat();
   assert(!views.some(c=>c.proof.kind==="sequence"||c.links?.some(l=>l.right==="encode")));
 }
});

test("adjacent amounts keep a named scope and a common unit without inventing a trend",()=>{
 assert(namedInterval("대상 항목의 '저축 한도'가 ", "3천 원","에서 ","4천 원","으로 바뀌었다."));
 assert(namedInterval("강의 수강 인원은 ", "15명","에서 ","12명","으로 정했다."));
 for(const pair of [
   ["작년 ", "2명","에서 ","3명","으로 바뀌었다."],
   ["배송비가 ", "3원","에서 ","4달러","로 바뀌었다."],
   ["배송비가 ", "3원","에서 물품 가격이 ","4원","으로 바뀌었다."],
   ["배송비가 ", "3원","에서 ","4원","으로 바뀌지 않았다."],
   ["배송비가 ", "3원","에서 ","4원","으로 바뀌었다는 말은 정정됐다."],
   ["정원이 ", "9명","에서 ","8명","으로 바뀌었을까?"]
 ])assert.equal(namedInterval(...pair),false);
});

test("moving a word across a cell boundary cannot pass on concatenation alone",async()=>{
 const parts=["누가 이 기록을 보관할까?","어느 부서에서 검토할까?","원본은 어디에 남길까?"];
 const proposal=(await proposals(parts.join(" "))).find(v=>v.proof.kind==="questions");
 assert(proposal);
 assert(matchesPassage(proposal,parts));
 const moved=[parts[0]+" 어느",parts[1].slice(3),parts[2]];
 assert.equal(moved.join("").replace(/\s/g,""),parts.join("").replace(/\s/g,""));
 assert.equal(matchesPassage(proposal,moved),false);
 const shifted={...proposal,links:proposal.links.map(l=>({...l,ends:l.ends.map(t=>({...t,block:t.block+1}))}))};
 assert.equal(matchesPassage(shifted,parts),false);
});
