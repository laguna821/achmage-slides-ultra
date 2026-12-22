// Load the three shipped files in isolation. Only Obsidian and desktop
// built-ins are supplied by the harness. All documents are synthetic.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { chromium } from "playwright-core";
import { presentationStyles } from "./build-assets.mjs";
import { studioPackage } from "./build-studio.mjs";

const read = (path) => readFileSync(path, "utf8");
const files = ["main.js", "styles.css", "manifest.json"];
const installation = Object.fromEntries(files.map((name) => {
  const bytes = readFileSync(name);
  return [name, { bytes: bytes.length, sha256: createHash("sha256").update(bytes).digest("hex") }];
}));
const js = read(files[0]), css = read(files[1]), manifest = JSON.parse(read(files[2]));
assert.ok(files.every(name => installation[name].bytes > 0));
assert.ok(css.replaceAll("\r\n", "\n") === presentationStyles().css, "Rebuild styles.css");
const scenes = ["signature", "hallym", "spectrum", "bloom", "mono", "oxide"];
const fonts = [...(read("src/assets/fonts.generated.ts") + read("src/v2/fonts.ts"))
  .matchAll(/data:font\/woff2;base64,[a-zA-Z0-9+/=]+/g)].map(([url]) => url);
assert.equal(fonts.length, 3);
const names = [...scenes, "mono-dark", "oxide-dark", "signature-dark", "hallym-dark", "spectrum-light", "bloom-dark"];
const images = names.map(name => readFileSync("src/assets/scenes/" + name + ".webp"));
const imageBytes = images.reduce((n, image) => n + image.length, 0);
assert.ok(imageBytes <= 1_050_000, "Offline background budget exceeded");
const urls = [...fonts, ...images.map(image => "data:image/webp;base64," + image.toString("base64"))];
const block = css.replaceAll("\r\n", "\n").split("/* ASU visuals:begin */")[1].split("/* ASU visuals:end */")[0];
const packed = [...block.matchAll(/^\/\* (font\/woff2|image\/webp|ko-prefix) dict91:(\d+):(.+) \*\/$/gm)];
assert.equal(packed.length, urls.length + 1);
const digits = [...Array(94)].map((_, i) => String.fromCharCode(33+i)).filter(c => !['"', "'", "\\"].includes(c)).join("");
function recover(length, encoded) {
  const binary = Buffer.alloc(Number(length));
  assert.equal(encoded.length, Math.ceil(8 * binary.length / 13) * 2);
  for (let j=0; j < encoded.length; j += 2) {
    const bits = digits.indexOf(encoded[j]) + digits.indexOf(encoded[j+1]) * 91;
    assert.ok(bits >= 0 && bits < 8192);
    const offset = j/2 * 13;
    for (let b=0; b<13; b++) {
      const k=offset+b;
      if (k < binary.length * 8) binary[k>>3] |= (bits >> b & 1) << (k%8);
      else assert.equal(bits >> b & 1, 0);
    }
  }
  return binary;
}
const resources = packed.map(([, kind, size, data]) => ({
  kind, bytes: recover(size, data.replaceAll("* /", "*/")),
}));
for (const [i, url] of urls.entries()) {
  const resource = resources[i];
  assert.equal("data:" + resource.kind + ";base64," + resource.bytes.toString("base64"), url);
  assert.ok(!js.includes(url), "Visual payload duplicated in main.js");
}
const prefix = resources[urls.length];
assert.equal(prefix.kind, "ko-prefix");
for (const {bytes} of Object.values(installation)) assert.ok(bytes < 5_000_000, "Sync file budget exceeded");

// Every binary table in the plugin must be a JSON literal from the corresponding
// checked-in module or the lockfile-pinned KaTeX font metrics. Never run input.
const tables = [...js.matchAll(/["']table91:(\d+):([^"']+)["']/g)];
const catalog = [...read("src/v3/selectionIndex.ts").replaceAll("\r\n","\n")
  .matchAll(/^export const (\w+): [^\n]+? = ([\s\S]*?);$/gm)].map(([, key, value]) => [key, JSON.parse(value)]);
catalog.push(["maps", JSON.parse(read("src/v3/geodata.ts").split("export const maps=")[1].trim())]);
catalog.push(["metrics", JSON.parse(read("node_modules/katex/dist/katex.mjs")
  .split("var fontMetricsData = ")[1].split("\n};")[0] + "\n}")]);
