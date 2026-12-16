// Pin the block compositor for its geometry and attribution contracts.
// The document compositor runs in acceptance-reader51 and the default browser matrix.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";
import { harness } from "./acceptance-v5-view.mjs";

async function loadModule(entry) {
  const { outputFiles } = await build({
    entryPoints: [entry], platform: "node", format: "esm", write: false, bundle: true,
  });
  return import("data:text/javascript;base64," + Buffer.from(outputFiles[0].contents).toString("base64"));
}

const { sectionCosts } = await loadModule("src/v4/pagination.ts");
const firstBreak = readWithNext => {
  const blocks = [3, 3, 5].map((lines, i) => ({
    kind: "flow", html: "<p>" + lines + "</p>", readWithNext: i === 1 ? readWithNext : undefined,
  }));
  return sectionCosts(blocks, new Map(), html => Number(html[3]) * 100, { width: 100, height: 148, base: 10 })[0].end;
};
assert.equal(firstBreak(0), 2);
assert.equal(firstBreak(3), 1, "Keep the second statement with its following condition when the pair fits");

const works = [
  "동관의 예산은 30억 원이고 서관의 예산은 20억 원이다.",
  "| 구역 | 예산 |\n|---|---|\n| 동관 | 30억 원 |\n| 서관 | 20억 원 |",
  "특히 보수 작업에서 차이가 났다.",
  "예전에는 창문만 바꿨지만 이번에는 문턱도 바꿨다.",
  "작업자는 남은 유리를 걷어 내고 빈자리를 채웠다.",
];
const notes = [
  "The water ran under the footbridge in the morning.",
  "A guard marked the shoreline with a piece of chalk.",
  "The team then waited for the shadow to fall.",
  "A drawing helped compare the tide against the previous level.",
  "Who will read the notebook at the next crossing?",
  "One of the porters had sketched a map of the estuary. Thick hatching marked a group of rocks.",
  "At low tide we could still see traces of a wall.",
  "Three boats were moored to a post near the mouth of the river.",
];
const archive = [
  "강물은 새벽부터 교각 아래를 천천히 흘렀다. 잔물결이 일 때마다 그림자의 끝이 흔들렸다.",
  "안내인은 분필로 물이 닿았던 자리를 표시했다.",
  "우리는 그늘이 충분히 길어질 때까지 다리 밑에서 기다렸다.",
  "그림에 색을 칠하고 나서 전날 적어 둔 높이와 비교했다.",
  "다음에 이 다리를 지날 사람도 그 표시를 알아볼까?",
  "하구의 지도를 그린 선원은 바위가 놓인 자리에 빗금을 그었다. 지도 끝에는 자기 이름을 작게 적었다.",
  "썰물 때에는 무너진 담의 흔적이 보였다.",
  "강가에 묶어 둔 배는 밀물이 들 때마다 나란히 움직였다.",
];
const observations = [notes, archive].flatMap((parts, index) =>
  [4, 5, 6, 8].flatMap(n => ["A", "B", "C"].map((id, j) =>
    ["## " + (index ? "강변" : "Riverside") + " " + n + id,
      ...parts.slice(0, n).map((p, k) => (k === j ? "**" + p + "**" : p))].join("\n\n"))));

