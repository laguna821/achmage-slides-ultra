import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({
  stdin: {
    contents:
      'export {relations} from "./src/v4/evidence";export {program,diagramFrom} from "./src/v2/atlas"',
    resolveDir: process.cwd(),
  },
  bundle: true,
  format: "esm",
  write: false,
  target: "es2022",
});
const { relations, diagramFrom, program } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
const confirmed = (s) => relations(s).filter((r) => r.status === "confirmed");
const fails = [];
function test(s, fn) {
  try {
    fn(confirmed(s));
  } catch (e) {
    fails.push([s.slice(0, 100), e.message.slice(0, 130)]);
  }
}
function one(s, kind, fn = () => {}) {
  test(s, (a) => {
    assert.equal(a.length, 1);
    const [r] = a;
    assert.equal(r.kind, kind);
    assert.equal(s.slice(r.start, r.end), s);
    fn(diagramFrom(r), r);
  });
}
const words = [
  ["일곱", "스물두", "서른여덟"],
  ["칠", "이십이", "삼십팔"],
  ["7", "22", "38"],
];
let pairs = 0;
for (const [a, b, c] of words) {
  for (const sep of [" ", "\n", "\r\n"]) {
    const s = [
      "서가의 대출량은 " + a + " 권이었다.",
      "별관의 대출량은 " + b + " 권이었다.",
      "본관의 대출량은 " + c + " 권이었다.",
    ].join(sep);
    one(s, "comparison", (spec, r) => {
      assert.deepEqual(spec.labels, ["서가", "별관", "본관"]);
      assert.deepEqual(spec.values, [a + " 권", b + " 권", c + " 권"]);
      assert.equal(spec.measure, "대출량");
      assert.deepEqual(
        r.support.map((t) => s.slice(t.start, t.end)),
        s.split(/(?<=\.)\s+/u),
      );
    });
    pairs++;
  }
}
one("남쪽의 평균 길이는 11cm였다. 북쪽의 평균 길이는 13cm였다.", "comparison");
one("이용 건수는 동관이 8건이었다. 서관은 10건이었다.", "comparison");
one(
  "비어 있으면 두 칸이 표시됐고, 겹치면 네 칸이 표시됐다.",
  "comparison",
  (spec) => {
    assert.deepEqual(spec.values, []);
    assert.match(spec.labels[0], /비어 있으면/);
    assert.match(spec.labels[1], /겹치면/);
  },
);
one(
  "북안에서는 열 명 중 두 명이 돌아갔다. 같은 조사에서 남안은 네 명, 동쪽은 여섯 명이 돌아갔다.",
  "comparison",
  (spec) => {
    assert.deepEqual(spec.values, []);
    assert.match(spec.labels[0], /열 명 중/);
  },
);
one(
  "오후 두 시에 서류를 받았다. 오후 세 시가 되자 안내를 마쳤다.",
  "time",
  (spec) => assert.deepEqual(spec.values, ["오후 두 시", "오후 세 시"]),
);
one("가공 순서는 세척 → 분쇄 → 건조 순서를 따른다.", "sequence", (spec) =>
  assert.deepEqual(spec.labels, ["세척", "분쇄", "건조"]),
);
const tree =
  "서고는 기록부와 출판부로 나뉜다. 기록부에는 보존팀과 열람팀이 속한다. 출판부에는 인쇄팀과 제본팀이 속한다. 보존팀은 종이반과 필름반으로 나뉜다.";
