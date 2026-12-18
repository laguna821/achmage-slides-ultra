import { installBrowserStyles } from "./browser-styles.mjs";
import "./acceptance-context.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const bundle = await build({
  stdin: {
    contents: `import { compose } from './src/v2/render';
    import {DEFAULT_SETTINGS as defaults, migrate, swapSnapshot} from "./src/settingsDefaults";
    import { clearLayoutCache, digest } from './src/v2/cache';
    window.digest = digest;
    import {PretextMeasurementEngine} from "./src/measurement/PretextMeasurementEngine";
    import {prepare,layout,prepareWithSegments,measureNaturalWidth,measureLineStats} from "./src/vendor/pretext/layout";
    Object.assign(window,{PretextMeasurementEngine,prepare,layout,prepareWithSegments,measureNaturalWidth,measureLineStats});
    import {focalPlans} from "./src/v4/typography";
    Object.assign(window,{focalPlans});
    import {paintChart} from './src/v3/visual';
    import {profile,summaryRow} from './src/v3/profile';
    import {parseNote} from './src/v2/source';
    Object.assign(window,{paintChart,profile,summaryRow,parseNote,defaults,compose,clearLayoutCache, migrate, swapSnapshot});`,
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
  window.createSpan = () => {
    const el = document.createElement("span");
    el.setCssStyles = (styles) => Object.assign(el.style, styles);
    return el;
  };
  window.createEl = (tag) => document.createElement(tag);
  window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
});
await page.route(/^https?:/, (route) => {
  requests.push(route.request().url());
  return route.abort();
});
await installBrowserStyles(page);
await page.addScriptTag({ content: bundle.outputFiles[0].text });

