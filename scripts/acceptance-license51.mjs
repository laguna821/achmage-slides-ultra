// P-054. Use the production document interpretation before chart selection.
import assert from "node:assert/strict";
import { after, test } from "node:test";
import { build } from "esbuild";
import { table } from "./atlas-fixtures.mjs";

const bundle = await build({
  stdin: {
    contents: [
      'export * as settings from "./src/settingsDefaults"',
      'export { parseNote } from "./src/v2/source"',
      'export { prepare } from "./studies/document/projection"',
      'export { FigureBook, validateEdit } from "./src/v2/edits"',
      'export { profile } from "./src/v3/profile"',
      'export { prepareCharts } from "./src/v3/panels"',
      'export { closeLanguage } from "./src/v4/language"',
    ].join("\n"),
    resolveDir: process.cwd(),
  },
  plugins: [{
    name: "offline-host",
    setup(b) {
      b.onResolve({ filter: /^obsidian$/ }, ({ path }) => ({ path, namespace: "offline" }));
      b.onLoad({ filter: /.*/, namespace: "offline" }, () => ({
        contents: 'export class PluginSettingTab{}; export class Setting{}; export class TFile{};' +
          'export class Notice{}; export const normalizePath=x=>x; export function requestUrl(){throw Error("network")}',
      }));
    },
  }],
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
  target: "es2022",
  footer: { js: "//# sourceURL=license51-tests.js" },
});
const { settings, parseNote, prepare, FigureBook, validateEdit, profile, prepareCharts, closeLanguage } =
  await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
// The document table API is selected explicitly in 5.3.
const DEFAULT_SETTINGS = { ...settings.DEFAULT_SETTINGS, semanticSelection:"baseline" };
after(() => closeLanguage());

test("a round trip through the previous layout restores the chosen composition scope", () => {
  for (const layoutEngine of ["blocks", "semantic"]) {
    const current = { ...DEFAULT_SETTINGS, layoutEngine, figureEdits: { "A.md": { key: { hidden: true } } } };
    const edits = current.figureEdits;
    settings.swapLayout(current);
    assert.equal(current.layoutEngine, "v2");
    settings.swapLayout(current);
    assert.equal(current.layoutEngine, layoutEngine);
    assert.equal(current.figureEdits, edits);
  }
});

async function documentTable(head, rows, options = DEFAULT_SETTINGS) {
  const md = "## Measurements\n\n" + table(head, rows) + "\n";
  const groups = await parseNote(md, {}, options);
  await prepare(groups, md, options);
  const group = groups.find(g => g.blocks.some(b => b.kind === "table"));
  const block = group.blocks.find(b => b.kind === "table");
  assert.equal(block.tablePolicy, true);
  const original = JSON.stringify([block.head, block.rows, block.verifiedSeries]);
  async function render(saved = {}, density = "dense", source = block) {
    const book = new FigureBook(saved);
    book.anchor = group.semantic.id;
    const panel = await prepareCharts(source, "row", book, group.heading, 1, density);
    assert.equal(JSON.stringify([block.head, block.rows, block.verifiedSeries]), original);
    return panel;
  }
  return { block, render };
}
const kinds = p => p.candidates.map(html => html.match(/data-viz="ztd:(\w+)"/)?.[1]);
const header = ["Date", "Group", "Target", "Value"];
const data = [
  ["2025", "West", "37 kg", "32 kg"], ["2024", "East", "42 kg", "12 kg"],
  ["2024", "West", "35 kg", "28 kg"], ["2025", "East", "48 kg", "17 kg"],
];

test("turning off prose diagrams keeps table verification and valid automatic charts", async () => {
  const options = { ...DEFAULT_SETTINGS, autoDiagrams: false, autoChart: true };
  const sample = value => documentTable(["Name", "Weight (kg)"], [["Cedar", value], ["Reed", "20"]], options);
  const formatted = await sample("**30**");
  assert.match(formatted.block.rows[0][1], /<strong>30<\/strong>/);
  assert.equal((await formatted.render()).certified.length,1);
  const struck = await sample("~~30~~");
  assert.match(struck.block.rows[0][1], /<(s|del)>30<\/(s|del)>/);
  const protectedPanel=await struck.render({},"dense",{...struck.block,tableProtected:true,verifiedSeries:[]});
  assert.deepEqual(protectedPanel.candidates, []);
  const valid = await sample("30");
  assert.equal((await valid.render()).certified.length, 1);
});

