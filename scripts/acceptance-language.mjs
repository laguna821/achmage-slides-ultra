import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import { desktopAssets, presentationStyles } from "./build-assets.mjs";

// Independently authored synthetic projections. No notes, attachments or corpus.
const texts = [
  "독자는 밥을 먹었다.",
  "The gardeners planted trees.",
  "🌱 씨앗이 컸다.",
  "GPS가 3초마다 데이터를 보낸다.",
  "Pilots don't fly today.",
  "각성이 되었어.",
  "하늘을 봤다.",
  "  A gardener \ufffc planted seeds.  ",
  "\ufffc  산 너머로 \ufffc 해가 떴다.\ufffc",
  "푸른 잎이 돋는다. 바람도 분다!",
  "연못에는 작은 물고기와 올챙이가 산다.",
  "동생은 맛있는 밥을 먹고 이를 닦았다.",
  "“비가 온다”고 아이가 말했다.",
  "첫 마디를 쓴 후, 작곡가는 악보를 덮었다.",
  "금요일 오후 2시에 만나요.",
  "이상하다고 생각하지 않았다.",
  "일곱 살에 그림을 그리기 시작했다.",
  "이번 달 개수는 1,234개였고 다음 달은 890개였다.",
  "한 장에 3.25달러를 썼다.",
  "겨울을 준비할 수 없었다.",
  "이름을  써\t주세요.\r\n고맙습니다.",
  "We won’t ask twice!",
  "I see the sea. I see the sea.",
  "Cannot    stop.\r\nWill\tstop.",
  "The steel bridge is nearly 1.5 km long.",
  "First, wash the rice. Then add water.",
  "The price rose from $3.50 to $4.75.",
  "If Alice’s plan hasn’t started, please check.",
  "From 2019 to 2023, seven new trails opened.",
  "☂️ Coffee ☕️ cups cost €2.50 – $2.75.",
  "Café, café, cafe\u0301.",
  "The children read books in São Paulo.",
  "→ Pilot A는 지연. The crew arrived safely.",
  "새 이름을 지었다. A child named the bird Sky.",
  "“The tide is coming,” 그가 외쳤다.",
  "🌳친구들이 걸었다. 'Let's return!'",
  "옵션 A가 1.5% 증가했지만 API는 그대로다.",
  "선반A에는 빵이 없고 선반B에는 케이크가 있다.",
  "쪽지 \ufffc\ufffc ends here.",
  "", " \n\t", "\ufffc", "🎨 42", "東京",
  "The shop closed. ".repeat(260) + "🌙",
];
const target = "build/v4/p026/models";
const sha = (value) => createHash("sha256").update(value).digest("hex");
const stamp = (ms) => Math.round(ms * 10) / 10;

