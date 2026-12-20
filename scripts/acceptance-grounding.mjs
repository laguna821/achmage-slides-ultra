import assert from "node:assert/strict";
import { build } from "esbuild";

// In-memory Markdown only. Exercise the same graph used for rendering.
const output = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `export { parseNote } from "./src/v2/source";
      export { DEFAULT_SETTINGS } from "./src/settingsDefaults";
      export { diagramFrom } from "./src/v2/atlas";
      export { analyzeGroups } from "./src/v4/graph";
      export { reject } from "./src/v4/evidence";
      export { closeLanguage } from "./src/v4/language";`,
  },
  plugins: [
    {
      name: "offline",
      setup(b) {
        b.onResolve({ filter: /^(obsidian|node:crypto)$/ }, ({ path }) => ({
          path,
          namespace: "offline",
        }));
        b.onLoad({ filter: /.*/, namespace: "offline" }, () => ({
          contents: `export const normalizePath=x=>x; export class Notice{}; export class TFile{};
          export function requestUrl(){throw Error("network")};
          export function createHash(){throw Error("node crypto")};`,
        }));
      },
    },
  ],
  bundle: true,
  write: false,
  platform: "browser",
  format: "esm",
  target: "es2022",
  minify: true,
});
const {
  parseNote,
  DEFAULT_SETTINGS,
  diagramFrom,
  closeLanguage,
  analyzeGroups,
  reject,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(output.outputFiles[0].contents).toString("base64")
);
async function analyze(md) {
  const groups = await parseNote(md, {}, DEFAULT_SETTINGS);
  const facts = [];
  for (const { blocks } of groups)
    for (const [i, b] of blocks.entries()) {
      const start = b.node.source.start;
      for (const f of b.semantics?.relations ?? []) {
        const next = blocks[i + (f.through ?? 0)];
        assert.ok(
          next &&
            f.start >= 0 &&
            f.end > f.start &&
            start + f.end <= next.node.source.end,
          md,
        );
        if (f.status !== "confirmed") {
          assert.equal(diagramFrom(f), undefined);
          continue;
        }
        assert.ok(f.support?.length);
        let at = f.start;
        const parts = f.support.map((s) => {
          assert.ok(s.start >= at && s.start < s.end && s.end <= f.end, md);
          at = s.end;
          return md.slice(start + s.start, start + s.end);
        });
        facts.push({ f, parts, raw: md.slice(start + f.start, start + f.end) });
      }
    }
  return facts;
}
// An inserted lead moves the following block. A code fence carries no
// semantic graph, so a stale index would either throw or credit the wrong card.
{
  const text = "## 도입\n\n관찰 순서를 확인한다.\n\n## 기록\n\n사전 안내.\n\n~~~text\nx\n~~~\n\n2031년 설치, 2033년 분석, 2035년 발표.";
  const groups = await parseNote(text, {}, { ...DEFAULT_SETTINGS, layoutEngine: "semantic", semanticSelection: "combined" });
  const blocks = groups.find(g => g.blocks.some(b => b.html?.includes("asu-coalesced-lead")))?.blocks;
  assert.equal(blocks?.length, 4);
  assert.equal(blocks[2].kind, "code");
  for (const [index, block] of blocks.entries()) {
    for (const unit of block.semantics?.graph?.units ?? []) assert.equal(unit.block, index);
  }
  assert.ok(blocks[3].semantics?.relations.some(r => r.kind === "time" && r.status === "confirmed"));
  assert.ok(!blocks[0].semantics?.relations.some(r => r.kind === "time"));
  assert.deepEqual(blocks.map(b => text.slice(b.node.source.start,b.node.source.end).trim()),
    ["관찰 순서를 확인한다.", "사전 안내.", "~~~text\nx\n~~~", "2031년 설치, 2033년 분석, 2035년 발표."]);
}
let positive = 0;
const expect = async (md, kind, labels, values) => {
  const facts = await analyze(md);
  assert.deepEqual(
    facts.map(({ f }) => [f.kind, f.labels, f.observations]),
    [[kind, labels, values]],
    md,
  );
  positive++;
  return facts[0];
};
// Diagram evidence keeps the original unit even for legacy bare-year views.
await expect("2031년 설치, 2033년 분석, 2035년 발표.", "time",
  ["설치", "분석", "발표"], ["2031년", "2033년", "2035년"]);
