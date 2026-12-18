import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {resolve} from "node:path";
import {harness} from "./acceptance-v5-view.mjs";
import {hash} from "./tri-score.mjs";
const root=process.env.ASU_COVERAGE_ROOT??process.cwd();
const {page,browser,errors,requests}=await harness(root);
const table="| Port | Depth |\n|---|---|\n| Cove | 10 m |\n| Pier | 8 m |\n\n";
const checks=[
 ["배송 날짜는 수량을 확인한 뒤 정한다.","no-auto"],
 ["전시 위치는 벽면을 살핀 뒤 정한다.","no-auto"],
 ["The orchard includes the following varieties:\n\n- Pippin\n- Russet\n- Braeburn","hierarchy",["The orchard","Pippin","Russet","Braeburn"]],
 ["The library opens late. The library contains the following maps:\n\n- Europe\n- Africa","hierarchy",["The library","Europe","Africa"]],
 ["모둠은 다음 부서를 포함한다.\n\n- 음악부\n- 미술부","hierarchy",["모둠","음악부","미술부"]],
 ["The library contains digital maps.\n\n- Summer\n- Winter","no-auto"],
 ["The tools include the following two categories:\n\n- Hammers\n- Saws\n- Pens","no-auto"],
 ["Follow the steps in order.\n\n1. Turn the knob\n2. Lift the lever\n3. Lower the latch","sequence",["Turn the knob","Lift the lever","Lower the latch"]],
 ["순서대로 진행한다.\n\n1. 문을 연다\n2. 상자를 꺼낸다\n3. 덮개를 떼어 낸다","sequence",["문을 연다","상자를 꺼낸다","덮개를 떼어 낸다"]],
 ["The recordings are in alphabetical order.\n\n1. Ant\n2. Bee","no-auto"],
 ["연구부의 구성은 다음과 같다.\n\n- 기획실\n- 조사실","hierarchy",["연구부","기획실","조사실"]],
 ["First, Inez chooses the film. Next, Inez measures the light. Then, Inez opens the shutter. Finally, Inez reviews the frame.","sequence",["chooses the film","measures the light","opens the shutter","reviews the frame"],"Inez"],
 ["The cabinet contains:\n\n- hinges and handles\n- rivets","no-auto"],
 [table+"The proposed correction of Cove at 10 m was rejected.","comparison",["Cove","Pier"]],
 [table+"Correction: Cove Road clearance is 10 m.","comparison",["Cove","Pier"]],
 [table+"Correction: Cove was measured at -10 m.","comparison",["Cove","Pier"]],
 [table+"Correction: Cove was measured at 10 miles.","comparison",["Cove","Pier"]],
 [table+"If the correction of Cove at 10 m is approved, revise the plan.","comparison",["Cove","Pier"]],
 [table+"Correction: Pier was reported as 10 m.","comparison",["Cove","Pier"]],
 ["작업반은 다음을 포함한다.\n\n- 안내부\n- 교육부\n- 기록부","hierarchy",["작업반","안내부","교육부","기록부"]],
 ["The cabinet contains:\n\n- hinges\n- handles\n- rivets","hierarchy",["The cabinet","hinges","handles","rivets"]],
 ["If the cabinet contains:\n\n- hinges\n- handles\n- rivets","no-auto"],
 ["> [!note]\n> The cabinet contains:\n>\n> - hinges\n> - handles\n> - rivets","no-auto"],
 ["The map includes:\n\n## Another map\n\n- Hill\n- Park","no-auto"],
 [table+"Correction: Cove was listed as 10 m. The correct value is 12 m.","no-auto"],
 [table+"Correction: Cove Road capacity is 31 cars.","comparison",["Cove","Pier"]],
 [table+"Correction: Cove was previously listed as 110 m.","comparison",["Cove","Pier"]],
 [table+"Measurements were recorded twice.","comparison",["Cove","Pier"]],
 ["| 지점 | 높이 |\n|---|---|\n| 북문 | 41 m |\n| 남문 | 45 m |\n\n북문 41 m는 오류다. 확정값은 43 m다.","no-auto"],
 ["First we wash the cups, then we dry the cups, and finally we pack the cups.","sequence",["wash the cups","dry the cups","pack the cups"],"we"]
].map(([markdown,expect,labels,actor])=>({markdown,expect,labels,actor}));
async function observe(markdown,render=false){
 return page.evaluate(async({md,render})=>{
  const settings={...defaults,externalImages:false,cacheLayouts:false,__tri6:{meaning:"D",layout:"D"}};
  const groups=await parseNote(md,{},settings);
  const bs=groups.flatMap(g=>g.blocks);
  const facts=bs.flatMap(b=>b.semantics?.relations.filter(r=>r.status==="confirmed").map(f=>({kind:f.kind,labels:f.labels,proof:f.proof,through:f.through,actor:f.subject,values:f.observations,footprint:b.semantics.triangulation?.[b.semantics.relations.indexOf(f)]?.footprint,owners:bs.filter(k=>k.node).map(k=>k.node.id)}))??[]);
  const deck=render?await compose(md,{},{...settings,semanticSelection:"baseline"},{},{editable:true,livePreview:true}):null;
  if(render){
    // Recognition cases include fragmentary lists. Place them in a named presentation
    // section so the default engine can distinguish the body from an opening slide.
    const input=md.startsWith("#")?md:"## Evidence\n\n"+md;
    const actual=await compose(input,{},settings,{},{editable:true,livePreview:true});
    // Coalesced presentation sections may receive a new owner. Check the actual
    // visible source when a document block id does not survive that transition.
    const clean=s=>s.normalize("NFC").replace(/^\s*\d+\.\s+/gu,"").replace(/[`*_#|>~\s-]+/gu,"");
    const ink=clean(actual.preview.pages.map(p=>new DOMParser().parseFromString(p.html,"text/html").querySelector(".area")?.textContent??"").join(""));
    for(const b of bs)if(b.node&&!actual.plans.some(p=>p.sourceIds.includes(b.node.id))){
      const {start,end}=b.node.source;
      const vals=md.slice(start,end).split(/[\n|]/u).map(clean).filter(Boolean);
      for(const v of vals)if(!ink.includes(v))throw Error("Lost presentation source "+JSON.stringify([v,ink.slice(0,180)]));
    }
    if(!bs.some(b=>b.kind==="table"||b.kind==="list")&&actual.preview.pages.some(p=>p.html.includes("data-auto=")))
      throw Error("Inferred prose drawing in Presentation");
  }
  const html=deck?.preview.pages.map(p=>p.html).join("");
  return {facts,drawn:html?.includes("data-auto="),unresolved:bs.some(b=>b.superseded),covered:bs.filter(b=>b.node&&deck?.plans.some(p=>p.sourceIds.includes(b.node.id))).length,total:bs.filter(b=>b.node).length};
 },{md:markdown,render});
}
const correct=(item,t)=>item.expect==="no-auto"?t.facts.length===0:t.facts.length===1&&
 t.facts[0].kind===item.expect&&JSON.stringify(t.facts[0].labels)===JSON.stringify(item.labels);
try{
 if(process.argv.includes("--transfer")){
   const path=resolve("build/tri6/transfer/challenge.json"),source=readFileSync(path);
   assert.equal(hash(source),process.env.ASU_TRANSFER_SHA);
   const rows=JSON.parse(source.toString("utf8").replace(/^\uFEFF/,"")),out={};
   for(const item of rows){
    const t=await observe(item.markdown,true);
    const col=(out[item.lang]??={})[item.category]??={total:0,correct:0,counter:0,confirmed:0,missing:0,unwanted:0};
    col.total++;col.confirmed+=t.facts.length;
    if(t.covered!==t.total)col.missing++;
    if(item.expect==="no-auto"&&t.drawn)col.unwanted++;
    if(correct(item,t))col.correct++;
    if(item.expect==="no-auto"&&t.facts.length)col.counter++;
   }
   console.log(JSON.stringify(out));
   if(Object.values(out).some(group=>Object.values(group).some(c=>c.correct<c.total||c.missing||c.unwanted)))process.exitCode=2;
 }else{
   const failures=[];
   for(const [value,keep] of [["10",false],["10.5",true],["10,250",true],["-10",true],["110",true]]){
     const text="## 1. Heights\n\n"+table.replaceAll(" m "," ")+"## 2. Appendix\n\nCorrection: in section 1, Cove Depth was "+value+".";
     const t=await observe(text,true);
     assert.equal(t.unresolved,!keep,"whole measurement "+value);
     assert.equal(t.facts.length,keep?1:0);
   }
   for(const [i,item] of checks.entries()){
    const t=await observe(item.markdown,true);
    if(!correct(item,t)||item.expect==="no-auto"&&t.drawn||t.covered!==t.total)failures.push([i,t]);
    else if(item.expect!=="no-auto"){
      const f=t.facts[0],literal=s=>item.markdown.slice(s.start,s.end);
      const parent=item.expect==="hierarchy";
      assert.equal(t.unresolved,false);
      assert.deepEqual(f.proof.labels.map(literal),item.labels.slice(parent?1:0));
      assert.deepEqual(f.proof.values.map(literal),f.values??[]);
      assert.ok(f.footprint.operands.every(q=>f.footprint.supports.some(r=>q.start>=r.start&&q.end<=r.end)));
      if(parent){
        assert.equal(f.through,1);
        assert.equal(literal(f.proof.subject),item.labels[0]);
        assert.deepEqual(f.footprint.owners,f.owners);
      }
      if(f.kind==="comparison")assert.deepEqual(f.values,["10 m","8 m"]);
      if(f.kind==="sequence"){
        assert.equal(f.actor,item.actor);
        if(item.actor){
          assert.equal(literal(f.proof.subject),f.actor);
          assert.equal(t.drawn,true);
        }else{
          assert.equal(f.through,1);
          assert.deepEqual(f.footprint.owners,f.owners);
        }
      }
    }else if(item.markdown.includes("|---|"))assert.equal(t.unresolved,true);
   }
   assert.deepEqual(failures.map(([i,t])=>[i,t.facts.map(f=>f.labels),t.drawn,t.unresolved]),[]);
   console.log("OK",checks.length,"document ownership, protected material, correction scope and actual deck");
 }
 assert.equal(errors.length+requests.length,0);
}finally{await browser.close()}
