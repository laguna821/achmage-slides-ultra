import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({
  stdin: {
    contents: `export {relations} from './src/v4/evidence';export {parseNote} from "./src/v2/source";export {representation} from "./src/v3/representation";export {DEFAULT_SETTINGS} from "./src/settingsDefaults";
    export {collect} from "./src/v4/compose";
    export {LayoutCache, clearLayoutCache} from "./src/v2/cache";
    export {attachMediaEvents} from "./src/v4/media";
    export {forgetWords} from "./src/v4/graph";
    export {closeLanguage} from "./src/v4/language";`,
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "host",
      setup(b) {
        b.onResolve({ filter: /^node:crypto$/ }, () => ({
          path: "crypto",
          namespace: "mock",
        }));
        b.onLoad({ filter: /.*/, namespace: "mock" }, () => ({
          contents:
            'export function createHash(){throw Error("node-only hash")}',
        }));
        b.onResolve({ filter: /^obsidian$/ }, () => ({
          path: "host",
          namespace: "test",
        }));
        b.onLoad({ filter: /.*/, namespace: "test" }, () => ({
          contents:
            'export const normalizePath=x=>x;export class PluginSettingTab{};export class Setting{};export class Notice{};export class TFile{};export const requestUrl=()=>{throw Error("remote request")};',
        }));
      },
    },
  ],
  bundle: true,
  loader: { ".webp": "dataurl" },
  write: false,
  platform: "browser",
  format: "esm",
  target: "es2022",
  minify: true,
});

const { parseNote, representation, DEFAULT_SETTINGS, collect, LayoutCache,
  clearLayoutCache, attachMediaEvents, forgetWords, closeLanguage } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
const documents = async (md) =>
  (await parseNote(md, {}, DEFAULT_SETTINGS)).flatMap((g) => g.blocks);
const checked = async (md) =>
  (await documents(md))
    .flatMap((b) => b.semantics?.relations ?? [])
    .filter((f) => f.status === "confirmed");
const pair = ["Cedar packed 14 crates.", "Reed packed 18 crates."];
const kopair = ["동관의 매출은 20원이었다.", "서관의 매출은 18원이었다."];
let positive = 0;
for (const [a, b] of [pair, kopair]) {
  for (const md of [
    a + " " + b,
    a + "\n" + b,
    a + "\n\n" + b,
    "- " + a + "\n- " + b,
    "1. " + a + "\n2. " + b,
    "- " + a + "\n\n- " + b,
    "- [x] " + a + "\n- [x] " + b,
    "**" + a.split(" ")[0] + "**" + a.slice(a.indexOf(" ")) + " " + b,
  ]) {
    const facts = await checked(md);
    assert.equal(facts.length, 1, md);
    assert.equal(facts[0].kind, "comparison", md);
    assert.equal(facts[0].observations.length, 2, md);
    assert.ok(
      facts[0].support?.every(
        (s) => s.start >= 0 && s.end > s.start && s.end <= md.length,
      ),
      md,
    );
    positive++;
  }
}
const chain = [
  "First, open the case.",
  "Next, scan the sheet.",
  "Then, place the order.",
  "Finally, close the case.",
];
const negative = [
  "First, blue. Next, yellow.",
  "- First, bananas.\n- Next, oranges.",
  "- 2023 kg of wheat.\n- 2024 kg of rye.",
  "Alfa sold 15 boats. Bravo sold 24 boats.\n\nThese claims are false.",
  "The box contains salt and salt.",
  "Parent and child belong to Parent.",
  "She asked whether the box contains milk and fruit.",
  "- [ ] Incomplete\n  - Cedar packed 14 crates.\n  - Reed packed 18 crates.",
  "- [ ] Incomplete\n  - Cedar packed 14 crates.\n  - Reed packed 18 crates.\n\n- ~~~\n  xyz\n  ~~~",
  "틀린 주장:\n\n" + kopair.join(" "),
  "False statement:\n\n" + pair.join("\n\n"),
  "Intake → Review → Delivery.\n\nThat is false.",
  "- First, open the case.\n- Third, scan the sheet.\n- Second, place the order.",
  "- First, open the case.\n- Second, scan the sheet.\n- Second, close the case.",

  "- Red\n- Green\n- Blue",
  "1. Run\n2. Sit\n3. Read",
  "North packed 10 crates. South did not pack 3 crates.",
  "North packed 10 crates. South dispatched 3 crates.",
  "North packed 10 crates. South packed 3 cartons.",
  "> " + pair.join(" "),
  "~~~\n" + pair.join(" ") + "\n~~~",
  pair.join("\n\n# Break\n\n"),
  "Maybe " + pair.join(" "),
  "If " + pair.join(" "),
  "Cedar packed 14 crates. Reed packed 18 crates?",
  "Cedar packed 14 crates. Reed packed 18 crates. This comparison is hypothetical.",
  "Cedar packed 14 crates. Reed packed 18 crates. This comparison is not true.",
  "Cedar packed 14 crates. Reed packed 18 boxes.",
  "The scale is 2 kg. The length is 15 m.",
  "East shipped `14 crates`. West shipped `19 crates`.",
  "![[demo.png|320]]",
  "Atlas includes Cedar and excludes Quartz.",
];
for (const md of negative)
  assert.deepEqual(
    (await checked(md)).map((f) => f.kind),
    [],
    md,
  );