try {
  const oldCount = await page.evaluate(async () => {
    const vault = { getName: () => "pre-upgrade-cache" };
    const read = req => new Promise((resolve, reject) => {
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    const req = indexedDB.open("asu-layout-" + await digest(vault.getName()), 1);
    req.onupgradeneeded = () => req.result.createObjectStore("notes", { keyPath: "id" }).createIndex("age", "at");
    const db = await read(req);
    try {
      await read(db.transaction("notes", "readwrite").objectStore("notes").put({ id: "old", engine: "5.0.1" }));
      await clearLayoutCache(vault);
      return await read(db.transaction("notes").objectStore("notes").count());
    } finally { db.close(); }
  });
  assert.equal(oldCount, 0, "clearing the cache left pre-upgrade notes in IndexedDB");
  // The file name is a fallback, whereas a supplied title is intentional.
  // Exercise the same note with and without the host's name and compare the
  // committed source ranges in preview, offline HTML and the movie path.
  const shapePass = await page.evaluate(() => {
    const method = PretextMeasurementEngine.prototype.measureText;
    let passes = 0;
    PretextMeasurementEngine.prototype.measureText = function (input) {
      passes++;
      return method.call(this,input);
    };
    try {
      const plans=focalPlans("한글과 Latin 42개의 제목이 놓이는 자리", "title",
        {base:28,width:1776,height:920,font:"sans-serif"},defaults);
      return {passes,candidates:plans.length,valid:plans.every(p=>p.lines>0)};
    } finally {
      PretextMeasurementEngine.prototype.measureText = method;
    }
  });
  assert.ok(shapePass.valid && shapePass.candidates>1 && shapePass.passes<=1,JSON.stringify(shapePass));
  const covers = await page.evaluate(async () => {
    const title = "file-label";
    const path = title + ".md";
    const named = { title, titleOrigin: "file", sourcePath: path };
    const md = "---\ntags: []\n---\n\n# **유리문**\n\n빛이 닿는 자리\n\n## 둘\n\n긴 문장이 남았다.";
    const s = { ...defaults, semanticSelection:"baseline", cacheLayouts: false };
    const read = async (text, opts = s) =>
      (await parseNote(text, {}, opts, title, path, "file"))[0].name;
    const plans = async (extra) => {
      const deck = await compose(md, {}, s, {}, extra);
      return [deck.slideCount, deck.plans.map((p) => [p.sourceIds, p.resolved?.spans, p.boxes]), deck.html.includes(">" + title + "<")];
    };
    return {
      name: await read(md),
      setext: await read("첫 표지\n=======\n\n상세"),
      fixed: await read(md, { ...s, typographyMode: "fixed" }),
      presentation: await Promise.all(["> # 인용","앞말\n\n# 두 번째","#\n\n뒷말"].map(text=>
        read(text,{...s,semanticSelection:"combined"}))),
      quote: await read("> # 인용"),
      later: await read("앞말\n\n# 두 번째"),
      empty: await read("#\n\n뒷말"),
      disabled: await read(md, { ...s, headingDivider: [2] }),
      legacy: await read(md, { ...s, layoutEngine: "v2" }),
      explicit: (await parseNote(md, {}, s, title, path))[0].name,
      gallery: await plans({}),
      live: await plans({ ...named, editable: true, livePreview: true }),
      html: await plans(named),
      video: await plans({ ...named, captureVideoArtifact: true }),
    };
  });
  assert.ok(covers.gallery[1][0][1].length > 0);
  assert.equal(covers.gallery[2], false);
  assert.equal(covers.name, "유리문");
  assert.deepEqual(covers.presentation, ["file-label","file-label","file-label"], "Only an opening, nonempty authored heading owns the cover");
  assert.equal(covers.setext, "첫 표지");
  assert.equal(covers.fixed, "유리문");
  for (const key of ["quote", "later", "empty", "disabled", "legacy", "explicit"])
    assert.equal(covers[key], "file-label", key);
  for (const key of ["live", "html", "video"])
    assert.deepEqual(covers[key], covers.gallery, key);
  const roles = await page.evaluate(() => {
    const data = [["북부", "0.1kg"], ["서부", "0.2kg"]];
    const row = (label, value) => summaryRow([...data, [label, value]]) ?? null;
    return [
      row("전부", "0.3kg"),
      row("전체", "0.3회"),
      row("합계동", "0.3kg"),
      row("남부", "0.3kg"),
      row("All", "9kg"),
      summaryRow([["1", "도심"], ["4", "외곽"], ["5", "권역 소계"]], 1),
    ];
  });
  assert.deepEqual(roles, [
    { row: 2, column: 1, reason: "sum" },
    null, null, null, null,
    { row: 2, reason: "named" },
  ]);
  const independent = await page.evaluate(async () => {
    async function charted(rows, headings, pick = false) {
      const input = [headings, headings.map(() => "---"), ...rows]
        .map((row) => "|" + row.join("|") + "|")
        .join("\n");
      // Exercise the block-level chart ranker independently of document authorization.
      const settings = { ...defaults, layoutEngine: "blocks", cacheLayouts: false };
      const opts = { sourcePath: "fixture.md", editable: true };
      let result = await compose(input, {}, settings, {}, opts);
      if (pick) {
        const entry = result.editorEntries.find((e) =>
          e.visual?.options.includes("scatter"),
        );
        if (!entry) return "no manual option";
        settings.figureEdits = { "fixture.md": { [entry.key]: { kind: "scatter" } } };
        result = await compose(input, {}, settings, {}, opts);
      }
      const doc = new DOMParser().parseFromString(result.html, "text/html");
      const cells = [...doc.querySelectorAll("#stage tbody tr")].map(
        (r) => [...r.cells].map((c) => c.textContent.trim()),
      );
      if (JSON.stringify(cells) !== JSON.stringify(rows))
        throw Error("observation table changed: " + JSON.stringify(cells));
      return doc.querySelectorAll("#stage figure").length;
    }
    const field = ["구역", "건수", "전력량"];
    const meters = [["동편", "2", "3.4kWh"], ["서편", "7", "2.1kWh"]];
    const sum = [...meters, ["전체", "9", "5.5kWh"]];
    const band = [["고음", "8명"], ["저음", "14명"]];
    return [
      await charted(sum, field),
      await charted(
        [["M8", "서쪽", "15", "6"], ["M9", "북쪽", "7", "2"],
         ["총계", "야간 운행", "22", "8"]],
        ["번호", "권역", "운행", "환승"],
      ),
      await charted([...band, ["모두", "22명"]], ["성부", "인원"]),
      await charted([["Grand Total", "22명"], ...band], ["Part", "Count"]),
      await charted([...meters, ["남편", "9", "5.5kWh"]], field),
      await charted([...band, ["모두의 합창단", "22명"]], ["성부", "인원"]),
      await charted(sum, field, true),
    ];
  });
  assert.deepEqual(independent, [0, 0, 0, 0, 1, 1, 1]);
  const result = await page.evaluate(async () => {
    // Compare each query against the independent vendor API, including widths
    // separated by less than a tenth of a pixel at a wrap boundary.
    const probe = new PretextMeasurementEngine({ maxEntries: 24 });
    let cases = 0;
    for (const text of [
      "긴 문장을 같은 줄에 올릴 수 있을까?",
      "12월 3일 −12.6% 증가",
      "A 💧 👍🏼 / (beta) x-3",
      "제1절\n원문  200 kg",
      "עברית Mixed 中文",
    ]) {
      for (const wordBreak of ["normal", "keep-all"]) {
        const font = "430 29px sans-serif",
          whiteSpace = "pre-wrap",
          options = { wordBreak, whiteSpace };
        const basic = prepare(text, font, options),
          detail = prepareWithSegments(text, font, options);
        const w = measureNaturalWidth(detail);
        for (const maxWidth of [
          w,
          w - 0.021,
          w + 0.021,
          240.01,
          240.02,
          48,
          999,
        ]) {
          for (const lineHeight of [31.01, 31.04]) {
            const query = {
              text,
              font,
              language: "mixed",
              maxWidth,
              lineHeight,
              ...options,
            };
            const actual = probe.measureText(query);
            const expected = layout(basic, maxWidth, lineHeight);
            if (
              actual.lineCount !== expected.lineCount ||
              actual.height !== expected.height ||
              actual.lineHeight !== lineHeight ||
              actual.maxWidth !== maxWidth ||
              actual.naturalWidth !== w ||
              actual.maxLineWidth !==
                measureLineStats(detail, maxWidth).maxLineWidth ||
              !probe.measureText(query).cacheHit
            )
              throw Error(
                "subpixel measurement changed at " +
                  maxWidth +
                  " x " +
                  lineHeight,
              );
            cases++;
          }
        }
      }
    }
    if (cases !== 140 || probe.stats().size > 24)
      throw Error("unbounded or incomplete metrics");
    probe.clear();
    for (const family of ["sans-serif", "monospace"]) {
      for (const px of [16, 28, 40]) {
        const font = "430 " + px + "px " + family;
        for (const text of [
          "도착한 물건을 다시 분류하고 12개씩 묶는다.",
          "한글 수식 (12.5%) · 표 2",
          "현재\t  12,300원",
          "分布 地理 統計",
          "文字 문장 12 km",
          "AV A-B — Voilà",
          "Hello\u00aduniversity",
          "معاينة",
          "😵‍💫 ✈️",
          "혈액형 A → B",
          "e\u0301le\u0300ve",
        ]) {
          const exact = probe.measureText({
            font,
            text,
            maxWidth: 300,
            lineHeight: px * 1.5,
            language: "mixed",
            wordBreak: "normal",
          });
          const measured = probe.intrinsicWidth(text, font);
          if (Math.abs(measured - exact.naturalWidth) > 0.1)
            throw Error(
              "advance differs " +
                text +
                " " +
                measured +
                " " +
                exact.naturalWidth,
            );
        }
      }
    }
    probe.clear();
    const frame = document.body.appendChild(document.createElement("iframe"));
    frame.style.cssText =
      "width:1920px;height:1080px;position:absolute;top:0;left:-5000px";
    const presentationPages = new Map();
    async function analyze(title, md, tweaks = {}) {
      const current = await inspectPage(title, md, tweaks);
      const baseline = await inspectPage(title, md, {...tweaks,semanticSelection:"baseline"});
      presentationPages.set(baseline, current);
      return baseline;
    }
    async function inspectPage(title, md, tweaks) {
      const deck = await compose(
        md,
        {},
        { ...defaults, density: "dense", cacheLayouts: false, ...tweaks },
        {},
        { title, editable: true },
      );
      const doc = frame.contentDocument;
      const parsed = new DOMParser().parseFromString(deck.html, "text/html");
      doc.body.replaceChildren(
        ...[...parsed.querySelectorAll("style,.sheet")].map((x) =>
          doc.importNode(x, true),
        ),
      );
      doc.body.offsetHeight;
      await doc.fonts.ready;
      const px = (el) =>
        el ? parseFloat(doc.defaultView.getComputedStyle(el).fontSize) : 0;
      const sheets = [...doc.querySelectorAll(".sheet")];
      const sizes = sheets.map((el) =>
        el.querySelector(".hero h1,.hero h2,.hero"),
      );
      const count = (el) => el.querySelectorAll(".area table tbody tr").length;
      return {
        names: sheets
          .map((s) => s.querySelector(".diagram")?.textContent ?? "")
          .join(" "),
        cover: px(sizes[0]),
        titles: sizes.map(px),
        text: sheets.map((el) => el.querySelector(".area").textContent),
        grammars: deck.plans?.map((p) => p.decision.grammar),
        paired: sheets.some(
          (el) =>
            count(el) > 0 && el.querySelector(".diagram,.relation-figure"),
        ),
        visual: sheets.filter((el) =>
          el.querySelector(".diagram,.relation-figure,[data-auto]"),
        ).length,
        table: sheets.reduce((n, el) => n + count(el), 0),
        origins: deck.plans?.map((p) => p.resolved?.spans?.length || 0),
        plan: deck.plans?.some((p) => p.resolved?.typography?.role === "title"),
        overflow: [
          ...doc.querySelectorAll(".area,.v4-board, .v4-board > *"),
        ].some(
          (el) =>
            el.scrollHeight > el.clientHeight + 2 ||
            el.scrollWidth > el.clientWidth + 2,
        ),
        minimum: Math.min(
          ...[...doc.querySelectorAll("td,code,figcaption")].map(px),
        ),
        gridText: [...doc.querySelectorAll(".v4-copy .detail,.v4-notes")].map(
          (el) => [doc.defaultView.getComputedStyle(el).fontWeight, px(el)],
        ),
        cells: [...doc.querySelectorAll(".v4-board table")].map(px),
        poster: px(doc.querySelector(".v4-poster p")),
      };
    }
    const short = "파동";
    const long =
      "한 번의 시험 결과가 긴 시간에 걸친 기록과 어느 부분에서 일치하는지 확인하는 방법";
    const fixed = { typographyMode: "fixed" };
    const tab =
      "| 범위 | 기준 | 관측 |\n|---|---|---|\n| 동쪽 | 22분 | 20분 |\n| 서쪽 | 17분 | 15분 |";
    const intro =
      "## 관측 표본\n\n대기 시간을 줄이기 위해 두 경로를 점검했다.\n\n서쪽은 동쪽보다 오 분 먼저 문을 연다.\n\n";
    const seq =
      "먼저 현장을 점검한다. 다음으로 기록을 대조한다. 마지막으로 결과를 공개한다.";
    const example = intro + tab + "\n\n" + seq;
    const introPage = await analyze(
      "",
      "# 밤의 온도\n\n천천히 걷는 사람을 위한 기록",
    );
    const paragraphs = Array.from({ length: 9 }, (_, n) =>
      [
        "창문 옆에 놓은 연필은 빛이 달라지면 다른 색으로 보였다.",
        "문을 열면 어제까지 이곳에서 벌어진 이야기가 조용히 드러났다.",
        "긴 하루가 끝나자 고양이가 이불 아래로 들어갔다. 줄무늬 꼬리만 책상 밑에 보였다.",
      ]
        .map((s) => s.replace("하루", n + 1 + "일의 하루"))
        .join(" "),
    ).join("\n\n");
    for (const [text, unfinished] of [
      ["A | B\n--- | ---\nx | y", false],
      ["A | B\n--- | ---\nx | y\n", false],
      ["| A | B |\n| --- | --- |\n| x | y", false],
      ["| A | B |\n| --- | --- |\n| x", true],
      ["진행 | 순서\n--- | ---\n완료 | 부분\\|완료", false],
      ["~~~js\nhello()", true],
      ["~~~js\nhello()\n~~~", false],
      ["| 글 안의 구분 기호 |", false],
    ]) {
      const section = await parseNote(text, {}, defaults);
      if (section.some((g) => g.semantic.provisional) !== unfinished)
        throw Error("provisional mismatch " + text);
    }
    const slug = "Field-test.md";
    for (const v of [9, 10, 11, 12, 13, 14]) {
      const item = {
        settingsVersion: v,
        baseFontSize: 33,
        figureEdits: { [slug]: { kept: { labels: ["A"] } } },
        slideEdits: { [slug]: { kept: { title: "x" } } },
      };
      const state = migrate(item);
      if (
        state.settingsVersion !== 15 ||
        state.semanticSelection !== "combined" ||
        state.upgradeSnapshot?.settingsVersion !== v ||
        state.typographyMode !== "auto" ||
        state.upgradeSnapshot?.baseFontSize !== 33
      )
        throw Error("upgrade snapshot " + v);
      state.figureEdits[slug].kept.labels[0] = "B";
      state.baseFontSize = 24;
      const restored = swapSnapshot(state),
        active = swapSnapshot(restored);
      if (
        restored.figureEdits[slug].kept.labels[0] !== "A" ||
        (v === 14 && (restored.layoutEngine !== "semantic" || restored.semanticSelection !== "baseline")) ||
        active.semanticSelection !== "combined" ||
        active.figureEdits[slug].kept.labels[0] !== "B" ||
        active.baseFontSize !== 24 ||
        active.upgradeSnapshot.upgradeSnapshot
      )
        throw Error("snapshot alias " + v);
    }
    const numeric =
      "| 표본 | 개수 |\n| --- | --- |\n" +
      Array.from(
        { length: 8 },
        (_, n) => "| 시험" + (n + 1) + " | " + (n + 3) + " |",
      ).join("\n");
    const mixed = intro + numeric + "\n\n" + seq;
    const preview = (patch) =>
      compose(
        mixed,
        {},
        {
          ...defaults,
          density: "dense",
          cacheLayouts: false,
          figureEdits: { [slug]: patch },
        },
        {},
        { sourcePath: slug, editable: true, livePreview: true },
      );
    const origin = await preview({});
    const target = origin.editorEntries.find((e) => e.visual);
    if (!target) throw Error("missing chart editor");
    const edited = await preview({
      [target.key]: {
        labels: target.original.labels.map((v, i) => (i ? v : "새이름")),
      },
    });
    if (
      !edited.preview.pages.some((p) => p.html.includes("새이름")) &&
      !edited.preview.controls.held.includes(target.key)
    )
      throw Error("unreported edited figure fallback");
    const linked = async (a, b) => {
      const d = await compose(
        "## 정보\n\n[열기](https://" +
          a +
          ".invalid) · [열기](https://" +
          b +
          ".invalid)",
        {},
        { ...defaults, cacheLayouts: false },
        {},
        { sourcePath: slug, editable: true, livePreview: true },
      );
      return d.preview.pages.find((p) => p.html.includes("열기"))?.key;
    };
    const primary = await linked("a", "b");
    if (
      !primary ||
      primary === (await linked("b", "a")) ||
      primary !== (await linked("a", "b"))
    )
      throw Error("link targets missing from edit identity");
    const channelTable =
      "## 지점\n\n| 구분 | 작년 | 금년 |\n| --- | --- | --- |\n| 본관 | 42명 | 32명 |\n| 별관 | 36명 | 28명 |";
    const channels = (patch) =>
      compose(
        channelTable,
        {},
        { ...defaults, cacheLayouts: false, figureEdits: { [slug]: patch } },
        {},
        { sourcePath: slug, editable: true, livePreview: true },
      );
    const sourceKey = (await channels({})).editorEntries.find(
      (e) => e.visual,
    ).key;
    const renamed = await channels({
      [sourceKey]: {
        channels: ["label", "value", "ignore"],
        labels: ["정문", "남문"],
        kind: "bar",
      },
    });
    const figures = renamed.preview.pages
      .flatMap((p) => p.html.match(/<figure\b[\s\S]*?<\/figure>/g) ?? [])
      .join("");
    if (!figures.includes("정문") || !figures.includes("남문"))
      throw Error("edited labels lost on manual channels");
    const observations = async (
      table,
      sentence = "2월과 8월을 비교하면 이월은 70건에서 42건으로 줄었고 취소는 두 달 모두 50건이었다.",
    ) => {
      const d = await compose(
        "## 운영 추이\n\n" + sentence + "\n\n" + table,
        {},
        // A document can show an independently licensed chart of all table rows.
        // This assertion isolates the legacy prose-derived caption.
        { ...defaults, layoutEngine: "blocks", cacheLayouts: false, density: "dense" },
        {},
        { editable: true, livePreview: true },
      );
      return d.preview.pages.map((p) => p.html).join("");
    };
    const rawTable =
      "| 월 | 이월 | 취소 |\n|---|---|---|\n| 2월 | 70 | 50 |\n| 5월 | 55 | 67 |\n| 8월 | 42 | 50 |";
    const report = await observations(rawTable);
    if (!report.includes("<figcaption>이월</figcaption>"))
      throw Error("matched observations lack their stated measure");
    for (const mismatch of [
      rawTable.replace("42", "41"),
      rawTable.replace("70", "70원"),
      rawTable.replace("5월", "2월"),
    ]) {
      if (
        (await observations(mismatch)).includes("<figcaption>이월</figcaption>")
      )
        throw Error("unverified measure attached");
    }
    const conflicting =
      "| 월 | 지출 |\n| --- | --- |\n| 2월 | 70 |\n| 8월 | 42 |";
    for (const clause of [
      "줄었다. 지출은 별도다.",
      "줄었고 지출은 두 달 모두 50원이었다.",
    ]) {
      const copy = await observations(
        conflicting,
        "수입은 2월 70원에서 8월 42원으로 " + clause,
      );
      if (
        /<figure [^>]*data-auto="bar"[^>]*><figcaption>지출<\/figcaption>/.test(
          copy,
        )
      )
        throw Error("sibling claim mislabeled as the observed series");
    }
    const ask = (question, preferences = {}) =>
      compose(
        "## 초안 순서\n\n" + question,
        {},
        {
          ...defaults, semanticSelection:"baseline",
          cacheLayouts: false,
          groupPreferences: { [slug]: preferences },
        },
        {},
        { sourcePath: slug, editable: true, livePreview: true },
      );
    const question = "접수 → 확인 → 반려?";
    const draft = await ask(question);
    const plan = draft.plans.find((p) => p.proposals?.length);
    const graphic = (d) =>
      d.preview.pages.some((p) => p.html.includes('data-auto="flowchart"'));
    if (!plan || graphic(draft))
      throw Error("suggestion unavailable or applied by default");
    const pref = { [plan.groupId]: { approved: [plan.proposals[0].key] } };
    const chosen = await ask(question, pref);
    if (
      !graphic(chosen) ||
      !chosen.preview.pages.some((p) => p.html.includes(question))
    )
      throw Error("approved illustration or intact question missing");
    if (graphic(await ask("접수 → 확인 → 보류?", pref)))
      throw Error("stale suggestion");
    if (
      (await ask("접수 → 확인 → 반려가 아니다.", pref)).plans.some(
        (p) => p.proposals?.length,
      )
    )
      throw Error("negative proposal");
    const duplicate = await ask(question + "\n\n" + question, pref);
    if (graphic(duplicate)) throw Error("ambiguous suggestion");
    const attach = await compose(
      "### 항해일지\n\n" + "그날 바다에는 구름이 내려앉았다. ".repeat(42),
      {},
      { ...defaults, cacheLayouts: false },
      {},
      { editable: true },
    );
    const ranges = attach.plans.flatMap((p) => p.resolved?.spans ?? []);
    const gridIdentity = (k, role, slots) => {
      const data = ["A", "B"].flatMap((g, i) =>
        slots.map((t, j) => [g, t, String(i * 5 + j + 1)]),
      );
      const p = profile(["항목", role === "time" ? "연도" : "축", "값"], data, [
        "group",
        role,
        "value",
      ]);
      if (!p?.candidates.some((c) => c.kind === k))
        throw Error("invalid profile " + k);
      const geometry = (labels) => {
        const svg = paintChart(p, k, "control", {}, labels);
        const marks = [
          ...new DOMParser()
            .parseFromString(svg, "text/html")
            .querySelectorAll("[data-vm]"),
        ];
        if (!marks.length || /(?:NaN|Infinity)/.test(svg))
          throw Error("bad geometry");
        if (labels?.[0] === "Alpha" && !svg.includes("Alpha"))
          throw Error("new label invisible");
        return JSON.stringify(
          marks.map((m) => [
            m.dataset.vi,
            m.dataset.vx,
            m.dataset.vy,
            m.dataset.vg,
          ]),
        );
      };
      const expected = geometry();
      if (role === "time") {
        const svg = paintChart(
          p,
          k,
          "control",
          {},
          data.map(([v]) => (v === "A" ? "Alpha" : v)),
        );
        if (!svg.includes(">Alpha</text>"))
          throw Error("legend ignored uniform alias");
      }
      for (const labels of [
        data.map(([v], i) => (!i ? "Alpha" : v)),
        data.map(() => "X"),
      ]) {
        if (geometry(labels) !== expected)
          throw Error("display labels changed original geometry " + k);
      }
    };
    const candles = (series, volume) => {
      const data = ["2024-01-01", "2024-01-02"].map((d, i) => [
        d,
        series[i],
        "14",
        "17",
        "10",
        String(11 + i * 4),
        String(volume + i),
      ]);
      const profileData = profile(
        ["날짜", "항목", "시가", "고가", "저가", "종가", "거래량"],
        data,
        ["time", "group", "open", "high", "low", "close", "value"],
      );
      if (!profileData?.candidates.some((c) => c.kind === "candlestick"))
        return;
      const svg = paintChart(profileData, "candlestick", "candles");
      return [
        ...new DOMParser()
          .parseFromString(svg, "text/html")
          .querySelectorAll('[data-ve="wick"]'),
      ].map((m) => [m.dataset.vy, m.dataset.vc]);
    };
    const points = candles(["A", "A"], 2);
    if (
      points?.length !== 2 ||
      points.some((p) => p[1] !== "5") ||
      JSON.stringify(points) !== JSON.stringify(candles(["A", "A"], 12345))
    )
      throw Error("volume changed closing price");
    if (candles(["A", "B"], 2)) throw Error("disjoint candlestick series");
    gridIdentity("line", "time", ["2024", "2025", "2026"]);
    gridIdentity("radar", "axis", ["내구성", "균일성", "안정성"]);
    if (
      !ranges.some((span) => span.start === 0) ||
      !ranges.some((span) => span.start > 0)
    )
      throw Error("heading origin missing " + JSON.stringify(ranges));
    const plotted = (data) =>
      profile(["항목", "x", "y", "크기"], data)?.candidates.map(
        (c) => c.kind,
      ) ?? [];
    const out = {
      flat: plotted([
        ["가", "2", "2", "1"],
        ["나", "2", "2", "7"],
        ["다", "2", "2", "12"],
      ]),
      repeatXY: plotted([
        ["가", "1", "3", "9"],
        ["나", "1.0", "3", "2"],
        ["다", "4", "5", "6"],
      ]),
      spread: plotted([
        ["가", "1", "3", "9"],
        ["나", "2", "4", "2"],
        ["다", "4", "5", "6"],
      ]),
      beforeHeading: await analyze(
        short,
        "~~~text\nwest gate\n~~~\n\n어제의 증언은 여기에서 끝난다. 손때가 묻은 작은 종이에 아주 평범한 펜으로 짧게 남긴 문장이었다. 그 글은 서랍 속에 오래 남아 있었다.\n\n### 다른 기록\n\n" +
          example.replace("## 관측 표본\n\n", ""),
      ),
      tail: await analyze(
        short,
        "~~~text\n[1] inspect\n~~~" +
          "\n\n새 기록은 다음 근무자가 알아볼 수 있도록 같은 서랍에 보관했다. 손이 닿지 않는 곳에 둔 문서는 오히려 찾기 어려웠다. 이튿날 표지의 위치를 바꾸었다.",
      ),
      leadTitle: await analyze("", "# 유리\n\n" + paragraphs, {
        density: "adaptive",
      }),
      attachedTitle: await analyze("", "# 유리\n\n" + paragraphs, {
        density: "dense",
      }),
      introPage,
      tree: await analyze(
        short,
        "기록실 아래에 표본반과 인쇄반이 있고 인쇄반에는 복제조와 검수조가 있다.",
      ),
      essay: await analyze(short, paragraphs),
      sparse: await analyze(short, paragraphs, { density: "sparse" }),
      auto: await analyze(short, "## 파동\n\n잊고 있던 소리는 어디에 남을까?", {
        density: "sparse",
      }),
      long: await analyze(long, "간단한 문서."),
      fixed: await analyze(short, "간단한 문서.", fixed),
      arrows: await analyze(
        short,
        intro + tab + "\n\n현장 점검 → 기록 대조 → 결과 공개",
      ),
      prose: await analyze(short, example),
      subtitle: await analyze(
        short,
        "## 현황\n\n### 경로별 대기\n\n" + seq + "\n\n" + tab,
      ),
      focus: await analyze(short, "## 현황\n\n" + seq + "\n\n" + tab, {
        baseFontSize: 40,
      }),
      fence: await analyze(
        short,
        intro +
          tab +
          "\n\n~~~mermaid\nflowchart LR\n A[현장 점검] --> B[기록 대조] --> C[결과 공개]\n~~~",
      ),
      off: await analyze(short, example, {
        autoDiagrams: false,
        autoChart: false,
      }),
      negative: await analyze(
        short,
        "배포 절차는 접수 → 검토 → 공지가 아니다.",
      ),
      danger: await analyze(
        short,
        "예시로 자료 수집 → 원가 검토 → 출하를 가정해 볼까?",
      ),
      floors: await analyze(short, tab + "\n\n~~~js\nlet x = 1\n~~~", {
        baseFontSize: 16,
      }),
    };
    frame.remove();
    for(const [name,baseline] of Object.entries(out)){
      if(!Array.isArray(baseline.text))continue;
      const current = presentationPages.get(baseline);
      if(!current || current.overflow || current.table!==baseline.table || !current.text.join("").trim()) throw Error("Presentation text, table or fit regression at "+name);
    }
    return out;
  });
  console.log(
    JSON.stringify(
      Object.fromEntries(
        Object.entries(result).map(([k, v]) => [
          k,
          [v.cover, v.poster, v.paired, v.minimum, v.grammars],
        ]),
      ),
    ),
  );
  assert.match(result.tree.names, /복제조/);
  assert.ok(result.introPage.cover > 94, "title plus subtitle");
  assert.ok(
    result.sparse.grammars.some((g) => g.startsWith("story-")) &&
      result.leadTitle.grammars.some((g) => g.startsWith("story-")),
    "variable break plan in sparse and adaptive modes",
  );
  assert.deepEqual(result.essay.grammars,["hero","source-mosaic"],"Pack all nine paragraphs into one dense body");
  assert.ok(result.sparse.text.length > result.essay.text.length);
  assert.equal(
    result.essay.text
      .slice(1)
      .join("")
      .match(/줄무늬/g).length,
    9,
  );
  assert.ok(
    result.auto.cover >= 180 && result.auto.cover > result.long.cover,
    "short cover must grow",
  );
  assert.equal(result.fixed.cover, 94);
  assert.ok(
    result.spread.includes("bubble") && result.spread.includes("scatter"),
  );
  assert.deepEqual(
    result.flat,
    [],
    "One projected coordinate cannot represent multiple observations",
  );
  assert.ok(!result.repeatXY.some((k) => k === "bubble" || k === "scatter"));
  assert.ok(
    result.tail.text.length >= 3 && result.tail.poster >= 46,
    JSON.stringify(result.tail),
  );
  assert.ok(
    result.leadTitle.cover >= 190 &&
      result.leadTitle.text[0].trim() === "유리" &&
      result.leadTitle.origins[0] === 1,
    "An initial H1 has its own source range",
  );
  assert.equal(
    result.attachedTitle.cover,
    0,
    "dense opening keeps the heading attached to the content",
  );
  const boards = [result.prose, result.subtitle, result.fence];
  assert.deepEqual(result.focus.cells, [32]);
  const notes = boards.flatMap((r) => r.gridText);
  assert.ok(
    notes.length &&
      notes.every(
        ([weight, size]) => weight === "430" && size >= 24 && size <= 28,
      ),
    JSON.stringify(notes),
  );
  const cells = boards.flatMap((r) => r.cells);
  assert.ok(
    cells.length && cells.every((x) => x === 22),
    JSON.stringify(cells),
  );
  assert.ok(
    result.beforeHeading.poster >= 46 &&
      result.beforeHeading.text.join("").split("어제의 증언").length === 2 &&
      result.beforeHeading.text.join("").includes("다른 기록"),
    JSON.stringify(result.beforeHeading),
  );
  assert.ok(result.auto.poster > 60, "short question has its own focal point");
  assert.ok(result.auto.plan);
  assert.ok(result.floors.minimum >= 16);
  for (const k of ["arrows", "prose", "focus", "fence", "subtitle"]) {
    const r = result[k];
    assert.equal(r.table, 2, k);
    assert.ok(r.paired, k + " pairs with original table");
    assert.equal(r.visual, 1, k + " no duplicate");
    assert.ok(r.origins.slice(1).every((v) => v > 0));
  }
  assert.equal(result.off.visual, 0);
  assert.equal(result.danger.visual, 0);
  assert.equal(result.negative.visual, 0);
  assert.equal(
    result.prose.text.join("").split("먼저 현장을 점검한다.").length,
    2,
  );
  for (const [key, r] of Object.entries(result)) assert.ok(!r.overflow, key);
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
} finally {
  await browser.close();
}
