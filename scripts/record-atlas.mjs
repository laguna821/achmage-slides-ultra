import { chromium } from "playwright-core";
import { existsSync, mkdirSync, readFileSync, statSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { spawnSync } from "node:child_process";
import { cases } from "./atlas-fixtures.mjs";
const root = "build/atlas",
  dist = root + "/atlas",
  dir = root + "/video";
mkdirSync(dir, { recursive: true });
const executablePath = [
  process.env.ACHMAGE_BROWSER,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
].find((x) => x && existsSync(x));
const browser = await chromium.launch({
  executablePath,
  headless: true,
  args: [
    "--disable-background-timer-throttling",
    "--disable-renderer-backgrounding",
  ],
});
const delay = (ms) => new Promise((ok) => setTimeout(ok, ms));
const brands = ["signature", "hallym", "spectrum", "bloom"];
const todo = cases
  .map((e, i) => ({ key: e.provider + "-" + e.kind, theme: brands[i % 4], i }))
  .filter(
    (o) =>
      !process.env.ASU_CASES ||
      process.env.ASU_CASES.split(",").includes(o.key),
  )
  .sort((x, y) => brands.indexOf(x.theme) - brands.indexOf(y.theme));
async function render({ key, theme }) {
  const filename = dist + "/" + key + "-" + theme + ".html",
    movie = dist + "/" + key + ".mp4";
  if (existsSync(movie) && !process.env.ASU_FORCE) return;
  if (!existsSync(filename)) throw Error("unavailable " + filename);
  const size = { width: 1280, height: 720 };
  const context = await browser.newContext({
    viewport: size,
    recordVideo: { dir, size },
    reducedMotion: "no-preference",
  });
  const p = await context.newPage();
  const raw = await p.video().path();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  let hitCount = 0;
  const start = Date.now();
  try {
    p.setDefaultTimeout(3500);
    await p.goto(pathToFileURL(filename).href);
    await p.evaluate(async () => {
      await document.fonts.ready;
      const cursor = document.createElement("div");
      cursor.id = "record-pointer";
      cursor.style.cssText =
        "z-index:9999;position:fixed;left:0;top:0;width:20px;height:20px;border-radius:50%;border:3px solid white;box-shadow:0 1px 8px #03152899,0 0 0 8px #27d5cd30;background:#03adba;pointer-events:none;transform:translate(-100px,-100px);transition:transform .24s ease-out";
      document.body.append(cursor);
      document.addEventListener(
        "pointermove",
        (e) =>
          (cursor.style.transform =
            "translate(" + (e.clientX - 10) + "px," + (e.clientY - 10) + "px)"),
      );
    });
    await delay(1280);
    const targets = await p.evaluate(() => {
      const found = new Map();
      const q = Array.from(document.querySelectorAll("[data-vm]")).filter(
        (e) => e.getBoundingClientRect().width,
      );
      for (const e of q) {
        const r = e.getBoundingClientRect();
        for (const [fx, fy] of [
          [0.5, 0.5],
          [0.3, 0.3],
          [0.7, 0.7],
          [0.12, 0.5],
          [0.51, 0.25],
          [0.88, 0.5],
          [0.6, 0.6],
          [0.93, 0.91],
          [0.14, 0.12],
          [0.08, 0.85],
        ]) {
          const x = Math.round(r.left + fx * r.width),
            y = Math.round(r.top + fy * r.height),
            m = document.elementFromPoint(x, y)?.closest("[data-vm]");
          if (m === e && y > 40 && y < 650 && !found.has(m.dataset.vl)) {
            found.set(m.dataset.vl, [x, y]);
            break;
          }
        }
      }
      if (!found.size)
        for (let y = 105; y < 629; y += 6)
          for (let x = 36; x < 1240; x += 6) {
            const e = document.elementFromPoint(x, y)?.closest("[data-vm]");
            if (e && !found.has(e.dataset.vl)) found.set(e.dataset.vl, [x, y]);
          }
      return [...found.values()].sort((a, b) => a[1] - b[1] || a[0] - b[0]);
    });
    hitCount = targets.length;
    if (!targets.length) throw Error("no hit areas");
    const point = async (frac, pin = false) => {
      const [x, y] = targets[Math.floor((targets.length - 1) * frac)];
      await p.mouse.move(x, y);
      await delay(350);
      if (pin) {
        await p.keyboard.down("Shift");
        await p.mouse.click(x, y);
        await p.keyboard.up("Shift");
      }
      await delay(900);
    };
    await point(0.12);
    await point(0.46, true);
    if (key === "ztd-barRace") {
      await p.locator(".slide:visible .atlas-control button").click();
      await delay(1500);
    } else await point(0.71);
    await point(0.93, true);
    const count = await p.locator("[data-vstate], [data-trace]").count();
    if (!count && key !== "ztd-barRace" && targets.length > 1)
      throw Error("no interactive state");
    await delay(640);
    await p.keyboard.press("Escape");
    await p.mouse.move(22, 25);
    await delay(Math.max(1020, 8810 - (Date.now() - start)));
    if (errors.length) throw Error(errors.join(" "));
  } finally {
    await context.close();
  }
  const opts = { windowsHide: true, encoding: "utf8", timeout: 60000 };
  const args = [
    "-hide_banner",
    "-loglevel",
    "error",
    "-y",
    "-i",
    raw,
    "-vf",
    "fps=24,format=yuv420p",
    "-an",
    "-c:v",
    "libx264",
    "-threads",
    "2",
    "-preset",
    "veryfast",
    "-crf",
    "21",
    "-map_metadata",
    "-1",
    "-movflags",
    "+faststart",
    "-t",
    "11.9",
    movie,
  ];
  const ff = spawnSync("ffmpeg", args, opts);
  if (ff.status !== 0) throw Error(ff.stderr || String(ff.error));
  const d = Number(
    spawnSync(
      "ffprobe",
      [
        "-v",
        "error",
        "-show_entries",
        "format=duration",
        "-of",
        "csv=p=0",
        movie,
      ],
      opts,
    ).stdout,
  );
  if (!(d >= 8 && d <= 12)) throw Error("length " + d);
  console.log(key, theme, hitCount, d, statSync(movie).size);
}
let fail = 0;
async function worker() {
  while (todo.length) {
    const next = todo.shift();
    try {
      await render(next);
    } catch (e) {
      fail++;
      console.error(next.key, String(e).slice(0, 230));
    }
  }
}
try {
  await Promise.all(Array.from({ length: 3 }, worker));
} finally {
  await browser.close();
}
if (fail) process.exitCode = 1;