const crossing = await checked(chain.join("\n\n"));
assert.equal(
  crossing.filter((x) => x.kind === "sequence" && x.labels.length === 4).length,
  1,
  JSON.stringify(crossing),
);
const list = (await documents("- Alpha\n  - Beta\n  - Gamma\n- Delta"))[0];
assert.ok(list.semantics?.graph.units.some((x) => x.parent !== undefined));
const image = (await documents("![[demo.png|320]]"))[0];
assert.equal(image.media?.[0].width, 320);
assert.equal(image.media?.[0].label, "");
assert.equal(image.node.role, "figure");
const both = await checked("Intake → Review → Delivery. " + pair.join(" "));
assert.deepEqual(
  both.map((x) => x.kind),
  ["sequence", "comparison"],
);
const safety = await documents(
  "~~~ts\nconst a=5\n~~~\n\n> quoted\n\n- **Outer**\n   - inner",
);
assert(!safety[0].semantics?.relations.length);

const candidates = (blocks) => {
  const choices = new Map(blocks.map((b, i) =>
    [b, representation(b, blocks[i + 1], {}, true, true)]));
  return { choices, runs: collect({blocks, start: 0, choices, diagrams: true, charts: true}) ?? [] };
};
for (const n of [2, 3, 4]) {
  const blocks = await documents(chain.slice(0, n).join("\n\n"));
  const { runs } = candidates(blocks);
  assert.ok(runs.some((r) => r.chart.spec.family === "flowchart" &&
    r.chart.requiredEnd === n && r.end === n && r.parts.length === n), "missing window " + n);
}
for (const input of ["틀린 주장:\n\n" + kopair.join(" "), "Intake → Review → Delivery.\n\nThat is false."]) {
  const { choices, runs } = candidates(await documents(input));
  assert.ok(![...choices.values()].some((c) => c.spec));
  assert.equal(runs.length, 0);
}
const independent = "- East sold 20 apples and West sold 30 apples, while North paid 23 euros and South paid 31 euros.";
const branch = "이름을 입력한 뒤 인증을 요청하고, 승인이 되면 문서를 저장한다.";
assert.ok((await checked(branch)).some((f) => f.condition !== undefined));
assert.equal((await checked("틀린 주장:\n\n" + branch)).length, 0);
const two = (await checked(independent)).filter((x) => x.kind === "comparison");
assert.deepEqual(two.map((x) => x.labels), [["East", "West"], ["North", "South"]]);
assert.ok(two[0].end <= two[1].start);
assert.deepEqual(two.flatMap((x) => x.support.map((s) => independent.slice(s.start, s.end))),
  ["East sold 20 apples", "West sold 30 apples", "North paid 23 euros", "South paid 31 euros"]);
closeLanguage();
forgetWords();
const wasm = globalThis.WebAssembly;
try {
  globalThis.WebAssembly = undefined;
  const blocks = await documents("She asked whether the box contains milk and fruit.\n\n무게 17킬로그램.");
  assert.ok(blocks.every((b) => b.semantics.graph.unavailable));
  const { choices, runs } = candidates(blocks);
  assert.equal(runs.length, 0);
  assert.ok(![...choices.values()].some((c) => c.spec));
} finally {
  globalThis.WebAssembly = wasm;
  closeLanguage();
}

// Exercise the real cache hit checks with a minimal asynchronous store.
let snapshot;
const ok = (result) => {
  const request = { result };
  queueMicrotask(() => request.onsuccess());
  return request;
};
const db = { transaction: () => ({objectStore: () => ({
  get: () => ok(snapshot), clear: () => { snapshot = undefined; return ok(); },
})}) };
globalThis.indexedDB = { open: () => ok(db) };
const file = {name:"a.png", path:"a.png", stat:{mtime:1, size:1}};
let visible = true, byte = 1, reads = 0;
const listeners = new Map();
const vault = {
  getName: () => "synthetic",
  getFileByPath: (p) => visible && file.path === p ? file : null,
  readBinary: async () => { reads++; return Uint8Array.of(byte).buffer; },
  on: (key, fn) => { listeners.set(key, fn); return key; },
  offref: (key) => listeners.delete(key),
};
const release = attachMediaEvents(vault);
for (const [layoutEngine, raw] of [["semantic", "# Heading ![[a.png|x|320x180]]"], ["v2", "![[a.png|x|320x180]]"]]) {
  // The Node fixture supplies storage and vault events, with no document or fonts.
  const s = {...DEFAULT_SETTINGS, layoutEngine, semanticSelection:"baseline", cacheLayouts: true};
  const lookup = (cache) => cache.lookup(raw, vault, s, {}, {sourcePath:"sample.md"});
  const save = async () => {
    const cache = new LayoutCache();
    await lookup(cache);
    const groups = await parseNote(raw, vault, s);
    await cache.prepare(groups);
    snapshot = { ...cache, resources:[...cache.resources], pages:[], entries:[] };
    assert.equal(snapshot.resources.length, 1);
    return groups[0].heading || groups[0].blocks[0].html;
  };
  const html = await save();
  assert.match(html, /width="320"[^>]*height="180"/u);
  assert.ok(await lookup(new LayoutCache()));
  byte++;
  listeners.get("modify")(file);
  assert.equal(await lookup(new LayoutCache()), undefined);
  assert.notEqual(await save(), html);
  visible = false;
  listeners.get("delete")(file);
  assert.equal(await lookup(new LayoutCache()), undefined);
  assert.match(await save(), /class="missing"/u);
  assert.equal(snapshot.resources[0][1], null);
  visible = true;
  listeners.get("create")(file);
  assert.equal(await lookup(new LayoutCache()), undefined);
  await save();
  const before = reads;
  await clearLayoutCache(vault);
  await save();
  assert.equal(reads, before + 1);
}
release();
assert.equal(listeners.size, 0);
console.log({ positive, negative: negative.length, compositionWindows: 3, mediaModes: 2, graph: "ok" });
