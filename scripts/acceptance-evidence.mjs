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
const { relations, spans } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);

// Invented operations in libraries, farming and transport run independently
// of the optional --dev check on the annotated development documents.
const yes = [
  [
    "승인은 5월 17건인 반면 반려는 6월 5건이었다.",
    "bar",
    ["승인은 5월 17건", "반려는 6월 5건이었다"],
    [],
  ],
  ["포장 → 분해 → 폐기", "flowchart"],
  [
    "동물은 털을 가진 동물과 비늘을 가진 동물로 나뉜다.",
    "mindmap",
    ["동물", "털을 가진 동물", "비늘을 가진 동물"],
  ],
  [
    "활동은 책을 읽는 모임과 글을 쓰는 모임으로 구분한다.",
    "mindmap",
    ["활동", "책을 읽는 모임", "글을 쓰는 모임"],
  ],
  [
    "그가 읽는 책은 소설과 만화로 나뉜다.",
    "mindmap",
    ["그가 읽는 책", "소설", "만화"],
  ],
  [
    "연구는 성과 보고와 과정 보고로 나눴다.",
    "mindmap",
    ["연구", "성과 보고", "과정 보고"],
  ],
  [
    "식단은 익힌 채소와 생채소로 나뉜다.",
    "mindmap",
    ["식단", "익힌 채소", "생채소"],
  ],
  [
    "동물은 물에 사는 무리와 땅에 사는 무리로 분류했다.",
    "mindmap",
    ["동물", "물에 사는 무리", "땅에 사는 무리"],
  ],
  ["“전시는 상설과 기획으로 나뉘어요.”", "mindmap", ["전시", "상설", "기획"]],
  [
    "제작부에는 검수팀과 제작팀이 있다. 제작팀에는 도장반, 포장반, 출고반이 각각 딸려 있다.",
    "mindmap",
    ["제작부", "검수팀", "제작팀"],
  ],
  ["첫 교시는 세 반과 네 반으로 구분했어요.", "mindmap"],
  [
    "“다림질을 마쳤어요. 그러고는 결을 보고, 옷깃을 펴고 나서 천을 접어요.”",
    "flowchart",
  ],
  ["선원이 돛을 올렸다. 그다음 배를 돌리고 밧줄을 걷었다.", "flowchart"],
  [
    "모래를 거른 뒤 물이 마를 때까지 기다렸다가, 온도가 내려가면 바닥을 닦았다.",
    "flowchart",
  ],
  [
    "입력 절차는 항목을 바꿀 수 있는 지점을 먼저 찾고, 중복 필드를 지운 뒤, 정렬을 확인하는 것이다.",
    "flowchart",
  ],
  [
    "2022년에는 지역 제안을 접수했고 2023년에는 임시 행사장을 열었다.",
    "timeline",
  ],
  [
    "“저녁은 일 인분에 사천 원을 받고 아침은 일 인분에 이천 원을 받아요.”",
    "bar",
    undefined,
    [],
  ],
  [
    "남쪽 계단은 동쪽보다 길었고 북쪽 계단은 동쪽보다 짧았다.",
    "bar",
    undefined,
    [],
  ],
  [
    "서쪽에서는 산책을 택한 학생이 가장 많았다. 동쪽에서는 독서를 택한 학생이 가장 많았다.",
    "bar",
    undefined,
    [],
  ],
  [
    "재작년 착공, 작년 준공, 내년 입주.",
    "timeline",
    ["착공", "준공", "입주"],
    ["재작년", "작년", "내년"],
  ],
  [
    "비교: 항구 1,800만원, 정원 2,700만원.",
    "bar",
    ["항구", "정원"],
    ["1,800만원", "2,700만원"],
  ],
  ["절차는 신청 → 확인 → 대출.", "flowchart", ["신청", "확인", "대출"]],
  [
    "신청 → 확인 → 대출 순으로 진행한다.",
    "flowchart",
    ["신청", "확인", "대출"],
  ],
  [
    "도서는 검수, 등록, 배가의 순서로 처리한다.",
    "flowchart",
    ["검수", "등록", "배가"],
  ],
  [
    "1단계는 준비, 2단계는 평가, 3단계는 발표이다.",
    "flowchart",
    ["준비", "평가", "발표"],
  ],
  [
    "1단계는 출원. 2단계는 검토. 3단계는 판정.",
    "flowchart",
    ["출원", "검토", "판정"],
  ],
  [
    "보류된 건수는 늘었다. 절차는 먼저 서류를 받고, 다음에 심사하고, 맨 나중에 통지한다.",
    "flowchart",
    ["서류를 받고", "심사하고", "통지한다"],
  ],
  [
    "반환 목록에서 도서 번호를 먼저 찾는다. 이어서 표지를 확인하고 마지막에 반납일을 적는다.",
    "flowchart",
  ],
  [
    "기사들은 화물차를 세운 뒤 적재량을 확인하고 창고 문 앞에 서명했다.",
    "flowchart",
  ],
  ["기기는 먼저 전원을 끄고 덮개를 연 뒤, 덮개 안쪽을 닦는다.", "flowchart"],
  [
    "창구에서 우선 표를 받고, 안내원이 좌석을 지정한 후, 승객은 열차에 올랐다.",
    "flowchart",
  ],
  ["기름을 뺀 뒤 용기를 세척하고, 세척이 끝나면 용기를 말린다.", "flowchart"],
  [
    "안내문에는 입구를 찾고, 표를 끊고, 관람을 시작하는 순서로 기록했다.",
    "flowchart",
  ],
  ["지침은 재고 확인, 품목 지정, 운송장 작성 순서로 적었다.", "flowchart"],
  [
    "입고 → 확인 → 선적\n예시: 보관 → 창고 이동 → 반환",
    "flowchart",
    ["입고", "확인", "선적"],
  ],
  ["공연 순서: 입장, 착석, 관람. 이 예시는 가정이다.", "flowchart"],
  [
    "그림 2. 운송 단계:\r\n상차 →\r\n운송 → 하차",
    "flowchart",
    ["상차", "운송", "하차"],
  ],
  ["우선 수확한다. 다음은 선별이다. 마지막은 포장이다.", "flowchart"],
  ["먼저 책을 모으고, 그다음에는 분류하고, 최종적으로 보관한다.", "flowchart"],
  ["배차를 추정했지만, 실제 절차는 접수 → 확인 → 운행이다.", "flowchart"],
  [
    "시범은 예시일 뿐이다. 본 절차:\n발권 → 승차 → 하차",
    "flowchart",
    ["발권", "승차", "하차"],
  ],
  [
    "**그림 3.** 반납 절차: 수거 → 점검 → 서가 복귀",
    "flowchart",
    ["수거", "점검", "서가 복귀"],
  ],
  [
    "그림 4. 종자 처리 순서 — 선별, 침지, 건조",
    "flowchart",
    ["선별", "침지", "건조"],
  ],
  [
    "모판은 파종, 발아, 이식 순으로 진행한다.",
    "flowchart",
    ["파종", "발아", "이식"],
  ],
  ["운행 순서는 출고, 승차, 회차이다.", "flowchart", ["출고", "승차", "회차"]],
  ["정리, 검수, 이관 순서다.", "flowchart", ["정리", "검수", "이관"]],
  ["수확한 뒤 선별하고, 포장한다.", "flowchart"],
  ["접수한 뒤 검토하고, 승인되면 게시한다.", "flowchart"],
  [
    "먼저 씨앗을 고르고, 다음으로 물에 담근 뒤, 마지막으로 말린다.",
    "flowchart",
  ],
  [
    "먼저 차를 점검한다. 그다음 승객을 태운다. 끝으로 출발한다.",
    "flowchart",
    ["차를 점검한다", "승객을 태운다", "출발한다"],
  ],
  ["우선 표를 산다.\n이어서 승차한다.\n마지막으로 하차한다.", "flowchart"],
  [
    "First, weigh seeds. Next, bag them. Finally, seal each bag.",
    "flowchart",
    ["weigh seeds", "bag them", "seal each bag"],
  ],
  [
    "First sort, then inspect, and finally store.",
    "flowchart",
    ["sort", "inspect", "store"],
  ],
  [
    "First register, then sign, then collect.",
    "flowchart",
    ["register", "sign", "collect"],
  ],
  [
    "Step 1: Wash. Step 2: Dry. Step 3: Store.",
    "flowchart",
    ["Wash", "Dry", "Store"],
  ],
  [
    "**모두 승인할까?** 처리 절차는 요청 → 점검 → 발급.",
    "flowchart",
    ["요청", "점검", "발급"],
  ],
  [
    "| 사례 | 예시 문장이다. 입고 → 계량 → 분류. |",
    "flowchart",
    ["입고", "계량", "분류"],
  ],
  [
    "| 절차 | 먼저 물을 끓인다. 다음에 재료를 넣는다. 마지막으로 불을 끈다. |",
    "flowchart",
  ],
  [
    "먼저 등록하고, 다음으로 결제하고, 끝으로 표를 찾는다. 다음에는 무엇을 할까?",
    "flowchart",
  ],
  [
    "이전 의견을 검토하며 ".repeat(40) +
      "대조를 마쳤고, 작업 순서는 확인, 봉인, 발송이다.",
    "flowchart",
    ["확인", "봉인", "발송"],
  ],
  ["운영은 승인과 출고로 나뉜다.", "mindmap", ["운영", "승인", "출고"]],
  [
    "Figure 5: Processing steps: select, grade, pack.",
    "flowchart",
    ["select", "grade", "pack"],
  ],
  [
    "The sequence is sowing, watering, and harvesting.",
    "flowchart",
    ["sowing", "watering", "harvesting"],
  ],
  [
    "[접수](https://demo.invalid/next?x=1) → **심사** → *반납*",
    "flowchart",
    ["접수", "심사", "반납"],
  ],
  [
    "2021년 개관, 2022년 장서 이전, 2024년 재개관.",
    "timeline",
    ["개관", "장서 이전", "재개관"],
    ["2021", "2022", "2024"],
  ],
  [
    "2019: pilot, 2020: expansion, 2023: review.",
    "timeline",
    ["pilot", "expansion", "review"],
    ["2019", "2020", "2023"],
  ],
  ["2021년 착공. 2023년 개통.", "timeline"],
  [
    "연혁: 2019년 5월 개관, 2020년 3월 휴관.",
    "timeline",
    ["개관", "휴관"],
    ["2019년 5월", "2020년 3월"],
  ],
  [
    "In 2008, the depot opened; in 2014, the depot moved.",
    "timeline",
    ["the depot opened", "the depot moved"],
    ["2008", "2014"],
  ],
  [
    "1월 휴경, 3월 파종, 8월 수확.",
    "timeline",
    ["휴경", "파종", "수확"],
    ["1월", "3월", "8월"],
  ],
  [
    "우체국은 2월에 장비를 들였고 6월에는 분류를 시작했으며 7월에는 배송을 개시했다.",
    "timeline",
    ["장비를 들였고", "분류를 시작했으며", "배송을 개시했다"],
    ["2월", "6월", "7월"],
  ],
  [
    "9월 8일에는 밭을 갈았고 10일에는 모종을 심었다. 14일에 물을 줬다.",
    "timeline",
    ["밭을 갈았고", "모종을 심었다", "물을 줬다"],
    ["9월 8일", "10일", "14일"],
  ],
  [
    "1월 30일에 예약했다. 2월 1일에 행사장을 열었고 2월 4일에 문을 닫았다.",
    "timeline",
    ["예약했다", "행사장을 열었고", "문을 닫았다"],
    ["1월 30일", "2월 1일", "2월 4일"],
  ],
  [
    "오전 아홉 시에 열었다. 아홉 시 십오 분에 예약을 받고 아홉 시 삼십 분에 현장 접수를 받았다.",
    "timeline",
    ["열었다", "예약을 받고", "현장 접수를 받았다"],
    ["오전 아홉 시", "아홉 시 십오 분", "아홉 시 삼십 분"],
  ],
  [
    "토요일 아침에 장을 봤고 낮 열두 시에 점심을 먹었다. 저녁 일곱 시에 잔치를 열었다.",
    "timeline",
    ["장을 봤고", "점심을 먹었다", "잔치를 열었다"],
    ["토요일 아침", "낮 열두 시", "저녁 일곱 시"],
  ],
  [
    "재작년 가을에는 계약했다. 작년 겨울에는 파종했고 올해 삼월에는 수확했다.",
    "timeline",
    ["계약했다", "파종했고", "수확했다"],
    ["재작년 가을", "작년 겨울", "올해 삼월"],
  ],
  [
    "2020년 2월 29일 입주, 2024년 1월 3일 퇴거.",
    "timeline",
    ["입주", "퇴거"],
    ["2020년 2월 29일", "2024년 1월 3일"],
  ],
  [
    "2020년 등록, 2022년 출원. 2025년에도 출원할까?",
    "timeline",
    ["등록", "출원"],
    ["2020", "2022"],
  ],
  ["2020년 도입, 2021년 적용. 다른 부서에서는 실행을 보류했다.", "timeline"],
  [
    "월요일엔 접수, 수요일엔 심사, 금요일엔 발송.",
    "timeline",
    ["접수", "심사", "발송"],
    ["월요일", "수요일", "금요일"],
  ],
  [
    "Monday: weigh, Wednesday: label, Friday: ship.",
    "timeline",
    ["weigh", "label", "ship"],
    ["Monday", "Wednesday", "Friday"],
  ],
  [
    "기록물은 사진, 음성, 영상으로 나뉜다.",
    "mindmap",
    ["기록물", "사진", "음성", "영상"],
  ],
  ["노선은 간선과 지선으로 구분된다.", "mindmap", ["노선", "간선", "지선"]],
  [
    "서고 아래에 공개실과 보존실이 있고 보존실에는 도면실과 사진실이 있다.",
    "mindmap",
    ["서고", "공개실", "보존실"],
  ],
  [
    "요금에는 일반권과 우대권이 있다. 우대권은 경로권, 청소년권, 아동권으로 세분한다.",
    "mindmap",
    ["요금", "일반권", "우대권"],
  ],
  [
    "운행표는 평일과 주말로 나눴다. 평일은 오전과 오후로 나눈다.",
    "mindmap",
    ["운행표", "평일", "주말"],
  ],
  [
    "운송 수단은 도로와 철도로 구분한다. 도로에는 버스와 택시가, 철도에는 전철과 기차가 속한다.",
    "mindmap",
    ["운송 수단", "도로", "철도"],
  ],
  [
    "장비는 운송과 보관으로 나뉜다. 운송 아래에는 차와 수레를, 보관 아래에는 상자와 선반을 둔다.",
    "mindmap",
    ["장비", "운송", "보관"],
  ],
  [
    "직원은 신청서를 신규, 갱신, 취소분으로 분류한다.",
    "mindmap",
    ["신청서", "신규", "갱신", "취소분"],
  ],
  [
    "Books are divided into fiction and nonfiction. Fiction consists of novels and tales.",
    "mindmap",
    ["Books", "fiction", "nonfiction"],
  ],
  [
    "The archive consists of maps, books and prints.",
    "mindmap",
    ["The archive", "maps", "books", "prints"],
  ],
  [
    "구성비는 농지 45.5%, 임야 54.5%이다.",
    "pie",
    ["농지", "임야"],
    ["45.5", "54.5"],
  ],
  [
    "비교: 본관 1,200건, 분관 890건.",
    "bar",
    ["본관", "분관"],
    ["1,200건", "890건"],
  ],
  [
    "기준값은 31톤이고 관측값은 20톤이다.",
    "bar",
    ["기준값", "관측값"],
    ["31톤", "20톤"],
  ],
  [
    "Before: 4.5 kg, after: 2.4 kg.",
    "bar",
    ["Before", "after"],
    ["4.5 kg", "2.4 kg"],
  ],
  [
    "미납 비율은 상반기 6.5%에서 하반기 4.2%로 2.3%포인트 내렸다.",
    "bar",
    ["상반기", "하반기"],
    ["6.5%", "4.2%"],
  ],
  [
    "소포 수는 1분기 11건에 비해 2분기 19건으로 늘었지만 문의 수는 5건에서 4건으로 줄었다.",
    "bar",
    ["1분기", "2분기"],
    ["11건", "19건"],
  ],
  [
    "농장은 1월에 비해 3월에 재고를 늘렸다. 입고량은 5톤에서 7톤으로 올라갔다.",
    "bar",
    undefined,
    [],
  ],
  [
    "봄 호에서 오탈자는 3쪽인 데 비해 여름 호에서는 1쪽이었다.",
    "bar",
    undefined,
    [],
  ],
  [
    "5월과 7월을 비교하면 독자는 50명에서 70명으로 늘었고 작가는 그대로였다.",
    "bar",
    ["5월", "7월"],
    ["50명", "70명"],
  ],
  [
    "2분기 지출은 150,000원으로 1분기보다 20,000원 적었다.",
    "bar",
    undefined,
    [],
  ],
  [
    "첫 열차는 140명 중 120명을 태웠고 다음 열차는 180명 중 150명을 태웠다.",
    "bar",
    undefined,
    [],
  ],
  [
    "오전에는 여덟 번 중 세 번을 기록했고 오후에는 아홉 번 중 일곱 번을 기록했다.",
    "bar",
    undefined,
    [],
  ],
  [
    "기존 자전거의 바퀴는 50센티미터인데 빌린 자전거는 60센티미터로 10센티미터 크다.",
    "bar",
    undefined,
    [],
  ],
  [
    "도서관은 월요일에 쉬는 반면에 박물관은 화요일에 쉰다.",
    "bar",
    ["도서관은 월요일에 쉬는", "박물관은 화요일에 쉰다"],
    [],
  ],
  [
    "The west line runs daily whereas the east line runs on weekends.",
    "bar",
    ["The west line runs daily", "the east line runs on weekends"],
    [],
  ],
  [
    "Traffic increased from 100 GB to 140 GB.",
    "bar",
    ["from 100 GB", "to 140 GB"],
    [],
  ],
  ["Load fell from 150 kg to 90 kg.", "bar", ["from 150 kg", "to 90 kg"], []],
  [
    "지원자는 2018년 2월 20명에서 2023년 5월 30명으로 늘었다.",
    "bar",
    ["2018년 2월", "2023년 5월"],
    ["20명", "30명"],
  ],
  [
    "재고는 1분기 120개에서 2분기 60개로 50% 줄었다.",
    "bar",
    ["1분기", "2분기"],
    ["120개", "60개"],
  ],
  [
    "금액은 1월 20원에서 4월 27원으로 +7원 늘었다.",
    "bar",
    ["1월", "4월"],
    ["20원", "27원"],
  ],
  [
    "상반기 예산은 180원으로 하반기보다 20원 많았다.",
    "bar",
    ["상반기 예산은 180원", "하반기보다 20원 많았다"],
    [],
  ],
  [
    "도착 건수는 작년 80건보다 올해 7건 더 많았다.",
    "bar",
    ["도착 건수는 작년 80건보다", "올해 7건 더 많았다"],
    [],
  ],
  [
    "접수량은 [작년](https://note.invalid) 50건에 비해 올해 8건 줄었다.",
    "bar",
    ["접수량은 작년 50건에 비해", "올해 8건 줄었다"],
    [],
  ],
  [
    "비용은 1월 5,000원보다 3월 500원 적었다.",
    "bar",
    ["비용은 1월 5,000원보다", "3월 500원 적었다"],
    [],
  ],
  [
    "매출은 1분기 90만원에 비해 2분기 80만원으로 줄었다.",
    "bar",
    ["1분기", "2분기"],
    ["90만원", "80만원"],
  ],
  [
    "탈락률은 1월 60%에서 5월 30%로 50% 감소했다.",
    "bar",
    ["1월", "5월"],
    ["60%", "30%"],
  ],
  [
    "참가자는 3월 40명에서 4월 30명으로 25% 줄었다.",
    "bar",
    ["3월", "4월"],
    ["40명", "30명"],
  ],
  [
    "지수는 3월 -4점에서 6월 9점으로 올랐다.",
    "bar",
    ["3월", "6월"],
    ["-4점", "9점"],
  ],
  [
    "정비대에 놓은 뒤 서랍장 문을 열고 부품을 찾았다.",
    "flowchart",
    ["정비대에 놓은 뒤", "서랍장 문을 열고", "부품을 찾았다"],
  ],
  [
    "청소를 끝낸 뒤 저온창고 문을 잠그고 장부를 제출했다.",
    "flowchart",
    ["청소를 끝낸 뒤", "저온창고 문을 잠그고", "장부를 제출했다"],
  ],
  ["책을 반납한 뒤 문을 닫고 열쇠를 걸었다.", "flowchart"],
  ["과일은 사과와 배로 분류한다.", "mindmap", ["과일", "사과", "배"]],
  [
    "가격이 낮은 반면, 품질 기준은 높다.",
    "bar",
    ["가격이 낮은", "품질 기준은 높다"],
    [],
  ],
  ["Cost rose from   20% to   24%.", "bar", ["from   20%", "to   24%"], []],
  ["복도 쪽은 햇빛이 강한 반면 안쪽은 그늘이 진다.", "bar", undefined, []],
  [
    "| 예시: 열기 → 쓰기 → 닫기 | **처리** → 분류 → 전송 |",
    "flowchart",
    ["처리", "분류", "전송"],
  ],
  [
    "예시: 갈기 → 섞기 → 굽기. 절차는 수거, 검사, 보관 순이다. 다음은 가설이다.",
    "flowchart",
    ["수거", "검사", "보관"],
  ],
  [
    "가설은 미정이다; 정비 절차: 입고 → 검사 → 출고.",
    "flowchart",
    ["입고", "검사", "출고"],
  ],
  [
    "여기서 멈출까? ".repeat(55) +
      "출발 → 경유 → 도착. " +
      "이것은 추정이다. ".repeat(40),
    "flowchart",
    ["출발", "경유", "도착"],
  ],
];
const no = [
  "비가 오면 실내 행사 → 정리 → 해산 순으로 진행한다.",
  "주문이 들어오면 접수 → 조립 → 발송으로 처리한다.",
  "장비가 고장나면 접수 → 수리 → 검수 순으로 처리한다.",
  "서관은 3월에 열고 동관은 5월에 연다.",
  "6월부터 9월까지 있다가 10월 이전에 바뀌었다.",
  "신청 → 검토 → 승인은 더 이상 안 쓴다.",
  "이제 신청 → 검토 → 승인 대신 자동 처리한다.",
  "구매 → 결제 → 배송은 맞나",
  "신청 → 검토 → 승인이 맞을까요!",
  "설계 → 구현 → 배포 절차를 폐기했다.",
  "접수 → 등록 → 배부 절차를 버렸다.",
  "신청자 수는 작년이 8명, 전년이 9명이었다.",
  "매출은 동관이 5만원, 통행료가 2만원이다.",
  "봄에는 환자가 가장 많았다. 겨울에는 관광객이 가장 많았다.",
  "6월에 신청하고 9월부터 8월까지 편집한 뒤 11월에 출간했다.",
  "고객은 기한을 묻고 나서 첫 열차를 놓쳤다고 했다.",
  "공정은 조립 횟수가 3회, 검사 시간이 2시간이었다.",
  "“가입 → 계산 → 표시.”라는 예시는 정확하지 않았다.",
  "“등록 → 검표 → 입장이 맞을까요”",
  "“아침부터 기다렸다. 그러고는 출발할 수도 있다.”",
  "유리창을 닦았다. 그 다음 주에 강의가 시작됐다.",
  "2022년 참가 제안, 2023년 개최 제안.",
  "2022년 대회 유치, 2023년 임시.",
  "포장 → 중복 → 배달은 잘못된 단계이다.",
  "먼저 신청한다. 이어서 빠질 수 있다.",
  "먼저 이길 수 있는 팀을 정한다. 이어서 진행할 수도 있다.",
  "결과지는 동쪽과 서쪽으로 나뉜다는 추측이다.",
  "북쪽에서는 치즈를 택한 학생이 가장 많았다. 남쪽은 날씨가 가장 추웠다.",
  "먼 쪽은 동네보다 넓었고 가까운 쪽이 더 넓었을지도 모른다.",
  "성인 표는 천 원을 받고 소아 표는 백 엔을 받아요.",
  "성인 표는 천 원을 받고 청소년 표는 오십 원을 받지 않아요.",
  "부엌에는 수건과 그릇이 있어요.",
  "착용 → 작동 → 제거처럼 보일 수 있는 상황이다.",
  "비교: A 1억 원 20만원, B 2억 원 30만원.",
  "출발 → 경유 → 도착의 역순이다.",
  "서류 → 심사 → 승인 순서와 반대로 처리한다.",
  "신청 → 검토 → 발급 순서는 쓰지 마.",
  "신청 → 검토 → 발급을 하지 맙시다.",
  "준비 → 포장 → 출고를 진행 안 한다.",
  "비교: A 1억 2,000만원, B 2억 3,000만원.",
  "비교: A 1조 300억원, B 2조 400억원.",
  "비교: 동쪽 1시간 10분, 서쪽 2시간 20분.",
  "비교: 코스A 1km 250m, 코스B 4km 50m.",
  "준비 → 포장 → 출고를 하지 말 것.",
  "승인 → 검토 → 통보를 진행하지 말아야 한다.",
  "계약 → 결제 → 발송 순서가 맞을까요",
  "출발 → 도착 → 해산이 맞는가요.",
  "선정 → 발표 → 평가라고 봐도 될까요.",
  "Travel rose from 10 km to 20 km/h.",
  "Velocity rose from 10 km to 20 km / h.",
  "Space increased from 8 GB to 12 GB / day.",
  "Weight fell from 85 kg to 60 kg per tray.",
  "Length rose from 4 m to 15 m².",
  "Area grew from 5 m to 10 m^2.",
  "Mass fell from 30 kg to 5 kg·m.",
  "접수는 작년 13건인 데 비해 올해 12건/월이었다.",
  "채점은 작년 17점인 데 비해 올해 18점당 반영되었다.",
  "접수량은 1분기 11건에서 2분기 18건으로 -7건 증가했다.",
  "입고량은 4월 20개에서 6월 16개로 +4개 줄었다.",
  "재고는 1분기 120개에서 2분기 60개로 +50% 줄었다.",
  "재고는 4월 90개에서 8월 30개로 세 배가 되었다.",
  "정리 → 인쇄 → 발행은 금물이다.",
  "입고 → 확인 → 배정도 검토 대상이다.",
  "4월과 6월을 비교하면 지출은 20원에서 24원으로 늘었다는 주장이 사실인지 연구한다.",
  "단계는 수량, 연도, 항목 등의 필드이다.",
  "시범 운영 계획안에는 수확 → 분류 → 적재로 적혀 있다.",
  "2023년 식당을 연 뒤 2025년 닫았다고 들었다.",
  "공백" + " ".repeat(3500) + "1문장",
  "1. 등록\n2. 검색\n3. 반납",
  "1단계는 입고, 3단계는 출하, 2단계는 검수이다.",
  "예시:\n먼저 팔찌를 받고, 다음으로 확인하고, 마지막으로 출입한다.",
  "가정:\n2022년 개관, 2025년 증축.",
  "아래 절차는 예시다.\n청구, 재고 확인, 인도 순이다.",
  "약속된 절차라면 먼저 서류를 받고 이어서 심사하고 마지막으로 발표한다.",
  "전달한 뒤 주소를 적고 확인하면 발송이 빨라질 것이라는 추측이다.",
  "정리한 뒤 수량을 세고 검수하는 절차는 보류한다.",
  "수령한 뒤 좌석을 정하고 입장하는 것이 맞는지 확인하지 못했다.",
  "보관함 뒤 벽에 걸고 봉투에 넣고 상자에 담는다.",
  "차를 세운 뒤에 화물을 내릴지, 실을지는 결정하지 못했다.",
  "가정상 먼저 배달하고 이어서 수거하고 마지막에 요금을 받는다.",
  "우선 포장한다. 다음으로 운반한다. 마지막으로 처분할 수는 없다.",
  "If it rains, first collect, then weigh, finally store.",
  "1단계는 입고, 1단계는 검수, 2단계는 출하이다.",
  "입고 → 검수 → 출고 순서가 아니다.",
  "운송 절차가 아님:\n상차 → 운송 → 하차",
  "예시:\n상차 → 운송 → 하차",
  "정식 공정은 조립 → 적재 → 출고가 아닙니다.",
  "메모 → 검사 → 완료는 잘못된 설명입니다.",
  "접수 → 수납 → 반납하는 것으로 가정해 보자.",
  "접수 → 확인 → 배송하지 말자.",
  "접수 → 확인 → 배정을 예로 든다.",
  "신청 → 검토 → 승인인지 불명확하다.",
  "신청 → 수납 → 승차가 될 전망이다.",
  "문의 → 예약 → 확인은 예일 뿐이다.",
  "이동 → 수거 → 종료는 틀린 예이다.",
  "저장 → 확인 → 출력이라는 주장은 틀렸다.",
  "절차로 접수 → 심사 → 지정을 고려해 보자.",
  "장소 → 날짜 → 기한을 나열했다.",
  "A → B → C is wrong.",
  "A → B → C is only an illustration.",
  "A → B → C is neither confirmed nor expected.",
  "The sequence is a, b and c in theory.",
  "접수 → 심사 → 결과 통지는 계획일 뿐이다.",
  "분류 → 재포장 → 선적이 맞는지 조사했다.",
  "분류 → 재포장 → 선적할까 싶다.",
  "등급 → 지역 → 날짜는 조건을 나열한 것이다.",
  "확인 → 작성 → 제출하지 마세요.",
  "다듬기 → 대조 → 봉인 절차는 시행하지 못한다.",
  "준비 → 스캔 → 발송이\n옳지 않다.",
  "준비 → 스캔 → 발송은\n아닙니다.",
  "준비 → 스캔 → 발송은\n실행 불가능하다.",
  "준비 → 스캔 → 발송하라는 의미가\n아닙니다.",
  "Capture → sort → deliver was rejected.",
  "Capture → sort → deliver\nwas rejected.",
  "Capture → sort → deliver is forbidden.",
  "재료는 사과 배로 나뉜다.",
  "구성물은 도로과 가로등으로 나뉜다.",
  "작년 4점에서 올해 12점으로 8kg 증가했다.",
  "1분기 60%에서 2분기 30%로 30% 줄었다.",
  "3월 70%에서 4월 35%로 50%포인트 감소했다.",
  "1월 10만원에서 2월 30만원으로 오히려 감소했다.",
  "기준값은 작년 0건에서 올해 10건으로 100% 늘었다.",
  "3월과 7월을 비교하면 평균은 −4점에서 8점으로 올랐다.",
  "3월과 7월을 비교하면 평균은 4점에서 −8점으로 올랐다.",
  "3월 - 4점에서 5월 2점으로 올랐다.",
  "비교: 원래 −3점, 변경 후 +8점.",
  "1월 4점에서 2월 -8점으로 올랐다.",
  "1월 20건에서 2월 40건으로 예전과 다르게 하락했다.",
  "이전 15%에서 현재 12%로 크게 상승했다.",
  "![[입고 → 확인 → 선적]]",
  "창문 아래에 탁자와 꽃병이 있다.",
  "그림 3. 가설 단계:\n상차 → 운송 → 하차",
  "그림 3. 아래는 확정된 절차가 아니다.\n상차 → 운송 → 하차",
  "그림 4. 입고 → 검수 → 출고\n순서가 아니다.",
  "A → B → C\n(예시)",
  "만일 등록 → 심사 → 발급을 선택하면 회신한다.",
  "접수 → 검토 → 승인으로 이어질지 논의한다.",
  "이 예에서는 입고 → 보관 → 전달이 보인다.",
  "정비 절차가 아니라면 출고 → 검사 → 판매를 택한다.",
  "신청 → 심사 → 승인 조건이다.",
  "그림 6. 신청 → 심사 → 완료는 불가능하다.",
  "기록 → 정리 → 반출은 정해진 순서가 아님.",
  "발권 → 탑승 → 하차가 맞는지 검토한다.",
  "접수 → 검토 → 출고가 가능할 것으로 본다.",
  "절차: 기록, 항목, 정리 등 여러 가지가 있다.",
  "단계는 날짜, 인원, 예산을 가리킨다.",
  "원재료 → 수익 → 투자로 이어진다고 단정할 수 없다.",
  "질문. 어떤 순서인지 알 수 없지만 취합 → 검토 → 공시일 것이다.",
  "2020년 13월 개통, 2021년 7월 휴업.",
  "연혁: 2021년 5월 개통, 2022년 휴업.",
  "연혁: 2021년 5월 개통, 2021년 3월 휴업.",
  "In 2021, the store opened. In 2024, it might move.",
  "First sample, then test, finally report if approved.",
  "Suppose we load → package → close.",
  "Would you start → read → stop",
  "Hypothetical path:\nload → package → close",
  "The delay causes higher costs → lower margins → losses.",
  "1) 파종 2) 배수 3) 수확",
  "항목은 지선, 간선, 급행이다.",
  "절차가 아니다. 사과, 배, 포도.",
  "첫째 동선, 둘째 시간, 셋째 비용.",
  "First class, next stop, last train.",
  "기록물은 사진, 음성, 영상으로 나뉘지 않는다.",
  "선반에는 책과 노트가 있다.",
  "매장에는 의자와 탁자가 있다. 유리창은 투명하다.",
  "해당 부서는 기술과 기획으로 나눠야 할지 아직 결정하지 못했다.",
  "입장권 아래에 일반권과 특별권이 있다는 가정은 틀렸다.",
  "세금은 서류와 장부로 구분한다는 뜻이 아니다.",
  "관리비는 주차비와 관리비로 나뉜다.",
  "The department is not divided into billing and sales.",
  "The team could be divided into east and west.",
  "열기 → 저장 → 닫기 순서가 맞는가",
  "먼저 출발한다. 다음으로 경유할까? 마지막으로 돌아온다.",
  "열기 → 끄기 → 재시작하지 않는다.",
  "안건: 접수 → 심사 → 승인인지 묻는다.",
  "만약 입고 → 정리 → 검수라면 문제가 된다.",
  "파종, 발아, 이식 순으로 진행할 수도 있다.",
  "순서: 수거, 세척, 재사용 (예시)",
  "예컨대 먼저 파종하고 다음에 수확하며 마지막으로 보관한다.",
  "예를 들어, 접수 → 분류 → 반환.",
  "가정: 신청 → 심사 → 승인.",
  "원인과 결과: 가뭄 → 흉작 → 물가 상승",
  "표본 수 증가 → 정확도 상승 → 비용 감소라는 가설은 미정이다.",
  "Failure causes delays → congestion → lost time.",
  "Do not load → seal → ship.",
  "For example: First measure, then wrap, finally file.",
  "If we first measure, then pack, finally ship.",
  "Maybe the archive consists of books and maps.",
  "Accept -> reject -> accept.",
  "수거 → 분류 → 수거",
  "수거 → 분류 → end",
  "1 → 2 → 3",
  "절차: 준비, 실행 또는 중지, 보고.",
  "절차: 입고, 검사, 출고가 아니다.",
  "2023년 준비, 2023년 시범.",
  "금요일에는 개막, 화요일에는 폐막.",
  "Wednesday: file, Monday: notify.",
  "3일 접수, 5월 7일 승인.",
  "Step 1: Wash. Step 3: Store.",
  "Step 1: Wash. Step 2: Dry. Step 3: Maybe store.",
  "| 분류 | 예시: 계량 → 기록 → 포장. 순서가 맞을까? |",
  "2023년 2월 29일 재개관, 2024년 1월 1일 폐관.",
  "4월 31일 송금, 5월 2일 구매.",
  "5월 12일 접수, 8일 처리.",
  "작년 봄에 완공하고 재작년 여름에 개관했다.",
  "오후 세 시에 입장하고 오후 두 시에 퇴장했다.",
  "오전 열 시에 관람, 열 시 육십 분에 종료.",
  "저녁 일곱 시에 개막하고 오전 아홉 시에 폐막한다.",
  "2월에는 10kg, 3월에는 14km.",
  "연도별 실적이 궁금하다. 2020년 수익 3만원, 2021년 지출 8천원.",
  "여름 준비가 한창이었다. 2월에는 서점이 문을 열었다. 3월은 극장이 문을 닫았다. 주변 상황은 각기 달랐다.",
  "2019년 일정을 검토했을지, 2021년 확정했을지는 모른다.",
  "지난해 봄에 수확했는지 올해 가을에 수확했는지 기억이 나지 않는다.",
  "오전 네 시에 기차를 탈까? 오전 아홉 시에 안내를 시작할까?",
  "2024년 개장, 2020년 착공.",
  "3월 파종, 2023년 수확.",
  "2021년 준비, 2023년 완공 예정.",
  "2021년 3건, 2022년 5kg.",
  "기준값은 31톤이고 관측값은 20일이다.",
  "비교: 동쪽 31톤, 서쪽 20.",
  "신청량은 1분기 6건에서 2분기 8명으로 늘었다.",
  "미납 비율은 6.5%에서 4.2%로 1.3%포인트 내렸다.",
  "복지관은 4월 25명에서 1분기 12명으로 줄었다.",
  "연간 예산은 300원에서 500원으로 줄었다.",
  "1월과 2월을 비교하면 운송량은 400kg에서 200원으로 줄었다.",
  "비교하면 기준은 10kg, 목표는 5시간이다.",
  "오전에는 일곱 번 중 아홉 번을 기록했고 오후에는 네 번 중 세 번을 기록했다.",
  "창구는 30명 중 12명이 참여했고 교실은 50건 중 3건이 접수됐다.",
  "창구는 30명 중 12명이 참여했고 교실은 50명 중 60명이 참여했다.",
  "접수량은 12건인 데 비해 신청자는 30명이었다.",
  "도서관은 월요일에 쉬는 반면 박물관은 화요일에 쉴 수 있다.",
  "차고는 한산한 반면 역은 복잡할지 모른다.",
  "A가 B보다 더 낫다고 볼 수는 없다.",
  "A가 B보다 더 낫다고 단정하기 어렵다.",
  "Before: 30 kg, after: 21 m.",
  "The truck might be heavier whereas the bike is lighter.",
  "The load decreased from 15 kg to 20 kg.",
  "Traffic increased from 12 MB to 24 GB.",
  "Traffic might increase from 20 GB to 22 GB.",
  "The archive is divided into books and maps in theory.",
  "목표는 10건에서 11건으로 4건 늘었다.",
  "비교: 서관 1월 10건, 동관 6월 12건.",
  "비교: A 10건, A 12건.",
  "Rates rose from 12% to 11%.",
  "Membership changes from 30 to 31.",
  "오전에 도착한 승객은 안쪽에 앉았고 오후에 도착한 승객은 창가에 앉았다.",
  "비교: 본관 55%, 분관 30명.",
  "비교: 입고 15kg, 출고 20kg, 폐기 3건.",
  "구성비는 농지 45%, 임야 54%이다.",
  "구성비는 농지 60%, 농지 40%이다.",
  "기준값 1,200원과 예상 2,000원은 추정치다.",
  "기준점은 50명이고 관측치는 80명일까?",
  "비교: 2020년 본관 50건, 2025년 분관 30건.",
  "Before: 1.4 kg, after: 1.3 km.",
  "순서: 접수 | 분류 | 반환",
  "~~~mermaid\nflowchart LR\nA --> B --> C\n~~~",
  "`one → two → three`",
  "[정보](https://demo.invalid/a->b->c)",
  '편집 → 저장 → 파일"]; click N0 "https://bad.invalid"',
  "먼저 출발한다.\n\n그다음 경유한다. 마지막으로 귀환한다.",
];

