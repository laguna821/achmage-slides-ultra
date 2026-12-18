import assert from "node:assert/strict";
import {after,test} from "node:test";
import {build} from "esbuild";

const bundle=await build({
  stdin:{resolveDir:process.cwd(),contents:[
    'export {parseNote} from "./src/v2/source"',
    'export {DEFAULT_SETTINGS} from "./src/settingsDefaults"',
    'export {closeLanguage} from "./src/v4/language"',
    'export {proseViews} from "./studies/reading/proseViews"'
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
const {parseNote,DEFAULT_SETTINGS,closeLanguage,proseViews}=await import(
  "data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
after(()=>closeLanguage());

async function parse(md){
  const groups=await parseNote(md,{},DEFAULT_SETTINGS);
  return groups.find(g=>g.blocks.length);
}
function views(g,fences=[],parts=g.blocks.map(b=>b.html)){
  return proseViews(g,parts,new Set(fences),24).flat();
}
const text=html=>html.replace(/<[^>]*>/gu,"");
async function check(md,kind){
  const g=await parse(md);
  const found=views(g).filter(c=>c.proof.kind===kind);
  assert.ok(found.length,kind+" missing for "+md);
  for(const {start,end,proof,html,figure} of found){
    assert.equal(start,0);
    assert.equal(end,g.blocks.length);
    assert.equal(figure,undefined);
    assert.equal(text(html),g.blocks.map(b=>text(b.html)).join(""));
    for(const [i,b] of g.blocks.entries()){
      const parts=proof.spans.filter(s=>s.block===i);
      assert.ok(parts.length);
      assert.equal(parts[0].start,b.node.source.start);
      assert.equal(parts.at(-1).end,b.node.source.start+md.slice(b.node.source.start,b.node.source.end).trimEnd().length);
      for(const [j,span] of parts.entries()){
        assert.ok(span.start<span.end);
        if(j)assert.equal(parts[j-1].end,span.start);
        assert.ok(html.includes('data-source-start="'+span.start+'" data-source-end="'+span.end+'"'));
      }
    }
  }
  return found[0];
}
const steps=(md,view)=>view.proof.spans.filter(s=>s.role==="step").map(s=>md.slice(s.start,s.end).trim());

test("one actor owns four separate actions and the surrounding text stays in order",async()=>{
  const md="## 절차 확인\n\n사이트 실험을 시작했다. 에이전트는 웹사이트에 로그인하고, 참고 자료를 검색한 후 글을 작성해 문서를 제출했다. 몇 분이면 충분했다.";
  const view=await check(md,"sequence");
  assert.deepEqual(steps(md,view),["웹사이트에 로그인하고,","참고 자료를 검색한 후","글을 작성해","문서를 제출했다."]);
  const actor=view.proof.spans.filter(s=>s.role==="actor");
  assert.equal(actor.length,1);
  assert.equal(md.slice(actor[0].start,actor[0].end).trim(),"에이전트는");
  assert.equal(view.proof.spans.at(-1).role,"context");
});

test("a verified action stays local to its sentence and the context remains literal",async()=>{
  const process="관리자는 신청서를 읽고, 담당 부서에 연락한 뒤, 처리 결과를 기록했다.";
  const md="담당자는 ‘접수’라는 말을 썼다. "+process+" 확인은 끝났다. 다음 날에는 추가 자료가 없었다.";
  const view=await check(md,"sequence");
  assert.equal(steps(md,view).length,3);
  assert.equal(view.proof.spans[0].role,"context");
  assert.equal(view.proof.spans.at(-1).role,"context");
  for(const text of ["‘"+process+"’",process+" 단, 실제로는 이 순서가 아니다.",process+" 이 주장은 철회되었다."])
    assert.equal(views(await parse(text)).length,0,text);
});

test("other verbs, nominal sequences and multi-sentence orders use their own boundaries",async()=>{
  const md="담당자는 사내 도구에 접속하고 문서를 읽고 목록을 정리한 뒤 청구서를 발송했다.";
  assert.deepEqual(steps(md,await check(md,"sequence")),["사내 도구에 접속하고","문서를 읽고","목록을 정리한 뒤","청구서를 발송했다."]);
  for(const s of ["처리 절차는 접수, 심사, 승인 순이다.",
    "먼저 의뢰서를 접수한다. 다음으로 내용을 심사한다. 마지막으로 결과를 통지한다.",
    "First, open the case. Next, scan the sheet. Finally, close the case."]){
    assert.equal(steps(s,await check(s,"sequence")).length,3);
  }
});

test("coordination alone carries no inferred chronology or cause",async()=>{
  const md="검수자는 주문서를 읽고, 출고량을 대조하고, 최종 내역을 전송했다.";
  const view=await check(md,"sequence");
  assert.equal(steps(md,view).length,3);
  assert.match(view.html,/data-order="source"/);
  assert.doesNotMatch(view.html,/→|⇒|<ol\b/);
});

test("a relative modifier stays with the actor and the introductory phrase stays outside the steps",async()=>{
  const md="이번에 채용된 직원은 서버에 접속하고, 담당 자료를 검토한 후 최종 자료를 제출했다.";
  assert.deepEqual(steps(md,await check(md,"sequence")),["서버에 접속하고,","담당 자료를 검토한 후","최종 자료를 제출했다."]);
  const nominal="처리 절차는 신청, 검토, 승인이다.";
  assert.deepEqual(steps(nominal,await check(nominal,"sequence")),["신청,","검토,","승인이다."]);
});

test("a shared actor, chronology and connective must survive an independent source check",async()=>{
  for(const md of [
    "검수자는 서류를 검토하고 승인자는 결재한 뒤 금액을 지급했다.",
    "영업팀과 지원팀은 자료를 읽고 계약서를 검토하고 비용을 정리했다.",
    "조사팀과 보안팀은 자료를 검색하고 증거를 검토한 후 결과를 제출했다.",
    "담당자는 동시에 내용을 읽고 서식을 정리한 뒤 검토를 요청했다.",
    "개편이 잘 끝났다. 반면교사로 삼을 일이다.",
    "보고 결과를 확인했다. 결론에 이르는 과정은 복잡했다.",
    "보고 결과를 확인했다.\n\n결론에 이르는 과정은 복잡했다.",
    "입문 과정은 실습, 개별 지도, 연구로 구성된다."
  ])assert.equal(views(await parse(md)).length,0,md);
  const md="팀은 사진을 찍고, 내용을 정리하고, 마지막으로 참고 문헌을 적고 보고서를 저장했다.";
  for(const view of views(await parse(md))){
    assert.ok(steps(md,view).some(s=>s.includes("참고 문헌")),"a homograph cannot cut a noun phrase");
  }
});

test("the proven parent and its children keep markup and document offsets",async()=>{
  const md="## 분류\n\n**사업**은 교육, 연구, 봉사로 구성된다.";
  const view=await check(md,"hierarchy");
  assert.deepEqual(view.proof.spans.map(s=>s.role),["parent","member","member","member"]);
  assert.equal(view.html.match(/<strong>사업<\/strong>/g)?.length,1);
});

test("an explicit cross-paragraph order needs an intact source witness in each block",async()=>{
  const md="## 실행\n\n먼저 문서를 작성한다.\n\n다음으로 방향을 검토한다.\n\n마지막으로 서명한다.";
  const choice=await check(md,"sequence");
  assert.deepEqual(steps(md,choice),["먼저 문서를 작성한다.","다음으로 방향을 검토한다.","마지막으로 서명한다."]);
  const g=await parse(md);
  assert.equal(views(g,[2]).length,0);
  assert.equal(views(g,[],g.blocks.map((b,i)=>i===1?undefined:b.html)).length,0);
  g.blocks[0].semantics.relations[0].proof.labels[2].start++;
  assert.equal(views(g).length,0);
});

test("a contrast needs two intact sides, an argument needs an author-supplied link",async()=>{
  for(const md of ["## 검토\n\n종이 서류는 보관이 쉬운 반면 전자 서류는 검색이 쉽다.",
    "종이 서류는 보관이 쉽다. 반면 전자 서류는 검색이 쉽다.",
    "종이 서류는 보관이 쉽다.\n\n반면 전자 서류는 검색이 쉽다."]){
    await check(md,"contrast");
  }
  const md="검증 기록을 남겼다.\n\n따라서 절차를 채택했다.";
  assert.deepEqual((await check(md,"argument")).proof.spans.map(s=>s.role),["evidence","conclusion"]);
  const inverse="내부 작업이 완료되었다.\n\n근거는 서명한 원본이다.";
  assert.deepEqual((await check(inverse,"argument")).proof.spans.map(s=>s.role),["conclusion","evidence"]);
  const stale=await parse(inverse);
  stale.document.links=[];
  assert.equal(views(stale).length,0);
  const g=await parse(md);
  assert.equal(views(g,[1]).length,0);
  assert.equal(views(g,[],[g.blocks[0].html,undefined]).length,0);
  g.document.reading=[];
  assert.equal(views(g).length,0);
});

test("guards, unsupported meanings, changed witnesses and reserved owners fall back to source",async()=>{
  for(const md of [
    "검수자는 주문서를 읽고, 출고량을 대조하고, 최종 내역을 전송하지 않았다.",
    "만약 검수자가 주문서를 읽고, 출고량을 대조하고, 최종 내역을 전송한다면?",
    "발표자는 자료를 확인했고, 편집자는 원고를 수정한 후 관리자에게 제출했다.",
    "시스템은 가볍고, 빠르고, 안정적이다.",
    "검증 기록을 남겼다.\n\n절차를 채택했다.",
    "검증 기록을 남겼다.\n\n따라서 절차를 채택했다.\n\n이전 결론을 철회한다.",
    "검수자는 주문서를 읽고, 출고량을 대조하고, 최종 내역을 전송하기 때문에 비용이 든다.",
    "회계팀은 주문서를 읽고 출고량을 대조한 뒤 최종 내역을 전송할 수도 있다.",
    "매출은 서부 14원, 동부 19원이다.",
    "철수는 20건을 접수한 반면 영희는 30건을 접수했다.",
    "> 처리 절차는 접수, 심사, 승인 순이다.",
    "처리 절차는 [접수](https://example.org), 심사, 승인 순이다.",
    "처리 절차는 접수, \x60심사\x60, 승인 순이다."
  ])assert.equal(views(await parse(md)).length,0,md);
  for(const damage of [
    b=>{b.restricted=true},
    b=>{b.superseded=true},
    b=>{b.semantics.graph.units[0].voice="quotation"},
    b=>{b.semantics.relations[0].proof.labels[1].start++},
    b=>{b.semantics.relations[0].binding.state="conflict"},
    b=>{b.html=b.html.replace("심사","검토")}
  ]){
    const g=await parse("처리 절차는 접수, 심사, 승인 순이다.");
    damage(g.blocks[0]);
    assert.equal(views(g).length,0);
  }
});
