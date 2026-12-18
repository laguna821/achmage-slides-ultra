import assert from "node:assert/strict";
import { build } from "esbuild";

// Synthetic text only. Never resolve a path, request a resource or read a vault.
const output = await build({
  stdin: {
    contents: `export {parseNote} from "./src/v2/source";
    export {DEFAULT_SETTINGS} from "./src/settingsDefaults";
    export {forgetWords, analyzeGroups} from "./src/v4/graph";
    export {closeLanguage} from "./src/v4/language";`,
    resolveDir: process.cwd(),
  },
  plugins: [
    {
      name: "offline",
      setup(b) {
        b.onResolve({ filter: /^(obsidian|node:crypto)$/ }, ({ path }) => ({
          path,
          namespace: "offline",
        }));
        b.onLoad({ filter: /.*/, namespace: "offline" }, () => ({
          contents: `export const normalizePath=x=>x; export class Notice{}; export class TFile{};
        export function requestUrl(){throw Error("network")};
        export function createHash(){throw Error("node crypto")};`,
        }));
      },
    },
  ],
  bundle: true,
  write: false,
  platform: "browser",
  format: "esm",
  target: "es2022",
  minify: true,
});
const {
  parseNote,
  DEFAULT_SETTINGS,
  closeLanguage,
  forgetWords,
  analyzeGroups,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(output.outputFiles[0].contents).toString("base64")
);
const parse = async (md) =>
  (await parseNote(md, {}, DEFAULT_SETTINGS)).flatMap((g) => g.blocks);
const facts = (blocks) => blocks.flatMap((b) => b.semantics?.relations ?? []);
const confirmed = (blocks) =>
  facts(blocks).filter((f) => f.status === "confirmed");
