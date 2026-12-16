import assert from "node:assert/strict";
import {test} from "node:test";
import {build} from "esbuild";

const bundle=await build({stdin:{contents:[
  'export * from "./studies/reading/task-tree"',
  'export {slideIntent} from "./studies/reading/slide-intent"',
  'export {outline} from "./studies/document/ownership"',
].join("\n"),resolveDir:process.cwd()},bundle:true,platform:"node",write:false,format:"esm",target:"es2022"});
const {withdrawnGoals,taskTrees,slideIntent,outline,taskAt,incompleteScope,taskObligations,compositionTrees}=await import("data:text/javascript;base64,"+
  Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

const p=(text,tag="p")=>({kind:"flow",html:"<"+tag+">"+text+"</"+tag+">"});
const h=(text,n=3)=>p(text,"h"+n);
const group=(name,blocks)=>({name,heading:"<h2>"+name+"</h2>",blocks});
const read=g=>slideIntent(g,0,g.blocks.length);
const rel=(tree,index)=>tree.relations.find(r=>r.block===index);
const only=g=>{
  const trees=taskTrees(g);
  assert.equal(trees.length,1);
  return trees[0];
};
test("an asserted observation is not a second independent request",()=>{
  const shared=read(group("Review",[p("Evidence: The holiday request is for 3 days."),p("We approve the holiday request.")]));
  assert.deepEqual(shared.boundaries,[]);
  assert.equal(shared.status,"resolved");
  assert.equal(shared.evidence.length,1);
  assert.deepEqual(shared.keep,[1]);
  const unrelated=read(group("Review",[p("Evidence: The original delivery took 4 hours."),p("Approve the extension.")]));
  assert.deepEqual(unrelated.boundaries,[]);
  assert.ok(!unrelated.evidence.length);
});
test("the same imperative and its object govern both outline and prose",()=>{
  for(const body of [[h("Risk"),p("Report the loss."),h("Procurement"),p("Renew the lease.")],
      [p("Report the loss."),p("Renew the lease.")]]){
    const g=group("Upcoming decisions",body);
    assert.equal(read(g).status,"conflict");
    assert.deepEqual(read(g).boundaries,[body.length/2]);
  }
});
test("retractions remove only live matching decisions from independence and support",()=>{
  const body=[p("We request a waiver."),p("The previous request is withdrawn."),p("We approve overtime.")];
  for(const blocks of [body,[h("Permit"),body[0],h("Payroll"),...body.slice(1)]]){
    const decision=read(group("Board",blocks));
    assert.deepEqual(decision.boundaries,[]);
    assert.ok(!decision.primary.some(t=>t.includes("waiver")));
  }
  const report=group("Inspection",[h("Moisture"),p("Check sensors."),h("Pressure"),p("Read the meter."),
     p("Conclusion: review Moisture and Pressure together."),h("Appendix"),p("We approve a lease.")]);
  assert.equal(taskObligations(report).length,1);
  report.blocks.push(p("We withdraw the previous conclusion."));
  assert.deepEqual(taskObligations(report),[]);
  assert.notEqual(slideIntent(report,0,5).status,"resolved");
});
test("withdrawals resolve the complete typed object or preserve ambiguity across later events",()=>{
  for(const [one,two,revoke,absent,unspecified] of [
    ["We approve Alpha.","We approve Beta.","We withdraw the approval for Alpha.","We revoke the approval of Delta.","We withdraw the approval."],
    ["신청서를 승인한다.","계획서를 승인한다.","신청서 승인을 철회한다.","예산 승인을 철회한다.","승인을 철회한다."],
  ]){
    const make=(a,b,c)=>group("Board",[p(a),p(b),p(c)]);
    for(const [a,b,target] of [[one,two,0],[two,one,1]]){
      const doc=make(a,b,revoke);
      assert.deepEqual([...withdrawnGoals(doc)],[target]);
      assert.equal(read(doc).status,"resolved");
      assert.deepEqual(read(doc).primary,[two]);
      for(const ambiguous of [absent,unspecified])assert.deepEqual([...withdrawnGoals(make(a,b,ambiguous))],[]);
    }
    const ambiguous=make(one,one,revoke);
    assert.deepEqual([...withdrawnGoals(ambiguous)],[]);
    assert.notEqual(read(ambiguous).status,"resolved");
  }
});
test("a named group must exhaust the source coordination on both flanks",()=>{
  for(const [a,b,claims] of [
    ["Alpha","Beta",["Alpha and Beta and Gamma","Gamma and Alpha and Beta","Alpha and Beta or Gamma","Alpha and Beta as well as Gamma","Gamma, Alpha and Beta","Alpha and Beta and Alpha"]],
    ["기관","학교",["기관과 학교와 기업","기업과 기관과 학교","기관과 학교 또는 기업","기관, 학교 및 기관"]]
  ])for(const phrase of claims){
    const line=a==="Alpha"?"Conclusion: assess "+phrase+" together.":"결론은 "+phrase+"를 함께 검토해야 한다.";
    const doc=group("Review",[h(a),p("First."),h(b),p("Second."),p(line)]);
    assert.deepEqual(taskObligations(doc),[],phrase);
    assert.notEqual(read(doc).status,"resolved",phrase);
  }
});
test("a joint obligation requires an affirmative claim about its necessity",()=>{
  for(const text of ["결론은 강수와 풍속을 함께 검사할 필요가 없다.","결론은 강수와 풍속을 함께 검사하면 안 된다.","결론은 강수와 풍속을 함께 검사할 수 없다.",
      "결론은 강수와 풍속을 함께 검사할 필요가 없다고 한다."]){
    assert.deepEqual(taskObligations(group("점검",[...ko.slice(0,4),p(text)])),[]);
  }
});
test("the agent of a passive retraction and event time are not the withdrawn object",()=>{
  for(const text of ["The approval was withdrawn by the board.","We withdraw the approval for Alpha today."]){
    const doc=group("Board",[p("We approve Alpha."),p(text),p("We approve Beta.")]);
    assert.deepEqual([...withdrawnGoals(doc)],[0]);
    assert.deepEqual(read(doc).primary,["We approve Beta."]);
    assert.notEqual(slideIntent(doc,0,1).status,"resolved");
  }
  const unknown=group("Board",[p("We approve Alpha."),p("We withdraw the approval for an unspecified client.")]);
  assert.deepEqual([...withdrawnGoals(unknown)],[]);
  assert.notEqual(slideIntent(unknown,0,1).status,"resolved");
});
function verifyRanges(tree){
  const check=(items,start,end)=>assert.deepEqual(items.map(p=>p.block),Array.from({length:end-start},(_,i)=>start+i));
  function family(branches,start,end){
    for(const b of branches){
      assert.equal(b.start,start);
      assert.equal(b.parts[0].role,"heading");
      assert.equal(b.parts[0].text,b.label);
      check(b.parts,b.start,b.children[0]?.start??b.end);
      family(b.children,b.start+b.parts.length,b.end);
      start=b.end;
    }
    assert.equal(start,end);
  }
  check(tree.lead,tree.start,tree.branches[0].start);
  family(tree.branches,tree.start+tree.lead.length,tree.end-tree.tail.length);
  check(tree.tail,tree.end-tree.tail.length,tree.end);
}
const labels=["강수","풍속","수온"];
const ko=labels.flatMap(x=>[h(x),p(x+" 기록을 대조한다.")]);
const en=["Moisture","Pressure","Heat"].flatMap(x=>[h(x),p("Read the meter.")]);

test("the same authored conclusion and exception bind the same siblings before and after them",()=>{
  for(const [name,body,claim,note] of [
    ["누락을 어떻게 점검하는가?",ko,"결론은 세 검사를 함께 진행하는 것이다.","단, 야간 표본은 별도로 확인한다."],
    ["How do we check the readings?",en,"We recommend running all three checks together.","Only during a dry spell."],
    ["관측 방식",ko,"따라서 강수와 풍속, 수온을 함께 살펴야 한다.","다만 해외 표본은 제외한다."],
    ["Readings",en,"Conclusion: record Moisture, Pressure and Heat together.","Except on Sundays."],
  ])for(const front of [true,false]){
    const ends=[p(claim),p(note)];
    const g=group(name,front?[...ends,...body]:[...body,...ends]);
    const before=structuredClone(g);
    const tree=only(g),i=front?0:body.length;
    assert.equal(tree.status,"resolved",claim);
    verifyRanges(tree);
    assert.deepEqual((front?tree.lead:tree.tail).map(x=>x.role),["claim","condition"]);
    for(const at of [i,i+1])assert.deepEqual(rel(tree,at).owners,tree.branches.map(x=>x.start));
    const intent=read(g);
    assert.equal(intent.status,"resolved");
    assert.deepEqual(intent.primary,[Array.from(claim).slice(0,48).join("").trimEnd()]);
    assert.deepEqual(intent.hierarchy,tree);
    assert.deepEqual(intent.boundaries,[]);
    assert.equal(intent.spans.find(r=>r.block===i).parent,front?-1:body.length-2);
    assert.deepEqual(g,before);
  }
});

test("structural and semantic owners stay distinct below repeated subheadings",()=>{
  const items={kind:"list",start:null,items:["<strong>Read</strong> the meter","Check again"]};
  const body=["상류","하류","지류"].flatMap(name=>[h(name),p("근거: 10명"),h("검증 방법",4),p("근거: 4명"),items]);
  const g=group("계측 방법",[...body,p("결론은 세 가지 점검을 함께 마치는 것이다."),p("단, 겨울에는 중단한다.")]);
  const t=only(g);
  verifyRanges(t);
  assert.equal(t.status,"resolved");
  assert.deepEqual(t.branches.map(b=>b.end),[5,10,15]);
  assert.deepEqual(t.branches.map(b=>b.children[0].end),[5,10,15]);
  assert.equal(t.branches[1].children[0].parts.at(-1).text,"Read the meter\nCheck again");
  assert.deepEqual(rel(t,15).owners,[0,5,10]);
  assert.deepEqual(rel(t,8).owners,[7]);
  const i=read(g);
  assert.equal(i.spans.find(s=>s.block===15).parent,12);
  assert.equal(i.status,"resolved");
  assert(!i.links.some(l=>l.from==="검증 방법"));
  assert(!i.evidence.includes("근거: 4명"));
  assert.equal(slideIntent(g,0,15).hierarchy,undefined);
  assert.equal(slideIntent(g,5,17).hierarchy,undefined);
});

test("exact authored subtrees remain available under an unrelated parent, without an invented conclusion",()=>{
  const g=group("Composite",[h("Intro"),p("Overview"),h("Study"),p("Shared method"),
    h("North",4),p("North detail"),h("Survey",5),p("Observe"),h("South",4),h("Survey",5),p("Observe"),
    h("Next"),p("Other subject")]);
  for(const [block,b] of g.blocks.entries())b.node={role:b.html.startsWith("<h")?"heading":"body",
    source:{token:b.html.startsWith("<h")?"heading_open":"paragraph_open",hash:"b"+block,start:block,end:block+1}};
  g.structure50=outline(g);
  const nested=taskTrees(g).find(t=>t.start===2);
  assert.equal(nested.end,11);
  verifyRanges(nested);
  assert.equal(nested.status,"resolved");
  assert.deepEqual(nested.lead.map(p=>p.block),[2,3]);
  assert.deepEqual(nested.branches.map(p=>p.start),[4,8]);
  const proof=slideIntent(g,2,11);
  assert.deepEqual(proof.hierarchy,nested);
  assert.deepEqual(proof.primary,[]);
  assert.deepEqual(proof.peers,["North","South"]);
  assert.deepEqual(slideIntent(g,3,11).hierarchy,undefined);
  const plain=group("Measurements",en);
  assert.equal(only(plain).status,"resolved");
  assert.deepEqual(read(plain).primary,[]);
  assert.deepEqual(read(plain).peers,["Moisture","Pressure","Heat"]);
});

test("local conditions, repeated text and explicitly named local exceptions remain in their own branch",()=>{
  const g=group("수문 관측",[p("결론은 세 검사를 함께 하는 것이다."),...ko.slice(0,2),p("단, 야간 표본은 제외한다."),
    ...ko.slice(2,4),p("단, 야간 표본은 제외한다."),...ko.slice(4),p("수온에만 해당한다.")]);
  const tree=only(g);
  assert.equal(tree.status,"resolved");
  assert.deepEqual(tree.tail,[]);
  for(const [block,owner] of [[3,1],[6,4],[9,7]]){
    assert.deepEqual(rel(tree,block).owners,[owner]);
    assert.equal(rel(tree,block).role,"condition");
  }
  assert.deepEqual(read(g).links,[]);
  const named=group("Readings",[...en,p("Only Heat is affected.")]);
  assert.deepEqual(rel(only(named),6).owners,[4]);
});

test("a subset, a count mismatch and a vague reference never become an all-sibling claim",()=>{
  for(const [body,claim,owners] of [
    [ko,"결론은 강수와 풍속을 함께 점검하는 것이다.",[0,2]],
    [en,"Conclusion: measure Pressure and Heat together.",[2,4]],
    [en,"Conclusion: apply all checks except Pressure.",[0,4]],
    [ko,"결론은 풍속을 제외한 검사를 묶는 것이다.",[0,4]],
    [ko,"결론은 두 검사를 함께 진행하는 것이다.",[]],
    [ko,"결론은 일부 검사를 함께 진행하는 것이다.",[]],
    [en,"Conclusion: run two of the three checks.",[]],
    [en,"Conclusion: run these checks.",[]],
    [en,"Conclusion: run the three reports tomorrow.",[]],
  ]){
    const g=group("Review",[...body,p(claim)]);
    const tree=only(g);
    assert.equal(tree.status,"unknown",claim);
    assert.deepEqual(rel(tree,6).owners,owners,claim);
    assert.deepEqual(tree.tail,[]);
    assert.equal(read(g).status,"unknown");
    assert.deepEqual(read(g).primary,[]);
  }
});

test("a restricted scope after a shared claim is not silently widened by adjacency",()=>{
  for(const [body,claim,local] of [
    [en,"Conclusion: run all three checks.","Only Moisture is exempt."],
    [ko,"결론은 세 검사를 함께 진행하는 것이다.","단, 강수만 별도로 확인한다."],
  ]){
    const tree=only(group("Observations",[...body,p(claim),p(local)]));
    assert.deepEqual(rel(tree,7).owners,[0]);
    assert.equal(tree.status,"unknown");
    assert(!tree.tail.some(p=>p.block===7));
  }
});

test("quotations, reported speech, speculation and negation are never an authored shared conclusion",()=>{
  for(const quoted of [p("Conclusion: run all three checks.","blockquote"),p("“Conclusion: run all three checks.”"),
    p("‘We should run all three checks.’"),p("The critic wrote: 'We should run all three checks.'"),
    p("<q>We should run all three checks.</q>"),
    p("The observer said we should run all three checks."),p("We might run all three checks."),
    p("We should not run all three checks."),p("세 검사를 모두 진행해야 한다고 말했다.")]){
    const g=group("Readings",[...en,quoted]);
    const t=only(g);
    assert.deepEqual(t.tail,[]);
    assert.equal(rel(t,6).role,"detail");
    assert.deepEqual(rel(t,6).owners,[4]);
    assert.deepEqual(read(g).primary,[]);
  }
});

test("independent approval requests force a boundary unless the author explicitly contrasts them",()=>{
  for(const [title,left,right] of [
    ["회의 안건","재조사를 요청한다.","장비 임대를 승인한다."],
    ["Priorities","Approve the holiday request.","We request a new workshop."],
  ]){
    const g=group(title,[h("Agenda A"),p(left),h("Agenda B"),p(right)]);
    assert.equal(only(g).status,"conflict");
    assert.equal(read(g).status,"conflict");
    assert.deepEqual(read(g).boundaries,[2]);
    const opposed=group("대안 비교",g.blocks);
    assert.equal(only(opposed).status,"resolved");
    assert.deepEqual(read(opposed).primary,[]);
    assert.equal(read(opposed).purpose,"contrast");
    assert.deepEqual(read(opposed).boundaries,[]);
  }
});

test("an authored common condition may stand alone before or after neutral evidence",()=>{
  for(const front of [true,false]){
    const note=p("All three checks are subject to the same threshold.");
    const g=group("Readings",front?[note,...en]:[...en,note]);
    const t=only(g);
    assert.equal(t.status,"resolved");
    assert.deepEqual((front?t.lead:t.tail).map(x=>x.role),["condition"]);
    assert.deepEqual(rel(t,front?0:6).owners,t.branches.map(b=>b.start));
    assert.equal(read(g).status,"resolved");
    assert.deepEqual(read(g).primary,[]);
  }
});

test("an outer conclusion ends its final nested subtree exactly at the first shared block",()=>{
  const body=[h("Primary"),p("Seen locally."),h("Reserve"),h("Amber",4),p("Ready."),h("Blue",4),p("Ready.")];
  const g=group("Review",[...body,p("Conclusion: review Primary and Reserve together.")]);
  const [outer,inner]=taskTrees(g);
  assert.equal(outer.status,"resolved");
  assert.deepEqual(outer.tail.map(p=>p.block),[7]);
  assert.deepEqual([inner.start,inner.end],[2,7]);
  verifyRanges(inner);
  assert.deepEqual(slideIntent(g,2,7).hierarchy,inner);
  assert.equal(slideIntent(g,2,8).hierarchy,undefined);
  g.blocks[7]=p("Conclusion: run both checks together.");
  for(const t of taskTrees(g)){
    assert.equal(t.status,"unknown");
    assert.deepEqual(t.tail,[]);
    assert.deepEqual(rel(t,7).owners,[]);
  }
});

test("explicit ordinal subsets, unlisted exceptions and unrelated scope nouns do not imply everyone",()=>{
  for(const [sentence,owners] of [
    ["Conclusion: run the first two checks.",[0,2]],
    ["Conclusion: run the last two checks.",[2,4]],
    ["결론은 앞의 두 검사를 함께 진행하는 것이다.",[0,2]],
    ["결론은 마지막 두 검사를 함께 진행하는 것이다.",[2,4]],
    ["Conclusion: run all three reports.",[]],
    ["Conclusion: run 0 checks.",[]],
    ["결론은 0개 검사를 함께 진행하는 것이다.",[]],
    ["Conclusion: run all three checks but the second.",[]],
    ["Conclusion: run all three checks other than the last.",[]],
    ["Conclusion: run all checks except the remaining ones.",[]],
    ["결론은 세 검사 중 두 가지만 진행하는 것이다.",[]],
  ]){
    const t=only(group("Planning",[...en,p(sentence)]));
    assert.equal(t.status,"unknown",sentence);
    assert.deepEqual(t.tail,[]);
    assert.deepEqual(rel(t,6).owners,owners,sentence);
  }
});

test("a contrast word in unrelated evidence cannot license two requests",()=>{
  const g=group("Meeting",[h("First"),p("We request a workshop."),p("However, the date is uncertain."),
    h("Second"),p("We request a new lease.")]);
  assert.equal(read(g).status,"conflict");
  assert.deepEqual(read(g).boundaries,[3]);
});

test("edits invalidate prior proof and protected, sliced, table and incomplete sources retain the existing checks",()=>{
  const g=group("Readings",[...en,p("Conclusion: run all three checks.")]);
  const before=read(g);
  g.blocks.at(-1).html="<p>Conclusion: run two checks.</p>";
  assert.equal(read(g).status,"unknown");
  assert.notEqual(read(g).key,before.key);
  g.blocks.at(-1).restricted=true;
  assert.equal(read(g).status,"protected");
  assert.notEqual(taskTrees(g)[0]?.status,"resolved");
  const table={kind:"table",head:["Region","2025","2026"],rows:[["A","2","1"],["B","1","2"]]};
  const tableGroup=group("Readings",[h("North"),p("Context."),h("South"),table]);
  const t=read(tableGroup);
  assert.equal(t.purpose,"trend");
  assert.deepEqual(t.peers,["A","B"]);
  assert.equal(t.hierarchy,undefined);
  const slice=slideIntent(tableGroup,0,4,[{block:3,from:0,to:1,columns:[0,1,2]}]);
  assert.equal(slice.status,"unknown");
  assert(slice.reasons.includes("continued-table"));
  const partial=group("Readings",[h("North"),p("Context."),h("South")]);
  assert.notEqual(taskTrees(partial)[0]?.status,"resolved");
  const list=group("Sites",[...en,{kind:"list",items:["oak","fir"],start:null}]);
  assert.equal(slideIntent(list,0,7,[{block:6,from:0,to:1}]).hierarchy,undefined);
});


test("a local table preserves its exact cells inside a common task without swallowing standalone trend semantics",()=>{
  const table={kind:"table",head:["Type","Time"],rows:[["A","5"],["B","6"]]};
  const parent=group("Overview",[...en.slice(0,2),table,...en.slice(2),p("Conclusion: run all three checks."),p("Except on Sundays.")]);
  const intent=read(parent);
  assert.equal(intent.status,"resolved");
  assert.equal(intent.hierarchy?.branches[0].parts[2].text,"Type Time\nA 5\nB 6");
  assert.equal(slideIntent(parent,3,9).status,"unknown");
  table.rows[0][1]="9";
  assert.equal(read(parent).hierarchy?.branches[0].parts[2].text,"Type Time\nA 9\nB 6");
  table.tableProtected=true;
  assert.notEqual(read(parent).hierarchy?.status,"resolved");
});
test("a fragment cannot claim a shared conclusion without its other siblings",()=>{
  for(const [blocks,claim,except] of [
    [en,"Conclusion: run all three checks.","Except on Sundays."],
    [ko,"결론은 세 검사를 함께 진행하는 것이다.","단, 주말은 제외한다."],
  ]){
    const g=group("Checks",[...blocks,p(claim),p(except)]);
    assert.equal(read(g).status,"resolved");
    for(const start of [2,4,6])assert.equal(slideIntent(g,start,8).status,"unknown");
    assert.equal(slideIntent(group("Checks",[p(claim),p(except),...blocks]),0,4).status,"unknown");
  }
});
test("a restrictive singular or ordinal cannot inherit a preceding universal decision",()=>{
  for(const [blocks,claim,restriction,owners] of [
    [en,"Conclusion: run all three checks.","Only the second check is exempt.",[2]],
    [ko,"결론은 세 검사를 함께 진행하는 것이다.","단, 첫 번째 검사에만 해당한다.",[0]],
    [en,"Conclusion: run all three checks.","Only one check is exempt.",[]],
    [ko,"결론은 세 검사를 함께 진행하는 것이다.","단, 한 검사에만 해당한다.",[]],
    [en,"Conclusion: run all three checks.","Only the fifth test is exempt.",[]],
  ]){
    const g=group("Planning",[...blocks,p(claim),p(restriction)]);
    assert.deepEqual(rel(only(g),7).owners,owners,restriction);
    assert.notEqual(read(g).status,"resolved",restriction);
  }
  for(const text of ["결론은 세 검사 중 한 가지만 진행하는 것이다.","결론은 세 검사 중 하나만 진행하는 것이다.",
    "Conclusion: run only one of these three checks."]){
    const g=group("Planning",[...ko,p(text)]);
    assert.equal(only(g).status,"unknown",text);
    assert.deepEqual(rel(only(g),6).owners,[],text);
  }
});
test("one contrast connector does not license an unrelated third request",()=>{
  const g=group("Meeting",[h("Hall"),p("We request a workshop."),
    h("Office"),p("However, we request a new lease."),h("Transport"),p("We request an additional driver.")]);
  assert.equal(read(g).status,"conflict");
  assert(read(g).boundaries.includes(4));
  assert.equal(read(group("Meeting",g.blocks.slice(0,4))).purpose,"contrast");
});

test("a named set survives an unrelated sibling, in either order and either language",()=>{
  for(const [body,summary,extra,withdraw] of [
    [ko.slice(0,4),"결론은 강수와 풍속을 함께 살펴야 한다.",[h("부록"),p("장비의 제조일을 기록한다.")],"앞선 결론을 철회한다."],
    [en.slice(0,4),"In conclusion, Moisture and Pressure should be reviewed together.",[h("Appendix"),p("The instrument was made in May.")],"We withdraw the previous conclusion."],
  ])for(const front of [true,false]){
    const core=front?[p(summary),...body]:[...body,p(summary)];
    const before=group("Review",core),after=group("Review",[...core,...extra]);
    const original=read(before),current=slideIntent(after,0,5);
    assert.equal(original.status,"resolved");
    assert.equal(current.status,"resolved",summary);
    assert.deepEqual(current.primary,original.primary);
    assert.deepEqual(taskAt(after,0,5)?.tree,original.hierarchy);
    assert.equal(incompleteScope(after,0,5),false);
    assert.equal(incompleteScope(after,front?0:2,front?3:5),true);
    assert(compositionTrees(after).some(t=>t.start===0&&t.end===5&&t.status==="resolved"));
    assert.deepEqual(taskObligations(after),taskObligations(before));
    assert.deepEqual(taskObligations(after).map(o=>[o.start,o.end,o.required]),[[0,5,[0,1,2,3,4]]]);
    after.blocks.push(p(withdraw));
    assert.notEqual(slideIntent(after,0,5).status,"resolved");
    assert.deepEqual(taskObligations(after),[]);
    after.blocks.pop();
    after.blocks.push(p(withdraw,"blockquote"));
    assert.equal(slideIntent(after,0,5).status,"resolved");
  }
});

test("check questions are subordinate to a stated outcome, independent requests survive all punctuation changes",()=>{
  for(const [title,summary,names,answers,actions] of [
    ["한 건의 개통 판단","결론은 두 점검을 함께 반영해 개통 여부를 정하는 것이다.",["전원 상태","회선 상태"],["전압은 기준 범위다.","통신은 정상이다."],["전원 교체를 요청한다.","회선 증설을 승인한다."]],
    ["One opening decision","In conclusion, both checks jointly determine readiness for opening.",["Power status","Link status"],["Voltage is within range.","The link is stable."],["We request a new battery.","We approve a second link."]],
  ])for(const marks of [0,1,2,3]){
    const parts=body=>names.flatMap((label,i)=>[h(label+(marks&(1<<i)?"?":"")),p(body[i])]);
    const body=parts(answers);
    for(const blocks of [[p(summary),...body],[...body,p(summary)]]){
      const g=group(title,blocks),i=read(g);
      assert.equal(i.status,"resolved",summary+" / "+marks);
      assert.deepEqual(i.boundaries,[]);
      assert.deepEqual(i.primary,[Array.from(summary).slice(0,48).join("").trimEnd()]);
      assert.deepEqual(taskObligations(g).map(o=>o.required),[[0,1,2,3,4]]);
    }
    const separate=read(group(title,parts(actions)));
    assert.equal(separate.status,"conflict");
    assert.deepEqual(separate.boundaries,[2]);
    if(marks===3){
      const unproved=group(title,body);
      assert.equal(read(unproved).status,"unknown");
      assert.deepEqual(read(unproved).boundaries,[]);
      assert.deepEqual(taskObligations(unproved),[]);
    }
  }
});

test("questions need an actionable object to establish independent decisions, including flat runs",()=>{
  for(const [a,b] of [["Should we approve the holiday request?","Should we approve a new workshop?"],
    ["재조사를 승인할까?","장비 임대를 승인할까?"]]){
    for(const blocks of [[p(a),p(b)],[h(a),p("Context."),h(b),p("Context.")]]){
      const intent=read(group("Meeting",blocks));
      assert.deepEqual(intent.boundaries,[blocks.length/2]);
      assert.equal(intent.status,"conflict");
    }
  }
  for(const blocks of [[p("What changed?"),p("Why?")],[p("Should we approve it?"),p("Should we reject it?")]]){
    const intent=read(group("Meeting",blocks));
    assert.equal(intent.status,"unknown");
    assert.deepEqual(intent.boundaries,[]);
    assert.deepEqual(intent.primary,[]);
  }
});

test("only explicit joint support yields a shared obligation, with closure over conditions and intermediate results",()=>{
  const checks=en.slice(0,4);
  const graph=text=>only(group("Review",[...checks,p(text)])).scope;
  const optional=graph("Conclusion: Moisture and Pressure each independently support opening.");
  assert.deepEqual(optional.support.map(s=>[s.kind,s.from,s.to]),[["individual",[0],4],["individual",[2],4]]);
  assert.deepEqual(optional.obligations,[]);
  const ambiguous=graph("Conclusion: review Moisture and Pressure.");
  assert.deepEqual(ambiguous.support.map(s=>s.kind),["unknown"]);
  assert.deepEqual(ambiguous.obligations,[]);
  const g=group("Review",[...checks,p("Conclusion: review Moisture and Pressure together."),p("Except on Sundays."),
    p("Based on that conclusion, we approve the workshop.")]);
  const t=only(g);
  assert.equal(t.status,"resolved");
  assert.deepEqual(t.scope.support.map(s=>[s.kind,s.from,s.to]),[["joint",[0,2],4],["chain",[4],6]]);
  assert.deepEqual(taskObligations(g).map(o=>o.required),[[0,1,2,3,4,5,6]]);
  assert.deepEqual(read(g).primary,["Based on that conclusion, we approve the workshop.".slice(0,48)]);
  assert.equal(slideIntent(g,4,7).status,"unknown");
  assert.deepEqual(read(g).boundaries,[]);
});

test("the minimum reading range preserves intervening context without adding it to the evidence",()=>{
  const g=group("Review",[...structuredClone(en),p("Conclusion: review Moisture and Heat together.")]);
  const t=only(g);
  assert.deepEqual(rel(t,6).owners,[0,4]);
  assert.deepEqual(taskObligations(g).map(o=>[o.start,o.end,o.required]),[[0,7,[0,1,4,5,6]]]);
  assert.equal(t.status,"unknown");
  assert(!compositionTrees(g).some(t=>t.status==="resolved"));
  g.blocks[3].restricted=true;
  assert.deepEqual(taskObligations(g),[]);
});

test("a protected or tabular appendix cannot absorb an earlier explicitly named decision",()=>{
  const body=[...en.slice(0,4),p("Conclusion: review Moisture and Pressure together.")];
  const expected=taskObligations(group("Review",body));
  for(const extra of [{...p("Other subject"),restricted:true},{kind:"table",head:["Type","Time"],rows:[["A","5"],["B","6"]]}]){
    const g=group("Review",[...body,h("Appendix"),extra]);
    const core=slideIntent(g,0,5);
    assert.equal(core.status,"resolved");
    assert.deepEqual(core.hierarchy?.branches.map(b=>b.start),[0,2]);
    assert.deepEqual(taskObligations(g),expected);
    assert.equal(slideIntent(g,2,5).status,"unknown");
    if(extra.restricted)assert.equal(read(g).status,"protected");
  }
});

test("neutral context stays in source order without adding an unreferenced sibling to a claim",()=>{
  const g=group("Review",[p("Overview"),p("Conclusion: review Moisture and Pressure together."),
    ...en.slice(0,4),h("Appendix"),p("Other subject.")]);
  const core=slideIntent(g,0,6);
  assert.equal(core.status,"resolved");
  assert.deepEqual(core.hierarchy.lead.map(p=>p.block),[0,1]);
  assert.deepEqual(taskObligations(g).map(o=>o.required),[[1,2,3,4,5]]);
  assert.deepEqual(rel(core.hierarchy,1).owners,[2,4]);
});

test("a question between requests does not supply a new action and a revoked embedded decision loses its evidence",()=>{
  const g=group("Meeting",[h("Agenda"),p("We approve the new workshop."),h("What changed?"),p("Other subject.")]);
  assert.deepEqual(read(g).boundaries,[]);
  assert.equal(read(g).status,"unknown");
  const decision="결론은 두 점검을 함께 반영해 개통 여부를 정하는 것이다.";
  const passage=group("점검",[p(decision),...ko.slice(0,4)]);
  assert.equal(taskObligations(passage).length,1);
  passage.blocks.push(p("앞선 결론을 철회한다."));
  assert.deepEqual(taskObligations(passage),[]);
  assert.equal(slideIntent(passage,0,5).status,"unknown");
});
