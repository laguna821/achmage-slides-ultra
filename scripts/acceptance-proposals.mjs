import { installBrowserStyles } from "./browser-styles.mjs";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

const bundle = await build({
  stdin: {
    contents: `import { compose } from './src/v2/render';
    import { DEFAULT_SETTINGS as defaults } from './src/settingsDefaults';
    import { parseNote } from './src/v2/source';
    import { digest } from './src/v2/cache';
    import { player, patchPlayer } from './src/v2/player';
    Object.assign(window, {compose, defaults, parseNote, digest, player, patchPlayer});`,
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
  const page = await browser.newPage({ viewport: { width: 1280, height: 820 } });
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
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.setDefaultTimeout(4500);
  const question = "접수 → 확인 → 반려?";
  const second = "분류 → 정리 → 발송?";
  const callout = "> [!note]- Summary\n> Intake → Weighing → Storage\n> Birch shipped 14 crates and Oak shipped 19 crates.";
  await page.evaluate(() => {
    const path = "synthetic.md";
    window.createSpan = () => {
      const el = document.createElement("span");
      el.setCssStyles = (styles) => Object.assign(el.style, styles);
      return el;
    };
    window.render = async (text, prefs = {}, options = {}, settings = {}) =>
      compose("## 검토\n\n" + text, {}, {
        ...defaults, semanticSelection:"baseline", cacheLayouts: false, ...settings,
        groupPreferences: { [path]: prefs },
      }, {}, { sourcePath: path, editable: true, livePreview: true, ...options });
    window.mount = async (text, prefs = {}) => {
      const deck = await render(text, prefs);
      const index = deck.plans.findIndex((p) => p.proposals?.length);
      if (index < 0) throw Error("no slide with alternatives");
      const plan = deck.plans[index];
      const win = document.querySelector("iframe#preview")?.contentWindow;
      if (win) {
        if (!patchPlayer(win, currentDeck.preview, deck.preview, index))
          throw Error("preview patch failed");
      } else {
        const frame = document.createElement("iframe");
        frame.id = "preview";
        frame.style.cssText = "width:1160px;height:720px;border:0";
        const ready = new Promise((resolve) => frame.onload = resolve);
        frame.srcdoc = player(deck.preview, deck.preview.pages[index].group);
        document.body.append(frame);
        await ready;
      }
      window.currentDeck = deck;
      return { id: plan.groupId, options: plan.proposals };
    };
    window.sent = [];
    window.addEventListener("message", (e) => {
      if (e.data?.__achmage === "layout") sent.push(e.data);
    });
  });
  // The composite fallback must not infer a confirmed relation by stripping
  // the voice from a neighboring paragraph when parsing a new window.
  const crossVoice = await page.evaluate(async () => {
    const source = "“Start.\n\n순서:\n\n접수 → 확인 → 발송\n\nFinish.”";
    const results = [];
    for (const tail of ["", "\n\n|Item|Status|\n|---|---|\n|A|off|\n|B|on|"]) {
      const deck = await render(source + tail);
      const doc = new DOMParser().parseFromString(deck.html,"text/html");
      results.push(doc.querySelectorAll(".area [data-auto]").length);
    }
    return results;
  });
  assert.deepEqual(crossVoice, [0,0], "quoted cross-paragraph mark bypassed approval");
  const { id, options } = await page.evaluate((text) => mount(text), question);
  assert.equal(options.length, 2);
  assert.equal(new Set(options.map((p) => p.key)).size, 2);
  assert.equal(new Set(options.map((p) => p.source)).size, 1);
  assert.ok(options.every((o) => o.reason && o.excerpt === question));
  const legacy = await page.evaluate(async (q) => {
    const [g] = await parseNote("## 검토\n\n" + q, {}, defaults);
    const [r] = g.blocks[0].semantics.relations;
    return digest(JSON.stringify([g.semantic.id, q, r.start, r.end, r.option.spec, r.option.branches]));
  }, question);
  assert.equal(options[0].key, legacy, "legacy key changed");
  const frame = page.frameLocator("#preview");
  const count = frame.locator("#proposal-count");
  const dialog = frame.locator("#layout-panel");
  const figures = frame.locator("#stage [data-auto]");
  const opacity = () => count.evaluate((el) => getComputedStyle(el).opacity);
  assert.equal(await figures.count(), 0);
  assert.ok((await frame.locator("#stage").textContent()).includes(question));
  assert.equal(await opacity(), "0");
  await frame.locator("#stage").hover();
  assert.equal(await opacity(), "1");
  assert.equal(await count.textContent(), "도식 제안 2개");
  await count.click();
  assert.ok(await dialog.isVisible());
  const radios = frame.locator("#figure-choices input");
  assert.equal(await radios.count(), 3);
  assert.ok(await radios.last().isChecked());
  for (const o of options) {
    const copy = await dialog.textContent();
    assert.ok(copy.includes(o.excerpt) && copy.includes(o.reason) && copy.includes(o.description));
  }
  await radios.nth(1).click();
  await page.keyboard.press("Escape");
  await page.mouse.move(1250, 810);
  assert.equal(await page.evaluate(() => sent.length), 0);
  assert.equal(await figures.count(), 0);
  await frame.locator("#stage").focus();
  await page.keyboard.press("Tab");
  assert.equal(await opacity(), "1", "Tab must reveal the hidden control");
  await page.keyboard.press("Enter");
  assert.equal(await radios.first().evaluate((el) => el === el.ownerDocument.activeElement), true);
  await page.keyboard.press("ArrowDown");
  assert.ok(await radios.nth(1).isChecked());
  assert.ok(!(await radios.first().isChecked()));
  const apply = async (n) => {
    await frame.locator("#apply-layout").click();
    await page.waitForFunction((n) => sent.length === n, n);
    return page.evaluate(() => {
      const { key, patch } = sent.at(-1);
      return { [key]: patch };
    });
  };
  const selected = await apply(1);
  assert.deepEqual(selected[id].approved, [options[1].key]);
  await page.evaluate(([q, prefs]) => mount(q, prefs), [question, selected]);
  assert.equal(await figures.count(), 1);
  assert.ok((await frame.locator("#stage").textContent()).includes(question));
  assert.equal(await page.evaluate(() => currentDeck.preview.entries[0].original.direction), "TD");
  await frame.locator("#stage").hover();
  await count.click();
  assert.ok(await radios.nth(1).isChecked());
  await radios.last().click();
  const cleared = await apply(2);
  assert.deepEqual(cleared[id].approved, []);
  await page.evaluate(([q, prefs]) => mount(q, prefs), [question, cleared]);
  assert.equal(await figures.count(), 0);
  const inspect = (text, approved = [], settings = {}) =>
    page.evaluate(async ({ text, id, approved, settings }) => {
      const deck = await render(text, { [id]: { approved } }, {}, settings);
      return {
        graphics: deck.preview.entries.map((e) => e.original.family),
        flows: deck.preview.pages.flatMap((p) => {
          const doc = new DOMParser().parseFromString(p.html, "text/html");
          return Array.from(doc.querySelectorAll('figure[data-auto="flowchart"]'),
            (el) => Array.from(el.querySelectorAll("svg text"), (t) => t.textContent));
        }),
        proposals: deck.plans.flatMap((p) => p.proposals ?? []),
        copy: deck.preview.pages.map((p) =>
          new DOMParser().parseFromString(p.html, "text/html").body.textContent,
        ).join(" "),
      };
    }, { text, id, approved, settings });
  assert.deepEqual((await inspect(question, [legacy])).graphics, ["flowchart"]);
  assert.deepEqual((await inspect(question, options.map((o) => o.key))).graphics, []);
  for (const text of [question + "\n\n" + question, question + "\n\n## 검토\n\n" + question,
    "> " + question, "접수 → 확인 → 반려가 아니다.", "```text\n" + question + "\n```"]) {
    const result = await inspect(text, [legacy]);
    assert.deepEqual(result.graphics, []);
    assert.deepEqual(result.proposals, []);
  }
  assert.deepEqual((await inspect(second, [legacy])).graphics, []);
  const multi = await inspect(question + " " + second);
  assert.deepEqual(multi.graphics, []);
  assert.equal(multi.proposals.length, 2);
  assert.deepEqual(multi.proposals.map((o) => o.excerpt), [question, second]);
  const reordered = await inspect(second + "\n\n" + question, [legacy]);
  assert.ok(reordered.proposals.some((p) => p.key === legacy));
  assert.deepEqual(reordered.graphics, ["flowchart"]);
  const another = reordered.proposals.find((p) => p.excerpt === second).key;
  const together = question + "\n\n" + second;
  const both = { [id]: { approved: [legacy, another] } };
  // Verify the labels in the rendered SVG. An entry in the edit ledger
  // alone does not guarantee the selected diagram reached the slide.
  const firstLabels = ["접수", "확인", "반려"];
  const secondLabels = ["분류", "정리", "발송"];
  const wrapped = "Context line.\n" + question;
  const marked = "**첫 번째**\n" + question + "\n\n**두 번째**\n" + second;
  for (const text of [wrapped, marked]) {
    const source = await inspect(text);
    assert.deepEqual(source.flows, []);
    const unique = new Map(source.proposals.map((p) => [p.source, p.key]));
    const picked = await inspect(text, [...unique.values()]);
    assert.deepEqual(picked.flows, text === wrapped ? [firstLabels] : [firstLabels, secondLabels]);
    assert.ok(picked.copy.includes(question) && picked.copy.includes(text === wrapped ? "Context line." : second));
  }
  const table = "|구분|수량|\n|---|---|\n|A|12|\n|B|28|";
  for (const blocks of [[question, table, second], [question, second, table], [table, question, second]]) {
    const picked = await inspect(blocks.join("\n\n"), [legacy, another]);
    assert.deepEqual(picked.flows, [firstLabels, secondLabels]);
    assert.ok([question, second, "구분", "수량"].every((s) => picked.copy.includes(s)));
  }
  await page.evaluate(([text, prefs]) => mount(text, prefs), [together, both]);
  await frame.locator("#stage").hover();
  await count.click();
  const current = frame.locator("#figure-choices fieldset").first();
  assert.ok(await current.locator("input").first().isChecked());
  await current.locator("input").last().click();
  const keep = await apply(3);
  assert.deepEqual(keep[id].approved, [another], "clearing one source affected a sibling");
  assert.deepEqual((await inspect(together, keep[id].approved)).graphics, ["flowchart"]);
  const quoted = await inspect(callout);
  assert.equal(quoted.proposals.length, 2);
  assert.deepEqual(quoted.graphics, []);
  for (const [i, o] of quoted.proposals.entries()) {
    const chosen = await inspect(callout, [o.key]);
    assert.deepEqual(chosen.graphics, [i ? "bar" : "flowchart"]);
    assert.ok(chosen.copy.includes("Birch shipped 14 crates") && chosen.copy.includes("Intake → Weighing"));
  }
  for (const text of ["메뉴: 물, 쌀, 과일.", "East 14 crates, West 20 crates."]) {
    const choices = await inspect(text);
    assert.equal(choices.proposals.length, 2);
    assert.equal(new Set(choices.proposals.map((o) => o.reason)).size, 2);
    assert.equal(choices.graphics.length, 0);
    for (const choice of choices.proposals) {
      const picked = await inspect(text, [choice.key]);
      assert.equal(picked.graphics.length, 1);
      assert.ok(picked.copy.includes(text));
    }
  }
  for (const opts of [{ editable: false }, { livePreview: false }, { captureVideoArtifact: true }]) {
    const result = await page.evaluate(async ({ question, opts, selected }) => {
      const deck = await render(question, selected, opts);
      const html = new DOMParser().parseFromString(deck.html, "text/html");
      const video = deck.videoArtifactDraft;
      if (opts.captureVideoArtifact && !video?.frames.length) throw Error("missing video frames");
      const outputs = [deck.html, html.getElementById("decisions")?.textContent ?? "",
        video?.sharedCss ?? "", ...(video?.frames.map((f) => f.svg) ?? [])];
      return {
        leaked: outputs.some((s) =>
          /figure-options|figure-choices|proposal-count|도식 제안|"proposals"|"approved"/.test(s)),
        graphic: !!html.querySelector("#stage [data-auto]") &&
          (!video || video.frames.some((f) => f.svg.includes('data-auto="flowchart"'))),
      };
    }, { question, opts, selected });
    assert.deepEqual(result, { leaked: false, graphic: true });
  }
  assert.deepEqual(requests, []);
  assert.deepEqual(errors, []);
  console.log("AC-2703 synthetic preview, keyboard, source binding, approval, withdrawal and export passed");
} finally {
  await browser.close();
}