const unpunctuated = "마을은 강을 건너고 도로는 다음 마을에 이어지고 ".repeat(
  450,
);
assert.equal(spans(unpunctuated)[0].text, unpunctuated.trim());
assert.equal(
  relations(unpunctuated).filter((r) => r.status === "confirmed").length,
  0,
);
const counts = {};
function inspect(source) {
  const all = relations(source);
  assert.deepEqual(relations(source, spans(source)), all);
  for (let i = 1; i < 10; i++) assert.deepEqual(relations(source), all);
  let previous = -1;
  for (const item of all) {
    assert.ok(
      item.start >= previous &&
        item.start < item.end &&
        item.end <= source.length,
    );
    previous = item.end;
    assert.ok(
      item.rule && ["confirmed", "suggested", "rejected"].includes(item.status),
    );
    if (item.status !== "confirmed") {
      assert.equal(item.spec, undefined);
      continue;
    }
    assert.equal(
      item.kind,
      {
        flowchart: "sequence",
        timeline: "time",
        mindmap: "hierarchy",
        pie: "comparison",
        bar: "comparison",
      }[item.spec.family],
    );
    assert.deepEqual(item.labels, item.spec.labels);
    assert.ok(item.labels.length >= 2);
    for (const label of item.labels) {
      const scope = source
        .slice(item.start, item.end)
        .replace(/\[([^\]]+)\]\([^)]+\)/g, "$1")
        .replace(/[*_]/g, "");
      assert.ok(scope.includes(label), "Unattributed label " + label);
    }
  }
  return all.filter((r) => r.status === "confirmed");
}
for (const [text, family, labels, values] of yes) {
  const results = inspect(text);
  assert.equal(
    results.length,
    1,
    text + "\n" + JSON.stringify(relations(text)),
  );
  const [r] = results;
  assert.equal(r.spec.family, family, text);
  if (labels) assert.deepEqual(r.labels, labels, text);
  if (values) assert.deepEqual(r.spec.values, values, text);
  counts[family] = (counts[family] ?? 0) + 1;
}
for (const text of no) {
  assert.deepEqual(inspect(text), [], text);
}
for (const [source, status] of [
  ["예시: 준비 → 측정 → 종료", "suggested"],
  ["담기 → 냉각 → 보관이 아니다.", "rejected"],
  ["비교: 동쪽 10kg, 서쪽 11초.", "rejected"],
])
  assert.ok(
    relations(source).some((x) => x.status === status),
    source,
  );

