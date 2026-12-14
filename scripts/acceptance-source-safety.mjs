import assert from "node:assert/strict";
import { build } from "esbuild";
const result = await build({
  stdin: {
    contents:
      'export * from "./src/settingsDefaults"; export * from "./src/v4/exportSource";',
    resolveDir: process.cwd(),
  },
  bundle: true,
  write: false,
  platform: "node",
  format: "esm",
});
const {
  migrate,
  swapSnapshot,
  matchesNote,
  htmlDestination,
  incompleteMarkdown,
} = await import(
  "data:text/javascript;base64," +
    Buffer.from(result.outputFiles[0].text).toString("base64")
);
for (const version of [9, 10, 11]) {
  const input = {
    settingsVersion: version,
    defaultTheme: "signature",
    baseFontSize: 31,
    slideEdits: { "a.md": { s: { accent: 2 } } },
    figureEdits: { "a.md": { f: { labels: ["A", "B"] } } },
    groupPreferences: { "a.md": { g: { pinned: true } } },
  };
  const original = structuredClone(input);
  const s = migrate(input);
  assert.deepEqual(s.upgradeSnapshot, original);
  assert.deepEqual(
    migrate(JSON.parse(JSON.stringify(s))).upgradeSnapshot,
    original,
  );
  s.slideEdits["a.md"].s.accent = 8;
  assert.deepEqual(s.upgradeSnapshot, original);
  if (s.previousSettings)
    assert.equal(migrate(s, true).slideEdits["a.md"].s.accent, 8);
  const restored = swapSnapshot(s);
  assert.equal(restored.slideEdits["a.md"].s.accent, 2);
  assert.equal(swapSnapshot(restored).slideEdits["a.md"].s.accent, 8);
  assert.ok(
    JSON.stringify(swapSnapshot(swapSnapshot(restored))).length < 18000,
  );
}
const file = { path: "test/source.md", extension: "md" };
let open = "First\nSecond",
  other = "ignored";
const app = {
  workspace: {
    getLeavesOfType: () =>
      [
        ["test/source.md", open],
        ["elsewhere.md", other],
      ].map(([path, text]) => ({
        view: { file: { path }, editor: { getValue: () => text } },
      })),
  },
  vault: { getAbstractFileByPath: () => file },
};
const body = "First\r\nSecond",
  path = file.path;
assert.equal(matchesNote(app, file, path, body), true);
assert.equal(htmlDestination(path), "test/source.slides.html");
open = "First\nChanged";
assert.equal(matchesNote(app, file, path, body), false);
open = "First\nSecond";
file.path = "test/source.txt";
assert.equal(matchesNote(app, file, path, body), false);
assert.equal(htmlDestination(file.path), undefined);
file.path = path;
app.vault.getAbstractFileByPath = () => ({ ...file });
assert.equal(matchesNote(app, file, path, body), false);
const fence = "`".repeat(3);
for (const [lead, left] of [
  ["- ", "  "],
  ["  1. ", "     "],
  ["> - ", ">   "],
  ["- > ", "  > "],
  ["", ""],
  ["   ", "  "],
]) {
  for (const m of [fence, "~~~"]) {
    const start = lead + m + "js\n" + left + "answer()";
    assert.equal(incompleteMarkdown(start), true, "missing close " + lead);
    assert.equal(
      incompleteMarkdown(start + "\n" + left + m),
      false,
      "closed " + lead,
    );
    assert.equal(
      incompleteMarkdown(start + "\n" + left + m[0] + m + "  \r\n"),
      false,
    );
  }
}
assert.equal(incompleteMarkdown("글 " + fence + "text" + fence), false);
assert.equal(incompleteMarkdown("    " + fence + "text"), false);
assert.equal(incompleteMarkdown("    " + fence + "\n\n" + fence), true);
assert.equal(incompleteMarkdown(fence + "\n" + fence + " question"), true);
assert.equal(incompleteMarkdown(fence + "\n" + fence), false);
assert.equal(incompleteMarkdown("a | b\n--- | ---\nfoo | bar"), false);
assert.equal(incompleteMarkdown("a | b | c\n--- | --- | ---\nfoo | bar"), true);
console.log(
  "3 upgrade paths and reversible edit backup, changed buffer, note rename, path reuse and CRLF passed",
);
