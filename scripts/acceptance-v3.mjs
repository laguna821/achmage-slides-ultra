import { installBrowserStyles } from "./browser-styles.mjs";
import { checkRoutes } from "./acceptance-routes.mjs";
import { checkComposition } from "./acceptance-composition.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";

const bundle = await build({
  stdin: {
    contents: `import { legacyArea } from './src/v3/routes';
    import { compose } from './src/v2/render';
    import { migrate, setScene, choosePreset, sceneDefaults, DEFAULT_SETTINGS as defaults } from './src/settingsDefaults';
    import { TYPOGRAPHIC_SCALES as scales } from './src/settings';
    import { validateEdit } from './src/v2/edits';
    import { inferDiagram } from './src/v2/atlas';
    import { auditVideoDeckArtifact, normalizeVideoDeckArtifact } from './src/video/videoArtifact';
    import { VideoFrameCompositor } from './src/video/videoCompositor';
    import { createVideoTimeline,sampleVideoTimeline } from './src/video/videoTimeline';
    import { encodeVideoToPartialFile } from './src/video/videoEncoder';
    import { clearLayoutCache } from './src/v2/cache';
    import {parseNote} from './src/v2/source';
    Object.assign(window,{legacyArea,parseNote,auditVideoDeckArtifact,clearLayoutCache,setScene,choosePreset,sceneDefaults,compose,validateEdit,inferDiagram,migrate,defaults,scales,normalizeVideoDeckArtifact,VideoFrameCompositor,createVideoTimeline,sampleVideoTimeline,encodeVideoToPartialFile});`,
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "host",
      setup(b) {
        b.onResolve({ filter: /^node:crypto$/ }, () => ({
          path: "crypto",
          namespace: "mock",
        }));
        b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
          contents:
            'export function createHash(){throw Error("node-only hash")}',
        }));
        b.onResolve({ filter: /^obsidian$/ }, () => ({
          path: "host",
          namespace: "test",
        }));
        b.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents:
            'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export const requestUrl=()=>{throw Error("remote request")};',
        }));
      },
    },
  ],
  bundle: true,
  loader: { ".webp": "dataurl" },
  write: false,
  platform: "browser",
  target: "es2022",
  minify: true,
});
const executablePath = [
  process.env.ACHMAGE_BROWSER,
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((x) => x && existsSync(x));
const browser = await chromium.launch({ executablePath, headless: true });

const errors = [],
  requests = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => errors.push(e.message));
await page.route("https://local.invalid/", (r) =>
  r.fulfill({
    contentType: "text/html",
    body: "<!doctype html><html><body></body></html>",
  }),
);
await page.goto("https://local.invalid/");
await page.evaluate(() => {
  Object.defineProperty(Document.prototype, "win", {
    get() {
      return this.defaultView;
    },
  });
  window.activeDocument = document;
  window.createEl = (tag) => document.createElement(tag);
  window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
});
await page.route(/^https?:/, (route) => {
  requests.push(route.request().url());
  return route.abort();
});
await installBrowserStyles(page);
await page.addScriptTag({ content: bundle.outputFiles[0].text });