const supports = (md, f) => f.support.map((s) => md.slice(s.start, s.end));
const sample = "Birch shipped 14 crates and Oak shipped 19 crates";
for (const prefix of [
  "🌱 묶음 ".repeat(480),
  "🍁".repeat(2049),
  "text ".repeat(1150),
]) {
  const md = prefix + ", " + sample + ".";
  const blocks = await parse(md);
  const units = blocks[0].semantics.graph.units;
  assert.ok(units.length > 1 && units.every((u) => u.value.length <= 2048));
  for (const u of units) {
    assert.equal(u.roots.map((i) => md[i]).join(""), u.value);
    assert.ok(!/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/u.test(u.value));
    for (const t of u.terms)
      assert.equal(u.value.slice(t.start, t.end), t.text);
  }
  const [pair] = confirmed(blocks);
  assert.deepEqual(pair?.labels, ["Birch", "Oak"]);
  assert.deepEqual(supports(md, pair), sample.split(" and "));
  assert.deepEqual(confirmed(await parse("If " + md)), []);
}
const chain = "Intake → Weighing → Storage";
for (const [open, close] of [
  ["“", "”"],
  ["‘", "’"],
  ['"', '"'],
  ["「", "」"],
]) {
  const quoted = [open + "Start.", chain, sample + ".", "Finish." + close].join(
    "\n\n",
  );
  const blocks = await parse(quoted);
  assert.deepEqual(confirmed(blocks), [], quoted);
  for (const b of blocks.slice(1, 3))
    assert.ok(b.semantics.graph.units.every((u) => u.voice === "quotation"));
  assert.equal(confirmed(await parse(quoted + "\n\n" + chain)).length, 1);
}
for (const [before, after] of [
  ["“Unclosed.", "The end."],
  ['Width 14".', 'Width 23".'],
  ["It’s dry.", "Farmers’ markets."],
  ["‘Start.\n\n- Another owner.", "Finish.’"],
  ["“Start.\n\n~~~\nprotected\n~~~", "Finish.”"],
  ["“Start.\n\n## Section", "Finish.”"],
]) {
  const md = [before, chain, after].join("\n\n");
  assert.equal(confirmed(await parse(md)).length, 1, md);
}
for (const newline of ["\n", "\r\n"]) {
  const md = ["> [!note]- Summary", "> " + chain, "> " + sample + "."].join(
    newline,
  );
  const blocks = await parse(md);
  assert.equal(blocks[0].semantics.graph.callout, "note");
  assert.equal(blocks[0].node.role, "quote");
  assert.deepEqual(confirmed(blocks), []);
  const options = facts(blocks).filter(
    (f) => f.status === "suggested" && f.option,
  );
  assert.equal(options.length, 2);
  assert.equal(md.slice(options[0].start, options[0].end), chain);
  assert.deepEqual(supports(md, options[1]), sample.split(" and "));
}
// v6 treats explicit callouts (including citations) as opt-in suggestions.
// Ordinary quoted text and nested verbatim content stay protected.
for (const md of ["> [!quote]\n> " + chain, "> [!cite]\n> " + sample]) {
  const blocks=await parse(md);
  assert.deepEqual(confirmed(blocks),[]);
  assert.equal(facts(blocks).filter(f=>f.status==="suggested"&&f.option).length,1,md);
}
for (const md of [
  "> " + chain,
  "> [!note]\n> > " + chain,
  "> [!tip]\n> ~~~\n> " + chain + "\n> ~~~",
  "She said “" + chain + ".”",
  "He asked whether Oak and Birch belong to Forest.",
  "The box does not contain salt and sand.",
  "The order is false:\n\n" + chain,
  "- [ ] Unfinished\n  - " + sample,
  "~~~\n" + sample + "\n~~~",
  "`" + sample + "`",
  "Birch shipped 14 crates.\n\n> [!note]\n> Oak shipped 19 crates.",
]) {
  const blocks = await parse(md);
  assert.deepEqual(
    facts(blocks).filter((f) => f.status !== "rejected" || f.option),
    [],
    md,
  );
}
for (const md of ["“" + chain + "”", "“" + sample + ".”", chain + "?"]) {
  const blocks = await parse(md);
  assert.deepEqual(confirmed(blocks), [], md);
}
for (const md of [
  "East 14 crates, West 20 crates.",
  "메뉴: 물, 쌀, 과일.",
  "Colors: blue, yellow and red.",
]) {
  const [candidate] = facts(await parse(md));
  assert.equal(candidate?.status, "suggested", md);
  assert.ok(candidate.option?.spec && !candidate.spec, md);
}
const shared = "The vessel carried 21 kg for Pine and 13 kg for Bay.";
assert.deepEqual(
  confirmed(await parse(shared)).map((f) => f.labels),
  [["Pine", "Bay"]],
);
assert.deepEqual(confirmed(await parse(shared.replace("13 kg", "13 km"))), []);
assert.deepEqual(
  confirmed(await parse("면적은 북관이 60평, 휴게실이 20평이다.")),
  [],
);
assert.deepEqual(
  confirmed(await parse("The archive includes Files and Links in order.")),
  [],
);
for (const [md, parent, children] of [
  ["Oak and Birch belong to Grove.", "Grove", ["Oak", "Birch"]],
  ["소나무와 참나무는 나무에 속한다.", "나무", ["소나무", "참나무"]],
  ["기록반과 자료반은 문헌부 소속이다.", "문헌부", ["기록반", "자료반"]],
  [
    "성과 분석과 과정 분석은 조사에 속한다.",
    "조사",
    ["성과 분석", "과정 분석"],
  ],
]) {
  assert.deepEqual(
    confirmed(await parse(md)).map((f) => f.labels),
    [[parent, ...children]],
    md,
  );
}
assert.deepEqual(confirmed(await parse("성과 분석은 조사에 속한다.")), []);
// Supply a second independent interpretation of exactly the same interval.
// Neither attribution may win just because a producer ran first.
const competing = await parseNote(sample, {}, DEFAULT_SETTINGS);
const prior = competing[0].blocks[0].semantics.relations[0];
prior.observations = [...prior.observations].reverse();
await analyzeGroups(competing);
const alternatives = facts(competing[0].blocks);
assert.equal(alternatives.length, 2);
assert.ok(
  alternatives.every(
    (r) => r.status === "suggested" && r.option?.spec && !r.spec,
  ),
);
const nested = "Oak and Birch belong to Grove.\n\nBlue and Red belong to Oak.";
const [tree] = confirmed(await parse(nested));
assert.deepEqual(tree.branches, [{ parent: "Oak", children: ["Blue", "Red"] }]);
assert.equal(tree.through, 1);
assert.equal(tree.support.length, 2);
assert.deepEqual(confirmed(await parse(nested.replace("Blue", "Grove"))), []);
for (const heading of ["Start", "Body"]) {
  const mixed =
    "## Start\n\n## " + heading + "\n\n" + sample + ". " + chain + "?";
  forgetWords();
  closeLanguage();
  let pending;
  const groups = await parseNote(
    mixed,
    {},
    { ...DEFAULT_SETTINGS, semanticSelection:"baseline" },
    "",
    "",
    undefined,
    undefined,
    (p) => {
      pending = p;
    },
  );
  assert.ok(pending);
  assert.equal(groups[0].semantic.duplicate, heading === "Start");
  await pending;
  const warm = await parseNote(mixed, {}, { ...DEFAULT_SETTINGS, semanticSelection:"baseline" });
  assert.deepEqual(groups, warm);
}
closeLanguage();
console.log(
  "Context frames, source ownership, scope, hierarchy and deferred parity passed.",
);
