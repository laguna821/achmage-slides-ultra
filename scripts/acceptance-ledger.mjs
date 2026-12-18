import assert from "node:assert/strict";
import { withRenderer } from "./acceptance-browser.mjs";

await withRenderer(async page => {
  const ledger = await page.evaluate(async () => {
    const result = [];
    for (const source of ["접수 → 확인 → 발송", "접수 → 확인 → 발송?", "`접수 → 확인 → 발송`", "“start\n\n접수 → 확인 → 발송\n\nend.”"]) {
      const d = await render(source, {}, {}, {semanticSelection:"baseline"});
      const presenter=await render(source);
      const pageHtml=presenter.preview.pages.map(p=>p.html).join("");
      const dom=new DOMParser().parseFromString(pageHtml,"text/html");
      const shapes=[...dom.querySelectorAll("[data-auto]")];
      const plain=[...dom.querySelectorAll(".area")].map(el=>el.textContent).join("");
      if(!plain.includes("접수 → 확인 → 발송"))throw Error("Missing original flow text");
      for(const el of shapes){
        if(el.dataset.auto!=="flowchart" || !["접수","확인","발송"].every(label=>el.textContent.includes(label)))
          throw Error("Unbound automatic drawing");
      }
      const manual=await render(source,{}, {},{autoDiagrams:false,autoChart:false});
      if(manual.preview.pages.some(p=>p.html.includes("data-auto=")))throw Error("Diagram switch ignored");
      result.push(d.plans.map(p=>p.resolved.stages));
    }
    return result;
  });
  for(const x of ledger.flat()) assert(Object.values(x).every(v=>Number.isSafeInteger(v) && v>=0));
  assert(ledger[0].some(x=>x.eligible && x.accepted && x.painted));
  assert(ledger[1].some(x=>x.pending && x.offered && !x.painted));
  for(const group of ledger.slice(2)) assert(!group.some(x=>x.painted));
  console.log("Source evidence, options and rendered marks tracked independently");
});
