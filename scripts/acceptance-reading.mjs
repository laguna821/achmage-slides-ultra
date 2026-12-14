import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({
  stdin: {
    contents: `export {relations} from './src/v4/evidence';export {parseNote} from "./src/v2/source";export {representation} from "./src/v3/representation";export {DEFAULT_SETTINGS} from "./src/settingsDefaults";`,
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "host",
      setup(b) {
        b.onResolve({ filter: /^node:crypto$/ }, () => ({
          path: "crypto",
          namespace: "mock",
        }));
        b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
          contents:
            'export function createHash(){throw Error("node-only hash")}',
        }));
        b.onResolve({ filter: /^obsidian$/ }, () => ({
          path: "host",
          namespace: "test",
        }));
        b.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents:
            'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export const requestUrl=()=>{throw Error("remote request")};',
        }));
      },
    },
  ],
  bundle: true,
  loader: { ".webp": "dataurl" },
  write: false,
  platform: "browser",
  format: "esm",
  target: "es2022",
  minify: true,
});

const { relations, parseNote, representation, DEFAULT_SETTINGS } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
const tests = [
  [
    "강변의 대출량은 17권이었다. 별관의 대출량은 12권이었다.",
    "대여 순서: 신청 → 확인 → 인계.",
  ],
  [
    "동관의 매출은 20원이었다. 서관의 매출은 18원이었다.",
    "예산은 운영비와 인건비로 나뉜다.",
  ],
];
for (const [a, b] of tests)
  for (const [x, y] of [
    [a, b],
    [b, a],
  ]) {
    const table = a.includes("대출량")
      ? "| 건물 | 대출량 |\n|---|---|\n|강변|17권|\n|별관|12권|"
      : "|부서|매출|\n|---|---|\n|동관|20원|\n|서관|18원|";
    const md = x + " " + y + "\n\n" + table;
    const [para, t] = (await parseNote(md, {}, DEFAULT_SETTINGS)).flatMap(
      (g) => g.blocks,
    );
    const rs = para.semantics.relations;
    let rep = representation(para, t, {}, true, true);
    const reversed = {
      ...para,
      semantics: { ...para.semantics, relations: [...rs].reverse() },
    };
    const second = representation(reversed, t, {}, true, true);
    assert.equal(
      rep.spec?.family,
      second.spec?.family,
      "earlier fact shadows a distinct reading task",
    );
    assert.equal(
      rep.spec.family,
      a.includes("대출량") ? "flowchart" : "mindmap",
    );
    assert.deepEqual(rep.options, second.options);
    assert.ok(rep.options.length >= 2);
    assert.ok(rep.options.some((o) => o.repeated));
    assert.equal(rep.options[0].repeated, false);
    for (const r of rs)
      assert.ok(!("spec" in structuredClone(r)), "fact contains renderer");
    assert.equal(
      representation(para, t, { hideAuto: true }, true, true).mode,
      "text",
    );
  }
console.log("four permutation and table overlap tests passed");

// Equivalent semantic slots under changes of vocabulary and punctuation.
for (const input of [
  "Aster recorded 17 tons. Lumen recorded 21 tons.",
  "Page A measured 7 ms, while Page B measured 10 ms.",
  "The first shift logged 41 minutes. The second shift logged 57 minutes.",
  "Temperature at Pier A was 24 °C. Temperature at Pier B was 28 °C.",
  "스카이 recorded 7 kg. 테라 recorded 9 kg.",
]) {
  const matches = relations(input).filter((r) => r.status === "confirmed");
  assert.equal(matches.length, 1, input);
  assert.equal(matches[0].kind, "comparison");
  assert.equal(matches[0].observations.length, 2);
}
for (const input of [
  "Atlas includes Cedar, Quartz and Oriel.",
  "Atlas consists of Cedar and Oriel.",
])
  assert.equal(
    relations(input).filter((r) => r.status === "confirmed")[0]?.kind,
    "hierarchy",
    input,
  );
for (const input of [
  "Aster recorded 17 tons. Lumen recorded 21 miles.",
  "Maybe Aster recorded 17 tons. Lumen recorded 21 tons.",
  "Aster recorded 17 tons. Lumen rejected 21 tons.",
  "Aster recorded 17 tons. Lumen recorded over 21 tons.",
  "Did Aster record 17 tons? Lumen recorded 21 tons.",
  "Atlas does not include Cedar and Oriel.",
  "Atlas includes only Cedar or Oriel.",
  "Atlas includes Cedar and excludes Quartz.",
  "Atlas includes Cedar and ships Quartz.",
  "Atlas includes an example and a hypothesis.",
  "Aster recorded 17 tons. Aster recorded 21 tons.",
  "The cost was 20 USD. The revenue was 35 USD.",
])
  assert.equal(
    relations(input).filter((r) => r.status === "confirmed").length,
    0,
    input,
  );
// Swapping an attachment construction, renaming entities or changing case
// must not turn a coordinated action into an owned object.
for (const predicate of ["includes", "consists of", "is divided into"]) {
  for (const [object, confirmed] of [
    ["linen and wool", true],
    ["the green room and the blue room", true],
    ["Cedar and excludes Quartz", false],
    ["platinum and transports silica", false],
    ["red yarn and inspects cotton", false],
  ]) {
    const input = "Fabric " + predicate + " " + object + ".";
    for (const text of [input, input.toUpperCase(), input.toLowerCase()]) {
      const tree = relations(text).filter(
        (r) => r.kind === "hierarchy" && r.status === "confirmed",
      );
      assert.equal(tree.length, Number(confirmed), text);
    }
  }
}
console.log("role binding and uncertainty controls passed");
