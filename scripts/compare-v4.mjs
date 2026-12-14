// Build the owner review comparison from the fixed synthetic corpus only.
// Requires local git history through the 3.0 comparison commit, Chrome and tar.
import { execFileSync } from "node:child_process";
import { resolve, join } from "node:path";
import { createHash } from "node:crypto";
import { readdirSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";

const baseline = "a18eab7b2731ff5dd16904aed9317523a69fdeb0";
const out = resolve("build/v4/gallery/v4");
const legacy = resolve("build/v4/compare-3");
const sample = process.argv.includes("--dev");
const small = process.argv.includes("--quick");
const sets = sample ? ["dev"] : ["dev", "blind"];
const themes = small
  ? ["signature"]
  : ["signature", "hallym", "spectrum", "bloom"];
const levels = small ? ["adaptive"] : ["adaptive", "dense", "sparse"];
const read = (file) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const sha = (data) => createHash("sha256").update(data).digest("hex");
const dir = join(out, "assets");
mkdirSync(legacy, { recursive: true });
mkdirSync(dir, { recursive: true });
if (!sample) execFileSync(process.execPath, ["examples/v4/check-corpus.mjs"]);
const archive = execFileSync(
  "git",
  [
    "-c",
    "core.autocrlf=false",
    "archive",
    "--format=tar",
    baseline,
    "src",
    "styles.css",
    "main.js",
  ],
  { maxBuffer: 40 * 1024 * 1024 },
);
execFileSync("tar", ["-xf", "-", "-C", legacy], { input: archive });
assert.equal(
  sha(read(join(legacy, "main.js"))),
  "9de94153acf031e7704ed007e39e98077ff1706cb070e68b66f77dd2ce788490",
);
const manifest = {
  baseline,
  version: "4.0.0-alpha",
  themes,
  levels,
  notes: [],
};
const audit = [];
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

async function createEngine(base) {
  const bundle = await build({
    stdin: {
      contents: `import { compose } from './src/v2/render';
    import {DEFAULT_SETTINGS as defaults} from "./src/settingsDefaults";
    import { clearLayoutCache } from './src/v2/cache';
    import {parseNote} from './src/v2/source';
    import {echoed,representation,documentEvidence} from './src/v3/representation';import {settle} from './src/v3/fit'; Object.assign(window,{echoed,representation,documentEvidence,settle,parseNote,defaults,compose,clearLayoutCache});`,
      resolveDir: base,
    },
    plugins: [
      {
        name: "host",
        setup(b) {
          // Instrument the gallery build only. The original navigation function
          // changes the page, including its normal entry motion and interactions.
          b.onLoad({ filter: /[\\/]v2[\\/]player\.ts$/ }, ({ path }) => {
            const marker = "function go(to: number, play = true) {";
            const src = read(path);
            assert.ok(src.includes(marker));
            return {
              loader: "ts",
              contents: src.replace(
                marker,
                'Object.defineProperty(window,"reviewSlide",{value:go});\n' +
                  marker,
              ),
            };
          });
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

  const page = await browser.newPage({
    viewport: { width: 1440, height: 900 },
  });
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
  await page.addStyleTag({
    content: readFileSync(join(base, "styles.css"), "utf8"),
  });
  await page.addScriptTag({ content: bundle.outputFiles[0].text });

  return page;
}

function check(text) {
  assert.ok(
    !/(?:\b[A-Z]:[\\/]+Users[\\/]|AppData[\\/]|\.obsidian[\\/]|Human[- ]?Vault|Dropbox[\\/]|KIAT|[A-Za-z0-9._+-]+@(?:gmail|naver|daum)\.|\/Users\/\d+)/i.test(
      text,
    ),
    "non-public input",
  );
}
function asset(data, ext) {
  const key = sha(data).slice(0, 24) + "." + ext;
  if (!existsSync(join(dir, key))) writeFileSync(join(dir, key), data);
  return "assets/" + key;
}
function pack(html, filename) {
  const style = html
    .match(/<style>([\s\S]*?)<\/style>/)[1]
    .replace(
      /data:(font\/woff2|image\/webp);base64,([a-z0-9+/=]+)/gi,
      (_, type, bytes) =>
        asset(Buffer.from(bytes, "base64"), type.split("/")[1]).slice(7),
    );
  const js = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.ok(js.includes("reviewSlide"));
  const web = html
    .replace(
      /<style>[\s\S]*?<\/style>/,
      '<link rel="stylesheet" href="' + asset(style, "css") + '">',
    )
    .replace(
      /<script>[\s\S]*?<\/script>/,
      '<script src="' + asset(js, "js") + '"></script>',
    )
    .replace(
      "img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline';",
      "img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self';",
    );
  assert.ok(web.includes("script-src 'self'"));
  [web, js, style].forEach(check);
  writeFileSync(join(out, filename), web);
}
async function measure({ md, theme, density }) {
  const settings = {
    ...defaults,
    defaultTheme: theme,
    density,
    cacheLayouts: false,
  };
  const groups = await parseNote(md, {}, settings);
  const start = performance.now();
  const deck = await compose(md, {}, settings, {}, {});
  const duration = Math.round(performance.now() - start);
  const html = deck.html;
  const doc = new DOMParser().parseFromString(html, "text/html");
  const surface = document.createElement("iframe");
  surface.style.cssText =
    "position:fixed;left:-3000px;top:0;width:1920px;height:1080px;border:0";
  document.body.appendChild(surface);
  const d = surface.contentDocument;
  d.head.replaceChildren(
    ...[...doc.querySelectorAll("style")].map((e) => d.importNode(e, true)),
  );
  const sheets = [...doc.querySelectorAll("section.sheet")].map((e) =>
    d.importNode(e, true),
  );
  d.body.replaceChildren(...sheets);
  d.body.offsetHeight;
  await d.fonts.ready;
  const view = d.defaultView;
  // Index rendered copy in source order, independently of the planner. Use
  // structural spans only as a fallback for diagram-only and continuation frames.
  const clean = (text) => text.replace(/[^\p{L}\p{N}]/gu, "");
  const chars = [],
    offsets = [];
  for (let i = 0; i < md.length; i++)
    if (clean(md[i])) {
      chars.push(md[i]);
      offsets.push(i);
    }
  const src = chars.join("");
  const origins = [],
    collapsed = [],
    gaps = [];
  const pairs = [];
  let cursor = 0;
  const clipped = [],
    overlaps = [],
    orphans = [],
    small = [],
    unmatched = [];
  const frames = sheets.map((sheet, i) => {
    const plan = deck.plans[i],
      group = groups[+sheet.dataset.section],
      area = sheet.querySelector(".area");
    const copy = area.cloneNode(true);
    copy
      .querySelectorAll(
        "figure,svg,.registry,[data-evidence],.extent,.sampling,.chart,.viz",
      )
      .forEach((e) => e.remove());
    const blocks = [
      ...copy.querySelectorAll(
        "h1,h2,h3,h4,h5,h6,p,tr,li,[role=listitem],blockquote:not(:has(p)),pre",
      ),
    ].filter((e) => !e.querySelector("p,li"));
    const ranges = [];
    for (const e of blocks) {
      const word = clean(e.textContent);
      if (!word) continue;
      const first = src.indexOf(word, cursor);
      if (first < 0) {
        if (word.length >= 9) unmatched.push([i + 1, word.slice(0, 20)]);
        continue;
      }
      if (first > cursor) gaps.push([i + 1, cursor, first]);
      cursor = first + word.length;
      ranges.push([offsets[first], offsets[cursor - 1] + 1]);
    }
    const structural =
      plan?.resolved?.spans ??
      group.semantic.nodes
        .filter((n) => plan?.sourceIds.includes(n.id))
        .map((n) => n.source);
    const start =
      ranges[0]?.[0] ?? structural[0]?.start ?? group.headingSource?.start ?? 0;
    const end = ranges.at(-1)?.[1] ?? structural.at(-1)?.end ?? start;
    const top = area.getBoundingClientRect();
    const children = [...area.children];
    if (
      children.length &&
      children.every((e) => e.matches(".headline,h1,h2,h3,h4,h5,h6")) &&
      group.blocks.length
    )
      orphans.push(i + 1);
    for (const el of area.querySelectorAll(
      ".diagram,figure>svg,.v4-plot,.v4-copy,.viz,.chart,p,td,th",
    )) {
      const r = el.getBoundingClientRect();
      if (
        (r.width < 1 || r.height < 1) &&
        (el.textContent.trim() || el.matches("svg,.v4-plot"))
      )
        collapsed.push([i + 1, el.localName]);
      if (
        r.left < top.left - 1 ||
        r.top < top.top - 1 ||
        r.right > top.right + 1 ||
        r.bottom > top.bottom + 1
      )
        clipped.push([i + 1, el.localName]);
    }
    for (const container of [
      area,
      ...area.querySelectorAll(
        ".v4-story,.v4-board,.v4-copy,.v4-notes,.v4-media,.v4-data,.columns,.tiles",
      ),
    ]) {
      const boxes = [...container.children].map((e) =>
        e.getBoundingClientRect(),
      );
      for (const [j, r] of boxes.entries()) {
        if (r.width === 0 || r.height === 0) continue;
        if (
          r.left < top.left - 1 ||
          r.top < top.top - 1 ||
          r.right > top.right + 1 ||
          r.bottom > top.bottom + 1
        )
          clipped.push([i + 1, container.className, j]);
        if (
          boxes
            .slice(j + 1)
            .some(
              (b) =>
                Math.min(r.right, b.right) - Math.max(r.left, b.left) > 1.1 &&
                Math.min(r.bottom, b.bottom) - Math.max(r.top, b.top) > 1.1,
            )
        )
          overlaps.push([i + 1, container.className, j]);
      }
    }
    for (const el of area.querySelectorAll(
      "p,th,td,li,[role=listitem],figcaption,.time-ref,.table-note,svg text",
    )) {
      const m = el.getScreenCTM?.();
      const px =
        parseFloat(view.getComputedStyle(el).fontSize) *
        (m ? Math.hypot(m.c, m.d) : 1);
      const floor = el.closest("table,svg,figcaption,.time-ref,.table-note")
        ? 16
        : Math.max(16, 0.85 * settings.baseFontSize);
      if (px < floor - 0.05 && el.textContent.trim())
        small.push([i + 1, el.localName, Math.round(px * 10) / 10]);
    }
    const rule = plan?.decision.rule ?? "";
    const leading = area.querySelector(
      ".hero h1,.hero h2,.v4-poster p,.v4-board p,.v4-story p,.prose p,p,td,li,[role=listitem],h1,h2",
    );
    const metrics = plan?.resolved?.typography;
    const px = leading
      ? Math.round(parseFloat(view.getComputedStyle(leading).fontSize))
      : metrics?.fontSize;
    const visual = area.querySelector(".diagram,.relation-figure,.chart,.viz");
    const evidence = group.blocks
      .flatMap((b) =>
        (b.semantics?.relations ?? [])
          .filter((e) => e.status === "confirmed")
          .map((e) => ({
            from: b.node.source.start + e.start,
            to: b.node.source.start + e.end,
            rule: e.rule,
          })),
      )
      .filter((e) => e.from < end && start < e.to);
    if (!ranges.length) origins.push(i + 1);
    if (visual && area.querySelector("table")) pairs.push(i + 1);
    return {
      start,
      end,
      section: group.name,
      grammar: plan?.decision.grammar,
      mode: plan?.decision.density,
      rule,
      basis: plan?.representation?.reason,
      role: metrics?.role,
      px,
      base: metrics?.fontSize,
      measured: plan?.decision.measured,
      count: plan?.decision.considered,
      visual: !!visual,
      table: !!area.querySelector("table"),
      evidence,
    };
  });
  if (cursor < src.length) gaps.push([sheets.length, cursor, src.length]);
  surface.remove();
  return {
    html,
    frames,
    review: {
      duration,
      pages: frames.length,
      pairs,
      clipped,
      overlaps,
      orphans,
      small,
      origins,
      unmatched,
      collapsed,
      gaps,
    },
  };
}

try {
  const versions = [
    await createEngine(legacy),
    await createEngine(process.cwd()),
  ];
  for (const set of sets) {
    for (const file of readdirSync("examples/v4/" + set)
      .filter((x) => x.endsWith(".md"))
      .sort()) {
      assert.match(file, /^[a-z-]+\.md$/);
      const md = read("examples/v4/" + set + "/" + file);
      check(md);
      const slug = file.slice(0, -3);
      const title = md.split("\n")[0].replace(/^#\s+/, "");
      const note = { set, slug, title, sha: sha(md), file };
      manifest.notes.push(note);
      writeFileSync(join(out, file), md);
      for (const theme of themes)
        for (const density of levels) {
          const key = slug + "-" + theme + "-" + density;
          const data = [];
          for (const [index, engine] of versions.entries()) {
            const version = 3 + index;
            const { html, frames, review } = await engine.evaluate(measure, {
              md,
              theme,
              density,
            });
            const filename = key + "-" + version + ".html";
            pack(html, filename);
            data.push({ version, filename, frames });
            audit.push({ set, slug, theme, density, version, ...review });
          }
          const serialized = JSON.stringify({ data, md });
          check(serialized);
          writeFileSync(join(out, key + ".json"), serialized);
          console.log(key, data.map((d) => d.frames.length).join(" → "));
          writeFileSync(
            "build/v4/compare-audit.json",
            JSON.stringify(audit, null, 2),
          );
        }
    }
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  writeFileSync(join(out, "index.json"), JSON.stringify(manifest));
  if (existsSync("scripts/gallery-v4.html"))
    writeFileSync(join(out, "index.html"), read("scripts/gallery-v4.html"));
  for (const version of [3, 4]) {
    const rows = audit.filter((v) => v.version === version);
    const sum = {};
    for (const key of [
      "pages",
      "clipped",
      "overlaps",
      "orphans",
      "small",
      "origins",
      "unmatched",
      "collapsed",
      "gaps",
    ])
      sum[key] = rows.reduce((v, r) => v + (r[key].length ?? r[key]), 0);
    console.log(version, sum);
    if(version === 4){
      for(const [kind,count] of Object.entries(sum))
        if(kind!=="pages") assert.equal(count,0,"4.0 gallery: "+kind);
    }
  }
} finally {
  await browser.close();
}