async function exercise(root, candidate) {
  const { browser, page, errors, requests } = await harness(root);
  try {
    if (candidate) {
      const bundle = await build({
        entryPoints: ["src/v6/surface.ts"], format: "iife", globalName: "surfaceProbe", write: false, bundle: true,
      });
      await page.addScriptTag({ content: bundle.outputFiles[0].text });
      const footprint = await page.evaluate(() => {
        const region = document.body.appendChild(document.createElement("div"));
        region.className = "v4-source";
        region.style.cssText = "position:fixed;display:flex;left:0;top:0;width:200px;height:100px";
        const image = '<img class="asu-media" data-native-width="80" data-native-height="40" style="object-fit:contain;width:100px;height:100px;box-sizing:border-box;padding:10px">';
        region.innerHTML = '<div class="v4-cell">' + image +
          '<figure style="position:absolute;left:0;top:0;margin:0"><svg width="100" height="100"><rect width="40" height="20" x="20" y="40"/></svg></figure></div>' +
          '<div class="v4-cell"><div style="opacity:0">' + image + "<p>hidden</p></div></div>";
        const measured = surfaceProbe.measureSurface(region);
        region.remove();
        return measured;
      });
      assert.equal(footprint.graphics, .04);
      assert.equal(footprint.media, .16, "Count only the fitted 80 by 40 pixels of visible content");
      assert.equal(footprint.occupied, .16, "A mark overlay must not inflate the union");
      assert.equal(footprint.imbalance, .16);
      assert.deepEqual(footprint.tracks.map(t => [t.occupied, t.vertical, t.horizontal]), [[.32, .3, .1], [0, 1, 1]]);
    }
    const result = await page.evaluate(async ({ observations, works, candidate }) => {
      const run = (md, settings = {}) => compose(md, {}, {
        ...defaults, layoutEngine: "blocks", motion: "reduce", cacheLayouts: false, density: "dense", ...settings,
      }, {}, { editable: true, livePreview: true, sourcePath: "River.md" });
      const report = await run(observations.join("\n\n"));
      const frame = document.body.appendChild(document.createElement("iframe"));
      frame.style.cssText = "width:1920px;height:1080px;border:0";
      const doc = frame.contentDocument;
      doc.documentElement.lang = "ko";
      doc.head.innerHTML = "<style>body{margin:0}" + report.preview.css + "</style>";
      doc.body.innerHTML = report.preview.pages.map(p => p.html).join("");
      await Promise.all([...doc.fonts].map(f => f.load()));
      await doc.fonts.ready;
      const reading = [...doc.querySelectorAll(".sheet .area")].map((area, i) => {
        const b = area.getBoundingClientRect();
        const cells = [...area.querySelectorAll(".v4-cell")];
        const shape = cells.map(el => Math.round(6 * el.getBoundingClientRect().width / b.width)).join("-");
        const bounds = [...area.querySelectorAll("p,li,h2,h3,td,th,figure,.v4-cell")];
        const overflow = bounds.some(el => {
          const r = el.getBoundingClientRect();
          return r.left < b.left - 1 || r.right > b.right + 1 || r.top < b.top - 1 ||
            r.bottom > b.bottom + 1 || el.scrollWidth > el.clientWidth + 1 || el.scrollHeight > el.clientHeight + 2;
        });
        const body = [...area.querySelectorAll("p,li")];
        const minimum = Math.min(...body.map(el => parseFloat(doc.defaultView.getComputedStyle(el).fontSize)));
        // A union of rasterised text rectangles is independent of the layout engine.
        const w = 640, h = 360, bits = new Uint8Array(w * h);
        const walker = doc.createTreeWalker(area, NodeFilter.SHOW_TEXT);
        const range = doc.createRange();
        for (let node = walker.nextNode(); node; node = walker.nextNode()) {
          if (!node.textContent.trim()) continue;
          range.selectNodeContents(node);
          for (const r of range.getClientRects()) {
            const x = Math.max(0, Math.round((r.left - b.left) * w / b.width));
            const z = Math.min(w, Math.round((r.right - b.left) * w / b.width));
            const y = Math.max(0, Math.round((r.top - b.top) * h / b.height));
            const end = Math.min(h, Math.round((r.bottom - b.top) * h / b.height));
            for (let j = y; j < end; j++) bits.fill(1, w * j + x, w * j + z);
          }
        }
        const ink = bits.reduce((n, x) => n + x, 0) / bits.length;
        // Inspect every column of the same raster, including the empty
        // margins. A large contiguous void costs more than tight leading.
        let longest = 0;
        for (let x = 0; x < w; x++) {
          let gap = 0, peak = 0;
          for (let y = 0; y < h; y++) {
            gap = bits[w * y + x] ? 0 : gap + 1;
            if (gap > peak) peak = gap;
          }
          longest += peak;
        }
        const blank = longest / bits.length;
        const plan = report.plans[i], decision = plan.decision;
        return { shape, ink, blank, overflow, minimum, actual: area.textContent.replace(/\s+/gu, ""),
          grammar: decision.grammar, trials: decision.measured, proposed: decision.considered,
          occupancy: plan.resolved.occupancy };
      });
      frame.remove();
      const md = ["## 공사", ...works].join("\n\n");
      const packed = await run(md);
      const html = d => new DOMParser().parseFromString(d.preview.pages.map(p => p.html).join(""), "text/html");
      const source = html(packed);
      const results = {
        reading, pages: packed.slideCount, packed: source.querySelectorAll(".area figure[data-auto]").length,
        tables: source.querySelectorAll(".area table").length, text: source.body.textContent,
        anchors: packed.plans.flatMap(p => p.sourceIds),
        orphan: packed.editorEntries.some(e => !source.querySelector('[data-figure="' + e.key + '"]')),
      };
      if (!candidate) return results;
      const fixed = await run(md, { typographyMode: "fixed" });
      const key = html(fixed).querySelector("figure[data-auto]").dataset.figure;
      const tableKey = html(fixed).querySelector("table[data-figure]").dataset.figure;
      const hidden = await run(md, { figureEdits: { "River.md": { [tableKey]: { hidden: true } } } });
      const revision = "## 1. 비교\n\n" + works[0] +
        "\n\n## 2. 정정\n\n1절의 동관 예산 30억 원은 오류다. 동관의 확정 예산은 22억 원이다.";
      const corrected = await run(revision);
      const original = html(corrected).querySelector(".area");
      const underHeading = await run(revision.replace(works[0], "### 최초 보고\n\n" + works[0] + "\n\n문턱을 교체할 계획이 있었다."));
      const cell = [...html(underHeading).querySelectorAll("p")].find(p => p.textContent === works[0]);
      const neutral = cell && !cell.closest(".v5-lead,.v5-anchor,.claim,.lead,.v4-poster,.hero,[data-focal]");
      const routes = ["## 작업 순서", "접수 → 확인 → 발급", "문서 보관 → 창고 이관 → 폐기",
        "|Zone|Material|\n|---|---|\n|North|Stone|\n|East|Steel|"].join("\n\n");
      const visible = await run(routes);
      const first = html(visible).querySelector("figure[data-auto]").dataset.figure;
      const redirected = await run(routes, { figureEdits: { "River.md": { [first]: { hidden: true } } } });
      const second = html(redirected).querySelector("figure[data-auto]").dataset.figure;
      const restored = await run(routes, { figureEdits: { "River.md": { [first]: { hidden: false } } } });
      const restoredKey = html(restored).querySelector("figure[data-auto]").dataset.figure;
      const ledger = {
        entries: redirected.editorEntries.map(e => [e.key, e.hidden, e.page]),
        first, second, held: redirected.heldKeys, restored: restoredKey,
        hiddenDrawn: !!html(redirected).querySelector('figure[data-figure="' + first + '"]'),
      };
      const long = ["## " + "Reading at the saltwater estuary and the river mouth ".repeat(24),
        "The sand from the far shore rests on a dry ridge at noon.".repeat(2),
        "At sunset we wrote the exact time of high tide on a marker, then drew a sketch of the shoreline.".repeat(2)];
      const fallback = await run(long.join("\n\n"));
      const fallbackText = html(fallback).body.textContent.replace(/\s+/gu, "");
      const afterFailure = { decision: fallback.plans[0].decision,
        kept: long.every(p => fallbackText.includes(p.replace(/[#\s]/gu, ""))) };
      const edited = await run(md, { figureEdits: { "River.md": { [key]: { labels: ["남쪽", "북쪽"] } } } });
      const mark = html(edited).querySelector('figure[data-figure="' + key + '"]');
      const manual = await run(["## 장소", "산책한 경로를 그림으로 남겼다.",
        "~~~mermaid\nflowchart LR\nA[Shore] --> B[Hill] --> C[Forest]\n~~~", works[1]].join("\n\n"));
      const question = "## 절차\n\n서류를 전달하기 전에 확인한다.\n\n접수 → 확인 → 반려?";
      const draft = await run(question);
      const offered = draft.plans.find(p => p.proposals?.length);
      const approved = await run(question, { groupPreferences: { "River.md": {
        [offered.groupId]: { approved: [offered.proposals[0].key] },
      } } });
      return { ...results, edited: mark?.textContent, held: edited.heldKeys, manual: html(manual).body.textContent,
        hidden: hidden.heldKeys, neutral, ledger, afterFailure,
        correction: original.textContent.includes(works[0]) && !original.querySelector(".lead,.hero,.v4-poster,[data-focal],figure"),
        requested: html(approved).querySelectorAll("figure[data-auto]").length,
        suggested: html(draft).querySelectorAll("figure[data-auto]").length,
        floor: Math.max(16, Math.ceil(defaults.baseFontSize * .85)) };
    }, { observations, works, candidate });
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    const reading = result.reading;
    assert.equal(reading.length, observations.length);
    assert.deepEqual(reading.map(r => r.actual), observations.map(md => md.replace(/[#*\s]/gu, "")));
    assert.ok(reading.every(r => !r.overflow && r.proposed <= 64 && r.trials <= 8));
    const repeats = reading.filter((r, i) => i && r.shape === reading[i - 1].shape).length;
    const deficit = reading.reduce((n, r) => n + Math.max(0, .20 - r.ink), 0) / reading.length;
    const occupied = reading.reduce((n, r) => n + r.ink, 0) / reading.length;
    const blank = reading.reduce((n, r) => n + r.blank, 0) / reading.length;
    console.log(candidate ? "Candidate" : "5.0.1", { pages: result.pages, observed: reading.length,
      occupied, deficit, blank, repeats, maxTrials: Math.max(...reading.map(r => r.trials)) });
    return { ...result, deficit, blank, repeats };
  } finally {
    await browser.close();
  }
}

const root = resolve(process.env.ASU_LAYOUT_BASE ?? "build/v6/base");
const base = existsSync(root + "/src/v2/layout.ts") ? await exercise(root, false) : undefined;
const actual = await exercise(process.cwd(), true);
assert.equal(actual.pages, 1, "A redundant comparison must yield before splitting its original table and paragraphs");
assert.equal(actual.packed, 0);
assert.ok(actual.correction, "A corrected statement stays readable without hero emphasis");
assert.deepEqual(actual.hidden, [], "A hidden chart edit stays attached to its table");
const { first, second, entries, hiddenDrawn, restored, held } = actual.ledger;
assert.notEqual(first, second);
assert.deepEqual(entries, [[first, true, 0], [second, false, 0]], "Keep a hidden choice with its visible sibling exactly once");
assert.deepEqual(held, []);
assert.ok(!hiddenDrawn);
assert.equal(restored, first);
assert.ok(actual.neutral, "A subheading must not turn a corrected phrase into a lead");
assert.ok(actual.afterFailure.kept);
const rejected = actual.afterFailure.decision;
assert.ok(rejected.rejected.length >= 7 && rejected.measured >= rejected.rejected.length &&
  rejected.measured <= 8 && rejected.considered <= 64 && rejected.considered >= rejected.measured,
  "Keep rejected trials when falling back to the original source " + JSON.stringify(rejected));
assert.equal(actual.tables, 1);
assert.equal(new Set(actual.anchors).size, 5);
assert.equal(actual.orphan, false);
for (const line of works.filter(x => !x.includes("|"))) assert.ok(actual.text.includes(line));
assert.match(actual.edited, /남쪽/);
assert.match(actual.edited, /북쪽/);
assert.deepEqual(actual.held, []);
assert.match(actual.manual, /Shore[\s\S]*Hill[\s\S]*Forest/);
assert.equal(actual.suggested, 0);
assert.equal(actual.requested, 1);
assert.ok(actual.reading.every(r => r.minimum >= actual.floor && r.trials >= 2));
assert.ok(actual.reading.every(r => Math.abs(r.occupancy.occupied - r.ink) < .01));
assert.ok(actual.reading.every(r => r.occupancy.hierarchy > 1 && r.occupancy.tracks.length >= 2));
if (base) {
  assert.ok(base.blank > 0 && actual.blank <= .85 * base.blank, "Reduce mean longest continuous blank run by at least 15%");
  assert.ok(base.deficit > 0 && actual.deficit <= .85 * base.deficit, "Reduce mean shortfall below 20% by at least 15%");
  assert.ok(base.repeats > 0 && actual.repeats <= .85 * base.repeats, "Reduce consecutive matching track widths by at least 15%");
} else {
  assert.ok(!process.argv.includes("--compare"), "5.0.1 comparison root required");
  console.log("5.0.1 unavailable, skipping relative comparison");
}

// The alternate frame wins its preliminary score but fails after the
// final sheet classes are applied. Keep the previously committed layout.
const { settle } = await loadModule("src/v3/fit.ts");
const page = {
  html: '<article data-frame="columns"></article>',
  plan: {
    decision: { rule: "", rejected: [] },
    sequence: { schema: "", role: "metric", reason: "comparison", alternatives:
      [{ frame: "columns", score: 10, min: 16, ink: 200 }, { frame: "span", score: 20, min: 16, ink: 245 }] },
  },
};
settle([page], () => false);
assert.match(page.html, /data-frame="columns"/, "A failed final bounds check must preserve the safe frame");
assert.equal(page.plan.sequence.selected, "columns");
settle([page], () => true);
assert.match(page.html, /data-frame="span"/);
assert.equal(page.plan.sequence.selected, "span");
