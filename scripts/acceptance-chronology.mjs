// Independent input at the chronology boundary, after sentence segmentation.
import { build } from "esbuild";
import assert from "node:assert/strict";

const bundle = await build({
  entryPoints: ["src/v4/chronology.ts"],
  bundle: true,
  write: false,
  platform: "browser",
  target: "es2022",
  format: "esm",
});
const { dated, startsWithDate, timeline } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
const yes = [
  [
    ["3월에 땅을 고르고 4월부터 6월까지 꽃을 심었다", "7월에 가지를 솎았다"],
    ["3월", "4월부터 6월까지", "7월"],
    ["땅을 고르고", "꽃을 심었다", "가지를 솎았다"],
  ],
  [
    ["2월 초에 섬을 떠났다", "3월 중순에 항구에 닿았고 4월 말에 정박했다"],
    ["2월 초", "3월 중순", "4월 말"],
    ["섬을 떠났다", "항구에 닿았고", "정박했다"],
  ],
  [
    [
      "그해 사월에 강당을 빌렸다",
      "시월에는 무대를 꾸몄고 늦은 십이월에야 막을 올렸다",
    ],
    ["그해 사월", "시월", "늦은 십이월"],
    ["강당을 빌렸다", "무대를 꾸몄고", "막을 올렸다"],
  ],
  [
    [
      "첫 세 달에는 50권을 읽었고 다음 세 달에는 70권, 마지막 세 달에는 100권을 읽었다",
    ],
    ["첫 세 달", "다음 세 달", "마지막 세 달"],
    ["50권을 읽었고", "70권", "100권을 읽었다"],
  ],
  [
    ["첫 한 주에는 답장을 썼다", "다음 한 주에는 종이를 모았다"],
    ["첫 한 주", "다음 한 주"],
    ["답장을 썼다", "종이를 모았다"],
  ],
  [
    [
      "스물둘에 기차를 탔다",
      "스물일곱에 배를 몰았고 마흔이 되던 해에 항해를 마쳤다",
    ],
    ["스물둘", "스물일곱", "마흔이 되던 해"],
    ["기차를 탔다", "배를 몰았고", "항해를 마쳤다"],
  ],
  [
    ["열세 살 때 기타를 배웠고 열여섯 살에 노래를 녹음했다"],
    ["열세 살 때", "열여섯 살"],
    ["기타를 배웠고", "노래를 녹음했다"],
  ],
  [
    [
      "수요일에는 오후 두 시 오 분에 상자를 보냈다",
      "두 시 십 분에는 우편을 뜯었고 두 시 반에는 일을 마쳤다",
    ],
    ["수요일에는 오후 두 시 오 분", "두 시 십 분", "두 시 반"],
    ["상자를 보냈다", "우편을 뜯었고", "일을 마쳤다"],
  ],
  [
    [
      "오전 11시 7분에 기계를 닦았다",
      "11시 12분에 전원을 켰고 11시 34분에 시험을 마쳤다",
    ],
    ["오전 11시 7분", "11시 12분", "11시 34분"],
    ["기계를 닦았다", "전원을 켰고", "시험을 마쳤다"],
  ],
  [
    ["지난해 봄에는 집을 지었다", "금년 시월에는 이사했다"],
    ["지난해 봄", "금년 시월"],
    ["집을 지었다", "이사했다"],
  ],
  [
    ["2028년 2월 28일부터 29일까지 점검하고 3월 1일에 재개했다"],
    ["2028년 2월 28일부터 29일까지", "3월 1일"],
    ["점검하고", "재개했다"],
  ],
  [
    ["오전 열 시부터 열한 시까지 독서하고 오후 두 시에 돌아갔다"],
    ["오전 열 시부터 열한 시까지", "오후 두 시"],
    ["독서하고", "돌아갔다"],
  ],
];
const no = [
  ["서울은 7월에, 부산은 8월에 개장한다"],
  ["행사는 오후 5시에 끝났고 시상식은 오후 7시에 열렸다"],
  ["6월부터 9월까지 있다가 10월 이전에 바뀌었다"],
  ["8세 아동은 보호자와, 10세 아동은 인솔자와 함께 입장한다"],
  ["세 살 아이는 웃고 다섯 살 아이는 잔다"],
  ["작년 13월에 공사가 시작되고 올해 5월에 개통했다"],
  ["3월에 열고 10월부터 다음 해 4월까지 수리한 뒤 7월 재개했다"],
  ["첫 세 주에는 32%, 다음 세 주에는 42%포인트, 마지막 세 주에 50%였다"],
  ["6월에 신청하고 9월부터 8월까지 편집한 뒤 11월에 출간했다"],
  ["3월에 배웠고 4월부터 7월까지 연습했다", "6월에 대학에 입학했다"],
  ["3월부터 7월까지 훈련하고 7월에 경기를 했다"],
  ["3월부터 7월까지 훈련하고 8월부터 13월까지 경기를 했다"],
  ["3월부터 7월까지 훈련하고 8월부터 10일까지 경기를 했다"],
  ["2027년 2월 28일부터 29일까지 점검하고 3월 1일에 재개했다"],
  ["이월에는 퇴근하고 일월에는 계약했다"],
  ["유월에 입주했다", "시월에 복귀했다"],
  ["스물다섯에 팔고 서른에 되샀다"],
  ["서른 살 때 집을 보러 갔고 열두 살에 계약했다"],
  ["첫 두 주에 노래를 듣고 다음 세 주에 시험을 치렀다"],
  ["첫 한 달에 정리하고 다음 한 주에 시험을 치렀다"],
  ["다음 네 달에 촬영하고 마지막 네 달에 편집했다"],
  ["첫 두 달에는 40권, 다음 두 달에는 90명, 마지막 두 달에는 70장을 읽었다"],
  ["오전 여덟 시 사십오 분에 열고 여덟 시 반에 닫았다"],
  ["목요일에는 오후 한 시에 접수하고 금요일에는 오후 두 시에 출근했다"],
  ["11시 5분에 문을 열고 11시 61분에 닫았다"],
  ["아침 장사, 저녁 주문"],
  ["매일 아홉 시 개장, 오전 여덟 시 세척"],
  ["사월 장미 가게, 시월 빵 가게"],
  ["3월 18일 수업, 2월 15일 비교"],
  ["9월까지 준비, 10월부터 발표"],
];

