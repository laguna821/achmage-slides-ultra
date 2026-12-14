// Standalone vendor step. No installs, package hooks or execution of downloaded JS.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { posix } from "node:path";
import { gzipSync, gunzipSync } from "node:zlib";
import { build } from "esbuild";
import assert from "node:assert/strict";

const cache = "build/v4/p026/models";
const engines = "build/linguistic/engines.js";
const data = "src/v4/languageData.ts";
const garu = "96fb774059ec560713e0d1502509e5dcae112cb3";
const wink = "c2fa2f1554a64de12dd76421cb6199ded1b6b062";
const lite = "449d7c8e5ad157de09ff28b156d10fc9f2460d8e";
const raw = "https://raw.githubusercontent.com/ongjin/garu/" + garu + "/";
const archive = "https://codeload.github.com/winkjs/";
const sources = [
  [raw + "js/models/base.gmdl", "41fc8a67adb1606a1093f8da5203bd22381b092273aaf5b3f6c7e7ec0b5391f3"],
  [raw + "js/pkg/garu_wasm_bg.wasm", "a1fb116a6add08bb726406986918c61163e28887e0f7834aaafcc58638448d90"],
  [raw + "js/pkg/garu_wasm.js", "ee2e09ee3807977f9230c96ef13f3d8c25ff6d16058844a076afc4586fc22ef3"],
  [raw + "js/models/NOTICE.md", "47e7b38dd95fbc6cb7425cd974002e9c763ccd6497936acb82d12177852d2a5d"],
  [raw + "LICENSE", "cfc7749b96f63bd31c3c42b5c471bf756814053e847c10f3eb003417bc523d30"],
  [raw + "js/models/licenses/MeCab-AUTHORS.txt", "29804e123814efb1c983677cfc9875540a77823f201973b27999b650726586eb"],
  [raw + "js/models/licenses/MeCab-CONTRIBUTORS.txt", "104df76d435973c994733ef3bf8cae04c6b4ce6a99918369dc910420e0db122c"],
  [raw + "js/models/licenses/CC-BY-SA-2.0-KR.txt", "b88fd4669aab0163bf96249f1436ea25d6baa0b74cc138aaba89d6451112483c"],
  [archive + "wink-nlp/tar.gz/" + wink, "f1ee9c2425b201ea439a08e7e17984af56b3ef73bb096c6b25103065cf2b502a", "wink-nlp.tgz"],
  [archive + "wink-eng-lite-web-model/tar.gz/" + lite, "ad723befe8f7dcc8f738bbefb48e47dbdabb6c5d6f919fb50fc4143127d96c75", "wink-eng-lite-web-model.tgz"],
];

const sha = (bytes) => createHash("sha256").update(bytes).digest("hex");
const checked = (path, bytes, expected) =>
  assert.equal(sha(bytes), expected, "Unexpected SHA-256 for " + path);
const read = (path) => readFileSync(path, "utf8").replaceAll("\r\n", "\n");
const args = new Set(process.argv.slice(2));
for (const flag of args) assert.ok(["--download", "--write", "--verify", "--bundle"].includes(flag), flag);

const files = new Map();
const installed = args.has('--bundle') || args.has('--verify');
if (installed) {
  const glue = readFileSync('node_modules/garu-ko/pkg/garu_wasm.js');
  checked('WASM bindings', glue, sources[2][1]);
  files.set('garu_wasm.js', glue);
  checked(data, read(data), 'b52bb36562f3407521fcdbf240eee7a31234472fae6154f9f65a48c235ee24ac');
} else {
for (const [url, digest, name = posix.basename(url)] of sources) {
  const path = cache + "/" + name;
  if (args.has("--download") && !existsSync(path)) {
    const response = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(60000) });
    if (!response.ok) throw new Error("Download failed for " + name + " (" + response.status + ")");
    const bytes = Buffer.from(await response.arrayBuffer());
    checked(name, bytes, digest);
    mkdirSync(cache, { recursive: true });
    writeFileSync(path, bytes, { flag: "wx" });
  }
  if (!existsSync(path)) throw new Error("Missing " + path + ". See docs/linguistic-notices.md.");
  const bytes = readFileSync(path);
  checked(name, bytes, digest);
  files.set(name, bytes);
}
}
const file = (name) => {
  assert.ok(files.has(name), name);
  return files.get(name).toString("utf8");
};

