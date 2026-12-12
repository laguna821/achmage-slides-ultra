# Achmage Slides Ultra 1920 · 2.0.0

**회의록 한 편을 그대로 열면, 네 가지 테마로 발표할 수 있습니다.**

평소 쓰던 노트에서 **Open slide preview**를 실행하세요. 제목은 섹션이 되고, 목록은 카드로 나뉘고, 긴 표는 다음 장으로 이어집니다. 이 과정은 기기 안에서 끝납니다. AI 호출이나 별도 슬라이드 문법 없이 마크다운 원문을 그대로 보존합니다.

[옵시디언에서 설치](https://community.obsidian.md/plugins/achmage-slides-ultra) · [2.0.0 릴리스](https://github.com/laguna821/achmage-slides-ultra/releases/tag/2.0.0) · [English](../README.md)

<a href="https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/kiat.mp4"><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="demo/spectrum-cover.jpg">
  <img src="demo/kiat.webp" alt="KIAT 회의록이 네 테마의 표, 카드, 인용문과 흐름도로 바뀌는 12초 영상" width="960">
</picture></a>

**[12초 하이라이트 · 1080p MP4](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/kiat.mp4)** · [네 화면 동시 비교](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/compare.webp) · [비교 영상 MP4](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/compare.mp4)

## KIAT 회의록 한 편이 45장이 되기까지

18,140자 분량의 회의록을 기본 글자 크기 28px로 열었습니다. 네 테마에서 모두 표지를 포함해 **13개 구간, 45장**이 나왔습니다. 각 표지를 누르면 같은 열 장을 같은 순서로 편집한 30초 MP4가 열립니다. 흰 원은 발표 중 포인터의 위치입니다.

| [▶ Signature](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/signature.mp4) | [▶ Hallym](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/hallym.mp4) |
|:---:|:---:|
| [![Signature · 물안개가 낀 호수](demo/signature-cover.jpg)](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/signature.mp4) | [![Hallym · 네이비 건축 사진](demo/hallym-cover.jpg)](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/hallym.mp4) |
| **[▶ Energy Spectrum](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/spectrum.mp4)** | **[▶ Energy Bloom](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/bloom.mp4)** |
| [![Energy Spectrum · 푸른빛이 굴절하는 곡면](demo/spectrum-cover.jpg)](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/spectrum.mp4) | [![Energy Bloom · 살구색과 분홍빛이 겹치는 곡면](demo/bloom-cover.jpg)](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/bloom.mp4) |

| 재생 위치 | 화면에서 볼 부분 |
|---|---|
| 00:06 | 교육 단계 표가 채워진 뒤 포인터가 가리키는 행과 열이 함께 강조됩니다. |
| 00:09 | 교육 목표와 진출 직무가 두 카드로 나뉩니다. |
| 00:12 | 교과목과 실습 성과물이 들어간 큰 표의 같은 행을 끝까지 따라가 보세요. |
| 00:15 | 긴 문단이 두 단으로 나뉘고 이어지는 세 항목은 각각 별도 카드에 담깁니다. |
| 00:24 | Mermaid 코드로 작성한 두 교육 경로가 나란히 그려집니다. |
| 00:27 | 본문 아래 인용문을 따라 세로선이 자랍니다. |

<details>
<summary>6초에 나온 표의 마크다운 원문 보기</summary>

```md
| 단계 | 성격 | 과목 구성 |
| --- | --- | --- |
| **초급** FOUNDATION | AI 공통역량 및 직무기초 | AI 공통 2 과목 + 직무기초 1 과목 |
| **중급** PROFESSIONAL | 직무별 전문기술 습득 | 직무전문 3 과목 |
| **고급** ADVANCED | 기술융합 및 산업현장 실전교육 | 기술융합 2 과목 + 산업실전 1 과목 |
```

녹화에서는 네 테마 모두 5장에 이 표가 나옵니다. 다른 글꼴이나 크기를 고르면 글을 다시 측정하므로 페이지 경계가 달라질 수 있습니다.

</details>

## 카드와 표, 도식은 어떻게 움직일까

<a href="https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/motion.mp4"><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="demo/motion-still.jpg">
  <img src="demo/motion.webp" alt="카드가 차례로 나타나고 수치 표 옆에 막대가 자란 뒤 흐름도가 그려지는 별도 예제" width="800">
</picture></a>

[Energy Spectrum의 4.9초 예제](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/motion.mp4)에서는 항목 다섯 개가 카드로 등장하고, 수치 표 옆으로 막대가 자라며, 조사부터 검토까지의 과정이 흐름도로 이어집니다. 이 예제와 위의 12초 영상은 MP4 자동 연출입니다. 포인터를 움직일 때의 반응은 위의 테마별 실시간 녹화에서 볼 수 있습니다.

**실제 플레이어 화면** · [벤토 카드](demo/01-cards.png) · [표와 차트](demo/02-chart.png) · [긴 표](demo/03-table.png) · [Mermaid 도식](demo/04-flow.png) · [검색](demo/05-search.png)

## 설치와 업데이트

Obsidian 데스크톱 1.13.4 이상에서 사용합니다. [2.0.0 변경 사항](release/2.0.0.md)을 확인하고, 이전 버전으로 돌아갈 수 있도록 업데이트 전 플러그인 폴더와 `data.json`을 백업하세요. 기존 사용자는 커뮤니티 플러그인에서 업데이트를 확인할 수 있습니다. 플러그인 설정의 **발표·저장 → 업데이트 전 설정**에서 이전 환경설정과 가장 가까운 오프라인 프리셋을 복원할 수 있습니다.

## 가장 먼저 확인할 장면

평소 쓰는 글을 열고 첫 문단부터 발표한다. 첫 화면에는 얇은 진행선만 남는다. 아래로 포인터를 가져가면 섹션별 제목과 진행 위치, 검색, 읽기·발표와 화면 맞춤을 쓸 수 있다. 위쪽 가장자리에서 글꼴과 배경을 조절한다. 고정을 선택하면 위·아래 모두 유지된다. 터치는 첫 탭으로 도구를 드러내고 다음 탭으로 이동한다.

표지, 긴 본문, 표, 코드, 도식의 배경은 같은 그림을 공유한다. [배경 기준표와 생성 프롬프트](BACKGROUNDS.md)를 참고한다. 배경 이미지 강도와 표지·본문 워시는 현재 장을 바꾸지 않고 즉시 반영된다. 글꼴이나 레이아웃 기준 변경은 다시 측정한다.

카드를 클릭하고 끌거나 크기와 강조를 바꾼다. 글자를 두 번 클릭하거나 F2를 눌러 발표용 표현을 고친다. 원래 노트의 문장을 그대로 두고 발표할 때만 다른 표현을 보여줄 수 있다. 표의 행·열 구조와 실제 데이터까지 바꾸는 스프레드시트 편집기는 제공하지 않는다. 도식은 개별 편집에서 방향, 이름, 직접 입력, 숨김, 초기화를 사용한다. 변경 내용은 플러그인 설정 데이터에 저장하며 자동 재생성한 페이지와 일치하지 않는 편집은 보류한다.

발표 중 **↻**를 누르면 그 장의 선, 카드, 도표가 다시 등장한다. 작은 표는 칸별로, 큰 표는 행별로 나타난다. 표의 한 칸을 짚으면 같은 행과 열이 함께 강조된다. 읽기 모드나 동작 줄이기 설정에서는 완성된 장을 표시한다.

MP4 내보내기에서 **Automatic component motion**을 선택하면 네 테마 모두 부품별 등장 동작을 담는다. 마우스 움직임은 녹화하지 않는다. HTML은 기존의 같은 이름 파일을 덮어쓰므로 필요하면 먼저 복사해 둔다.

## 1.2.0에서 확인한 문제와 변경 근거

| 문제 | 2.0 동작 | 확인 방법 |
|---|---|---|
| 한 장에 표를 넣으려고 뒤를 버리면 글꼴 변경으로 보이는 행도 바뀐다. 50행 예제의 특정 조건에서 5행만 남았다. | Pretext 예측 다음에 실제 1920×1080 지면으로 검증한다. 머리행을 반복하고 세로·가로 및 큰 셀의 연속 장을 만든다. | 글자 크기 16–40, 여덟 비율의 200개 조합에서 원래 셀과 표시되는 셀을 대조한다. |
| 강조나 콜론에 기대는 카드 규칙 때문에 보통 글머리표는 자동 디자인이 어렵다. | 목록 항목의 길이와 수, 순서, 배치 가능 폭에 따라 열과 강조 항목을 선택한다. | 일반 목록, 긴 목록 1,003개 및 긴 한 항목을 확인한다. |
| 장문의 밀도와 소제목 고립 문제를 단순히 넘침 검사만으로 잡을 수 없다. | 문단·문장·접속 표현을 이용한다. 짧은 문단은 최대 다섯 개까지 후보로 놓고, 소제목과 이어지는 본문을 같이 측정한다. | 한국어 원문 대조 및 실제 보관함의 독립 복사본 재시험을 진행했다. |
| 펜스가 일반 코드로만 보이거나 도표가 지나치게 작아진다. | Pele가 지원하는 Mermaid 문법을 SVG로 변환한다. 전체도와 확대를 제공하고 작은 라벨은 상세 장으로 이어진다. 오류가 나면 코드 원문을 남긴다. | 세로·가로, 오류, 확대, 자동 도식 네 유형, 차트와 혼합 단위 제외를 검사한다. |
| 재실행마다 파싱하고 재측정하면 가벼운 수정 비용도 크다. | 로컬 IndexedDB에 최근 렌더링과 그림 데이터를 저장한다. 같은 입력은 파싱도 생략하고 변경된 노트는 재사용 가능한 섹션의 측정을 건너뛴다. | 새 브라우저 프로세스 재시작, 한 섹션 변경, 글꼴 변경을 구별한다. |
| 테마마다 배경 밝기와 글자 대비가 함께 바뀌어야 한다. | 페이지 색, 글자, 강조, 카드를 밝기별로 분리하고, 사진 위에 글자색과 대응하는 워시를 입힌다. | 모든 테마와 명암 두 종류, 배경의 검정·흰색 양끝에서 본문 조합을 검사한다. |

## 조작 설계 기록

- **[HIG transfer]** 발표를 멈추고 찾아야 하는 옵션을 줄이기 위해 기본 설정은 네 탭에 나눴다. 마지막 패널을 유지한다. [설정](https://developer.apple.com/design/human-interface-guidelines/settings)과 `tab-views/best-practices/use-a-tab-view-to-present`를 참고했다.
- **[HIG transfer]** 글자 크기나 배경을 바꿀 때는 장이 보여야 한다. 도구막대에서 작은 팝오버와 슬라이더로 결과를 확인한다. [도구막대](https://developer.apple.com/design/human-interface-guidelines/toolbars)의 `toolbars/actions/provide-actions-that-support-the-main`과 `popovers/best-practices/use-a-popover-to-expose-a`를 적용했다.
- **[HIG transfer]** 마우스, 탭 키와 터치에서 같은 기능을 찾을 수 있게 하고 본문을 누르는 동안 지면을 밀지 않는다. `pointing-devices/best-practices/provide-a-consistent-experience-in-your` 및 `focus-and-selection/best-practices/avoid-changing-focus-without-peoples-interaction`이 근거다.
- **[House]** 호스트 설정은 Obsidian의 기본 위젯과 화면 명암을 따른다. 슬라이드의 진행선, 검색 패널, 포커스와 강조는 해당 프리셋이 결정한다. 한림은 네이비·청록 직선, Signature는 차분한 테두리다. Energy에서 다른 시스템과 부딪히는 컴포넌트는 Energy를 우선한다. [Google의 시각 언어](https://design.google/library/google-ai-era-visual-identity), [Gemini 디자인](https://design.google/library/gemini-ai-visual-design)과 [인터페이스 사례](https://design.google/library/the-next-interface-gemini)를 참고한 자체 구현이다. 입력·전환·초점 변화에 빛과 곡면이 반응한다. 운영체제 동작 줄이기를 존중한다.
- **[House]** [이음오피스의 인스펙터](https://github.com/pblsketch/ieumoffice/blob/08d11b1cd31bb390484820c55f210945a6ffc1c7/apps/html/src/renderer/preview/inspector.js#L740)에서 선택과 끌기의 구분, 문맥 툴바와 한글 조합 중 입력 처리를 비교했다. 편집기는 직접 구현했다. 별도 앱이나 외부 편집기의 문서 쓰기 코드를 포함하지 않는다.

## 적용 범위와 확인할 제약

- [Pele Atlas](https://achmage-slides.vercel.app/talks/pele-atlas/)의 표현을 참고한다. 자동 추론은 근거가 분명한 흐름, 연도 순서, 분류, 합계 100%인 비중에 한정한다. 해당 카탈로그 전체를 자연어로 추론하지 않는다. 원문과 수치는 보존한다. 이미 작성된 펜스는 [Pele의 실제 지원 문법](https://pele.run/api)을 따른다. 자동 상세 장은 96개 및 원본 SVG 문자 수와 장수의 곱 2,400만 이내에서만 만든다.
- 노트의 메타데이터, 임의 HTML 실행, 다른 플러그인의 동적 쿼리, 원격 이미지 다운로드는 발표 내용으로 실행하지 않는다. 명시적 줄바꿈·수식·인라인 도판이 섞인 복합 문단은 보수적으로 분할한다. 다시 여는 캐시는 지면 계산 비용을 줄이며 iframe 초기 표시나 폰트 디코딩 시간까지 없애지는 않는다.
- 재배치가 필요할 때는 이전의 물리 장과 다른 곳에 내용이 올 수 있다. 편집값은 보관함 안의 플러그인 설정에 있으므로 복제·동기화·공유할 때 화면용 문구를 포함한 설정과 내보낸 파일의 노출 범위를 확인한다.
- 공개 빌드는 학교 엠블럼과 명칭을 자동 삽입하지 않는다. 소유자가 직접 지정한 원본 표식은 내보내기에 들어간다. [한림 UI 지침](https://www.hallym.ac.kr/hallym/965/subview.do)을 검토한다.
- Windows Obsidian의 별도 테스트 프로필에서 점검했다. MP4 지원 여부는 설치된 데스크톱 앱의 H.264 인코더에 따라 달라진다. 기본 설정 창의 자체 검색은 사용자 정의 패널 전체를 색인하지 않을 수 있다.

## 수동 설치와 복원

[같은 릴리스](https://github.com/laguna821/achmage-slides-ultra/releases/latest)에서 `main.js`, `manifest.json`, `styles.css`를 받아 `<보관함>/.obsidian/plugins/achmage-slides-ultra/`에 함께 두고 옵시디언을 다시 시작하세요. 설정과 발표용 편집 내용이 담긴 `data.json`은 따로 보관합니다.

이전 버전으로 돌아가려면 플러그인을 끈 뒤 미리 저장한 1.x 폴더와 해당 버전의 `data.json`을 함께 복원하세요. 2.0에서 만든 편집 데이터는 별도로 백업합니다.