one(tree, "hierarchy", (spec) => {
  assert.deepEqual(spec.parents, [-1, 0, 0, 1, 1, 2, 2, 3, 3]);
  assert.match(program(spec), /\n        종이반\n        필름반/);
});
one(
  "자료실은 분류반과 복제반으로 구성된다. 분류반 아래에는 동양부와 서양부가 있다. 복제반 아래에는 수작업부와 전산부가 있다.",
  "hierarchy",
  (s) => assert.deepEqual(s.parents, [-1, 0, 0, 1, 1, 2, 2]),
);
one(
  "서고 산하에는 총무팀과 구매팀이 있다. 총무팀에는 사무반과 관리반이, 구매팀에는 조달반과 승인반이 속한다.",
  "hierarchy",
  (s) => assert.deepEqual(s.parents, [-1, 0, 0, 1, 1, 2, 2]),
);
// Hold the speech act constant while changing domain, case and word order.
one(
  "마을은 두레와 공연조를 거느린다. 두레 밑에는 운영반과 지원반을 두고, 공연조 밑에는 무대반과 홍보반을 두었다.",
  "hierarchy",
  (s) => assert.deepEqual(s.parents, [-1, 0, 0, 1, 1, 2, 2]),
);
one(
  "물감은 한색과 난색으로 구별했다. 한색에 속하는 두 빛은 청색과 남색이다. 난색에는 황색과 주홍색을 넣었다.",
  "hierarchy",
  (s) => assert.equal(s.parents.length, 7),
);
one(
  "밤 7시 5분에 종을 울렸다. 밤 9시 12분에 방문객이 나오면서 문을 닫았다.",
  "time",
);
one(
  "달력 81년 5월에 첫 공연을 열었다. 그해 8월에 소극장을 빌렸고 9월에 마지막 공연을 했다.",
  "time",
  (s) => assert.equal(s.labels.length, 3),
);
one("봄달 7일에 파종했다. 10일에 싹이 났고 12일에 잎이 폈다.", "time", (s) =>
  assert.equal(s.labels.length, 3),
);
one(
  "9월 7일에 사진을 찍었다. 9월 10일에는 제본을 맡겼다. 책을 받은 날은 9월 20일이다.",
  "time",
  (s) => assert.equal(s.labels.length, 3),
);
one(
  "틀을 만들 때는 종이를 펼친다. 이어 끝을 접어 고정한다. 마지막에 가운데를 잘라 낸다.",
  "sequence",
  (s) => assert.equal(s.labels.length, 3),
);
one(
  "종이에 적힌 날짜를 찾는다. 그다음 일치한 낱장을 고른다. 대조가 끝나면 장부에 표시한다.",
  "sequence",
  (s) => assert.ok(s.condition >= 0),
);
one(
  "따로 분류한 표본은 서쪽에서 일곱 장, 남쪽에서 네 장, 북쪽에서 세 장이었다.",
  "comparison",
  (s) => assert.deepEqual(s.values, ["일곱 장", "네 장", "세 장"]),
);
one(
  "어제 본 열 팀 가운데 오전에는 세 팀이 도착했다. 오후에는 같은 열 팀 중 네 팀이 도착했다.",
  "comparison",
  (s) => assert.ok(!s.values.length),
);
one(
  "세탁 후 평균 폭은 두 자 반이었다. 건조 후 평균 폭은 석 자였다.",
  "comparison",
  (s) => assert.deepEqual(s.values, ["두 자 반", "석 자"]),
);
test("입장료는 동관이 500원, 서관이 800원이다. 같은 건물의 물품 보관은 200원이다.", (r) =>
  assert.deepEqual(r[0].spec.labels, ["동관", "서관"]));
test("교통부는 운영팀과 설계팀으로 나뉜다. 운영팀에는 매주 회의와 교육이 있다.", (r) =>
  assert.ok(!r[0].branches));
one(
  "북부는 열두 명 중 세 명이 참석했고, 남부는 열다섯 명 중 다섯 명이 참석했다.",
  "comparison",
);
one(
  "나무에서 잰 평균 지름은 34눈금이었다. 강가에서 잰 평균 지름은 28눈금이었다.",
  "comparison",
);
one(
  "농장에서 재배한 묘목은 북부에서 평균 열일곱 다발, 남부에서 평균 스무 다발이었다.",
  "comparison",
);
one(
  "도시 소속 극장은 동부관과 서부관으로 이뤄진다. 꽃극장과 돌극장은 동부관 소속이다. 산극장과 빛극장은 서부관 소속이다.",
  "hierarchy",
  (spec) => assert.deepEqual(spec.parents, [-1, 0, 0, 1, 1, 2, 2]),
);
one(
  "2020년 봄에는 극장이 문을 열었다. 2020년 가을에 ‘첫눈’이 공연됐다. 겨울 행사는 2021년 봄에 열렸다.",
  "time",
  (s) => assert.ok(s.labels.at(-1).includes("겨울 행사")),
);
one(
  "먼저 도안에 선을 긋는다. 색종이를 겹쳐 접고 한쪽을 자른다. 선이 드러나면 점을 찍는다.",
  "sequence",
  (s) => assert.ok(s.condition !== undefined),
);
one("도시를 가로지르는 길을 큰길과 작은길로 나눴다.", "hierarchy", (spec) =>
  assert.deepEqual(spec.labels, ["도시를 가로지르는 길", "큰길", "작은길"]),
);
one("우리는 출품작을 사진과 조각으로 나눴다.", "hierarchy", (spec) =>
  assert.equal(spec.labels[0], "출품작"),
);
one(
  "종이의 위치를 확인한다. 이어 모서리를 잘라 낸다. 잘라 낸 부분은 노란 상자에 넣는다.",
  "sequence",
);
one(
  "같은 스무 개를 놓고 금이 생긴 개수를 셌다. 북관에서 확인한 것은 다섯 개였다. 남관에서 확인한 것은 열 개였다.",
  "comparison",
  (spec) => {
    assert.equal(spec.labels.length, 2);
    assert.deepEqual(spec.values, []);
  },
);
one(
  "유리의 간격을 잰다. 눈금을 읽고 그 값을 노트에 옮긴다. 맨 끝에 온도를 기록한다.",
  "sequence",
  ({ labels }) => assert.equal(labels.length, 4),
);
test("가정하자.\n\n제과점은 본관과 별관으로 나뉜다.", (r) =>
  assert.equal(r.length, 1));
