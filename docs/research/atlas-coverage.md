# 같은 표에서 어떤 차트를 고르는가

2026-12-13 · [R-042](reports/R-042.md) · [P-021](../plans/P-021.md) · [E-021](../execution/E-021.md)

검증 리비전 research:rr-0c37c621958d53c5d85803e1320730b0:2201b82acea2c35b49d2638359f79c9dbc113cc64ad42922e10532a91f53a174

## 판정 방법

[가상 입력](../../scripts/atlas-fixtures.mjs)을 사용했다. 표본마다 제목을 같게 고정하고 고밀도형에서 사용자 선택을 제거한 결과를 별도로 기록했다. 같은 표를 공유하는 예제가 여럿 있다. 47개 예제에서 나온 표현은 기본 막대를 포함해 총 30종이다. 지원 범위와 사용 빈도를 따로 봐야 한다.

- [열과 단위 판정](../../src/v3/profile.ts)에서 호환되는 후보만 만든다. [화면 구성](../../src/v3/panels.ts)은 같은 목적의 중복을 거르고 최대 세 개를 고른다. [본문 배치](../../src/v2/layout.ts)에서 원표와 함께 실측하고 불합격 시 분리한다.
- [도식별 항목](../../src/v3/peleMarks.ts)과 [차트별 항목](../../src/v3/visual.ts)은 원자료의 행과 노드에 연결된다. 표의 단순한 표시 이름은 독립 도식의 연결 근거로 사용하지 않는다.
- [플레이어](../../src/v3/explorer.ts)는 선 추적, 교차선, 구간 표시, 관련 항목과 원표 강조를 공유한다. 아래 표의 표식은 실제 SVG의 data-ve 값이다. 같은 효과를 쓰는 유형도 있다. 표식 개수는 디자인 개수가 아니다.
- 포인터로 살펴보고 Shift를 누른 채 두 항목을 클릭한다. 터치는 항목을 누른 뒤 ‘비교 +’를 누른다. 키보드는 차트에 초점을 둔 다음 방향키와 Space를 쓴다. Esc로 해제한다. 편집 가능한 미리보기에서 원표 한 행과 도식 한 항목을 고르면 연결을 저장할 수 있다. Alt를 누르고 끌면 항목 위에서도 배치를 조정할 수 있다.

## Pele 32종

|도식|가상 예제|실측 표식|탐색 예|
|---|---|---|---|
|flowchart|흐름과 판단|edge, route|판단 지점에 마우스를 올려 앞뒤 경로를 따라가세요.|
|sequence|메시지 순서|edge, message|메시지를 선택해 두 참여자의 생명선을 확인하세요.|
|class|객체 구조|edge, members|클래스를 고르면 관련 클래스와 연결선이 남습니다.|
|state|상태 전이|edge, transition|상태를 고르면 들어오고 나가는 전이가 드러납니다.|
|er|데이터 관계|cardinality, edge|관계선을 선택해 양쪽 개체의 수량 관계를 읽으세요.|
|pie|부분과 전체|orbit|조각과 범례에서 같은 항목과 분모를 확인하세요.|
|gantt|작업 일정|interval|일정 막대를 선택해 작업과 기간을 살펴보세요.|
|gitGraph|분기 이력|merge|커밋을 선택하면 부모와 소속 분기가 강조됩니다.|
|mindmap|개념 확장|branch|한 가지를 골라 연결된 상하위 개념을 따라가세요.|
|timeline|사건 연표|event|한 시기를 고르면 해당 사건이 함께 표시됩니다.|
|journey|경험 단계|score|단계를 선택해 참여자와 경험 점수를 읽으세요.|
|xychart|축과 수량|cross|막대를 가리켜 시점별 원값을 읽으세요.|
|quadrantChart|두 기준 분류|project|점에서 두 축으로 뻗는 투영선을 확인하세요.|
|requirement|요구와 검증|edge, proof|요구와 이를 검증하는 요소를 따라가세요.|
|c4|시스템 경계|boundary, edge|서비스를 고르면 경계 너머 연결이 강조됩니다.|
|sankey|유량 이동|ribbon|흐름을 선택하고 양 끝과 수량을 확인하세요.|
|block|영역 배치|tile|블록의 위치와 연결된 영역을 확인하세요.|
|packet|필드 구조|bits|필드를 짚어 비트의 시작과 끝을 확인하세요.|
|kanban|작업 상태판|column|카드와 담당 열이 함께 반응합니다.|
|architecture|서비스 연결|edge, port|서비스 사이의 연결 포트를 따라가세요.|
|radar|다기준 윤곽|spoke|한 계열의 윤곽과 범례, 축의 값을 읽으세요.|
|treemap|계층 구성비|parent|타일을 고르면 소속 그룹과 수량이 나타납니다.|
|agentflow|에이전트 작업|edge, gate|판단이 갈리는 입출력 연결을 확인하세요.|
|usecase|사용자 목표|actor, edge|사용자의 목표와 기능 범위를 탐색하세요.|
|railroad|문법 경로|rail|선택 가능한 문법 경로의 이름을 읽으세요.|
|treeView|계층 목록|lineage|항목을 고르면 상위 경로를 확인할 수 있습니다.|
|venn|집합의 겹침|intersection|겹친 영역에 포함되는 집합을 확인하세요.|
|cynefin|상황 분류|domain|판단 영역을 선택해 각 영역의 사례를 확인하세요.|
|wardley|가치와 성숙도|edge, project|가치와 성숙도 두 축에서 의존 관계를 읽으세요.|
|swimlane|역할별 과정|edge, handoff|담당자 사이를 건너는 인계선을 찾아보세요.|
|ishikawa|원인 후보|bone|원인 후보가 어떤 갈래에 속하는지 살펴보세요.|
|eventmodeling|사건과 명령|edge, frame|명령과 사건이 이어지는 시간 프레임을 확인하세요.|