const clause = "운반 → 포장 → 인도.";
const repeated = "🧾 테스트? " + clause + "\r\n\r\n" + clause;
assert.deepEqual(
  inspect(repeated).map((x) => x.start),
  [repeated.indexOf(clause), repeated.lastIndexOf(clause)],
);
const multiple =
  "항목은 무엇일까? 2019년 건설, 2021년 개통.\n\n운행 순서: 개찰, 탑승, 하차.";
assert.deepEqual(
  inspect(multiple).map((x) => x.kind),
  ["time", "sequence"],
);
const markdown =
  "🧾 비용 12.75원. **안내** 문구.\r\n\r\n|이름|설명|\r\n|---|---|\r\n|가\\|나|**접수** → 심사 → 완료|";
const units = spans(markdown);
assert.deepEqual(
  units.map((x) => x.text),
  [
    "🧾 비용 12.75원.",
    "**안내** 문구.",
    "이름",
    "설명",
    "가\\|나",
    "**접수** → 심사 → 완료",
  ],
);
for (const unit of units) {
  assert.equal(markdown.slice(unit.start, unit.end), unit.text);
  for (const token of unit.inline) {
    assert.ok(token.start >= unit.start && token.end <= unit.end);
    assert.equal(markdown.slice(token.start, token.end), token.text);
  }
}
assert.equal(units.at(-1).kind, "cell");
assert.equal(units.at(-1).column, 1);
assert.ok(units.at(-1).inline.some((s) => s.text === "**접수**"));
assert.equal(inspect(markdown)[0].start, markdown.indexOf("**접수**"));
assert.equal(spans("그림 2. 검수 단계: 수집 → 검토 → 보존")[0].kind, "caption");
assert.equal(inspect("A → B → C\n순서: D → E → F").length, 2);
assert.equal(
  inspect("기름을 뺀 뒤 용기를 세척하고, 세척이 끝나면 용기를 말린다.")[0].spec
    .condition,
  2,
);
assert.ok(
  inspect(
    "수량을 먼저 확인한다. 이어서 종이를 펴고 마지막에 번호를 쓴다.",
  )[0].labels[0].includes("수량"),
);
const deep =
  "운송 수단은 도로와 철도로 구분한다. 도로에는 버스와 택시가, 철도에는 전철과 기차가 속한다.";
