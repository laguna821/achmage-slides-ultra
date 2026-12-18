// Load the three shipped files in isolation. Only Obsidian and desktop
// built-ins are supplied by the harness. All documents are synthetic.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { existsSync, readFileSync } from "node:fs";
import { brotliDecompressSync, gunzipSync } from "node:zlib";
import { chromium } from "playwright-core";
import { presentationStyles } from "./build-assets.mjs";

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
const urls = [...fonts, ...[...scenes,"mono-dark","oxide-dark"].map((name) => "data:image/webp;base64," +
  readFileSync("src/assets/scenes/" + name + ".webp").toString("base64"))];
const block = css.split("/* ASU visuals:begin */")[1].split("/* ASU visuals:end */")[0];
assert.equal((block.match(/@font-face\{/g) ?? []).length, 3);
assert.equal((block.match(/background-image:url\(/g) ?? []).length, 8);
assert.equal((block.match(/data:/g) ?? []).length, 11);
for (const url of urls) {
  assert.ok(block.includes(url), "Missing source asset");
  assert.ok(!js.includes(url), "Visual payload duplicated in main.js");
}

// Independently recover every shipped model. The source artifacts are the
// original pinned gzip data and the raw signed role weights.
const source = [...read("src/v4/languageData.ts").matchAll(/(?:wasm|ko|en): "([^"]+)"/g)]
  .map(([, encoded]) => gunzipSync(Buffer.from(encoded, "base64")));
source.push(Buffer.from(read("src/v4/roleData.ts").match(/ROLE_DATA="([^"]+)"/)[1], "base64"));
const payloads = [...js.matchAll(/["']([a-zA-Z0-9+/=]{10000,})["']/g)].map(([, s]) => s);
const digits = [...Array(94)].map((_, i) => String.fromCharCode(33+i)).filter(c => !['"', "'", "\\"].includes(c)).join("");
const dictionaries = [...js.matchAll(/["']dict91:(\d+):([^"']+)["']/g)];
assert.equal(dictionaries.length, 2);
for (const [, length, encoded] of dictionaries) {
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
  payloads.push(binary.toString("base64"));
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
    network.push(route.request().url());
    return route.abort();
  });
  await page.goto("https://local.invalid/");
  await page.addStyleTag({ content: css });
  // Chromium has no Node loader. Bridge only the packaged model bytes to the
  // native codec. Synchronous role data was independently decoded above.
  await page.exposeFunction("expand", (encoded) => {
    assert.ok(payloads.includes(encoded));
    return brotliDecompressSync(Buffer.from(encoded, "base64")).toString("base64");
  });
  await page.evaluate(({ role }) => {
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
          window.expand(encode(input)).then((s) => cb(null, decode(s)), cb);
        },
        brotliDecompressSync(input) {
          if (encode(input) !== role.encoded) throw Error("Unexpected role data");
          return decode(role.unpacked);
        },
      };
      if (["node:crypto", "node:path"].includes(name)) return {};
      throw Error("Unexpected import " + name);
    };
  }, { role });
  await page.addScriptTag({ content: js });
  const result = await page.evaluate(async ({ manifest, css, scenes }) => {
    const check = (ok, label) => { if (!ok) throw Error(label); };
    const dir = ".test-config/plugins/custom-install";
    const load = async (styles) => {
      const plugin = new window.module.exports.default();
      plugin.manifest = { ...manifest, dir };
      plugin.app = { vault: { adapter: { read(path) {
        check(path === dir + "/styles.css", "Unexpected file read");
        return Promise.resolve(styles);
      } } } };
      await plugin.onload();
      return plugin;
    };
    for (const invalid of ["", css.replace("data:font/woff2", "data:font/woffX")]) {
      const reason = await load(invalid).then(() => "", (e) => e.message);
      check(reason.includes("styles.css"), "Mismatched installation accepted");
    }
    const plugin = await load(css.replaceAll("\r\n", "\n").replaceAll("\n", "\r\n"));
    const urls = [...css.matchAll(/url\("(data:[^"]+)"\)/g)].map((m) => m[1]);
    const ready = Array.from(document.fonts).filter((f) => f.status === "loaded");
    check(ready.length >= 3, "Host font registration failed");
    const input = "# 작은 정원\n\n작년에는 12그루를 심었다. 올해는 18그루를 심었다.\n\nThe team planted 18 trees in 2025.";
    const options = { host: document, title: "Garden", captureVideoArtifact: true };
    const counts = [];
    for (const [index, key] of scenes.entries()) {
      const settings = { ...plugin.settings, semanticSelection: "baseline", defaultTheme: key, tier3WashMode:"light", cacheLayouts: false };
      plugin.renderer.updateSettings(settings);
      document.body.innerHTML = '<div class="achmage-settings-tab"><button class="asu-preset" data-theme="' + key +
        '"><div class="asu-plate"></div></button></div>';
      const photo = urls[index + 3];
      check(getComputedStyle(document.querySelector(".asu-plate")).backgroundImage.includes(photo), key + " thumbnail");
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
      frame.srcdoc = deck.html;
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
    }
    plugin.renderer.updateSettings({ ...plugin.settings, defaultTheme:"bloom" });
    const override = urls[4];
    plugin.renderer.setTier3ResolvedOverrides({ bloom: override });
    const custom = await plugin.renderer.renderMeasured(input, plugin.app.vault, options);
    check(custom.html.includes(override) && custom.videoArtifactDraft.sharedCss.includes(override), "Local override");
    for (const cleanup of window.cleanups.reverse()) cleanup();
    return { counts, hostFonts: ready.length, analyzed: window.analyzed };
  }, { manifest, css, scenes });
  assert.ok(result.analyzed > 0, "No successful analysis in the shipped worker");
  assert.deepEqual(network, []);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ installation, total: Object.values(installation).reduce((n, item) => n + item.bytes, 0),
    models: 4, fonts: 3, scenes: 8, network: network.length, ...result }, null, 2));
} finally {
  await browser.close();
}