const fixture = readFileSync("examples/haeon-2032.md", "utf8").replace(
  /\r\n/g,
  "\n",
);
const output = "build/v3";
mkdirSync(output, { recursive: true });
const digest = async (input) =>
  page.evaluate(async ({ md, settings }) => {
    let start = performance.now(),
      progress = [];
    const deck = await compose(
      md,
      {},
      // The shape assertions below name the block compositor’s layouts.
      { ...defaults, layoutEngine: "blocks", ...settings },
      {},
      {
        title: "해온권 2032",
        sourcePath: "haeon-2032.md",
        onPartial: (_, s) => progress.push(s),
      },
    );
    const ms = Math.round(performance.now() - start);
    const d = new DOMParser().parseFromString(deck.html, "text/html");
    const ledger = new Map();
    for (const tr of d.querySelectorAll(".area table tbody tr")) {
      const id = tr.dataset.row;
      const entries = ledger.get(id) ?? [];
      entries.push([
        Number(tr.closest("table").dataset.panel),
        Array.from(tr.cells, (c) => c.textContent.trim()),
      ]);
      ledger.set(id, entries);
    }
    const rows = [...ledger].map(([id, panels]) => [
      id,
      ...panels
        .sort(([a], [b]) => a - b)
        .flatMap(([p, r]) => r.slice(p ? 1 : 0)),
    ]);
    const expected = md
      .split("\n")
      .filter(
        (line, i, lines) =>
          line.startsWith("|") &&
          i &&
          lines[i - 1].startsWith("|") &&
          !/^\|[\s:|-]+$/.test(line),
      )
      .map((line) =>
        line
          .slice(1, -1)
          .split("|")
          .map((cell) => cell.trim()),
      );
    const mismatches = rows
      .filter(
        (r, i) => JSON.stringify(r.slice(1)) !== JSON.stringify(expected[i]),
      )
      .map((r) => r[0]);
    const structure = Array.from(d.querySelectorAll(".sheet .area"), (a) =>
      [...a.children].map((c) => [
        c.tagName,
        c.className,
        c.getAttribute("data-grammar"),
        c.textContent,
      ]),
    );
    const hash = Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          new TextEncoder().encode(
            JSON.stringify([structure, deck.plans, deck.pageKeys]),
          ),
        ),
      ),
      (b) => b.toString(16).padStart(2, "0"),
    ).join("");
    const headings = Array.from(d.querySelectorAll(".area")).filter(
      (a) =>
        a.children.length === 1 &&
        a.firstElementChild.matches("h3,h4,h5,h6,.headline"),
    ).length;
    const shapes = [...new Set(deck.plans?.map((p) => p?.decision.grammar))];
    const projects = Array.from(
      d.querySelectorAll(".cluster li,.branch-list>div"),
      (el) => el.textContent.trim().slice(0, 3),
    );
    const figs = d.querySelectorAll(".diagram").length;
    window.lastDeck = deck.html;
    return {
      ms,
      slides: deck.slideCount,
      sourceRows: expected.length,
      rows: rows.length,
      mismatches: mismatches.slice(0, 5),
      charts: d.querySelectorAll(".area .chart").length,
      figs,
      headings,
      projects,
      shapes,
      progress,
      hash,
    };
  }, input);
