// P-053. Feed synthetic Markdown into the real parser, editor and SVG writer.
// Inspect visible text and geometry separately from accessibility metadata.
import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";
import { charts, table } from "./atlas-fixtures.mjs";

const bundle = await build({
  stdin: {
    contents: [
      'export { DEFAULT_SETTINGS } from "./src/settingsDefaults"',
      'export { parseNote } from "./src/v2/source"',
      'export { FigureBook, validateEdit } from "./src/v2/edits"',
      'export { profile } from "./src/v3/profile"',
      'export { paintChart } from "./src/v3/visual"',
      'export { prepareCharts } from "./src/v3/panels"',
    ].join("\n"),
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  target: "es2022",
  footer: { js: "//# sourceURL=series-tests.js" },
});
const { DEFAULT_SETTINGS, parseNote, FigureBook, validateEdit, profile, paintChart, prepareCharts } =
  await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));

const head = ["Name", "Date", "Value"];
const channels = ["label", "time", "value"];
function rows(dates = ["2024", "2025"], values = [18, 22, 32, 30], other = "B") {
  return ["A", other].flatMap((name, j) =>
    dates.map((date, i) => [name, date, String(values[j * dates.length + i])]),
  );
}

async function editor(data, header) {
  const md = "## Source\n\n" + table(header, data) + "\n";
  const groups = await parseNote(md, {}, { ...DEFAULT_SETTINGS, externalImages: false });
  const group = groups.find((g) => g.blocks.some((b) => b.kind === "table"));
  const block = group.blocks.find((b) => b.kind === "table");
  async function render(saved, density) {
    const book = new FigureBook(saved);
    book.anchor = group.semantic.id;
    const panel = await prepareCharts(block, "row", book, group.heading, 1, density);
    assert.deepEqual(block.head, header);
    assert.deepEqual(block.rows, data);
    return panel;
  }
  const { entry } = await render({}, "sparse");
  return { entry, render };
}

async function source(data, header = head) {
  const { entry, render } = await editor(data, header);
  const run = async (patch = {}, density = "sparse", restored = false) => {
    const value = restored ? patch : validateEdit(entry, patch);
    const saved = Object.keys(patch).length ? { [entry.key]: value } : {};
    const result = await render(saved, density);
    assert.equal(result.entry.key, entry.key);
    assert(result.candidates.every((v) => v.startsWith("<figure ")));
    return result.candidates;
  };
  return run;
}

function textNodes(html) {
  // Only frame zero is visible before playback.
  const first = html.split('<g data-frame="1"')[0];
  return [...first.matchAll(/<text ([^>]*)>([^<]*)<\/text>/g)].map(([, attrs, text]) => ({
    text,
    x: +attrs.match(/\bx="([^"]+)"/)[1],
    y: +attrs.match(/\by="([^"]+)"/)[1],
    anchor: attrs.match(/text-anchor="([^"]+)"/)[1],
  }));
}
const labels = (html, y) => textNodes(html).filter((t) => t.y === y).map((t) => t.text);
function graph(list, kind) {
  assert.equal(list.length, 1, kind);
  assert(list[0].includes('data-viz="ztd:' + kind + '"'), kind);
  assert.doesNotMatch(list[0], /NaN|Infinity/);
  return list[0];
}

// 5.0.1 sent every label even when only the channels changed. The two keys
// below use its "## Source" heading, original table JSON and first occurrence.
async function replay({ entry, render }, patch, expected) {
  const saved = { [entry.key]: validateEdit(entry, patch) };
  const json = JSON.stringify(saved);
  const recovered = await render(JSON.parse(json), "sparse");
  assert.equal(recovered.entry.key, entry.key);
  assert.deepEqual(recovered.entry.current.labels, expected);
  assert.equal(recovered.entry.revision, JSON.stringify(saved[entry.key]));
  const next = validateEdit(recovered.entry, {
    ...patch, channels: recovered.entry.visual.defaults, labels: recovered.entry.current.labels,
  });
  const again = await render({ [entry.key]: next }, "sparse");
  assert.deepEqual(again.entry.current.labels, expected);
  assert.deepEqual(again.candidates, recovered.candidates);
  return graph(recovered.candidates, patch.kind);
}

test("a held time and baseline table recovers the selected series and point aliases", async () => {
  const header = ["Date", "Name", "Group", "Value", "Before"];
  const data = [
    ["2024", "A", "East", "1", "20"], ["2025", "A", "East", "2", "30"],
    ["2024", "B", "West", "3", "40"], ["2025", "B", "West", "4", "50"],
  ];
  const table = await editor(data, header);
  assert.equal(table.entry.key, "582d822b8aa1786747deb38e6c09438b35faa58f1dfd2a776ce7b5708899296f");
  const names = data.map((r) => r[1]);
  const groups = data.map((r) => r[2]);
  const patch = { kind: "line", channels: ["time", "ignore", "label", "value", "ignore"] };
  assert.deepEqual((await table.render({}, "dense")).candidates, []);
  for (const [saved, expected, legend] of [
    [names, groups, ["East", "West"]],
    [["2024", "A", "B", "B"], ["2024", "East", "West", "West"], ["East", "West"]],
    [["NE", "NE", "B", "B"], ["NE", "NE", "West", "West"], ["NE", "West"]],
  ]) {
    const html = await replay(table, { ...patch, labels: saved }, expected);
    assert.deepEqual(labels(html, 19), legend);
    for (const [i, [date, , group, value]] of data.entries()) {
      const title = [expected[i], date, "Value", value].join(" · ");
      assert(html.includes('data-vl="' + title + '" data-vg="' + group + '"'));
    }
  }
  assert.deepEqual(table.entry.original.labels, names);
  const unsafe = { ...patch, labels: names, channels: ["time", "ignore", "label", "value", "before"] };
  assert.throws(() => validateEdit(table.entry, unsafe), /차트/);
  assert.deepEqual((await table.render({ [table.entry.key]: unsafe }, "dense")).candidates, []);
  const collision = { ...patch, labels: ["West", "West", "B", "B"] };
  assert.deepEqual((await table.render({ [table.entry.key]: collision }, "dense")).candidates, []);
});