assert.deepEqual(inspect(deep)[0].branches, [
  { parent: "도로", children: ["버스", "택시"] },
  { parent: "철도", children: ["전철", "기차"] },
]);
assert.equal(inspect(deep)[0].end, deep.length);
assert.equal(
  inspect("자료는 신문과 잡지로 나뉜다. 신문은 아침과 저녁으로 나눠야 할까?")[0]
    .branches,
  undefined,
);
assert.equal(
  inspect("운행은 평일과 주말로 분류한다. 표는 일반과 특급으로 구분한다.")
    .length,
  2,
);
function evaluateDevelopment() {
  const base = "examples/v4/dev/";
  const truth = JSON.parse(readFileSync(base + "truth.json", "utf8"));
  const files = new Set(truth.map((item) => item.file));
  const totals = {
    positive: 0,
    found: 0,
    exact: 0,
    controls: 0,
    falsePositive: 0,
    other: 0,
  };
  const rows = [];
  for (const file of files) {
    assert.match(file, /^[\w.-]+\.md$/);
    const source = readFileSync(base + file, "utf8");
    const expected = truth
      .filter((q) => q.file === file)
      .map((q) => {
        const start = source.indexOf(q.quote);
        assert.ok(
          start >= 0 && start === source.lastIndexOf(q.quote),
          file + " · ambiguous quote",
        );
        return { ...q, start, end: start + q.quote.length };
      });
    const actual = [];
    for (const paragraph of source.matchAll(/[^\n\r]+(?:\r?\n[^\n\r]+)*/gu)) {
      for (const r of relations(paragraph[0])) {
        if (r.status !== "confirmed") continue;
        const start = r.start + paragraph.index,
          end = r.end + paragraph.index;
        assert.ok(
          r.end <= paragraph[0].length && r.start >= 0 && r.end > r.start,
        );
        for (const label of [
          ...r.labels,
          ...(r.branches ?? []).flatMap((x) => x.children),
        ])
          assert.ok(
            source.slice(start, end).includes(label),
            "Missing label " + label,
          );
        actual.push({ ...r, start, end });
      }
    }
    const overlap = (a, b) => a.start < b.end && b.start < a.end;
    const positives = expected.filter((q) => q.positive);
    const controls = expected.filter((q) => !q.positive);
    const stats = {
      positive: positives.length,
      found: 0,
      exact: 0,
      controls: controls.length,
      falsePositive: 0,
      other: 0,
    };
    for (const q of positives) {
      const matches = actual.filter((a) => a.kind === q.kind && overlap(a, q));
      if (matches.length) stats.found++;
      if (matches.some((a) => a.start === q.start && a.end === q.end))
        stats.exact++;
      if (!matches.length && process.argv.includes("--detail"))
        console.log("MISS", q.kind, q.quote);
    }
    for (const a of actual) {
      const inControl = controls.some((q) => overlap(a, q));
      const extra =
        !inControl &&
        !positives.some((q) => a.kind === q.kind && overlap(a, q));
      if (inControl) stats.falsePositive++;
      if (extra) stats.other++;
      if (process.argv.includes("--detail"))
        console.log(
          inControl ? "FALSE" : extra ? "EXTRA" : "FOUND",
          a.kind,
          a.labels,
          a.spec?.values ?? "",
        );
    }
    for (const field of Object.keys(totals)) totals[field] += stats[field];
    rows.push([file, ...Object.values(stats)].join(" | "));
  }
  const summary = [
    "## 개발용 원고의 원문 대조",
    "",
    "기준 파일은 examples/v4/dev/truth.json이다. 문단 전체를 판별한 다음 원문에서 한 번만 나오는 인용 구간과 문서 기준 UTF-16 위치를 대조했다.",
    "관계 종류가 같고 범위가 겹치면 검출로 집계했다. 시작과 끝이 모두 같은 검출 수와 음성 구간 위의 확정 건수, 기준 밖 확정 건수도 따로 기록했다.",
    "",
    "| 원고 | 양성 | 검출 | 범위 일치 | 음성 | 오탐 | 기준 밖 |",
    "| --- | ---: | ---: | ---: | ---: | ---: | ---: |",
    ...rows.map((row) => "| " + row + " |"),
    "| 합계 | " + Object.values(totals).join(" | ") + " |",
    "",
    "개발 검출률 " + ((100 * totals.found) / totals.positive).toFixed(1) + "%.",
    "",
  ].join("\n");
  assert.ok(
    totals.found / totals.positive >= 0.85,
    "Development recall under 85%",
  );
  assert.equal(
    totals.falsePositive,
    0,
    "Confirmed relation in a negative range",
  );
  assert.equal(
    totals.other,
    0,
    "Unreviewed confirmation outside development ranges",
  );
  return summary;
}

