// End-to-end scope, ownership and editor checks on the shipping defaults.
import {harness} from "./acceptance-v5-view.mjs";
import assert from "node:assert/strict";

const {page,browser,errors,requests}=await harness();
try {
  const summary=await page.evaluate(async()=>{
    const path="Print.md", vault={}, opts={editable:true,livePreview:true,sourcePath:path};
    const render=(md,overrides={},callbacks={})=>compose(md,vault,{
      ...defaults, semanticSelection:"baseline", density:"dense", motion:"reduce",externalImages:false,
      cacheLayouts:false, ...overrides
    },{}, {...opts,...callbacks});
    const surfaces=d=>d.preview.pages.map(p=>p.html).join("");
    const dom=d=>new DOMParser().parseFromString(surfaces(d),"text/html");
    const check=(ok,detail)=>{if(!ok) throw Error(detail)};
    const ordered=(doc,parts)=>{
      const clone=doc.body.cloneNode(true);
      clone.querySelectorAll("figure,.page-number").forEach(e=>e.remove());
      const raw=clone.textContent;
      let cursor=0;
      for(const part of parts) {
        const index=raw.indexOf(part,cursor);
        check(index>=0 && raw.indexOf(part,index+part.length)===-1,"source occurrence "+part);
        cursor=index+part.length;
      }
    };
    check(defaults.layoutEngine==="semantic","document composer must be the default");
    const parts=["검은 방","손상을 확인하고 전원을 켠다.","작은 방","먼지를 털고 조명을 켠다.","넓은 방","검사가 마지막에 끝났다."];
    const headings=parts.map((s,i)=>i%2?s:"### "+s).join("\n\n");
    const source="## 자료\n\n"+headings;
    let snapshot;
    const d=await render(source,{}, {onResolved:s=>snapshot=s});
    const current=dom(d);
    ordered(current,parts);
    check(current.querySelectorAll(".s51-siblings .s51-card").length===3,"sibling cards");
    const replay=await render(source,{}, {resolvedDocument:snapshot});
    check(surfaces(replay)===surfaces(d),"snapshot replay drift");
    const old=await render(source,{layoutEngine:"blocks"});
    ordered(dom(old),parts);
    check(!dom(old).querySelector(".s51"),"block scope unavailable");
    const lead="문을 열기 전에 장비의 상태를 먼저 점검한다.";
    const prefaced=await render("## 점검\n\n"+lead+"\n\n"+headings);
    ordered(dom(prefaced),[lead,...parts]);
    check(prefaced.slideCount===1,"isolated introduction");

    const statement="동관의 예산은 30억 원이고 서관의 예산은 20억 원이다.";
    const ledger="| 구역 | 예산 |\n|---|---|\n| 동관 | 30억 원 |\n| 서관 | 20억 원 |";
    const input="## 공사\n\n"+statement+"\n\n"+ledger+"\n\n마감재의 차이가 컸다.";
    const first=await render(input);
    const doc=dom(first),table=doc.querySelector("table"),key=table?.dataset.figure;
    check(table && table.closest(".area").textContent.includes(statement),"detached table or sentence");
    check(doc.querySelectorAll("tbody tr").length===2,"row loss");
    const chart=doc.querySelector("figure[data-figure]");
    check(chart && chart.closest(".area") === table.closest(".area") && (key || chart.dataset.figure) && chart.textContent.includes("30억 원")&&chart.textContent.includes("20억 원"),"unit loss");
    const id=chart.dataset.figure;
    const patch=(name,action)=>({figureEdits:{[path]:{[name]:action}}});
    const chartOnly={autoChart:true,autoDiagrams:false};
    const weights="## Weights\n\n| Name | Weight (kg) |\n|---|---|\n| Cedar | ~~30~~ |\n| Reed | 20 |";
    const dismissed=dom(await render(weights,chartOnly));
    check(dismissed.querySelector("td s, td del")?.textContent==="30","source formatting lost");
    // 5.3 classifies strikethrough as inline formatting. Show the actual behavior and
    // ensure that turning charts off leaves the marked source in a table alone.
    const tableOnly=dom(await render(weights,{autoChart:false,autoDiagrams:false}));
    check(!tableOnly.querySelector("figure") && tableOnly.querySelector("td s, td del")?.textContent==="30",
      "the table-only view must retain the original marked value");
    const ordinary=weights.replace("~~30~~","30");
    const valid=dom(await render(ordinary,chartOnly));
    check(valid.querySelectorAll("figure[data-grid-series] .bar").length===2,"valid chart lost with prose diagrams disabled");
    const blocks={layoutEngine:"blocks"};
    const oldTable=await render(ordinary,blocks);
    const oldKey=dom(oldTable).querySelector("figure[data-figure]")?.dataset.figure;
    check(oldKey && oldKey!==valid.querySelector("figure").dataset.figure,"missing independent Blocks key");
    for(const edit of [{hidden:true},{labels:["Birch","Reed"]}]){
      const saved=patch(oldKey,edit),before=JSON.stringify(saved);
      const upgraded=await render(ordinary,saved);
      const graphic=dom(upgraded).querySelector("figure");
      check(upgraded.heldKeys.includes(oldKey) && graphic?.textContent.includes("Cedar") &&
        !graphic.textContent.includes("Birch"),"unproven Blocks edit applied to document");
      const recovered=await render(ordinary,{...saved,...blocks});
      const restored=dom(recovered).querySelector("figure");
      check(!recovered.heldKeys.includes(oldKey) && (edit.hidden ? !restored :
        restored?.dataset.figure===oldKey && restored.textContent.includes("Birch")),"Blocks edit not restored");
      check(JSON.stringify(saved)===before,"stored Blocks edit changed");
    }
    const custom=await render(input,patch(id,{labels:["왼쪽","오른쪽"]}));
    check(!custom.heldKeys.length && dom(custom).querySelector("figure")?.textContent.includes("오른쪽"),"label edit");
    check(dom(custom).querySelector("table").textContent.includes("서관"),"edited the original table");
    const held=await render(source,patch(id,{hidden:true}));
    check(held.heldKeys.length>0,"orphaned edit discarded");
    const hidden=await render(input,patch(id,{hidden:true}));
    check(!dom(hidden).querySelector('figure[data-figure="'+id+'"]')&&!hidden.heldKeys.length,"hidden edit");
    for(const flag of ["note","important","warning"]) {
      const box=dom(await render("## 기록\n\n> [!"+flag+"]\n> "+statement));
      check(box.body.textContent.includes(statement)&&!box.querySelector("figure"),"callout inference "+flag);
    }
    for (const [v,unit] of [["41",""],["42","원"]]) {
      const raw="## 인수\n\n2월과 8월을 비교하면 이월은 70건에서 42건으로 줄었고 취소는 두 달 모두 50건이었다.\n\n"+
        "| 월 | 이월 | 취소 |\n|---|---|---|\n| 2월 | 70"+unit+" | 50 |\n| 5월 | 55 | 67 |\n| 8월 | "+v+" | 50 |";
      const audit=dom(await render(raw));
      const cells=Array.from(audit.querySelectorAll("td"),x=>x.textContent.trim());
      check(cells[1]==="70"+unit && cells[7]===v,"value changed");
      for (const figure of audit.querySelectorAll("figure")){
        if(figure.querySelector("figcaption")?.textContent!=="이월")continue;
        const points=Array.from(figure.querySelectorAll(".bar strong"),e=>e.textContent.trim());
        check(points.join("|")===["70"+unit,"55",v].join("|"),"mismatched prose attached to a table");
      }
    }
    const manual=dom(await render("## 걷기\n\n~~~mermaid\nflowchart LR\nA[Shore] --> B[Hill] --> C[Forest]\n~~~\n\n"+ledger));
    check(/Shore[\s\S]*Hill[\s\S]*Forest/.test(manual.body.textContent) && manual.querySelector("table"),"authored diagram lost");
    const list=await render("## Data\n\n- Cedar packed 14 crates.\n- Reed packed 18 crates.\n- Unexpected delay.");
    check(!dom(list).querySelector("figure"),"partial list cannot claim the entire list");
    return {defaultPages:d.slideCount,blockPages:old.slideCount,claims:doc.querySelectorAll("figure").length,
      held:held.heldKeys.length, snapshots:2};
  });
  assert.deepEqual(errors,[]);
  assert.deepEqual(requests,[]);
  console.log("5.1 reader",summary);
}finally{await browser.close()}