// Only read regular files from the two verified USTAR archives in memory.
// Both GitHub archives include their source revision in the global pax header.
function addArchive(name, commit, folder) {
  const tar = gunzipSync(files.get(name + ".tgz"));
  assert.ok(tar.toString("utf8", 512, 564).includes("comment=" + commit));
  for (let at = 0; tar[at]; ) {
    const field = (offset, width) => tar.toString("utf8", at + offset, at + offset + width).split("\0")[0];
    const path = posix.join(field(345, 155), field(0, 100));
    const size = parseInt(field(124, 12), 8);
    const base = name + "-" + commit + "/";
    if (field(156, 1) === "0" && path.startsWith(base)) {
      const key = path.slice(base.length);
      if (key === "LICENSE" || key.startsWith(folder + "/")) {
        files.set(name + "/" + key, tar.subarray(at + 512, at + 512 + size));
      }
    }
    at += 512 + Math.ceil(size / 512) * 512;
  }
}
if (!installed) {
addArchive("wink-nlp", wink, "src");
addArchive("wink-eng-lite-web-model", lite, "dist");
}

// No async URL initializer in this build. The generated upstream glue references
// an untracked wasm-bindgen snippet. Supply its sole clock import locally.
const glue = file("garu_wasm.js");
const snippet = "./snippets/garu-core-507ef001dbba0ebd/inline0.js";
files.set(snippet, "export const performance_now = () => performance.now();");
files.set("garu_wasm.js", glue.slice(0, glue.indexOf("async function __wbg_load")) +
  "export function initialize(wasmModule, dictionary) {\n" +
  "  const instance = new WebAssembly.Instance(wasmModule, __wbg_get_imports());\n" +
  "  __wbg_finalize_init(instance, wasmModule);\n" +
  "  return new GaruWasm(dictionary, false);\n" +
  "}\n");

const models = Object.fromEntries([...files.keys()]
  .filter((k) => k.endsWith(".json"))
  .sort().map((k) => [posix.basename(k), JSON.parse(file(k))]));
