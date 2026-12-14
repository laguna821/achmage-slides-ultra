import { build } from "esbuild";
import assert from "node:assert/strict";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";

const bundle = await build({
  entryPoints: ["src/v4/evidence.ts"],
  write: false,
  platform: "browser",
  bundle: true,
  format: "esm",
  target: "es2022",
});
const { relations, spans, tableRelation } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

const head = ["회랑", "실측", "대조군"];
const rows = [
  ["북쪽", "6.1밀리미터", "12밀리미터"],
  ["남쪽", "8.7밀리미터", "14밀리미터"],
];
const raw = "변동 폭은 북쪽이 6.1밀리미터, 남쪽이 8.7밀리미터였다.";
assert.equal(relations(raw).filter((r) => r.status === "confirmed").length, 0);
function verify(text, values = rows, headers = head) {
  const [unit] = spans(text);
  return tableRelation(unit, headers, values, "hash");
}
const aligned = verify(raw);
assert.equal(aligned.status, "confirmed");
assert.deepEqual(aligned.spec.labels, ["북쪽", "남쪽"]);
assert.deepEqual(aligned.spec.values, ["6.1밀리미터", "8.7밀리미터"]);
assert.deepEqual(aligned.witness, { hash: "hash", column: 1, rows: [0, 1] });
assert.deepEqual(
  verify("남쪽에서 8.7밀리미터, 북쪽에서 6.1밀리미터로 측정했다.").witness.rows,
  [1, 0],
);
assert.deepEqual(
  verify("**북쪽**은 6.1밀리미터가 나왔고 **남쪽**은 8.7밀리미터가 나왔다.")
    .spec.labels,
  ["북쪽", "남쪽"],
);
const prices = [
  ["표준", "1,500원"],
  ["희귀", "2,800원"],
];
assert.deepEqual(
  verify(
    "표준 판의 인쇄비는 1,500원이었고 희귀 판의 인쇄비는 2,800원이었다.",
    prices,
    ["종류", "인쇄비"],
  ).spec.values,
  ["1,500원", "2,800원"],
);
const controls = [
  [
    "북쪽이 4kg, 남쪽이 7kg, 전체가 11kg이었다.",
    [["북쪽", "4kg"], ["남쪽", "7kg"], ["전체", "11kg"]],
    ["구역", "질량"],
  ],
  [raw.replace("8.7", "8.8")],
  [raw.replace("6.1", "16.1")],
  [raw.replace("8.7밀리미터", "8.7밀리미터/초")],
  [raw.replace("8.7밀리미터", "8.7밀리미터씩이 아니었다")],
  [raw.replace("북쪽", "서북쪽")],
  [raw.replace("남쪽이", "남쪽에서")],
  ["변동 폭은 북쪽이 8.7밀리미터, 남쪽이 6.1밀리미터였다."],
  ["변동 폭은 북쪽이 6.1밀리미터, 남쪽이 8.7밀리미터일까?"],
  ["예를 들어 " + raw],
  ["북쪽이 6.1밀리미터, 남쪽이 8.7밀리미터로 보인다는 가설이다."],
  ["북쪽이 6.1밀리미터 이상, 남쪽이 8.7밀리미터 이하이다."],
  ["북쪽이 6.1밀리미터, 남쪽이 8.7밀리미터가 아니었다."],
  ["북쪽이 6.1밀리미터, 남쪽이 8.7밀리미터라면 충분하다."],
  ["북쪽이 6.1밀리미터, 남쪽이 8.7밀리미터, 서쪽이 2밀리미터다."],
  ["북쪽이 6.1밀리미터, 남쪽이 8.7밀리미터로 줄었다."],
  ["북쪽이 6.1밀리미터, 남쪽이 8.7밀리미터로 잘못 적었다."],
  ["북쪽의 길이는 6.1밀리미터, 남쪽의 폭은 8.7밀리미터였다."],
  ["북쪽은 6.1밀리미터였다."],
  ["북쪽은 `6.1밀리미터`였고 남쪽은 8.7밀리미터였다."],
  [raw, [...rows, ["서쪽", "9밀리미터", "2밀리미터"]]],
  [raw, rows.map(([k, v]) => [k, v, v])],
  [raw, rows.map(([, v, b]) => ["북쪽", v, b])],
  [raw, rows.map(([k, v, b]) => [k, v.replace("밀리미터", "kg"), b])],
  [raw, rows, ["회랑", "학번", "대조군"]],
];
for (const [text, data, labels] of controls)
  assert.notEqual(verify(text, data, labels)?.status, "confirmed", text);
console.log(
  "Table evidence: 4 verified joins and",
  controls.length,
  "negative controls",
);