const events = ["first rehearsal", "lighting test", "public opening"];
const dates = ["March 2, 2032", "March 19, 2032", "May 9, 2032"];
const calendar = events.map((e, i) => e + " on " + dates[i] + ".");
for (const separator of [" ", "\n", "\r\n\r\n", "\n- ", "\r\n2. "]) {
  const tail = calendar
    .map((x, i) =>
      i
        ? separator.replace("2.", i + 1 + ".") + x
        : (separator.endsWith("- ")
            ? "- "
            : separator.endsWith("2. ")
              ? "1. "
              : "") + x,
    )
    .join("");
  const { parts } = await expect("## 🌱\n\n" + tail, "time", events, dates);
  assert.deepEqual(parts, calendar);
}
await expect(
  "The dates are " +
    dates.map((d, i) => d + " (" + events[i] + ")").join(", ") +
    ".",
  "time",
  events,
  dates,
);
await expect(
  "2032-04-05에 신작 발표를 마쳤고 2032-04-15에 낭독회를 진행했다.",
  "time",
  ["신작 발표", "낭독회"],
  ["2032-04-05", "2032-04-15"],
);
await expect(
  "먼저 자료 수집을 마치고 다음으로 시안 검토를 거친 뒤 마지막으로 현장 조사를 수행한다.",
  "sequence",
  ["자료 수집", "시안 검토", "현장 조사"],
);
await expect(
  "The crew performs site inspection first, then safety review, and finally transport booking.",
  "sequence",
  ["site inspection", "safety review", "transport booking"],
);
await expect(
  "평균 높이를 비교하면 북벽은 9m, 남벽은 12m, 동벽은 15m였다.",
  "comparison",
  ["북벽", "남벽", "동벽"],
  ["9m", "12m", "15m"],
);
const members = ["lanterns", "mirrors", "lamps"];
await expect(
  "We split optics into three groups, lanterns, mirrors and lamps.",
  "hierarchy",
  ["optics", ...members],
);
const { f, parts } = await expect(
  "## ✨\r\n\r\nThe collection includes:\r\n\r\n- lanterns\r\n- **mirrors**\r\n- lamps",
  "hierarchy",
  ["The collection", ...members],
);
assert.equal(f.through, 1);
assert.deepEqual(parts, [
  "The collection includes:",
  "lanterns",
  "**mirrors**",
  "lamps",
]);
await expect(
  "The category “optics” contains three sections, lanterns, mirrors and lamps.",
  "hierarchy",
  ["optics", ...members],
);
await expect("기구는 거울, 렌즈, 필터 세 종류로 구분된다.", "hierarchy", [
  "기구",
  "거울",
  "렌즈",
  "필터",
]);
const chain = [
  "North delivered 41 crates.",
  "South delivered 25 crates.",
  "West delivered 77 crates.",
];
const { parts: joined } = await expect(
  chain.slice(0, 2).join(" ") + "\n\n" + chain[2],
  "comparison",
  ["North", "South", "West"],
  ["41 crates", "25 crates", "77 crates"],
);
assert.deepEqual(joined, chain);
await expect(
  "The team opened East in 2020, West in 2021 and South in 2022.",
  "time",
  ["East", "West", "South"],
  ["2020", "2021", "2022"],
);
await expect(
  "자료 정리부터 시작해 현장 검토를 거쳐 최종 제출로 끝납니다.",
  "sequence",
  ["자료 정리", "현장 검토", "최종 제출"],
);
await expect("- The kit includes:\n  - Paint\n  - Chalk", "hierarchy", [
  "The kit",
  "Paint",
  "Chalk",
]);
await expect(
  "The cave contains three rooms: East, West and South.",
  "hierarchy",
  ["The cave", "East", "West", "South"],
);
const intro = "Colors:\n\n- Blue\n- Red";
const question = "- 접수 → 확인 → 반려?\n- 처리와 정리";
for (const [md, through, start] of [
  [intro, 1, 0],
  [question, undefined, 2],
]) {
  const { blocks } = (await parseNote(md, {}, DEFAULT_SETTINGS))[0];
  const [r] = blocks[0].semantics.relations;
  assert.equal(r.status, "suggested");
  assert.equal(r.start, start);
  assert.equal(r.through, through);
  assert.ok(r.option?.spec);
  assert.equal(diagramFrom(r), undefined);
}
const table =
  "| Section | Count |\n|---|---|\n| South | 25 crates |\n| **North** | 41 crates |";
