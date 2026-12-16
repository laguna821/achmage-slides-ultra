import assert from "node:assert/strict";
import { build } from "esbuild";
import { harness } from "./acceptance-v5-view.mjs";

const { page, browser, errors, requests } = await harness();
try {
  const migration = await page.evaluate(async () => {
    const previous = (version, tag) => ({
      settingsVersion: version, externalImages: true,
      slideEdits: { "note.md": { missing: { 0: { text: { 0: tag } } } } },
      groupPreferences: { "note.md": { absent: { pinned: true } } },
      figureEdits: { "note.md": { lost: { labels: [tag] } } },
    });
    const input = {
      ...previous(13, "v13"), externalImages: false,
      upgradeSnapshot: previous(12, "v12"), priorUpgradeSnapshot: previous(11, "v11"),
    };
    const s = migrate(input);
    s.slideEdits["note.md"].missing[0].text[0] = "active";
    s.figureEdits["note.md"].lost.labels[0] = "active";
    s.groupPreferences["note.md"].absent.pinned = false;
    const restored = [false, true, 2].map(index => {
      const x = swapSnapshot(migrate(JSON.parse(JSON.stringify(s))), index);
      const y = swapSnapshot(x, index);
      return [x.slideEdits["note.md"].missing[0].text[0], x.figureEdits["note.md"].lost.labels[0],
        x.groupPreferences["note.md"].absent.pinned, x.externalImages,
        y.slideEdits["note.md"].missing[0].text[0], y.externalImages];
    });
    const deck = await compose("# Note\n\nActual text.", {}, s, {},
      { sourcePath: "note.md", editable: true, livePreview: true });
    return {
      version: s.settingsVersion, fresh: migrate(null).externalImages,
      noFlag: migrate({ settingsVersion: 13 }).externalImages, restored,
      held: deck.heldKeys.sort(), holds: deck.layoutStats.held,
      untouched: !deck.html.includes("active</") && !!s.slideEdits["note.md"].missing,
      nested: !!s.upgradeSnapshot?.upgradeSnapshot,
    };
  });
  assert.deepEqual(migration, {
    version: 14, fresh: true, noFlag: true,
    restored: ["v13", "v12", "v11"].map(tag => [tag, tag, true, false, "active", false]),
    held: ["absent", "lost", "missing"], holds: 3, untouched: true, nested: false,
  });
  console.log("Settings 13 to 14 and three independent edit backups passed.");
  const linked = await page.evaluate(async () => {
    const text = "# Test\n\n## Section\n\nA sentence remains.";
    const options = { sourcePath:"local.md", editable:true, livePreview:true };
    const settings = { ...defaults, defaultTheme:"hallym", tier3Backgrounds:true };
    const local = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO5+2vcAAAAASUVORK5CYII=";
    const first = await compose(text, {}, settings, {hallym:local,mark:local}, options);
    const key = first.plans.find(p=>p?.groupId&&!p.locked&&!p.provisional)?.groupId;
    if(!key)throw Error("Missing control group");
    const saved = { ...settings, groupPreferences:{"local.md":{[key]:{approved:["unavailable"]}}} };
    const checked = await compose(text, {}, saved, {}, options);
    return [checked.heldKeys.includes(key),first.media.local.included];
  });
  assert.deepEqual(linked,[true,2]);
  const media = await page.evaluate(async () => {
    const calls = [];
    const file = { name: "local.png", path: "local.png", stat: { mtime: 1, size: 17 } };
    const png = document.createElement("canvas");
    const bytes = Uint8Array.from(atob(png.toDataURL().split(",")[1]), c => c.charCodeAt(0));
    const vault = {
      getName: () => "test-media", getFileByPath: path => path === file.path ? file : null,
      readBinary: async () => bytes.buffer,
    };
    const off = attachMediaEvents(vault, undefined, async url => {
      const u = new URL(url);
      calls.push(u.hostname);
      if (u.pathname === "/broken") throw Error("offline");
      return { status: 200, headers: { "Content-Type": u.pathname === "/wrong" ? "text/html" : "image/png" },
        arrayBuffer: bytes.buffer };
    });
    const local = "![[local.png]]\n\n![[missing.png]]";
    const mixed = [
      local, "![](https://images.example/secret?q=token)", "![](https://images.example/secret?q=token)",
      "![](https://images.example/broken)", "![](https://images.example/wrong)",
      "![](https://user:passwd@private.example/secret)", "![](http://127.0.0.1/secret)",
      "[Clip](https://youtu.be/aqz-KE-bpKQ?t=2)",
      "`![](https://never.example/secret)`",
    ].join("\n\n");
    const read = async (text, settings = {}, options = {}) => {
      const deck = await compose(text, vault, { ...defaults, layoutEngine:"blocks", ...settings }, {},
        { sourcePath: "test.md", ...options });
      const html = new DOMParser().parseFromString(deck.html, "text/html");
      return {
        report: deck.media, cache: deck.layoutStats.storage,
        imgs: html.querySelectorAll("img.asu-media").length,
        posters: html.querySelectorAll(".asu-poster[style]").length,
        denied: /passwd|q=token|images\.example|private\.example/.test(deck.html + JSON.stringify(deck.videoArtifactDraft)),
        frames: deck.videoArtifactDraft?.frames.length, slides: deck.slideCount,
      };
    };
    // Production semantic mode must not fetch anything, even with a media provider.
    const safety = await read(mixed.slice(local.length), {layoutEngine:"semantic",semanticSelection:"combined",externalImages:true});
    const earlyCalls=calls.length;
    const first = await read(mixed, {}, { livePreview: true, editable: true });
    const capture = await read(mixed, {}, { captureVideoArtifact: true });
    const disabled = await read(mixed, { externalImages: false });
    off();
    const offline = await read(mixed);
    const plain = await read(local);
    const hit = await read(local);
    return { safety,earlyCalls,first, capture, disabled, offline, plain, hit, calls: calls.sort() };
  });
  const counts = (loaded, failed, blocked, cached = 0) =>
    ({ loaded, included: loaded, failed, blocked, cached });
  const domains = { "images.example": 3, "private.example": 1, "127.0.0.1": 1, "i.ytimg.com": 1 };
  assert.equal(media.earlyCalls,0);
  assert.deepEqual(media.safety.report, {
    externalImages:false, domains,local:counts(0,0,0),external:counts(0,0,5),poster:counts(0,0,1),
  });
  assert.deepEqual(media.first.report, {
    externalImages: true, domains, local: counts(1, 1, 0), external: counts(1, 2, 2), poster: counts(1, 0, 0),
  });
  assert.deepEqual(media.capture.report, {
    externalImages: true, domains, local: counts(1, 1, 0, 1), external: counts(1, 2, 2, 1), poster: counts(1, 0, 0, 1),
  });
  assert.equal(media.capture.frames, media.capture.slides);
  for (const row of [media.first, media.capture]) {
    assert.deepEqual([row.imgs, row.posters, row.denied], [3, 1, false]);
  }
  for (const row of [media.disabled, media.offline]) {
    assert.deepEqual([row.imgs, row.posters, row.denied], [1, 0, false]);
    assert.deepEqual(row.report, {
      externalImages: row === media.offline, domains, local: counts(1, 1, 0, Number(row === media.disabled)),
      external: counts(0, 0, 5), poster: counts(0, 0, 1),
    });
  }
  assert.equal(media.hit.cache, "hit");
  assert.deepEqual(media.hit.report, {
    externalImages: true, domains: {}, local: counts(1, 1, 0, 1),
    external: counts(0, 0, 0), poster: counts(0, 0, 0),
  });
  assert.deepEqual(media.calls, ["i.ytimg.com", ...Array(5).fill("images.example")]);
  console.log("Local, remote and poster inclusion, denial, failure, cache and frame counts passed.");
  const ui = await build({
    stdin: { resolveDir: process.cwd(), contents: `
      import AchmageSlides from "./src/main";
      import { SlidePreviewView } from "./src/view/slidePreviewView";
      import { VideoExportService } from "./src/video/videoExportService";
      import { NoteRenderer } from "./src/v2/render";
      import { attachMediaEvents } from "./src/v4/media";
      import { TFile } from "obsidian";
      Object.assign(window, { AchmageSlides, SlidePreviewView, VideoExportService, NoteRenderer, attachMediaEvents, TFile });` },
    bundle: true, platform: "browser", write: false, minify: true, loader: { ".webp": "dataurl" },
    plugins: [{ name: "export-host", setup(b) {
      const modules = {
        obsidian: `
          export const normalizePath = x => x, requestUrl = () => { throw Error("unexpected network"); };
          export class TFile {} export class TFolder {} export class FileSystemAdapter {}
          export class FuzzySuggestModal {} export class Plugin {} export class Setting {}
          export class PluginSettingTab {} export class Modal {}
          export class Notice { constructor(text) { window.events.push(text) } }
          export class ItemView { constructor(leaf) { Object.assign(this,leaf) } registerEvent(){} }
          export class SliderComponent {
            constructor(parent) { this.sliderEl = parent.createEl("input"); }
            setLimits(){return this} setInstant(){return this} setValue(){return this} onChange(){return this}
          }`,
        "node:crypto": 'export function createHash(){throw Error("node hash")}',
        "./videoEncoder": `
          export async function probeVideoEncoderCapability(){return { supported:true }}
          export async function encodeVideoToPartialFile(){window.events.push("encode")}
          export async function validateVideoMp4(){}`,
        "./vaultOutput": `
          export function createVideoOutputTransaction(){
            return { commit() { window.events.push("mp4"); return "test.mp4" }, cleanup(){} }
          }`,
      };
      b.onResolve({ filter: /^(obsidian|node:crypto|\.\/(videoEncoder|vaultOutput))$/ },
        ({path}) => ({ path, namespace: "mock" }));
      b.onLoad({ filter: /.*/, namespace: "mock" }, ({path}) => ({ contents: modules[path] }));
    }}],
  });
  await page.addScriptTag({ content: ui.outputFiles[0].text });
  await page.setViewportSize({ width: 360, height: 750 });
  const delivery = await page.evaluate(async () => {
    window.events = [];
    document.documentElement.lang = "en";
    Object.assign(HTMLElement.prototype, {
      empty() { this.replaceChildren() }, addClass(c) { this.classList.add(c) },
      removeClass(c) { this.classList.remove(c) },
      createEl(tag, {cls, text, attr, value, type} = {}) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text) el.textContent = text;
        if (value) el.value = value;
        if (type) el.type = type;
        for (const [k,v] of Object.entries(attr ?? {})) el.setAttribute(k,v);
        this.append(el);
        return el;
      },
      createDiv(cls) { return this.createEl("div", {cls}) },
      createSpan(opts) { return this.createEl("span",opts) },
    });
    const root = document.body.createDiv();
    root.createDiv();
    root.createDiv().style.height = "730px";
    const file = Object.assign(new TFile(), { basename: "test", extension: "md", path: "test.md" });
    const vault = {
      read: async () => "# Sample\n\n![](https://cdn.example/private?secret=abc)",
      getAbstractFileByPath: () => file, on() {},
      adapter: { write: async (_, html) => events.push(html.includes("secret=abc") ? "leak" : "html") },
    };
    const off = attachMediaEvents(vault, undefined, async () => ({
      status: 404, headers: {}, arrayBuffer: new ArrayBuffer(0),
    }));
    const app = { vault, workspace: { getActiveFile: () => file, on() {}, getLeavesOfType: () => [] } };
    const plugin = new AchmageSlides();
    plugin.app = app;
    plugin.settings = { ...defaults, layoutEngine:"blocks", externalImages: false };
    plugin.renderer = new NoteRenderer(plugin.settings);
    const view = new SlidePreviewView({app,containerEl:root},plugin);
    await view.onOpen();
    await view.renderCurrentFile();
    const share = root.querySelector(".asu-export");
    share.open = true;
    const blocked = share.textContent;
    plugin.settings.externalImages = true;
    const render = view.renderCurrentFile();
    const pending = share.textContent;
    await render;
    const fresh = share.textContent;
    const width = share.querySelector(".asu-export-menu").getBoundingClientRect().right;
    await view.exportHTML();
    await plugin.exportCurrentFileAsHTML();
    const service = new VideoExportService({app, createRenderer: () => plugin.renderer, activeDocument: document});
    const modal = { setRunning(){}, updateStatus(s){events.push(s.error || s.message)} };
    service.modal = modal;
    await service.start(file, 2, modal);
    await view.onClose();
    off();
    return {blocked, pending, fresh, width, events};
  });
  assert.match(delivery.blocked, /External images off/i);
  assert.match(delivery.blocked, /Blocked 1/i);
  assert.doesNotMatch(delivery.pending, /cdn\.example/);
  assert.match(delivery.fresh, /External images on/i);
  assert.ok(delivery.width > 0 && delivery.width <= 360);
  const log = delivery.events;
  assert.deepEqual(log.filter(x => ["html","encode","mp4"].includes(x)), ["html","html","encode","mp4"], log.join("\n"));
  for (const message of [delivery.fresh, log[0], log[2], log[log.indexOf("encode") - 1]]) {
    assert.match(message, /cdn\.example/);
    assert.match(message, /Failed 1/i);
    assert.match(message, /Included 0/i);
  }
  assert.doesNotMatch(JSON.stringify(delivery), /secret=abc|private/);
  console.log("Preview invalidation, 360px menu, both HTML paths and MP4 pre-encoding status passed.");
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
} finally {
  await browser.close();
}
