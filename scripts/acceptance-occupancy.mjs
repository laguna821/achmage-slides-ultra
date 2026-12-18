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
    Object.assign(window, {compose, defaults});`,
    resolveDir: process.cwd(),
  },
  plugins: [{
    name: "host",
    setup(b) {
      b.onResolve({ filter: /^(obsidian|node:crypto)$/ }, ({ path }) => ({
        path, namespace: "mock",
      }));
      b.onLoad({ filter: /.*/, namespace: "mock" }, ({ path }) => ({
        contents: path === "obsidian"
          ? 'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export const requestUrl=()=>{throw Error("remote request")};'
          : 'export function createHash(){throw Error("node-only hash")}',
      }));
    },
  }],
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
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  await page.route(/^https?:/, (r) => r.abort());
  // The real renderer signs its source spans via Web Crypto.
  await page.route("https://local.invalid/", (r) =>
    r.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" }),
  );
  await page.goto("https://local.invalid/");
  await page.evaluate(() => {
    Object.defineProperty(Document.prototype, "win", {
      get() { return this.defaultView; },
    });
    window.activeDocument = document;
    window.createEl = (tag) => document.createElement(tag);
    window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  });
  await installBrowserStyles(page);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  async function inspect(md, settings = {}) {
    return page.evaluate(async ({ md, settings }) => {
      const deck = await compose(md, {}, { ...defaults, layoutEngine: "blocks", ...settings, cacheLayouts: false }, {}, { editable: true });
      const parsed = new DOMParser().parseFromString(deck.html, "text/html");
      const frame = document.body.appendChild(document.createElement("iframe"));
      frame.style.cssText = "width:1920px;height:1080px;border:0";
      const doc = frame.contentDocument;
      doc.documentElement.lang = "ko";
      doc.body.append(...Array.from(parsed.querySelectorAll("style,section.sheet"), (x) => doc.importNode(x, true)));
      doc.body.offsetHeight;
      await doc.fonts.ready;
      const sheets = [...doc.querySelectorAll("section.sheet")];
      const boards = sheets.flatMap((s, i) => {
        const board = s.querySelector(".v4-board");
        const table = board?.querySelector(".v4-data table");
        if (!table) return [];
        const area = (e) => e.clientWidth * e.clientHeight;
        const track = table.parentElement;
        const px = (el) => parseFloat(doc.defaultView.getComputedStyle(el).fontSize);
        const align = (el) => doc.defaultView.getComputedStyle(el).textAlign;
        const plot = board.querySelector(".v4-plot");
        const figure = plot.querySelector("figure");
        return [{
          page: i + 1,
          rows: table.tBodies[0].rows.length,
          order: [...board.querySelectorAll(".v4-copy p,table,.v4-notes p")].map((el) => el.textContent),
          measured: deck.plans[i].decision.measured,
          gap: (area(track) - area(table)) / area(board),
          width: table.clientWidth / board.clientWidth,
          chart: figure.clientHeight / plot.clientHeight,
          headerAligned: [...table.tBodies[0].rows[0].cells].every(
            (td, j) => !td.classList.contains("num") || align(table.tHead.rows[0].cells[j]) === align(td),
          ),
          minimum: Math.min(...[...board.querySelectorAll("p,td,th")].map(px)),
          overflow: [board, ...board.querySelectorAll(":scope>*,figure,table,p,th,td")].some(
            (el) => el.scrollHeight > el.clientHeight + 2 || el.scrollWidth > el.clientWidth + 2,
          ),
        }];
      });
      frame.remove();
      return { pages: sheets.length, boards };
    }, { md, settings });
  }
  const read = (path) => readFileSync("examples/v4/" + path + ".md", "utf8").replaceAll("\r\n", "\n");
  const md = read("dev/manufacturing-quality");
  const report = await inspect(md);
  const target = report.boards.find((b) => b.page === 3);
  assert.ok(target, "Keep the claim, original table and chart together");
  assert.ok(report.pages <= 28, "Do not trade compression for a fuller grid");
  assert.equal(target.rows, 3);
  assert.equal(target.order.length, 3);
  assert.ok(target.order[0].startsWith("첫 검사에서"));
  assert.ok(target.order[1].includes("115,860"));
  assert.ok(target.order[2].startsWith("공장장은"));
  assert.ok(target.gap < 0.12, "Short table's empty track consumes " + (100 * target.gap).toFixed(1) + "% of board");
  assert.ok(target.chart >= 0.5, "Moving the table must not leave the bar chart stranded in " + target.chart.toFixed(2) + " of its plot");
  assert.ok(target.headerAligned, "Numeric headings must stay aligned over their values as columns widen");
  const lesson = await inspect(read("dev/lecture"));
  const comparison = lesson.boards.find((b) => b.page === 2);
  assert.ok(comparison && comparison.gap < 0.12, "A short table above a diagram must release unused height");
  const claim = "학교의 대기율은 1분기 4.5%에서 2분기 2.4%로 2.1%포인트 낮아졌다.";
  const note = "참여자의 대기 시간 기록은 도착 시각부터 실제 안내를 시작하기까지 창구에서 기다린 시간으로 계산했다.";
  const table = (rows, columns) => [
    "|구역|" + "기록된 장소|".repeat(columns - 1),
    "|" + "---|".repeat(columns),
    ...Array.from({ length: rows }, (_, i) => "|제" + (i + 1) + "구역|" + "도서관|".repeat(columns - 1)),
  ].join("\n");
  const wide = await inspect([claim, table(3, 8)].join("\n\n"));
  const tall = await inspect([claim, table(14, 3), note].join("\n\n"));
  assert.equal(wide.pages, 1);
  assert.equal(tall.pages, 1);
  assert.ok(wide.boards[0].width > 0.8);
  assert.ok(tall.boards[0].width < 0.65);
  assert.equal(tall.boards[0].rows, 14);
  for (const deck of [report, wide, tall, lesson]) {
    for (const b of deck.boards) {
      assert.ok(b.measured <= 8 && b.chart > 0 && b.minimum >= 16 && !b.overflow, JSON.stringify(b));
    }
  }
  console.log("Occupancy", report.pages, target.gap, target.chart);
} finally {
  await browser.close();
}
