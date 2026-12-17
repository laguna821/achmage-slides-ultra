# Achmage Slides Ultra 1920

**5.2.0** · [Install or update](#install-or-update) · [Release notes · 한국어 안내](docs/release/5.2.0.md) · [Earlier releases](docs/release) · [Research](docs/research/REGISTER.md)

Open a Markdown note in Obsidian and run **Open slide preview**. The new default, **Presentation · 5.2**, can give a short line between two `---` breaks a page of its own. When two figures support one conclusion, it tries to keep both figures and any qualifying sentence on the same slide. It measures each slide separately and leaves the note untouched.

**발표 · 5.2**가 새 기본값입니다. 노트에서 **Open slide preview**를 실행해 보세요. 두 구분선(`---`) 사이에 따로 쓴 한마디는 한 장에 크게 보여 줄 수 있습니다. 두 수치가 하나의 결론을 뒷받침한다면 ‘단, 시범 운영 기간에 한함’ 같은 조건까지 한 장에 담을 수 있는지 장마다 따로 실측합니다. 원본 마크다운은 그대로 둡니다.

Choose **Layout → Composition** to switch to **Document · 5.1** or **Blocks · 5.0**. Set density separately with **Adaptive**, **Dense** or **Sparse**. Presentation works offline and blocks automatic [external image and video poster requests](#images-and-network-access). Check the saved network setting before using an older layout.

**슬라이드 구성 → 조판 방식**에서 **문서 · 5.1**이나 **블록 · 5.0**을 선택할 수 있습니다. 밀도는 **혼합형**, **고밀도형**, **저밀도형** 중에서 따로 고릅니다. 발표 조판에서는 외부 이미지와 동영상 표지를 자동으로 불러오지 않습니다. 이전 조판으로 바꾸면 저장해 둔 외부 이미지 설정을 확인하세요.

| Short transition · 짧은 전환 | Parallel evidence and conclusion · 병렬 근거와 결론 |
| --- | --- |
| ![A single emphasized word on an otherwise empty slide](docs/demo/presentation/turn-adaptive-1.png) | ![Three stages, a qualification under review, and one shared conclusion](docs/demo/presentation/dense-dense-0.png) |
| **Question and data · 질문과 데이터** | **Results and a condition · 두 결과와 적용 조건** |
| ![Regional figures and their chart for the question about two consecutive declines](docs/demo/presentation/sequence-adaptive-1.png) | ![Two findings followed by the conclusion and its condition](docs/demo/presentation/ending-adaptive-0.png) |

These are direct captures from [the synthetic Markdown examples](scripts/editorial-screen.mjs). The first slide uses an explicit page break. On the second slide the note places the exception under the stage it qualifies.

[공개 예시 원고](scripts/editorial-screen.mjs)를 플러그인에서 출력한 화면입니다. 첫 화면에서는 원고에서 구분선으로 한마디를 독립시켰습니다. 두 번째 화면에서는 검토 단계에만 적용되는 예외를 그 항목 바로 아래에 두었습니다.

Follow a branch in a Mermaid flowchart. Hover a node, tap to zoom, or focus the diagram and use ↑ and ↓. The player follows the connections in the note. Forks and merges also determine the order of the entrance animation in a presentation and in MP4.

![A fictional water reuse flowchart with the selected route to cleaning highlighted](docs/demo/haeon/path.jpg)

[Watch the 27-second sample](docs/demo/haeon/spectrum.mp4) · [Full 81-slide video](docs/demo/haeon/haeon-spectrum-full.mp4)


[Try a fictional 2032 water reuse report](https://github.com/laguna821/achmage-slides-ultra/blob/main/examples/haeon-2032.md). Open this Korean Markdown file in your vault and run **Open slide preview**. Follow 22 projects through 29 tables and 22 diagram blocks. All organizations, places and figures in the example are fictional.

[해온권 2032 · 가상 실증 보고서](https://github.com/laguna821/achmage-slides-ultra/blob/main/examples/haeon-2032.md)를 보관함에 저장하고 **Open slide preview**를 실행하세요. 가상 기관 3곳의 사업 22개를 다루며 표 29개와 Mermaid·Pele 도식 22개가 포함되어 있습니다.

Turn an ordinary Obsidian note into a 1920 × 1080 presentation. The desktop plugin reads the note, measures its text, and lays out cards, passages, tables and diagrams. It leaves the source file untouched. You can make presentation-only edits directly in the preview.

Requires Obsidian desktop 1.13.4 or later. The sample videos above use a fictional report and show an earlier build. Page breaks and controls may differ in 5.2.

## Install or update

In **Settings → Community plugins**, search for [Achmage Slides Ultra](https://community.obsidian.md/plugins/achmage-slides-ultra), install it and enable it. Existing users can use **Check for updates**. Keep a copy of the previous plugin folder, including `data.json`, before upgrading if you may need to roll back.

For a manual install, download `main.js`, `manifest.json` and `styles.css` from the [same published release](https://github.com/laguna821/achmage-slides-ultra/releases/latest). Place them together in `<vault>/.obsidian/plugins/achmage-slides-ultra/` and reload Obsidian. Keep your own settings file.

Obsidian 데스크톱 1.13.4 이상에서 **설정 → 커뮤니티 플러그인 → 업데이트 확인**을 실행하세요. 업데이트 전에 `data.json`을 포함한 플러그인 폴더 전체를 복사해 두세요. 수동으로 설치할 때는 같은 배포판의 `main.js`, `manifest.json`, `styles.css`만 교체한 뒤 플러그인을 다시 로드하세요.

### Settings and rollback · 설정 복구

When you upgrade from 5.1, the plugin backs up your settings and edits once. If you used the 5.1 document default, the new layout opens in Presentation. The backup restores **Document · 5.1**. Explicit earlier choices, manual edits, locks and older backups are retained. Legacy 2.0 and development options appear in the same selector only if previously saved. Check held edits after page breaks change.

Use **Playback → Settings and edit backup → Swap with backup** to exchange the current settings and edits with the saved copy. Repeat to switch back. To roll back the plugin itself, disable it, restore the entire previous plugin folder with its matching `data.json`, then re-enable it.

5.1에서 업데이트할 때 설정과 편집 내용을 한 번 백업합니다. 이전에 기본 문서 조판을 쓰셨다면 발표 조판으로 열리고, 백업을 복원하면 **문서 · 5.1**로 돌아갑니다. 직접 선택한 조판과 수동 편집, 잠금, 이전 백업은 유지합니다. 2.0 배치와 개발판 선택지는 저장해 둔 이력이 있을 때만 표시합니다. 페이지 구성이 달라지면 보류된 편집을 확인하세요.

**발표·저장 → 설정과 편집 백업 → 백업과 교환**을 누르면 현재 설정과 편집을 백업본과 맞바꿉니다. 같은 버튼을 다시 누르면 원래 상태로 돌아옵니다. 플러그인 자체를 되돌리려면 플러그인을 끄고, 이전 버전의 `data.json`이 들어 있는 폴더 전체를 복원한 뒤 다시 켜세요.

## Start presenting

1. Open a Markdown note and run **Achmage Slides Ultra 1920 → Open slide preview**.
2. Press the arrow keys, Page Up or Page Down to move. Use Home and End for the first and last slides. Press **/** to search titles, text or page numbers and **?** for shortcuts.
3. Move to the lower edge to reveal navigation, reading view, width fit and fullscreen. A thin segmented line shows progress even when the controls are hidden. Focus a control with Tab or tap the edge on a touch screen. Pin the controls to keep them visible.
4. Move to the upper edge for type, background, refresh and export. Change the three image sliders while looking at your slide.
5. Select a block to reposition it or change its size or emphasis. Double-click editable text or press F2 to change the displayed wording. Undo, redo or reset with the contextual controls. Click a diagram for zoom and use the figure editor for labels, direction, custom diagram source or hiding a figure.

In **Presentation · 5.2**, the plugin checks which parts of the source are visible on each slide. It favors a consistent layout across related tables and can emphasize a conclusion where you wrote it. If the evidence needs more space, it can continue on another slide. Numbers in prose alone do not trigger a chart. Tables and structured lists can support automatic comparisons. The plugin can miss a comparison or group unrelated evidence. Check labels, units and exceptions against the note before presenting.

**발표 · 5.2**는 각 장에 실제로 보이는 원문 범위를 확인합니다. 관련된 표가 이어지면 앞 장과 비슷한 구도를 우선하고, 결론은 원래 쓴 자리에서 강조할 수 있습니다. 근거가 길면 다음 장으로 이어질 수 있습니다. 본문에 숫자가 등장한다는 이유만으로 차트를 만들지 않습니다. 비교할 항목을 놓치거나 서로 다른 근거를 묶을 수 있습니다. 표와 목록에서 자동으로 비교한 항목과 단위, 예외 조건은 발표 전에 원문과 대조하세요.

In **Dense**, nearby paragraphs, lists and tables can share a single page. For small evidence, hover or hold a touch over the table or note. Tab to a target and press Enter to open the lens, arrow keys to pan and Escape to close. The lens is available in preview and exported HTML. Supporting evidence can be as small as 10 px in the presentation and video. Use reading view for longer inspection. MP4 keeps the same timing and excludes the lens.

**고밀도형**은 문단과 목록, 표를 함께 실측합니다. 표나 근거에 잠시 마우스를 올리거나 길게 눌러 확대하세요. Tab과 Enter로도 열 수 있고 화살표로 이동하며 Esc로 닫습니다. 렌즈는 미리보기와 HTML에서 동작합니다. 10px까지 작아지는 세부 자료는 읽기 모드에서도 확인할 수 있습니다. MP4는 렌즈 없이 발표 화면과 재생 시간을 유지합니다.

## What happens to a note

- Headings start sections. A long passage is split at paragraph and sentence boundaries with its wording and inline markup preserved. Short subheadings stay with the following passage when they fit.
- Ordinary bullets and numbered lists are enough for the grid. Content is measured at the selected 16–40 px base size and heading ratio. Very long rows and wide tables continue across pages, with repeated headers or identifying columns.
- Explicit relationships can add a flowchart, timeline, category tree or part-to-whole diagram. Inspect optional suggestions and their evidence in the preview. Pending suggestions are left out of exports. Check labels and numbers in complex sentences before presenting. Disabling illustration leaves the original paragraphs intact. Compatible tables can receive charts while retaining the original data.
- The local Pele engine reads supported `pele` and `mermaid` fences. Very small labels can trigger enlarged detail pages. Unsupported syntax falls back to the source code. Large diagrams retain an overview and zoom even if the detail budget is reached.
- Inline math uses KaTeX MathML. The plugin does not execute embedded Markdown scripts or invoke an AI service.
- Obsidian callouts such as `> [!important] Check the light` retain their formatted title and content. A symbol and a theme-specific treatment distinguish the kind. Folded callouts are expanded for presentation. Standard quotations remain quotations.
- A YouTube watch, short, live, embed or youtu.be link receives a dedicated slide. An inline link keeps its surrounding text. Playback begins only when you press play. If YouTube restricts embedding, use **YouTube ↗** to open the original link. Video exports use a still poster when available.

### Images and network access

**Presentation · 5.2** and **Rules · Saved setting** block external image and YouTube thumbnail requests in previews and exports. Local vault images still work. In compatible layouts, including **Document · 5.1** and **Blocks · 5.0**, **Playback → External images and video posters** uses your saved preference. It defaults to on if you have no saved preference. Turn it off before opening untrusted notes in those layouts.

When allowed, the plugin requests HTTP(S) image URLs in your note and YouTube thumbnails from `i.ytimg.com` through Obsidian. A host can see your IP address and the requested URL, including its query string. The plugin does not send the rest of the note to that host.

Successfully decoded images and posters can be included in the local layout cache, standalone HTML and video output. Check the deck before sharing it. A missing image uses its alternative text or a placeholder. YouTube playback loads a player from `www.youtube-nocookie.com` and requires internet access. It is never downloaded for offline playback.

**발표 · 5.2**와 **판단 기준 · 이전 설정**은 미리보기와 내보내기에서 외부 이미지와 YouTube 표지 요청을 차단합니다. 보관함 안의 이미지는 계속 표시합니다. **문서 · 5.1**과 **블록 · 5.0** 등에서는 **발표·저장 → 외부 이미지와 동영상 표지**에 저장한 값을 따릅니다. 저장한 값이 없으면 켜져 있으므로 신뢰하지 않는 노트를 열기 전에 꺼 주세요. 허용하면 이미지 서버에 IP 주소와 요청 URL이 전달될 수 있습니다. 공유 전에는 캐시와 내보낸 파일에 포함된 이미지를 확인하세요. YouTube 영상은 재생을 선택할 때만 열립니다.

## Visual styles

| Style | Character |
|---|---|
| Signature | Navy and teal, a misty lakeshore and restrained focus feedback |
| Hallym | Alternating navy and white section pages, white-led body, architectural light and fine rules |
| Energy Spectrum | Cool refracted light, vivid focus and pointer motion |
| Energy Bloom | Warm translucent color and responsive highlights |
| Mono | Neutral paper, precise outlines and layered line art |
| Oxide | Dark metal or pale mineral tones with warm cut corners |

[How the original four backgrounds work](docs/BACKGROUNDS.md) describes the masks and individual presets. Use a local vault image in the background picker. The optional Hallym emblem is supplied locally by the user. It will be embedded in exports if enabled. This project has no implied affiliation with a school or Google.

During playback, a quote's rule grows, small tables assemble cell by cell, and longer ones appear by row. Point to a cell to highlight its row and column. Use **↻** to replay the current slide. Reduced motion and reading view keep the completed layout visible.

## Where your changes go

Display adjustments are saved with the plugin settings in the vault. Matching uses the note path and the affected slide or figure. Changed or unmatched edits can be held for review. Renaming a note, changing the content of an edited page, or repaginating can detach edits. The plugin never writes those adjustments to the Markdown note.

An optional per-vault IndexedDB cache contains rendered content, including text. It stores the most recent render per note, up to 25 notes and an estimated 80 MiB, and skips entries above 40 MiB. Disable the cache or clear it in Playback. Clearing it keeps display edits. Notes with changed sections are parsed again and can reuse unchanged section measurements. Changing typography invalidates measurements.

## Exports

- **HTML** writes a standalone `.slides.html` next to the note. An existing export with that name is replaced. The offline presentation includes navigation, search, reading, zoom and applied edits. Authoring controls stay in Obsidian.
- **MP4** uses the host H.264 encoder for silent 1920 × 1080 video at 30 fps. Turn on **Automatic component motion** for timed reveals in any of the six presets. The default keeps the page transitions without the extra reveals. Encoder availability depends on the desktop installation. The export does not capture the pointer or notes from other tabs. Obsidian saves the verified video next to your note, adding a numeric suffix if the filename is taken. The movie is buffered in memory and the final save can temporarily need a second copy. Split long presentations if memory is limited.

## Development

Use Node.js 24, npm and a locally installed Chrome or Edge. The browser tests also recognize `/usr/bin/google-chrome` and `/usr/bin/chromium` on Linux. Set `ACHMAGE_BROWSER` to the browser executable if needed.

```sh
npm ci
npm audit --omit=dev
npm audit
npm run governance:smoke
npm run acceptance:all
npm run lint
npm run scorecard:preflight
npm run review:stage
```

The full suite includes `npm run acceptance:52`. To run that check on its own, run `npm run build` first. It exercises pagination, settings upgrades and the rendered slides at all three densities with synthetic examples. `npm run review:stage` rebuilds the plugin and verifies the three files in `build/v5/review` against the exact sizes and SHA-256 hashes in the [release notes](docs/release/5.2.0.md).

Follow the [contribution and release checklist](CONTRIBUTING.md) and run `npm run governance:check -- --base <merge-base>` with the actual comparison commit. The repository owner must author the release PR or approve its current head when it changes `package.json`. After Governance succeeds on the reviewed `main` commit, the annotated `5.2.0` tag must point directly to that commit. The workflow creates a draft. Before publishing, the owner rechecks the tag and `main` head, clean build, downloaded files, hashes, attestations, bilingual notes, quality checks and candidate Community Scorecard.

The deployed files are `main.js`, `manifest.json` and `styles.css`. Preserve `THIRD_PARTY_NOTICES.md` and `licenses/MPL-2.0.txt` with redistributed builds. The repository keeps the 1.x engine as a regression fixture. See [presentation composition](studies/reading), [document composition](studies/section) and [chart selection](src/v3/panels.ts) for the layout and evidence checks.

## License

[MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and [offline language data licenses](docs/linguistic-notices.md).
