// Pin the block compositor for its geometry and attribution contracts.
// The document compositor runs in acceptance-reader51 and the default browser matrix.
import {geometry} from "./tri-score.mjs";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { build } from "esbuild";
import { harness } from "./acceptance-v5-view.mjs";

const quiet = [
  "A reader finds a margin full of pencil marks.",
  "The ink crosses the crease but stops where the paper was folded.",
  "The reverse carries the same mark in a paler shade.",
  "Who turned the page while the ink was wet?",
];
const calls = "## Workshop\n\n> [!NOTE]\n> Stamp → dry → label\n> Keep the paper upright.";
const mixed = [
  "The copies are stored separately.",
  "4. Linen\n5. Recycled paper\n6. Cotton",
  "| Material | Cabinet |\n|---|---|\n| Linen | Left |\n| Cotton | Right |",
  "The last two drawers require a key.",
];
const board = [
  "종이 선별 → 세척 → 건조",
  "모든 작업이 끝나면 보관함을 확인한다.",
  "| 재질 | 보관함 |\n|---|---|\n| 한지 | 남측 |\n| 화선지 | 북측 |",
];
const prose = (parts, title = "Print room") => ["## " + title, ...parts].join("\n\n");
const screens = process.argv.includes("--screens");
const trace = process.argv.includes("--trace");
const output = resolve("build/tri6/layout-check");
if (screens) mkdirSync(output, { recursive: true });
const sheets = [
  [...quiet, "A rough binding keeps the leaves in place.", "A blue thread runs across each page near the top.",
    "Two readers have left different annotations in pencil.", "Their ink has faded to the same brown."],
  ["누군가 책장 한쪽을 접어 두고 갔다.", "그 밑에는 가느다란 연필 자국이 여러 줄 남아 있었다.",
    "첫 번째 기록은 표지의 안쪽에 날짜와 함께 적혀 있다.", "언제부터 종이의 색이 달라졌을까?",
    "두 장을 나란히 놓고 빛을 비추면 한쪽에만 얼룩이 보인다.", "가장자리의 먹물은 아직 검게 남아 있다.",
    "마지막 장에 적어 둔 글자는 잘 보이지 않는다.", "창가에서 다시 읽으니 글자의 흔적이 천천히 드러났다."],
];
const tests = sheets.flatMap((items, language) => [4, 5, 6, 8].flatMap(n =>
  [0, 1, 2].map(offset => prose(items.slice(0, n).map((p, i) => i === offset ? "**" + p + "**" : p),
    (language ? "기록 " : "Book ") + n + "-" + offset))));

async function inspect(root, test) {
  const { browser, page, requests, errors } = await harness(root);
  try {
    await page.addScriptTag({content:"window.finalGeometry="+geometry.toString()});
    const results = await test(async (md, arm, density = "dense", extra = {}, raster = false, cut) => {
      const result = await page.evaluate(async data => {
      const { md, arm, density, extra, raster, keep } = data;
      const settings = { ...defaults, layoutEngine: "blocks", motion: "reduce", cacheLayouts: false, density, ...extra };
      if (arm) settings.__tri6 = { meaning: "A", layout: arm };
      const deck = await compose(md, {}, settings, {}, { editable: true, livePreview: true, sourcePath: "Print.md" });
      const frame = document.body.appendChild(document.createElement("iframe"));
      frame.id = "tri-geometry";
      frame.style.cssText = "width:1920px;height:1080px;border:0";
      const doc = frame.contentDocument;
      doc.documentElement.lang = "ko";
      doc.head.innerHTML = "<style>body{margin:0}" + deck.preview.css + "</style>";
      doc.body.innerHTML = deck.preview.pages.map(p => p.html).join("");
      await Promise.all([...doc.fonts].map(f => f.load()));
      await doc.fonts.ready;
      // Independent reads of the final preview, including the sheet classes
      // and real typefaces, rather than the planner's estimates.
      const areas = [...doc.querySelectorAll(".area")];
      const pages = deck.plans.map((plan, i) => ({
        anchors: plan.sourceIds, spans: plan.resolved?.spans, decision: plan.decision, groupId: plan.groupId,
        frontier: plan.resolved?.frontier, grammar: plan.decision.grammar,
        boxes: plan.boxes, text: areas[i].textContent, geometry: window.finalGeometry(areas[i],raster),
      }));
      const raw = doc.body.innerHTML;
      if (!keep) frame.remove();
      return { pages, raw, held: deck.heldKeys, floor: Math.max(16, Math.ceil(settings.baseFontSize * .85)) };
    }, { md, arm, density, extra, raster, keep: !!cut && screens });
      if (cut && screens) {
        await page.setViewportSize({ width: 1940, height: 1100 });
        const frame = page.frameLocator("#tri-geometry");
        for (const i of cut.indices) if (result.pages[i]) {
          await frame.locator(".sheet").nth(i).screenshot({path: resolve(output, [arm ?? "base", cut.name, i].join("-") + ".png")});
        }
        await page.evaluate(() => document.querySelector("#tri-geometry").remove());
      }
      return result;
    }, page);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    return results;
  } finally {
    await browser.close();
  }
}

