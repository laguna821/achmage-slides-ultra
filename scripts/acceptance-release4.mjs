// Verify the published contract from a clean checkout or a downloaded release.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, readdirSync } from "node:fs";
import { resolve } from "node:path";

const v7=process.argv[2]==="--v7";
const v6=process.argv[2]==="--v6";
const v5=process.argv[2]==="--v5";
const directory = process.argv[v7||v6||v5?3:2];
const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const sha = (data) => createHash("sha256").update(data).digest("hex");
const files = ["main.js", "manifest.json", "styles.css"];
if (directory) assert.deepEqual(readdirSync(directory).sort(), files);
const meta = JSON.parse(read("manifest.json"));
const lock = JSON.parse(read("package-lock.json"));
assert.equal(meta.id, "achmage-slides-ultra");
assert.match(meta.version, v7 ? /^7\.\d+\.\d+$/ : v6 ? /^6\.\d+\.\d+$/ : v5 ? /^5\.\d+\.\d+$/ : /^4\.\d+\.\d+$/);
assert.equal(meta.isDesktopOnly, !v7);
assert.equal(JSON.parse(read("versions.json"))[meta.version], meta.minAppVersion);
for (const pkg of [JSON.parse(read("package.json")), lock, lock.packages[""]])
  assert.equal(pkg.version, meta.version);
const notes = read("docs/release/" + meta.version + ".md");
for (const language of ["English", "한국어"]) assert.ok(notes.includes("## " + language + "\n"));
const notices = read("docs/linguistic-notices.md");
for (const path of ["src/v4/linguistic/engines.js", "src/v4/languageData.ts"])
  assert.ok(notices.includes(sha(read(path))), "Review the source digest in the notice for " + path);
const sizes = {};
const hashes = {};
const bytes = (n) => n.toLocaleString("en-US");
for (const file of files) {
  const expected = Buffer.from(read(file));
  const received = directory ? readFileSync(resolve(directory, file)) : expected;
  assert.ok(received.equals(expected), file + " differs from the LF release build");
  const digest = sha(received);
  sizes[file] = received.length;
  hashes[file] = digest;
  const row = notes.split("\n").find((line) => line.startsWith("| `" + file + "` |"));
  assert.ok(row?.includes(digest) && row.includes(bytes(received.length)), "Release notes disagree for " + file);
  assert.ok(!/(?:[a-z]:[\\/]+Users[\\/]|\/Users\/[^/]+\/|file:\/\/\/|sourceMappingURL=)/i.test(received.toString()), "Local path or source map in " + file);
}
if (v7) assert.ok(sizes["main.js"] < 10_000_000, "Exceeded editor size limit");
const installed = Object.values(sizes).reduce((a, b) => a + b, 0);
assert.ok(files.every(name => sizes[name] > 0));
assert.ok(notes.includes(bytes(installed)));
console.log(JSON.stringify({ version: meta.version, sizes, hashes, installed }, null, 2));