## ZTD 47종

‘선택 가능’ 열은 편집으로 강제 선택해 실제 출력한 유형이다. ‘자동 결과’는 같은 표를 강제 선택 없이 렌더링했을 때의 결과다. 원표는 모두 보존했다.

|선택 가능|표 머리글|자동 결과|실측 표식|탐색 예|
|---|---|---|---|---|
|pie|사업 · 비중|pie, 막대|list, orbit|조각을 고르면 대응하는 범례와 원표가 함께 반응합니다.|
|donut|사업 · 비중|pie, 막대|list, orbit|중앙의 전체와 선택한 항목의 값을 비교하세요.|
|waffle|사업 · 비중|pie, 막대|cells, list|항목에 속한 셀 묶음과 실제 비율을 읽으세요.|
|segmented|사업 · 비중|pie, 막대|list, span|같은 항목의 구간과 범례가 함께 강조됩니다.|
|bar|사업 · 투자액|막대|grow|막대와 원표를 오가며 두 항목을 고정하세요.|
|pareto|사업 · 투자액|막대|accumulate|점 하나를 선택해 누적 기여도를 읽으세요.|
|lollipop|사업 · 투자액|막대|tip|끝점을 골라 두 사업의 간격을 비교하세요.|
|treemap|상위 · 항목 · 투자액|treemap, tree|parent, tile|작은 타일에서 상위 분류를 찾아보세요.|
|sunburst|상위 · 항목 · 투자액|treemap, tree|leaf, ring|바깥 고리에서 안쪽 부모를 추적하세요.|
|tree|상위 · 항목 · 투자액|treemap, tree|branch, parent|두 사업을 고정하고 공통 상위를 살펴보세요.|
|line|월 · 유입량(톤)|line|cross, draw|교차선을 따라 시점별 관측값을 읽으세요.|
|area|월 · 유입량(톤)|line|band, cross|채워진 영역과 월별 실제 값을 함께 확인하세요.|
|sparkline|월 · 유입량(톤)|line|cross, draw|짧은 선 위의 특정 관측값을 짚어보세요.|
|stream|사업 · 월 · 처리량(톤)|line, barRace|band, cross|유량 띠를 따라 한 계열의 변화를 읽으세요.|
|horizon|사업 · 월 · 처리량(톤)|line, barRace|cross, fold|접힌 밴드의 시점별 원값을 확인하세요.|
|sparkTable|사업 · 월 · 처리량(톤)|line, barRace|cross, draw|계열별 최근값과 원표를 대조하세요.|
|barRace|사업 · 월 · 처리량(톤)|line, barRace|rank|재생 버튼이나 시점 슬라이더로 사업 순위를 확인하세요.|
|radialBar|사업 · 실적 · 목표|bullet, radialBar|list, orbit|고리를 짚어 목표 대비 비율을 확인하세요.|
|bullet|사업 · 실적 · 목표|bullet, radialBar|target|실적 막대와 목표선 간격을 읽으세요.|
|gauge|사업 · 실적 · 목표|gauge, radialBar|needle|바늘이 가리키는 실적과 목표를 확인하세요.|
|funnel|단계 · 수량|funnel, 막대|fall|한 단계의 직전 대비 전환율을 확인하세요.|
|slope|사업 · 이전 · 실적|dumbbell|draw, tilt|두 시점의 기울기와 항목별 변화를 읽으세요.|
|dumbbell|사업 · 이전 · 실적|dumbbell|gap|같은 항목의 두 끝점을 한 번에 비교하세요.|
|waterfall|항목 · 증감|waterfall, 막대|bridge|단계별 증감과 그때까지의 누계를 대조하세요.|
|sankey|출발 · 도착 · 수량|sankey|port, ribbon|띠의 폭과 실제 유량을 읽으세요.|
|network|출발 · 도착 · 수량|sankey|edge, vertex|거점 하나에서 바로 연결되는 이웃을 찾아보세요.|
|chord|출발 · 도착 · 수량|chord|exchange, vertex|리본을 고르면 송신과 수신의 양 끝이 드러납니다.|
|heatmap|사업 · 구분 · 건수|heatmap, marimekko|cell|십자선으로 행과 열의 교차점을 확인하세요.|
|marimekko|사업 · 구분 · 건수|heatmap, marimekko|split|열 너비와 열 안의 높이를 함께 비교하세요.|
|bump|사업 · 월 · 순위|bump|draw, rank|시점별 순위가 교차하는 지점을 찾아보세요.|
|radar|사업 · 기준 · 점수|radar|orbit, spoke|각 축에서 두 사업의 점수를 대조하세요.|
|box|집단 · 시간(분)|box, beeswarm, ridgeline|point, whisker|상자 안의 중앙값과 이상치를 확인하세요.|
|ridgeline|집단 · 시간(분)|box, beeswarm, ridgeline|ridge|서로 다른 집단의 분포를 비교하세요.|
|beeswarm|집단 · 시간(분)|box, beeswarm, ridgeline|swarm|각 점이 대응하는 관측 행을 살펴보세요.|
|histogram|집단 · 시간(분)|box, beeswarm, ridgeline|bin|구간을 선택하면 해당 관측값이 함께 강조됩니다.|
|scatter|시설명칭 · 유입(톤) · 전력(kWh) · 규모|bubble|point|점을 골라 두 축의 원값을 확인하세요.|
|bubble|시설명칭 · 유입(톤) · 전력(kWh) · 규모|bubble|area|원의 면적에 대응하는 실제 값을 읽으세요.|
|parallel|시설명칭 · 유입(톤) · 전력(kWh) · 규모|bubble|poly|한 시설의 여러 축을 한 번에 따라가세요.|
|calendar|일자 · 건수|calendar, line|day|날짜를 고르면 주차와 요일이 함께 드러납니다.|
|skyline|월 · 실적 · 전체|skyline, line|front|배경의 전체와 앞쪽 실적을 대조하세요.|
|candlestick|월 · 시가 · 고가 · 저가 · 종가|candlestick|wick|몸통과 꼬리의 네 값을 확인하세요.|
|timeline|항목 · 시작일 · 종료일|timeline|interval|기간 막대를 고르고 겹치는 작업을 확인하세요.|
|tileMap|국가 · 수량|choropleth|tile|같은 면적의 타일로 지역별 값을 대조하세요.|
|choropleth|국가 · 수량|choropleth|region|지도 경계를 선택하면 원표가 함께 반응합니다.|
|symbolMap|항목 · 위도 · 경도 · 수량|symbolMap|area|원을 가리켜 지점의 위치와 규모를 확인하세요.|
|flowMap|출발 · 도착 · 수량|flowMap, sankey|flight|곡선 위에서 출발지와 도착지를 확인하세요.|
|cohort|가입월 · 경과월 · 잔존율|cohort|cohort|같은 경과 월의 집단별 잔존율을 대조하세요.|

## 반복 검증

1. 일반 벤치마크는 npm run acceptance:v3으로 실행한다. 30,494자 가상 보고서와 유실 반례를 확인한다.
2. node scripts/acceptance-atlas.mjs --probe로 원표, 자동 선택, 편집 반례, 수동 연결 재적용과 키보드를 확인한다.
3. node scripts/acceptance-atlas.mjs --full --qa로 91개 예제의 네 테마 364개 화면을 연다. 화면 경계와 선택 상태를 검사한다. 이 검사로 모든 한글의 미세한 겹침까지 보증할 수는 없다.
4. 브라우저 녹화가 가능한 Playwright, ffmpeg와 ffprobe 환경에서 node scripts/record-atlas.mjs와 node scripts/verify-atlas-video.mjs를 실행한다. 앞에서 만든 영상을 다시 만들 때는 ASU_FORCE=1을 사용한다.
5. 기존 가상 갤러리의 정적 파일 경로를 인자로 node scripts/package-atlas.mjs와 node scripts/verify-atlas-gallery.mjs를 실행한다. 첫 스크립트는 해당 경로의 시험용 HTML을 갱신한다. 두 명령은 사이트에 전송하지 않는다.