test("a document with dated targets exposes secondary views only on the measured board", async () => {
  const { render } = await documentTable(header, data);
  const panel = await render();
  assert.equal(panel.entry.visual.sourceMeasurement, true);
  assert.deepEqual(kinds(panel), ["bullet"]);
  assert.deepEqual(kinds(panel.board), ["bullet", "slope", "barRace"]);
  assert.equal(panel.board.candidates[0], panel.candidates[0]);
  assert.equal((await render({}, "sparse")).board, undefined);
  for (const html of panel.board.candidates)
    for (const [index, [date, group, , value]] of data.entries()) {
      const mark = html.match(new RegExp('<g [^>]*data-vr="row-' + index + '"[^>]*>'))?.[0];
      assert(mark?.includes(date) && mark.includes(value) && mark.includes('data-vg="' + group + '"'));
    }
  const chosen = await render({ [panel.entry.key]: validateEdit(panel.entry, { kind: "line" }) });
  assert.deepEqual(kinds(chosen), ["line"]);
  assert.equal(chosen.board, undefined);
});

test("a point edit on an automatic dated chart preserves the other legend entries", async () => {
  const {render}=await documentTable(header, data);
  const initial=await render();
  const key=initial.entry.key;
  const renamed=await render({[key]:validateEdit(initial.entry,{labels:["W1","East","West","East"]})});
  assert.ok(renamed.candidates.length);
  assert.match(renamed.candidates[0], /W1/);
  assert.match(renamed.candidates[0], /West/);
  assert.deepEqual(kinds(renamed.board), ["bullet", "slope", "barRace"]);
  for (const labels of [
    ["east", "East", "West", "East"],
    ["North", "East", "South", "East"],
    ["Team", "Ｔｅａｍ", "Team", "Ｔｅａｍ"],
  ]) {
    const ambiguous = await render({ [key]: validateEdit(initial.entry, { labels }) });
    assert.deepEqual(ambiguous.candidates, []);
    assert.equal(ambiguous.board, undefined);
  }
});

test("source-only grids cannot authorize a partial or mismatched target board", async () => {
  for (const [head, rows] of [
    [header, data.map(([d, g, , v]) => [d, g, "30 m", v])],
    [header, data.slice(1)],
    [[...header, "ID"], data.map((row, i) => [...row, String(i + 1)])],
    [header, data.map(([d, g, , v]) => [d, g, "9007199254740993 kg", v])],
  ]) {
    const { render, block } = await documentTable(head, rows);
    const panel = await render({}, "dense", { ...block, verifiedSeries: [] });
    assert.deepEqual(panel.candidates, []);
    assert.equal(panel.board, undefined);
  }
});

// The pin identifier is local to the bar. Selection and saved links use
// the source table's zero-based body row and its original value column.
function assertAddresses(panel, expected) {
  const ids = new Set();
  assert.equal(panel.candidates.length, expected.length);
  for (const [series, html] of panel.candidates.entries()) {
    assert(html.includes('data-grid-owner="row" data-grid-series="' + series + '"'));
    const bars = html.match(/<div class="bar"[^>]*>/g) ?? [];
    assert.equal(bars.length, expected[series].length);
    for (const [i, bar] of bars.entries()) {
      const [row, column] = expected[series][i];
      const attr = key => bar.match(new RegExp('data-' + key + '="([^"]+)"'))?.[1];
      assert.equal(attr("row"), "row-series-" + series + "-" + i);
      assert(!ids.has(attr("row")));
      ids.add(attr("row"));
      assert.equal(attr("vr"), "row-" + row);
      assert.equal(attr("vi"), String(row));
      assert.equal(attr("vc"), String(column));
    }
  }
}

