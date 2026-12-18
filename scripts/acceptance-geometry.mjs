import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { existsSync } from "node:fs";

// No corpus or page snapshots. Exercise the same content at different
// widths, then compare the predictions with the actual presentation CSS.
const bundle = await build({
  stdin: {
    contents:
      'import { distribute } from "./src/v4/distribution";' +
      'import { measureComponents, measurementSession } from "./src/v4/measurement";' +
      'import { gridRoles } from "./src/v4/typography";' +
      'import { verifiedGrid } from "./src/v4/compose";' +
      'import { chart } from "./src/v2/figures";' +
      'import { design } from "./src/v2/presets";' +
      'import { DEFAULT_SETTINGS } from "./src/settingsDefaults";' +
      "Object.assign(window, {distribute, measureComponents, measurementSession, gridRoles, verifiedGrid, chart, design, DEFAULT_SETTINGS})",
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "host",
      setup(b) {
        b.onResolve({ filter: /^(obsidian|node:crypto)$/ }, ({ path }) => ({
          path,
          namespace: "mock",
        }));
        b.onLoad({ filter: /.*/, namespace: "mock" }, ({ path }) => ({
          contents:
            path === "obsidian"
              ? "export class PluginSettingTab{};export class Setting{}"
              : 'export function createHash(){throw Error("node-only hash")}',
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
try {
  const page = await browser.newPage({
    viewport: { width: 1920, height: 1080 },
  });
  await page.route(/^https?:/, (r) => r.abort());
  await page.setContent(
    '<!doctype html><html lang="ko"><body><section class="sheet"><div class="area"></div></section>',
  );
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const result = await page.evaluate(async () => {
    const d = design(
      {
        ...DEFAULT_SETTINGS,
        semanticSelection:"baseline",
        baseFontSize: 28,
        fontChoice: "pretendard",
        tier3Backgrounds: false,
      },
      {},
    );
    document.head.appendChild(document.createElement("style")).textContent =
      d.css;
    await Promise.all(
      [430, 690, 720].map((w) =>
        document.fonts.load(w + " 28px " + d.font, "너비 Width"),
      ),
    );
    await document.fonts.ready;
    const ctx = document.createElement("canvas").getContext("2d");
    const advance = (s, size = 28) => {
      ctx.font = "430 " + size + "px " + d.font;
      return ctx.measureText(s).width;
    };
    const hero = [
      "Assembly across the two original records retains the complete measurement.",
    ];
    const notes = [
      "A note with several words and 34.5 kg.",
      "측정 단위와 기준을 함께 표시했다.",
    ];
    const number = "14,901.23 kg";
    const table = {
      head: [
        "Description of the sample group",
        "Net",
        "Width after calibration",
      ],
      rows: [
        ["Repeated measurement near entrance number four", number, "42 mm"],
        ["두 번째<br>관찰 위치", "81 kg", "7.7 mm"],
      ],
    };
    const figure = chart(
      ["Group", "Change in the measured mass per reference unit"],
      [
        ["Primary observation station", "48 kg"],
        ["Second observation station", "72 kg"],
      ],
      "probe",
    );
    if (!figure) throw Error("Expected the test input to produce a bar chart");
    const svg =
      '<figure class="diagram"><svg viewBox="0 0 360 240"><text x="12" y="40" font-size="24">A</text><text x="150" y="110" font-size="10">A → B</text><text x="300" y="190" font-size="24">B</text></svg></figure>';
    const f = {
      base: 28,
      width: d.width,
      height: d.height,
      auto: true,
      sizes: [28, 32, 24],
      hero: hero.map((s) => advance(s)),
      notes: notes.map((s) => advance(s)),
      rows: table.rows.length,
      columns: [],
      bonus: false,
      required: false,
      graphic: { width: 360, height: 240 },
      content: {
        font: d.font,
        hero,
        notes,
        table,
        figure,
        extra: svg,
        energy: d.energy,
      },
    };
    const original = JSON.stringify(f);
    const scope = measurementSession(d.font);
    const m = measureComponents(f, scope)(28);
    const peer = measureComponents(
      { ...f, content: { ...f.content, notes: [] } },
      scope,
    )(28);
    const shared = m.table.at(500) === peer.table.at(500);
    const isolated = m.table.at(500) !== measureComponents(f)(28).table.at(500);
    const sameRanks =
      JSON.stringify(distribute(f)) ===
      JSON.stringify(distribute(f, 64, scope));
    const cell = gridRoles(28, 28).cell;
    const area = document.querySelector(".area");
    area.parentElement.className = d.frame("body", 1, "").classes;
    const board = area.appendChild(document.createElement("article"));
    board.className = "v4-board sized";
    board.style.cssText =
      "--copy:28px;--reading-cell:" + cell + "px;--reading-body:28px";
    const physical = [500, 1500].map((width) => {
      const t = m.table.at(width);
      board.innerHTML =
        '<div class="v4-data" style="width:' +
        width +
        'px"><table><colgroup>' +
        t.columns
          .map(
            (w) =>
              '<col style="width:' + ((100 * w) / width).toFixed(3) + '%">',
          )
          .join("") +
        "</colgroup>" +
        [table.head, ...table.rows]
          .map((r, i) => {
            const tag = i ? "td" : "th";
            return (
              "<tr>" +
              r.map((s) => "<" + tag + ">" + s + "</" + tag + ">").join("") +
              "</tr>"
            );
          })
          .join("") +
        "</table></div>";
      const el = board.querySelector("table");
      const literal = document.createRange();
      literal.selectNodeContents(el.rows[1].cells[1]);
      return {
        width,
        columns: t.columns,
        expected: t.rowHeights,
        height: t.requiredHeight,
        actual: [...el.rows].map((row) => row.getBoundingClientRect().height),
        actualColumns: [...el.rows[0].cells].map(
          (td) => td.getBoundingClientRect().width,
        ),
        unitFits:
          literal.getClientRects().length === 1 &&
          el.rows[1].cells[1].scrollWidth <=
            el.rows[1].cells[1].clientWidth + 1,
      };
    });
    const simple = {
      ...f,
      sizes: [28],
      notes: [],
      content: { ...f.content, notes: [] },
    };
    const strip = (input) =>
      distribute(input).shortlist.find((v) => v.frame === "strip").geometry;
    const base = strip(simple);
    const deep = strip({
      ...simple,
      content: {
        ...simple.content,
        table: {
          ...table,
          rows: table.rows.map((r) => [r[0] + "<br>ABC<br>DEF", ...r.slice(1)]),
        },
      },
    });
    const stacked = distribute(simple).shortlist.find(
      (v) => v.frame === "offset",
    );
    const ranked = distribute(f);
    const reversed = distribute({ ...f, sizes: [24, 32, 28, 28] });
    const legacy = distribute({
      ...f,
      content: undefined,
      columns: [12, 4, 10],
    });
    const fixed = distribute({ ...simple, auto: false });
    const forced = distribute({ ...f, bonus: true, required: true });
    const budgets = [0, 2, 8, 16, 64, 128].map((limit) => {
      const { count, shortlist } = distribute(
        { ...f, sizes: Array.from({ length: 9 }, (_, i) => 24 + i) },
        limit,
      );
      return [
        limit,
        count,
        shortlist.length,
        new Set(shortlist.map((s) => s.size)).size,
      ];
    });
    const few = measureComponents({
      ...f,
      content: { ...f.content, hero: ["iiii ".repeat(16)] },
    })(28);
    const broad = measureComponents({
      ...f,
      content: { ...f.content, hero: ["WWWW ".repeat(16)] },
    })(28);
    const edited = measureComponents({
      ...f,
      content: { ...f.content, figure: svg },
    })(28);
    const overhang = measureComponents({
      ...f,
      content: {
        ...f.content,
        figure: svg.replace(">B</text>", ">A long edited label</text>"),
      },
    })(28);
    const uniform = measureComponents({
      ...f,
      content: {
        ...f.content,
        table: {
          head: ["iiiiiiii", "WWWWWWWW"],
          rows: [
            ["1", "1"],
            ["1", "1"],
          ],
        },
      },
    })(28);
    // The two flexible grids offer a width to each child, then feed its
    // measured demand back to the parent to try another legal split.
    const splits = distribute({ ...f, sizes: [28] })
      .shortlist.filter((v) => v.frame === "axis" || v.frame === "wing")
      .map((v) => ({
        frame: v.frame,
        share: v.share,
        expected: v.geometry.table.width,
        measured: v.columns.reduce((a, b) => a + b, 0),
        remaining: v.geometry.plot.width + 50 + 18,
      }));
    const cards = [420, 1280].map((width) => {
      board.className = "v4-board tower sized";
      board.innerHTML =
        '<div class="v4-copy" style="align-self:start;width:' +
        width +
        'px"><div class="' +
        (f.hero[0] < d.width * 0.81 ? "summary" : "") +
        '"><p>' +
        hero[0] +
        "</p></div></div>" +
        '<div class="v4-media" style="width:' +
        (width + 50) +
        'px"><div class="v4-plot">' +
        figure +
        "</div></div>";
      return {
        copy: board.querySelector(".v4-copy").getBoundingClientRect().height,
        plot: board.querySelector(".chart").getBoundingClientRect().height,
        visibleLabels: [...board.querySelectorAll(".chart .bar")].map(el=>({
          text:el.textContent, height:el.getBoundingClientRect().height,
          fits:el.scrollWidth <= el.clientWidth + 2
        })),
      };
    });
    board.className = "v4-board parallel sized";
    board.innerHTML =
      '<div class="v4-copy"><div class="summary"><p>ABC</p></div></div>' +
      '<div class="v4-media"><div class="v4-plot">' +
      svg +
      "</div></div>";
    const valid = verifiedGrid(area);
    board.querySelector("text:nth-child(2)").setAttribute("font-size", "2");
    const tooSmall = verifiedGrid(area);
    const t = board.querySelector("text:nth-child(2)");
    t.setAttribute("font-size", "10");
    const duplicate = t.cloneNode(true);
    t.after(duplicate);
    const collision = verifiedGrid(area);
    duplicate.remove();
    t.setAttribute("x", "350");
    const escaped = verifiedGrid(area);
    t.setAttribute("x", "150");
    t.innerHTML = '<tspan font-size="1">A</tspan>';
    const tinySpan = verifiedGrid(area);
    return {
      physical,
      shared,
      isolated,
      sameRanks,
      stacked: stacked && [
        stacked.geometry.table.height,
        stacked.geometry.table.requiredHeight,
        stacked.geometry.plot.height,
        stacked.geometry.copy.height,
      ],
      minUnit: advance(number, cell) + 1.3 * cell,
      stripDelta: [
        deep.table.requiredHeight - base.table.requiredHeight,
        base.plot.height - deep.plot.height,
      ],
      sizes: fixed.shortlist.map((v) => v.size),
      forced: forced.shortlist.map((v) => [
        v.extra,
        v.geometry.extra?.labelCount,
      ]),
      widthChanges: [420, 1280].map((w) => [
        m.copy("tower", w),
        m.notes("axis", w),
        m.plot(w, 600),
      ]),
      ink: [few, broad].map((x) => x.copy("tower", 460).requiredHeight),
      headers: uniform.table.at(750).columns,
      cards,
      splits,
      total: d.width,
      bounds: edited.plot(1200, 700),
      overhang: overhang.plot(1200, 700),
      valid,
      tooSmall,
      collision,
      escaped,
      tinySpan,
      unchanged: original === JSON.stringify(f),
      same: JSON.stringify(ranked) === JSON.stringify(reversed),
      legacy:
        legacy.shortlist.every((v) => Number.isFinite(v.score)) &&
        legacy.count > 0,
      budgets,
      count: ranked.count,
      sorted: ranked.shortlist.every(
        (v, i, a) => !i || v.score <= a[i - 1].score,
      ),
    };
  });

  assert.ok(result.same && result.sorted && result.unchanged && result.legacy);
  for (const [limit, count, shortlist, sizes] of result.budgets) {
    assert.equal(count, Math.max(1, Math.min(64, limit)));
    assert.ok(shortlist > 0 && shortlist <= 8);
    if (limit === 2) assert.equal(sizes, 2);
  }
  assert.ok(result.sizes.length && result.sizes.every((s) => s === 28));
  assert.ok(
    result.forced.length &&
      result.forced.every(([enabled, n]) => enabled && n === 3),
  );
  assert.ok(
    result.headers[1] > result.headers[0],
    "equal-length headings have unequal glyph widths",
  );
  assert.ok(
    result.ink[1] > result.ink[0],
    "measured runs supersede the same input advance",
  );
  const [narrow, wide] = result.widthChanges;
  narrow.forEach((part, i) =>
    assert.ok(
      part.requiredHeight > wide[i].requiredHeight,
      JSON.stringify([part, wide[i]]),
    ),
  );
  assert.equal(narrow[2].labelCount, 5);
  assert.equal(result.bounds.requiredWidth, 576);
  assert.equal(result.bounds.requiredHeight, 384);
  assert.ok(result.overhang.requiredWidth > result.bounds.requiredWidth);
  assert.ok(
    result.splits.some((v, i, a) =>
      a.some((w) => w.frame === v.frame && w.share !== v.share),
    ),
    JSON.stringify(result.splits),
  );
  for (const v of result.splits) {
    assert.ok(
      Math.abs(v.expected - v.measured) < 0.01 &&
        Math.abs(v.measured + v.remaining - result.total) < 0.01,
    );
  }
  result.cards.forEach((actual, i) => {
    const expected = result.widthChanges[i];
    assert.ok(
      Math.abs(actual.copy - expected[0].requiredHeight) < 2,
      JSON.stringify({ actual, expected }),
    );
    assert.ok(
      // A reservation is an upper bound. A smaller chart is valid if both data rows remain legible.
      actual.plot > 0 && actual.plot <= expected[2].requiredHeight + 2 &&
      actual.visibleLabels.length === 2 && actual.visibleLabels.every((row,k)=>
        row.fits && row.height >= 20 && row.text.includes(["48 kg","72 kg"][k])),
      JSON.stringify({ actual, expected }),
    );
  });
  assert.ok(result.stacked, "stacked evidence must remain reachable");
  assert.equal(
    result.stacked[0],
    result.stacked[1],
    "the table must give its unused height to the plot",
  );
  assert.deepEqual(
    [result.shared, result.isolated, result.sameRanks],
    [true, true, true],
  );
  assert.equal(result.valid, true);
  assert.equal(result.tooSmall, false);
  assert.deepEqual(
    [result.collision, result.escaped, result.tinySpan],
    [false, false, false],
  );
  assert.ok(
    result.stripDelta[0] > 0 &&
      Math.abs(result.stripDelta[0] - result.stripDelta[1]) < 0.1,
  );
  assert.ok(result.physical[0].height > result.physical[1].height);
  for (const p of result.physical) {
    assert.ok(p.unitFits && p.columns[1] >= result.minUnit);
    assert.ok(Math.abs(p.columns.reduce((a, b) => a + b, 0) - p.width) < 0.01);
    p.columns.forEach((n, i) =>
      assert.ok(Math.abs(n - p.actualColumns[i]) < 1, JSON.stringify(p)),
    );
    p.expected.forEach((n, i) =>
      assert.ok(Math.abs(n - p.actual[i]) < 2, JSON.stringify(p)),
    );
  }
  console.log("geometry", {
    candidates: result.count,
    tableRows: result.physical.map((p) => p.actual),
    plotHeightDelta: result.stripDelta[1],
    labelBounds: result.bounds,
  });
} finally {
  await browser.close();
}
