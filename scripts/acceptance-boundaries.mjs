// Pin the block compositor for its geometry and attribution contracts.
// The document compositor runs in acceptance-reader51 and the default browser matrix.
import { installBrowserStyles } from "./browser-styles.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

// Exercise the exported deck. A grid area alone always looks full, even when
// four short rows in a page-height column waste a third of the whole board.
const bundle = await build({
  stdin: {
    contents: `import { compose } from './src/v2/render';
    import { DEFAULT_SETTINGS as defaults } from './src/settingsDefaults';
    import {suffixes} from './src/v4/pagination';
    import {readingPlan} from './src/v4/reading';
    import {expressions} from './src/v4/representation';
    import {FigureBook} from './src/v2/edits';
    Object.assign(window, {compose, defaults, suffixes, readingPlan, expressions, FigureBook});`,
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "host",
      setup(b) {
        b.onResolve({ filter: /^(obsidian|node:crypto)$/ }, ({ path }) => ({
          path,
          namespace: "mock",
        }));
        b.onLoad({ filter: /.*/, namespace: "mock" }, ({ path }) => ({
          contents:
            path === "obsidian"
              ? 'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export const requestUrl=()=>{throw Error("remote request")};'
              : 'export function createHash(){throw Error("node-only hash")}',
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
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  await page.route(/^https?:/, (r) => r.abort());
  // The real renderer signs its source spans via Web Crypto.
  await page.route("https://local.invalid/", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: "<!doctype html><body></body>",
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
  await installBrowserStyles(page);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });

  const plan = await page.evaluate(async () => {
    const f =
      "강변의 대출량은 17권이었다. 별관의 대출량은 12권이었다. 대여 순서: 신청 → 확인 → 인계.";
    const t = [
      "| 건물 | 대출량 |",
      "|---|---|",
      "|강변|17권|",
      "|별관|12권|",
    ].join("\n");
    const n = "책을 받아 갈 때는 이름과 서명을 따로 받아 기록한다.";
    const cfg = { ...defaults, layoutEngine: "blocks", density: "dense", cacheLayouts: false };
    const run = async (text, params = {}) => {
      const deck = await compose(
        text,
        {},
        { ...cfg, ...params },
        {},
        { editable: true },
      );
      const dom = new DOMParser().parseFromString(deck.html, "text/html");
      const first = deck.plans.find((p) => p.resolved?.composition);
      return {
        dec: first?.decision,
        proof: first?.resolved.composition,
        boxes: first?.resolved.components,
        figures: [...dom.querySelectorAll("[data-auto]")].map(
          (el) => el.dataset.auto,
        ),
        contents: [...dom.querySelectorAll(".area")].map(
          (el) => el.textContent,
        ),
        pages: deck.plans.length,
      };
    };
    const md = [f, t, n].join("\n\n");
    const short = await run(md);
    const long = await run([f, t, (n + " ").repeat(100)].join("\n\n"));
    const repeat = await run(md);
    const disabled = await run(md, { autoDiagrams: false });
    const seg = (demand, keepAfter = false) => ({
      demand,
      table: false,
      graphic: false,
      keepAfter,
      stop: false,
    });
    const dp = suffixes([seg(4), seg(4, true), seg(6)], 10);
    const facts = [
      {
        kind: "sequence",
        start: 20,
        end: 50,
        labels: ["Queue", "Collect", "Sign"],
        status: "confirmed",
        rule: "order",
      },
      {
        kind: "comparison",
        start: 0,
        end: 18,
        labels: ["P", "Q"],
        observations: ["5 m", "11 m"],
        status: "confirmed",
        rule: "measure",
      },
    ];
    const table = {
      kind: "table",
      head: ["sector", "length"],
      rows: [
        ["Q", "11 m"],
        ["P", "5 m"],
      ],
    };
    const concepts = readingPlan(facts, table);
    const perceived = expressions(concepts, true);
    const alt = {
      ...facts[0],
      start: 80,
      end: 107,
      labels: ["Open", "Turn", "Lock"],
    };
    const pair = expressions(readingPlan([facts[0], alt]), true);
    const source = "Queue Collect Sign. Open Turn Lock.";
    const key = async (book, spec) => book.trial().add(spec, "", source, 0);
    const book = new FigureBook({});
    const a = await key(book, pair[0].spec);
    const saved = new FigureBook({ [a.key]: { labels: ["A", "B", "C"] } });
    const b = await key(saved, pair[1].spec);
    const same = await key(
      saved,
      expressions(readingPlan([alt, facts[0]]), true)[0].spec,
    );
    const fence = ["~~~mermaid", "not-a-diagram SOURCE_SENTINEL", "~~~"].join(
      "\n",
    );
    const manual = await run([n, fence, t, f].join("\n\n"));
    const reversedTable = await run([t, f, n].join("\n\n"));
    return {
      editKeys: [a.key !== b.key, same.current.labels, b.current.labels],
      manual: manual.contents.join("").split("SOURCE_SENTINEL").length - 1,
      reversed: reversedTable.proof,
      short,
      long,
      stable: JSON.stringify(short) === JSON.stringify(repeat),
      disabled: disabled.figures,
      dp,
      isolated: perceived.map((o) => [o.spec.family, o.role, o.repeated]),
    };
  });
  console.log(
    JSON.stringify(
      plan,
      (k, v) => (k === "contents" ? v.map((t) => t.length) : v),
      2,
    ),
  );
  assert.equal(
    plan.manual,
    1,
    "an explicitly authored fence must survive a competing automatic mark",
  );
  assert.deepEqual(plan.editKeys, [
    true,
    ["A", "B", "C"],
    ["Open", "Turn", "Lock"],
  ]);
  assert.equal(plan.reversed?.chosen, "flowchart");
  assert.equal(plan.dp[0].end, 1);
  assert.ok(plan.stable);
  assert.deepEqual(plan.disabled, []);
  assert.deepEqual(plan.isolated, [
    ["flowchart", "focus", false],
    ["bar", "support", true],
  ]);
  assert.equal(plan.short.proof.chosen, "flowchart");
  assert.deepEqual(plan.short.proof.ends, [2, 3]);
  assert.ok(plan.short.proof.alternatives.includes("bar"));
  assert.ok(plan.short.boxes.length >= 3);
  assert.ok(plan.short.dec.measured <= 8 && plan.short.dec.considered <= 64);
  assert.equal(plan.short.pages, 1);
  assert.equal(plan.long.proof.to, 2);
  assert.ok(plan.long.pages > 1);
  assert.equal(plan.long.contents.join("").split("따로").length - 1, 100);
} finally {
  await browser.close();
}
