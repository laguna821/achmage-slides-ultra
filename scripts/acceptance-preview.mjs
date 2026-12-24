import { installBrowserStyles } from "./browser-styles.mjs";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { build } from "esbuild";
import { chromium } from "playwright-core";

// Mount the production view and player. Mock only Obsidian's host API, local
// file I/O and the editor event stream. No test deck enters the plugin bundle.
const bundle = await build({
  stdin: {
    contents: `
      import { NoteRenderer, compose } from "./src/v2/render";
      import { surface } from "./src/v2/direct";
      import { SlidePreviewView } from "./src/view/slidePreviewView";
      import { DEFAULT_SETTINGS } from "./src/settingsDefaults";
      import { registerBundle } from "./src/v4/liveFonts";
      import { PRETENDARD_WOFF2_DATAURL, JETBRAINS_MONO_WOFF2_DATAURL } from "./src/assets/fonts.generated";
      Object.assign(window, { registerBundle, PRETENDARD_WOFF2_DATAURL, JETBRAINS_MONO_WOFF2_DATAURL, NoteRenderer, compose, surface, SlidePreviewView, DEFAULT_SETTINGS });`,
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "test-host",
      setup(builder) {
        builder.onResolve({ filter: /^(obsidian|node:crypto)$/ }, (args) => ({
          path: args.path,
          namespace: "mock",
        }));
        builder.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
          contents: `
            export const normalizePath = x => x;
            export const requestUrl = () => { throw Error("remote request"); };
            export function createHash() { throw Error("unexpected node hash"); }
            export function debounce(fn,ms) {
              let id;
              return (...args) => { clearTimeout(id); id=setTimeout(() => fn(...args),ms); };
            }
            export class Setting {}
            export class Notice {}
            export const Platform = {isDesktop:true, isMobile:false};
            export class FuzzySuggestModal {}
            export class Modal {}
            export class PluginSettingTab {}
            export class TFile {}
            export class ItemView {
              constructor(leaf) { Object.assign(this,leaf); }
              registerEvent() {}
            }
            export class SliderComponent {
              constructor(parent) { this.sliderEl = parent.createEl("input"); }
              setLimits(){return this}
              setInstant(){return this}
              setValue(value){this.sliderEl.value=value;return this}
              onChange(){return this}
            }`,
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
].find((path) => path && existsSync(path));
const browser = await chromium.launch({ executablePath, headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 1230, height: 800 },
  });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text());
  });
  await page.route("**/*", (route) => {
    if (route.request().url() === "https://local.invalid/")
      return route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><html lang=ko><body></body></html>",
      });
    errors.push("network: " + route.request().url());
    return route.abort();
  });
  // Sample the actual first layout read, before iframe load handlers run.
  await page.addInitScript(() => {
    const width = Object.getOwnPropertyDescriptor(Element.prototype, "clientWidth");
    Object.defineProperty(Element.prototype, "clientWidth", {
      ...width,
      get() {
        if (this.id === "stage" && document.body.dataset.generation !== undefined)
          window.firstFace ??= [...document.fonts].some(f =>
            f.family.includes("Pretendard") && f.status === "loaded");
        return width.get.call(this);
      },
    });
  });
  await page.goto("https://local.invalid/");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addStyleTag({
    content:
      "body{margin:0;background:#0c1220;color:#f8faff;font:14px sans-serif;--text-normal:#f8faff;--text-muted:#d8e3eb;--background-secondary:#182639;--interactive-normal:#243550;--interactive-hover:#324569;--background-modifier-border:#405476;--interactive-accent:#1547aa;--text-on-accent:white}",
  });
  await installBrowserStyles(page);
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  await page.evaluate(async () => {
    window.activeDocument = document;
    Object.defineProperty(Document.prototype, "win", {
      get() {
        return this.defaultView;
      },
    });
    window.createEl = (tag) => document.createElement(tag);
    Object.assign(HTMLElement.prototype, {
      empty() {
        this.replaceChildren();
      },
      addClass(c) {
        this.classList.add(c);
      },
      removeClass(c) {
        this.classList.remove(c);
      },
      createDiv(cls) {
        return this.createEl("div", { cls });
      },
      createSpan(opts) {
        return this.createEl("span", opts);
      },
      createEl(tag, { cls, text, attr, value, type } = {}) {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (text) el.textContent = text;
        if (value) el.value = value;
        if (type) el.type = type;
        for (const [name, v] of Object.entries(attr ?? {}))
          el.setAttribute(name, v);
        this.append(el);
        return el;
      },
    });
    const root = document.body.createDiv();
    root.createDiv();
    root.createDiv().style.height = "770px";
    const events = {};
    const on = (name, fn) => (events[name] = fn);
    const file = { basename: "연습", extension: "md", path: "연습.md" };
    const initial =
      "## 준비\n\n첫째 문장.\n\n## 기록\n\n재사용할 문장.\n\n## 정리\n\n마지막 문장.";
    const calls = [],
      writes = [],
      loads = [];
    const state = {
      disk: initial.replace("첫째", "저장된"),
      editor: initial,
      file,
      initial,
      hold: initial,
      events,
      calls,
      writes,
      loads,
    };
    const vault = {
      getName: () => "preview",
      getFileByPath: path => path === state.file.path ? state.file : null,
      getAbstractFileByPath: (path) =>
        path === state.file.path ? state.file : null,
      read: async () => state.disk,
      on,
      adapter: { write: async (path, html) => writes.push([path, html]) },
    };
    const settings = {
      ...DEFAULT_SETTINGS,
      semanticSelection: "baseline",
      typographyMode: "auto",
      motion: "reduce",
    };
    const renderer = new NoteRenderer(settings);
    const measured = renderer.renderMeasured.bind(renderer);
    renderer.renderMeasured = async (md, vault, opts) => {
      const call = { md, start: performance.now(), editable: !!opts.editable };
      calls.push(call);
      const first = opts.onFirstSection;
      const result = await measured(md, vault, {
        ...opts,
        // This scenario edits three sections following a deliberately authored cover.
        ...(state.coverless ? {title:""} : {title:state.file.basename,titleOrigin:"explicit"}),
        ...(first && {
          onFirstSection(snapshot) {
            call.first = snapshot.pages.length;
            const previous = view.iframe.srcdoc;
            const painting=first(snapshot);
            call.pendingAtCommit=view.iframe.srcdoc !== previous && view.iframe.srcdoc.includes("data-generation=");
            call.paintBlocksLayout=!!painting;
            return painting;
          },
        }),
      });
      call.end = performance.now();
      call.stats = result.layoutStats;
      if (calls.length === 1 || state.hold === md)
        await new Promise((r) => (state.resume = r));
      return result;
    };
    const plugin = {
      settings,
      renderer,
      persistDisplay: async () => {
        if (state.failSave) throw new Error("injected save failure");
      },
      openShare(file) { state.shared = file === state.file; },
      openVideoExport() {
        state.video = (state.video ?? 0) + 1;
      },
    };
    const app = {
      workspace: {
        getActiveFile: () => state.file,
        on,
        getLeavesOfType: () => [
          {
            view: {
              file: state.file,
              editor: { getValue: () => state.editor },
            },
          },
          ...(state.other === undefined
            ? []
            : [
                {
                  view: {
                    file: state.file,
                    editor: { getValue: () => state.other },
                  },
                },
              ]),
        ],
      },
      vault,
    };
    const view = new SlidePreviewView({ app, containerEl: root }, plugin);
    window.addEventListener("message", (e) => {
      if (e.data?.__achmage === "adjust") state.lastAdjustment = e.data;
    });
    const doc = () => view.iframe.contentDocument;
    const status = () => view.statusEl.textContent;
    const sheets = () => [...doc().querySelectorAll("#stage .sheet")];
    const current = () =>
      doc().querySelector("#stage .slide:not([hidden]) .sheet");
    const fire = (md) => {
      state.editor = md;
      events["editor-change"](
        { getValue: () => state.editor },
        { file: state.file },
      );
    };
    const save = (md) => {
      state.disk = state.editor = md;
      events.modify(state.file);
    };
    const ready = () =>
      /slides/.test(status()) && !!doc().querySelector("#count")?.textContent;
    Object.assign(window, {
      state,
      vault,
      view,
      plugin,
      doc,
      statusText: status,
      sheets,
      current,
      fire,
      save,
      ready,
    });
    const face = new FontFace("Pretendard Variable", "url(" + PRETENDARD_WOFF2_DATAURL + ")", { weight: "100 900" });
    document.fonts.add(await face.load());
    state.unregister = registerBundle(document, [face]);
    await view.onOpen();
    view.iframe.addEventListener("load", () => loads.push(sheets().length));
  });
  const wait = (fn) =>
    page.waitForFunction(fn, null, { timeout: 10000 }).catch(async (error) => {
      console.error(
        String(fn),
        errors,
        await page.evaluate(() => ({
          status: statusText(),
          calls: state.calls.slice(-2),
          loads: state.loads,
          sheets: sheets().length,
          toast: doc().querySelector("#toast")?.textContent,
          current: current()?.querySelector(".area")?.innerHTML?.slice(0, 500),
          stamp: [doc().body.dataset.path, doc().body.dataset.generation],
          lastAdjustment: state.lastAdjustment,
        })),
      );
      throw error;
    });
  await wait(
    () =>
      state.loads[0] === 1 &&
      state.resume &&
      current()?.getBoundingClientRect().width > 0,
  );
  assert.equal(await page.evaluate(() => state.calls[0].pendingAtCommit), false,
    "short documents should not start mounting a temporary prefix in the same task");
  assert.equal(await page.evaluate(() => state.calls[0].paintBlocksLayout), false,
    "preview mounting may not block unrelated sections");
  assert.equal(await page.evaluate(() => {
    return doc().defaultView.firstFace;
  }), true, "player measured its stage before the registered font was attached");
  assert.ok(
    await page.evaluate(
      () =>
        !view.iframe.inert && doc().getElementById("compose-layout").disabled,
    ),
    "the first section should support reading while writes stay locked",
  );
  await page
    .frameLocator(".achmage-slide-iframe")
    .locator("#stage")
    .press("/", { timeout: 3000 });
  await wait(() => doc().getElementById("index").open);
  await page.evaluate(() => {
    doc().getElementById("index").close();
    doc().getElementById("read").click();
  });
  const firstVisible = await page.evaluate(() => {
    const pending = [
      sheets().length,
      view.exportMp4Button.disabled,
      view.exportHtmlButton.disabled,
      view.shareButton.disabled,
      statusText(),
    ];
    state.resume();
    state.hold = undefined;
    state.resume = null;
    return pending;
  });
  assert.deepEqual(firstVisible.slice(0, 4), [1, true, true, true]);
  assert.match(firstVisible[4], /첫 섹션/);
  await wait(() => ready());
  assert.equal(
    await page.evaluate(() => {
      const reading = doc()
        .getElementById("stage")
        .classList.contains("reading");
      doc().getElementById("read").click();
      return reading;
    }),
    true,
    "reading mode survives the first expansion",
  );
  const start = await page.evaluate(() => ({
    first: state.calls[0].first,
    loads: state.loads,
    count: sheets().length,
    status: statusText(),
  }));
  console.log("initial", start);
  assert.equal(
    start.first,
    1,
    "publish the first completed section immediately",
  );
  assert.equal(start.count, 4);
  assert.deepEqual(
    await page.evaluate(() => [
      sheets()[1].textContent.includes("첫째"),
      view.exportHtmlButton.disabled,
      view.exportMp4Button.disabled,
    ]),
    [true, true, true],
    "an existing unsaved editor wins on first open",
  );
  await page.evaluate(() => save(state.editor));
  await wait(() => !view.exportHtmlButton.disabled);
  assert.equal(await page.evaluate(() => { view.shareButton.click(); return state.shared; }), true);
  assert.deepEqual(
    start.loads,
    [1],
    "expand the first section in its original player",
  );
  const pending = await page.evaluate(() => {
    doc().getElementById("sections").children[2].click();
    window.originalDoc = doc();
    window.originalSheets = sheets();
    state.start = performance.now();
    // Keep the section offsets stable for the reuse assertion. A separate
    // shifted-source comparison below verifies stale span rejection.
    for (const word of ["두", "두 번", "둘째"])
      fire(state.initial.replace("첫째", word));
    state.events.modify({ path: "무관.md" });
    return { status: statusText(), disabled: view.exportMp4Button.disabled };
  });
  assert.match(pending.status, /갱신|계산|준비/);
  assert.equal(pending.disabled, true);
  await wait(() => ready() && sheets()[1].textContent.includes("둘째"));
  const edit = await page.evaluate(() => ({
    count: state.calls.length,
    reused: state.calls.at(-1).stats.reused,
    start: Math.round(state.calls.at(-1).start - state.start),
    sameDoc: doc() === originalDoc,
    same: sheets().map((s, i) => s === originalSheets[i]),
    saved: !view.exportMp4Button.disabled,
    current: current().textContent,
  }));
  console.log("edit", edit);
  assert.equal(edit.count, 2);
  assert.equal(edit.reused, 3);
  assert.ok(
    edit.start < 400,
    "coalesce rapid editor input without the old 500ms delay",
  );
  assert.deepEqual(edit.same, [true, false, true, true]);
  assert.equal(edit.sameDoc, true);
  assert.equal(
    edit.saved,
    false,
    "unsaved editor snapshots must not be exported",
  );
  assert.match(edit.current, /재사용할 문장/);
  // The registered faces are part of the cache key. Reuse must be tested
  // under the same font environment as the first render.
  const shifted=await page.evaluate(async()=>{
    const s={...DEFAULT_SETTINGS,cacheLayouts:true,typographyMode:"auto"};
    // An explicit cover is an unchanged prefix. The first edited section
    // otherwise starts the document and all three sections depend on it.
    const opts={sourcePath:"shifted.md",title:"Context",titleOrigin:"explicit",editable:true,livePreview:true};
    const text=state.initial.replace("첫째","두 번째");
    const equal=state.initial.replace("첫째","둘째");
    await compose(state.initial,vault,s,{},opts);
    const equalChanged=await compose(equal,vault,s,{},opts);
    const equalFresh=await compose(equal,vault,{...s,cacheLayouts:false},{},opts);
    const changed=await compose(text,vault,s,{},opts);
    const fresh=await compose(text,vault,{...s,cacheLayouts:false},{},opts);
    const snapshot=d=>JSON.stringify(d.preview.pages.map(p=>[p.html,p.slideReview?.key,p.plan?.resolved?.spans]));
    return {same:snapshot(changed)===snapshot(fresh),reused:changed.layoutStats.reused,
      equal:snapshot(equalChanged)===snapshot(equalFresh),total:equalFresh.preview.pages.length,context:equalChanged.layoutStats.reused};
  });
  assert.ok(shifted.equal,"equal source lengths do not prove equal section context");
  assert.ok(shifted.context >= 1 && shifted.context < shifted.total,
    "reuse the cover, invalidate at least the edited group, and match every freshly composed page");
  assert.ok(shifted.same,"a shifted source must match a clean composition");
  console.log("shifted source",shifted);
  await page.evaluate(() => state.unregister());
  await page.evaluate(() => save(state.editor));
  await wait(() => ready() && !view.exportMp4Button.disabled);
  assert.equal(
    await page.evaluate(() => state.calls.length),
    2,
    "acknowledging identical editor text must not recompose",
  );
  await page.evaluate(() => {
    doc().getElementById("find").click();
    doc().getElementById("query").value = "추가";
    doc().getElementById("query").dispatchEvent(new Event("input"));
    save("## 추가\n\n새로운 원문.\n\n" + state.disk);
  });
  await wait(
    () => ready() && sheets().length === 5 && !view.exportMp4Button.disabled,
  );
  const front = await page.evaluate(() => {
    const same = current() === originalSheets[2];
    const count = doc().getElementById("count").textContent;
    const menu = [...doc().querySelectorAll("#sections button")].map(
      (b) => b.title,
    );
    const search = doc().querySelector("#results").textContent;
    const ordinals = sheets().map((s) => [
      +s.dataset.section,
      +s.querySelector(".folio").textContent,
    ]);
    doc().querySelector("#index").close();
    doc().body.dispatchEvent(
      new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }),
    );
    return {
      same,
      count,
      menu,
      search,
      ordinals,
      after: current().textContent,
    };
  });
  assert.equal(front.same, true);
  assert.equal(front.count, "4 / 5");
  assert.match(front.menu[1], /추가/);
  assert.match(front.search, /2\s+추가/);
  assert.deepEqual(front.ordinals, [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 4],
    [4, 5],
  ]);
  assert.match(front.after, /마지막 문장/);

  // Simulate a renderer that finishes out of order despite cancellation.
  await page.evaluate(() => {
    state.hold = state.disk.replace("마지막", "버려야 할");
    save(state.hold);
  });
  await wait(() => !!state.resume);
  await page.evaluate(() => save(state.disk.replace("버려야 할", "최신")));
  await wait(() => ready() && current().textContent.includes("최신"));
  await page.evaluate(async () => {
    state.resume();
    await new Promise((r) => setTimeout(r, 30));
  });
  assert.equal(
    await page.evaluate(
      () => current().textContent.includes("최신") && doc() === originalDoc,
    ),
    true,
  );

  await page.evaluate(() => {
    state.valid = state.disk;
    save(state.valid + "\n\n~~~ts\nconst unfinished = true;");
  });
  await wait(
    () => /입력 중|임시/.test(statusText()) && !!doc().querySelector("pre"),
  );
  if (process.env.ASU_PREVIEW_SCREENSHOT)
    await page.screenshot({ path: process.env.ASU_PREVIEW_SCREENSHOT });
  assert.ok(
    await page.evaluate(async () => {
      await view.exportHTML();
      view.exportMp4Button.click();
      return (
        !state.writes.length && !state.video && view.exportMp4Button.disabled
      );
    }),
  );
  await page.evaluate(() => save(state.valid));
  await wait(() => ready() && !view.exportMp4Button.disabled);
  await page.evaluate(() => {
    state.hold = state.disk;
    state.resume = null;
    void view.exportHTML();
  });
  await wait(() => !!state.resume);
  await page.evaluate(() => {
    save(state.disk.replace("최신", "확정"));
    state.resume();
  });
  await wait(() => ready() && current().textContent.includes("확정"));
  const exported = await page.evaluate(async () => {
    await view.exportHTML();
    return [
      state.writes.length,
      state.writes[0][0],
      state.writes[0][1].includes("확정"),
      state.writes[0][1].includes('id="adjustments"'),
    ];
  });
  assert.deepEqual(exported, [1, "연습.slides.html", true, false]);
  assert.ok(
    await page.evaluate(() => {
      const previous = view.editor;
      const detached = {
        getValue() {
          throw Error("Detached editor read after reuse");
        },
      };
      view.editor = detached;
      try {
        return view.openEditor(state.file, state.disk) !== detached;
      } finally {
        view.editor = previous;
      }
    }),
    "editor reused by a different tab",
  );
  const protectedWrites = await page.evaluate(async () => {
    const path = state.file.path;
    state.file.path = "연습.txt";
    state.file.extension = "txt";
    await view.exportHTML();
    state.file.path = path;
    state.file.extension = "md";
    state.other = "다른 편집 탭의 미저장 원고";
    await view.exportHTML();
    view.exportMp4Button.click();
    delete state.other;
    return [state.writes.length, state.video ?? 0];
  });
  assert.deepEqual(
    protectedWrites,
    [1, 0],
    "protect renamed source and conflicting editor buffers",
  );
  await page.evaluate(() => {
    state.hold = state.disk;
    state.resume = null;
    state.renameAttempt = view.exportHTML();
  });
  await wait(() => !!state.resume);
  assert.equal(
    await page.evaluate(async () => {
      const path = state.file.path;
      state.file.path = "다른 파일.txt";
      state.file.extension = "txt";
      state.resume();
      await state.renameAttempt;
      state.hold = undefined;
      state.file.path = path;
      state.file.extension = "md";
      return state.writes.length;
    }),
    1,
  );
  const offline = await page.evaluate(async () => {
    const frame = document.body.createEl("iframe");
    const loaded = new Promise((resolve) => {
      frame.onload = resolve;
    });
    frame.srcdoc = state.writes[0][1];
    await loaded;
    frame.contentDocument.querySelector("#next").click();
    const check = [
      frame.contentDocument.querySelector("#count").textContent,
      typeof frame.contentWindow.achmagePatch,
    ];
    frame.remove();
    return check;
  });
  assert.deepEqual(offline, ["2 / 5", "undefined"]);

  // A brand-new figure must become editable in the existing document.
  await page.evaluate(() => {
    state.prose = state.disk;
    save(
      state.prose +
        "\n\n## 명시도\n\n~~~mermaid\nflowchart LR\n A[점검] --> B[확인]\n~~~",
    );
  });
  await wait(() => ready() && doc().querySelector("#which option"));
  const figure = await page.evaluate(() => {
    const btn = doc().getElementById("edit");
    const options = doc().getElementById("which").options;
    doc().getElementById("sections").lastElementChild.click();
    btn.click();
    const key = current().querySelector("[data-figure]").dataset.figure;
    doc().getElementById("hide-chart").checked = true;
    state.failSave = true;
    doc().getElementById("apply").click();
    return {
      key,
      visible: !btn.hidden,
      options: options.length,
      same: doc() === originalDoc,
    };
  });
  assert.equal(figure.visible && figure.same && figure.options === 1, true);
  await wait(() => /저장 실패/.test(doc().getElementById("error").textContent));
  assert.ok(
    await page.evaluate(
      () =>
        !plugin.settings.figureEdits?.[state.file.path] &&
        doc().getElementById("editbox").open &&
        view.editable &&
        !view.exportHtmlButton.disabled,
    ),
  );
  await page.evaluate(() => {
    state.failSave = false;
    doc().getElementById("apply").click();
  });
  await wait(
    () =>
      ready() &&
      !doc().querySelector("#editbox[open]") &&
      plugin.settings.figureEdits,
  );
  assert.ok(
    await page.evaluate(
      (key) => plugin.settings.figureEdits[state.file.path][key].hidden,
      figure.key,
    ),
  );
  await page.evaluate(() => save(state.prose));
  await wait(() => ready() && !doc().querySelector("#which option"));
  assert.ok(
    await page.evaluate(
      () =>
        doc() === originalDoc &&
        doc().getElementById("edit").hidden &&
        /편집 보류/.test(statusText()),
    ),
  );

  // Exercise the serialized direct editor, rebind it after a source insertion,
  // and ensure Reset uses the original text instead of the edited display copy.
  await page.evaluate(() =>
    doc().getElementById("sections").lastElementChild.click(),
  );
  const slide = page.frameLocator(".achmage-slide-iframe");
  const finalText = slide
    .locator("#stage .slide:not([hidden]) .area")
    .getByText("확정 문장.", { exact: true });
  await page.evaluate(() => {
    state.failSave = true;
  });
  await finalText.click({ timeout: 3000,modifiers:["Alt"] });
  await slide.locator('[data-op="accent"]').click({ timeout: 3000 });
  await wait(
    () =>
      /저장 실패/.test(doc().getElementById("toast").textContent) &&
      ready() &&
      !current().querySelector(".accented"),
  );
  assert.ok(
    await page.evaluate(
      () =>
        !plugin.settings.slideEdits?.[state.file.path] &&
        view.editable &&
        !view.exportHtmlButton.disabled,
    ),
  );
  await page.evaluate(() => {
    state.failSave = false;
  });
  await finalText.click({ timeout: 3000 });
  if (!await slide.locator(".typing").count())
    await slide.locator('[data-op="text"]').click({ timeout: 3000 });
  await slide.locator(".typing").fill("직접 편집한 문장.", { timeout: 3000 });
  await page.evaluate(() => save("## 새 머리\n\n추가 정보.\n\n" + state.prose));
  await page.waitForTimeout(180);
  assert.equal(
    await page.evaluate(
      () => !!doc().querySelector(".typing") && view.exportMp4Button.disabled,
    ),
    true,
  );
  await page.keyboard.press("Enter");
  await wait(() => !!plugin.settings.slideEdits);
  await wait(
    () => ready() && current().textContent.includes("직접 편집한 문장."),
  );
  assert.ok(
    await page.evaluate(
      () =>
        doc() === originalDoc &&
        doc()
          .getElementById("original-runs")
          .textContent.includes("확정 문장."),
    ),
  );
  await slide
    .locator("#stage .slide:not([hidden]) .area")
    .getByText("직접 편집한 문장.", { exact: true })
    .click({ timeout: 3000,modifiers:["Alt"] });
  await slide.locator('[data-op="reset"]').click({ timeout: 3000 });
  await wait(() => !plugin.settings.slideEdits[state.file.path]);
  assert.match(await page.evaluate(() => current().textContent), /확정 문장/);
  // A heading rename changes the section ID. A surviving source block still
  // identifies the active content when a different section is inserted.
  await page.evaluate(() =>
    save(
      "## 서문\n\n첫 메모.\n\n" + state.disk.replace("## 정리", "## 최종 기록"),
    ),
  );
  await wait(
    () => ready() && sheets().at(-1).textContent.includes("최종 기록"),
  );
  assert.match(await page.evaluate(() => current().textContent), /확정 문장/);
  const targetGroup = await page.evaluate(() => {
    const meta = JSON.parse(doc().getElementById("decisions").textContent);
    doc().getElementById("compose-layout").click();
    doc().getElementById("density").value = "dense";
    doc().getElementById("apply-layout").click();
    if (!doc().getElementById("layout-panel").open)
      throw Error("layout closed before acknowledgement");
    save(state.disk + "\n");
    return meta.plans.at(-1).groupId;
  });
  await wait(
    () =>
      ready() &&
      JSON.parse(doc().getElementById("decisions").textContent).plans.at(-1)
        .decision.density === "dense",
  );
  assert.equal(
    await page.evaluate(
      (id) => plugin.settings.groupPreferences[state.file.path][id].density,
      targetGroup,
    ),
    "dense",
  );

  // Save failures must keep the last successful settings, preserve form
  // contents for a retry and restore eligibility for the original snapshot.
  await page.evaluate(() => {
    state.failSave = true;
    doc().getElementById("compose-layout").click();
    doc().getElementById("density").value = "sparse";
    doc().getElementById("apply-layout").click();
  });
  await wait(() => /저장 실패/.test(statusText()));
  assert.deepEqual(
    await page.evaluate(
      (id) => [
        plugin.settings.groupPreferences[state.file.path][id].density,
        doc().getElementById("layout-panel").open,
        doc().getElementById("density").value,
        view.editable,
        view.exportHtmlButton.disabled,
      ],
      targetGroup,
    ),
    ["dense", true, "sparse", true, false],
  );
  await page.evaluate(() => {
    state.failSave = false;
    doc().getElementById("close-layout").click();
    state.previousStamp = {
      path: doc().body.dataset.path,
      generation: doc().body.dataset.generation,
    };
    view.refresh();
  });
  await wait(() => ready());
  assert.equal(
    await page.evaluate(async (id) => {
      window.dispatchEvent(
        new MessageEvent("message", {
          source: view.iframe.contentWindow,
          data: {
            __achmage: "layout",
            key: id,
            patch: { density: "sparse" },
            ...state.previousStamp,
          },
        }),
      );
      await new Promise((r) => setTimeout(r, 60));
      return plugin.settings.groupPreferences[state.file.path][id].density;
    }, targetGroup),
    "dense",
    "discard stale layout messages from a reused window",
  );

  // Alternate semantic and legacy edits over one exact IndexedDB hit.
  const crossed = await page.evaluate(async () => {
    const path = "cross.md";
    const md = "## 사전 점검\n\n- 단계 가\n- 단계 나\n- 단계 다";
    const run = (edits, options = {}) =>
      compose(
        md,
        vault,
        {
          ...DEFAULT_SETTINGS,
          typographyMode: "auto",
          slideEdits: { [path]: edits },
        },
        {},
        { sourcePath: path, editable: true, livePreview: true, ...options },
      );
    const one = await run({});
    const p = one.preview.pages[0];
    const sheet = new DOMParser().parseFromString(p.html, "text/html").body
      .firstElementChild;
    const target = surface(sheet).blocks.findIndex((b) =>
      b.textContent.includes("단계 가"),
    );
    const edit = { [target]: { accent: true } };
    const legacy = await run({ [p.legacyKey]: edit });
    const current = await run({ [p.key]: edit });
    // Pre-upgrade edits have no run boundaries. The legacy markup hash
    // remains strong enough to restore a text edit. A semantic key by itself
    // cannot establish the identity of an old text run.
    const oldText = { [target]: { text: { 0: "단계 A" } } };
    const legacyText = await run({ [p.legacyKey]: oldText });
    const unproven = await run({ [p.key]: oldText });
    const video = await run(
      { [p.key]: edit },
      { captureVideoArtifact: true, editable: false },
    );
    const frame = video.videoArtifactDraft.frames[0];
    const shrink = await run({ [p.key]: { [target]: { scale: 0.5 } } });
    const missing = await run({ [p.key]: { 999: { accent: true } } });
    return {
      distinct: p.legacyKey !== p.key,
      target,
      legacy:
        legacy.pageKeys[0] === p.legacyKey &&
        !!legacy.preview.actions[p.legacyKey],
      current:
        current.pageKeys[0] === p.key && !!current.preview.actions[p.key],
      legacyText: !!legacyText.preview.actions[p.legacyKey],
      unproven:
        unproven.heldKeys.includes(p.key) && !unproven.preview.actions[p.key],
      storage: current.layoutStats.storage,
      video:
        !video.preview &&
        video.pageKeys[0] === p.key &&
        frame.svg.includes(p.key) &&
        frame.svg.includes("accented") &&
        frame.physicalIndex === 0 &&
        frame.logicalIndex === 0,
      shrunk: shrink.layoutStats.held,
      missing: missing.layoutStats.held,
      restart: { path, md, edits: { [p.key]: edit }, key: p.key },
    };
  });
  const { restart: restartInput, ...checks } = crossed;
  // Track the actual candidate nodes used for layout. Changing just the
  // copy size must remeasure the same chart and table, including their text.
  const variants = await page.evaluate(async (md) => {
    const stats = { changes: 0, rebound: 0 };
    // An about:blank probe can be populated before browser init scripts run.
    // Instrument that realm at the first contentDocument read.
    const proto = HTMLIFrameElement.prototype;
    const content = Object.getOwnPropertyDescriptor(proto, "contentDocument");
    const observed = new WeakSet();
    Object.defineProperty(proto, "contentDocument", {
      ...content,
      get() {
        const doc = content.get.call(this);
        if (!this.classList.contains("achmage-measure-plane") || !doc || observed.has(doc)) return doc;
        observed.add(doc);
        const element = doc.defaultView.Element.prototype;
        const rect = element.getBoundingClientRect;
        let previous;
        element.getBoundingClientRect = function () {
          if (this.classList.contains("v4-board")) {
            const body = this.innerHTML;
            const style = this.getAttribute("style");
            if (previous?.body === body && previous.style !== style) {
              stats.changes++;
              if (previous.node !== this.firstElementChild) stats.rebound++;
            }
            previous = { body, style, node: this.firstElementChild };
          }
          return rect.call(this);
        };
        return doc;
      },
    });
    try {
      // This probe instruments legacy .v4-board nodes. Document mode no
      // longer turns an unapproved prose passage into a chart for this test.
      await compose(md, vault, { ...DEFAULT_SETTINGS, layoutEngine:"blocks", typographyMode: "auto" }, {});
      return stats;
    } finally {
      Object.defineProperty(proto, "contentDocument", content);
    }
  }, readFileSync("examples/v4/dev/lecture.md", "utf8"));
  assert.ok(variants.changes > 0, "no chart size alternatives were measured");
  assert.equal(variants.rebound, 0, "remeasuring a grid rebuilt its identical children");
  console.log("crossed edits", checks);
  assert.ok(
    crossed.distinct &&
      crossed.target >= 0 &&
      crossed.legacy &&
      crossed.current,
  );
  assert.equal(crossed.storage, "hit");
  assert.ok(crossed.legacyText && crossed.unproven);
  assert.equal(crossed.shrunk, 1);
  assert.equal(crossed.missing, 1);
  assert.equal(crossed.video, true);
  const legacyCallbacks = await page.evaluate(async () => {
    const sections = [];
    let latest = "";
    const deck = await compose(
      state.initial,
      vault,
      {
        ...DEFAULT_SETTINGS,
        layoutEngine: "v2",
        typographyMode: "fixed",
      },
      {},
      {
        onPartial(html, count) {
          sections.push(count);
          latest = html;
        },
      },
    );
    return {
      sections,
      reusedFinal: latest === deck.html,
      slides: deck.slideCount,
    };
  });
  assert.deepEqual(legacyCallbacks, {
    sections: [1, 3],
    reusedFinal: true,
    slides: 3,
  });

  // Incompatible style contracts use a single full fallback at the prior anchor.
  await page.evaluate(() => {
    plugin.settings.defaultTheme = "spectrum";
    plugin.settings.motion = "auto";
    view.refresh();
  });
  await wait(
    () =>
      ready() &&
      doc() !== originalDoc &&
      current().classList.contains("spectrum"),
  );
  assert.match(await page.evaluate(() => current().textContent), /확정/);
  await page.evaluate(() => {
    window.newDoc = doc();
    doc().getElementById("read").click();
    save(state.disk.replace("확정", "최종"));
  });
  await wait(
    () => ready() && sheets().at(-1).textContent.includes("최종 문장"),
  );
  const activeMode = await page.evaluate(() => {
    const stage = doc().getElementById("stage");
    const reading = stage.classList.contains("reading");
    doc().getElementById("read").click();
    doc().getElementById("replay").click();
    return {
      same: doc() === newDoc,
      reading,
      position: current().textContent,
      enabled: !doc().getElementById("replay").disabled,
    };
  });
  assert.ok(activeMode.same && activeMode.reading && activeMode.enabled);
  assert.match(activeMode.position, /최종 문장/);
  await wait(() => doc().querySelectorAll(".entry-fx").length === 1);
  await page.evaluate(() => {
    state.file = { basename: "별도", extension: "md", path: "별도.md" };
    state.editor = state.disk = "## 다른 노트\n\n새 문장.";
    state.events["active-leaf-change"]();
  });
  await wait(
    () => ready() && doc() !== newDoc && current().textContent.includes("별도"),
  );
  assert.deepEqual(
    await page.evaluate(() => [
      sheets().length,
      doc().getElementById("count").textContent,
    ]),
    [2, "1 / 2"],
  );
  await page.evaluate(() => {
    plugin.settings.motion = "reduce";
    plugin.settings.typographyMode = "auto";
    save("## Head\n\nred *green* blue");
  });
  await wait(() => ready() && !!doc().querySelector("#stage em"));
  await page.evaluate(() =>
    doc().getElementById("sections").lastElementChild.click(),
  );
  await slide
    .locator("#stage .slide:not([hidden]) em")
    .dblclick({ timeout: 3000 });
  await slide.locator(".typing").fill("lime", { timeout: 3000 });
  await page.keyboard.press("Enter");
  await wait(() => !!plugin.settings.slideEdits?.[state.file.path]);
  await page.evaluate(() => {
    state.savedRun = JSON.stringify(
      plugin.settings.slideEdits[state.file.path],
    );
    save("## Head\n\nred green *blue*");
  });
  await wait(() => ready() && current().textContent.includes("red green"));
  assert.deepEqual(
    await page.evaluate(() => [
      current().querySelector("em").textContent,
      /편집 보류/.test(statusText()),
      view.pageKeys.includes(current().dataset.key),
    ]),
    ["blue", true, false],
    "matching flattened text cannot prove the same editable runs",
  );
  await slide
    .locator("#stage .slide:not([hidden]) em")
    .click({ timeout: 3000 });
  assert.ok(
    await page.evaluate(async () => {
      const key = current().dataset.key;
      await view.saveAdjustment(key, { 0: { accent: true } });
      return (
        state.savedRun ===
          JSON.stringify(plugin.settings.slideEdits[state.file.path]) &&
        doc().getElementById("tweak").hidden
      );
    }),
    "a held edit must survive attempts to overwrite its page",
  );
  await page.evaluate(() => save("## Head\n\nred *green* blue"));
  await wait(
    () => ready() && current().querySelector("em")?.textContent === "lime",
  );
  await page.evaluate(() => save("## 실습 순서\n\n접수 → 확인 → 반려?"));
  await wait(
    () => ready() && sheets().some((s) => s.textContent.includes("반려?")),
  );
  await page.evaluate(() => {
    const next = doc().getElementById("next");
    for (let i = 0; i < sheets().length && !next.disabled; i++) next.click();
    doc().getElementById("compose-layout").click();
    const box = doc().querySelector("#figure-choices input");
    if (!box || box.checked || doc().querySelector("#stage .diagram"))
      throw Error("Invalid suggestion state");
    box.click();
    doc().getElementById("apply-layout").click();
  });
  await wait(
    () => ready() && !!doc().querySelector('#stage [data-auto="flowchart"]'),
  );
  assert.ok(
    await page.evaluate(() =>
      Object.values(plugin.settings.groupPreferences[state.file.path]).some(
        (p) => p.approved?.length,
      ),
    ),
  );
  await page.evaluate(() => save("## 실습 순서\n\n접수 → 확인 → 보류?"));
  await wait(
    () => ready() && sheets().some((s) => s.textContent.includes("보류?")),
  );
  assert.equal(
    await page.evaluate(
      () => !!doc().querySelector('#stage [data-auto="flowchart"]'),
    ),
    false,
  );
  await page.evaluate(() => {
    plugin.settings.layoutEngine = "v2";
    save("## 불완전\n\n~~~text\n입력 중");
  });
  await wait(() => ready() && !!doc().querySelector("pre"));
  assert.ok(
    await page.evaluate(
      () => view.exportHtmlButton.disabled && view.exportMp4Button.disabled,
    ),
  );
  // A first section can span several pages when the title is omitted.
  await page.evaluate(() => {
    state.file = { basename: "표", path: "표.md", extension: "md" };
    state.coverless = true;
    state.resume = null;
    state.hold =
      state.editor =
      state.disk =
        "## 여러 장\n\n|이름|순서|\n|---|---|\n" +
        Array.from(
          { length: 65 },
          (_, i) => "|행" + i + "|" + (i + 1) + "|",
        ).join("\n") +
        "\n\n## 끝\n\n마침.";
    state.events["active-leaf-change"]();
  });
  await wait(
    () => state.resume && sheets().length > 1 && /첫 (섹션|두 장)/.test(statusText()),
  );
  await slide.locator("#stage").press("ArrowRight", { timeout: 3000 });
  const activeFrame = await page.evaluate(() => {
    const n = view.iframe.contentWindow.achmageFrameIndex;
    state.resume();
    state.hold = undefined;
    return n;
  });
  assert.equal(activeFrame, 1);
  await wait(() => ready());
  assert.equal(
    await page.evaluate(() => view.iframe.contentWindow.achmageFrameIndex),
    1,
  );
  // A deck of short sections can be smaller than the old byte threshold.
  // Hold final delivery to prove Next works in the actual pending player.
  await page.evaluate(() => {
    state.coverless = false;
    state.file = { basename: "첫 넘김", path: "첫 넘김.md", extension: "md" };
    plugin.settings.layoutEngine = "semantic";
    state.resume = null;
    state.hold = state.editor = state.disk = Array.from(
      { length: 8 }, (_, i) => "## 자료 " + (i + 1) + "\n\n관찰 문장 " + (i + 1) + ".",
    ).join("\n\n");
    state.events["active-leaf-change"]();
  });
  await wait(() => state.resume && sheets().length === 2 && /첫 두 장/.test(statusText()));
  const pair = await page.evaluate(() => {
    const call = state.calls.at(-1);
    state.pairDoc = doc();
    state.pairPages = sheets();
    doc().getElementById("next").click();
    const result = [
      call.first, call.pendingAtCommit, call.paintBlocksLayout,
      current() === state.pairPages[1], current().textContent.includes("관찰 문장 1"),
      view.exportHtmlButton.disabled, view.exportMp4Button.disabled,
      doc().getElementById("compose-layout").disabled,
    ];
    state.resume();
    state.resume = state.hold = undefined;
    return result;
  });
  assert.deepEqual(pair, [2, true, false, true, true, true, true, true]);
  await wait(() => ready() && sheets().length > 2);
  const navigation = await page.evaluate(() => {
    const cards = [...doc().querySelectorAll("#stage > .slide")];
    const buttons = [...doc().querySelectorAll("#sections button")];
    const position = (n) =>
      cards.every((c, i) => c.hidden === (i !== n) && c.inert === (i !== n)) &&
      buttons.every((b, i) => b.getAttribute("aria-current") === String(i === n) &&
        b.classList.contains("past") === (i <= n) &&
        b.style.getPropertyValue("--done") === (i <= n ? "100%" : "0%"));
    const kept = doc() === state.pairDoc && current() === state.pairPages[1] &&
      state.pairPages.every((sheet, i) => sheet === sheets()[i]) && position(1);
    const changes = new MutationObserver(() => {});
    changes.observe(doc().body, {
      attributes: true, subtree: true, attributeFilter: ["hidden", "inert", "aria-current"],
    });
    doc().getElementById("next").click();
    const touched = new Set(changes.takeRecords().map((r) => r.target));
    changes.disconnect();
    const local = position(2) && cards.filter((c) => touched.has(c)).length === 2 &&
      buttons.filter((b) => touched.has(b)).length === 2;
    buttons.at(-1).click();
    const end = position(cards.length - 1);
    buttons[0].click();
    return [kept, local, end, position(0), !view.exportHtmlButton.disabled];
  });
  assert.deepEqual(navigation, [true, true, true, true, true]);
  const beforeClose = await page.evaluate(async () => {
    const n = state.calls.length;
    save(state.initial);
    await view.onClose();
    await new Promise((r) => setTimeout(r, 160));
    return n === state.calls.length;
  });
  assert.equal(beforeClose, true);
  const cachedMetrics = await page.evaluate(async () => {
    const faces = await Promise.all([
      new FontFace("Pretendard Variable", "url(" + PRETENDARD_WOFF2_DATAURL + ")", {weight:"100 900"}).load(),
      new FontFace("JetBrains Mono", "url(" + JETBRAINS_MONO_WOFF2_DATAURL + ")", {weight:"100 800"}).load(),
    ]);
    let unregister = registerBundle(document, faces);
    let planes = 0;
    const record = (changes) => {
      for (const change of changes) for (const node of change.addedNodes)
        if (node.classList?.contains("achmage-measure-plane")) planes++;
    };
    const observer = new MutationObserver(record);
    observer.observe(document.body, {childList:true});
    const open = async () => {
      planes = 0;
      const deck = await compose("## 다시 읽기\n\n한글과 ABC", vault,
        {...DEFAULT_SETTINGS, fontChoice:"pretendard", semanticSelection:"combined", cacheLayouts:true},
        {}, {sourcePath:"글꼴 재사용.md", editable:true, livePreview:true});
      record(observer.takeRecords());
      return [deck.layoutStats.storage, planes, deck.preview.pages.map((p) => p.html)];
    };
    try {
      const cold = await open(), warm = await open();
      unregister();
      unregister = registerBundle(document, faces);
      const refreshed = await open();
      return [cold[0], cold[1] >= 2, warm[0], warm[1], refreshed[0], refreshed[1],
        JSON.stringify(cold[2]) === JSON.stringify(warm[2])];
    } finally {
      observer.disconnect();
      unregister();
    }
  });
  assert.deepEqual(cachedMetrics, ["miss", true, "hit", 0, "hit", 1, true]);
  // A fresh JS realm has no open-store map or previous in-memory deck.
  await page.reload();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const restart = await page.evaluate(async ({ md, path, edits, key }) => {
    window.activeDocument = document;
    const deck = await compose(
      md,
      { getName: () => "preview" },
      {
        ...DEFAULT_SETTINGS,
        typographyMode: "auto",
        slideEdits: { [path]: edits },
      },
      {},
      { sourcePath: path, editable: true, livePreview: true },
    );
    return [
      deck.layoutStats.storage,
      !!deck.preview.actions[key],
      deck.layoutStats.measured,
    ];
  }, restartInput);
  assert.deepEqual(restart, ["hit", true, 0]);
  assert.deepEqual(errors, []);
  console.log("preview + reload ok");
} finally {
  await browser.close();
}
