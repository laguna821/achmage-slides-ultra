import { installBrowserStyles } from "./browser-styles.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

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
  // All source, image bytes, and exported slides are synthetic and memory-only.
  async function inspect(md, settings = {}) {
    return page.evaluate(async ({ md, settings }) => {
      const files = [
        ["wide.svg", 1600, 900], ["tall.svg", 1024, 3240],
        ["page.svg", 1819, 2048], ["long.svg", 3000, 800], ["small.svg", 180, 90],
      ].map(([name, width, height]) => ({
        name, path: name, width, height, stat: { size: 1, mtime: 1 },
      }));
      const vault = {
        getName: () => "synthetic",
        getFileByPath: (p) => files.find(f=>f.path === p) ?? null,
        readBinary: async ({ width, height }) => new TextEncoder().encode(
          '<svg xmlns="http://www.w3.org/2000/svg" width="' + width + '" height="' +
          height + '"><rect width="100%" height="100%" fill="blue"/></svg>',
        ).buffer,
      };
      const deck = await compose(md, vault, { ...defaults, ...settings, cacheLayouts: false }, {}, { editable: true });
      const parsed = new DOMParser().parseFromString(deck.html, "text/html");
      if (parsed.querySelector(".v4-media-probe")) throw Error("Probe leaked into rendered slides");
      const frame = document.body.appendChild(document.createElement("iframe"));
      frame.style.cssText = "width:1920px;height:1080px;border:0";
      const doc = frame.contentDocument;
      doc.body.append(...Array.from(parsed.querySelectorAll("style,section.sheet"), (x) => doc.importNode(x, true)));
      doc.body.offsetHeight;
      await Promise.all([doc.fonts.ready, ...Array.from(doc.images, (img) => img.decode())]);
      const rows = [...doc.querySelectorAll("section.sheet .area")].map((area, i) => {
        const root = area.getBoundingClientRect();
        const photos = Array.from(area.querySelectorAll("img.asu-media"), (img) => {
          const rect = img.getBoundingClientRect();
          if (img.closest(".v4-screen,.v4-media-text") &&
              !["--fit-w", "--fit-h"].every((key) => /^\d+(?:\.\d+)?px$/.test(img.style.getPropertyValue(key)))) {
            throw Error("Fitted media requires committed pixel dimensions");
          }
          const scale = Math.min(rect.width / img.naturalWidth, rect.height / img.naturalHeight);
          return {
            alt: img.alt, fit: doc.defaultView.getComputedStyle(img).objectFit,
            w: img.naturalWidth * scale, h: img.naturalHeight * scale,
            ratio: img.naturalWidth * img.naturalHeight * scale ** 2 / (root.width * root.height),
          };
        });
        return {
          photos, text: area.textContent.replace(/\s+/g, " ").trim(),
          details: area.querySelectorAll(".v4-screen-crop").length,
          missing: area.querySelectorAll(".missing").length,
          caption: area.querySelector(".v4-caption")?.textContent,
          list: area.querySelector("ol")?.start,
          overflow: [...area.querySelectorAll("img,li,.v4-caption,.v4-screen-crop")].some((el) => {
            const rect = el.getBoundingClientRect();
            return rect.top < root.top - 1 || rect.left < root.left - 1 ||
              rect.right > root.right + 1 || rect.bottom > root.bottom + 1;
          }),
          occupancy: deck.plans[i].resolved.occupancy,
        };
      });
      frame.remove();
      return rows;
    }, { md, settings });
  }
  const nested = "## Example\n\n7. Before\n8. Parent\n   - ![Case](wide.svg)\n   - Caption\n9. After";
  const items = await inspect(nested);
  const photos = (rows) => rows.flatMap((r) => r.photos);
  assert.ok(photos(items)[0].h > 420, JSON.stringify(items));
  assert.equal(items[0].list, 7);
  assert.equal(items.map((r) => r.text).join(" ").replace(/\s/g, ""), "ExampleBeforeParentCaptionAfter");
  assert.equal(photos(items).length, 1);
  assert.deepEqual(items, await inspect(nested));
  const portrait = await inspect("- Header\n  - ![Portrait](tall.svg)\n  - Preserved");
  assert.equal(photos(portrait).length, 1);
  assert.equal(portrait.filter((r) => r.details).length, 0);
  assert.ok(portrait.some(r=>r.text.includes("Preserved")));
  const documentPortrait=await inspect("- Header\n  - ![Portrait](tall.svg)\n  - Preserved", { semanticSelection:"baseline" });
  assert.equal(photos(documentPortrait).length,1);
  assert.equal(documentPortrait.filter(r=>r.details).length,0);
  for (const semanticSelection of ["baseline","blocks","rules","combined"]) {
    for (const density of ["adaptive","dense","sparse"]) {
      const single=await inspect("![Page](page.svg)", {semanticSelection,density});
      assert.equal(single.length,1,semanticSelection+" "+density);
      assert.deepEqual(photos(single).map(p=>p.alt),["Page"]);
      assert.equal(single[0].details,0);
      assert.equal(single[0].overflow,false);
      assert.equal(photos(single)[0].fit,"contain");
    }
  }
  for (const density of ["adaptive","dense","sparse"]) {
    const repeated=await inspect("## First\n\n![First](tall.svg)\n\nCaption.\n\n---\n\n## Next\n\n> [!note] Another use\n> ![Again](tall.svg)", {density});
    assert.deepEqual(photos(repeated).map(p=>p.alt),["First","Again"]);
    assert.equal(repeated.reduce((n,r)=>n+r.details,0),0);
    assert.ok(repeated.every(r=>!r.overflow));
  }
  const panorama = await inspect("![P](long.svg)\n\nA short caption.");
  assert.ok(photos(panorama)[0].w > 1650);
  assert.equal(panorama[0].caption, "A short caption.");
  const mixed = await inspect("First ![Original](wide.svg) middle ![tiny|120](small.svg) end ![missing](gone.svg)");
  assert.deepEqual(photos(mixed).map((p) => p.alt), ["Original", "tiny"]);
  assert.ok(photos(mixed)[1].w <= 120);
  assert.equal(mixed.map((r) => r.text).join("").replace(/\s/g, ""), "Firstmiddleendmissing");
  assert.equal(mixed.reduce((acc, r) => acc + r.missing, 0), 1);
  // Numbered outer owners must keep the original start when projected
  // onto grouped cards or an overview with continuation slides.
  const hierarchy = "7. Maple\n   - East\n   - West\n8. Willow\n   - South\n   - North";
  for (const density of ["adaptive", "dense", "sparse"]) {
    const groups = await inspect(hierarchy, { density });
    const all = groups.map(g => g.text).join(" ");
    assert.match(all, /7\.\s*Maple/);
    assert.match(all, /8\.\s*Willow/);
  }
  const regular = await inspect("## Header\n\n![Wide](wide.svg)\n\nBody notes.");
  const fixed = await inspect(nested, { typographyMode: "fixed", density: "dense" });
  const table = await inspect("|Key|Note|\n|---|---|\n|A|Ready|\n\n- Intro\n- ![Evidence](wide.svg)\n- End");
  assert.equal(photos(table).length, 1);
  assert.ok(photos(table)[0].h > 420);
  const siblings = await inspect("- Before\n  - ![One](wide.svg)\n- After\n  - ![Two](wide.svg)");
  assert.deepEqual(photos(siblings).map((p) => p.alt), ["One", "Two"]);
  assert.ok(photos(siblings).every((p) => p.h > 300));
  const entries = Array.from({ length: 45 }, (_, i) => "Record" + i);
  const multiple = await inspect(entries.map((e, i) =>
    (i + 1) + ". " + e + (i % 10 === 7 ? "\n    - ![Photo" + i + "](wide.svg)" : ""),
  ).join("\n"));
  assert.deepEqual(photos(multiple).map((p) => p.alt), ["Photo7", "Photo17", "Photo27", "Photo37"]);
  assert.deepEqual(multiple.flatMap((r) => r.text.match(/Record\d+/g) ?? []), entries);
  const offline = await inspect("- Start\n- ![Remote](https://remote.invalid/photo.png)\n- End", { externalImages:false });
  assert.equal(photos(offline).length, 0);
  assert.equal(offline.reduce((sum, r) => sum + r.missing, 0), 1);
  const text = await inspect("## Text\n\nRegular paragraph copied faithfully.");
  assert.ok(text.every((r) => r.occupancy.text > 0 && r.occupancy.media === 0));
  for (const rows of [items, portrait, documentPortrait, panorama, mixed, regular, fixed, text, table, siblings, multiple, offline]) {
    for (const r of rows) {
      assert.equal(r.overflow, false);
      assert.ok(r.occupancy.occupied > 0 && r.occupancy.occupied <= 1);
      assert.equal(r.occupancy.images, r.photos.length);
      for (const p of r.photos) assert.equal(p.fit, "contain");
      if (r.photos.length) {
        const measured = r.photos.reduce((sum, p) => sum + p.ratio, 0);
        assert.ok(Math.abs(r.occupancy.media - measured) < .001, JSON.stringify(r));
      }
    }
  }
  assert.deepEqual(requests, []);
  console.log("Intrinsic occupancy", Math.round(photos(items)[0].h), "px nested,", portrait.filter(r=>r.details).length, "presentation details");
} finally {
  await browser.close();
}
