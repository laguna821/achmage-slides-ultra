import { chromium } from "playwright-core";
import { resolve, extname, sep } from "node:path";
import { existsSync, writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const root = resolve(process.argv[2]);
const executablePath = [
  process.env.ACHMAGE_BROWSER,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/chromium",
  "/usr/bin/google-chrome",
].find((s) => s && existsSync(s));
const browser = await chromium.launch({ headless: true, executablePath });
const faults = [],
  verified = [];
try {
  for (const width of [1440, 390]) {
    const page = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 920 },
      isMobile: width === 390,
      hasTouch: width === 390,
      reducedMotion: "reduce",
    });
    page.setDefaultTimeout(10000);
    page.on("pageerror", (e) => faults.push(e.message));
    page.on("console", (m) => {
      if (m.type() === "error") faults.push(m.text().slice(0, 180));
    });
    await page.route("**/*", async (route) => {
      const url = new URL(route.request().url()),
        p = resolve(
          root,
          "." + url.pathname + (url.pathname.endsWith("/") ? "index.html" : ""),
        );
      if (
        !p.startsWith(root + sep) ||
        url.hostname !== "gallery.invalid" ||
        !existsSync(p)
      ) {
        faults.push(url.pathname);
        return route.abort();
      }
      const contentType = {
        ".woff2": "font/woff2",
        ".js": "application/javascript",
        ".css": "text/css",
        ".webp": "image/webp",
        ".html": "text/html;charset=UTF-8",
      }[extname(p)];
      return route.fulfill({ path: p, contentType });
    });
    await page.goto("https://gallery.invalid/review/");
    async function waitFor(group, theme = "signature", mode = "dense") {
      await page.waitForFunction(
        ({ group, theme, mode }) =>
          [...document.querySelectorAll("iframe")].every(
            (f) =>
              f.contentWindow.achmageGroupIndex === group &&
              f.contentWindow.location.href.includes(theme + "-" + mode) &&
              f.contentDocument
                .querySelector(".slide:not([hidden]) .sheet")
                .classList.contains(theme),
          ),
        { group, theme, mode },
      );
      await page.evaluate(async () =>
        Promise.all(
          [...document.querySelectorAll("iframe")].map(
            (f) => f.contentDocument.fonts.ready,
          ),
        ),
      );
      await page.waitForTimeout(80);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      );
    }
    await waitFor(28);
    await page.screenshot({
      path: "build/r43/gallery" + width + ".jpg",
      quality: 92,
      fullPage: true,
    });
    await page.locator(".stage article:last-child .step button").last().click();
    await page.waitForFunction(
      () =>
        document.querySelectorAll("iframe")[1].contentWindow
          .achmageFrameIndex === 1,
    );
    await page.locator("#align").click();
    await waitFor(28);
    for (const g of [3, 4, 6, 7, 8, 9, 33]) {
      await page.locator('[data-g="' + g + '"]').click();
      await waitFor(g);
      const q = await page.evaluate(() =>
        [...document.querySelectorAll("iframe")].map((f) => {
          const d = f.contentDocument,
            slide = d.querySelector(".slide:not([hidden])"),
            area = slide.querySelector(".area");
          return {
            budget: area.querySelectorAll(".ledger-box").length,
            entries: area.querySelectorAll(".registry li").length,
            samples: area.querySelectorAll(".sampling span").length,
            overflow:
              area.scrollWidth > area.clientWidth + 1 ||
              area.scrollHeight > area.clientHeight + 1,
            loaded: d.fonts.check('24px "Pretendard Variable"'),
          };
        }),
      );
      verified.push({ width, g, q });
      assert.ok(q.every((s) => !s.overflow && s.loaded));
      if (g === 4) assert.equal(q[1].entries, 22);
      if (g === 33) assert.equal(q[1].samples, 240);
      if (g >= 6 && g <= 9) assert.equal(q[1].budget, 1);
      if (g === 7 || g === 4)
        await page.screenshot({
          path: "build/r43/compare" + width + "-" + g + ".jpg",
          quality: 93,
          fullPage: true,
        });
    }
    await page.selectOption("#section", "6");
    await waitFor(6);
    for (const theme of ["hallym", "bloom", "spectrum", "signature"]) {
      await page.selectOption("#theme", theme);
      await waitFor(6, theme, "dense");
      for (const mode of ["adaptive", "sparse", "dense"]) {
        await page.locator('[data-mode="' + mode + '"]').click();
        await waitFor(6, theme, mode);
        const shapes = await page.evaluate(() =>
          [...document.querySelectorAll("iframe")].map(
            (f) => f.contentDocument.querySelectorAll(".ledger-box").length,
          ),
        );
        assert.deepEqual(shapes, [
          0,
          mode === "adaptive" ? 14 : mode === "dense" ? 22 : 0,
        ]);
      }
    }
    console.log(width, "sections, modes, themes and frames OK");
    await page.close();
  }
  assert.deepEqual(faults, []);
} finally {
  writeFileSync(
    "build/r43/site-qa.json",
    JSON.stringify({ verified, faults }, null, 2),
  );
  await browser.close();
}
