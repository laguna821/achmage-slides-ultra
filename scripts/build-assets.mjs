import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import {
  brotliCompressSync, brotliDecompressSync, constants, gunzipSync,
} from "node:zlib";

const start = "/* ASU visuals:begin */";
const end = "/* ASU visuals:end */";
const read = (file) => readFileSync(file, "utf8").replaceAll("\r\n", "\n");
// Plain data only. Keep both offline assets below 5,000,000 bytes, even
// when the sync service interprets MB as decimal. Split at a byte boundary.
const koreanPrefixLength = 699920;
function koreanPrefix() {
  const text = read("src/v4/languageData.ts");
  const ko = text.match(/^  ko: "([A-Za-z0-9+/=]+)",$/m);
  assert.ok(ko, "Missing Korean dictionary");
  return gunzipSync(Buffer.from(ko[1], "base64")).subarray(0, koreanPrefixLength);
}

// Keep hand-authored styles outside this block. Its digest travels in main.js,
// so a partial installation cannot silently change pagination or video fonts.
export function presentationStyles() {
  const current = read("styles.css");
  const before = current.indexOf(start);
  const after = current.indexOf(end);
  assert.ok((before === -1 && after === -1) ||
    (before >= 0 && after > before && before === current.lastIndexOf(start) &&
      after === current.lastIndexOf(end)), "Malformed ASU visual rules");
  const fonts = [
    ["Pretendard Variable", 900, "src/assets/PretendardVariable-1.3.9.woff2"],
    ["JetBrains Mono", 800, "src/assets/jbmono-subset.woff2"],
    ["Google Sans Flex", 900,
      "node_modules/@fontsource-variable/google-sans-flex/files/google-sans-flex-latin-wght-normal.woff2"],
  ];
  // Keep an explicit, labelled resource block in the installed stylesheet.
  // No large inherited CSS variables, external URLs or extra install files.
  const rules = [];
  const rows = [start, "/* ASU offline data. WOFF2 fonts (OFL 1.1), WebP scenes and the start of the Korean lexicon. */"];
  const asset = (mime, bytes) => {
    const encoded = dictionary(bytes).replaceAll("*/", "* /");
    rows.push("/* " + mime + " " + encoded + " */");
    return "__asu_" + (rows.length - 3) + "__";
  };
  for (const [name, max, file] of fonts) {
    const url = asset("font/woff2", readFileSync(file));
    rules.push(`@font-face{font-family:"${name}";font-style:normal;font-weight:100 ${max};font-display:block;src:url("${url}") format("woff2")}`);
  }
  for (const key of ["signature", "hallym", "spectrum", "bloom", "mono", "oxide", "mono-dark", "oxide-dark"]) {
    const url = asset("image/webp", readFileSync(`src/assets/scenes/${key}.webp`));
    const selector=key.endsWith("-dark") ? '.achmage-settings-tab .asu-preset[data-tone="dark"][data-theme="'+key.slice(0,-5)+'"]' : '.achmage-settings-tab .asu-preset[data-theme="'+key+'"]';
    rules.push(`${selector} .asu-plate{background-image:url("${url}")}`);
  }
  asset("ko-prefix", koreanPrefix());
  const block = rows.join("\n") + "\n";
  const css = before < 0 ? current.trimEnd() + "\n\n" + block + end + "\n"
    : current.slice(0, before) + block + current.slice(after);
  return { css, template: rules.join("\n"), sha256: createHash("sha256").update(block).digest("hex") };
}

function brotli(bytes) {
  const packed = brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } });
  assert.ok(brotliDecompressSync(packed).equals(bytes), "Model round trip failed");
  return packed.toString("base64");
}

// Model data only. Store 13-bit groups as pairs of printable ASCII digits.
// The length prefix distinguishes the final pad bits. No JavaScript, Wasm or
// other executable input can use this codec.
function dictionary(bytes) {
  const chars = Array.from({ length: 94 }, (_, i) => String.fromCharCode(i + 33))
    .filter((c) => !['"', "'", "\\"].includes(c));
  const result = [];
  let value = 0, bits = 0;
  for (const b of bytes) {
    value |= b << bits;
    bits += 8;
    if (bits >= 13) {
      result.push(chars[(value & 8191) % 91], chars[Math.floor((value & 8191) / 91)]);
      bits -= 13;
      value >>>= 13;
    }
  }
  if (bits) result.push(chars[value % 91], chars[Math.floor(value / 91)]);
  return "dict91:" + bytes.length + ":" + result.join("");
}

// wink stores four uint32 fields per record in Base64. Transpose bytes so
// Brotli sees adjacent values of the same significance. All 7 JSON objects
// and the original lexicon order survive the round trip.
function englishBytes(source, words) {
  const model = JSON.parse(source);
  model.wordNet = words;
  const core = model["eng-core-web-model.json"];
  const lex = Buffer.from(core.lexicon, "base64");
  assert.equal(lex.length % 16, 0);
  const data = Buffer.alloc(4 + lex.length);
  data.writeUInt32LE(lex.length);
  let position = 4;
  for (let i = 0; i < 16; i++)
    for (let j = i; j < lex.length; j += 16) data[position++] = lex[j];
  core.lexicon = "";
  return Buffer.concat([data, Buffer.from(JSON.stringify(model))]);
}