test("newly recognized calendar dates do not replace a saved bar channel or an alias", async () => {
  const header = ["Date", "Name", "Group", "Value"];
  const data = [
    ["2024", "A", "East1", "1"], ["2025", "A", "East2", "2"],
    ["2024년", "B", "West1", "3"], ["2025년", "B", "West2", "4"],
  ];
  const table = await editor(data, header);
  assert.equal(table.entry.key, "abf88ae7651bcd3d38712eebf77ecd3ae4e79ae181ade023080fe66c609c23d0");
  const dates = data.map((r) => r[0]);
  const groups = data.map((r) => r[2]);
  const patch = { kind: "bar", channels: ["ignore", "ignore", "label", "value"] };
  const auto = graph((await table.render({}, "sparse")).candidates, "slope");
  assert.deepEqual(labels(auto, 19), ["A", "B"]);
  // A no-op save and an unrelated editor setting both resubmit every input.
  for (const options of [{}, { direction: "LR" }, { focus: 1 }]) {
    const saved = validateEdit(table.entry, { ...options, labels: table.entry.current.labels });
    const after = await table.render({ [table.entry.key]: saved }, "sparse");
    assert.deepEqual(labels(graph(after.candidates, "slope"), 19), ["A", "B"]);
    await replay(table, { ...patch, labels: after.entry.current.labels }, groups);
  }
  for (const [saved, expected] of [
    [dates, groups],
    [["A", ...dates.slice(1)], ["A", ...groups.slice(1)]],
  ]) {
    const html = await replay(table, { ...patch, labels: saved }, expected);
    assert.deepEqual(textNodes(html).filter((t) => t.x === 168).map((t) => t.text), expected);
    for (const [i, name] of expected.entries())
      assert(html.includes('data-vl="' + name + " · " + data[i][3] + '"'));
  }
  assert.deepEqual(table.entry.original.labels, dates);
});

test("the original editor column follows raw time coverage and candidate evidence", async () => {
  const header = ["Value", "Date", "Group", "Before"];
  const data = [
    ["1", "Q1", "A", "20"], ["2", "Q2", "A", "30"],
    ["3", "Q1", "B", "40"], ["4", "Q2", "B", "50"],
  ];
  const patch = { kind: "bar", channels: ["value", "ignore", "ignore", "label"] };
  for (const [records, column] of [[data, 2], [data.slice(1), 0]]) {
    const table = await editor(records, header);
    const names = records.map((r) => r[column]);
    assert.deepEqual(table.entry.original.labels, names);
    await replay(table, { ...patch, labels: names }, records.map((r) => r[3]));
  }
  for (const [dates, field] of [[["2024", "2024년"], "Value"], [["2024", "2025"], "Rank (kg)"]]) {
    const records = data.map(([v, , group], i) => [v, dates[i % 2], group]);
    const table = await editor(records, [field, "Date", "Group"]);
    assert.deepEqual(table.entry.original.labels, records.map((r) => r[2]));
    assert.deepEqual((await table.render({}, "dense")).candidates, []);
  }
  // An entry above the 500-row fallback limit existed before automatic
  // charts were held. Its explicitly selected histogram is still valid.
  const many = Array.from({ length: 502 }, (_, i) =>
    [String(i + 1), "Q" + (i >> 1), i % 2 ? "A" : "B", "100"]);
  const table = await editor(many, header);
  const names = many.map((r) => r[2]);
  await replay(table, {
    kind: "histogram", channels: ["value", "ignore", "label", "ignore"], labels: names,
  }, names);
});

function checkTicks(html, lo, hi) {
  const ticks = textNodes(html).filter((t) => t.anchor === "end" && t.y > 30 && t.y < 380);
  assert.equal(ticks.length, lo === hi ? 1 : 5);
  const values = ticks.map((t) => Number(t.text.replaceAll(",", "")));
  assert.equal(new Set(values).size, ticks.length, JSON.stringify(ticks));
  for (const [i, t] of ticks.entries()) {
    const expected = lo + (hi - lo) * (i / 4);
    assert(Math.abs(values[i] - expected) <= Number.EPSILON * Math.max(Math.abs(lo), Math.abs(hi)) * 4, t.text);
    if (i) assert(t.y < ticks[i - 1].y && values[i] > values[i - 1]);
    assert(t.x >= t.text.length * 9, t.text);
  }
}

for (const dates of [
  ["2024-01-01", "2024/1/1"],
  ["2024년 1월 1일", "2024.01.01"],
  ["2024년", "2024"],
  ["2024", "2024-01-01"],
  ["2024-02-30", "2024-03-01"],
  ["2024-02-30", "2024-03-40"],
  ["2024-01", "2024-02-01"],
]) {
  test("ambiguous calendar keeps the table " + dates.join(" / "), async () => {
    const run = await source(rows(dates));
    for (const patch of [{}, { focus: 2 }, { labels: ["East", "East", "West", "West"] }])
      assert.equal((await run(patch, "dense")).length, 0);
    assert.equal((await run({ kind: "line", channels }, "dense", true)).length, 0);
  });
}

