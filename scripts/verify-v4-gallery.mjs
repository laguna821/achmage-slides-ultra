// Local QA of packed HTML, including actual native player controls and fonts.
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync, readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { resolve, extname, sep } from "node:path";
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

const root = resolve(
  process.argv.slice(2).find((x) => !x.startsWith("--")) || "build/v4/gallery",
);
const local = "https://comparison.invalid/";
const results = resolve("build/v4");
mkdirSync(results, { recursive: true });
const all = JSON.parse(readFileSync(resolve(root, "v4/index.json"), "utf8"));
const errors = [];
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 972 },
      hasTouch: width === 390,
      isMobile: width === 390,
    });
    page.setDefaultTimeout(9000);
    await page.route("**/*", async (route) => {
      const url = route.request().url();
      const name = decodeURIComponent(new URL(url).pathname);
      const file = resolve(root, "." + name);
      if (
        !url.startsWith(local) ||
        !file.startsWith(root + sep) ||
        !existsSync(file)
      ) {
        errors.push(url);
        await route.abort();
        return;
      }
      const contentType = {
        ".html": "text/html; charset=utf-8",
        ".css": "text/css",
        ".js": "text/javascript",
        ".json": "application/json",
        ".woff2": "font/woff2",
        ".webp": "image/webp",
      }[extname(file)];
      await route.fulfill({ path: file, contentType });
    });
    page.on("pageerror", (e) => errors.push(e.message.slice(0, 150)));
    page.on("console", (m) => {
      if (m.type() === "error") errors.push(m.text().slice(0, 180));
    });
    if (width === 390 && process.argv.includes("--reading")) {
      const audit = [];
      for (const note of all.notes)
        for (const theme of all.themes)
          for (const density of all.levels) {
            const name = [note.slug, theme, density, "4"].join("-");
            await page.goto(local + "v4/" + name + ".html");
            await page.evaluate(() => {
              document.getElementById("read").click();
            });
            await page.evaluate(async () => {
              await document.fonts.ready;
              await new Promise((r) =>
                requestAnimationFrame(() => requestAnimationFrame(r)),
              );
            });
            const report = await page.evaluate(() => {
              const stage = document.querySelector("#stage.reading");
              const pages = [...stage.querySelectorAll(".slide")];
              const issues = [];
              let charts = 0,
                text = 0,
                minimum = Infinity,
                prior = 0;
              const add = (page, kind, element, value) =>
                issues.push([
                  page,
                  kind,
                  element.localName,
                  Math.round(value * 10) / 10,
                ]);
              for (const [i, card] of pages.entries()) {
                const sheet = card.querySelector(".sheet"),
                  area = sheet.querySelector(".area");
                const box = sheet.getBoundingClientRect();
                if (
                  card.hidden ||
                  box.height <= 0 ||
                  prior > box.top + 1 ||
                  box.width > innerWidth + 1
                )
                  add(i + 1, "sheet", card, box.height);
                prior = box.bottom;
                for (const item of area.querySelectorAll(
                  "p,h1,h2,h3,h4,h5,h6,table,figure,figcaption,.v4-media,.v4-plot,figure>svg,li,[role=listitem],svg text",
                )) {
                  const r = item.getBoundingClientRect();
                  if (r.height < 1 || r.width < 1) {
                    if (item.textContent.trim() || item.matches("svg,figure"))
                      add(i + 1, "empty", item, r.height);
                    continue;
                  }
                  if (item.matches("figure>svg")) charts++;
                  if (r.top < box.top - 1 || r.bottom > box.bottom + 1)
                    add(i + 1, "vertical", item, r.bottom - box.bottom);
                  if (r.left < box.left - 1 || r.right > box.right + 1) {
                    // Only a chart or data region may scroll horizontally.
                    const scroll = item.parentElement?.closest(
                      "table,pre,figure,.v4-plot,.v4-data,.viz,.registry",
                    );
                    if (
                      !scroll ||
                      !["scroll", "auto"].includes(
                        getComputedStyle(scroll).overflowX,
                      ) ||
                      scroll.scrollWidth <= scroll.clientWidth
                    )
                      add(i + 1, "horizontal", item, r.right - box.right);
                  }
                  if (
                    !item.matches("text,p,h1,h2,h3,li,[role=listitem],figcaption") ||
                    !item.textContent.trim()
                  )
                    continue;
                  const ctm = item.getScreenCTM?.();
                  const px =
                    parseFloat(getComputedStyle(item).fontSize) *
                    (ctm ? Math.hypot(ctm.c, ctm.d) : 1);
                  minimum = Math.min(minimum, px);
                  text++;
                  if (px < 15.9) add(i + 1, "type", item, px);
                }
              }
              return { pages: pages.length, issues, charts, text, minimum };
            });
            await page.evaluate(() => {
              document.getElementById("read").click();
            });
            assert.equal(
              await page.locator("#stage>.slide:not([hidden])").count(),
              1,
            );
            audit.push({ name, ...report });
            writeFileSync(
              results + "/mobile-audit.json",
              JSON.stringify(audit, null, 2),
            );
          }
      console.log(
        "mobile reading",
        audit.length,
        "decks",
        audit.reduce((sum, r) => sum + r.pages, 0),
        "slides",
        audit.reduce((sum, r) => sum + r.issues.length, 0),
        "issues",
      );
      assert.ok(
        audit.every((r) => r.text && !r.issues.length),
        "mobile geometry or text failed",
      );
    }
    await page.goto(local + "v4/index.html");
    const settle = async () => {
      await page.waitForFunction(
        () => !document.body.classList.contains("loading"),
      );
      assert.equal(
        await page.locator("#error").isVisible(),
        false,
        JSON.stringify(errors),
      );
      await page.evaluate(() => document.fonts.ready);
      assert.equal(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        true,
      );
    };
    const check = async () => {
      await settle();
      const s = await page.evaluate(() => ({
        active: frames.map((f) =>
          [...f.contentDocument.querySelectorAll(".slide")].findIndex(
            (x) => !x.hidden,
          ),
        ),
        fonts: frames.map((f) =>
          f.contentDocument.fonts.check('28px "Pretendard Variable"', "한글"),
        ),
        at: sourcePos,
        same: current.every((i, n) => i === locate(data[n].frames, sourcePos)),
        decks: data.map((a) => a.frames.length),
        parts: locations.length,
        current,
        notice: document.getElementById("rule").textContent,
        path: new URL(location.href).searchParams.get("at"),
      }));
      assert.equal(s.path, String(s.at));
      assert.ok(s.notice && s.fonts.every(Boolean));
      assert.ok(s.same, JSON.stringify(s));
      assert.deepEqual(s.active, s.current);
      return s;
    };
    const initial = await check();
    await page.waitForTimeout(1320);
    await page.screenshot({
      path: results + "/gallery-" + width + ".png",
      fullPage: true,
    });
    console.log(width, initial.decks, initial.parts);
    await page.locator("#next").click();
    const after = await check();
    assert.notEqual(initial.at, after.at);
    await page.locator("#prev").click();
    assert.equal((await check()).at, initial.at);
    const state = await page.evaluate(() => {
      document
        .querySelector("#was iframe")
        .contentDocument.getElementById("next")
        .click();
      return current[0];
    });
    await page.waitForFunction((old) => current[0] === old + 1, state);
    await check();
    for (const theme of all.themes) {
      const before = await check();
      await page.selectOption("#theme", theme);
      assert.equal((await check()).at, before.at);
    }
    for (const density of all.levels) {
      const before = await check();
      await page.locator("button[data-mode=" + density + "]").click();
      assert.equal((await check()).at, before.at);
    }
    await page.locator("#search").click();
    await page.locator("#query").fill("검사");
    await page.locator("#matches button").first().click();
    await check();
    await page.locator("#now .expand").click();
    assert.ok(await page.locator("#now.wide").isVisible());
    await page.keyboard.press("Escape");
    assert.ok(!(await page.locator("#now.wide").isVisible()));
    let n = 0;
    for (const note of all.notes) {
      await page.selectOption("#note", note.slug);
      await check();
      // Walk every distinct page anchor of both engines, including long reports.
      n += await page.evaluate(() => {
        let tested = 0;
        for (const at of locations) {
          choose(at);
          if (
            current.some(
              (i, n) =>
                i !==
                [
                  ...frames[n].contentDocument.querySelectorAll(".slide"),
                ].findIndex((el) => !el.hidden),
            )
          )
            throw Error("page desynchronized");
          tested++;
        }
        return tested;
      });
      await check();
    }
    console.log("verified anchors", width, n);
    await page.close();
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
}