for (const amended of [false, true]) {
  const md =
    chain.slice(0, 2).join("\n\n") +
    "\n\n" +
    (amended ? table.replace("41 crates", "41 boxes") : table);
  const [r] = await analyze(md);
  assert.deepEqual(r.f.witness?.rows, amended ? undefined : [1, 0]);
}
// A deliberate rejection must survive a later pass, even when an aligned
// reading is still possible. Also reject a conflict owned by a later block.
for (const [md, index] of [
  [calendar.join(" "), 0],
  [chain[0] + "\n\n" + chain.slice(1).join(" "), 1],
]) {
  const gs = await parseNote(md, {}, DEFAULT_SETTINGS);
  const blocks = gs[0].blocks;
  const f = blocks[0].semantics.relations[0];
  if (index) {
    blocks[0].semantics.relations = [];
    const r = { ...f, start: 0, end: chain[1].length, through: undefined };
    reject(r);
    blocks[index].semantics.relations = [r];
  } else reject(f);
  await analyzeGroups(gs);
  assert.ok(
    blocks.every((b) =>
      b.semantics.relations.every((r) => r.status === "rejected"),
    ),
  );
}
  await expect("2016년 문을 열었다. 2021년 정원을 확장했다.", "time",
    ["문을 열었다","정원을 확장했다"], ["2016년","2021년"]);
  await expect("The steps are Arrive, Check, then Leave.", "sequence",
    ["Arrive","Check","Leave"]);
  await expect("재료 36kg · 표본 22kg · 시료 14kg.", "comparison",
    ["재료","표본","시료"],["36kg","22kg","14kg"]);
  await expect("강마을 21명, 물마을 15명, 들마을 18명.", "comparison",
    ["강마을","물마을","들마을"],["21명","15명","18명"]);
  await expect("경기 기록은 여는 글, 경기 결과, 인터뷰로 나뉜다.", "hierarchy",
    ["경기 기록","여는 글","경기 결과","인터뷰"]);
  await expect("구성비는 실내 22%, 야외 32%, 순회 46%이다.", "comparison",
    ["실내","야외","순회"],["22","32","46"]);
  await expect("길이를 비교하면 견본석은 12cm, 모서리는 23cm, 측벽은 36cm였다.", "comparison",
    ["견본석","모서리","측벽"],["12cm","23cm","36cm"]);
  // Identical measured fields, even when editors choose a different visual