async function bundle(platform, desktop = false) {
  const node = platform === "node";
  const result = await build({
    stdin: {
      resolveDir: process.cwd(),
      contents: node ? 'export * from "./src/v4/language"; export { rankRole } from "./src/v4/roles";' +
        (desktop ? 'export { installLexicon, unpackDictionary } from "./src/assets/desktop";' : "")
        : 'import * as api from "./src/v4/language"; window.language = api;',
    },
    bundle: true, write: false, target: "es2022",
    plugins: desktop ? [desktopAssets(presentationStyles())] : [],
    charset: "utf8", minify: true, platform, format: node ? "cjs" : "esm",
  });
  assert.equal(result.outputFiles.length, 1);
  const { contents, text } = result.outputFiles[0];
  assert.ok(contents.length < 4_500_000);
  const checked = desktop ? text.replace('require("node:zlib")', "") : text;
  assert.doesNotMatch(checked, /\b(?:fetch|eval|Function|importScripts|require)\s*\(|\bXMLHttpRequest\b/);
  for (const notice of [
    "Garu 0.15.8", "Apache License", "CC BY-SA 2.0 KR", "GRAYPE Systems",
    "UD_Korean-Kaist", "UD_Korean-GSD", "UD_English-EWT", "CC BY-SA 4.0",
  ])
    assert.ok(text.includes(notice), notice);
  return { text, bytes: contents.length, hash: sha(contents) };
}

function inspect(rows) {
  assert.equal(rows.length, texts.length);
  let count = 0;
  for (let i = 0; i < texts.length; i++) {
    const t = texts[i], seen = new Uint8Array(t.length);
    let last = 0;
    for (const m of rows[i]) {
      assert.ok(Number.isInteger(m.start) && Number.isInteger(m.end));
      assert.ok(m.start >= last && m.start < m.end && m.end <= t.length, "bounds " + i);
      assert.equal(t.slice(m.start, m.end), m.text);
      assert.doesNotMatch(m.text, /\ufffc|^[\udc00-\udfff]|[\ud800-\udbff]$/u);
      assert.ok(["ko", "en", "other"].includes(m.language) && m.tag);
      seen.fill(1, m.start, m.end);
      last = m.start;
      count++;
    }
    for (let k = 0; k < t.length; k++) {
      if (!/[\s\ufffc]/u.test(t[k])) assert.ok(seen[k], "missing coverage " + i + " at " + k);
    }
  }
  const compact = (i) => rows[i].map((m) => [m.text, m.tag, m.start, m.end]);
  assert.deepEqual(compact(0), [
    ["독자", "NNG", 0, 2], ["는", "JX", 2, 3], ["밥", "NNG", 4, 5],
    ["을", "JKO", 5, 6], ["먹", "VV", 7, 8], ["었", "EP", 8, 9],
    ["다", "EF", 9, 10], [".", "SF", 10, 11],
  ]);
  assert.deepEqual(compact(1), [
    ["The", "DET", 0, 3], ["gardeners", "NOUN", 4, 13], ["planted", "VERB", 14, 21],
    ["trees", "NOUN", 22, 27], [".", "PUNCT", 27, 28],
  ]);
  assert.equal(rows[1][2].lemma, "plant");
  assert.deepEqual(compact(2).slice(1, 5), [
    ["씨앗", "NNG", 3, 5], ["이", "JKS", 5, 6], ["컸", "VA", 7, 8], ["컸", "EP", 7, 8],
  ]);
  assert.deepEqual(compact(3).slice(0, 3), [
    ["GPS", "PROPN", 0, 3], ["가", "JKS", 3, 4], ["3", "SN", 5, 6],
  ]);
  assert.equal(rows[4].find((m) => m.lemma === "not")?.tag, "PART");
  assert.deepEqual(compact(5)[0], ["각성", "NNG", 0, 6]);
  assert.equal(rows[6].find((m) => m.lemma === "보")?.text, "봤");
  assert.ok(rows[32].some((m) => m.tag === "JX") && rows[32].some((m) => m.tag === "VERB"));
  return count;
}

const cjs = await bundle("node");
const esm = await bundle("browser");
assert.equal(cjs.hash, (await bundle("node")).hash);
mkdirSync(target, { recursive: true });
const filename = resolve(target, "language-acceptance.cjs");
writeFileSync(filename, cjs.text);
const api = createRequire(import.meta.url)(filename);
const start = performance.now();
const rows = await api.tagPassages(texts);
const cold = stamp(performance.now() - start);
const warmStart = performance.now();
const repeat = await api.tagPassages(texts);
const warm = stamp(performance.now() - warmStart);
api.closeLanguage();
const count = inspect(rows);
assert.deepEqual(rows, repeat);
assert.deepEqual(await api.tagPassages([]), []);
assert.ok(api.LEX_VERSION);
await assert.rejects(api.tagPassages(texts, AbortSignal.abort()), { name: "AbortError" });
const canceled = new AbortController();
const first = api.tagPassages(texts, canceled.signal);
const next = api.tagPassages([texts[1]]);
canceled.abort();
await assert.rejects(first, { name: "AbortError" });
assert.deepEqual(await next, [rows[1]]);
api.closeLanguage();

// Run the actual desktop data transform and Node decoder against the original
// gzip fixtures. Exercise English-first, then Korean, cancellation and restart.
const desktop = await bundle("node", true);
const packedFile = resolve(target, "language-desktop.cjs");
writeFileSync(packedFile, desktop.text);
const packed = createRequire(import.meta.url)(packedFile);
// This isolated bundle has no Plugin.onload. Supply the very same installed
// dictionary prefix, then compare the analyzer against the original gzip data.
const css = readFileSync("styles.css", "utf8").replaceAll("\r\n", "\n");
assert.equal(css, presentationStyles().css, "Mismatched desktop data");
const prefix = /^\/\* ko-prefix (dict91:\d+:.+) \*\/$/m.exec(css);
assert.ok(prefix, "Missing installed Korean dictionary prefix");
packed.installLexicon(packed.unpackDictionary(prefix[1].replaceAll("* /", "*/")));
assert.deepEqual(await packed.tagPassages([texts[1]]), [rows[1]]);
assert.deepEqual(await packed.tagPassages(texts), rows);
for (const row of rows) {
  const tags = row.map((token) => token.tag);
  for (const [i, token] of row.entries())
    assert.equal(packed.rankRole(tags, i, token.language), api.rankRole(tags, i, token.language));
}
packed.closeLanguage();
const interrupted = packed.tagPassages(texts);
packed.closeLanguage();
await assert.rejects(interrupted, { name: "AbortError" });
assert.deepEqual(await packed.tagPassages([texts[0]]), [rows[0]]);
packed.closeLanguage();

const executablePath = [
  process.env.ACHMAGE_BROWSER, process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((x) => x && existsSync(x));
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const context = await browser.newContext({ offline: true, serviceWorkers: "block" });
  const requests = [];
  context.on("request", (request) => requests.push(request.url()));
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.evaluate(() => {
    const NativeWorker = window.Worker;
    window.localWorkers = [];
    window.Worker = class extends NativeWorker {
      constructor(url, options) {
        super(url, options);
        window.localWorkers.push(String(url));
      }
    };
  });
  await page.addScriptTag({ type: "module", content: esm.text });
  await page.waitForFunction(() => !!window.language);
  assert.equal(page.workers().length, 0);
  const result = await page.evaluate(async (input) => {
    const t = performance.now();
    const rows = await window.language.tagPassages(input);
    const u = performance.now();
    const again = await window.language.tagPassages(input);
    const v = performance.now();
    return { rows, cold: u - t, warm: v - u, same: JSON.stringify(rows) === JSON.stringify(again) };
  }, texts);
  assert.equal(page.workers().length, 1);
  assert.equal(result.same, true);
  assert.deepEqual(result.rows, rows);
  if (process.argv.includes("--idle")) {
    await page.workers()[0].waitForEvent("close", { timeout: 36_000 });
    assert.equal(page.workers().length, 0);
  }
  const stopped = await page.evaluate(async (input) => {
    const { tagPassages, closeLanguage } = window.language;
    const errorName = (e) => e.name;
    const abort = new AbortController();
    const first = tagPassages(input).catch(errorName);
    const queued = tagPassages(input, abort.signal).catch(errorName);
    abort.abort();
    closeLanguage();
    const restart = tagPassages([input[0]]);
    const results = await Promise.all([first, queued, restart]);
    closeLanguage();
    return results;
  }, texts);
  assert.deepEqual(stopped, ["AbortError", "AbortError", [rows[0]]]);
  const noWorker = await page.evaluate(async (input) => {
    Object.defineProperty(window, "Worker", { value: undefined });
    const rows = await window.language.tagPassages(input);
    window.language.closeLanguage();
    Object.defineProperty(window, "WebAssembly", { value: undefined });
    const error = await window.language.tagPassages([input[0]]).catch((e) => e.message);
    window.language.closeLanguage();
    return { rows, error };
  }, texts);
  assert.deepEqual(noWorker.rows, rows);
  assert.equal(noWorker.error, "Offline language analysis unavailable");
  assert.equal(page.workers().length, 0);
  const local = await page.evaluate(() => window.localWorkers);
  assert.ok(local.length >= 2 && local.every((url) => url.startsWith("blob:")));
  const external = requests.filter((url) => !local.includes(url));
  assert.deepEqual(external, []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({
    version: api.LEX_VERSION, passages: texts.length, tokens: count, digest: sha(JSON.stringify(rows)),
    node: { version: process.version, bytes: cjs.bytes, cold, warm, hash: cjs.hash },
    desktop: { bytes: desktop.bytes, hash: desktop.hash, identical: true },
    browser: { version: browser.version(), bytes: esm.bytes, cold: stamp(result.cold), warm: stamp(result.warm), hash: esm.hash },
    network: external.length, localWorkers: local.length, idleChecked: process.argv.includes("--idle"),
  }, null, 2));
} finally {
  await browser.close();
}