if (!installed) assert.equal(Object.keys(models).length, 7);
// Build two self-contained factories. They have no free variables except web
// platform primitives. The English factory receives plain JSON as its argument.
async function factory(name, parameters, contents) {
  const result = await build({
    stdin: { contents, sourcefile: "entry.js" },
    bundle: true, platform: "browser", target: "es2022", charset: "utf8",
    globalName: "engine", format: "iife", legalComments: "none",
    write: false, logLevel: "error",
    plugins: [{
      name: "verified-sources",
      setup(b) {
        b.onResolve({ filter: /.*/ }, ({ importer, path }) => {
          const key = path === snippet ? snippet : posix.join(posix.dirname(importer), path);
          if (installed && !files.has(key)) {
            assert.match(key, /^(?:wink-nlp\/src|wink-eng-lite-web-model\/dist)\/[a-zA-Z0-9_./-]+$/);
            files.set(key, readFileSync('node_modules/' + key));
          }
          assert.ok(files.has(key), key);
          return { namespace: "vendor", path: key };
        });
        b.onLoad({ filter: /.*/, namespace: "vendor" }, ({ path }) => ({
          contents: path.endsWith(".json")
            ? "module.exports = englishModels[" + JSON.stringify(posix.basename(path)) + "];"
            : file(path),
        }));
      },
    }],
  });
  assert.equal(result.outputFiles.length, 1);
  const js = result.outputFiles[0].text;
  assert.doesNotMatch(js, /\b(?:fetch|eval|Function|importScripts|require)\s*\(|\bXMLHttpRequest\b/);
  return "export function " + name + "(" + parameters + ") {\n" +
    js.trimEnd().replace(/^(?=.)/gm, "  ") + "\n  return engine;\n}\n";
}
const ko = await factory("createKorean", "compiled, dictionary",
  'module.exports = require("./garu_wasm.js").initialize(compiled, dictionary);');
const en = await factory("createEnglish", "englishModels", [
  'const wink = require("./wink-nlp/src/wink-nlp.js");',
  'const model = require("./wink-eng-lite-web-model/dist/model.js");',
  'const nlp = wink(model, ["sbd","pos"]);',
  'module.exports = function(text) {',
  '  const tokens = nlp.readDoc(text).tokens();',
  '  return { values: tokens.out(), tags: tokens.out(nlp.its.pos), lemmas: tokens.out(nlp.its.lemma) };',
  '};',
].join("\n"));

const generated = ko + '\n' + en;
checked('Locked upstream factories', generated, '9d40e148d562544b43d03dc795892772ec61d082c20ee8d3c04e5a8d7520a5da');
if (installed) {
  mkdirSync(posix.dirname(engines), {recursive: true});
  if (!existsSync(engines) || read(engines) !== generated) writeFileSync(engines, generated);
  console.log('Verified language inputs and generated factories from lockfile.');
  process.exit(0);
}
const ud = read("docs/linguistic-notices.md")
  .match(/## Universal Dependencies annotations[\s\S]*?(?=\| Role input \| SHA-256 \|)/)?.[0].trim();
assert.ok(ud && ud.includes("UD_Korean-Kaist") && ud.includes("UD_Korean-GSD") &&
  ud.includes("UD_English-EWT") && ud.includes("https://creativecommons.org/licenses/by-sa/4.0/"));
const notices = [
  "Garu 0.15.8, Apache-2.0. https://github.com/ongjin/garu/tree/" + garu,
  "Changes to JS glue: offline module initialization and local performance_now. WASM and model unmodified.",
  "Provenance and dictionary licenses: " + raw + "js/models/",
  "Dictionary provenance: " + raw + "js/models/bulk-provenance.json",
  file("NOTICE.md"), file("MeCab-AUTHORS.txt"), file("MeCab-CONTRIBUTORS.txt"),
  file("LICENSE"), file("CC-BY-SA-2.0-KR.txt"),
  "winkNLP 2.4.0. https://github.com/winkjs/wink-nlp/tree/" + wink,
  file("wink-nlp/LICENSE"),
  "wink-eng-lite-web-model 1.8.1. https://github.com/winkjs/wink-eng-lite-web-model/tree/" + lite,
  file("wink-eng-lite-web-model/LICENSE"),
  ud,
].join("\n").replaceAll("\r\n", "\n").replace(/[ \t]+$/gm, "");
assert.ok(!notices.includes("*/"));
const header = "// Generated by scripts/build-language.mjs. See docs/linguistic-notices.md.\n";
const code = generated;
assert.ok(read('src/v4/linguistic/engines.js').includes('/*!\n' + notices + '\n*/\n'));
const pack = (bytes) => {
  const gzip = gzipSync(bytes, { level: 9 });
  gzip[9] = 255; // portable gzip OS marker
  assert.deepEqual(gunzipSync(gzip), bytes);
  return gzip.toString("base64");
};
const english = Buffer.from(JSON.stringify(models));
const payload = header + "export const languageData: { wasm: string; ko: string; en: string } = {\n" +
  '  wasm: "' + pack(files.get("garu_wasm_bg.wasm")) + '",\n' +
  '  ko: "' + pack(files.get("base.gmdl")) + '",\n' +
  '  en: "' + pack(english) + '",\n};\n';
console.log("English model JSON", english.length, sha(english));
for (const [path, content] of [[engines, code], [data, payload]]) {
  console.log(path, Buffer.byteLength(content), sha(content));
  if (args.has("--write")) {
    mkdirSync(posix.dirname(path), { recursive: true });
    writeFileSync(path, content);
  } else {
    checked(path, read(path), sha(content));
  }
}
