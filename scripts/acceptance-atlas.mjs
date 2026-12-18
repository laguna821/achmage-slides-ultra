import { installBrowserStyles } from "./browser-styles.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const bundle = await build({
  stdin: {
    contents: `import {profile,chartNames} from "./src/v3/profile";
    import {place} from "./src/v3/geography";
    import {compose} from "./src/v2/render";
    import {DEFAULT_SETTINGS as defaults} from "./src/settingsDefaults";
    import {validateEdit} from "./src/v2/edits";
    Object.assign(window,{profile,chartNames,place,compose,defaults,validateEdit});`,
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
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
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
import { cases, boards } from "./atlas-fixtures.mjs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
const probeOnly = process.argv.includes("--probe");
// The default suite keeps all 79 cases plus the 12 dense panel fixtures.
// Additional sweeps exercise every standalone chart under a fixed policy.
const policy = process.argv.find((a) => a.startsWith("--density="))?.slice(10);
if (policy !== undefined) assert.ok(
  ["adaptive", "dense", "sparse"].includes(policy) &&
  process.argv.includes("--qa") && process.argv.includes("--full") && !probeOnly,
  "Use --full --qa with --density=adaptive, dense, or sparse",
);
const root = policy ? "build/atlas-" + policy : probeOnly ? "build/atlas/probe" : "build/atlas",
  out = root + "/atlas";
const full = process.argv.includes("--full"),
  qa = process.argv.includes("--qa");
const single = process.env.ASU_CASES?.split(",");
const list = (policy ? cases : [...cases, ...boards]).filter(
  (o) => !single || single.includes(o.kind),
);
const brands = full
  ? ["signature", "hallym", "spectrum", "bloom"]
  : ["spectrum"];
const sha = (s) => createHash("sha256").update(s).digest("hex");
const slug = ({ provider, kind }) => provider + "-" + kind;
const galleryPage = await browser.newPage({
  viewport: { width: 1280, height: 720 },
  hasTouch: true,
});
galleryPage.on("pageerror", (e) => errors.push(e.message));
galleryPage.setDefaultTimeout(3000);
mkdirSync(out, { recursive: true });
mkdirSync(root + "/shots", { recursive: true });
let results = [];
function asset(s, ext) {
  const f = "player-" + sha(s).slice(0, 14) + "." + ext;
  if (!existsSync(out + "/" + f)) writeFileSync(out + "/" + f, s);
  return f;
}
const base = await page.evaluate(() => chartNames);
try {
  if (probeOnly) {
    const survey = await page.evaluate(async (cases) => {
      const results = [];
      for (const { kind, md } of cases.filter((x) => x.provider === "ztd")) {
        const deck = await compose(
          "## 같은 제목\n\n" + md,
          {},
          {
            ...defaults,
            density: "dense",
            layoutEngine: "semantic",
            cacheLayouts: false,
          },
          {},
          { title: "가상 자료", sourcePath: "auto.md", host: document },
        );
        const doc = new DOMParser().parseFromString(deck.html, "text/html");
        const types = [...doc.querySelectorAll(".area .chart")].map(
          (el) => el.dataset.viz || "bar",
        );
        results.push({
          kind,
          types,
          rows: new Set(
            Array.from(
              doc.querySelectorAll("tr[data-row]"),
              (e) => e.dataset.row,
            ),
          ).size,
        });
      }
      return results;
    }, cases);
    for (const s of survey) {
      assert.equal(
        s.rows,
        cases.find((z) => z.provider === "ztd" && z.kind === s.kind).rows
          .length,
      );
      assert.ok(s.types.length <= 3);
    }
    writeFileSync(root + "/auto.json", JSON.stringify(survey, null, 2));
    const unique = Array.from(new Set(survey.flatMap((s) => s.types)));
    console.log(
      "unforced",
      survey.length,
      unique.length,
      unique.join(","),
      "no candidate",
      survey.filter((s) => !s.types.length).map((x) => x.kind),
    );
  }
  const editor = await page.evaluate(async (sample) => {
    const md =
      "## 연결 검증\n\n" +
      sample.md.replace("| ID |", "| 항목 |").replace("|ID|", "|항목|");
    const target = "fiction.md",
      opts = { title: "기록", sourcePath: target, editable: true };
    const settings = {
      ...defaults,
      density: "dense",
      layoutEngine: "semantic",
      cacheLayouts: false,
    };
    const run = async (source) => compose(source, {}, settings, {}, opts);
    const first = await run(md);
    const table = first.editorEntries.find((e) => e.visual),
      diagram = first.editorEntries.find(
        (e) => e.original.family === "mermaid",
      );
    if (!table || !diagram) throw Error("missing diagram");
    const patch = validateEdit(table, {
      kind: "bullet",
      focus: 1,
      links: [["0", diagram.key, "C"]],
    });
    settings.figureEdits = { [target]: { [table.key]: patch } };
    const recovered = await run(md);
    const entry = recovered.editorEntries.find((e) => e.visual);
    const sheet = new DOMParser().parseFromString(recovered.html, "text/html");
    const content = sheet.querySelector(".atlas-board table");
    const saved = JSON.parse(content?.dataset.vlinks || "[]");
    if (content?.querySelector("th")?.textContent === "ID")
      throw Error("ambiguous link control invalid");
    const reject = (edit) => {
      try {
        validateEdit(table, edit);
        return false;
      } catch {
        return true;
      }
    };
    const invalid = [
      { kind: "candlestick" },
      { links: [["77", diagram.key, "C"]] },
      { channels: ["value"] },
    ].map(reject);
    invalid.push(validateEdit(table, { focus: 99 }).focus === undefined);
    const changed = await run(md.replace("49", "48"));
    const original = changed.editorEntries.find((e) => e.visual);
    return {
      stable:
        entry.key === table.key &&
        entry.visual.patch.focus === 1 &&
        saved[0]?.[1] === diagram.key &&
        saved[0]?.[2] === "C",
      invalid,
      changed: original.key !== table.key && !original.visual.patch.links,
      html: recovered.html,
    };
  }, boards[2]);
  assert.ok(
    editor.stable && editor.invalid.every(Boolean) && editor.changed,
    JSON.stringify({ ...editor, html: undefined }),
  );
  const testPath = root + "/manual-link.html";
  writeFileSync(testPath, editor.html);
  await galleryPage.goto(pathToFileURL(testPath).href);
  await galleryPage.evaluate(() =>
    document.dispatchEvent(
      new KeyboardEvent("keydown", {
        key: "ArrowRight",
        bubbles: true,
        cancelable: true,
      }),
    ),
  );
  const firstRow = galleryPage.locator(".atlas-board tr[data-row]").first();
  await firstRow.click({ modifiers: ["Shift"] });
  assert.equal(
    await galleryPage
      .locator('.atlas-board [data-vk="C"][data-vstate]')
      .count(),
    1,
  );
  assert.equal(
    await galleryPage
      .locator('.atlas-board [data-vk="A"][data-vstate]')
      .count(),
    0,
  );
  await galleryPage.keyboard.press("Escape");
  const chart = galleryPage.locator(".atlas-board .viz").first();
  await chart.focus();
  await galleryPage.keyboard.press("ArrowRight");
  await galleryPage.keyboard.press("Space");
  assert.equal(await galleryPage.locator(".viz [data-vstate=A]").count(), 1);
  console.log(
    "manual mapping, negative controls, saved settings, keyboard, edited table identity OK",
  );
  for (const brand of probeOnly ? [] : brands)
    for (const ex of list) {
      const key = slug(ex);
      try {
        const result = await page.evaluate(
          async ({ ex, brand, policy }) => {
            const md = "## " + ex.title + "\n\n" + ex.md;
            const settings = {
              ...defaults,
              layoutEngine: "semantic",
              density: policy ?? (ex.provider === "board" ? "dense" : "adaptive"),
              defaultTheme: brand,
              cacheLayouts: false,
            };
            const opts = {
              sourcePath: "fiction.md",
              title: "해온권 · 가상 시연",
              host: document,
            };
            if (ex.provider === "ztd") {
              const p = profile(
                ex.head,
                ex.rows.map((r) => r.map(String)),
                undefined,
                place,
              );
              if (!p?.candidates.some((v) => v.kind === ex.kind))
                throw Error("missing rule " + JSON.stringify(p?.candidates));
              const invalid = ex.rows.map((r) => r.map(String));
              invalid[0] = invalid[0].slice(1);
              if (profile(ex.head, invalid, undefined, place))
                throw Error("ambiguous columns");
              const deck = await compose(
                md,
                {},
                settings,
                {},
                { ...opts, editable: true },
              );
              const item = deck.editorEntries.find((e) => e.visual);
              if (!item) throw Error("no entry");
              const patch = validateEdit(item, { kind: ex.kind });
              settings.figureEdits = { "fiction.md": { [item.key]: patch } };
            }
            const deck = await compose(md, {}, settings, {}, opts);
            const doc = new DOMParser().parseFromString(deck.html, "text/html");
            const sheets = Array.from(doc.querySelectorAll(".sheet"));
            const selector =
              ex.provider === "board"
                ? ".atlas-board"
                : '[data-viz="' + ex.provider + ":" + ex.kind + '"]';
            const idx = sheets.findIndex((s) => s.querySelector(selector));
            if (idx < 0)
              throw Error(
                "missing markup " +
                  sheets.map((s) => [
                    s.querySelector(".area")?.innerText?.slice(0, 36),
                    s.querySelector("[data-viz]")?.getAttribute("data-viz"),
                  ]),
              );
            const fig = sheets[idx].querySelector(selector);
            if (ex.kind === "sankey" && /V\d{5}Q/.test(fig.textContent))
              throw Error("unresolved Sankey label");
            const marks = fig.querySelectorAll("[data-vm]").length;
            if (ex.provider !== "board" && !marks) throw Error("missing marks");
            const rows = new Set(
              Array.from(
                doc.querySelectorAll("tr[data-row]"),
                (q) => q.dataset.row,
              ),
            );
            if (ex.rows && rows.size !== ex.rows.length)
              throw Error("row loss " + rows.size);
            const group = +sheets[idx].dataset.section,
              frame =
                idx - sheets.findIndex((q) => +q.dataset.section === group);
            const html = deck.html.replace(
              ")(document,0,0,",
              ")(document," + group + "," + frame + ",",
            );
            const rule = deck.plans?.[idx]?.decision?.rule;
            return {
              html,
              idx,
              marks,
              rule,
              figures: fig.querySelectorAll("figure").length,
              slides: sheets.length,
            };
          },
          { ex, brand, policy },
        );
        const { html, ...stats } = result;
        const clean = html
          .replace(
            "style-src 'unsafe-inline'; script-src 'unsafe-inline'",
            "style-src 'self' 'unsafe-inline'; script-src 'self'",
          )
          .replace(
            /<style>([\s\S]*?)<\/style>/g,
            (_, v) => '<link rel="stylesheet" href="' + asset(v, "css") + '">',
          )
          .replace(
            /<script>([\s\S]*?)<\/script>/g,
            (_, v) => '<script src="' + asset(v, "js") + '"></script>',
          );
        const file = out + "/" + key + "-" + brand + ".html";
        writeFileSync(file, clean);
        if (qa) {
          await galleryPage.goto(pathToFileURL(file).href);
          await galleryPage.evaluate(async () => {
            await document.fonts.ready;
          });
          const m = galleryPage.locator(".slide:visible [data-vm]:visible");
          if (!(await m.count()) && ex.provider !== "board")
            throw Error("player has no visible target");
          if (await m.count()) {
            const el = m.nth(Math.floor((await m.count()) / 2)),
              b = await el.boundingBox();
            if (!b) throw Error("empty mark");
            await galleryPage.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
            await galleryPage.evaluate(
              () =>
                new Promise((r) =>
                  requestAnimationFrame(() => requestAnimationFrame(r)),
                ),
            );
            await el.evaluate((e) =>
              e.dispatchEvent(
                new MouseEvent("click", {
                  shiftKey: true,
                  bubbles: true,
                  cancelable: true,
                }),
              ),
            );
            const act = await galleryPage.locator("[data-vstate]").count();
            if (!act) throw Error("no selected mark");
            await galleryPage.keyboard.press("Escape");
          }
          const result = await galleryPage.evaluate(() => {
            const s =
              document.querySelector(".slide:not([hidden]) .sheet") ??
              document.querySelector(".sheet");
            const loc = Array.from(document.querySelectorAll(".sheet")).find(
              (x) => x.getBoundingClientRect().width,
            );
            const q = loc ?? s;
            const box = q?.getBoundingClientRect();
            return [
              ...q.querySelectorAll(
                ".area svg text,.area td,.area .item,.area .viz,.area .atlas-stack",
              ),
            ]
              .filter((x) => {
                const r = x.getBoundingClientRect();
                return (
                  r.width > 0 &&
                  (r.right > box.right + 1 ||
                    r.left < box.left - 1 ||
                    r.bottom > box.bottom + 1 ||
                    r.top < box.top - 1)
                );
              })
              .map((z) => z.textContent.slice(0, 20));
          });
          if (result.length) throw Error("overflow " + result);
          if (brand === "spectrum" || ex.provider === "board") {
            await galleryPage.evaluate(() => {
              for (const n of document.querySelectorAll(
                ".entry-fx,#dock,#atlas-hint",
              ))
                n.style.visibility = "hidden";
            });
            await galleryPage.screenshot({
              path: root + "/shots/" + key + "-" + brand + ".jpg",
              quality: 86,
            });
          }
        }
        results.push({ brand, key, ...stats });
      } catch (e) {
        errors.push(brand + " " + key + " " + String(e).slice(0, 420));
        console.log(errors.at(-1));
      }
      if (results.length % 15 === 0) console.log(brand, key, results.length);
    }
  writeFileSync(
    root + "/audit.json",
    JSON.stringify({ results, errors, requests }, null, 1),
  );
  if (!single && !probeOnly)
    writeFileSync(
      out + "/catalog.json",
      JSON.stringify(
        list.map((o, i) => ({
          ...o,
          rows: undefined,
          head: undefined,
          key: slug(o),
          name: base[o.kind] || o.title,
          theme: brands[i % brands.length],
          rule: results.find((r) => r.key === slug(o))?.rule,
        })),
      ),
    );
  console.log(
    "complete",
    results.length,
    "errors",
    errors.length,
    requests.length,
  );
  if (errors.length || requests.length)
    throw Error(errors.slice(0, 3).join("\n"));
} finally {
  await browser.close();
}