const report = [
  "# AC-2301 · 관계 판별 단위 시험",
  "",
  "P-023 / R-044 / F-001 · node scripts/acceptance-evidence.mjs" +
    (process.argv.includes("--dev") ? " --dev" : ""),
  "",
  "도서관, 농업, 운송 분야의 합성 문장으로 시험했다. 블라인드 평가 결과는 별도로 집계한다.",
  "",
  "| 분류 | 통과 |",
  "| --- | ---: |",
  ...Object.entries(counts).map(([kind, n]) => "| " + kind + " | " + n + " |"),
  "| 확정 금지 | " + no.length + " |",
  "",
  "양성 " +
    yes.length +
    "건에서 각 1건을 확인했고 음성 " +
    no.length +
    "건에서 확정 관계 0건을 확인했다.",
  "합성 입력별 10회 결과가 일치했다. 반복 문구, 여러 문단, 320자 초과 문단, 인라인 서식, 이스케이프된 셀 구분자, CRLF와 UTF-16 원문 위치를 검증했다.",
  "차액과 정성 비교는 원문 구절을 보존한다. 단위, 부호, 차액 또는 증감 방향이 불명확한 수치는 막대그래프로 확정하지 않았다.",
  "",
  ...(process.argv.includes("--dev") ? [evaluateDevelopment()] : []),
].join("\n");
mkdirSync("build/v4", { recursive: true });
writeFileSync("build/v4/evidence-report.md", report);
console.log(report);
