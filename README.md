# Achmage Slides Ultra 1920

> **Development branch · P-058.** The installation instructions below apply to 5.1.0. The local 6.0 preview tests the scope of shared claims, nested evidence and local qualifications against their rendered positions. Adaptive and dense modes prefer one readable slide for one supported task. Independent decisions, manual edits, uncertainty and explicit sparse settings retain their own constraints. Rules and combined modes keep source media offline. See the [execution record](docs/execution/E-058.md) for measured limits and pending reader validation.

> **개발 브랜치 안내**　아래 설치 안내는 5.1.0 공개판에 해당합니다. P-058은 공통 결론이 어느 근거까지 적용되는지 원문에서 찾고, 조판한 뒤 보이는 영역과 순서를 다시 확인합니다. 혼합형·고밀도형은 하나의 과제가 읽기 하한과 귀속 검사를 통과하면 한 장을 우선합니다. 별개 결정은 나누고, 저밀도와 수동 편집은 그대로 존중합니다. 규칙·통합 모드에서는 외부 이미지와 영상 표지를 자동으로 내려받지 않습니다. 한영 수치 비교는 항목과 단위가 입증된 표현만 허용합니다. 실제 독해 효과와 공개 승격 여부는 [실행 기록](docs/execution/E-058.md)에 구분해 둡니다.