for (const [sentences, values, labels] of yes) {
  const s = sentences.join(", ");
  assert.ok(dated.test(sentences[0]), "first cue " + s);
  assert.ok(
    sentences.slice(1).every((t) => startsWithDate.test(t)),
    "continuation " + s,
  );
  const result = timeline(s, sentences.length > 1);
  assert.ok(result && !result.invalid, s + " " + result?.invalid);
  assert.deepEqual(result.spec, { family: "timeline", values, labels }, s);
  for (const value of [...values, ...labels]) assert.ok(s.includes(value));
}
for (const sentences of no) {
  const s = sentences.join(", ");
  const result = timeline(s, sentences.length > 1);
  assert.ok(!result || result.invalid, s);
}
// Exhaust the start / end / successor orderings. An inclusive range can
// never be interleaved with the next event, even at its right endpoint.
let windows = 0;
for (let a = 1; a <= 12; a++) {
  for (let b = 1; b <= 12; b++) {
    for (let c = 1; c <= 12; c++) {
      const values = [a + "월부터 " + b + "월까지", c + "월"];
      const s = values[0] + " 훈련하고 " + values[1] + "에 출전했다";
      const result = timeline(s, false);
      assert.equal(!!result && !result.invalid, a < b && b < c, s);
      assert.equal(result?.orderConflict, a >= b || b >= c, s);
      if (result && !result.invalid)
        assert.deepEqual(result.spec.values, values);
      windows++;
    }
  }
}
console.log(
  "Chronology",
  yes.length,
  "exact timelines,",
  no.length,
  "invalid or ambiguous timelines and",
  windows,
  "month permutations passed",
);
