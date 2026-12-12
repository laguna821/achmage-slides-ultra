# Achmage Slides Ultra 1920

**One Markdown note. Four ways to present it.**

Open a note in Obsidian and run **Open slide preview**. Headings become sections, ordinary lists become cards, and a long table can continue on the next slide. Your Markdown stays exactly as you wrote it. The 1920 × 1080 layout runs locally, without an AI account or slide markup.

[Install in Obsidian](https://community.obsidian.md/plugins/achmage-slides-ultra) · [What’s new in 2.0.0](https://github.com/laguna821/achmage-slides-ultra/releases/tag/2.0.0) · [한국어로 보기](docs/RELEASE-2.0.0.md)

<a href="https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/kiat.mp4"><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/demo/spectrum-cover.jpg">
  <img src="docs/demo/kiat.webp" alt="Twelve seconds of the KIAT meeting note across four themes, from the cover to a table, cards, a quote and a flowchart" width="960">
</picture></a>

**[12 s highlights · 1080p MP4](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/kiat.mp4)** · [Compare all four](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/compare.webp) · [Side-by-side MP4](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/compare.mp4)

## One meeting, 45 slides

A Korean KIAT meeting note with **18,140 characters** produced **45 slides across 13 sections** including the cover in each preset at 28 px. The clips below follow the same ten slides in 30 seconds. Choose a cover to open its MP4. The white ring shows the pointer in the live player.

| [▶ Signature](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/signature.mp4) | [▶ Hallym](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/hallym.mp4) |
|:---:|:---:|
| [![Signature · Misty lake](docs/demo/signature-cover.jpg)](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/signature.mp4) | [![Hallym · Navy architecture](docs/demo/hallym-cover.jpg)](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/hallym.mp4) |
| **[▶ Energy Spectrum](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/spectrum.mp4)** | **[▶ Energy Bloom](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/bloom.mp4)** |
| [![Energy Spectrum · Refracted blue light](docs/demo/spectrum-cover.jpg)](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/spectrum.mp4) | [![Energy Bloom · Warm translucent curves](docs/demo/bloom-cover.jpg)](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/bloom.mp4) |

**Try 00:06.** Follow the middle row as the pointer crosses the table. At **00:15** the same meeting moves into a two-column passage, at **00:24** two Mermaid paths appear, and at **00:27** a line grows alongside the quotation.

<details>
<summary>See the Markdown behind the table at 00:06</summary>

```md
| 단계 | 성격 | 과목 구성 |
| --- | --- | --- |
| **초급** FOUNDATION | AI 공통역량 및 직무기초 | AI 공통 2 과목 + 직무기초 1 과목 |
| **중급** PROFESSIONAL | 직무별 전문기술 습득 | 직무전문 3 과목 |
| **고급** ADVANCED | 기술융합 및 산업현장 실전교육 | 기술융합 2 과목 + 산업실전 1 과목 |
```

The same table appears on slide 5 of all four recordings. Different type settings can change where a page ends.

</details>

## Motion follows the content

A title draws its rule. Cards arrive in reading order. A small table builds cell by cell, a long one row by row. Point to a cell to follow its row and column, or press **↻** to replay a slide. Reading view and reduced motion show the finished layout.

<a href="https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/motion.mp4"><picture>
  <source media="(prefers-reduced-motion: reduce)" srcset="docs/demo/motion-still.jpg">
  <img src="docs/demo/motion.webp" alt="A separate Energy Spectrum example with five cards, a table with bars and a flowchart" width="800">
</picture></a>

[Energy Spectrum · 4.9 s MP4](https://raw.githubusercontent.com/laguna821/achmage-slides-ultra/main/docs/demo/motion.mp4) shows a separate example. A five-item list becomes cards, a numerical table keeps its values alongside a chart, and a process becomes a diagram. The highlight videos use automatic timing. Pointer feedback belongs to live playback.

**Player screenshots** · [Bento cards](docs/demo/01-cards.png) · [Table and chart](docs/demo/02-chart.png) · [Dense table](docs/demo/03-table.png) · [Mermaid flow](docs/demo/04-flow.png) · [Search](docs/demo/05-search.png)

## Install or update

Requires **Obsidian desktop 1.13.4 or later**.

In **Settings → Community plugins**, search for [Achmage Slides Ultra](https://community.obsidian.md/plugins/achmage-slides-ultra), install it and enable it. Existing users can use **Check for updates**. Keep a copy of the previous plugin folder, including `data.json`, before upgrading if you may need to roll back.

For a manual install, download `main.js`, `manifest.json` and `styles.css` from the [same published release](https://github.com/laguna821/achmage-slides-ultra/releases/latest). Place them together in `<vault>/.obsidian/plugins/achmage-slides-ultra/` and reload Obsidian. Keep your own settings file.

## Start presenting

1. Open a Markdown note and run **Achmage Slides Ultra 1920 → Open slide preview**.
2. Press the arrow keys, Page Up or Page Down to move. Use Home and End for the first and last slides. Press **/** to search titles, text or page numbers and **?** for shortcuts.
3. Move to the lower edge to reveal navigation, reading view, width fit and fullscreen. A thin segmented line shows progress even when the controls are hidden. Focus a control with Tab or tap the edge on a touch screen. Pin the controls to keep them visible.
4. Move to the upper edge for type, background, refresh and export. Change the three image sliders while looking at your slide.
5. Select a block to reposition it or change its size or emphasis. Double-click editable text or press F2 to change the displayed wording. Undo, redo or reset with the contextual controls. Click a diagram for zoom and use the figure editor for labels, direction, custom diagram source or hiding a figure.

The **Design**, **Type**, **Layout** and **Playback** panes group the persistent settings. On first upgrade, automatic layouts and backgrounds are enabled for everyone. The previous settings are saved. **Playback → Previous preferences** restores the earlier values with the closest offline preset. A release rollback still requires a backup of the old plugin folder and its data file.

## How 2.0 lays out your note

The engine measures the available space after margins, uses the selected fonts and applies repeatable layout rules. The same note and settings in the same rendering environment produce the same page breaks.

- Headings start sections. A long passage is split at paragraph and sentence boundaries with its wording and inline markup preserved. Short subheadings stay with the following passage when they fit.
- Ordinary bullets and numbered lists are enough for the grid. A plain item like `- Research question` needs no bold label or colon. Content is measured at the selected 16–40 px base size and heading ratio. Very long rows and wide tables continue across pages, with repeated headers or identifying columns.
- Explicit relationships can add a flowchart, timeline, category tree or part-to-whole diagram. Ambiguous prose stays prose. Disabling illustration leaves the original paragraphs intact. A compatible two-column table with 2–14 rows can receive a chart alongside its data.
- The local Pele engine reads supported `pele` and `mermaid` fences. Very small labels can trigger enlarged detail pages. Unsupported syntax falls back to the source code. Large diagrams retain an overview and zoom even if the detail budget is reached.
- Inline math uses KaTeX MathML. Supported local images are embedded. The plugin does not fetch remote note images, execute embedded scripts, or invoke an AI service.

## Visual styles

| Style | Character |
|---|---|
| Signature | Navy and teal, a misty lakeshore and restrained focus feedback |
| Hallym | Alternating navy and white section pages, white-led body, architectural light and fine rules |
| Energy Spectrum | Cool refracted light, vivid focus and pointer motion |
| Energy Bloom | Warm translucent color and responsive highlights |

The bundled fonts and backgrounds work offline. Adjust image strength and the cover and body overlays separately, or turn the image off. [How the four backgrounds work](docs/BACKGROUNDS.md) describes the masks and individual presets. Use a local vault image in the background picker. The optional Hallym emblem is supplied locally by the user. It will be embedded in exports if enabled. This project has no implied affiliation with a school or Google.

## Where your changes go

Display adjustments are saved with the plugin settings in the vault. Matching uses the note path and the affected slide or figure. Changed or unmatched edits can be held for review. Renaming a note, changing the content of an edited page, or repaginating can detach edits. The plugin never writes those adjustments to the Markdown note.

An optional per-vault IndexedDB cache contains rendered content, including text. It stores the most recent render per note, up to 25 notes and an estimated 80 MiB, and skips entries above 40 MiB. Disable the cache or clear it in Playback. Clearing it keeps display edits. Notes with changed sections are parsed again and can reuse unchanged section measurements. Changing typography invalidates measurements.

## Exports

- **HTML** writes a standalone `.slides.html` next to the note. An existing export with that name is replaced. The offline presentation includes navigation, search, reading, zoom and applied edits. Authoring controls stay in Obsidian.
- **MP4** uses the host H.264 encoder for silent 1920 × 1080 video at 30 fps. Turn on **Automatic component motion** for timed reveals in any of the four presets. The default keeps the page transitions without the extra reveals. Encoder availability depends on the desktop installation. The export does not capture the pointer or notes from other tabs.

## Development

Use Node.js 24, npm and a locally installed Chrome or Edge. Set `ACHMAGE_BROWSER` to the browser executable if needed.

```sh
npm ci
npm run acceptance:all
npm run acceptance:matrix
npm run lint
npm run scorecard:preflight
npm run build
```

The deployed files are `main.js`, `manifest.json` and `styles.css`. Preserve the `THIRD_PARTY_NOTICES.md` and the `licenses/MPL-2.0.txt` with redistributed builds. The repository keeps the 1.x engine as a regression fixture. Production previews and export use the asynchronous measured renderer in `src/v2`.

## License

[MIT](LICENSE). See [third-party notices for 2.0.0](https://github.com/laguna821/achmage-slides-ultra/blob/9bb5f2a928620dfbc1fcbc6ca7481c3fc4eb891a/THIRD_PARTY_NOTICES.md) for the bundled libraries and fonts.
