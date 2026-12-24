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
      ...previous(14, "v14"), layoutEngine: "semantic", externalImages: false,
      upgradeSnapshot: previous(13, "v13"), priorUpgradeSnapshot: previous(12, "v12"),
      olderUpgradeSnapshots: [previous(11, "v11")],
    };
    const s = migrate(input);
    s.slideEdits["note.md"].missing[0].text[0] = "active";
    s.figureEdits["note.md"].lost.labels[0] = "active";
    s.groupPreferences["note.md"].absent.pinned = false;
    const restored = [false, true, 2, 3].map(index => {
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
    version: 15, fresh: true, noFlag: true,
    restored: ["v14", "v13", "v12", "v11"].map(tag => [tag, tag, true, false, "active", false]),
    held: ["absent", "lost", "missing"], holds: 3, untouched: true, nested: false,
  });
  console.log("Settings 14 to 15 and four independent edit backups passed.");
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
        remote:[...html.querySelectorAll("img[src]")].map(img=>img.getAttribute("src")).filter(u=>/^https?:/i.test(u)),
        report: deck.media, cache: deck.layoutStats.storage,
        imgs: html.querySelectorAll("img.asu-media").length,
        posters: html.querySelectorAll(".asu-poster[style]").length,
        denied: /passwd|q=token|127\.0\.0\.1|private\.example/.test(deck.html + JSON.stringify(deck.videoArtifactDraft)),
        frames: deck.videoArtifactDraft?.frames.length, slides: deck.slideCount,
      };
    };
    // Both explicit denials and Rules must suppress fetches, including restored preferences.
    const safety = [];
    const previous = { settingsVersion: 14, layoutEngine: "semantic", externalImages: true };
    const from520 = { ...previous, settingsVersion: 15, semanticSelection: "combined" };
    const allowed = migrate({ ...from520, upgradeSnapshot: previous });
    for (const settings of [migrate({presentationExternalImages:false}), migrate({...from520,presentationExternalImages:false}), { ...allowed, semanticSelection: "rules" }]) {
      await parseNote(mixed.slice(local.length), vault, settings);
      safety.push(await read(mixed.slice(local.length), settings));
      if (!settings.externalImages) throw Error("Stored media permission was overwritten");
    }
    const earlyCalls=calls.length;
    const first = await read(mixed, {}, { livePreview: true, editable: true });
    const capture = await read(mixed, {}, { captureVideoArtifact: true });
    const disabled = await read(mixed, { externalImages: false });
    const proof = [
      "## Evidence", "![Photo](https://images.example/secret?q=token)",
      "> [!note] Close-up\n> ![Detail](https://images.example/detail?q=token)",
      "[Clip](https://youtu.be/aqz-KE-bpKQ?t=2)",
    ].join("\n\n");
    const presentation = [];
    for (const options of [{ livePreview: true, editable: true }, {}, { captureVideoArtifact: true }])
      presentation.push(await read(proof, allowed, options));
    const revoked = await read(proof, { ...allowed, externalImages: false });
    off();
    const offline = await read(mixed,{externalImages:false});
    const plain = await read(local);
    const hit = await read(local);
    return { safety,earlyCalls,first, capture, disabled, presentation, revoked, offline, plain, hit, calls: calls.sort() };
  });
  const counts = (loaded, failed, blocked, cached = 0) =>
    ({ loaded, included: loaded, failed, blocked, cached });
  const domains = { "images.example": 3, "private.example": 1, "127.0.0.1": 1, "i.ytimg.com": 1 };
  assert.equal(media.earlyCalls,0);
  assert.equal(media.safety.length, 3);
  for (const safe of media.safety) {
    assert.deepEqual(safe.report, {
      externalImages:false, domains,local:counts(0,0,0),external:counts(0,0,5),poster:counts(0,0,1),
    });
    assert.deepEqual([safe.imgs, safe.posters, safe.denied], [0, 0, false]);
  }
  assert.deepEqual(media.first.report, {
    externalImages: true, domains, local: counts(1, 1, 0), external: {...counts(3, 0, 2),included:1}, poster: counts(1, 0, 0),
  });
  assert.deepEqual(media.capture.report, {
    externalImages: true, domains, local: counts(1, 1, 0, 1), external: {...counts(3, 0, 2, 1),included:1}, poster: counts(1, 0, 0, 1),
  });
  assert.equal(media.capture.frames, media.capture.slides);
  for (const row of [media.first, media.capture]) {
    assert.deepEqual(row.remote.sort(),["https://images.example/broken","https://images.example/wrong"]);
    assert.deepEqual([row.imgs, row.posters, row.denied], [5, 1, false]);
  }
  for (const row of [media.disabled, media.offline]) {
    assert.deepEqual(row.remote,[]);
    assert.deepEqual([row.imgs, row.posters, row.denied], [1, 0, false]);
    assert.deepEqual(row.report, {
      externalImages: false, domains, local: counts(1, 1, 0, Number(row === media.disabled)),
      external: counts(0, 0, 5), poster: counts(0, 0, 1),
    });
  }
  assert.equal(media.hit.cache, "hit");
  assert.deepEqual(media.hit.report, {
    externalImages: true, domains: {}, local: counts(1, 1, 0, 1),
    external: counts(0, 0, 0), poster: counts(0, 0, 0),
  });
  for (const [index, row] of media.presentation.entries()) {
    assert.deepEqual([row.imgs, row.posters, row.denied], [2, 1, false]);
    assert.deepEqual(row.report, {
      externalImages: true, domains: { "images.example": 2, "i.ytimg.com": 1 }, local: counts(0, 0, 0),
      external: counts(2, 0, 0, index ? 2 : 1), poster: counts(1, 0, 0, 1),
    });
  }
  assert.equal(media.presentation[2].frames, media.presentation[2].slides);
  assert.deepEqual([media.revoked.imgs, media.revoked.posters, media.revoked.denied], [0, 0, false]);
  assert.deepEqual(media.revoked.report, {
    externalImages: false, domains: { "images.example": 2, "i.ytimg.com": 1 }, local: counts(0, 0, 0),
    external: counts(0, 0, 2), poster: counts(0, 0, 1),
  });
  assert.deepEqual(media.calls, ["i.ytimg.com", ...Array(6).fill("images.example")]);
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
          export const Platform = { isDesktop: true, isMobile: false };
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
  const startup = await page.evaluate(async () => {
    let stored = { settingsVersion: 14, layoutEngine: "semantic", externalImages: true };
    let writes = 0;
    const boot = async () => {
      const plugin = new AchmageSlides();
      plugin.loadData = async () => structuredClone(stored);
      plugin.saveData = async value => { writes++; stored = JSON.parse(JSON.stringify(value)); };
      await plugin.loadSettings();
      return plugin;
    };
    await boot();
    const active = await boot();
    const upgradeWrites = writes;
    active.settings = swapSnapshot(active.settings);
    await active.persistDisplay();
    const previous = await boot();
    const saved = previous.settings;
    previous.settings = swapSnapshot(saved);
    await previous.persistDisplay();
    const current = (await boot()).settings;
    const vault = { getName: () => "upgrade52-cache" };
    const cache = [];
    const disabled = { ...current, externalImages: false };
    for (const s of [current, current, saved, saved, disabled, disabled, current, current]) {
      const deck = await compose("## Section\n\nA local paragraph.", vault, s, {}, { sourcePath: "cache.md" });
      cache.push([deck.layoutStats.storage, deck.media.externalImages]);
    }
    return {
      upgradeWrites, writes, version: current.settingsVersion,
      restored: [saved.layoutEngine, saved.semanticSelection],
      active: [current.layoutEngine, current.semanticSelection],
      nested: !!current.upgradeSnapshot?.upgradeSnapshot || !!current.priorUpgradeSnapshot,
      cache,
    };
  });
  assert.deepEqual(startup, {
    upgradeWrites: 1, writes: 3, version: 15,
    restored: ["semantic", "baseline"], active: ["semantic", "combined"], nested: false,
    cache: [["miss", true], ["hit", true], ["miss", true], ["hit", true],
      ["miss", false], ["hit", false], ["miss", true], ["hit", true]],
  });
  console.log("Plugin startup, restore, undo, restart and layout cache isolation passed.");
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
    let asset = "private?secret=abc";
    const png = document.createElement("canvas");
    const bytes = Uint8Array.from(atob(png.toDataURL().split(",")[1]), c=>c.charCodeAt(0));
    const vault = {
      read: async () => "# Sample\n\n![](https://cdn.example/" + asset + ")",
      getAbstractFileByPath: () => file, on() {},
      adapter: { write: async (_, html) => events.push(html.includes("secret=abc") ? "leak" : "html") },
    };
    let attempts = 0;
    const off = attachMediaEvents(vault, undefined, async url => {
      attempts++;
      if (new URL(url).pathname === "/available.png")
        return {status:200, headers:{"Content-Type":"image/png"}, arrayBuffer:bytes.buffer};
      return { status: 404, headers: {}, arrayBuffer: new ArrayBuffer(0) };
    });
    const app = { vault, workspace: { getActiveFile: () => file, on() {}, getLeavesOfType: () => [] } };
    const plugin = new AchmageSlides();
    plugin.app = app;
    plugin.settings = migrate({presentationExternalImages:false});
    plugin.renderer = new NoteRenderer(plugin.settings);
    const view = new SlidePreviewView({app,containerEl:root},plugin);
    await view.onOpen();
    await view.renderCurrentFile();
    const share = root.querySelector(".asu-export");
    share.open = true;
    const blocked = share.textContent;
    Object.assign(plugin.settings, { externalImages: true, presentationExternalImages: true });
    asset = "available.png";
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
    const previous = events.splice(0);
    // A missing authorized resource can survive as an external HTML reference.
    // A video must stop before encoding when its required pixels cannot be read.
    asset = "missing.png";
    await view.renderCurrentFile();
    await view.exportHTML();
    await service.start(file, 2, modal);
    const missing = events.splice(0);
    asset = "private?secret=abc";
    const offline = [];
    for (const [lang, semanticSelection] of [["ko", "combined"], ["en", "rules"]]) {
      const before = attempts;
      document.documentElement.lang = lang;
      Object.assign(plugin.settings, { layoutEngine: "semantic", semanticSelection,
        externalImages: true, presentationExternalImages: semanticSelection === "rules" });
      const task = view.renderCurrentFile();
      const waiting = share.textContent;
      await task;
      const ready = share.textContent;
      await view.exportHTML();
      await plugin.exportCurrentFileAsHTML();
      await service.start(file, 2, modal);
      offline.push({ lang, waiting, ready, attempts: attempts - before, events: events.splice(0),
        storedPermission: plugin.settings.externalImages });
    }
    await view.onClose();
    off();
    return {blocked, pending, fresh, width, events: previous, offline, missing};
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
    assert.match(message, /Failed 0/i);
    assert.match(message, /Included 1/i);
  }
  assert.ok(delivery.missing.includes("html"));
  assert.match(delivery.missing.join("\n"), /could not embed asset.*missing\.png/i);
  assert.ok(!delivery.missing.some(x=>["encode","mp4","leak"].includes(x)));
  assert.equal(delivery.offline.length, 2);
  for (const {lang, waiting, ready, attempts, events, storedPermission} of delivery.offline) {
    const permission = lang === "ko" ? /외부 이미지 차단/ : /External images off/i;
    assert.equal(attempts, 0);
    assert.equal(storedPermission, true);
    assert.match(waiting, permission);
    assert.doesNotMatch(waiting, /cdn\.example/);
    assert.deepEqual(events.filter(x => ["html","encode","mp4"].includes(x)), ["html","html","encode","mp4"]);
    for (const message of [ready, events[0], events[2], events[events.indexOf("encode") - 1]]) {
      assert.match(message, permission);
      assert.match(message, lang === "ko" ? /차단 1/ : /Blocked 1/i);
      assert.match(message, /cdn\.example/);
    }
  }
  assert.doesNotMatch(JSON.stringify(delivery), /secret=abc|private/);
  console.log("Preview invalidation, 360px menu, both HTML paths and MP4 pre-encoding status passed.");
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
} finally {
  await browser.close();
}
