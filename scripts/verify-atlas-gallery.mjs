import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { existsSync, writeFileSync } from "node:fs";
import { resolve, join } from "node:path";
const site = resolve(process.argv[2] || "build/atlas/site"),
  url = pathToFileURL(join(site, "atlas", "index.html")).href;
const executablePath = [
  process.env.ACHMAGE_BROWSER,
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((x) => x && existsSync(x));
const browser = await chromium.launch({ executablePath, headless: true });
const errors = [],
  results = [];
try {
  for (const width of [1440, 390]) {
    const p = await browser.newPage({
      viewport: { width, height: width === 390 ? 844 : 1000 },
      hasTouch: width === 390,
      isMobile: width === 390,
    });
    p.setDefaultTimeout(8000);
    p.on("pageerror", (e) => errors.push(e.message));
    await p.route(/^https?:/, (r) => {
      errors.push("unexpected request");
      return r.abort();
    });
    await p.goto(url + "#board-panel-3");
    await p.evaluate(() => document.fonts.ready);
    const frame = p.frameLocator("iframe"),
      row = frame.locator(".atlas-board tbody tr");
    await row.first().waitFor();
    await p.waitForTimeout(1050);
    await p.screenshot({
      path: "build/atlas/gallery-" + width + ".jpg",
      quality: 89,
    });
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    if (width === 1440) {
      await row.first().click({ modifiers: ["Shift"] });
      await row.nth(1).click({ modifiers: ["Shift"] });
      const summary = await frame
        .locator("#atlas-hint [role=status]")
        .textContent();
      assert.equal(
        await frame.locator("tr[data-vstate=A]").count(),
        1,
        summary,
      );
      assert.equal(
        await frame.locator("tr[data-vstate=B]").count(),
        1,
        summary,
      );
      assert.ok(
        (await frame
          .locator('[data-vk="A"][data-vstate],[data-vk="B"][data-vstate]')
          .count()) >= 2,
      );
      await p.keyboard.press("Escape");
      await p.locator("#search").fill("chord");
      await p.locator("#search").press("Enter");
      await frame.locator('[data-viz="ztd:chord"]').first().waitFor();
      await p.locator("#search").fill("");
    } else {
      await row.first().tap();
      assert.ok(await frame.locator('[data-vk="A"][data-vstate]').count());
    }
    await p.locator('[data-filter="ztd"]').click();
    await frame.locator('[data-viz="ztd:pie"]').first().waitFor();
    assert.equal(await p.locator("#combo option").count(), 47);
    await p.locator('[data-theme="hallym"]').click();
    await frame
      .locator("body.hallym,body[data-brand=hallym]")
      .first()
      .waitFor();
    await p.locator('[data-mode="text"]').click();
    assert.ok((await p.locator("pre").textContent()).includes("|"));
    await p.locator('[data-mode="film"]').click();
    await p.waitForFunction(
      () => document.querySelector("video").readyState >= 1,
    );
    const length = await p.locator("video").evaluate(async (v) => {
      v.muted = true;
      await v.play();
      return v.duration;
    });
    assert.ok(length > 8 && length <= 12);
    await p.waitForFunction(
      () => document.querySelector("video").currentTime > 0.2,
    );
    await p.locator('[data-mode="live"]').click();
    await p.locator('[data-filter="pele"]').click();
    await frame.locator('[data-viz="pele:flowchart"]').first().waitFor();
    assert.equal(await p.locator("#combo option").count(), 32);
    await p.locator("#next").click();
    await frame.locator('[data-viz="pele:sequence"]').first().waitFor();
    await p.locator('[data-filter="board"]').click();
    assert.equal(await p.locator("#combo option").count(), 12);
    await frame.locator(".atlas-board").first().waitFor();
    const r = frame.locator(".atlas-board tbody tr").first();
    await r.evaluate((e) =>
      e.dispatchEvent(
        new MouseEvent("click", {
          shiftKey: true,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    assert.equal(await frame.locator(".viz:has([data-vstate])").count(), 3);
    const race = frame.locator('[data-viz="ztd:barRace"]');
    await race.locator("input").evaluate((e) => {
      e.value = "1";
      e.dispatchEvent(new Event("input"));
    });
    assert.ok(await race.locator('[data-frame="1"]').isVisible());
    assert.ok(!(await race.locator('[data-frame="0"]').isVisible()));
    await p.goto(pathToFileURL(join(site, "atlas", "compare.html")).href);
    const left = p.frameLocator("iframe").first(),
      right = p.frameLocator("iframe").last();
    const surface = ".slide:visible .sheet";
    await right.locator(surface + '[data-section="7"] .atlas-report').waitFor();
    await left
      .locator(surface + '[data-section="7"] [data-grammar="checkpoint"]')
      .waitFor();
    await p.waitForTimeout(920);
    await p.screenshot({
      path: "build/atlas/compare-" + width + ".jpg",
      quality: 90,
      fullPage: true,
    });
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth > innerWidth + 1,
      ),
      false,
    );
    await p.locator("#sect").selectOption("14");
    for (const f of [left, right])
      await f.locator(surface + '[data-section="14"] .atlas-report').waitFor();
    await p.locator('[data-pair="dense sparse"]').click();
    await right.locator(surface + '[data-section="14"]').waitFor();
    await p.waitForFunction(() =>
      document
        .querySelectorAll("section iframe")[1]
        .getAttribute("src")
        .includes("sparse"),
    );
    results.push({ width, length, passed: true });
    await p.close();
  }
} finally {
  await browser.close();
  console.log({ results, errors });
  writeFileSync(
    "build/atlas/site-check.json",
    JSON.stringify({ results, errors }),
  );
}
assert.equal(errors.length, 0);