await inspect(process.cwd(), async run => {
  const sample = prose(quiet);
  const baseline = await run(sample, "A", "sparse");
  assert.deepEqual(baseline, await run(sample, undefined, "sparse"));
  const probes = [];
  for (const arm of ["A", "B", "C", "D"]) {
    const { pages } = await run(sample, arm, "sparse");
    probes.push({ arm, pages: pages.length, layouts: pages.map(p => p.grammar), compared: pages.map(p => p.frontier?.arm) });
  }
  console.log("Sparse prose experiment", probes);
  for (const result of probes.slice(1))
    assert.ok(result.compared.every(arm => arm === result.arm), "Sparse prose must participate in " + result.arm);
});

const mod = await build({
  entryPoints: ["src/v6/sectionPlan.ts"], bundle: true, format: "esm", platform: "node", write: false,
});
const { optimizeSection } = await import("data:text/javascript;base64," + Buffer.from(mod.outputFiles[0].contents).toString("base64"));
const edge = (from, end, shape, cost) => ({ from, end, shape, cost, key: [from, end, shape].join("/"), size: 30 });
const edges = [
  edge(0, 4, "whole", 380), edge(0, 2, "left", 120), edge(0, 3, "right", 115),
  edge(2, 4, "right", 120), edge(3, 4, "right", 125),
];
const solve = rows => optimizeSection(rows, 0, at => at === 4 ? 0 : Infinity).get("0/2/left");
assert.deepEqual(solve(edges).path.map(p => p.end), [2, 4]);
assert.deepEqual(solve(edges), solve([...edges].reverse()));
const winner = rows => [...optimizeSection(rows, 0, at => at === 4 ? 0 : Infinity).values()]
  .sort((a, b) => a.cost - b.cost)[0];
assert.equal(winner(edges).path[0].end, 2, "A cramped whole can lose to two good pages");
assert.equal(winner(edges.filter(x => x.from !== 2)).path[0].end, 3, "No jumping over a lost source range");
assert.equal(winner([...edges, edge(3, 4, "alternate", 120)]).path[0].end, 3, "A new continuation can change an earlier break");
assert.equal(winner([...edges, edge(0, 4, "balanced", 215)]).path[0].end, 4);

function verify(deck, arm) {
  let inspected = 0;
  for (const p of deck.pages) {
    assert.ok(p.decision.measured <= 8 && p.decision.considered <= 64);
    const f = p.frontier;
    if (!f) continue;
    inspected++;
    assert.equal(f.arm, arm);
    assert.equal(f.limits.measured, p.decision.measured);
    assert.equal(f.limits.considered, p.decision.considered);
    assert.equal(f.limits.final, 1);
    assert.equal(f.limits.restore + f.limits.final + f.alternatives.length, f.limits.measured);
    assert.equal(f.limits.suffix, f.alternatives.filter(x => x.from !== f.from).length);
    assert.deepEqual(f.sources.map(r => r.index), Array.from({length: f.to - f.from}, (_, i) => f.from + i));
    assert.ok(f.sources.every(r => r.box[2] && r.box[3]));
    assert.equal(f.alternatives.filter(x => x.rejected).length, p.decision.rejected.length);
    assert.equal(f.selected.end, f.to);
    assert.equal(f.selected.from, f.from);
    assert.ok(f.alternatives.some(x => x.measured !== undefined && x.grammar === f.selected.grammar));
    if (f.alternatives.some(x => x.family === "source"))
      assert.ok(f.alternatives.some(x => x.incumbent), "An existing source geometry must keep a live trial");
    if (arm === "B") assert.ok(f.alternatives.every(x => !x.requestedWidths));
    else assert.ok(f.alternatives.some(x => x.requestedWidths.length));
    for (const [i, step] of f.paths.entries()) {
      assert.equal(step.from, i ? f.paths[i - 1].end : f.from);
      assert.ok(step.end > step.from);
    }
    assert.equal(p.geometry.overlap, false);
    assert.equal(p.geometry.overflow, false, JSON.stringify(p.geometry));
    assert.ok(p.geometry.evidence >= 9.95 && p.geometry.body >= deck.floor - .05);
  }
  return inspected;
}

