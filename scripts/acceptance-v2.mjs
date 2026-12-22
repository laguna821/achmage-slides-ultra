import { installBrowserStyles } from "./browser-styles.mjs";
import { tmpdir } from "node:os";
import { join, dirname, resolve, basename } from "node:path";
import { verifyRecordedMotion } from "./acceptance-53.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
  mkdtempSync,
  rmSync,
} from "node:fs";

const bundle = await build({
  stdin: {
    contents: `import { compose } from './src/v2/render';
    import { migrate, setScene, choosePreset, sceneDefaults, DEFAULT_SETTINGS as defaults } from './src/settingsDefaults';
    import { TYPOGRAPHIC_SCALES as scales } from './src/settings';
    import { validateEdit } from './src/v2/edits';
    import { inferDiagram } from './src/v2/atlas';
    import { archetypeCss } from './src/v5/archetypes';
    import { assertVideoCaptureSafe, auditVideoDeckArtifact, normalizeVideoDeckArtifact } from './src/video/videoArtifact';
    import { VideoFrameCompositor } from './src/video/videoCompositor';
    import { createVideoTimeline,sampleVideoTimeline } from './src/video/videoTimeline';
    import { encodeVideoToPartialFile } from './src/video/videoEncoder';
    import { clearLayoutCache } from './src/v2/cache';
    Object.assign(window,{archetypeCss,assertVideoCaptureSafe,auditVideoDeckArtifact,clearLayoutCache,setScene,choosePreset,sceneDefaults,compose,validateEdit,inferDiagram,migrate,defaults,scales,normalizeVideoDeckArtifact,VideoFrameCompositor,createVideoTimeline,sampleVideoTimeline,encodeVideoToPartialFile});`,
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
mkdirSync("build/v2", { recursive: true });
const errors = [],
  requests = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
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
const render = (md, opts = {}, title = "Demo", editable = false) =>
  page.evaluate(
    async ({ md, opts, title, editable }) => {
      const deck = await window.compose(
        md,
        {},
        {
          ...window.defaults,
          autoHideControls: false,
          bodyWashOpacity:
            window.sceneDefaults[opts.defaultTheme ?? "signature"].body,
          sceneOpacity:
            window.sceneDefaults[opts.defaultTheme ?? "signature"].scene,
          tier3WashOpacity:
            window.sceneDefaults[opts.defaultTheme ?? "signature"].wash,
          ...opts,
        },
        {},
        { title, captureVideoArtifact: true, editable, sourcePath: "demo.md" },
      );
      window.art = deck.videoArtifactDraft;
      window.edits = deck.editorEntries;
      const frame = document.createElement("iframe");
      frame.style.cssText =
        "position:fixed;inset:0;width:100%;height:100%;border:0";
      const ready = new Promise((r) => (frame.onload = r));
      frame.srcdoc = deck.html;
      document.body.replaceChildren(frame);
      await ready;
      await frame.contentDocument.fonts.ready;
      return deck.slideCount;
    },
    { md, opts, title, editable },
  );
const inspect = (fn) => page.frames().at(-1).evaluate(fn);
const cells = () =>
  inspect(() =>
    Array.from(document.querySelectorAll(".sheet tbody tr"), (r) =>
      Array.from(r.cells, (c) => c.textContent),
    ),
  );
const table = readFileSync(
  "src/tests/fixtures/native-1920-v5-prd/stress-table-50rows.md",
  "utf8",
);
try {
  assert.equal(
    await page.evaluate(() => {
      const old = {
        settingsVersion: 9,
        tier2Layouts: false,
        tier3Backgrounds: false,
        defaultTheme: "hallym-light",
        baseFontSize: 24,
        typographicScale: "goldenRatio",
      };
      const s = migrate(old);
      return (
        s.tier2Layouts &&
        s.tier3Backgrounds &&
        s.defaultTheme === "hallym" &&
        s.baseFontSize === 24 &&
        JSON.stringify(s) === JSON.stringify(migrate(s)) &&
        !migrate(s, true).tier2Layouts
      );
    }),
    true,
  );
  assert.equal(
    await page.evaluate(() => {
      const s = migrate(null);
      const values = new Set();
      for (const key of Object.keys(sceneDefaults)) {
        choosePreset(s, key);
        values.add(s.sceneOpacity + "|" + s.tier3WashOpacity);
        setScene(s, 0.4, 0.65);
        s.tier3BgOverrides[key] = "my-art.png";
      }
      for (const key of Object.keys(sceneDefaults)) {
        choosePreset(s, key);
        if (s.sceneOpacity !== 0.4 || s.tier3WashOpacity !== 0.65) return false;
        choosePreset(s, key, true);
        if (
          s.sceneOpacity !== sceneDefaults[key].scene ||
          s.tier3WashOpacity !== sceneDefaults[key].wash ||
          s.tier3BgOverrides[key]
        )
          return false;
      }
      return Object.keys(sceneDefaults).length === 6 && values.size === 6 && s.autoHideControls;
    }),
    true,
  );
  await page.mouse.move(30, 60);
  await render(
    "## 녹음과 기록\n- 장면 하나\n- 장면 둘\n\n## 공개\n다음 장입니다.",
    { autoHideControls: true },
    "관찰을 위한 시간",
  );
  const edge = page.frames().at(-1),
    stageBox = await edge.locator("#stage").boundingBox();
  const visible = async (on) =>
    edge.waitForFunction(
      (on) =>
        getComputedStyle(document.getElementById("tray")).opacity ===
        (on ? "1" : "0"),
      on,
      { timeout: 2500 },
    );
  await visible(false);
  assert.equal(
    await edge.evaluate(
      () =>
        getComputedStyle(document.querySelector("#sections button"), "::before")
          .height,
    ),
    "4px",
  );
  await page.screenshot({ path: "build/v2/folded.png" });
  await page.mouse.move(720, 897);
  await visible(true);
  assert.deepEqual(await edge.locator("#stage").boundingBox(), stageBox);
  await page.screenshot({ path: "build/v2/unfolded.png" });
  await edge.locator("#pin").click();
  await page.mouse.move(700, 65);
  await page.waitForTimeout(930);
  await visible(true);
  await edge.locator("#pin").click();
  await page.mouse.move(700, 65);
  await page.keyboard.press("Escape");
  await visible(false);
  await edge.locator("#next").focus();
  await visible(true);
  await page.keyboard.press("Escape");
  await visible(false);
  await edge
    .locator("#sections button")
    .last()
    .dispatchEvent("pointerdown", { pointerType: "touch", bubbles: true });
  await edge.locator("#sections button").last().dispatchEvent("click");
  await visible(true);
  assert.equal(await edge.evaluate(() => window.achmageGroupIndex), 0);
  await edge
    .locator("#sections button")
    .last()
    .dispatchEvent("pointerdown", { pointerType: "touch", bubbles: true });
  await edge.locator("#sections button").last().dispatchEvent("click");
  assert.equal(await edge.evaluate(() => window.achmageGroupIndex), 2);
  await page.setViewportSize({ width: 360, height: 650 });
  assert.equal(
    await edge.evaluate(
      () => document.querySelector("#tray").scrollWidth <= innerWidth,
    ),
    true,
  );
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.evaluate(() =>
    document
      .querySelector("iframe")
      .contentWindow.postMessage(
        { __achmage: "controls", auto: false, scene: 0.4, wash: 0.65 },
        "*",
      ),
  );
  await edge.waitForFunction(
    () =>
      document.documentElement.style.getPropertyValue("--scene-wash") === "65%",
    null,
    { timeout: 1500 },
  );
  assert.equal(
    await edge.evaluate(
      () => getComputedStyle(document.querySelector(".cover .scene")).opacity,
    ),
    "0.4",
  );
  console.log(
    "Auto hide, keyboard, pointer, touch, compact width, theme reset, live wash OK",
  );
  for (const baseFontSize of [16, 24, 28, 40]) {
    const count = await render(table, {
      baseFontSize,
      typographicScale: "goldenRatio",
    });
    const data = await cells();
    assert.equal(data.length, 50);
    assert.equal(new Set(data.map((r) => r.join("|"))).size, 50);
    console.log({ baseFontSize, count, rows: data.length });
  }
  if (process.env.ASU_MATRIX) {
    const dir = "src/tests/fixtures/native-1920-v5-prd/";
    const files = readdirSync(dir)
      .filter((x) => x.endsWith(".md"))
      .map((x) => [x, readFileSync(dir + x, "utf8")]);
    const matrix = await page.evaluate(
      async ({ table, files }) => {
        const runs = [],
          fixtures = [],
          failed = [];
        const reference = table
          .split(/\r?\n/)
          .filter((s) => s.startsWith("|"))
          .slice(2)
          .map((s) =>
            s
              .slice(1, -1)
              .split("|")
              .map((x) => x.trim()),
          );
        for (const typographicScale of Object.keys(scales))
          for (let baseFontSize = 16; baseFontSize <= 40; baseFontSize++) {
            const deck = await compose(
              table,
              {},
              { ...defaults, baseFontSize, typographicScale },
              {},
              { title: "표" },
            );
            const parsed = new DOMParser().parseFromString(
              deck.html,
              "text/html",
            );
            const rows = Array.from(parsed.querySelectorAll("tbody tr"), (r) =>
              Array.from(r.cells, (c) => c.textContent.trim()),
            );
            const headers = parsed.querySelectorAll("thead").length;
            if (
              JSON.stringify(rows) !== JSON.stringify(reference) ||
              headers !== parsed.querySelectorAll("table").length
            )
              throw Error(
                "row coverage " + baseFontSize + " " + typographicScale,
              );
            runs.push({ baseFontSize, typographicScale, headers });
          }
        for (const [name, md] of files) {
          try {
            const deck = await compose(md, {}, defaults, {}, { title: name });
            fixtures.push([name, deck.slideCount]);
          } catch (e) {
            failed.push([name, String(e)]);
          }
        }
        return { runs, fixtures, failed };
      },
      { table, files },
    );
    writeFileSync("build/v2/matrix.json", JSON.stringify(matrix, null, 2));
    console.log(
      "matrix",
      matrix.runs.length,
      matrix.fixtures.length,
      matrix.failed,
    );
    assert.deepEqual(matrix.failed, []);
  }
  await page.evaluate(() => {
    window.addEventListener("message", (e) => {
      if (e.data?.__achmage === "adjust") window.lastAdjustment = e.data;
    });
  });
  const custom = await page.evaluate(async () => {
    const cv = document.createElement("canvas");
    cv.width = 24;
    cv.height = 16;
    const uri = cv.toDataURL("image/png");
    const deck = await compose(
      "## 코드\n~~~text\nhello\n~~~\n\n## 글\n사진 위의 문장",
      {},
      defaults,
      { signature: uri },
      { title: "내 이미지" },
    );
    const doc = new DOMParser().parseFromString(deck.html, "text/html");
    return [
      deck.html.split(uri).length - 1,
      doc.querySelectorAll(".dense .scene").length,
      doc.querySelectorAll(".sheet:not(:has(.scene))").length,
    ];
  });
  assert.deepEqual(custom, [1, 1, 0]);
  const brief = Array.from(
    { length: 25 },
    (_, i) => "짧은 문단 " + i + "도 보이는 순서를 보존합니다.",
  ).join("\n\n");
  await render("## 첫 주제\n### 현장에서 얻은 질문\n" + brief);
  assert.equal(
    await inspect(
      () => document.querySelectorAll(".area>h3:only-child").length,
    ),
    0,
  );
  assert.equal(
    await inspect(() =>
      [...document.querySelectorAll(".area p")]
        .map((p) => p.textContent)
        .join(""),
    ),
    brief.replace(/\n/g, ""),
  );
  assert.ok(
    (await inspect(() => document.querySelectorAll(".sheet").length)) < 11,
  );
  await render("~~~text\nhello\n~~~\n\n" + table, { tier3Backgrounds: false });
  assert.equal(
    await inspect(() => document.querySelectorAll(".scene").length),
    0,
  );
  const directSample = "## 관찰\n- 첫 번째\n- 두 번째\n- 세 번째";
  // This fixture addresses individual list items. The 5.3 presentation group has separate coverage.
  await render(directSample, { layoutEngine:"blocks", defaultTheme: "hallym" }, "화면 편집", true);
  const dframe = page.frames().at(-1);
  await dframe.locator("#next").click();
  const card = dframe.locator(".item").first();
  await card.click();
  await dframe.locator('[data-op="smaller"]').click({ timeout: 3000 });
  await dframe.locator('[data-op="accent"]').click({ timeout: 3000 });
  await page.waitForFunction(
    () => window.lastAdjustment?.items?.[1]?.accent === true,
    null,
    { timeout: 3000 },
  );
  const box = await card.boundingBox();
  const x = box.x + box.width / 2,
    y = box.y + box.height / 2;
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x, y + 10, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction(() => window.lastAdjustment.items[1].y > 0, null, {
    timeout: 3000,
  });
  await dframe.locator('[data-op="text"]').click();
  await dframe.locator(".typing").fill("발표용 문구");
  await page.keyboard.press("Enter");
  await dframe.locator('[data-op="undo"]').click();
  assert.equal(await card.textContent(), "첫 번째");
  await dframe.locator('[data-op="redo"]').click();
  assert.equal(await card.textContent(), "발표용 문구");
  await page.screenshot({ path: "build/v2/direct.png" });
  const saved = await page.evaluate(() => window.lastAdjustment);
  const edits = {
    defaultTheme: "hallym", layoutEngine:"blocks",
    slideEdits: { "demo.md": { [saved.key]: saved.items } },
  };
  await render(directSample, edits);
  assert.equal(
    await inspect(() => document.querySelector(".item").textContent),
    "발표용 문구",
  );
  assert.ok(
    await page.evaluate(() => art.frames[1].svg.includes("발표용 문구")),
  );
  await render(directSample.replace("첫 번째", "수정한 원문"), edits);
  assert.equal(
    await inspect(() => document.querySelector(".item").textContent),
    "수정한 원문",
  );
  await render(directSample, {
    defaultTheme: "hallym", layoutEngine:"blocks",
    slideEdits: { "demo.md": { [saved.key]: { 1: { x: 450 } } } },
  });
  assert.equal(
    await inspect(() => document.querySelector(".item").style.transform),
    "",
  );
  console.log("inline adjust, undo, overlap, stale match and MP4 snapshot OK");
  const prose = [
    "숫자가 늘어나면 정말 더 잘 이해할 수 있을까? 표에 담긴 모든 수치를 한 번에 읽는 일은 쉽지 않다. 발표를 듣는 사람은 화면과 발표자의 목소리에 번갈아 주의를 기울인다. 그래서 무엇을 먼저 읽는지에 따라 같은 연구를 다르게 기억할 수 있다.",
    "예를 들어 지난해에 비해 이용자가 **3.14배**로 늘었다는 보고를 생각해 보자. 첫 달에는 방문하는 사람이 아주 적었다. 중간에 운영 시간이 바뀌면서 상황이 달라졌다. 하지만 단순히 두 수치만 보여주면 이런 배경은 보이지 않는다.",
    "자료를 검토한 사람은 “도표에서 가장 먼저 보인 것은 무엇인가?”라고 물었다. 한 참여자는 유독 비어 있는 기간을 지목했다. 다른 참여자는 그 옆에서 갑자기 늘어난 작은 수치를 가리켰다.",
    "따라서 어떤 질문에 답하려는지 먼저 살펴야 한다. 이야기의 흐름에 따라 정보를 나누어 보여주는 것은 독자가 관찰한 순서와 자신의 해석을 구분할 시간을 마련하는 일이다.",
  ];
  const essay = prose.join("\n\n");
  const entries = Array.from(
    { length: 7 },
    (_, i) =>
      "항목" +
      (i + 1) +
      " " +
      "긴 항목은 한눈에 읽을 수 있어야 한다. ".repeat(6).trim(),
  );
  const adjacency = [
    "## 보고",
    "### 일별 비교",
    "|대상|결과|\n|---|---|\n|가|준비<br>검토|\n|나|`<br>`|\n|다|<br onclick=x>|\n|라|다음<br />행|",
    "자료의 범위는 이번 달입니다.",
    "### 실행 목록",
    entries.map((t) => "- " + t).join("\n"),
    "### 원문 코드",
    "```txt\n<br>\n```",
    "## 결론",
    "설명을 먼저 확인해야 할까? " +
      "같은 범위 안에서 두 가지 조건을 비교해 결정한다. ".repeat(5) +
      "(기록 00:01:02~00:02:03)",
    essay,
  ].join("\n\n");
  for (const defaultTheme of ["signature", "hallym", "spectrum", "bloom"]) {
    // Several headings can share one page. Check the nearest owned content
    // before asserting the previous compositor's tile and caption contracts.
    await render(adjacency, {semanticSelection:"baseline",defaultTheme,autoDiagrams:false,baseFontSize:28});
    const body=await inspect(() => {
      const nodes=[...document.querySelectorAll(".area h3,.area table,.area pre,.area li,.area .item")];
      const near=(title,sel)=>{
        const head=nodes.find(e=>e.matches("h3") && e.textContent===title);
        const next=nodes[nodes.indexOf(head)+1];
        return !!head && !!next?.matches(sel) && head.closest(".area")===next.closest(".area");
      };
      return {
        attached:[near("일별 비교","table"),near("실행 목록","li,.item"),near("원문 코드","pre")],
        ordered:nodes.filter(e=>e.matches("li,.item")).map(e=>e.textContent.trim()),
        unsafe:!!document.querySelector("td [onclick]"),
        cells:document.querySelectorAll("td br").length,
      };
    });
    assert.deepEqual(body.attached,[true,true,true]);
    assert.deepEqual(body.ordered,entries);
    assert.equal(body.unsafe,false);
    assert.equal(body.cells,2);
    await render(adjacency, {
      layoutEngine:"blocks",
      defaultTheme,
      autoDiagrams: false,
      baseFontSize: 28,
    });
    const state = await inspect(() => {
      const areas = [...document.querySelectorAll(".area")];
      const linked = (name, sel) =>
        areas.some(
          (a) =>
            a.querySelector("h3")?.textContent === name && a.querySelector(sel),
        );
      return {
        headers: [
          linked("일별 비교", "table"),
          linked("실행 목록", ".tiles"),
          linked("원문 코드", "pre"),
        ],
        rowBreaks: document.querySelectorAll("td br").length,
        unsafe: !!document.querySelector("td [onclick]"),
        literal: [...document.querySelectorAll("td code,pre code")].map((c) =>
          c.textContent.trim(),
        ),
        foot: document.querySelector(".area table + .table-note")?.textContent,
        entries: [...document.querySelectorAll(".item")].map((e) =>
          e.textContent.trim(),
        ),
        sizes: [...document.querySelectorAll(".tiles")].map(
          (e) => e.childElementCount,
        ),
        tone: document.querySelectorAll(
          "[data-backdrop=tone] .scene-clip .scene",
        ).length,
        refs: [...document.querySelectorAll(".time-ref")].map(
          (e) => e.textContent,
        ),
      };
    });
    assert.deepEqual(state.headers, [true, true, true]);
    assert.equal(state.rowBreaks, 2);
    assert.equal(state.unsafe, false);
    assert.deepEqual(state.literal, ["<br>", "<br>"]);
    assert.equal(state.foot, "자료의 범위는 이번 달입니다.");
    assert.deepEqual(state.entries, entries);
    assert.ok(
      state.sizes.length > 1 && state.sizes.every((n) => n > 1),
      state.sizes.join(","),
    );
    assert.ok(state.tone > 0);
    assert.deepEqual(state.refs, ["(기록 00:01:02~00:02:03)"]);
    const overflow = await page.evaluate(async () => {
      const audit = await auditVideoDeckArtifact(async () => art, {
        activeDocument: document,
        vault: { getFiles: () => [] },
        sourcePath: "demo.md",
        maxPasses: 1,
        shrinkMargin: 28,
      });
      return [audit.converged, audit.finalOverflowPx];
    });
    assert.deepEqual(overflow, [true, 0]);
  }
  console.log(
    "Heading adjacency, table breaks and source note, balanced list, transcript, full frame audit OK",
  );
  for (const baseFontSize of [16, 28, 40]) {
    const legacyEssay = { semanticSelection: "baseline", baseFontSize, defaultTheme: "hallym" };
    const n = await render(essay, legacyEssay);
    assert.ok(n > 1 && n === await page.evaluate(() => art.frames.length));
    const actual = await inspect(() =>
      Array.from(
        document.querySelectorAll(".area .prose"),
        (p) => p.textContent,
      ).join(""),
    );
    assert.equal(actual, prose.join("").replaceAll("**", ""));
    assert.equal(
      await inspect(() => document.querySelectorAll(".area strong").length),
      1,
    );
    const copy = await page.evaluate(() => art.frames.map((f) => f.svg));
    await render(essay, legacyEssay);
    assert.deepEqual(
      await page.evaluate(() => art.frames.map((f) => f.svg)),
      copy,
    );
    if (baseFontSize === 28) {
      await page.frames().at(-1).locator("#next").click();
      await page.screenshot({ path: "build/v2/essay.png" });
    }
  }
  // Presentation mode may pack the same essay into fewer pages. Compare
  // every visible occurrence without assuming a minimum page count.
  for(const baseFontSize of [16,28,40]){
    await render(essay,{layoutEngine:"semantic",semanticSelection:"combined",baseFontSize,defaultTheme:"hallym"},"");
    const actual=await inspect(()=>Array.from(document.querySelectorAll(".area"),a=>a.textContent).join(""));
    const letters=s=>s.normalize("NFC").replace(/\s+/gu,"");
    assert.equal(letters(actual),letters(prose.join("").replaceAll("**","")));
    assert.equal(await inspect(()=>document.querySelectorAll(".area strong").length),1);
  }
  const examples = [
    "접수한 뒤 검토하고, 승인되면 게시한다.",
    "2020년 개관, 2022년 자료실 이전, 2025년 재개관.",
    "미디어는 인쇄, 방송, 디지털로 나뉜다.",
    "구성비는 도보 40%, 자전거 35%, 버스 25%이다.",
  ];
  const atlas = examples.join("\n\n");
  // The 5.3 presentation also recognizes the named hierarchy and the complete share breakdown.
  await render(atlas, {defaultTheme: "spectrum"}, "네 가지 도식", true);
  const presentationCopy = await inspect(() => Array.from(document.querySelectorAll(".area"), a=>a.textContent).join(""));
  for(const line of examples) assert.equal(presentationCopy.split(line).length,2);
  const certified=await inspect(()=>Array.from(document.querySelectorAll("[data-auto]"),e=>({
    kind:e.dataset.auto,ink:e.querySelector("svg")?.textContent??""
  })));
  assert.deepEqual(certified.map(x=>x.kind),["timeline","mindmap","pie"]);
  for (const token of ["인쇄","방송","디지털"])
    assert.ok(certified[1].ink.includes(token),"hierarchy lost "+token);
  for (const token of ["도보","자전거","버스"])
    assert.ok(certified[2].ink.includes(token),"share lost "+token);
  for(const token of ["2020","개관","2022","자료실 이전","2025","재개관"])
    assert.ok(certified[0].ink.includes(token),"timeline lost "+token);
  const documentLayout = {semanticSelection: "baseline"};
  await render(atlas, { ...documentLayout, defaultTheme: "spectrum" }, "네 가지 도식", true);
  const families = await inspect(() =>
    Array.from(document.querySelectorAll("[data-auto]"), (e) => e.dataset.auto),
  );
  console.log("paragraph diagrams", families);
  assert.deepEqual(families, ["flowchart", "timeline", "mindmap", "pie"]);
  assert.deepEqual(
    await inspect(() =>
      Array.from(document.querySelectorAll(".evidence"), (e) => e.textContent),
    ),
    examples,
  );
  assert.ok(
    await page.evaluate(() =>
      [
        "개별 항목, 일반 원칙, 마지막 생각.",
        "구성비는 자료 70%, 분석 10%이다.",
        "시작 → 중간 → 완료되지 않을 수도 있다.",
        "2022년 이전, 2021년 개관.",
        "단순한 문장이다. 다음 이야기다.",
      ].every((t) => !inferDiagram(t)),
    ),
  );
  const ep = page.frames().at(-1);
  await ep.locator("#next").click();
  await page.screenshot({ path: "build/v2/automatic.png" });
  await ep.locator("#edit").click();
  await ep.locator("#direction").selectOption("TD");
  await ep.locator("#labels input").first().fill("서류 접수");
  await page.screenshot({ path: "build/v2/edit.png" });
  const message = page.evaluate(
    () =>
      new Promise((resolve) =>
        window.addEventListener("message", function listener(e) {
          if (e.data?.__achmage === "figure") {
            window.removeEventListener("message", listener);
            resolve(e.data);
          }
        }),
      ),
  );
  await ep.locator("#apply").click();
  const response = await message;
  const patch = await page.evaluate(
    (d) =>
      validateEdit(
        edits.find((e) => e.key === d.key),
        d.patch,
      ),
    response,
  );
  const changes = { ...documentLayout, figureEdits: { "demo.md": { [response.key]: patch } } };
  await render(atlas, changes);
  assert.ok(
    await inspect(
      () =>
        document.querySelector(".diagram").textContent.includes("서류 접수") &&
        !document.getElementById("edit"),
    ),
  );
  assert.ok(
    await page.evaluate(() =>
      art.frames.some((f) => f.svg.includes("서류 접수")),
    ),
  );
  await render(atlas.replace("접수한", "도착한"), changes);
  assert.ok(
    !(await inspect(() =>
      document.querySelector(".diagram").textContent.includes("서류 접수"),
    )),
  );
  await render(
    atlas,
    { ...documentLayout, figureEdits: { "demo.md": { [response.key]: { hidden: true } } } },
    "네 가지 도식",
    true,
  );
  assert.equal(
    await inspect(() => document.querySelectorAll("[data-auto]").length),
    3,
  );
  assert.ok(
    await inspect(() =>
      document.querySelector("main").textContent.includes("접수한 뒤"),
    ),
  );
  assert.ok(
    await page.evaluate(() => {
      try {
        validateEdit(edits[0], { code: "not mermaid" });
        return false;
      } catch {
        return true;
      }
    }),
  );
  await render(atlas, documentLayout);
  assert.ok(
    await inspect(() =>
      document.querySelector(".diagram").textContent.includes("접수"),
    ),
  );
  console.log("essay, diagram patches and export OK");
  const list = Array.from({ length: 1003 }, (_, i) => "- 항목 " + (i + 1)).join(
    "\n",
  );
  await render(list, {layoutEngine:"blocks"});
  assert.deepEqual(
    await inspect(() =>
      Array.from(document.querySelectorAll(".sheet .item"), (n) =>
        n.textContent.trim(),
      ),
    ),
    list.split("\n").map((s) => s.slice(2)),
  );
  const code = Array.from(
    { length: 430 },
    (_, i) => "## " + i + " [[wiki]] ==text== ![[file.png]]",
  ).join("\n");
  await render("~~~text\n" + code + "\n~~~");
  assert.equal(
    await inspect(() =>
      Array.from(
        document.querySelectorAll(".sheet pre code"),
        (e) => e.textContent,
      ).join(""),
    ),
    code + "\n",
  );
  const huge = "가나다라마바사".repeat(1200);
  await render("## 한 셀\n| A | B |\n|---|---|\n| 키 | " + huge + " |", {
    baseFontSize: 40,
  });
  assert.equal(
    await inspect(() =>
      Array.from(document.querySelectorAll(".record"), (e) => e.textContent)
        .join("")
        .replace(/[^가-힣]/gu, "")
        .slice(1),
    ),
    huge,
  );
  const col = Array.from({ length: 29 }, (_, i) => "C" + i);
  await render(
    "|" +
      col.join("|") +
      "|\n|" +
      col.map(() => "---").join("|") +
      "|\n|" +
      col.map((s) => "row" + s).join("|") +
      "|",
    { baseFontSize: 40 },
  );
  assert.deepEqual(
    [...new Set((await cells()).flat())],
    col.map((s) => "row" + s),
  );
  await render(
    "# test\n\n<script>alert('fail')</script>\n\n![설명](https://local.invalid/img.png)\n\n~~~text\n</script><script>window.xss=1</script>\n~~~",
    { externalImages: false, presentationExternalImages: false },
  );
  assert.ok(
    await inspect(
      () => !window.xss && !document.querySelector("img[src^=http]"),
    ),
  );
  // A reliable seekable clock checks what is drawn, independent of machine speed.
  const motionNote = [
    "## 인용문",
    "> 인용된 문구는 그대로 남습니다.",
    "## 작은 표",
    "|열|설명|순서|\n|---|---|---|\n|A|a|1|\n|B|b|2|\n|C|c|3|",
    "## 긴 표",
    "|열|설명|순서|\n|---|---|---|\n|A|a|1|\n|B|b|2|\n|C|c|3|\n|D|d|4|\n|E|e|5|",
    "## 경로",
    "~~~pele\nflowchart LR\nA --> B --> C\n~~~",
  ].join("\n\n");
  const rhythms = new Set();
  for (const defaultTheme of ["signature", "hallym", "spectrum", "bloom"]) {
    await render(motionNote, { defaultTheme });
    const parts = await page.evaluate(() =>
      window.art.frames.map(
        (f) => JSON.parse(atob(f.svg.match(/data-motion="([^"]+)"/)[1])).parts,
      ),
    );
    const quote = parts.find((ps) => ps.some((p) => p.role === "quote"));
    assert.equal(quote.filter((p) => p.role === "rail").length, 1);
    assert.equal(
      quote.some((p) => p.role === "block"),
      false,
    );
    const cells = parts.flat().filter((p) => p.role === "cell");
    assert.equal(cells.length, 9);
    rhythms.add(cells.map((c) => c.start).join(","));
    const rows = parts.flat().filter((p) => p.role === "row");
    assert.equal(rows.length, 5);
    assert.ok(rows.every((p) => p.start + p.ms <= 650));
    // Auto charts for both tables may precede the explicit flowchart.
    const graphIndex = parts.findIndex(ps => ps.some(p => p.diagram?.kind === "flowchart"));
    assert.ok(graphIndex >= 0, "missing flowchart motion plan");
    const graph = parts[graphIndex].find(p => p.diagram?.kind === "flowchart").diagram;
    assert.equal(graph.parts.length, 3);
    assert.equal(graph.lines.length, 2);
    assert.ok(await inspect(() => {
      const diagram = document.querySelector(".diagram svg");
      return diagram && diagram.textContent.trim() === "ABC" &&
        diagram.querySelectorAll(".pele-node").length === 3 &&
        diagram.querySelectorAll(".pele-edge").length === 2;
    }), "flowchart labels or connectors missing");
    const result = await inspect(() => {
      const go = () => document.getElementById("next").click();
      const active = () => document.querySelector(".slide:not([hidden])");
      const text = document.body.innerText;
      go();
      const q = active().querySelector("blockquote");
      const rail = q?.dataset.rail;
      const cleared = () =>
        !document.querySelector("[data-motion-part],[data-rail],.entry-fx");
      q.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          pointerType: "touch",
          clientX: 82,
          clientY: 460,
        }),
      );
      const pressed = q.dataset.point === "press" && cleared();
      q.dispatchEvent(
        new PointerEvent("pointerup", {
          bubbles: true,
          pointerType: "touch",
          clientX: 82,
          clientY: 460,
        }),
      );
      go();
      const count = active().querySelectorAll(
        '[data-motion-part="cell"]',
      ).length;
      const col = active().querySelector("td:nth-child(2)");
      col.dispatchEvent(
        new PointerEvent("pointerdown", {
          bubbles: true,
          pointerType: "mouse",
        }),
      );
      const cross = col
        .closest("table")
        .querySelectorAll("td.motion-peer").length;
      go();
      const long = active().querySelectorAll('[data-motion-part="row"]').length;
      document.getElementById("read").click();
      return {
        rail,
        pressed,
        count,
        cross,
        long,
        clean: cleared(),
        text: Boolean(text),
      };
    });
    assert.deepEqual(result, {
      rail: "left",
      pressed: true,
      count: 9,
      cross: 3,
      long: 5,
      clean: true,
      text: true,
    });
    const videoCheck = await page.evaluate(async (graphIndex) => {
      const artifact = await normalizeVideoDeckArtifact(window.art, {
        activeDocument: document,
        vault: { getFiles: () => [] },
        sourcePath: "sample.md",
      });
      const timeline = createVideoTimeline(artifact.frames, 0.5);
      const animated = new VideoFrameCompositor(artifact, {
        activeDocument: document,
        directionFrames: timeline.holdFrames,
      });
      const still = new VideoFrameCompositor(artifact, {
        activeDocument: document,
      });
      const digest = async (c, f) => {
        const canvas = await c.render(sampleVideoTimeline(timeline, f));
        return Array.from(
          new Uint8Array(
            await crypto.subtle.digest(
              "SHA-256",
              canvas.getContext("2d").getImageData(0, 0, 1920, 1080).data,
            ),
          ),
        ).join("-");
      };
      const start = 2 * (timeline.holdFrames + timeline.transitionFrames);
      try {
        const mid = await digest(animated, start + 6);
        const settled = await digest(still, start);
        const graph = graphIndex * (timeline.holdFrames + timeline.transitionFrames);
        const finalGraph = await digest(still, graph);
        const entryGraph = await digest(animated, graph);
        const middleGraph = await digest(animated, graph + 6);
        return [
          mid !== settled,
          (await digest(animated, start - 1)) !==
            (await digest(still, start - 1)),
          (await digest(animated, start + 6)) === mid,
          (await digest(animated, start + 14)) === settled,
          new Set([entryGraph, middleGraph, finalGraph]).size === 3,
          (await digest(animated, graph + 14)) === finalGraph,
          animated.getRetainedFrameIndices().length <= 2,
        ];
      } finally {
        animated.dispose();
        still.dispose();
      }
    }, graphIndex);
    assert.deepEqual(videoCheck, [true, true, true, true, true, true, true]);
  }
  assert.equal(rhythms.size, 4);
  console.log(
    "Component rails, distinct assembly, touch, row/column, graph, MP4 transition, deterministic seek and static tail OK",
  );
  const sample =
    "## 연구 주제\n- 첫 번째 질문\n- 조사 범위\n- 관찰 결과\n- 후속 과제\n- 데이터 공개\n\n## 변화율\n| 구분 | 비율 |\n|---|---:|\n| 서울 | -23% |\n| 춘천 | 57% |\n| 제주 | 15% |\n\n## 흐름\n~~~mermaid\nflowchart LR\nA[조사] --> B[분석] --> C[검토]\n~~~";
  for (const defaultTheme of ["signature", "hallym", "spectrum", "bloom"]) {
    await page.mouse.move(12, 12);
    await render(
      sample,
      { layoutEngine:"blocks", defaultTheme, autoHideControls: true },
      "데이터로 읽는 지역의 변화",
    );
    const p = page.frames().at(-1);
    assert.equal(await p.locator(".item").count(), 5);
    assert.equal(await p.locator(".bar").count(), 3);
    assert.equal(await p.locator(".diagram svg").count(), 1);
    assert.equal(
      await p.evaluate(() =>
        getComputedStyle(
          document.querySelector(".cover .scene"),
        ).backgroundImage.includes("data:image/webp;base64,"),
      ),
      true,
    );
    assert.equal(await p.locator(".sheet:not(:has(.scene))").count(), 0);
    assert.equal(
      await p.evaluate(() => document.body.dataset.brand),
      defaultTheme,
    );
    assert.equal(await p.locator('[data-backdrop="material"]').count(), 1);
    assert.equal(await p.locator('[data-backdrop="data"]').count(), 2);
    const entrance = await p.evaluate(async () => {
      const key = (key) =>
        document.dispatchEvent(
          new KeyboardEvent("keydown", {
            key,
            bubbles: true,
            cancelable: true,
          }),
        );
      const count = () => document.querySelectorAll(".entry-fx").length;
      key("ArrowRight");
      const card = document.querySelector(".slide:not([hidden])");
      const marks = card.querySelectorAll(".item[data-motion-part]");
      const bounds = () =>
        // The entrance translates painted cards. Their layout boxes stay put.
        Array.from(card.querySelectorAll(".item"), (e) =>
          [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight],
        );
      const before = bounds();
      const canvas = card.querySelector("canvas.entry-fx");
      const rule = card.querySelector(".headline[data-rail]");
      if (!canvas || !rule || !marks.length)
        throw Error("No component entry on keyboard navigation");
      const initial = marks[0].style.clipPath;
      const outside =
        !card.querySelector(".sheet .entry-fx") &&
        getComputedStyle(canvas).pointerEvents === "none";
      // A cold first paint can be later than the stagger of the first card.
      const deadline = performance.now() + 1800;
      while (
        initial === marks[0].style.clipPath &&
        performance.now() < deadline
      )
        await new Promise((resolve) => requestAnimationFrame(resolve));
      const follow = initial !== marks[0].style.clipPath;
      const stable = JSON.stringify(before) === JSON.stringify(bounds());
      while (card.querySelector(".entry-fx") && performance.now() < deadline)
        await new Promise((resolve) => requestAnimationFrame(resolve));
      const settled = !card.querySelector(".entry-fx") &&
        Array.from(marks).every(el => !el.style.translate && !el.style.clipPath) &&
        JSON.stringify(before) === JSON.stringify(bounds());
      const stage = document.getElementById("stage");
      function swipe(isPrimary) {
        for (const [type, clientX] of [["pointerdown", 730], ["pointerup", 300]]) {
          stage.dispatchEvent(new PointerEvent(type, {
            pointerType: "touch", pointerId: isPrimary ? 1 : 2, isPrimary,
            clientX, clientY: 350, bubbles: true,
          }));
        }
      }
      swipe(false);
      if (card.hidden) throw Error("A secondary touch changed the slide");
      swipe(true);
      const bars = Array.from(
        document.querySelectorAll(".slide:not([hidden]) .track i"),
        (bar) => bar.dataset.motionPart === "bar" && !!bar.style.clipPath,
      );
      const old = card.querySelectorAll(".entry-fx").length;
      key("ArrowRight");
      key("ArrowLeft");
      key("Home");
      return {
        follow,
        stable,
        settled,
        outside,
        bars,
        old,
        single: count(),
        marks: marks.length,
      };
    });
    assert.deepEqual(entrance, {
      follow: true,
      stable: true,
      settled: true,
      outside: true,
      bars: [true, true, true],
      old: 0,
      single: 1,
      marks: 5,
    });
    await page.emulateMedia({ reducedMotion: "reduce" });
    await p.waitForFunction(
      () =>
        !document.body.classList.contains("reactive") &&
        document.getElementById("replay").disabled &&
        !document.querySelector(".entry-fx,[data-motion-part],[data-rail]"),
    );
    assert.equal(
      await p.evaluate(() => {
        document.getElementById("next").click();
        document.getElementById("prev").click();
        return document.querySelectorAll(".entry-fx").length;
      }),
      0,
    );
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await p.waitForFunction(
      () =>
        document.body.classList.contains("reactive") &&
        !document.getElementById("replay").disabled,
    );
    await page.waitForTimeout(590);
    await page.screenshot({ path: "build/v2/" + defaultTheme + "-cover.png" });
    await page.mouse.move(720, 897);
    await p.locator("#pin").click();
    await p.locator("#next").click();
    assert.equal(await inspect(() => window.achmageGroupIndex), 1);
    await page.screenshot({ path: "build/v2/" + defaultTheme + "-cards.png" });
    await p.locator("#find").click();
    await p.locator("#query").fill("춘천");
    await p.locator("#results button").click();
    assert.equal(await inspect(() => window.achmageGroupIndex), 2);
    await page.screenshot({ path: "build/v2/" + defaultTheme + "-chart.png" });
    await p.locator("#next").click();
    await page.screenshot({
      path: "build/v2/" + defaultTheme + "-diagram.png",
    });
    await p.locator(".diagram").first().click();
    assert.equal(await p.locator("#zoom").isVisible(), true);
    await page.keyboard.press("Escape");
    await p.locator("#read").click();
    assert.equal(await p.locator(".slide:visible").count(), 4);
    await p.locator("#fit").click();
    assert.equal(await p.locator(".slide:visible").count(), 1);
    const contrast = await p.evaluate(() => {
      const cv = document
        .createElement("canvas")
        .getContext("2d", { willReadFrequently: true });
      const luminance = (...layers) => {
        cv.clearRect(0, 0, 1, 1);
        for (const layer of layers) {
          cv.fillStyle = layer;
          cv.fillRect(0, 0, 1, 1);
        }
        const [r, g, b] = Array.from(cv.getImageData(0, 0, 1, 1).data)
          .map((v) => v / 255)
          .map((v) =>
            v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4),
          );
        return 0.2126 * r + 0.7152 * g + 0.0722 * b;
      };
      const sheet = document.querySelector(".body"),
        scene = sheet.querySelector(".scene"),
        veil = sheet.querySelector(".veil");
      if (getComputedStyle(scene).clipPath !== "none")
        throw Error("Body artwork must cover the entire page");
      // Exercise bright and dark photography at full strength; ignore further protection from card fills.
      let min = Infinity;
      for (const mode of ["light", "dark"]) {
        sheet.classList.remove("light", "dark");
        sheet.classList.add(mode);
        for (const kind of ["material", "wash", "tone", "data"]) {
          sheet.dataset.backdrop = kind;
          const ink = luminance(getComputedStyle(sheet).color);
          for (const color of ["#fff", "#000"]) {
            const bg = luminance(color, getComputedStyle(veil).backgroundColor);
            min = Math.min(
              min,
              (Math.max(ink, bg) + 0.05) / (Math.min(ink, bg) + 0.05),
            );
          }
        }
      }
      return min;
    });
    assert.ok(
      contrast >= 4.5,
      defaultTheme + " body wash contrast " + contrast,
    );
    console.log(defaultTheme, "OK", contrast.toFixed(2));
  }
  const tall = "~~~pele\nflowchart TD\n" +
    Array.from({ length: 20 }, (_, i) => "A" + i + " --> A" + (i + 1)).join("\n") + "\n~~~";
  for (const semanticSelection of ["baseline", "blocks", "rules", "combined"]) {
    // Exclude render()'s explicit "Demo" cover from the single-figure deck.
    assert.equal(await render(tall, { semanticSelection }, ""), 1, semanticSelection);
    assert.equal(await page.evaluate(() => window.art.frames.length), 1);
    assert.deepEqual(await inspect(() => {
      const figures = document.querySelectorAll("#stage .diagram");
      return [figures.length, document.querySelectorAll(".sheet.detail").length,
        figures[0]?.textContent.includes("A0"), figures[0]?.textContent.includes("A20")];
    }), [1, 0, true, true]);
    const view = page.frames().at(-1);
    await view.locator("#stage .diagram").press("Enter");
    assert.equal(await view.locator("#zoom[open] #picture > .diagram > svg").count(), 1);
    await page.keyboard.press("Escape");
    assert.equal(await view.locator("#zoom").isVisible(), false);
    assert.equal(await view.locator("#stage .slide:visible").count(), 1);
  }
  await render(
    "| x | y |\n|---|---|\n|가|2%|\n|나|3명|\n\n~~~mermaid\nnot a diagram\n~~~",
  );
  assert.equal(
    await inspect(() => document.querySelectorAll(".chart").length),
    0,
  );
  assert.match(
    await inspect(() => document.querySelector("pre").textContent),
    /not a diagram/,
  );
  await render(sample, { defaultTheme: "spectrum", motion: "reduce" });
  assert.equal(
    await inspect(() => {
      document.getElementById("next").click();
      return document.querySelectorAll(".entry-fx").length;
    }),
    0,
  );
  console.log(
    "Four live motion styles, key/gesture entry, bars, stable geometry, cancellation and reduced motion OK",
  );
  await render(sample, { layoutEngine:"blocks", defaultTheme: "spectrum" }, "지역의 변화");
  const geometry = () =>
    inspect(() =>
      Array.from(document.querySelectorAll(".item"), (e) =>
        e.getBoundingClientRect().toJSON(),
      ),
    );
  const iframe = page.frames().at(-1);
  await iframe.locator("#next").click();
  await iframe.waitForFunction(() => !document.querySelector(".entry-fx"));
  const before = await geometry();
  await iframe.locator(".item").first().hover();
  assert.deepEqual(await geometry(), before);
  assert.equal(
    await inspect(() => document.body.classList.contains("active")),
    true,
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  // Check input styling, replay availability and the animation together.
  await iframe.waitForFunction(
    () =>
      matchMedia("(prefers-reduced-motion: reduce)").matches &&
      !document.body.classList.contains("active") &&
      !document.body.classList.contains("reactive") &&
      document.getElementById("replay").disabled &&
      !document.querySelector(".entry-fx,[data-motion-part],[data-rail]"),
    null,
    { polling: 40 },
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await render(sample, {defaultTheme: "spectrum"}, "지역의 변화");
  await verifyRecordedMotion(page);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  for (const theme of ["signature", "hallym", "spectrum", "bloom"]) {
    const html = await page.evaluate(
      async ({ md, theme }) =>
        (
          await compose(
            md,
            {},
            migrate({ ...defaults, defaultTheme: theme }),
            {},
            { title: "데이터로 읽는 지역의 변화" },
          )
        ).html,
      {
        md:
          sample +
          "\n\n## 글에서 찾은 관계\n" +
          atlas +
          "\n\n## 숫자를 읽는 순서\n" +
          essay,
        theme,
      },
    );
    writeFileSync("build/v2/" + theme + ".html", html);
  }
  // A deep checkout can put Chromium's IndexedDB files beyond Windows path limits.
  const tempRoot = resolve(tmpdir());
  const profile = mkdtempSync(join(tempRoot, "asu-v2-"));
  const boot = async (repeat) => {
    const ctx = await chromium.launchPersistentContext(profile, {
      executablePath,
      headless: true,
    });
    try {
      const p = ctx.pages()[0];
      await p.route("https://local.invalid/", (r) =>
        r.fulfill({
          contentType: "text/html",
          body: "<!doctype html><html><body></body></html>",
        }),
      );
      await p.goto("https://local.invalid/");
      await installBrowserStyles(p);
      await p.addScriptTag({ content: bundle.outputFiles[0].text });
      return await p.evaluate(
        async ({ table, repeat }) => {
          const vault = { getName: () => "offline-demo" };
          const md =
            "## 첫 섹션\n\n- 항목 1\n- 항목 2\n\n" +
            table +
            "\n\n## 끝\n\n마지막 단락";
          const run = async (text, change = {}) => {
            const t = performance.now();
            const deck = await compose(
              text,
              vault,
              { ...defaults, semanticSelection: "baseline", ...change },
              {},
              { host: document, sourcePath: "cache.md", title: "cache" },
            );
            return {
              ms: Math.round((performance.now() - t) * 10) / 10,
              ...deck.layoutStats,
              size: deck.slideCount,
            };
          };
          const base = await run(md);
          if (!repeat) return base;
          const display = await run(md, {
            autoHideControls: false,
            sceneOpacity: 0.35,
            tier3WashOpacity: 0.55,
          });
          const revised = md.replace("항목 1", "바뀐 항목");
          const partial = await run(revised);
          const resized = await run(revised, { baseFontSize: 38 });
          await clearLayoutCache(vault);
          const disabled = await run(revised, {
            baseFontSize: 38,
            cacheLayouts: false,
          });
          const cleared = await run(revised, { baseFontSize: 38 });
          const restored = await run(revised, { baseFontSize: 38 });
          const pres = { semanticSelection: "combined" };
          const firstRead = await run(md,pres);
          const repeatRead = await run(md,{...pres,autoHideControls:false});
          const recolor = await run(md,{...pres,sceneOpacity:0.35,tier3WashOpacity:0.55});
          return {
            firstRead, repeatRead, recolor,
            base,
            display,
            partial,
            resized,
            disabled,
            cleared,
            restored,
          };
        },
        { repeat, table },
      );
    } finally {
      await ctx.close();
    }
  };
  try {
    const cold = await boot(false),
      warm = await boot(true);
    console.log({ cold, warm });
    assert.equal(cold.measured, 4);
    assert.equal(warm.base.measured, 0);
    assert.equal(warm.base.storage, "hit");
    assert.equal(warm.base.parsed, false);
    assert.equal(warm.display.measured, 0);
    assert.equal(warm.firstRead.measured, 4);
    assert.equal(warm.repeatRead.storage, "hit");
    assert.equal(warm.repeatRead.measured, 0);
    assert.equal(warm.recolor.measured, 4);
    assert.equal(warm.partial.measured, 1);
    assert.equal(warm.partial.reused, 3);
    assert.equal(warm.resized.measured, 4);
    assert.equal(warm.disabled.storage, "disabled");
    assert.equal(warm.cleared.storage, "miss");
    assert.equal(warm.cleared.measured, 4);
    assert.equal(warm.restored.storage, "hit");
    assert.equal(warm.restored.measured, 0);
    assert.equal(warm.restored.size, warm.disabled.size);
    writeFileSync(
      "build/v2/restart.json",
      JSON.stringify({ cold, warm }, null, 2),
    );
  } finally {
    assert.equal(dirname(resolve(profile)), tempRoot);
    assert.match(basename(profile), /^asu-v2-[a-zA-Z0-9]{6}$/);
    rmSync(profile, { recursive: true, force: true, maxRetries: 3 });
  }
  console.log("v2 OK");
} finally {
  await browser.close();
}