test("the default document path keeps a licensed measurement and its original editable identity", async () => {
  const { render, block } = await documentTable(["항목", "수량 (개)"], [["모자", "12"], ["우산", "28"]]);
  assert.equal(block.verifiedSeries.length, 1);
  const panel = await render();
  assert.deepEqual(panel.certified, block.verifiedSeries);
  assertAddresses(panel, [[[0, 1], [1, 1]]]);
  assert.match(panel.candidates[0], /data-grid-owner="row" data-grid-series="0"/);
  assert(panel.candidates[0].includes('data-figure="' + panel.entry.key + '"'));
  const focused = await render({ [panel.entry.key]: validateEdit(panel.entry, { focus: 1 }) });
  assertAddresses(focused, [[[0, 1], [1, 1]]]);
  const bars = focused.candidates[0].match(/<div class="bar".*?<\/div>/g);
  assert.match(bars[0], /background:var\(--muted\)/);
  assert.match(bars[1], /background:var\(--accent\)/);
  const changed = await render({ [panel.entry.key]: validateEdit(panel.entry, { labels: ["장갑", "우산"] }) });
  assert.deepEqual(changed.certified[0].labels, ["장갑", "우산"]);
  assertAddresses(changed, [[[0, 1], [1, 1]]]);
  const other = await render({ [panel.entry.key]: { hidden: true } }, "dense", { ...block, tableAssertion: "other" });
  assert.notEqual(other.entry.key, panel.entry.key);
  assert.equal(other.entry.hidden, false);
});

test("transposed bars address different columns of one source row", async () => {
  const axes = ["모자", "우산", "장갑"];
  // With an untyped corner, equal units in the cells do not identify an axis.
  const held = await documentTable(["항목", ...axes], [["수량", "12개", "28개", "17개"]]);
  assert.deepEqual(held.block.verifiedSeries, []);
  assert.deepEqual((await held.render()).candidates, []);
  const { render, block } = await documentTable(["지표", ...axes], [["수량 (개)", "12", "28", "17"]]);
  assert.deepEqual(block.verifiedSeries.map(p => p.labels), [axes]);
  const panel = await render();
  assertAddresses(panel, [[[0, 1], [0, 2], [0, 3]]]);
  const focused = await render({ [panel.entry.key]: validateEdit(panel.entry, { focus: 0 }) });
  assert.equal(focused.candidates[0].match(/background:var\(--accent\)/g)?.length, 3);
});

test("two measurements share original rows without sharing pin identifiers", async () => {
  const { render } = await documentTable(
    ["항목", "수량 (개)", "무게 (kg)"], [["모자", "12", "5"], ["우산", "28", "11"]],
  );
  assertAddresses(await render(), [[[0, 1], [1, 1]], [[0, 2], [1, 2]]]);
  const held = await render({}, "sparse");
  assert.deepEqual(held.candidates, []);
  assert.deepEqual(held.certified, []);
});

test("a protected grid stays a table until a chart is selected", async () => {
  const { render, block } = await documentTable(["Name", "Value"], [["A", "3"], ["B", "8"]]);
  const held = { ...block, tableProtected:true, verifiedSeries: [] };
  const panel = await render({}, "dense", held);
  assert.deepEqual(panel.candidates, []);
  const chosen = await render({ [panel.entry.key]: validateEdit(panel.entry, { kind: "bar" }) }, "dense", held);
  assert.deepEqual(kinds(chosen), ["bar"]);
  const dated = await documentTable(header, data);
  assert.deepEqual((await dated.render({}, "dense", { ...dated.block, tableProtected: true, verifiedSeries: [] })).candidates, []);
});

test("duration units and implicit groups retain their source roles", () => {
  const p = profile(["Group", "Time (ms)"], [["A", "4"], ["B", "7"]], undefined, undefined, true);
  assert.deepEqual(p.sourceRoles, ["group", "time"]);
  assert.deepEqual(p.types, ["label", "metric"]);
});
