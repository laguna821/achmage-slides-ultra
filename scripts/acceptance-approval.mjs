import assert from "node:assert/strict";
import {withRenderer} from "./acceptance-browser.mjs";
await withRenderer(async page=>{
  const cases=await page.evaluate(async()=>{
    const inspect=async(text, id, approved=[])=>{
      const deck=await render(text,{[id]:{approved}},{},{semanticSelection:"baseline"});
      const index=deck.plans.findIndex(p=>p.proposals?.length);
      return {keys:deck.plans.flatMap(p=>p.proposals?.map(o=>o.key)??[]),
        count:deck.preview.pages.filter(p=>p.html.includes("data-auto=")).length,
        id:deck.plans[index]?.groupId};
    };
    const raw="- 접수 → 확인 → 반려?\n- 분류와 정리";
    const a=await inspect(raw);
    const b=await inspect(raw,a.id,a.keys.slice(0,1));
    const c=await inspect(raw,a.id);
    const d=await inspect(raw+" 부록",a.id,a.keys.slice(0,1));
    const blocks=async(parts,bad=false)=>{
      // Bind a distributed proof independent of recognition grammar.
      const src=parts.join("\n\n");
      let start=0;
      const blocks=parts.map((s,i)=>{
        const b={kind:"flow",html:"<p>"+s+"</p>",node:{source:{start,end:start+s.length}},
          semantics:{relations:[],graph:{unavailable:bad&&i===1},spans:[{start:0,end:s.length,inline:[{value:s}]}]}};
        start+=s.length+2;
        return b;
      });
      for(let i=0;i+1<parts.length;i+=2) {
        const middle=parts[i].length+2,end=middle+parts[i+1].length;
        blocks[i].semantics.relations.push({through:1,kind:"sequence",status:"suggested",start:0,end,
          support:[{start:0,end:middle-2},{start:middle,end}],
          rule:"단계",option:{spec:{family:"flowchart",direction:"LR",labels:["collection","intake","printing"]}}});
      }
      await bindProposals(blocks,"test",src,digest);
      return blocks.flatMap(b=>b.node.proposals?.map(p=>p.view)??[]);
    };
    const pair=["1. collection","2. intake and printing"];
    const question="접수 → 확인 → 반려?";
    const ordinary=await inspect(question);
    const quoted=await inspect("“Opening.\n\n"+question+"\n\nClosing.”",ordinary.id,[ordinary.keys[0]]);
    const spans=[];
    for (const density of ["dense","adaptive","sparse"]) {
      const md="A page in the sample notebook.\n\nColors:\n\n- blue\n- red";
      const initial=await inspect(md);
      const page=await render(md,{[initial.id]:{approved:[initial.keys[0]]}},{},{density,semanticSelection:"baseline"});
      spans.push([density,initial.count,initial.keys.length,
        page.preview.pages.filter(p=>p.html.includes("data-auto=")).length]);
    }
    return {a,b,c,d,ordinary,quoted,spans,multi:await blocks(pair),dupe:await blocks([...pair,...pair]),
      offline:await blocks(pair,true),edit:await blocks([pair[0],pair[1]+" later"])};
  });
  assert.equal(cases.a.count,0);
  assert.ok(cases.a.keys.length>0, "unresolved list has no choices");
  assert.equal(cases.b.count,1,"approved list");
  assert.equal(cases.c.count,0,"revoke");
  assert.equal(cases.d.count,0,"changed source");
  assert(cases.ordinary.keys.length>0 && !cases.quoted.keys.includes(cases.ordinary.keys[0]));
  assert.equal(cases.quoted.count,0,"speaker changed");
  for(const [density,before,n,after] of cases.spans) {
    assert(before===0 && n>0 && after===1,density+" "+JSON.stringify(cases.spans));
  }
  assert.ok(cases.multi[0]?.excerpt.includes("printing"));
  assert.notEqual(cases.multi[0].key,cases.edit[0].key);
  assert.deepEqual(cases.dupe,[]);
  assert.deepEqual(cases.offline,[]);
  console.log("Approval source identity, list, revoke, edit and distributed evidence passed");
});