// Only the three WordNet lookup tables in the hash-pinned dependency. Accept
// literal declarations and assignments, never evaluate or encode executable JS.
function packWordTables(source) {
  const digests = {
    adjective: "28b489111156d1cda81f3bb1f70dc1e7b1441d8a3593cf249b1c0fc81b9f54f7",
    noun: "733f21cedabd0dee13d2150433d4ce96f72374b3bee1d7e82d7b071e6652c0ea",
    verb: "aecfbee80793bfadc33c216944f4ce18082b29f9ad6ccc83b6779e379b69ea82",
  };
  const words = {};
  const contents = source.replace(
    /(wn-(adjective|verb|noun)-exceptions\.js"\(exports, module\) \{)([\s\S]*?)module.exports = exceptions;/g,
    (_, heading, kind, declarations) => {
      const symbols = new Map(), entries = Object.create(null);
      const rest = declarations.replace(/var exceptions = \/\* @__PURE__ \*\/ Object\.create\(null\);\s*/, "")
        .replace(/var ([\w$]+) = "([^"\\]*)";\s*/g, (_, key, value) => {
          symbols.set(key, value);
          return "";
        })
        .replace(/exceptions\.([\w$]+) = ([\w$]+)[,;]\s*/g, (_, key, ref) => {
          assert.ok(symbols.has(ref));
          entries[key] = symbols.get(ref);
          return "";
        });
      assert.equal(rest.trim(), "");
      const json = Buffer.from(JSON.stringify(entries));
      assert.equal(createHash("sha256").update(json).digest("hex"), digests[kind]);
      words[kind] = entries;
      return heading + ' module.exports = Object.assign(Object.create(null), englishModels.wordNet.' + kind + ');';
    });
  assert.deepEqual(Object.keys(words), Object.keys(digests));
  return { words, contents };
}

// Only JSON literals enter this codec. Compress each export independently
// so esbuild can still discard tables unused by the plugin.
const tableImport = 'import { unpackTable as decodeAssetTable } from "./src/assets/desktop.ts";\n';
function tableLiteral(json) {
  const value = JSON.parse(json);
  assert.ok(value && typeof value === "object");
  const bytes = Buffer.from(JSON.stringify(value));
  const encoded = dictionary(Buffer.from(brotli(bytes), "base64")).replace("dict91:", "table91:");
  return "/* @__PURE__ */ decodeAssetTable(" + JSON.stringify(encoded) + ")";
}

export function desktopAssets({ sha256, template }) {
  return {
    name: "offline-desktop-assets",
    setup(build) {
      build.initialOptions.define = {
        ...build.initialOptions.define,
        ASU_VISUALS_SHA256: JSON.stringify(sha256),
        ASU_VISUALS_TEMPLATE: JSON.stringify(template),
      };
      build.onResolve({ filter: /\/assets\/(?:visuals|offline)$/ }, ({ path }) => ({
        path: resolve(path.endsWith("/visuals") ? "src/assets/runtime.ts" : "src/assets/desktop.ts"),
      }));
      build.onLoad({ filter: /[\\/]v3[\\/](?:selectionIndex|geodata)\.ts$/ }, ({ path }) => {
        const text = read(path);
        const declarations = [...text.matchAll(/^export const (\w+)(?:: [^\n]+?)?\s*=\s*([\s\S]*?)(?:;\n|(?=\n?(?![\s\S])))/gm)];
        const names = path.endsWith("geodata.ts") ? ["maps"] :
          ["alternatives", "chartTypes", "rules", "dictionary", "structureGuide", "explicitTypes", "recipes", "factSources"];
        assert.deepEqual(declarations.map((match) => match[1]), names);
        const license = text.slice(0, text.indexOf("*/") + 2);
        const exports = declarations.map(([, name, json]) =>
          "export const " + name + " = " + tableLiteral(json) + ";");
        return { contents: license + "\n" + tableImport + exports.join("\n"), resolveDir: resolve(".") };
      });
      build.onLoad({ filter: /[\\/]katex[\\/]dist[\\/]katex\.mjs$/ }, ({ path }) => {
        // The pinned KaTeX build has one generated JSON metrics object.
        // Leave the renderer, symbol definitions and every function intact.
        const text = read(path);
        const match = /^var fontMetricsData = (\{[\s\S]*?^\});$/m.exec(text);
        assert.ok(match && match.index === text.lastIndexOf("var fontMetricsData = "), "Unexpected font metrics");
        const contents = tableImport + text.slice(0, match.index) +
          "var fontMetricsData = " + tableLiteral(match[1]) + ";" + text.slice(match.index + match[0].length);
        return { contents, resolveDir: resolve(".") };
      });
      const words = packWordTables(read("build/linguistic/engines.js"));
      build.onLoad({ filter: /[\\/]build[\\/]linguistic[\\/]engines\.js$/ }, () => ({
        contents: words.contents,
      }));
      build.onLoad({ filter: /[\\/]v4[\\/]languageData\.ts$/ }, ({ path }) => {
        const rows = [...read(path).matchAll(/^  (wasm|ko|en): "([A-Za-z0-9+/=]+)",$/gm)];
        assert.deepEqual(rows.map((m) => m[1]), ["wasm", "ko", "en"]);
        const models = {};
        for (const [, id, encoded] of rows) {
          const bytes = gunzipSync(Buffer.from(encoded, "base64"));
          models[id] = id === "ko" ? dictionary(bytes.subarray(koreanPrefixLength)) : id === "en"
            ? dictionary(Buffer.from(brotli(englishBytes(bytes, words.words)), "base64")) : brotli(bytes);
        }
        return { contents: "export const languageData = " + JSON.stringify(models) };
      });
      build.onLoad({ filter: /[\\/]v4[\\/]roleData\.ts$/ }, ({ path }) => {
        const role = read(path).match(/^export const ROLE_DATA="([A-Za-z0-9+/=]+)";$/m);
        assert.ok(role, "Missing role weights");
        const packed = brotli(Buffer.from(role[1], "base64"));
        return { contents: "export const ROLE_DATA = " + JSON.stringify(packed) };
      });
    },
  };
}
