import assert from "node:assert/strict";
import { withRenderer } from "./acceptance-browser.mjs";
await withRenderer(async page=>{
  const result=await page.evaluate(async()=>{
    const rich = [
      "A technician labels each tray before lending a set. The ticket stays inside the folder, next to the original sleeve.",
      "5. West shelf, signed by the keeper\n6. East shelf with a binder\n7. Terrace, spare boxes only",
      "| Zone | Surface | Contents | Return |\n|---|---|---|---|\n| Pine | Oak | Sheets | Open |\n| Dune | Linen | Mat | Closed |\n| Rain | Copper | Hooks | Closed |",
      "Returns are counted at the desk. 가방은 남쪽 입구에 둔다.",
    ];
    const result=[];
    for (const layoutEngine of ["blocks","semantic"])
    for(const density of ["adaptive","dense","sparse"]) for(const size of [16,27,40]){
      const d=await render(rich.join("\n\n"),{},{},{layoutEngine,density,baseFontSize:size,autoDiagrams:false});
      const html=d.preview.pages.map(p=>p.html).join("");
      const parsed=new DOMParser().parseFromString(html,"text/html");
      const ordered=["technician","West shelf","East shelf","Terrace","Pine","Dune","Rain","남쪽"].map(x=>parsed.body.textContent.indexOf(x));
      result.push({layoutEngine,density,size,ordered,plain:parsed.querySelectorAll(layoutEngine==="blocks"||density==="sparse"?".v4-source":".v4-source, .s51, .s52").length,auto:parsed.querySelectorAll("[data-auto]").length,
        tracked:!!parsed.querySelector(layoutEngine==="blocks"?".v4-source ol[start='5']":".area ol[start='5']"),count:parsed.querySelectorAll("tbody tr").length,
        labels:d.plans.map(p=>p.decision.grammar),maxTrials:Math.max(...d.plans.map(p=>p.decision.measured))});
    }
    return result;
  });
  for(const r of result) {
    assert(r.ordered.every((n,i,a)=>n>=0 && (!i || n>a[i-1])),JSON.stringify(r));
    assert.equal(r.auto,0); assert.equal(r.count,3);
    if(r.density==="sparse") assert.equal(r.plain,0);
    else if(r.size<40) assert(r.tracked && r.plain===1 && r.maxTrials<=8,JSON.stringify(r));
  }
  console.log("Original order, ordinals, table, three densities, no inferred marks", result.map(r=>r.labels));
});