test("missing observation and unit conflicts keep the original rows", async () => {
  for (const data of [rows().slice(1), rows(undefined, ["1 kg", "2 kg", "3 m", "4 kg"])]) {
    const run = await source(data);
    assert.equal((await run({}, "dense")).length, 0);
  }
});

test("calendar keys reorder shuffled observations without changing the source rows", async () => {
  const data = [
    ["A", "2025-01-01", "20"], ["B", "2024/1/1", "10"],
    ["B", "2025/1/1", "40"], ["A", "2024-01-01", "30"],
  ];
  for (const order of [data, [...data].reverse()]) {
    const run = await source(order);
    for (const patch of [{}, { kind: "line" }, { kind: "line", channels }]) {
      const html = graph(await run(patch), patch.kind ?? "slope");
      assert.deepEqual(labels(html, 402).map((d) => d.slice(0, 4)), ["2024", "2025"]);
      const marks = [...html.matchAll(/<g [^>]*data-vr="row-(\d+)" data-vi="(\d+)" [^>]*data-vx="([^"]+)"[^>]*data-vl="([^"]+)" data-vg="([^"]+)"/g)];
      assert.equal(new Set(marks.map((m) => m[1])).size, order.length);
      const x = new Map();
      for (const [, row, id, cx, title, key] of marks) {
        assert.equal(row, id);
        const [name, date, value] = order[+id];
        assert.equal(key, name);
        assert.equal(title, [name, date, "Value", value].join(" · "));
        const year = date.slice(0, 4);
        if (x.has(year)) assert.equal(x.get(year), +cx);
        x.set(year, +cx);
      }
      assert(x.get("2024") < x.get("2025"));
    }
  }
});

for (const [name, values] of [
  ["decimals", [0.0001, 0.0002, 0.0003, 0.0004]],
  ["large integers", [1000001, 1000002, 1000003, 1000004]],
  ["crossing zero", [-0.0003, -0.0001, 0.0001, 0.0003]],
  ["integers", [18, 22, 32, 30]],
  ["constant", [8, 8, 8, 8]],
]) {
  test(name + " show real values, ordered ticks and units", async () => {
    const run = await source(rows(undefined, values.map((v) => v + " kg")));
    for (const patch of [{}, { focus: 0 }, { kind: "line" }, { channels }, { kind: "line", channels }]) {
      const html = graph(await run(patch), patch.kind ?? "slope");
      checkTicks(html, Math.min(...values), Math.max(...values));
      assert.match(html, /<figcaption>[^<]*Value \(kg\)<\/figcaption>/);
      assert.deepEqual(labels(html, 402), ["2024", "2025"]);
      assert.deepEqual(labels(html, 19), ["A", "B"]);
      for (const v of values) assert(html.includes(" · Value · " + v + ' kg"'));
    }
  });
}

for (const b of ["Team", "team", "Ｔｅａｍ"]) {
  test("ambiguous display names do not merge series " + b, async () => {
    const run = await source(rows());
    for (const patch of [{}, { kind: "line" }, { channels }])
      assert.equal((await run({ ...patch, labels: ["Team", "Team", b, b] }, "dense")).length, 0);
  });
}

test("consistent aliases disambiguate similar original keys without replacing them", async () => {
  const run = await source(rows(undefined, undefined, "a"));
  assert.equal((await run()).length, 0);
  for (const patch of [{}, { kind: "line", channels }]) {
    const html = graph(await run({ ...patch, labels: ["East", "East", "West", "West"] }), patch.kind ?? "slope");
    assert.deepEqual(labels(html, 19), ["East", "West"]);
    assert(html.includes('data-vg="A"') && html.includes('data-vg="a"'));
  }
  assert.equal((await run({ labels: ["East", "east", "West", "West"] })).length, 0);
  assert.equal((await run({ hidden: true })).length, 0);
});

test("an individual point edit keeps the source legend and row identity", async () => {
  const run = await source(rows());
  const html = graph(await run({ kind: "line", labels: ["Alpha", "A", "B", "B"] }), "line");
  assert.deepEqual(labels(html, 19), ["A", "B"]);
  assert(html.includes('data-vl="Alpha · 2024 · Value · 18" data-vg="A"'));
});

test("raw geometry and manually assigned categorical periods stay usable", async () => {
  const data = rows(["Q1", "Q2"]);
  const p = profile(head, data);
  assert.deepEqual(labels(paintChart(p, "line", "row"), 402), ["Q1", "Q2"]);
  const run = await source(data);
  assert.deepEqual(labels(graph(await run({ kind: "line", channels }), "line"), 402), ["Q1", "Q2"]);
  const control = profile(head, rows(), channels);
  const geometry = (names) => [...paintChart(control, "line", "row", {}, names).matchAll(/data-vi="[^"]+"[^>]*data-vy="[^"]+"/g)].map((m) => m[0]);
  assert(geometry().length);
  assert.deepEqual(geometry(["X", "X", "X", "X"]), geometry());
});

test("decimal conversion and the tick budget apply to every alternative", async () => {
  for (const prefix of ["1.0000000000000000", "1000000000000000", "1000000000000"]) {
    const run = await source(rows(undefined, [1, 2, 3, 4].map((v) => prefix + v)));
    for (const density of ["dense", "sparse", "adaptive"])
      for (const patch of [{}, { channels }, { kind: "area" }, { kind: "stream", channels }])
        assert.equal((await run(patch, density, true)).length, 0);
  }
});

test("large values remain ineligible after column assignment", async () => {
  const run = await source(rows(undefined, [10000000000001, 10000000000002, 10000000000003, 10000000000004]));
  assert.equal((await run({ channels })).length, 0);
});