async function dense(run, arm) {
  const deck = await run(tests.join("\n\n"), arm, "dense", {}, true, { name: "prose", indices: [0, 6, 18] });
  const rows = deck.pages;
  if (arm && arm !== "A") assert.equal(verify(deck, arm), rows.length);
  assert.ok(rows.every(p => !p.geometry.overflow && !p.geometry.overlap));
  assert.equal(rows.map(p => p.text).join("").replace(/\s/gu, ""), tests.join("").replace(/[#*\s]/gu, ""));
  const avg = fn => rows.reduce((s, r) => s + fn(r.geometry), 0) / rows.length;
  const stats = {
    pages: rows.length,
    ink: avg(g => g.ink), blank: avg(g => g.blank), deficit: avg(g => Math.max(0, .2 - g.ink)),
    repeats: rows.filter((p, i) => i && p.geometry.shape === rows[i - 1].geometry.shape).length,
    trials: Math.max(...rows.map(p => p.decision.measured)),
    candidates: Math.max(...rows.map(p => p.decision.considered)),
  };
  console.log(arm ?? "5.0.1", stats);
  if (trace) for (const [i, p] of rows.entries()) {
    const choices = p.frontier?.alternatives.map(a =>
      [a.shape, a.size, a.end, a.projected, a.measured ?? "X"].join(":"));
    console.log(arm ?? "base", i, p.geometry.shape, p.geometry.blank.toFixed(2),
      p.geometry.ink.toFixed(2), p.decision.rule, choices?.join(",") ?? "");
  }
  return stats;
}
const root = resolve(process.env.ASU_LAYOUT_BASE ?? "build/v6/base");
const baseline = existsSync(resolve(root, "src/v2/layout.ts")) ? await inspect(root, run => {
  assert.equal(JSON.parse(readFileSync(resolve(root, "manifest.json"), "utf8")).version, "5.0.1");
  return dense(run);
}) : undefined;

await inspect(process.cwd(), async run => {
  const results = {};
  for (const arm of ["A", "B", "C", "D"]) results[arm] = await dense(run, arm);
  for (const arm of ["B", "C", "D"]) {
    const table = await run(prose(mixed), arm, "dense", {}, false, {name:"table", indices:[0]});
    assert.ok(verify(table, arm));
    assert.match(table.raw, /<ol[^>]* start="4"/);
    assert.equal(table.raw.match(/<table\b/g)?.length, 1);
    const pure = await run(prose(mixed.slice(1,3)), arm, "dense");
    assert.ok(verify(pure,arm));
    assert.match(pure.raw, /<ol[^>]* start="4"/);
    assert.equal(pure.raw.match(/<table\b/g)?.length,1);
    assert.equal(new Set(pure.pages.flatMap(p=>p.anchors)).size,2);
    assert.ok(pure.raw.indexOf("Recycled paper")<pure.raw.indexOf("Cabinet"));
    const record = await run(prose(board), arm, "dense", {}, false, {name:"board", indices:[0]});
    assert.ok(verify(record, arm));
    assert.match(record.raw, /figure[^>]*data-auto/);
    const figure = /<figure[^>]*data-figure="([^"]+)"/.exec(record.raw)[1];
    const custom = await run(prose(board), arm, "dense", {
      figureEdits: { "Print.md": { [figure]: { labels: ["분류", "준비", "보관"] } } },
    });
    assert.deepEqual(custom.held, []);
    assert.match(custom.raw, /분류[\s\S]*준비[\s\S]*보관/);
    const hidden = await run(prose(board), arm, "dense", {
      figureEdits: { "Print.md": { [figure]: { hidden: true } } },
    });
    assert.deepEqual(hidden.held, []);
    assert.ok(!hidden.raw.includes('data-figure="' + figure + '"'));
    const callout = await run(calls, arm);
    assert.doesNotMatch(callout.raw, /figure[^>]*data-auto/);
    assert.match(callout.raw, /Stamp/);
    const fixed = await run(prose(quiet), arm, "dense", { typographyMode: "fixed" });
    assert.ok(fixed.pages.every(p => !p.frontier));
    const pinned = await run(prose(quiet), arm, "dense", {
      groupPreferences: { "Print.md": { [fixed.pages[0].groupId]: { pinned: true } } },
    });
    assert.ok(pinned.pages.every(p => !p.frontier));
    const high = await run(prose(quiet, "A careful inspection of the old workshop ".repeat(28)), arm);
    assert.ok(quiet.every(p => high.pages.map(x => x.text).join("").includes(p)));
    assert.ok(high.pages.every(p => p.decision.measured <= 8 && p.decision.considered <= 64));
    const failed = high.pages.find(p => !p.frontier && p.decision.rejected.length);
    assert.ok(failed && failed.decision.measured === failed.decision.rejected.length + 2,
      "Keep the original source check and final sheet validation after rejected alternatives");
    const long = await run(prose(Array.from({length: 20}, (_, i) => quiet[i % quiet.length] + " " + i)), arm, "sparse");
    assert.equal(verify(long, arm), long.pages.length);
    assert.equal(new Set(long.pages.flatMap(p => p.anchors)).size, 20);
    if (arm === "D") {
      assert.ok(long.pages.some(p => p.frontier.paths.length > 1));
      assert.ok(long.pages.some(p => p.frontier.limits.suffix > 0));
    }
  }
  if (!baseline) {
    assert.ok(!process.argv.includes("--compare"), "Missing 5.0.1 comparison root");
    console.log("5.0.1 relative gains unverified");
    return;
  }
  assert.ok(results.D.pages <= baseline.pages, "Avoid reducing empty space by creating extra pages");
  assert.ok(results.D.blank <= baseline.blank * .85, "D must reduce mean empty runs by 15%");
  assert.ok(results.D.repeats <= baseline.repeats * .85, "D must reduce repeated layouts by 15%");
});
