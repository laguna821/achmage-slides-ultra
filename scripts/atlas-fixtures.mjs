// Synthetic cases only. No vault reads, personal records or remote resources.
export const peleCases = [
  {
    kind: "flowchart",
    title: "흐름과 판단",
    md: "~~~pele\nflowchart TB\n A[질문 정의] --> B{근거 충분}\n B -->|예| C[조건부 채택]\n B -->|아니오| D[보완 요청]\n %% @key: C\n %% @aux: D\n~~~",
    tip: "판단 지점에 마우스를 올려 앞뒤 경로를 따라가세요.",
    provider: "pele",
  },
  {
    kind: "sequence",
    title: "메시지 순서",
    md: "~~~pele\nsequenceDiagram\n participant A as 연구자\n participant B as 검토자\n A->>B: 근거 제출\n B-->>A: 보완 의견\n A->>B: 수정 자료\n~~~",
    tip: "메시지를 선택해 두 참여자의 생명선을 확인하세요.",
    provider: "pele",
  },
  {
    kind: "class",
    title: "객체 구조",
    md: '~~~pele\nclassDiagram\n class Study {\n +String title\n +review()\n }\n class Evidence {\n +String source\n }\n Study "1" --> "many" Evidence\n~~~',
    tip: "클래스를 고르면 관련 클래스와 연결선이 남습니다.",
    provider: "pele",
  },
  {
    kind: "state",
    title: "상태 전이",
    md: "~~~pele\nstateDiagram-v2\n [*] --> 접수\n 접수 --> 검토: 자료 확보\n 검토 --> 보완: 근거 부족\n 보완 --> 검토: 재제출\n 검토 --> 완료: 승인\n 완료 --> [*]\n~~~",
    tip: "상태를 고르면 들어오고 나가는 전이가 드러납니다.",
    provider: "pele",
  },
  {
    kind: "er",
    title: "데이터 관계",
    md: "~~~pele\nerDiagram\n STUDY ||--o{ EVIDENCE : includes\n STUDY {\n int id PK\n string title\n }\n EVIDENCE {\n int id PK\n string source\n }\n~~~",
    tip: "관계선을 선택해 양쪽 개체의 수량 관계를 읽으세요.",
    provider: "pele",
  },
  {
    kind: "pie",
    title: "부분과 전체",
    md: '~~~pele\npie showData\n title 검토 상태\n "완료" : 18\n "보완" : 8\n "대기" : 4\n~~~',
    tip: "조각과 범례에서 같은 항목과 분모를 확인하세요.",
    provider: "pele",
  },
  {
    kind: "gantt",
    title: "작업 일정",
    md: "~~~pele\ngantt\n title 자료 검토 일정\n dateFormat YYYY-MM-DD\n section 검토\n 수집 :a, 2026-10-01, 3d\n 분석 :b, after a, 4d\n 작성 :c, after b, 2d\n~~~",
    tip: "일정 막대를 선택해 작업과 기간을 살펴보세요.",
    provider: "pele",
  },
  {
    kind: "gitGraph",
    title: "분기 이력",
    md: '~~~pele\ngitGraph\n commit id: "초안"\n branch review\n checkout review\n commit id: "검토"\n checkout main\n merge review\n commit id: "발행"\n~~~',
    tip: "커밋을 선택하면 부모와 소속 분기가 강조됩니다.",
    provider: "pele",
  },
  {
    kind: "mindmap",
    title: "개념 확장",
    md: "~~~pele\nmindmap\n root((근거))\n  정량\n   표본\n   불확실성\n  정성\n   맥락\n   반례\n~~~",
    tip: "한 가지를 골라 연결된 상하위 개념을 따라가세요.",
    provider: "pele",
  },
  {
    kind: "timeline",
    title: "사건 연표",
    md: "~~~pele\ntimeline\n title 검토 기록\n 2026년 8월 : 질문 정의\n 2026년 9월 : 자료 수집\n 2026년 10월 : 비교 검토\n~~~",
    tip: "한 시기를 고르면 해당 사건이 함께 표시됩니다.",
    provider: "pele",
  },
  {
    kind: "journey",
    title: "경험 단계",
    md: "~~~pele\njourney\n title 자료 이용 경험\n section 준비\n 질문 찾기: 3: 연구자\n 자료 읽기: 4: 연구자\n section 판단\n 근거 대조: 2: 연구자\n 결과 공유: 4: 연구자\n~~~",
    tip: "단계를 선택해 참여자와 경험 점수를 읽으세요.",
    provider: "pele",
  },
  {
    kind: "xychart",
    title: "축과 수량",
    md: '~~~pele\nxychart-beta\n x-axis ["1분기","2분기","3분기","4분기"]\n y-axis "검토 건수" 0 --> 40\n bar [12,24,20,32]\n line [10,18,26,28]\n~~~',
    tip: "막대를 가리켜 시점별 원값을 읽으세요.",
    provider: "pele",
  },
  {
    kind: "quadrantChart",
    title: "두 기준 분류",
    md: "~~~pele\nquadrantChart\n title 과제 검토\n x-axis 낮은 준비 --> 높은 준비\n y-axis 낮은 가치 --> 높은 가치\n quadrant-1 우선 검토\n quadrant-2 준비 보강\n quadrant-3 보류\n quadrant-4 선택 수행\n 연구: [0.7,0.8]\n 교육: [0.3,0.7]\n~~~",
    tip: "점에서 두 축으로 뻗는 투영선을 확인하세요.",
    provider: "pele",
  },
  {
    kind: "requirement",
    title: "요구와 검증",
    md: "~~~pele\nrequirementDiagram\n requirement evidence {\n id: 1\n text: Source must be traceable\n risk: high\n verifymethod: inspection\n }\n element record {\n type: document\n }\n record - satisfies -> evidence\n~~~",
    tip: "요구와 이를 검증하는 요소를 따라가세요.",
    provider: "pele",
  },
  {
    kind: "c4",
    title: "시스템 경계",
    md: '~~~pele\nC4Context\n Person(researcher, "연구자")\n System(library, "근거 라이브러리")\n System_Ext(source, "원문 저장소")\n Rel(researcher, library, "조회")\n Rel(library, source, "원문 연결")\n~~~',
    tip: "서비스를 고르면 경계 너머 연결이 강조됩니다.",
    provider: "pele",
  },
  {
    kind: "sankey",
    title: "유량 이동",
    md: "~~~pele\nsankey-beta\n 유입,검토,24\n 유입,보류,6\n 검토,승인,18\n 검토,보완,6\n~~~",
    tip: "흐름을 선택하고 양 끝과 수량을 확인하세요.",
    provider: "pele",
  },
  {
    kind: "block",
    title: "영역 배치",
    md: '~~~pele\nblock-beta\n columns 3\n A["질문"] B["근거"] C["판단"]\n D["범위"] E["반례"] F["한계"]\n~~~',
    tip: "블록의 위치와 연결된 영역을 확인하세요.",
    provider: "pele",
  },
  {
    kind: "packet",
    title: "필드 구조",
    md: '~~~pele\npacket-beta\n 0-7: "식별자"\n 8-15: "상태"\n 16-31: "자료 길이"\n~~~',
    tip: "필드를 짚어 비트의 시작과 끝을 확인하세요.",
    provider: "pele",
  },
  {
    kind: "kanban",
    title: "작업 상태판",
    md: "~~~pele\nkanban\n todo[접수]\n  a[원문 확보]\n doing[검토]\n  b[근거 대조]\n done[완료]\n  c[질문 정의]\n~~~",
    tip: "카드와 담당 열이 함께 반응합니다.",
    provider: "pele",
  },
  {
    kind: "architecture",
    title: "서비스 연결",
    md: "~~~pele\narchitecture-beta\n service api(server)[API]\n service db(database)[자료]\n api:R --> L:db\n~~~",
    tip: "서비스 사이의 연결 포트를 따라가세요.",
    provider: "pele",
  },
  {
    kind: "radar",
    title: "다기준 윤곽",
    md: '~~~pele\nradar-beta\n axis a["명료성"], b["근거"], c["재현성"]\n curve x["초안"]{3,4,2}\n curve y["수정"]{4,4,4}\n max 5\n min 0\n~~~',
    tip: "한 계열의 윤곽과 범례, 축의 값을 읽으세요.",
    provider: "pele",
  },
  {
    kind: "treemap",
    title: "계층 구성비",
    md: '~~~pele\ntreemap-beta\n "검토"\n  "완료": 18\n  "보완": 8\n  "대기": 4\n~~~',
    tip: "타일을 고르면 소속 그룹과 수량이 나타납니다.",
    provider: "pele",
  },
  {
    kind: "agentflow",
    title: "에이전트 작업",
    md: '~~~pele\nagentflow-beta TB\n a["질문 접수"] --> b["근거 검토"]\n b --> c["사람의 판단"]\n~~~',
    tip: "판단이 갈리는 입출력 연결을 확인하세요.",
    provider: "pele",
  },
  {
    kind: "usecase",
    title: "사용자 목표",
    md: '~~~pele\nusecase-beta\n direction LR\n actor User("연구자")\n systemBoundary "라이브러리"\n  Search("근거 찾기")\n  Review("원문 검토")\n end\n User --> Search\n User --> Review\n~~~',
    tip: "사용자의 목표와 기능 범위를 탐색하세요.",
    provider: "pele",
  },
  {
    kind: "railroad",
    title: "문법 경로",
    md: '~~~pele\nrailroad-ebnf-beta\n query = "find" name [ "in" collection ] ;\n~~~',
    tip: "선택 가능한 문법 경로의 이름을 읽으세요.",
    provider: "pele",
  },
  {
    kind: "treeView",
    title: "계층 목록",
    md: "~~~pele\ntreeView-beta\n├── 원문/\n├── 분석/\n└── 결과/\n    └── 보고서.md\n~~~",
    tip: "항목을 고르면 상위 경로를 확인할 수 있습니다.",
    provider: "pele",
  },
  {
    kind: "venn",
    title: "집합의 겹침",
    md: '~~~pele\nvenn-beta\n set A["연구"]\n set B["교육"]\n union A,B["근거 활용"]\n~~~',
    tip: "겹친 영역에 포함되는 집합을 확인하세요.",
    provider: "pele",
  },
  {
    kind: "cynefin",
    title: "상황 분류",
    md: '~~~pele\ncynefin-beta\n title 문제의 성격\n complex\n  "새로운 현상"\n complicated\n  "전문 검토"\n clear\n  "확인된 절차"\n chaotic\n  "즉각 대응"\n confusion\n  "추가 파악"\n~~~',
    tip: "판단 영역을 선택해 각 영역의 사례를 확인하세요.",
    provider: "pele",
  },
  {
    kind: "wardley",
    title: "가치와 성숙도",
    md: "~~~pele\nwardley-beta\n title 근거 서비스\n anchor Reader [0.95, 0.7]\n component Review [0.65, 0.4]\n component Storage [0.2, 0.85]\n Reader -> Review\n Review -> Storage\n~~~",
    tip: "가치와 성숙도 두 축에서 의존 관계를 읽으세요.",
    provider: "pele",
  },
  {
    kind: "swimlane",
    title: "역할별 과정",
    md: "~~~pele\nswimlane-beta LR\n subgraph 연구자\n  A[자료 제출]\n end\n subgraph 검토자\n  B[근거 확인]\n  C[판단 기록]\n end\n A --> B --> C\n~~~",
    tip: "담당자 사이를 건너는 인계선을 찾아보세요.",
    provider: "pele",
  },
  {
    kind: "ishikawa",
    title: "원인 후보",
    md: "~~~pele\nishikawa-beta\n    재작업 증가\n    자료\n        출처 누락\n        분모 차이\n    절차\n        검토 지연\n    소통\n        기준 불명확\n~~~",
    tip: "원인 후보가 어떤 갈래에 속하는지 살펴보세요.",
    provider: "pele",
  },
  {
    kind: "eventmodeling",
    title: "사건과 명령",
    md: "~~~pele\neventmodeling\n tf 01 ui ReviewForm\n tf 02 cmd SubmitEvidence\n tf 03 evt EvidenceSubmitted\n~~~",
    tip: "명령과 사건이 이어지는 시간 프레임을 확인하세요.",
    provider: "pele",
  },
];
export function table(head, rows) {
  return [head, head.map(() => "---"), ...rows]
    .map((row) => "| " + row.join(" | ") + " |")
    .join("\n");
}
const sites = ["해솔", "잔물", "다온", "온샘", "솔빛", "하늬"];
const range = (n, fn) => Array.from({ length: n }, (_, i) => fn(i));
const mix = sites.slice(0, 4).map((s, i) => [s, [42, 28, 18, 12][i] + "%"]);
const money = sites.map((s, i) => [s, [38, 27, 44, 32, 11, 19][i] + "억"]);
const target = sites
  .slice(0, 4)
  .map((s, i) => [s, [78, 55, 69, 92][i], [90, 85, 74, 100][i]]);