test("교향악단은 연주부와 관리부로 나뉜다. 연주부에 속한 단원은 지휘자와 곡을 연습했다.", (r) =>
  assert.ok(!r[0]?.branches));
one(
  "대회는 예선과 본선으로 나뉜다. 예선에 속한 두 경기는 작문과 독서다.",
  "hierarchy",
  (d) => assert.equal(d.labels.length, 5),
);
one(
  "동쪽은 한 상자에 평균 800원이었다. 서쪽은 한 상자당 평균 900원이었다.",
  "comparison",
);
const negative = [
  "신청 → 검토 → 완료. 이 순서는 추정이다.",
  "동관의 방문 수는 3건이다. 서관의 방문 수는 4건이다. 이것은 추정이다.",
  "극단 소속 배우는 감독과 식사를 했다.",
  "학교의 음악 점수는 80점이다. 회사의 신용 점수는 60점이다.",
  "택시는 승객 한 명당 평균 10원이었다. 숙소는 건물 한 채에 평균 30원이었다.",
  "가정하자. 제과점은 본관과 별관으로 나뉜다.",
  "가정하자. 2018년에는 계약했다. 2019년에는 입주했다.",
  "조직은 연구부와 교육부로 나뉜다. 이 분류는 사실이 아니다.",
  "먼저 이름을 적는다. 기상청은 기온을 측정한다. 마지막으로 서류를 제출한다.",
  "먼저 이름을 적는다. 다음으로 날짜를 적는다. 어느 학생은 신문을 읽는다.",
  "동관의 입장료는 500원이다. 물품 보관은 200원이다.",
  "재단은 연구부와 운영부로 나뉜다. 연구부는 실험팀과 기획팀으로 나뉜다. 재단은 실험팀 소속이다.",
  "재단은 연구부와 운영부로 나뉜다. 연구부는 실험팀과 기획팀으로 나뉜다. 실험팀은 재단을 포함한다.",
  "계절이 바뀐다. 연못이 얼고 바람이 분다. 마지막에 눈이 내린다.",
  "같은 스무 개를 놓고 금이 생긴 개수를 셌다. 북관에서 확인한 것은 스물다섯 개였다. 남관에서 확인한 것은 열 개였다.",
  "같은 스무 개를 놓고 금이 생긴 개수를 셌다. 북관에서 확인한 것은 다섯 개였다. 남관에서 버린 것은 열 개였다.",
  "같은 스무 개를 놓고 금이 생긴 개수를 셌다. 북관에서 확인한 것은 다섯 개였다. 남관에서 확인한 것은 한 상자였다.",
  "종이의 위치를 확인한다. 이어 모서리를 잘라 낸다. 내려온 비는 바닥에 고인다.",
  "종이의 위치를 확인한다. 이어 모서리를 잘라 낸다. 잘라 낸 부분은 보관하지 않는다.",
  "원본의 면적은 15눈금이었다. 복제본의 길이는 13눈금이었다.",
  "왼쪽의 평균 길이는 19마디였다. 오른쪽의 평균 길이는 7분이었다.",
  "첫 서랍에는 27호가 있다. 둘째 서랍에는 43호가 있다.",
  "2022년 봄에 도서관이 문을 열었다. 2021년 여름에 문을 닫았다.",
  "먼저 신청서를 읽는다. 호수에는 물고기가 산다. 마지막으로 신청서를 제출한다.",
  "평균 시간은 아침에 약 30초였다. 같은 날 저녁에는 대략 35초였다.",
  "강원은 100명 중 60명이 입학했다. 같은 날 부산은 100명 중 90명이 졸업했다.",
  "2019년에 가입자는 다섯 명이었다. 2020년에 탈퇴자는 여섯 명이었다.",
  "첫 조사에서는 10명 중 2명이 참석했다. 같은 조사에서 다른 반은 5명 중 8명이 참석했다.",
  "먼저 이름을 적는다. 다음으로 날짜를 적는다. 기상청은 기온을 적는다.",
  "먼저 자료를 확인한다. 다음 달에는 휴무를 알린다. 마지막으로 서류를 제출한다.",
  "가정하자. 서부관의 입장료는 500원이다. 동부관의 입장료는 800원이다.",
  "서부관의 입장료는 500원이다. 동부관의 입장료는 800원이다. 이 수치는 모두 가정이다.",
  "재단은 연구부와 운영부로 나뉜다. 연구부는 실험팀과 기획팀으로 나뉜다. 실험팀에는 재단이 속한다.",
  "시립극장은 2014년에 휴관했고 민간극장이 2016년에 재개관했다.",
  "바람이 불면 세 명이 안 왔다. 비가 오면 여섯 명이 왔다.",
  "바람이 불었다면 세 명이 남았다. 비가 왔다면 여섯 명이 남았다.",
  "창을 닫으면 두 명이 못 들었다. 열면 네 명이 들었다.",
  "비가 오면 두 명이 잡지를 샀다. 바람이 불면 네 명이 옷을 샀다.",
  "정문의 판매량은 두 권으로 예상됐다. 후문의 판매량은 네 권이었다.",
  "제안팀은 서무부와 영업부를 둬야 할까?",
  "작년의 매출은 열 원이었다. 재작년에는 2%였다.",
  "축제 방문자 수는 정문이 다섯 건, 후문이 여섯 건이었다.",
  "동관의 매출은 아홉 명이었다. 서관의 매출은 두 명이었다.",
  "작년의 매출은 열 원이었다. 지난해의 매출은 세 원이었다.",
  "동쪽의 대출량은 일곱 건이었다. 남쪽의 수입은 여덟 건이었다.",
  "신청서에는 주소만 적혀 있고, 봉투에는 신청한 뒤 확정한 번호만 남아 있다.",
  "상자 안에는 테이프와 가위를 넣었다.",
  "한 해의 3월에 문을 열었다. 다른 해의 1월에 책을 모았다.",
  "폭은 북쪽에서 두 자, 남쪽에서 여섯 초였다.",
  "어제 본 열 팀 가운데 오전에는 세 팀이 도착했다. 오후에는 같은 열 팀 중 열세 팀이 도착했다.",
  "먼저 소설이 재밌다. 이어 시는 섬세하다. 마지막에 수필은 길다.",
  "먼저 서랍을 연다. 이어 끈을 자를 수도 있다. 마지막에 덮개를 닫는다.",
  "실험을 마치면 수치가 변한다. 목표가 바뀌면 다시 변한다.",
  "서가의 기부금은 열 원이었다. 별관의 매출은 두 원이었다.",
  "서가의 대출량은 열 권이었다. 별관의 대출량은 두 건이었다.",
  "북쪽의 보관량은 두 권이었다. 남쪽의 보관량은 두 권이었을까?",
  "북쪽의 보관량은 두 권이었다. 남쪽의 보관량은 네 권으로 추정했다.",
  "북쪽의 보관량은 두 권이었다.\n\n남쪽의 보관량은 네 권이었다.",
  "북쪽의 보관량은 두 권이었다. 다른 측정이다. 남쪽의 보관량은 네 권이었다.",
  "북쪽의 보관량은 두 권이었다. ‘남쪽의 보관량은 네 권이었다.’",
  "서가의 대출량은 일십십 권이었다. 별관의 대출량은 열 권이었다.",
  "서가의 대출량은 스무세 권이었다. 별관의 대출량은 열 권이었다.",
  "비어 있으면 두 칸이 표시되고 겹치면 네 칸이 표시될 것이다.",
  "비어 있으면 두 칸이 표시됐고 겹치면 네 칸이 표시됐을까?",
  "비어 있으면 두 칸이 표시됐고 겹치면 네 줄이 표시됐다.",
  "만약 비어 있으면 두 칸이 표시됐고 겹치면 네 칸이 표시됐다.",
  "예시로 비어 있으면 두 칸이 표시됐고 겹치면 네 칸이 표시됐다.",
  "오후 세 시에 안내를 받았다. 오후 두 시가 되자 짐을 맡겼다.",
  "문 옆에는 상자와 가방이 있었다.",
  "시범단은 수집팀과 전시팀으로 나뉠 수도 있다.",
  "도서부와 사진부를 함께 보았다. 두 팀은 관련이 없다.",
  "오전에는 네 권이었다. 오후에는 세 권일 수도 있다.",
];
for (const s of negative) test(s, (a) => assert.deepEqual(a, []));
for (const s of [
  "서고는 지도실과 기록실로 구분된다. 기록실은 서고와 필름실로 나뉜다.",
  "서고는 지도실과 기록실로 구분된다. 기록실은 인쇄실과 필름실로 나뉠 수도 있다.",
]) {
  test(s, (a) => {
    assert.ok(a.length <= 1);
    assert.ok(!a[0]?.branches);
  });
}
console.log({ pairs, negative: negative.length, errors: fails.length });
if (fails.length) {
  console.log(fails.slice(-11));
  process.exitCode = 1;
}
