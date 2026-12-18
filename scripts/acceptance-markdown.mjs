import { installBrowserStyles } from "./browser-styles.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const bundle = await build({
  stdin: {
    contents: `import { compose } from './src/v2/render';
    import {DEFAULT_SETTINGS as defaults, migrate, swapSnapshot} from "./src/settingsDefaults";
    import { clearLayoutCache } from './src/v2/cache';
    import {PretextMeasurementEngine} from "./src/measurement/PretextMeasurementEngine";
    import {prepare,layout,prepareWithSegments,measureNaturalWidth,measureLineStats} from "./src/vendor/pretext/layout";
    Object.assign(window,{PretextMeasurementEngine,prepare,layout,prepareWithSegments,measureNaturalWidth,measureLineStats});
    import {focalPlans} from "./src/v4/typography";
    Object.assign(window,{focalPlans});
    import {paintChart} from './src/v3/visual';
    import {profile,summaryRow} from './src/v3/profile';
    import {parseNote} from './src/v2/source';
    Object.assign(window,{paintChart,profile,summaryRow,parseNote,defaults,compose,clearLayoutCache, migrate, swapSnapshot});`,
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
  window.createSpan = () => {
    const el = document.createElement("span");
    el.setCssStyles = (styles) => Object.assign(el.style, styles);
    return el;
  };
  window.createEl = (tag) => document.createElement(tag);
  window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
});
await page.route(/^https?:/, (route) => {
  requests.push(route.request().url());
  return route.abort();
});
await installBrowserStyles(page);
await page.addScriptTag({ content: bundle.outputFiles[0].text });

try {
  const summary = await page.evaluate(async () => {
    const canvas = document.createElement("canvas");
    canvas.width = 1280;
    canvas.height = 2920;
    const ctx = canvas.getContext("2d");
    ctx.fillStyle = "#123456";
    ctx.fillRect(0, 0, 1280, 2920);
    ctx.font = "32px sans-serif";
    ctx.fillStyle = "white";
    ctx.fillText("TEST ONLY", 12, 30);
    const bytes = await (
      await new Promise((done) => canvas.toBlob(done))
    ).arrayBuffer();
    const images = ["notes/sample.png", "other/sample.png", "more.png"].map(
      (path) => ({
        path,
        name: path.split("/").pop(),
        extension: "png",
        stat: { mtime: 1, size: bytes.byteLength },
      }),
    );
    let reads = 0;
    const vault = {
      getName: () => "p026",
      getFileByPath: (p) => images.find(f=>f.path === p) ?? null,
      readBinary: async (f) => {
        if (f.path !== images[0].path) throw Error("wrong image");
        reads++;
        return bytes;
      },
    };
    const options = { sourcePath: "notes/demo.md", editable: true };
    const input = [
      "# Example",
      "## Screen",
      "![Summary](sample.png)",
      "A short caption.",
      "## Comparison",
      "- Cedar packed 14 crates.",
      "- Reed packed 18 crates.",
      "",
      "## Notes",
      "1. Amber",
      "2. Teal",
      "",
      "~~~js",
      "const x=3;",
      "~~~",
    ].join("\n\n");
    const render = () =>
      compose(input, vault, { ...defaults, cacheLayouts: true }, {}, options);
    let prefix = [];
    const live = await compose(
      input,
      vault,
      { ...defaults, cacheLayouts: false },
      {},
      {
        ...options,
        livePreview: true,
        onFirstSection: (state) => {
          prefix = state.pages.map((p) => p.plan?.sourceIds);
        },
      },
    );
    const r = await render();
    if (
      !prefix.length ||
      JSON.stringify(prefix) !==
        JSON.stringify(
          r.plans.slice(0, prefix.length).map((p) => p.sourceIds),
        ) ||
      JSON.stringify(live.pageKeys) !== JSON.stringify(r.pageKeys)
    )
      throw Error("partial composition differs from completed one");
    const frame = document.createElement("iframe");
    frame.width = 1080;
    frame.height = 720;
    await new Promise((resolve) => {
      frame.onload = resolve;
      frame.srcdoc = r.html;
      document.body.appendChild(frame);
    });
    const doc = frame.contentDocument;
    const info = {
      fig: doc.querySelectorAll("#stage .v4-screen").length,
      cap: doc.querySelector("#stage .v4-caption")?.textContent,
      tiles: doc.querySelectorAll("#stage .v4-screen-crop").length,
      diagram: r.editorEntries?.length,
      media: doc.querySelectorAll("#stage img.asu-media").length,
    };
    const img = doc.querySelector("#stage img.asu-media");
    img?.click();
    info.zoom = !!doc.querySelector("#zoom[open] #picture img");
    doc.querySelector("#zoom")?.close();
    img?.dispatchEvent(
      new KeyboardEvent("keydown", { key: "Enter", bubbles: true }),
    );
    info.keyboard = !!doc.querySelector("#zoom[open] #picture img");
    images[2].stat.mtime++;
    info.unrelated = (await render()).layoutStats;
    images[0].stat.mtime++;
    info.refresh = (await render()).layoutStats;
    info.reads = reads;
    return info;
  });
  console.log(JSON.stringify(summary));
  assert.equal(summary.fig, 1);
  assert.equal(summary.media, 1);
  assert.equal(summary.cap, "A short caption.");
  assert.equal(summary.tiles, 0, "interactive zoom must not generate additional Presentation slides");
  assert.equal(summary.zoom, true);
  assert.equal(summary.keyboard, true);
  assert.equal(summary.reads, 2);
  assert.equal(summary.unrelated.storage, "hit");
  assert.equal(summary.refresh.storage, "partial");
  assert.ok(summary.diagram > 0);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
} finally {
  await browser.close();
}