const previous = sites
  .slice(0, 4)
  .map((s, i) => [s, [26, 63, 48, 79][i], [68, 54, 77, 52][i]]);
const times = range(6, (j) => [
  "2032-0" + (j + 1),
  [31, 45, 39, 63, 55, 78][j],
]);
const series = range(6, (j) =>
  sites.slice(0, 3).map((s, i) => [
    s,
    "2032-0" + (j + 1),
    [
      [36, 18, 25],
      [32, 21, 30],
      [25, 22, 41],
      [33, 38, 30],
      [45, 39, 27],
      [52, 34, 48],
    ][j][i],
  ]),
).flat();
const parent = money.map(([s, num], i) => [
  i < 2 ? "유입" : i < 4 ? "정수" : "재이용",
  s,
  num,
]);
const sample = range(3, (i) =>
  range(10, (j) => [
    sites[i],
    18 + i * 11 + ((j * 7 + i * 11) % 13) + (j === 9 ? 21 : 0),
  ]),
).flat();
const geo = [
  ["KOR", 128],
  ["JPN", 83],
  ["CHN", 164],
  ["AUS", 89],
  ["USA", 142],
  ["FRA", 54],
  ["IND", 95],
  ["BRA", 87],
];
const flow = [
  ["북부", "저류", 38],
  ["북부", "정수", 14],
  ["남부", "저류", 21],
  ["남부", "정수", 35],
];
const grid = range(3, (i) =>
  sites
    .slice(0, 4)
    .map((s, j) => [
      s,
      ["조사", "보수", "점검"][i],
      (((j + 5) * (i + 7) * 11) % 45) + 9,
    ]),
).flat();
export const charts = [];
function add(kinds, title, fields, rows, tips) {
  kinds.split(" ").forEach((kind, i) =>
    charts.push({
      provider: "ztd",
      kind,
      head: fields.split(" "),
      rows,
      title,
      md: table(fields.split(" "), rows),
      tip: tips.split("|")[i],
    }),
  );
}
add(
  "pie donut waffle segmented",
  "처리량의 구성",
  "사업 비중",
  mix,
  "조각을 고르면 대응하는 범례와 원표가 함께 반응합니다.|중앙의 전체와 선택한 항목의 값을 비교하세요.|항목에 속한 셀 묶음과 실제 비율을 읽으세요.|같은 항목의 구간과 범례가 함께 강조됩니다.",
);
add(
  "bar pareto lollipop",
  "거점별 투자",
  "사업 투자액",
  money,
  "막대와 원표를 오가며 두 항목을 고정하세요.|점 하나를 선택해 누적 기여도를 읽으세요.|끝점을 골라 두 사업의 간격을 비교하세요.",
);
add(
  "treemap sunburst tree",
  "순환수 사업군",
  "상위 항목 투자액",
  parent,
  "작은 타일에서 상위 분류를 찾아보세요.|바깥 고리에서 안쪽 부모를 추적하세요.|두 사업을 고정하고 공통 상위를 살펴보세요.",
);
add(
  "line area sparkline",
  "반기별 유입",
  "월 유입량(톤)",
  times,
  "교차선을 따라 시점별 관측값을 읽으세요.|채워진 영역과 월별 실제 값을 함께 확인하세요.|짧은 선 위의 특정 관측값을 짚어보세요.",
);
add(
  "stream horizon sparkTable barRace",
  "월별 처리량",
  "사업 월 처리량(톤)",
  series,
  "유량 띠를 따라 한 계열의 변화를 읽으세요.|접힌 밴드의 시점별 원값을 확인하세요.|계열별 최근값과 원표를 대조하세요.|재생 버튼이나 시점 슬라이더로 사업 순위를 확인하세요.",
);
add(
  "radialBar bullet",
  "목표와 실적",
  "사업 실적 목표",
  target,
  "고리를 짚어 목표 대비 비율을 확인하세요.|실적 막대와 목표선 간격을 읽으세요.",
);
add(
  "gauge",
  "저수 목표",
  "사업 실적 목표",
  target.slice(0, 1),
  "바늘이 가리키는 실적과 목표를 확인하세요.",
);
add(
  "funnel",
  "재이용 단계",
  "단계 수량",
  [
    ["수집", 500],
    ["여과", 435],
    ["검사", 328],
    ["재사용", 273],
  ],
  "한 단계의 직전 대비 전환율을 확인하세요.",
);
add(
  "slope dumbbell",
  "개선 전후",
  "사업 이전 실적",
  previous,
  "두 시점의 기울기와 항목별 변화를 읽으세요.|같은 항목의 두 끝점을 한 번에 비교하세요.",
);
add(
  "waterfall",
  "예산 변동",
  "항목 증감",
  [
    ["기초", 72],
    ["설비", -18],
    ["추가", 32],
    ["인력", -14],
    ["연계", 9],
  ],
  "단계별 증감과 그때까지의 누계를 대조하세요.",
);
add(
  "sankey network",
  "권역 간 공급",
  "출발 도착 수량",
  flow,
  "띠의 폭과 실제 유량을 읽으세요.|거점 하나에서 바로 연결되는 이웃을 찾아보세요.",
);
add(
  "chord",
  "거점별 교환",
  "출발 도착 수량",
  [
    ["해솔", "온샘", 43],
    ["온샘", "해솔", 27],
    ["다온", "해솔", 53],
    ["잔물", "온샘", 28],
    ["다온", "잔물", 20],
  ],
  "리본을 고르면 송신과 수신의 양 끝이 드러납니다.",
);
add(
  "heatmap marimekko",
  "유형별 집행",
  "사업 구분 건수",
  grid,
  "십자선으로 행과 열의 교차점을 확인하세요.|열 너비와 열 안의 높이를 함께 비교하세요.",
);
add(
  "bump",
  "사업 순위",
  "사업 월 순위",
  series.map(([s, t], j) => [
    s,
    t,
    [
      [1, 3, 2],
      [1, 3, 2],
      [2, 3, 1],
      [2, 1, 3],
      [1, 2, 3],
      [1, 3, 2],
    ][Math.floor(j / 3)][j % 3],
  ]),
  "시점별 순위가 교차하는 지점을 찾아보세요.",
);
add(
  "radar",
  "평가 기준",
  "사업 기준 점수",
  ["해솔", "다온"].flatMap((s, j) =>
    ["안전", "경제", "접근", "순환", "보전"].map((d, i) => [
      s,
      d,
      [
        [85, 62, 93, 74, 69],
        [62, 88, 64, 77, 96],
      ][j][i],
    ]),
  ),
  "각 축에서 두 사업의 점수를 대조하세요.",
);
add(
  "box ridgeline beeswarm histogram",
  "처리 시간 분포",
  "집단 시간(분)",
  sample,
  "상자 안의 중앙값과 이상치를 확인하세요.|서로 다른 집단의 분포를 비교하세요.|각 점이 대응하는 관측 행을 살펴보세요.|구간을 선택하면 해당 관측값이 함께 강조됩니다.",
);
add(
  "scatter bubble parallel",
  "설비의 특성",
  "시설명칭 유입(톤) 전력(kWh) 규모",
  sites.map((s, i) => [
    s,
    [26, 38, 51, 72, 90, 115][i],
    [22, 31, 59, 40, 62, 70][i],
    [10, 45, 23, 8, 36, 16][i],
  ]),
  "점을 골라 두 축의 원값을 확인하세요.|원의 면적에 대응하는 실제 값을 읽으세요.|한 시설의 여러 축을 한 번에 따라가세요.",
);
add(
  "calendar",
  "일별 점검",
  "일자 건수",
  range(28, (i) => [
    "2032-02-" + String(i + 1).padStart(2, "0"),
    ((i * 13) % 27) + 3,
  ]),
  "날짜를 고르면 주차와 요일이 함께 드러납니다.",
);
add(
  "skyline",
  "전체 중 재이용",
  "월 실적 전체",
  times.map(([x, y]) => [x, y, y + 32]),
  "배경의 전체와 앞쪽 실적을 대조하세요.",
);
add(
  "candlestick",
  "가상 지수",
  "월 시가 고가 저가 종가",
  times.map(([x, y], i) => [x, y, y + 17, y - 15, y + (i % 2 ? -8 : 11)]),
  "몸통과 꼬리의 네 값을 확인하세요.",
);
add(
  "timeline",
  "공정의 중첩",
  "항목 시작일 종료일",
  sites
    .slice(0, 4)
    .map((s, j) => [s, "2032-0" + (j + 1) + "-01", "2032-0" + (j + 4) + "-05"]),
  "기간 막대를 고르고 겹치는 작업을 확인하세요.",
);
add(
  "tileMap choropleth",
  "지역별 가상 처리량",
  "국가 수량",
  geo,
  "같은 면적의 타일로 지역별 값을 대조하세요.|지도 경계를 선택하면 원표가 함께 반응합니다.",
);
add(
  "symbolMap",
  "가상 관측 지점",
  "항목 위도 경도 수량",
  [
    ["해솔", 37, 126, 30],
    ["온샘", -35, 141, 75],
    ["다온", 12, 65, 19],
    ["새결", -34, -55, 48],
    ["하늬", 46, -113, 62],
  ],
  "원을 가리켜 지점의 위치와 규모를 확인하세요.",
);
add(
  "flowMap",
  "가상 관측소 교환",
  "출발 도착 수량",
  [
    ["AUS", "BRA", 50],
    ["USA", "FRA", 29],
    ["FRA", "IND", 37],
    ["IND", "KOR", 41],
  ],
  "곡선 위에서 출발지와 도착지를 확인하세요.",
);
add(
  "cohort",
  "참여 집단별 유지",
  "가입월 경과월 잔존율",
  range(4, (i) =>
    range(5 - i, (j) => ["0" + (i + 1) + "월", j, 100 - (i * 3 + 8) * j + "%"]),
  ).flat(),
  "같은 경과 월의 집단별 잔존율을 대조하세요.",
);
export const cases = [...peleCases, ...charts];
export const boards = range(12, (i) => {
  const ids = ["A", "B", "C", "D", "E", "F"];
  const stats = sites
    .slice(0, 3)
    .flatMap((name, j) =>
      [0, 1].map((_, k) => [
        name,
        "2032-0" + (k + 1),
        36 + ((j * 17 + k * 11 + i * 5) % 49),
        75 + j * 6,
      ]),
    );
  const pairs = sites
    .slice(0, 4)
    .map((s, j) => [ids[j], 31 + ((j * 8 + i * 9) % 43), 75 + j]);
  const cards = [
    "유입량 점검",
    "시설별 우선순위",
    "순환율 재검토",
    "표본 이중 확인",
    "관측 공백 확인",
    "장비 교체 주기",
    "현장 검증",
    "정기 보고",
    "주간 기록",
  ]
    .slice(0, 4 + (i % 6))
    .map((s, j) => "- **" + sites[(j + i) % 6] + "** · " + s)
    .join("\n");
  if (i >= 4) {
    const kind = [
      "treemap",
      "sankey",
      "flowMap",
      "timeline",
      "waterfall",
      "heatmap",
      "pie",
      "bubble",
    ][i - 4];
    const sample = charts.find((e) => e.kind === kind);
    const notes = [
      [
        "지역 구분 유지",
        "투자액 단위 확인",
        "권역별 합계 대조",
        "세부 사업 검토",
      ],
      ["공급처별 집계", "도착지 대조", "반환 유량 분리", "이송량 정산"],
      ["출발지 코드 대조", "공통 경로 조회", "종점별 합산", "구간별 검증"],
      ["착수 일정 확정", "중첩 구간 확인", "대체 인력 배정", "종료일 대조"],
      ["기초 예산 확인", "차감 항목 대조", "신규 편성 검토", "계정별 정산"],
      [],
      ["모수 합계 확인", "기여 사업 분류", "미분류 항목 확인", "권역별 대조"],
      ["유입량 검증", "전력 사용량 검토", "시설 규모 대조", "관측 범위 기록"],
    ][i - 4];
    return {
      provider: "board",
      kind: "panel-" + (i + 1),
      title: [
        "권역별 투자 구조",
        "권역 간 공급",
        "거점 간 이동",
        "중첩 작업 일정",
        "예산 증감 내역",
        "사업별 집행 분포",
        "물 처리의 구성",
        "시설별 투입량",
      ][i - 4],
      tip: sample.tip,
      md:
        notes.map((n) => "- " + n).join("\n") +
        (notes.length ? "\n\n" : "") +
        sample.md,
    };
  }
  const source = table(["사업", "월", "실적", "목표"], stats);
  const doc = [
    source,
    cards +
      "\n\n" +
      table(
        ["사업", "실적", "목표"],
        target.map(([s, n, q]) => [s, n + i, q]),
      ),
    cards +
      "\n\n" +
      table(["ID", "실적", "목표"], pairs) +
      "\n\n~~~pele\nflowchart LR\n A[입력] --> B[측정]\n B --> C[검토]\n B --> D[보완]\n~~~",
    cards +
      "\n\n" +
      table(
        ["사업", "이전", "실적"],
        previous.map(([s, u, w]) => [s, u + i, w]),
      ),
  ][i % 4];
  return {
    provider: "board",
    kind: "panel-" + (i + 1),
    title: ["실적·목표·순위", "투자 현황", "측정과 검증", "개선 전후"][i % 4],
    tip: [
      "원표의 한 행을 선택해 세 차트의 대응 지점을 확인하세요.",
      "목표선을 살펴보고 같은 사업의 달성 고리를 확인하세요.",
      "원표의 ID를 고르면 오른쪽 도식과 실적 막대가 함께 강조됩니다.",
      "한 사업의 두 시점 간격을 비교하세요.",
    ][i],
    md: doc,
  };
});
