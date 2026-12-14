import assert from "node:assert/strict";
import { build } from "esbuild";

// The grammar only owns endpoint binding and ordering. The evidence layer
// separately owns statement boundaries, uncertainty and source offsets.
const integrated = process.argv.includes("--integrated");
const bundle = await build({
  entryPoints: [
    integrated ? "src/v4/evidence.ts" : "src/v4/parallelMeasures.ts",
  ],
  bundle: true,
  platform: "browser",
  target: "es2022",
  format: "esm",
  write: false,
});
const { parallelMeasures, relations } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
function read(statement) {
  if (integrated)
    return relations(statement + ".").find((r) => r.status === "confirmed")
      ?.spec;
  return parallelMeasures(statement)?.spec;
}
const examples = [
  [
    "유리온실의 발아율은 94.5%로 노지의 81%와 차광막의 86%를 웃돌았다",
    "발아율",
    ["유리온실", "노지", "차광막"],
    ["94.5%", "81%", "86%"],
  ],
  [
    "어제 제시간에 도착한 비율은 동문에서 96%, 북문에서 83%, 정문에서 77%였다",
    "어제 제시간에 도착한 비율",
    ["동문", "북문", "정문"],
    ["96%", "83%", "77%"],
  ],
  [
    "분기별 운임은 철도가 9,800원으로 가장 적었고 버스가 15,000원으로 가장 많았다",
    "분기별 운임",
    ["철도", "버스"],
    ["9,800원", "15,000원"],
  ],
  [
    "구리선의 평균 전송 시간은 44 ms로 철선의 80 ms를 밑돌았다",
    "평균 전송 시간",
    ["구리선", "철선"],
    ["44 ms", "80 ms"],
  ],
  [
    "전시 평가 점수는 산이 12점으로 제일 높았으며, 들이 10점으로 제일 낮았다",
    "전시 평가 점수",
    ["산", "들"],
    ["12점", "10점"],
  ],
  [
    "아침 수거량은 동쪽에서는 6.80 kg이고 서쪽에서는 2.40 kg이다",
    "아침 수거량",
    ["동쪽", "서쪽"],
    ["6.80 kg", "2.40 kg"],
  ],
  [
    "평균 작업 시간은 조립이 27분, 검사가 15분, 운반이 11분이었다",
    "평균 작업 시간",
    ["조립", "검사", "운반"],
    ["27분", "15분", "11분"],
  ],
  [
    "북부의 생산량은 2,150톤으로 남부의 2,130톤을 상회했다",
    "생산량",
    ["북부", "남부"],
    ["2,150톤", "2,130톤"],
  ],
  [
    "수거량은 북쪽 지점에서 20kg, 서쪽 지점에서 14kg이었다",
    "수거량",
    ["북쪽 지점", "서쪽 지점"],
    ["20kg", "14kg"],
  ],
  [
    "평균 응답 시간은 두꺼운 선이 33ms, 가는 선이 27ms였다",
    "평균 응답 시간",
    ["두꺼운 선", "가는 선"],
    ["33ms", "27ms"],
  ],
  [
    "공급 가격은 반품부가 1,040원, 신규부가 1,040원이었다",
    "공급 가격",
    ["반품부", "신규부"],
    ["1,040원", "1,040원"],
  ],
  [
    "회수 횟수는 지난해가 230회, 올해가 271회였다",
    "회수 횟수",
    ["지난해", "올해"],
    ["230회", "271회"],
  ],
  [
    "창고별 방문자 수는 본관이 110명으로 가장 많고 부속관이 80명으로 가장 적다",
    "창고별 방문자 수",
    ["본관", "부속관"],
    ["110명", "80명"],
  ],
  [
    "후보별 득표율은 나무가 55.25%로 가장 높고 바다가 44.75%로 가장 낮습니다",
    "후보별 득표율",
    ["나무", "바다"],
    ["55.25%", "44.75%"],
  ],
];
const ambiguous = [
  "창고별 방문자 수는 본관이 110건, 부속관이 80건이었다",
  "창고별 방문자 수는 본관이 110명으로 가장 적고 부속관이 80명으로 가장 많다",
  "지출은 동쪽 지점에서 15원, 동쪽  지점에서 12원이었다",
  "거래액은 올해 지점에서 10원, 지난달 지점에서 44원이었다",
  "지출은 작년 동문에서 320원, 올해 서문에서 220원이었다",
  "환급액은 전년이 30만원, 신관이 50만원이었다",
  "회수 횟수는 전월이 50회, 지난해가 40회였다",
  "입장료는 동쪽이 2명, 서쪽이 1명이었다",
  "온도는 앞쪽에서 3원, 뒤쪽에서 4원이었다",
  "농도는 물이 3건, 과즙이 4건이었다",
  "작업 시간은 첫날이 3명, 이튿날이 6명이었다",
  "발송 건수는 동쪽 판매액이 3건, 서쪽 수입이 6건이었다",
  "표본 번호는 간선이 9건, 지선이 1건이었다",
  "총량은 북쪽이 5kg, 남쪽이 1kg이었다",
  "판매량은 전체가 5kg, 남쪽이 1kg이었다",
  "주문 건수는 전체 지점에서 4건, 남쪽 지점에서 1건이었다",
  "판매 금액은 북부 합계가 400원, 남부 합계가 100원이었다",
  "수입이 많은 경우 지출은 지점에서 200원, 창구에서 100원이었다",
  "입장 인원은 앞에서 -3명, 뒤에서 1명이었다",
  "질량은 동쪽에서 10kg, 서쪽에서 100000000000000001kg이었다",
  "유리온실의 발아율은 80%로 노지의 81%와 차광막의 76%를 웃돌았다",
  "유리온실의 발아율은 80%로 노지의 80%를 밑돌았다",
  "유리온실의 발아율은 80%로 노지의 70%보다 10%포인트 높았다",
  "송신 시간은 광섬유가 12ms로 가장 높았고 구리가 24ms로 가장 낮았다",
  "송신 시간은 광섬유가 18ms로 가장 높았고 구리가 12ms로 가장 높았다",
  "송신 시간은 광섬유가 12ms로 가장 높았고 구리가 12ms로 가장 낮았다",
  "송신 시간은 광섬유가 18ms로 가장 높았고 구리가 12ms로 가장 짧았다",
  "적용률은 구관에서 85%, 신관에서 43명이었다",
  "적용률은 구관에서 85명, 신관에서 43명이었다",
  "적용률은 구관에서 85%, 구관에서 43%였다",
  "적용률은 구관에서 약 85%, 신관에서 43%였다",
  "적용률은 구관에서 85%, 신관에서 43%라는 추측이다",
  "점수는 본부에서 9점, 추가로 2점이었다",
  "입장료는 일반이 200원, 할인이 30원 줄었다",
  "입장료는 일반이 200원, 할인이 30원 차이였다",
  "건수는 소계가 100건, 동부가 50건이었다",
  "건수는 서울이 100건, 합계가 150건이었다",
  "제작비는 본사가 340원, 협력사의 순익이 200원이었다",
  "공정은 조립 횟수가 3회, 검사 시간이 2시간이었다",
  "오전의 대출 건수는 30건으로 오후의 분실 건수 29건을 웃돌았다",
  "지급액은 본관에서 1억 원 200만원, 별관에서 2억 원 300만원이었다",
  "소모량은 본관에서 3kg/시, 별관에서 5kg/시였다",
  "소모량은 본관에서 3L, 별관에서 5L였다",
  "수율은 지점에서 10~20%, 본점에서 30%였다",
  "판매액은 앞에서 2,40원, 뒤에서 3,60원이었다",
  "신고 건수는 동쪽에서 12건",
  "대출 건수는 작년 동쪽에서 10건, 올해 서쪽에서 12건이었다",
];
for (const [sentence, measure, labels, values] of examples) {
  const expected = { family: "bar", measure, labels, values };
  assert.deepEqual(read(sentence), expected, sentence);
  for (const part of [measure, ...labels, ...values])
    assert.ok(sentence.includes(part), "invented label or value");
}
for (const sentence of ambiguous)
  assert.equal(read(sentence), undefined, sentence);

// Order the bars by source position. Rank words constrain the values but
// never sort them or permit a chart from a delta/contradictory ranking.
let permutations = 0;
for (const [direction, sign] of [
  ["상회했다", 1],
  ["하회했다", -1],
]) {
  for (const a of [3, 4, 5])
    for (const b of [3, 4, 5])
      for (const c of [3, 4, 5]) {
        const sentence =
          "벽돌의 질량은 " +
          a +
          "kg으로 판재의 " +
          b +
          "kg과 철골의 " +
          c +
          "kg을 " +
          direction;
        const actual = read(sentence);
        if (sign * (a - b) > 0 && sign * (a - c) > 0) {
          assert.deepEqual(
            actual?.values,
            [a + "kg", b + "kg", c + "kg"],
            sentence,
          );
          assert.deepEqual(actual.labels, ["벽돌", "판재", "철골"]);
        } else assert.equal(actual, undefined, sentence);
        permutations++;
      }
}
console.log({
  integrated,
  observations: examples.length,
  counterexamples: ambiguous.length,
  permutations,
});