**5.1.0** · [Install or update](#install-or-update) · [Release notes · 한국어 안내](docs/release/5.1.0.md) · [Document composition](studies/section) · [Chart selection](src/v3/panels.ts) · [Research](docs/research/REGISTER.md)

**Document · 5.1** measures related sections together and checks chart values against their source. Choose **Blocks · 5.0** under **Composition scope** for earlier decks. Check the recovery list after updating if you saved manual edits.

**문서 단위 · 5.1**은 관련된 절을 함께 실측하고 차트의 수치를 원표와 대조합니다. **배치 범위**에서 **블록 단위 · 5.0**도 선택할 수 있습니다. 장표를 직접 수정해 두었다면 업데이트 후 복구 목록을 확인하세요.

Open a Markdown note and run **Open slide preview**. Compare a table with the passage that explains it. Switch from **Adaptive** to **Dense** to bring evidence together, or **Sparse** to give a short statement the stage. Type size follows the space available. Layout and language analysis run locally. [External images and YouTube posters](#images-and-network-access) load by default.

원본 마크다운을 그대로 두고 문단·목록·표를 함께 조판합니다. **슬라이드 구성**에서 혼합형·고밀도형·저밀도형을 바꿔 보세요. 미리보기에서 도식 제안과 근거를 확인할 수 있습니다. 복잡한 문장에서는 수치와 항목 연결을 발표 전에 대조하세요.

Follow a branch in a Mermaid flowchart. Hover a node, tap to zoom, or focus the diagram and use ↑ and ↓. The player follows the connections in the note. Forks and merges also determine the order of the entrance animation in a presentation and in MP4.

![A fictional water reuse flowchart with the selected route to cleaning highlighted](docs/demo/haeon/path.jpg)

[Watch the 27-second sample](docs/demo/haeon/spectrum.mp4) · [Full 81-slide video](docs/demo/haeon/haeon-spectrum-full.mp4)


[Try a fictional 2032 water reuse report](https://github.com/laguna821/achmage-slides-ultra/blob/main/examples/haeon-2032.md). Open this Korean Markdown file in your vault and run **Open slide preview**. Follow 22 projects through 29 tables and 22 diagram blocks. All organizations, places and figures in the example are fictional.

[해온권 2032 · 가상 실증 보고서](https://github.com/laguna821/achmage-slides-ultra/blob/main/examples/haeon-2032.md)를 보관함에 저장하고 **Open slide preview**를 실행하세요. 가상 기관 3곳의 사업 22개를 다루며 표 29개와 Mermaid·Pele 도식 22개가 포함되어 있습니다.

Turn an ordinary Obsidian note into a 1920 × 1080 presentation. The desktop plugin reads the note, measures its text, and lays out cards, passages, tables and diagrams. It leaves the source file untouched. You can make presentation-only edits directly in the preview.

Requires Obsidian desktop 1.13.4 or later. The sample videos above use a fictional report and show an earlier build. Page breaks and controls may differ in 5.0.

## Install or update

In **Settings → Community plugins**, search for [Achmage Slides Ultra](https://community.obsidian.md/plugins/achmage-slides-ultra), install it and enable it. Existing users can use **Check for updates**. Keep a copy of the previous plugin folder, including `data.json`, before upgrading if you may need to roll back.

For a manual install, download `main.js`, `manifest.json` and `styles.css` from the [same published release](https://github.com/laguna821/achmage-slides-ultra/releases/latest). Place them together in `<vault>/.obsidian/plugins/achmage-slides-ultra/` and reload Obsidian. Keep your own settings file.

## Start presenting

1. Open a Markdown note and run **Achmage Slides Ultra 1920 → Open slide preview**.
2. Press the arrow keys, Page Up or Page Down to move. Use Home and End for the first and last slides. Press **/** to search titles, text or page numbers and **?** for shortcuts.
3. Move to the lower edge to reveal navigation, reading view, width fit and fullscreen. A thin segmented line shows progress even when the controls are hidden. Focus a control with Tab or tap the edge on a touch screen. Pin the controls to keep them visible.
4. Move to the upper edge for type, background, refresh and export. Change the three image sliders while looking at your slide.
5. Select a block to reposition it or change its size or emphasis. Double-click editable text or press F2 to change the displayed wording. Undo, redo or reset with the contextual controls. Click a diagram for zoom and use the figure editor for labels, direction, custom diagram source or hiding a figure.

The **Design**, **Type**, **Layout** and **Playback** panes group the persistent settings. Version 5 recomposes existing notes. **Playback → Settings and edit backup** lets you exchange the current settings and edits with the pre-upgrade copy. If an older backup was present, it stays available separately. A release rollback still requires a backup of the old plugin folder and its data file.

In **Dense**, nearby paragraphs, lists and tables can share a single page. For small evidence, hover or hold a touch over the table or note. Tab to a target and press Enter to open the lens, arrow keys to pan and Escape to close. The lens is available in preview and exported HTML. Supporting evidence can be as small as 10 px in the presentation and video. Use reading view for longer inspection. MP4 keeps the same timing and excludes the lens.

**고밀도형**은 문단과 목록, 표를 함께 실측합니다. 표나 근거에 잠시 마우스를 올리거나 길게 눌러 확대하세요. Tab과 Enter로도 열 수 있고 화살표로 이동하며 Esc로 닫습니다. 렌즈는 미리보기와 HTML에서 동작합니다. 10px까지 작아지는 세부 자료는 읽기 모드에서도 확인할 수 있습니다. MP4는 렌즈 없이 발표 화면과 재생 시간을 유지합니다.

## What happens to a note

- Headings start sections. A long passage is split at paragraph and sentence boundaries with its wording and inline markup preserved. Short subheadings stay with the following passage when they fit.
- Ordinary bullets and numbered lists are enough for the grid. Content is measured at the selected 16–40 px base size and heading ratio. Very long rows and wide tables continue across pages, with repeated headers or identifying columns.
- Explicit relationships can add a flowchart, timeline, category tree or part-to-whole diagram. Inspect optional suggestions and their evidence in the preview. Pending suggestions are left out of exports. Check labels and numbers in complex sentences before presenting. Disabling illustration leaves the original paragraphs intact. Compatible tables can receive charts while retaining the original data.
- The local Pele engine reads supported `pele` and `mermaid` fences. Very small labels can trigger enlarged detail pages. Unsupported syntax falls back to the source code. Large diagrams retain an overview and zoom even if the detail budget is reached.
- Inline math uses KaTeX MathML. The plugin does not execute embedded Markdown scripts or invoke an AI service.
- Obsidian callouts such as `> [!important] Check the light` retain their formatted title and content. A symbol and a theme-specific treatment distinguish the kind. Folded callouts are expanded for presentation. Standard quotations remain quotations.
- A YouTube watch, short, live, embed or youtu.be link receives a dedicated slide. An inline link keeps its surrounding text. Playback begins only when you press play. If YouTube restricts embedding, use **YouTube ↗** to open the original link. Video exports show a still poster.

### Images and network access

**External images and video posters** is on by default in the playback settings. When composing a preview or export, the plugin requests HTTP(S) image URLs in your note and YouTube thumbnails from `i.ytimg.com` through Obsidian. A host can see your IP address and the requested URL, including its query string. The plugin does not send the rest of the note to that host. Disable this setting before opening untrusted notes or when working offline. This prevents automatic requests and retains local vault pictures. You can still choose to open links or play videos.

Successfully decoded images and posters can be included in the local layout cache, standalone HTML and video output. Check the deck before sharing it. A missing image uses its alternative text or a placeholder. YouTube playback loads a player from `www.youtube-nocookie.com` and requires internet access. It is never downloaded for offline playback.

**외부 이미지와 동영상 표지**는 발표와 저장 설정에서 끌 수 있습니다. 기본값은 켜짐입니다. 미리보기나 내보내기를 만들 때 이미지 서버에 IP 주소와 요청 URL이 전달되며, YouTube 링크가 있으면 표지도 요청합니다. 신뢰하지 않는 문서를 열기 전에는 이 설정을 끄세요. 공유 전에는 결과물에 포함된 이미지와 링크를 확인하세요. 유튜브 영상은 재생을 선택할 때만 열립니다.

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

Use Node.js 24, npm and a locally installed Chrome or Edge. Set `ACHMAGE_BROWSER` to the browser executable if needed.

```sh
npm ci
npm run acceptance:all
npm run acceptance:matrix
npm run acceptance:release4
npm run lint
npm run scorecard:preflight
npm run build
```

The deployed files are `main.js`, `manifest.json` and `styles.css`. Preserve the `THIRD_PARTY_NOTICES.md` and the `licenses/MPL-2.0.txt` with redistributed builds. The repository keeps the 1.x engine as a regression fixture. The preview and export pipeline in `src/v2` uses source mapping, layout planning and graph interaction from `src/v3`. The `src/v4` modules handle language analysis, source ownership, composition and type sizing. Choose **Layout → Restore previous layout** to return to the 2.0 engine.

## License

[MIT](LICENSE). See [third-party notices](THIRD_PARTY_NOTICES.md) and [offline language data licenses](docs/linguistic-notices.md).
