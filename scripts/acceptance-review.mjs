// Exercise the same vault transaction shipped by the command and preview.
import assert from "node:assert/strict";
import { build } from "esbuild";
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { resolve } from "node:path";

const entry = resolve("build/review401/vault-output.mjs");
await build({ entryPoints: ["src/video/vaultOutput.ts"], bundle: true, platform: "node", format: "esm", outfile: entry });
const { createVideoOutputTransaction: begin } = await import(pathToFileURL(entry).href);
const existing = new Uint8Array([41]);
const files = new Map([["demo/사본.slides.mp4", existing]]);
let writes = 0;
const vault = {
  getAbstractFileByPath: path => files.get(path),
  adapter: { exists: async path => path === "demo/사본.slides-2.mp4" || files.has(path) },
  async createBinary(path, bytes) {
    assert.ok(!files.has(path));
    writes++;
    files.set(path, new Uint8Array(bytes));
    return { path, stat: { size: bytes.byteLength } };
  },
};
const note = "demo/사본.md";
for (const path of ["../note.md", "/note.md", "C:/note.md", "n/../../note.md", "x.png", "a\\n.md"]) {
  assert.throws(() => begin(vault, path));
}
const movie = begin(vault, note);
await assert.rejects(movie.commit(), /empty/);
await assert.rejects(movie.writeAt(existing, -1), /range/);
const source = new Uint8Array(1024 * 1024 + 17).fill(0xa5);
await movie.writeAt(source, 0);
const patch = Uint8Array.from([1, 2, 3, 4]), offset = 1024 * 1024 - 2;
const previous = await movie.captureContentSeal();
await movie.writeAt(patch, offset);
source.set(patch, offset);
patch.fill(0);
assert.deepEqual(await movie.readRange(offset, offset+4), source.slice(offset, offset+4));
await assert.rejects(movie.readRange(1, source.length+1));
await assert.rejects(movie.sealVerifiedContent(previous), /changed/);
await assert.rejects(movie.commit(), /Validate/);
await assert.rejects(movie.captureContentSeal(AbortSignal.abort()), { name: "AbortError" });
await movie.sealVerifiedContent(await movie.captureContentSeal());
await assert.rejects(movie.writeAt(existing, 0), /verified/);
assert.equal(writes, 0);
const path = await movie.commit();
assert.equal(path, "demo/사본.slides-3.mp4");
assert.deepEqual(files.get(path), source);
assert.deepEqual(files.get("demo/사본.slides.mp4"), Uint8Array.of(41));
await assert.rejects(movie.commit(), /closed/);
await movie.cleanup();
const canceled = begin(vault, note);
await canceled.writeAt(existing, 0);
await canceled.cleanup();
await assert.rejects(canceled.commit(), /closed/);
const collision = begin({ ...vault, createBinary: async name => {
  writes++;
  files.set(name, existing);
  throw Error("concurrent creation");
} }, note);
await collision.writeAt(existing, 0);
await collision.sealVerifiedContent(await collision.captureContentSeal());
await assert.rejects(collision.commit(), /concurrent/);
await collision.cleanup();
assert.equal(files.get("demo/사본.slides-4.mp4"), existing);
assert.equal(writes, 2);

const read = file => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
const main = read("main.js");
assert.ok(Buffer.byteLength(main) < 5_000_000);
assert.doesNotMatch(main, /require\(["'](?:node:)?fs(?:\/promises)?["']\)/);
assert.doesNotMatch(read("styles.css"), /:has\(/);
assert.match(read("src/settings.ts"), /getSettingDefinitions\(/);
assert.match(main, /Garu 0\.15\.8/);
assert.match(main, /wink-eng-lite-web-model/);
console.log("Community review checks passed, including vault writes and the 5 MB budget.");
