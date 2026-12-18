// Pin the block compositor for its geometry and attribution contracts.
// The document compositor runs in acceptance-reader51 and the default browser matrix.
import { installBrowserStyles } from "./browser-styles.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const bundle = await build({
  stdin: {
    contents: `import { compose } from './src/v2/render';
    import {DEFAULT_SETTINGS as defaults} from "./src/settingsDefaults";
    import { clearLayoutCache } from './src/v2/cache';
    import {parseNote} from './src/v2/source';
    import {echoed,representation,documentEvidence} from './src/v3/representation';import {settle} from './src/v3/fit'; Object.assign(window,{echoed,representation,documentEvidence,settle,parseNote,defaults,compose,clearLayoutCache});`,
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

const dir = "build/r43/current";
mkdirSync(dir, { recursive: true });
try {
  const proofs = await page.evaluate(async (md) => {
    const parsed = async (doc) =>
      documentEvidence(await parseNote(doc, {}, defaults)).flat();
    const counts = async (doc) =>
      (await parsed(doc)).filter((x) => x.budget).length;
    const key = "| H01 | 선착장 집수면 | 260 | 130 | 130 |";
    const changes = [
      md.replace(key, key + "\n" + key),
      md.replace(key, key.replace("집수면", "시범면")),
      md.replace("260백만원", "260천원"),
      md.replace("05  선착장 집수면", "05  변경된 명칭"),
      md
        .replace("05  선착장 집수면", "05  선착장 집수면")
        .replace("솔개포에서", "2034년 솔개포에서")
        .replace("집행액은 기관별", "2032년 집행액은 기관별"),
      md.replace(key, key.replace("260", "291")),
      md.replace("H01 | 해온 물길연구원", "H01 | 새 기관"),
    ];
    const distinct = [];
    for (const doc of [md, ...changes]) distinct.push(await counts(doc));
    const infer = (s, next) =>
      representation(
        { kind: "flow", html: "<p>" + s + "</p>" },
        next,
        {},
        true,
        true,
      ).mode;
    const axis = {
      purpose: "benchmark",
      unit: "톤",
      values: [31, 20, 15],
      indices: [0, 1, 2],
      focus: 1,
    };
    const prose = [
      "기준 31톤이고 관측 20톤이다.",
      "기준 31톤이고 관측 20톤수이다.",
      "기준 31톤이고 관측 21톤이다.",
      "기준 31톤이고 관측 20톤일까?",
    ].map((s) => echoed(axis, [s]));
    const fenced = {
      kind: "code",
      lang: "mermaid",
      text: "flowchart LR\nA[집수] --> B[저장] --> C[공개]",
    };
    const flow = "집수 → 저장 → 공개";
    const modes = [
      infer(flow),
      infer(flow, fenced),
      infer(flow + "할까"),
      representation(fenced, undefined, {}, true, true).mode,
    ];
    const samples = [
      "기준값은 31톤이고 관측값은 20톤이다.",
      "기준값은 31톤이고 관측값은 20일이다.",
      "기준값은 31톤이고 관측값은 20톤일까?",
      "기준값은 31톤이고 관측값은 20톤이다.",
    ];
    const measures = [];
    for (const [i, statement] of samples.entries()) {
      const src =
        "## 소형 보고서\n\n현장 유입량을 확인한다.\n\n" +
        statement +
        "\n\n|사업|기준값|관측값|목표|\n|---|---|---|---|\n|바위|31톤|20톤|15톤|";
      const trial = await compose(
        src,
        {},
        { ...defaults, layoutEngine: "blocks", autoChart: i !== 3 },
        {},
        { title: "보조 자료" },
      );
      if (i === 0 && !trial.plans.some((p) => p.sequence))
        console.warn(JSON.stringify(trial.plans.map((p) => p.decision)));
      measures.push(trial.plans.some((p) => p.sequence?.role === "metric"));
    }
    const cache = { getName: () => "semantic-review-43" };
    await clearLayoutCache(cache);
    const run = (src, use = true) =>
      compose(
        src,
        use ? cache : {},
        { ...defaults, layoutEngine: "blocks", density: "dense" },
        {},
        { sourcePath: "review.md", title: "가상 실증" },
      );
    const previous = await run(md),
      hit = await run(md),
      part = await run(changes[5]),
      fresh = await run(changes[5], false);
    // Keep the report, table, caption and heading fixed. Change only the
    // topology of this one diagram, then only a distant ledger entry.
    const start = md.indexOf("flowchart TD", md.indexOf("## 06  옥상 저류판"));
    const end = md.indexOf("~~~", start);
    if (start < 0 || end < 0 || !md.slice(start, end).includes("여과 적합"))
      throw Error("Missing decision fixture");
    const reroute = (diagram) =>
      run(md.slice(0, start) + diagram + "\n" + md.slice(end), false);
    function inspect(deck) {
      const sheets = new DOMParser()
        .parseFromString(deck.html, "text/html")
        .querySelectorAll("section.sheet");
      const index = deck.plans.findIndex(
        (p, i) =>
          p.sequence &&
          sheets[i].closest(".slide").dataset.title.includes("옥상 저류판"),
      );
      if (index === -1) throw Error("Project sheet missing");
      const { sequence, representation } = deck.plans[index];
      const frame = sheets[index].querySelector(".dossier")?.dataset.frame;
      if (!frame || frame !== sequence.selected)
        throw Error("Selected composition differs from actual slide");
      return [sequence.role, frame, representation.references.length];
    }
    const contrast = [
      inspect(previous),
      inspect(await reroute("flowchart LR\n A[저류] --> B[여과] --> C[관수]")),
      inspect(
        await reroute(
          "sequenceDiagram\n participant A as 저류조\n participant B as 정원\n A->>B: 여과\n B-->>A: 관수",
        ),
      ),
      inspect(
        await run(
          md.replace(
            "| H02 | 옥상 저류판 | 280 | 150 | 130 |",
            "| H02 | 옥상 저류판 | 280 | 159 | 130 |",
          ),
          false,
        ),
      ),
    ];
    const nonLocal = previous.plans.filter(({ sequence: s }) => {
      if (!s) return false;
      const chosen = s.alternatives.find((item) => item.frame === s.selected);
      return s.alternatives.some((item) => item.score > chosen.score);
    }).length;
    function signature(deck) {
      return JSON.stringify([
        deck.plans,
        deck.pageKeys,
        Array.from(
          new DOMParser()
            .parseFromString(deck.html, "text/html")
            .querySelectorAll(".sheet .area"),
          (e) => e.outerHTML,
        ),
      ]);
    }
    const test = Array.from({ length: 3 }, (_, i) => ({
      html: '<article data-frame="left">',
      plan: {
        decision: {},
        sequence: {
          schema: "year",
          role: "annual",
          reason: "",
          alternatives: [
            { frame: "left", score: i === 1 ? 80 : 100, axis: 0, ink: 30 },
            { frame: "right", score: i === 1 ? 110 : 90, axis: 120, ink: 29 },
          ],
        },
      },
    }));
    settle(test);
    return {
      contrast,
      nonLocal,
      prose,
      measures,
      modes,
      distinct,
      hit: hit.layoutStats.storage,
      partial: part.layoutStats,
      identical: signature(part) === signature(fresh),
      warm: signature(hit) === signature(previous),
      dp: test.map((t) => t.plan.sequence.selected),
      changed: part.plans.filter(
        (p) => p.representation.references.length === 2,
      ).length,
    };
  }, fixture);
  console.log(proofs);
  assert.deepEqual(proofs.distinct, [22, 21, 21, 21, 21, 21, 21, 21]);
  assert.deepEqual(proofs.measures, [true, false, false, false]);
  assert.deepEqual(proofs.prose, [true, false, false, false]);
  assert.deepEqual(proofs.modes, ["paired", "text", "text", "visual"]);
  assert.deepEqual(proofs.dp, ["right", "right", "right"]);
  assert.deepEqual(
    proofs.contrast.map(([role, , refs]) => [role, refs]),
    [["decision", 2], ["chain", 2], ["dialogue", 2], ["decision", 0]],
  );
  assert.equal(new Set(proofs.contrast.slice(0, 3).map((item) => item[1])).size, 3);
  assert.ok(proofs.nonLocal > 0, "Sequence planning must affect the full report");
  assert.ok(
    proofs.hit === "hit" &&
      proofs.warm &&
      proofs.identical &&
      proofs.partial.measured === 2 &&
      proofs.partial.reused === 33 &&
      proofs.changed === 21,
  );
  const results = [];
  for (const theme of ["signature", "hallym", "spectrum", "bloom"])
    for (const density of ["dense", "adaptive", "sparse"]) {
      const data = await page.evaluate(
        async ({ md, theme, density }) => {
          const deck = await compose(
            md,
            {},
            { ...defaults, layoutEngine: "blocks", density, defaultTheme: theme },
            {},
            { title: "해온권 2032", sourcePath: "haeon-2032.md" },
          );
          const parsed = new DOMParser().parseFromString(
            deck.html,
            "text/html",
          );
          const sheets = [...parsed.querySelectorAll("section.sheet")];
          const pages = deck.plans.map((p, i) => {
            const seq = p.sequence,
              el = sheets[i],
              chosen = seq?.alternatives.find((s) => s.frame === seq.selected);
            if (
              seq &&
              chosen?.frame !== el.querySelector(".dossier")?.dataset.frame
            )
              throw Error("wrong variant");
            return {
              section: Number(el.dataset.section),
              title: el.closest(".slide").dataset.title,
              grammar: p.decision.grammar,
              rule: p.decision.rule,
              proof: p.representation,
              chosen,
              choices: seq?.alternatives.length,
              transition: seq?.transition,
              role: seq?.role,
              rowRange: p.rowRange,
            };
          });
          const ledger = new Map();
          for (const r of parsed.querySelectorAll(".area tbody tr")) {
            const a = ledger.get(r.dataset.row) || [];
            a.push([
              Number(r.closest("table").dataset.panel),
              Array.from(r.cells, (c) => c.textContent.trim()),
            ]);
            ledger.set(r.dataset.row, a);
          }
          const rows = [...ledger.values()].map((a) =>
            a
              .sort((x, y) => x[0] - y[0])
              .flatMap(([i, r]) => (i ? r.slice(1) : r)),
          );
          const cells = [...parsed.querySelectorAll(".sampling span")];
          const sample = [
            ...parsed.querySelectorAll(".sampling span[data-vr]"),
          ].every(
            (m) =>
              ledger.get(m.dataset.vr)?.[0][1][m.dataset.vc] === m.textContent,
          );
          return {
            html: deck.html,
            pages,
            rows,
            sample,
            cells: cells.length,
            amounts: parsed.querySelectorAll(".account-line").length,
            nested: parsed.querySelectorAll(".registry li").length,
          };
        },
        { md: fixture, theme, density },
      );
      const expected = fixture
        .split("\n")
        .filter(
          (line, i, lines) =>
            line.startsWith("|") &&
            lines[i - 1]?.startsWith("|") &&
            !/^\|[\s:|-]+$/.test(line),
        )
        .map((l) =>
          l
            .slice(1, -1)
            .split("|")
            .map((x) => x.trim()),
        );
      assert.deepEqual(data.rows, expected);
      const winners = data.pages.filter((p) => p.chosen);
      const frames = [...new Set(winners.map((p) => p.chosen.frame))];
      const stats = {
        theme,
        density,
        pages: data.pages.length,
        projects: winners.length,
        linked: winners.filter((p) => p.proof.references.length === 2).length,
        frames,
        cells: data.cells,
        amounts: data.amounts,
        nested: data.nested,
        minimum: winners.length
          ? Math.min(...winners.map((p) => p.chosen.min))
          : null,
      };
      console.log(JSON.stringify(stats));
      results.push(stats);
      assert.ok(
        data.sample &&
          winners.every((p) => p.chosen.min >= 16 && p.choices <= 8),
      );
      if (density === "dense")
        assert.ok(
          winners.length === 22 && frames.length >= 3 && stats.linked === 22,
        );
      if (density === "adaptive")
        assert.ok(winners.length > 4 && winners.length < 22);
      if (density === "sparse") assert.ok(!winners.length);
      else
        assert.ok(
          data.nested === 22 && data.amounts === 25 && data.cells >= 240,
        );
      const fn = dir + "/" + theme + "-" + density;
      writeFileSync(fn + ".html", data.html);
      writeFileSync(fn + ".json", JSON.stringify(data.pages));
    }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  writeFileSync(
    dir + "/audit.json",
    JSON.stringify({ proofs, results }, null, 2),
  );
} finally {
  await browser.close();
}