// delimiter. Each evidence slice must still point to the original member.
for (const separator of [" / ", " ▪ ", " · ", " ｜ "]) {
  for (const [labels, values] of [
    [["유자", "자두", "귤"], ["62g", "90g", "120g"]],
    [["Denim", "Wool", "Silk"], ["7 pieces", "5 pieces", "3 pieces"]],
    [["Tulip", "Iris", "Fennel"], ["1,050.4mg", "101.3mg", "19.7mg"]],
  ]) {
    const members = labels.map((name, i) => name + " " + values[i]);
    const found = await expect(members.join(separator) + ".", "comparison", labels, values);
    assert.deepEqual(found.parts, members);
  }
}
const unsafe = [
  "2016년 파견과 2019년 귀국은 오보였다.",
  "2022년 합병 및 2024년 분사는 모두 토의 대상이다.",
  "Mint 2g / Oat 3g / Rice 7kg.",
  "Mint 2g / Oat 3g / Mint 4g.",
  "Mint 2g / Oat 3g / total 5g.",
  "Mint 2g / Oat 3g / Rice 4g with syrup.",
  "Mint 2g / Oat 3g / Rice 4g?",
  "Mint 2g / Oat 3g / Rice 4g / 8g.",
  "Mint 2g / Oat 3g / Rice 4g /",
  "Mint 2g + Oat 3g + Rice 4g.",
  "Mint 2g / Oat 3g ▪ Rice 4g.",
  "Mint 2g / Oat 3g / Rice 4g not measured.",
  "20km/h / 35km/h / 70km/h.",
  "가격 1,000원 / 수입 3,000원 / 이익 2,000원.",
  "2023/06/01 / 2024/02/01 / 2026/08/01.",
  "A 4g / B 7g.",
  "Tea 21g / Cake 25g / Salt 80g. That claim is not true.",
    "The committee withdrew the sequence Start → Pause → End.",
    "2017년 교환전과 2023년 초대전은 모두 폐기된 제안이다.",
  "- The kit includes:\n  - sugar\n  - paint\n    - [ ] lead\n  - batteries",
  "The report excludes March 1, 2032 (setup) and April 1, 2032 (launch).",
    "The report rejects March 1, 2032 (setup) and April 1, 2032 (launch).",
    "The report omits March 1, 2032 (setup) and April 1, 2032 (launch).",
  "The crew didn’t perform site inspection first, then safety review, and finally transport booking.",
  "The crew didn't perform site inspection first, then safety review, and finally transport booking.",
  "The category “optics” includes glass or metal.",
  "“The collection includes lanterns, mirrors and lamps.”",
  "The category “optics” contains four sections, lanterns, mirrors and lamps.",
  "기구는 거울, 렌즈, 필터 두 종류로 구분된다.",
  "The kit includes:\n\n- sugar\n- [ ] paint",
  "The kit includes:\n\n- sugar\n- salt\n- [ ] paint",
  "For example.\n\nThe kit includes:\n\n- sugar\n- salt",
  "The kit includes:\n\n- sugar\n- sugar",
  "For example:\n\nThe kit includes:\n\n- sugar\n- paint",
  "The kit includes:\n\n> lanterns\n> mirrors",
  "The kit includes:\n\n- lanterns\n- mirrors?",
  "The kit includes:\n\n- lanterns\n- mirrors\n- no batteries",
  "North delivered 3 cups.\n\nSouth delivered 8 bowls.",
  "North delivered 3 cups.\n\nThe order arrived.\n\nSouth delivered 8 cups.",
  "- Arrival\n  - North delivered 3 cups.\n- Departure\n  - South delivered 8 cups.",
  "The schedule lists March 12, 2032 (review), March 10, 2032 (sale).",
  "May 1, 2030 (trip), February 29, 2031 (visit).",
  "The dates were 2030-01-01 (draft), 2030-01-01 (review).",
  "2030-05-31에 신작 발표를 진행했고 2030-06-31에 전시를 마쳤다.",
  "The schedule might show March 1, 2032 for setup and April 1, 2032 for launch.",
  "The crew performs calibration first, then safety review, and finally maintenance?",
  "First, blue. Next, green. Finally, red.",
  "평균 높이를 비교하면 북벽은 9m, 남벽은 12km, 동벽은 15m였다.",
  "평균 높이를 비교하면 북벽은 9m, 남벽은 12m, 동벽은 15m였을까?",
  "The dates are March 3, 2032 (scan), March 6, 2032 (post). That claim is not true.",
  "The cave contains four rooms: East, West and South.",
];
for (const md of unsafe) assert.deepEqual(await analyze(md), [], md);
closeLanguage();
console.log({ positive, negative: unsafe.length });
