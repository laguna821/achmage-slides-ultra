// Pin the block compositor for its geometry and attribution contracts.
// The document compositor runs in acceptance-reader51 and the default browser matrix.
import assert from "node:assert/strict";

// The syntax and number of blocks are intentionally identical. Changing a
// theme, page counter, or only a CSS class cannot satisfy these assertions.
export async function checkComposition(page) {
  const examples = [
    [
      "inquiry",
      "어디에 먼저 저장할까?\n\n정원은 동쪽에 있다.\n\n수조는 학교 옆에 있다.",
    ],
    [
      "versus",
      "이쪽은 얕은 지층이다.\n\n반면 저쪽은 깊은 지층이다.\n\n두께를 따로 기록한다.",
    ],
    [
      "verdict",
      "지표가 말랐다.\n\n저류량이 줄었다.\n\n따라서 내일 다시 측정한다.",
    ],
    [
      "exception",
      "정원에서 흙을 모은다.\n\n흙의 무게를 잰다.\n\n다만 비가 오면 기다린다.",
    ],
    [
      "years",
      "2030년 시험 시설을 정한다.\n\n2031년 관측을 시작한다.\n\n2032년 시료를 비교한다.",
    ],
    [
      "field-matrix",
      "- 첫 사업 · 비용: 20억원 · 기간: 3년\n- 둘째 사업 · 비용: 10억원 · 기간: 2년",
    ],
    [
      "benchmark",
      "면적을 기록했다.\n\n늘어난 양을 비교한다.\n\n|사업|기준값|관측값|목표|\n|---|---|---|---|\n|가|10㎡|12㎡|17㎡|",
    ],
    [
      "period",
      "면적을 기록했다.\n\n세 해의 수치를 옮긴다.\n\n|사업|2030|2031|2032|\n|---|---|---|---|\n|가|10㎡|12㎡|17㎡|",
    ],
    [
      "units",
      "면적을 기록했다.\n\n비교 가능 여부를 확인한다.\n\n|사업|기준값|관측값|목표|\n|---|---|---|---|\n|가|10㎡|12일|17㎡|",
    ],
    [
      "uncertain",
      "검토가 필요하다.\n\n수집 → 분석 → 검증해야 할까\n\n만약 실패하면 순서를 변경한다.",
    ],
    [
      "different-fields",
      "- 첫 사업 · 비용: 20억원 · 기간: 3년\n- 둘째 사업 · 인원: 10명 · 기간: 2년",
    ],
    [
      "negative-date",
      "2031년 관측한다.\n\n2030년 기록도 포함한다.\n\n2032년 해석한다.",
    ],
  ];
  const outcomes = await page.evaluate(async (examples) => {
    const out = {};
    const proof = document.createElement("iframe");
    proof.style.cssText =
      "position:absolute;left:-5000px;width:1920px;height:1080px;border:0";
    document.body.appendChild(proof);
    for (const [id, md] of examples) {
      const deck = await compose(
        "## 같은 제목\n\n" + md,
        {},
        { ...defaults, layoutEngine: "blocks", autoDiagrams: id === "uncertain" },
        {},
        { title: "문맥 검증" },
      );
      const body = new DOMParser().parseFromString(deck.html, "text/html");
      const node = body.querySelector(".area [data-grammar]");
      const words = Array.from(
        body.querySelectorAll(".area"),
        (x) => x.textContent,
      ).join("");
      const frame = proof.contentDocument;
      frame.body.replaceChildren(
        ...[...body.querySelectorAll("style")].map((s) =>
          frame.importNode(s, true),
        ),
      );
      const sheet = node?.closest(".sheet");
      if (sheet) frame.body.appendChild(frame.importNode(sheet, true));
      await frame.fonts.ready;
      const box = frame.querySelector("[data-grammar]");
      const rects = Array.from(box?.children ?? [], (el) => {
        const r = el.getBoundingClientRect();
        return [r.left, r.top, r.width, r.height].map((v) => Math.round(v));
      });
      const rule = deck.plans?.find(
        (p) => p?.decision?.grammar === node?.dataset.grammar,
      )?.decision.rule;
      out[id] = {
        grammar: node?.dataset.grammar,
        rects,
        rule,
        words,
        dots: body.querySelectorAll(".extent").length,
        auto: body.querySelectorAll("[data-auto]").length,
      };
    }
    proof.remove();
    return out;
  }, examples);
  for (const [id, md] of examples.slice(0, 8)) {
    const item = outcomes[id];
    assert.equal(item.grammar, id, JSON.stringify(item));
    assert.ok(item.rule);
    if (examples.slice(0, 5).some((x) => x[0] === id)) {
      for (const p of md.split("\n\n")) assert.ok(item.words.includes(p));
    }
  }
  const metrics = examples.slice(0, 5).map(([id]) => outcomes[id].rects);
  const topology = metrics.map((rects) => [
    rects.length,
    rects[0][2] > rects[1][2] ? 1 : rects[0][2] < rects[1][2] ? -1 : 0,
    rects[1][0] > rects[0][0],
  ]);
  assert.ok(
    new Set(topology.map((t) => JSON.stringify(t))).size >= 4,
    JSON.stringify(metrics),
  );
  assert.equal(outcomes.benchmark.dots, 3);
  assert.equal(outcomes.period.dots, 3);
  assert.equal(outcomes.units.dots, 0);
  assert.ok(outcomes.units.words.includes("12일"));
  assert.notEqual(outcomes["negative-date"].grammar, "years");
  assert.notEqual(outcomes["different-fields"].grammar, "field-matrix");
  assert.equal(outcomes.uncertain.auto, 0);
  const boards = await page.evaluate(async () => {
    const out = [];
    for (const [density, percentage, paragraphs] of [
      ["adaptive", "29%", 2],
      ["adaptive", "129%", 2],
      ["dense", "29%", 4],
      ["sparse", "29%", 3],
    ]) {
      const passages = [
        "시설별 회수율을 점검한다.",
        "기준값은 " + percentage + "이고 상반기 관측값은 53%이다.",
        "보조 자료를 검토한다.",
        "관측 조건을 별도 기록한다.",
      ].slice(0, paragraphs);
      const md =
        "## 관측 기록\n\n" +
        passages.join("\n\n") +
        "\n\n| 사업 | 기준값 | 관측값 | 연말 목표 |\n|---|---|---|---|\n| 해온 | 29% | 53% | 65% |\n\n회수 → 정제 → 재공급\n\n~~~mermaid\nflowchart LR\n A[회수] --> B[정제]\n B --> C[재공급]\n~~~";
      const deck = await compose(
        md,
        {},
        { ...defaults, layoutEngine: "blocks", density, cacheLayouts: false },
        {},
        { title: "원표 일치 검사" },
      );
      const d = new DOMParser().parseFromString(deck.html, "text/html");
      out.push([
        d.querySelectorAll(".atlas-report").length,
        d.querySelectorAll("tbody tr").length,
        passages.every((t) => d.body.textContent.includes(t)),
      ]);
    }
    return out;
  });
  assert.deepEqual(boards, [
    [1, 1, true],
    [0, 1, true],
    [1, 1, true],
    [0, 1, true],
  ]);
  return {
    examples: examples.length,
    topology,
    roles: Object.fromEntries(
      examples.slice(0, 8).map(([id]) => [id, outcomes[id].rule]),
    ),
  };
}
