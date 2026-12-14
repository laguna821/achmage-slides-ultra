// Test-only managed browser. Chromium opens a debugging pipe to Playwright.
// Keep the raw CDP page and input commands used by the acceptance fixtures.
import { existsSync } from "node:fs";
import { chromium } from "playwright-core";

export async function openFixtureBrowser(label) {
  const executablePath = [
    process.env.ACHMAGE_BROWSER,
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((path) => path && existsSync(path));
  if (!executablePath)
    throw new Error(label + ": set ACHMAGE_BROWSER to an installed Chrome or Edge executable.");

  let browser;
  let phase = "launch Chromium";
  try {
    browser = await chromium.launch({
      executablePath,
      headless: true,
      chromiumSandbox: true,
      args: ["--disable-gpu"],
      timeout: 30_000,
    });
    phase = "attach to page";
    const context = await browser.newContext({ viewport: null });
    const page = await context.newPage();
    const cdp = await context.newCDPSession(page);
    return { cdp, close: () => browser.close() };
  } catch (cause) {
    await browser?.close().catch(() => {});
    throw new Error(label + ": could not " + phase, { cause });
  }
}