try {
  const routes = await checkRoutes(page, output);
  console.log("path exploration", routes);
  const composition = await checkComposition(page);
  console.log("content checks", composition);
  const regression = await page.evaluate(async (md) => {
    const source =
      "---\r\nkey: 1\r\n---\r\n## 점검\r\n\r\n> |사업|결과|\r\n> |---|---|\r\n> |가|나|추가\\|열|\r\n\r\n- 대상\r\n\r\n  ~~~mermaid\r\n  flowchart LR\r\n  A --> B\r\n  ~~~\r\n";
    const groups = await parseNote(source, {}, defaults);
    const blocks = groups.flatMap((g) => g.blocks);
    const ragged =
      "|키|기록|\n|---|---|\n" +
      Array.from(
        { length: 240 },
        (_, i) =>
          "|" + i + "|" + i + "톤|" + (i % 13 === 0 ? "extra" + i + "|" : ""),
      ).join("\n");
    const parsed = await parseNote(ragged, {}, defaults);
    const table = parsed[0].blocks[0];
    const input = await parseNote(md, {}, defaults);
    const branch = input
      .flatMap((g) => g.blocks)
      .find((b) => b.branches?.length === 3);
    const loose = await Promise.all(
      ["\n", "\n\n"].map(
        async (gap) =>
          (
            await parseNote(
              "- **준비**: 계획" + gap + "- **점검**: 실행",
              {},
              defaults,
            )
          )[0].blocks[0],
      ),
    );
    const counter = md
      .split("\n")
      .filter(
        (l) =>
          l.startsWith("- ") &&
          /적합할까|예시일|가설은|재시험을 제안|보장하지 않는다/.test(l),
      );
    const rendered = await compose(
      source,
      {},
      defaults,
      {},
      { editable: true },
    );
    const incomplete = await parseNote(
      "## 기록\n\n~~~mermaid\nflowchart LR\nA -->",
      {},
      defaults,
    );
    const old = {
      settingsVersion: 10,
      baseFontSize: 31,
      slideEdits: { "old.md": { x: {} } },
    };
    const updated = migrate(old);
    const stress =
      "|하천|측정값|\n|---|---|\n" +
      Array.from(
        { length: 1000 },
        (_, i) =>
          "|표본" +
          i +
          "|" +
          (i === 601 ? "깊은물".repeat(1900) : i + "톤") +
          "|",
      ).join("\n");
    const full = await compose(stress, {}, defaults, {}, {});
    const doc = new DOMParser().parseFromString(full.html, "text/html");
    const texts = Array.from(
      doc.querySelectorAll(".area"),
      (a) => a.textContent,
    ).join("");
    const samples = Array.from(
      doc.querySelectorAll(".area tbody tr,.area .record"),
      (el) => {
        const label =
          el.querySelector("td")?.textContent ??
          el.querySelector("p")?.textContent ??
          "";
        const n = Number(label.match(/표본(\d+)/)?.[1]);
        if (!Number.isInteger(n)) return;
        if (
          n !== 601 &&
          el.querySelector("td:last-child")?.textContent !== String(n) + "톤"
        )
          throw Error("changed value " + n);
        return n;
      },
    ).filter((n) => n !== undefined);
    const extra = await compose(ragged, {}, defaults, {}, {});
    return {
      trace: input.every((g) =>
        g.blocks.every(
          (b) =>
            b.node &&
            b.node.source.start < b.node.source.end &&
            b.node.source.end <= md.length,
        ),
      ),
      nested: blocks.map((b) => b.kind),
      table: blocks.find((b) => b.kind === "table")?.rows[0],
      extra: table.rows.filter((r) => r.length === 3).length,
      extraOutput: (extra.html.match(/>extra\d+</g) ?? []).length,
      mapped: source
        .slice(blocks[0].node.source.start, blocks[0].node.source.end)
        .includes("추가"),
      branch: branch?.branches.map((br) => br.children.length),
      loose:
        loose[0].node.role === loose[1].node.role &&
        JSON.stringify(loose[0].items) === JSON.stringify(loose[1].items),
      counter: counter.length,
      errors: [...counter, "수집 → 분석 → 검증해야 할까"].filter((l) =>
        inferDiagram(l.replace(/^- /, "")),
      ).length,
      figure: rendered.editorEntries.length,
      provisional: incomplete[0].semantic.provisional,
      migrated:
        updated.density === "adaptive" &&
        updated.legacyLayout.baseFontSize === 31 &&
        !!updated.slideEdits["old.md"],
      thousand: samples.length === 1000 && samples.every((n, i) => i === n),
      long: (texts.match(/깊은물/g) ?? []).length,
    };
  }, fixture);
  console.log("parser, migration & 1,000-row stress", regression);
  assert.deepEqual(regression, {
    trace: true,
    nested: ["table", "flow", "code"],
    table: ["가", "나", "추가|열"],
    extra: 19,
    extraOutput: 19,
    mapped: true,
    branch: [7, 12, 3],
    loose: true,
    counter: 50,
    errors: 0,
    figure: 1,
    provisional: true,
    migrated: true,
    thousand: true,
    long: 1900,
  });
  const checks = [];
  const themes = ["signature", "hallym", "spectrum", "bloom"];
  const policies = ["adaptive", "dense", "sparse"];
  for (const defaultTheme of themes)
    for (const density of policies) {
      const metrics = await digest({
        md: fixture,
        settings: { defaultTheme, density },
      });
      console.log(
        defaultTheme,
        density,
        metrics.ms,
        metrics.slides,
        metrics.rows,
        metrics.mismatches,
        metrics.headings,
        metrics.projects.length,
        metrics.figs,
        metrics.charts,
      );
      checks.push({ defaultTheme, density, ...metrics });
      assert.equal(metrics.rows, metrics.sourceRows);
      assert.deepEqual(metrics.mismatches, []);
      assert.equal(metrics.headings, 0);
      assert.deepEqual(
        metrics.projects,
        Array.from(
          { length: 22 },
          (_, i) => "H" + String(i + 1).padStart(2, "0"),
        ),
      );
      assert.ok(
        metrics.figs >= 22 &&
          metrics.charts >= 2 &&
          metrics.progress.length > 1,
      );
      writeFileSync(
        output + "/" + defaultTheme + "-" + density + ".html",
        await page.evaluate(() => window.lastDeck),
      );
    }
  for (const theme of new Set(checks.map((c) => c.defaultTheme))) {
    const modes = checks.filter((c) => c.defaultTheme === theme);
    const by = (m) => modes.find((c) => c.density === m);
    const hybrid = by("adaptive");
    assert.ok(
      by("dense").slides < hybrid.slides && hybrid.slides < by("sparse").slides,
    );
    for (const kind of [
      "strip",
      "parallel",
      "rail",
      "checkpoint",
      "ledger",
      "question-set",
      "total-row",
      "chart-context",
    ])
      assert.ok(hybrid.shapes.includes(kind), kind);
    assert.ok(by("dense").shapes.includes("exchange"));
  }
  // Exercise the same full report in the document compositor. Check the
  // source and the authored diagrams separately from legacy shape names.
  for (const density of policies) {
    const doc = await digest({md: fixture, settings: {defaultTheme:"signature",density,layoutEngine:"semantic"}});
    assert.equal(doc.rows,doc.sourceRows);
    assert.deepEqual(doc.mismatches,[]);
    assert.equal(doc.headings,0);
    assert.ok(doc.figs>=22 && doc.charts>=2 && doc.progress.length>1);
  }
  const times = [checks[0].ms];
  for (let i = 1; i < 10; i++) {
    const m = await digest({
      md: fixture,
      settings: { defaultTheme: "signature", density: "adaptive" },
    });
    assert.equal(m.hash, checks[0].hash);
    times.push(m.ms);
  }
  const legacy = await digest({
    md: fixture,
    settings: { layoutEngine: "v2" },
  });
  const layout = await page.evaluate(async () => {
    const vault = { getName: () => "haeon-cache-3" };
    await clearLayoutCache(vault);
    const doc =
      "## 북쪽\n\n- 서쪽\n- 동쪽\n\n## 남쪽\n\n중심 관측소\n\n## 표\n\n|첫열|둘째열|\n|---|---|\n|수질|1000|\n|온도|245|";
    const run = (md, edits = {}) =>
      compose(
        md,
        vault,
        { ...defaults, semanticSelection:"baseline", ...edits },
        {},
        { sourcePath: "test.md", editable: true },
      );
    const one = await run(doc);
    const two = await run(doc);
    const shifted = "## 추가\n\n자료의 출처\n\n" + doc;
    const three = await run(shifted, {
      slideEdits: { "test.md": { [one.pageKeys[0]]: { 1: { accent: true } } } },
    });
    const four = await run(shifted, {
      density: "dense",
      slideEdits: { "test.md": { missing: { 1: { accent: true } } } },
    });
    const duplicate = await run(doc + "\n\n" + doc, {
      slideEdits: { "test.md": { [one.pageKeys[0]]: { 1: { accent: true } } } },
    });
    const pref = await run(doc, {
      groupPreferences: {
        "test.md": {
          [one.plans[0].groupId]: { density: "sparse", pinned: true },
        },
      },
    });
    const presentation={semanticSelection:"combined"};
    const initial=await run(doc,presentation);
    const edited={...presentation,slideEdits:{"test.md":{[initial.pageKeys[0]]:{1:{accent:true}}}}};
    const contextual=await run(shifted,edited);
    const clean=await run(shifted,{...edited,cacheLayouts:false});
    const snapshot=d=>JSON.stringify([d.pageKeys,d.slideReviews?.map(r=>[r?.key,r?.first,r?.end,r?.slices]),d.plans.map(p=>p.resolved?.spans)]);
    if(snapshot(contextual)!==snapshot(clean)||contextual.layoutStats.held||initial.pageKeys[0]!==contextual.pageKeys[1])
      throw Error("Shifted presentation differs from uncached composition or loses the edited anchor");
    window.inspectDeck = pref.html;
    return {
      hit: two.layoutStats.storage,
      reused: three.layoutStats.reused,
      aligned: one.pageKeys[0] === three.pageKeys[1] && !three.layoutStats.held,
      orphan: four.layoutStats.held,
      ambiguous: duplicate.layoutStats.held,
      density: pref.plans[0].decision.density,
    };
  });
  console.log("cache & rebind", layout);
  assert.equal(layout.hit, "hit");
  assert.ok(
    layout.reused === 3 &&
      layout.aligned &&
      layout.orphan === 1 &&
      layout.ambiguous === 1 &&
      layout.density === "sparse",
  );
  const preview = await browser.newPage({
    viewport: { width: 390, height: 844 },
  });
  preview.on("pageerror", (e) => errors.push(e.message));
  await preview.setContent(await page.evaluate(() => window.inspectDeck));
  await preview.locator("#find").evaluate((b) => b.click());
  await preview.locator("#query").fill("2");
  await preview.locator("#query").press("Enter");
  assert.equal(await preview.locator("#index[open]").count(), 0);
  await preview.locator("#prev").evaluate((b) => b.click());
  await preview.locator("#compose-layout").evaluate((b) => b.click());
  assert.ok(
    (await preview.locator("#why-layout").textContent()).includes("px"),
  );
  await preview.locator("#close-layout").click();
  await preview.locator("#read").evaluate((b) => b.click());
  const reading = await preview.evaluate(() => {
    const area = document.querySelector(".area");
    return {
      width: area.clientWidth,
      font: parseFloat(getComputedStyle(area).fontSize),
      columns: getComputedStyle(document.querySelector(".tiles")).flexDirection,
      sticky: getComputedStyle(document.querySelector("td")).position,
    };
  });
  await preview.close();
  assert.ok(
    reading.width <= 390 &&
      reading.font >= 16 &&
      reading.columns === "column" &&
      reading.sticky === "sticky",
  );
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  writeFileSync(
    output + "/audit.json",
    JSON.stringify(
      {
        regression,
        checks,
        times,
        legacy,
        layout,
        reading,
        composition,
        routes,
      },
      null,
      2,
    ),
  );
  console.log(
    "10 identical layouts",
    checks[0].hash,
    times,
    "legacy",
    legacy.ms,
    legacy.slides,
    "reading",
    reading,
  );
} finally {
  await browser.close();
}
