import { installBrowserStyles } from "./browser-styles.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";

import { existsSync, readFileSync } from "node:fs";

const bundle = await build({
  stdin: {
    contents: `import { compose } from './src/v2/render';
    import { DEFAULT_SETTINGS as defaults } from './src/settingsDefaults';
    import { parseNote } from './src/v2/source';
    import { digest } from './src/v2/cache';
    import { player, patchPlayer } from './src/v2/player';
    import { bindProposals } from "./src/v4/proposals";
    import { readingPlan } from "./src/v4/reading";
    import { measureOccupancy } from "./src/v4/measurement";
    Object.assign(window, {bindProposals, readingPlan, measureOccupancy});
    Object.assign(window, {compose, defaults, parseNote, digest, player, patchPlayer});`,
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
export async function withRenderer(check) {
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
  const requests = [];
  await page.route(/^https?:/, (r) => { requests.push(r.request().url()); return r.abort(); });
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
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(4500);
  const question = "접수 → 확인 → 반려?";
  const second = "분류 → 정리 → 발송?";
  const callout = "> [!note]- Summary\n> Intake → Weighing → Storage\n> Birch shipped 14 crates and Oak shipped 19 crates.";
  await page.evaluate(() => {
    const path = "synthetic.md";
    window.createSpan = () => {
      const el = document.createElement("span");
      el.setCssStyles = (styles) => Object.assign(el.style, styles);
      return el;
    };
    window.render = async (text, prefs = {}, options = {}, settings = {}) =>
      compose("## 검토\n\n" + text, {}, {
        ...defaults, cacheLayouts: false, ...settings,
        groupPreferences: { [path]: prefs },
      }, {}, { sourcePath: path, editable: true, livePreview: true, ...options });
    window.mount = async (text, prefs = {}) => {
      const deck = await render(text, prefs);
      const index = deck.plans.findIndex((p) => p.proposals?.length);
      if (index < 0) throw Error("no slide with alternatives");
      const plan = deck.plans[index];
      const win = document.querySelector("iframe#preview")?.contentWindow;
      if (win) {
        if (!patchPlayer(win, currentDeck.preview, deck.preview, index))
          throw Error("preview patch failed");
      } else {
        const frame = document.createElement("iframe");
        frame.id = "preview";
        frame.style.cssText = "width:1160px;height:720px;border:0";
        const ready = new Promise((resolve) => frame.onload = resolve);
        frame.srcdoc = player(deck.preview, deck.preview.pages[index].group);
        document.body.append(frame);
        await ready;
      }
      window.currentDeck = deck;
      return { id: plan.groupId, options: plan.proposals };
    };
    window.sent = [];
    window.addEventListener("message", (e) => {
      if (e.data?.__achmage === "layout") sent.push(e.data);
    });
  });
  await check(page);
  if (requests.length || errors.length) throw Error("Unexpected request or page error " + errors.join(", "));
} finally {
  await browser.close();
}
}
