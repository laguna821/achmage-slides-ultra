import assert from "node:assert/strict";
import { withRenderer } from "./acceptance-browser.mjs";

await withRenderer(async page => {
  const ledger = await page.evaluate(async () => {
    const result = [];
    for (const source of ["접수 → 확인 → 발송", "접수 → 확인 → 발송?", "`접수 → 확인 → 발송`", "“start\n\n접수 → 확인 → 발송\n\nend.”"]) {
      const d = await render(source, {}, {}, {semanticSelection:"baseline"});
      const presenter=await render(source);
      if(presenter.plans.some(p=>p.resolved.stages.painted)||
        presenter.preview.pages.some(p=>p.html.includes("data-auto=")))throw Error("Unapproved prose drawing");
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
