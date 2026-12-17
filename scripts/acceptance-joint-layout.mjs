import {withRenderer} from "./acceptance-browser.mjs";
import assert from "node:assert/strict";

await withRenderer(async page=>{
  const test=await page.evaluate(async ()=>{
    const probe=document.createElement("div");
    probe.style.cssText="position:fixed;left:0;top:0;width:200px;height:100px";
    probe.innerHTML='<figure style="margin:0"><svg width="200" height="100"><defs><rect width="90" height="80"/></defs><rect width="200" height="100"/><rect width="40" height="20"/><rect x="10" width="40" height="20"/><rect fill="none" width="90" height="80"/></svg></figure>';
    document.body.append(probe);
    const occupancy=measureOccupancy(probe);
    probe.remove();
    const prefix="수집 → 점검 → 보관";
    const source="| 분류 | 재질 |\n|---|---|\n| 필름 | 유리 |\n| 편지 | 종이 |";
    const suffix="The open shelves are dry and remain under observation.";
    const plans=[];
    for(const n of [1,1,120]){
      const input=[prefix,source,suffix.repeat(n)].join("\n\n");
      const d=await render(input,{},{},{density:"dense",semanticSelection:"baseline"});
      const presentation=await render(input,{},{},{density:"dense"});
      const html=presentation.preview.pages.map(p=>p.html).join("");
      const doc=new DOMParser().parseFromString(html,"text/html");
      const text=doc.body.textContent.replace(/\s+/gu,"");
      if(!text.includes(prefix.replace(/\s+/gu,""))||
         text.split("underobservation.").length!==n+1||doc.querySelectorAll("tbody tr").length!==2)
         throw Error("Presentation lost source evidence");
      const plan=d.plans.find(x=>x.resolved?.composition);
      const proof=plan?.resolved.composition;
      plans.push({pages:d.plans.length,probes:proof?.probes,chosen:proof?.to,
        measured:plan?.decision.measured,considered:plan?.decision.considered});
    }
    return {occupancy,plans};
  });
  assert.equal(test.occupancy.graphics,.05);
  assert.equal(test.occupancy.occupied,.05);
  const [short,copy,long]=test.plans;
  assert.deepEqual(short,copy);
  assert(short.probes?.length && short.probes.some(p=>p.fit && p.height>0),JSON.stringify(test));
  assert.equal(short.chosen,3);
  assert.equal(long.chosen,2);
  assert(long.pages>short.pages);
  for(const p of test.plans) assert(p.measured<=8 && p.considered<=64);
  console.log("Measured suffixes, source order and SVG footprint",test);
});
