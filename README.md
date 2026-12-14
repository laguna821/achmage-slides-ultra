# Achmage Slides Ultra 1920

**5.0.0** · [Install or update](#install-or-update) · [Release notes · 한국어 안내](docs/release/5.0.0.md) · [Engine source](src/v5) · [Research](docs/research/REGISTER.md)

Open a Markdown note and run **Open slide preview**. Compare a table with the passage that explains it. Switch from **Adaptive** to **Dense** to bring evidence together, or **Sparse** to give a short statement the stage. Type size follows the space available. Everything runs locally.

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
- Inline math uses KaTeX MathML. Supported local images are embedded. The plugin does not fetch remote note images, execute embedded scripts, or invoke an AI service.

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