const verified = new Set();
const syncTables = tables.map(([, length, encoded]) => {
  const bytes = recover(length, encoded);
  const raw = brotliDecompressSync(bytes);
  const match = catalog.find(([, value]) => JSON.stringify(value) === raw.toString());
  assert.ok(match, "Non-canonical offline table");
  verified.add(match[0]);
  return { encoded: bytes.toString("base64"), unpacked: raw.toString("base64") };
});
for (const name of ["rules", "recipes", "maps", "metrics"]) assert.ok(verified.has(name), name);

// Independently recover every shipped model. The source artifacts are the
// original pinned gzip data and the raw signed role weights.
const source = [...read("src/v4/languageData.ts").matchAll(/(?:wasm|ko|en): "([^"]+)"/g)]
  .map(([, encoded]) => gunzipSync(Buffer.from(encoded, "base64")));
source.push(Buffer.from(read("src/v4/roleData.ts").match(/ROLE_DATA="([^"]+)"/)[1], "base64"));
const payloads = [...js.matchAll(/["']([a-zA-Z0-9+/=]{10000,})["']/g)].map(([, s]) => s);
// Verify the deployment archive byte-for-byte separately from the 4 models.
const { packed: studio } = await studioPackage();
assert.equal(Buffer.from(studio, "base64")[9], 255, "Archive must use a platform-neutral gzip header");
assert.equal(payloads.filter(p=>p===studio).length, 1, "Expected the matching Studio distribution");
payloads.splice(payloads.indexOf(studio),1);
const dictionaries = [...js.matchAll(/["']dict91:(\d+):([^"']+)["']/g)];
assert.equal(dictionaries.length, 2);
for (const [, length, encoded] of dictionaries) {
  const part = recover(length, encoded);
  const ko = Buffer.concat([prefix.bytes, part]);
  payloads.push((ko.equals(source[1]) ? ko : part).toString("base64"));
}
assert.equal(payloads.length, 4);
assert.equal(source.length, 4);
let role;
for (const encoded of payloads) {
  const bytes = Buffer.from(encoded, "base64");
  let decoded = source[1]?.equals(bytes) ? bytes : brotliDecompressSync(bytes);
  if (decoded !== bytes && decoded.length > 1000000) {
    const size = decoded.readUInt32LE();
    assert.equal(size % 16, 0);
    const lex = Buffer.alloc(size);
    for (let j = 0; j < size; j++) lex[j] = decoded[4 + (j%16)*(size/16) + Math.floor(j/16)];
    const m = JSON.parse(decoded.subarray(4+size));
    assert.deepEqual(Object.keys(m.wordNet), ["adjective", "noun", "verb"]);
    for (const k of Object.keys(m.wordNet)) {
      const { default: original } = await import("../node_modules/wink-eng-lite-web-model/dist/wn-" + k + "-exceptions.js");
      assert.deepEqual(m.wordNet[k], { ...original });
    }
    delete m.wordNet;
    assert.equal(m["eng-core-web-model.json"].lexicon, "");
    m["eng-core-web-model.json"].lexicon = lex.toString("base64");
    decoded = Buffer.from(JSON.stringify(m));
  }
  const index = source.findIndex((x) => x?.equals(decoded));
  assert.ok(index >= 0, "Unexpected or altered model");
  if (index === 3) role = { encoded, unpacked: decoded.toString("base64") };
  source[index] = null;
}
assert.ok(source.every((x) => x === null));
const executablePath = [
  process.env.ACHMAGE_BROWSER, process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((x) => x && existsSync(x));
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage({ offline: true, serviceWorkers: "block" });
  const network = [], errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("**/*", (route) => {
    if (route.request().url() === "https://local.invalid/")
      return route.fulfill({ contentType: "text/html", body: "<!doctype html><body></body>" });
    // Keep the multi-megabyte fixtures off the browser automation JSON pipe.
    // Only these exact local routes are fulfilled. All other requests fail.
    if (route.request().url() === "https://local.invalid/main.js")
      return route.fulfill({ contentType: "text/javascript; charset=utf-8", body: js });
    if (route.request().url() === "https://local.invalid/styles.css")
      return route.fulfill({ contentType: "text/css; charset=utf-8", body: css });
    if (route.request().url() === "https://local.invalid/references.json")
      return route.fulfill({ json: urls });
    if (route.request().url() === "https://local.invalid/expand" && route.request().method() === "POST") {
      // Chromium has no Node loader. Only bridge the verified binary models.
      const packed = route.request().postDataBuffer();
      assert.ok(packed && payloads.includes(packed.toString("base64")));
      return route.fulfill({ contentType: "application/octet-stream", body: brotliDecompressSync(packed) });
    }
    network.push(route.request().url());
    return route.abort();
  });
  await page.goto("https://local.invalid/");
  await page.evaluate(async () => {
    const style=document.createElement("style");
    style.textContent=await (await fetch("/styles.css")).text();
    document.head.append(style);
    window.fixtureCss=style.textContent;
  });
  await page.evaluate(({ role, syncTables }) => {
    window.activeDocument = document;
    Object.defineProperty(Document.prototype, "win", { get() { return this.defaultView; } });
    window.createEl = (tag) => document.createElement(tag);
    window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    window.module = { exports: {} };
    window.cleanups = [];
    window.analyzed = 0;
    window.Worker = class extends Worker {
      constructor(...args) {
        super(...args);
        this.addEventListener("message", (e) => {
          if (e.data.result?.length) window.analyzed++;
        });
      }
    };
    const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
    function encode(bytes) {
      let binary = "";
      for (let i = 0; i < bytes.length; i += 8192)
        binary += String.fromCharCode(...bytes.subarray(i, i + 8192));
      return btoa(binary);
    }
    const host = {
      Plugin: class {
        register(cb) { window.cleanups.push(cb); }
        loadData() { return null; }
        saveData() {}
        addCommand() {}
        registerEvent() {}
        registerView() {}
        addSettingTab() {}
        addRibbonIcon() {}
      },
      ItemView: class {}, PluginSettingTab: class {}, FuzzySuggestModal: class {},
      TFile: class {}, FileSystemAdapter: class {}, Modal: class {},
      normalizePath: (s) => s,
    };
    window.require = (name) => {
      if (name === "obsidian") return host;
      if (name === "node:zlib") return {
        brotliDecompress(input, cb) {
          fetch("/expand", { method:"POST", body:input }).then(response => {
            if (!response.ok) throw Error("Model bridge failed");
            return response.arrayBuffer();
          }).then(bytes => cb(null, new Uint8Array(bytes)), cb);
        },
        brotliDecompressSync(input) {
          const encoded = encode(input);
          const found = [role, ...syncTables].find(table => table.encoded === encoded);
          if (!found) throw Error("Unknown synchronous input");
          return decode(found.unpacked);
        },
      };
      if (["node:crypto", "node:path"].includes(name)) return {};
      throw Error("Unexpected import " + name);
    };
  }, { role, syncTables });
  await page.addScriptTag({ url: "/main.js" });
  assert.deepEqual(errors, [], "The installed bundle must load before testing its stylesheet");
  const result = await page.evaluate(async ({ manifest, scenes, names }) => {
    const css=window.fixtureCss;
    const urls=await (await fetch("/references.json")).json();
    const check = (ok, label) => { if (!ok) throw Error(label); };
    const dir = ".test-config/plugins/custom-install";
    const load = async (styles) => {
      const plugin = new window.module.exports.default();
      plugin.manifest = { ...manifest, dir };
      plugin.app = { vault: { on() {}, adapter: { read(path) {
        check(path === dir + "/styles.css", "Unexpected file read");
        return Promise.resolve(styles);
      } } } };
      await plugin.onload();
      return plugin;
    };
    for (const invalid of ["", css.replace("font/woff2", "font/woffX"), css.replace("image/webp", "image/bad!"),
      css.replace("ko-prefix", "ko-damaged")]) {
      const reason = await load(invalid).then(() => "", (e) => e.message);
      check(reason.includes("styles.css"), "Expected styles.css rejection, got " + (reason || "no error"));
    }
    // Instrument only WebP conversion. Do not count fonts or model work.
    let conversions = 0, nativeScenes = 0;
    const isScene = binary => binary.startsWith("RIFF") && binary.slice(8, 12) === "WEBP";
    const native = Uint8Array.prototype.toBase64;
    if (native) Uint8Array.prototype.toBase64 = function(...args) {
      if (isScene(String.fromCharCode(...this.subarray(0, 12)))) {
        conversions++;
        nativeScenes++;
      }
      return native.apply(this, args);
    };
    const encode = window.btoa;
    window.btoa = (binary) => {
      if (isScene(binary)) conversions++;
      return encode.call(window, binary);
    };
    const plugin = await load(css.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"));
    const startupScenes = conversions;
    check(startupScenes === 0, "Startup must not convert an unopened theme");
    const visual = Array.from(document.querySelectorAll("style"), s => s.textContent)
      .find(s => s.includes('data:font/woff2;base64,'));
    check(visual && (visual.match(/@font-face\{/g) ?? []).length === 3, "Host font rules");
    check(!visual.includes("data:image/webp"), "Host must not preload all scenes");
    const used = [...visual.matchAll(/url\("(data:[^"]+)"\)/g)].map(m => m[1]);
    check(used.length === 3 && used.every((url,i) => urls[i] === url), "Reconstructed host fonts");
    const ready = Array.from(document.fonts).filter((f) => f.status === "loaded");
    check(ready.length >= 3, "Host font registration failed");
    const current = plugin.settings.tier3WashMode;
    const thumbnails = new Set();
    for (const mode of ["light", "dark", "auto"]) {
      // Exercise the original binary-string fallback on hosts with both paths.
      if (native && mode === "dark") Uint8Array.prototype.toBase64 = undefined;
      plugin.settings.tier3WashMode = mode;
      for (const key of scenes) {
        const dark = mode === "dark" || (mode === "auto" && ["signature","hallym","spectrum","oxide"].includes(key));
        const name = key === "spectrum" ? (dark ? key : "spectrum-light") : dark ? key + "-dark" : key;
        const url = plugin.sceneThumbnail(key);
        check(url === urls[3 + names.indexOf(name)], mode + " " + key + " thumbnail bytes");
        thumbnails.add(url);
        check(plugin.sceneThumbnail(key) === url && conversions === thumbnails.size, "Lazy scene cache: " + name);
        const image = new Image();
        image.src = url;
        await image.decode();
        check(image.naturalWidth === 1672 && image.naturalHeight === 941, name + " dimensions");
      }
    }
    window.btoa = encode;
    if (native) Uint8Array.prototype.toBase64 = native;
    check(nativeScenes === (native ? scenes.length : 0), "Unexpected native conversion count");
    plugin.settings.tier3WashMode = current;
    check(thumbnails.size === names.length, "Missing or duplicated theme background");
    const input = "# 작은 정원\n\n작년에는 12그루를 심었다. 올해는 18그루를 심었다.\n\nThe team planted 18 trees in 2025.";
    const options = { host: document, title: "Garden", captureVideoArtifact: true };
    const counts = [];
    for (const [index, key] of scenes.entries()) {
      const settings = { ...plugin.settings, semanticSelection: "baseline", defaultTheme: key,
        tier3WashMode: key === "spectrum" ? "dark" : "light", cacheLayouts: false };
      plugin.renderer.updateSettings(settings);
      const photo = urls[index + 3];
      const deck = await plugin.renderer.renderMeasured(input, plugin.app.vault, options);
      const video = deck.videoArtifactDraft;
      check(video.frames.length === deck.slideCount && deck.slideCount > 0, key + " frames");
      const expected = [urls[0], urls[1], photo];
      if (index === 2 || index === 3) expected.push(urls[2]);
      for (const source of [deck.html, video.sharedCss]) {
        for (const url of expected) check(source.includes(url), key + " asset missing");
        check(!source.includes("styles.css"), key + " depends on installed stylesheet");
      }
      const frame = document.createElement("iframe");
      const ready = new Promise((resolve) => { frame.onload = resolve; });
      // Load the actual offline HTML as a file without a multi-MB srcdoc attribute.
      const url = URL.createObjectURL(new Blob([deck.html], {type:"text/html;charset=utf-8"}));
      frame.src = url;
      document.body.appendChild(frame);
      await ready;
      const doc = frame.contentDocument;
      await Promise.all([...doc.fonts].map((face) => face.load()));
      check(doc.fonts.size === expected.length - 1, key + " exported fonts");
      const image = new Image();
      image.src = photo;
      await image.decode();
      check(image.naturalWidth > 0 && doc.querySelector(".sheet"), key + " exported slide");
      counts.push(deck.slideCount);
      frame.remove();
      URL.revokeObjectURL(url);
    }
    plugin.renderer.updateSettings({ ...plugin.settings, defaultTheme:"bloom" });
    const override = urls[4];
    plugin.renderer.setTier3ResolvedOverrides({ bloom: override });
    const custom = await plugin.renderer.renderMeasured(input, plugin.app.vault, options);
    check(custom.html.includes(override) && custom.videoArtifactDraft.sharedCss.includes(override), "Local override");
    for (const cleanup of window.cleanups.reverse()) cleanup();
    check(!Array.from(document.querySelectorAll("style")).some(s => s.textContent === visual),
      "Host styles survived unload");
    return { counts, hostFonts: ready.length, analyzed: window.analyzed, startupScenes, conversions, nativeScenes };
  }, { manifest, scenes, names });
  assert.ok(result.analyzed > 0, "No successful analysis in the shipped worker");
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ installation, total: Object.values(installation).reduce((n, item) => n + item.bytes, 0),
    models: 4, fonts: 3, scenes: names.length, imageBytes, network: network.length, ...result }, null, 2));
} finally {
  await browser.close();
}