test("Korean dates retain their full text and real intervals", async () => {
  const dates = ["2024년 1월 1일", "2024년 1월 2일", "2024년 1월 5일"];
  const run = await source(rows(dates, [1, 2, 3, 11, 12, 13], "경기"), ["이름", "일자", "값"]);
  for (const patch of [{}, { kind: "line", channels }]) {
    const html = graph(await run(patch), "line");
    const axis = textNodes(html).filter((t) => t.y === 402);
    assert.deepEqual(axis.map((t) => t.text), dates);
    const [a, b, c] = axis.map((t) => t.x);
    assert(Math.abs((b - a) / (c - a) - 0.25) < 0.001);
  }
});

test("stacked areas and ticks share the true sub-unit maximum", async () => {
  const run = await source(rows(undefined, ["0.00010", "0.00020", "0.00030", "0.00040"]));
  const html = graph(await run({ kind: "area" }), "area");
  checkTicks(html, 0, 0.0006);
  assert.equal(+html.match(/<g [^>]*data-vi="3" [^>]*data-vy="([^"]+)"/)[1], 60);
});

test("a sorted frame contains only the original rows at its calendar instant", async () => {
  const run = await source([
    ["A", "2025-01-01", "22"], ["A", "2024-01-01", "18"],
    ["B", "2024/1/1", "32"], ["B", "2025/1/1", "30"],
  ]);
  const html = graph(await run({ kind: "barRace", channels }), "barRace");
  assert.equal([...html.matchAll(/data-frame="/g)].length, 2);
  const first = textNodes(html).map((t) => t.text);
  assert(first.includes("18") && first.includes("32") && !first.includes("22") && !first.includes("30"));
});

test("a clipped legend cannot identify the wrong series", async () => {
  const run = await source(rows());
  const a = "Department of Physics A", b = "Department of Physics B";
  const charts = await run({ kind: "line", labels: [a, a, b, b] });
  if (charts.length) assert.deepEqual(labels(graph(charts, "line"), 19), [a, b]);
});

test("word fragments do not suppress units and header units are not doubled", async () => {
  for (const title of ["Amount", "Amount (m)", "Amount [m]", "Amount（m）"]) {
    const run = await source(rows().map(([g, date, value]) => [g, date, value + " m"]), ["Name", "Date", title]);
    for (const patch of [{}, { kind: "line" }]) {
      const html = graph(await run(patch), patch.kind ?? "slope");
      const expected = title === "Amount" ? title + " (m)" : title;
      assert(html.includes(" · " + expected + "</figcaption>"));
    }
  }
});

test("calendar months share one coordinate across source notations", async () => {
  const run = await source([
    ["A", "2024-01", "1"], ["A", "2024-02", "2"], ["A", "2024-03", "3"],
    ["B", "2024년 3월", "4"], ["B", "2024년 1월", "5"], ["B", "2024년 2월", "6"],
  ]);
  const html = graph(await run({ kind: "line" }), "line");
  const axis = textNodes(html).filter((t) => t.y === 402).map((t) => t.x);
  assert.equal(axis.length, 3);
  assert(Math.abs((axis[1] - axis[0]) / (axis[2] - axis[0]) - 31 / 60) < 0.001);
});

test("both quantities and their units are visible for targets and totals", async () => {
  for (const [kind, field] of [["bullet", "Target"], ["skyline", "Total"]]) {
    const data = rows().map(([name, date, value]) => [name, date, value + " kg", "45 kg"]);
    const run = await source(data, [...head, field]);
    const html = graph(await run({ kind }), kind);
    assert(html.includes(" · Value (kg) · " + field + " (kg)</figcaption>"));
    for (const [name, date, value] of data)
      assert(html.includes('data-vl="' + name + " · " + date + " · " + value));
  }
});

function bulletMarks(html) {
  const attributes = (s) => Object.fromEntries([...s.matchAll(/([\w-]+)="([^"]+)"/g)].map(([, k, v]) => [k, v]));
  return [...html.matchAll(/<g ([^>]*data-ve="target"[^>]*)>(.+?)<\/g>/g)].map(([, group, body]) => {
    const [track, actual] = [...body.matchAll(/<rect ([^>]+)>/g)].map(([, s]) => attributes(s));
    const lines = [...body.matchAll(/<path ([^>]+)>/g)].map(([, s]) => {
      const line = attributes(s);
      const cap = +line["stroke-width"] / 2;
      const spans = [...line.d.matchAll(/M([\d.]+) ([\d.]+)L([\d.]+) ([\d.]+)/g)]
        .map(([, x, y, u, v]) => {
          assert.equal(x, u, "target must be vertical");
          return { x: +x, top: +y - cap, bottom: +v + cap };
        });
      assert(spans.length);
      return { ...line, spans };
    });
    return { group: attributes(group), track, actual, lines };
  });
}

test("bullet actuals share one theme fill unless a row is explicitly focused", async () => {
  const data = rows().map((r, i) => [...r, String([12, 22, 44, 18][i])]);
  const run = await source(data, [...head, "Target"]);
  const fills = async (patch) => {
    const marks = bulletMarks(graph(await run(patch), "bullet"));
    assert.equal(marks.length, data.length);
    return marks.map(({ actual }) => actual.fill);
  };
  const plain = await fills({});
  assert.equal(new Set(plain).size, 1, plain.join(", "));
  assert.match(plain[0], /var\(--/);
  const focused = await fills({ kind: "bullet", focus: 2 });
  assert.notEqual(focused[2], focused[0]);
  assert.equal(focused[0], focused[1]);
  assert.equal(focused[0], focused[3]);
});

test("bullet actuals start at zero and end at the source value in both row orders", async () => {
  // Domain -20 to 80. Each tuple gives the source row, the actual endpoint and the target.
  const samples = [
    [["A", "2023", "60", "35"], 566, 448.5],
    [["A", "2024", "-15", "-20"], 213.5, 190],
    [["A", "2025", "40", "40"], 472, 472],
    [["B", "2023", "0", "80"], 284, 660],
    [["B", "2024", "0.1", "0"], 284.47, 284],
    [["B", "2025", "-20", "-10"], 190, 237],
  ];
  for (const order of [samples, samples.slice().reverse()]) {
    const run = await source(order.map(([r]) => r), [...head, "Target"]);
    const marks = bulletMarks(graph(await run({ kind: "bullet" }), "bullet"));
    assert.equal(marks.length, order.length);
    for (const [i, { group, actual, lines }] of marks.entries()) {
      const [[name, date, value, target], end, goal] = order[i];
      assert.equal(group["data-vi"], String(i));
      assert.equal(group["data-vl"], [name, date, value, "Target " + target].join(" · "));
      assert.equal(+group["data-vx"], end);
      assert.equal(+actual.x, Math.min(284, end));
      assert(Math.abs(+actual.width - Math.abs(end - 284)) < 0.001, value + " drew " + actual.width);
      for (const { x } of lines.at(-1).spans) assert.equal(x, goal);
    }
  }
});

test("bullet targets on consecutive rows stay separate at the same value", async () => {
  const data = rows(["2023", "2024", "2025"], [25, 18, 17, 20, 12, 27]);
  const run = await source(data.map((r) => [...r, "20"]), [...head, "Target"]);
  const marks = bulletMarks(graph(await run({ kind: "bullet" }), "bullet"));
  assert.equal(marks.length, data.length);
  let bottom = 0;
  for (const { lines } of marks) {
    const spans = lines.flatMap((line) => line.spans);
    const top = Math.min(...spans.map((s) => s.top));
    assert(top > bottom, "previous marker ends at " + bottom + ", next starts at " + top);
    bottom = Math.max(...spans.map((s) => s.bottom));
  }
});

test("bullet targets leave the actual endpoint visible at equality and near equality", async () => {
  const data = [["A", "40", "40"], ["B", "0.1", "0.11"], ["C", "79.9", "80"]];
  const run = await source(data, ["Name", "Value", "Target"]);
  const marks = bulletMarks(graph(await run({ kind: "bullet" }), "bullet"));
  assert.equal(marks.length, data.length);
  for (const { actual, lines } of marks) {
    const top = +actual.y, bottom = top + +actual.height, center = (top + bottom) / 2;
    for (const { spans } of lines) {
      assert(spans.some((s) => s.top < top && s.bottom > top), "target crosses top of bar");
      assert(spans.some((s) => s.top < bottom && s.bottom > bottom), "target crosses bottom of bar");
      assert(spans.every((s) => s.bottom < center || s.top > center), "target hides the endpoint");
    }
  }
});

test("bullet target has a distinct outline over a met or exceeded value", async () => {
  const run = await source([["A", "40", "25"], ["B", "20", "20"]], ["Name", "Value", "Target"]);
  const marks = bulletMarks(graph(await run({ kind: "bullet" }), "bullet"));
  assert.equal(marks.length, 2);
  for (const { track, actual, lines } of marks) {
    assert.equal(lines.length, 2, "target needs a contrasting edge over the bar");
    const [edge, core] = lines;
    assert.equal(edge.d, core.d);
    assert(+edge["stroke-width"] > +core["stroke-width"]);
    assert.notEqual(edge.stroke, core.stroke);
    assert.notEqual(edge.stroke, actual.fill);
    assert.notEqual(core.stroke, track.fill);
  }
});

for (const [dates, trend] of [
  [["2028", "2030"], "slope"],
  [["2026-01", "2026-04", "2027-01"], "line"],
]) {
  test("only a shared target board can add a dated " + trend + " and value ordering", async () => {
    const data = rows(dates, [14, 19, 33, 45, 57, 61], "East").reverse()
      .map(([name, date, value], i) => [date, name, (38 + i) + " kg", value + " kg"]);
    const header = ["Date", "Group", "Target", "Value"];
    const table = await editor(data, header);
    const primary = graph((await table.render({}, "sparse")).candidates, "bullet");
    for (const density of ["sparse", "adaptive", "dense"]) {
      const panel = await table.render({}, density);
      // Every non-board consumer, including split-page fallback, sees only the primary.
      assert.deepEqual(panel.candidates, [primary]);
      assert.equal(panel.why.length, 1);
      const board = panel.board ?? panel;
      const expected = ["bullet", trend, "barRace"].slice(0, { sparse: 1, adaptive: 2, dense: 3 }[density]);
      assert.deepEqual(board.candidates.map(s => s.match(/data-viz="ztd:(\w+)"/)[1]), expected);
      assert.equal(board.why.length, expected.length);
      assert.equal(board.candidates[0], primary);
      for (const [j, html] of board.candidates.entries()) {
        assert(html.includes('data-figure="' + table.entry.key + '"'));
        assert.doesNotMatch(html, /NaN|Infinity/);
        for (const [i, [date, name, target, actual]] of data.entries()) {
          const mark = html.match(new RegExp('<g [^>]*data-vr="row-' + i + '"[^>]*>'))?.[0];
          assert(mark?.includes('data-vi="' + i + '" data-vc="3"'), mark);
          assert(mark.includes('data-vg="' + name + '"'));
          assert(mark.includes(date) && mark.includes(actual));
          if (!j) assert(mark.includes("Target " + target));
          else assert(!mark.includes("Target"));
        }
      }
    }
    const p = profile(header, data);
    for (const kind of [trend, "barRace"]) assert.equal(paintChart(p, kind, "row"), "");
  });
}

test("failed or ambiguous target comparisons never promote actuals alone", async () => {
  const header = [...head, "Target"];
  const data = rows().map(r => [...r, "50"]);
  for (const [fields, records] of [
    [header, data.map((r, i) => i ? r : [...r.slice(0, 3), ""])],
    [header, data.map(r => [...r.slice(0, 3), "50 kg"])],
    [header, data.map(r => [...r.slice(0, 3), "9007199254740993"])],
    [header, data.map(([name, d, v, t]) => [name, d, v + "00000000", t])],
    [header, rows(Array.from({ length: 8 }, (_, i) => String(2000 + i)),
      Array.from({ length: 16 }, (_, i) => i + 1)).map(r => [...r, "50"])],
    [[...header, "Rank"], data.map((r, i) => [...r, String(1 + i % 2)])],
    [[...header, "Total"], data.map(r => [...r, "90"])],
  ]) {
    const panel = await (await editor(records, fields)).render({}, "dense");
    assert.deepEqual(panel.candidates, []);
    assert.equal(panel.board, undefined);
  }
});

test("saved chart selection and hidden or ambiguous names cannot acquire automatic companions", async () => {
  const data = rows().map(r => [...r, "50"]);
  const { entry, render } = await editor(data, [...head, "Target"]);
  for (const patch of [
    { kind: "bullet" }, { kind: "line" }, { kind: "barRace" },
    { hidden: true }, { labels: ["A", "A", "A", "A"] },
  ]) {
    const panel = await render({ [entry.key]: validateEdit(entry, patch) }, "dense");
    assert.equal(panel.board, undefined);
    if (patch.kind) graph(panel.candidates, patch.kind);
    else assert.deepEqual(panel.candidates, []);
  }
});

test("a bump chart names and addresses the actual rank column", async () => {
  const run = await source(rows().map((r, i) => [...r, String([1, 2, 2, 1][i])]), ["Name", "Date", "Value (kg)", "Rank"]);
  assert.equal((await run({}, "dense")).length, 0);
  const html = graph(await run({ kind: "bump" }), "bump");
  assert.match(html, /<figcaption>[^<]*Rank<\/figcaption>/);
  assert.doesNotMatch(html, /<figcaption>[^<]*kg/);
  assert.deepEqual(textNodes(html).filter((t) => t.anchor === "end").map((t) => t.text), ["1", "2"]);
  assert.equal([...html.matchAll(/data-vi="\d+" data-vc="3"/g)].length, 4);
  assert.deepEqual(labels(graph(await run({ kind: "line" }), "line"), 19), ["A", "B"]);
});

test("a rank must be a positive unitless integer even on restored edits", async () => {
  const rank = ["label", "time", "rank"];
  for (const values of [["1 kg", "2 kg", "2 kg", "1 kg"], [0, 2, 2, 1], [1, 2, 1.5, 1]]) {
    const run = await source(rows(undefined, values), ["Name", "Date", "Rank"]);
    for (const patch of [{}, { channels: rank }, { kind: "bump" }, { kind: "bump", channels: rank }])
      assert.equal((await run(patch, "dense", true)).length, 0);
    await assert.rejects(run({ kind: "bump", channels: rank }), /차트/);
  }
});

for (const dates of [["2024", "2025"], ["2024-01-01", "2025-01-01"]]) {
  test("bullet marks keep each date " + dates[0], async () => {
    const records = rows(dates);
    const run = await source(records.map((r, i) => [...r, String(50 + i)]), [...head, "Target"]);
    for (const patch of [{}, { kind: "bullet" }, { channels: [...channels, "target"] }]) {
      const html = graph(await run(patch, "dense"), "bullet");
      const shown = textNodes(html).map((x) => x.text);
      for (const [label, date] of records)
        assert(shown.includes(label + " " + date) || (shown.includes(label) && shown.includes(date)));
    }
  });
}

test("omitting interior tick text cannot license overlapping dots", async () => {
  const dates = ["01-01", "01-02", "04-01", "06-01", "08-01", "10-01", "12-31"].map((d) => "2024-" + d);
  const run = await source(rows(dates, Array.from({ length: 14 }, (_, i) => i + 1)));
  assert.equal((await run({ kind: "line" })).length, 0);
});

test("skyline checks the width of bars, including after column assignment", async () => {
  const dates = ["01-01", "01-12", "04-01", "06-01", "08-01", "10-01", "12-31"].map((d) => "2024-" + d);
  const records = rows(dates, Array.from({ length: 14 }, (_, i) => i + 1));
  const run = await source(records.map((r) => [...r, "100"]), [...head, "Total"]);
  for (const patch of [{}, { kind: "skyline" }, { channels: [...channels, "total"] }])
    assert.equal((await run(patch, "dense")).length, 0);
  graph(await run({ kind: "line" }), "line");
});

test("the first skyline bar clears the numeric axis", async () => {
  const run = await source(rows().map((r) => [...r, "100"]), [...head, "Total"]);
  const html = graph(await run(), "skyline");
  const first = +html.match(/<rect x="([^"]+)"/)[1];
  const ticks = textNodes(html).filter((t) => t.anchor === "end");
  assert(ticks.length && ticks.every((t) => t.x + 6 <= first));
});

test("short names fit the admitted height of frames and dated target rows", async () => {
  for (const n of [12, 13, 14]) {
    const many = Array.from({ length: n }, (_, i) =>
      [1, 0].map((j) => [String.fromCharCode(65 + i), String(2024 + j), (20 + 2 * i + j) + " kg"]),
    ).flat();
    const frame = graph(await (await source(many))({ kind: "barRace" }), "barRace");
    assert.equal(textNodes(frame).length, 2 * n + 1);
    assert(textNodes(frame).some((t) => t.text === "2024"));
    if (n % 2) continue;
    const run = await source(many.slice(0, n).map((r) => [...r, "100 kg"]), [...head, "Target"]);
    for (const patch of [{ kind: "bullet" }, { channels: [...channels, "target"] }]) {
      const shown = textNodes(graph(await run(patch), "bullet")).map((t) => t.text);
      for (const [name, date] of many.slice(0, n)) assert(shown.includes(name + " " + date));
    }
  }
});

test("47 existing atlas charts still support explicit selection", async () => {
  assert.equal(charts.length, 47);
  for (const chart of charts) {
    const run = await source(chart.rows.map((r) => r.map(String)), chart.head);
    graph(await run({ kind: chart.kind }), chart.kind);
  }
});

for (const n of [6, 7]) {
  test("each series retains one distinct key across " + n + " series", async () => {
    const values = Array.from({length:n}, (_, i) => String.fromCharCode(65+i))
      .flatMap((name,i) => ["2024","2025"].map((d,j)=>[name,d,String(i*10+j+1)]));
    for (const kind of ["line","slope","bump"]) {
      const run = await source(values,kind === "bump" ? ["Name","Date","Rank"] : head);
      const figure = graph(await run({kind}),kind);
      assert.equal(labels(figure,19).length,n);
      if(kind !== "line") graph(await run({}),kind);
    }
  });
}

test("rank labels use their final string for the axis inset", async () => {
  const run = await source(rows(undefined, [1,2,3,4].map(v => v*1e13)),["Name","Date","Rank"]);
  const ticks = textNodes(graph(await run({kind:"bump"}),"bump")).filter(t => t.anchor==="end");
  assert(ticks.length >= 2);
  for(const t of ticks)assert(t.x >= t.text.length*9,t.text);
});

test("dot-terminated calendar dates retain the printed spelling",async () => {
  const dates = ["2024. 1. 1.","2024. 2. 1."];
  const run = await source(rows(dates));
  assert.deepEqual(labels(graph(await run({kind:"line"}),"line"),402),dates);
});

test("equal dated values share one position without covering a peer", async () => {
  const run = await source(rows(undefined, [1,2,1,3]));
  const html = graph(await run({kind:"line"}),"line");
  const points = [...html.matchAll(/<g ([^>]*data-ve="cross"[^>]*)>(.+?)<\/g>/g)];
  const tied = points.filter(([,attr])=>attr.includes("2024"));
  assert.equal(tied.length,2);
  assert.equal(tied[0][1].match(/data-vx=.*?data-vy="[^"]+"/)[0],tied[1][1].match(/data-vx=.*?data-vy="[^"]+"/)[0]);
  const slices = tied.map(([, ,body])=>body.match(/<path d="([^"]+A[^"]+)"/)?.[1]);
  assert(slices.every(Boolean));
  assert.notEqual(...slices);
  assert(html.lastIndexOf('data-ve="draw"') < html.indexOf('data-ve="cross"'));
});

test("do not synthesize a rounded difference between two small target quantities", async () => {
  const run = await source(rows(undefined,[1,2,3,4]).map(([name,d,v])=>[name,d,"0.000"+v+" m","0.0005 m"]),[...head,"Target"]);
  const html = graph(await run({kind:"bullet"}),"bullet");
  assert(html.includes("0.0001 m") && html.includes("0.0005 m"));
  assert(!html.includes("차이 "));
});

for(const kind of ["line","bump","slope"]) {
  test("unequal values cannot share a screen mark for " + kind, async () => {
    for(const scale of [100000, 460]) {
      const run=await source(rows(undefined,[1,scale,2,scale+1]),kind==="bump"?["Name","Date","Rank"]:head);
      assert.deepEqual(await run({kind}),[]);
    }
  });
}
for (const kind of ["line", "slope", "bump"]) {
  test(kind + " requires unique recovery of tied series in monochrome", async () => {
    const header = kind === "bump" ? ["Name", "Date", "Rank"] : head;
    const make = (values) => source(values.map((v, i) => [
      "ABCD"[i >> 1], i % 2 ? "2025" : "2024", String(v),
    ]), header);
    for (const values of [[1,2,3,4,1,2,3,4], [3,4,1,2,1,2,3,4], [1,2,3,4,1,3,3,1]]) {
      const run = await make(values);
      assert.equal((await run({ kind })).length, 0);
    }
    const run = await make([1,2,3,4,1,3,2,1]);
    assert.equal((await run({ kind })).length, 1);
  });
}
test("competing time and baseline axes require an unambiguous channel choice", async () => {
  const data = ["A","B"].flatMap((name,i) => ["2024","2025"].map((date,j) =>
    [name, date, (1+2*i+j)+" kg", "100 m", "5 kg"]));
  const run = await source(data, [...head,"Before","Target"]);
  for (const kind of ["slope", "barRace", "bullet"]) {
    assert.equal((await run({kind},"dense",true)).length, 0, kind);
  }
  assert.equal((await run({}, "dense")).length, 0);
  const edited = await run({channels:[...channels,"ignore","target"],kind:"bullet"});
  assert.equal(edited.length, 1);
  assert.doesNotMatch(edited[0],/100 m|차이 -99/);
});
test("a target comparison cannot bind a prior value of different dimension", async () => {
  const run = await source([["A","1 kg","100 m","5 kg"],["B","2 kg","25 m","5 kg"]], ["Name","Value","Before","Target"]);
  const edited = await run({kind:"bullet"},"dense",true);
  assert.equal(edited.length,1);
  assert.doesNotMatch(edited[0],/100 m|차이 -99/);
  assert.match(edited[0],/5 kg/);
});
test("an ordinal series cannot use more keys than its legend", async () => {
  const data = Array.from("ABCDEFGH",(s,i)=>["Q1","Q2"].map((d,j)=>[s,d,String(i+1+j)])).flat();
  const run = await source(data);
  for (const kind of ["line","slope"]) assert.equal((await run({kind,channels},"dense",true)).length,0);
});
test("sector partitions are determined by displayed coordinates, independent of axis kind", async () => {
  for (const kind of ["line", "slope", "bump"]) {
    const data = Array.from("ABCD",(s,i)=>["Q1","Q2"].map((d,j)=>[s,d,String(1+(i%2)*2+j)])).flat();
    const last = kind === "bump" ? "rank" : "value";
    const run = await source(data, ["Name","Date", kind === "bump" ? "Rank" : "Value"]);
    assert.equal((await run({kind,channels:["label","time",last]},"dense",true)).length,0,kind);
  }
  const make = async (before) => source(before.map((v,i)=>["ABCD"[i], String(v), String(1+i)]),["Name","Before","Value"]);
  assert.equal((await (await make([1,1,3,3]))({kind:"slope"},"dense",true)).length,0);
  assert.equal((await (await make([1,1,3,4]))({kind:"slope"},"dense",true)).length,1);
});
test("a projected tie must remain exact in each participating source column", async () => {
  for (const invert of [false,true]) {
    const data = [["A","1.0000000000000000","2"],["B","1.0000000000000001","3"]]
      .map(([s,a,b])=>invert?[s,b,a]:[s,a,b]);
    const run = await source(data, ["Name","Before","Value"]);
    assert.equal((await run({kind:"slope"},"dense",true)).length,0);
  }
  for (const kind of ["line","bump","slope"]) {
    const run = await source([["A","Q1","10000000000000000"],["A","Q2","1"],
      ["B","Q1","10000000000000001"],["B","Q2","5000000000000000"]],
      ["Name","Date",kind==="bump"?"Rank":"Value"]);
    assert.equal((await run({kind,channels:["label","time",kind==="bump"?"rank":"value"]},"dense",true)).length,0);
  }
});

for (const kind of ["line", "bump"]) {
  const header = kind === "bump" ? ["Name", "Date", "Rank"] : head;
  test(kind + " clears sector outlines across adjacent dates", async () => {
    const dates = ["1980", "1981", "1986", "1992", "2000", "2010", "2021"];
    const run = await source(rows(dates, [1,1,2,2,2,2,2, 1,1,3,3,3,3,3]), header);
    assert.equal((await run({ kind })).length, 0);
    assert(!(await run()).some((html) => html.includes('data-viz="ztd:' + kind + '"')));

    // The same 16.18px horizontal gap is safe at distinct heights.
    const apart = await source(rows(dates, [1,2,2,2,2,2,2, 1,2,3,3,3,3,3]), header);
    graph(await apart({ kind }), kind);
  });

  test(kind + " protects sector edges from adjacent triangle corners in either order", async () => {
    const years = ["1980", "1981", "1986", "1992", "2000", "2010", "2021"];
    const days = [0, 14, 80, 140, 210, 300, 559].map((day) =>
      new Date(Date.UTC(2020, 0, 1 + day)).toISOString().slice(0, 10));
    // The triangle's base sits 6.27px below its center. Its corner is only
    // 16.18 - 7.84 = 8.34px from the sector center, inside the 8.5px outline.
    // At dx=16.40 and dy=9.30 the occupied box just touches the outline.
    for (const side of [0, 1]) {
      for (const [dates, offset, fits] of [
        [years, 627, false], [years, 1500, true],
        [days, 929, false], [days, 930, true],
      ]) {
        const tied = [10000, 10000, 1, 31001];
        const other = [1, 31001, 5000, 10000 + (kind === "line" ? offset : -offset)];
        const data = tied.flatMap((v, i) => dates.map((d, j) =>
          ["ABCD"[i], d, String(j === side ? v : other[i])]));
        const run = await source(data, header);
        if (fits) graph(await run({ kind }), kind);
        else assert.equal((await run({ kind })).length, 0);
      }
    }
  });

  test(kind + " checks adjacent marks at rounded SVG coordinates", async () => {
    // Move the pair one day together. The unrounded distance stays the same,
    // but the printed gap changes from 0.01px below the limit to the limit.
    for (const [span, start, delta, b1, b2, limit] of [
      [696, 106, 17, 2, 2, 16],
      [397, 119, 10, 1, 2, 16.5],
      [397, 119, 10, 2, 1, 16.5],
      [424, 106, 11, 1, 1, 17],
    ]) {
      for (const shift of [0, 1]) {
        const days = [0, start + shift, start + shift + delta, 180, 240, 300, span];
        const dates = days.map((day) => new Date(Date.UTC(2020, 0, 1 + day)).toISOString().slice(0, 10));
        const run = await source(rows(dates, [1,1,1,1,1,1,1, 2,b1,b2,2,2,2,2]), header);
        const result = await run({ kind });
        if (!shift) assert.equal(result.length, 0, "gap below " + limit);
        else {
          const html = graph(result, kind);
          const x = (i) => +html.match(new RegExp('data-vi="' + i + '" [^>]*data-vx="([^"]+)"'))[1];
          assert.equal(Math.round(x(2) * 100) - Math.round(x(1) * 100), limit * 100);
        }
      }
    }
  });
}
