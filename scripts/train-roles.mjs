// Train only on CoNLL-U training partitions. Pinned UD snapshots are fetched as data.
// No sentence text, lexical labels or original treebank entries enter the product.
import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import { build } from "esbuild";
const inputs = [
  [
    "ko_kaist-ud-train.conllu",
    "https://raw.githubusercontent.com/UniversalDependencies/UD_Korean-Kaist/74e5160f7665478efca4f779560c6b6cb7e3c16f/ko_kaist-ud-train.conllu",
  ],
  [
    "ko_kaist-ud-dev.conllu",
    "https://raw.githubusercontent.com/UniversalDependencies/UD_Korean-Kaist/74e5160f7665478efca4f779560c6b6cb7e3c16f/ko_kaist-ud-dev.conllu",
  ],
  [
    "ko_kaist-ud-test.conllu",
    "https://raw.githubusercontent.com/UniversalDependencies/UD_Korean-Kaist/74e5160f7665478efca4f779560c6b6cb7e3c16f/ko_kaist-ud-test.conllu",
  ],
  [
    "ko_gsd-ud-train.conllu",
    "https://raw.githubusercontent.com/UniversalDependencies/UD_Korean-GSD/e2f8773ea4c778157621e977155c8cf9c2298fc5/ko_gsd-ud-train.conllu",
  ],
  [
    "ko_gsd-ud-dev.conllu",
    "https://raw.githubusercontent.com/UniversalDependencies/UD_Korean-GSD/e2f8773ea4c778157621e977155c8cf9c2298fc5/ko_gsd-ud-dev.conllu",
  ],
  [
    "ko_gsd-ud-test.conllu",
    "https://raw.githubusercontent.com/UniversalDependencies/UD_Korean-GSD/e2f8773ea4c778157621e977155c8cf9c2298fc5/ko_gsd-ud-test.conllu",
  ],
  [
    "en_ewt-ud-train.conllu",
    "https://raw.githubusercontent.com/UniversalDependencies/UD_English-EWT/491be069d36e378f67c29f183699eea88308ea42/en_ewt-ud-train.conllu",
  ],
  [
    "en_ewt-ud-dev.conllu",
    "https://raw.githubusercontent.com/UniversalDependencies/UD_English-EWT/491be069d36e378f67c29f183699eea88308ea42/en_ewt-ud-dev.conllu",
  ],
  [
    "en_ewt-ud-test.conllu",
    "https://raw.githubusercontent.com/UniversalDependencies/UD_English-EWT/491be069d36e378f67c29f183699eea88308ea42/en_ewt-ud-test.conllu",
  ],
];
const dir = process.argv[2] || "build/v4/p026/lab";
fs.mkdirSync(dir, { recursive: true });
const { outputFiles } = await build({
  entryPoints: ["src/v4/roles.ts"],
  bundle: true,
  format: "esm",
  write: false,
  plugins: [
    {
      name: "train",
      setup(b) {
        b.onResolve({ filter: /roleData$/ }, () => ({
          path: "data",
          namespace: "zero",
        }));
        b.onLoad({ filter: /.*/, namespace: "zero" }, () => ({
          contents: "export const ROLE_DATA=''",
        }));
      },
    },
  ],
});
const { attributes, classes } = await import(
  "data:text/javascript;base64," +
    Buffer.from(outputFiles[0].contents).toString("base64")
);
const n = classes.length;
const corpus = new Map(),
  sources = [];
for (const [file, url] of inputs) {
  const filePath = path.join(dir, file);
  if (!fs.existsSync(filePath)) {
    const response = await fetch(url);
    if (!response.ok) throw Error(file);
    fs.writeFileSync(filePath, new Uint8Array(await response.arrayBuffer()));
  }
  const data = fs.readFileSync(filePath);
  sources.push({
    file,
    url,
    sha256: createHash("sha256").update(data).digest("hex"),
  });
  const lang = file.startsWith("ko_") ? "ko" : "en";
  const rows = [];
  for (const paragraph of data.toString("utf8").split(/\r?\n\r?\n/)) {
    const words = paragraph
      .split(/\r?\n/)
      .filter((l) => /^\d+\t/.test(l))
      .map((l) => l.split("\t"));
    const tags = words.map((t) => t[3]);
    for (let i = 0; i < words.length; i++) {
      const label = words[i][7].split(":")[0];
      const role = ["nsubj", "csubj"].includes(label)
        ? 1
        : ["obj", "iobj"].includes(label)
          ? 2
          : ["root", "ccomp", "xcomp", "advcl", "conj"].includes(label) &&
              ["VERB", "ADJ", "AUX"].includes(tags[i])
            ? 3
            : ["nummod", "obl", "advmod"].includes(label)
              ? 4
              : 0;
      if (!/^(?:NOUN|PROPN|PRON|ADJ|VERB|AUX|NUM|ADV)$/.test(tags[i])) continue;
      rows.push([role, attributes(tags, i, lang)]);
    }
  }
  corpus.set(file, rows);
}
const W = new Int32Array(8192 * n),
  sum = new Float64Array(W.length),
  at = new Int32Array(W.length);
let step = 0;
function predict(weights, features) {
  const scores = [0, 0, 0, 0, 0];
  for (const p of features)
    for (let c = 0; c < n; c++) scores[c] += weights[n * p + c];
  return scores.indexOf(Math.max(...scores));
}
for (let epoch = 0; epoch < 4; epoch++)
  for (const [file, rows] of corpus) {
    if (!file.endsWith("-train.conllu")) continue;
    for (const [target, x] of rows) {
      step++;
      const y = predict(W, x);
      if (y === target) continue;
      for (const f of x)
        for (const c of [target, y]) {
          const k = n * f + c;
          sum[k] += (step - at[k]) * W[k];
          at[k] = step;
          W[k] += c === target ? 1 : -1;
        }
    }
  }
const Q = Int8Array.from(W, (v, k) =>
  Math.max(
    -127,
    Math.min(127, Math.round(((sum[k] + (step - at[k]) * v) * 4) / step)),
  ),
);
const results = [];
for (const [file, rows] of corpus) {
  if (file.endsWith("-train.conllu")) continue;
  const hist = Array(n).fill(0),
    correct = Array(n).fill(0);
  for (const [t, x] of rows) {
    hist[t]++;
    if (t === predict(Q, x)) correct[t]++;
  }
  results.push({
    file,
    observations: rows.length,
    accuracy: correct.reduce((a, b) => a + b) / rows.length,
    majority: Math.max(...hist) / rows.length,
    hist,
    correct,
  });
}
console.log(
  results.map(({ file, accuracy, majority }) => ({ file, accuracy, majority })),
);
fs.writeFileSync(
  path.join(dir, "roles.json"),
  JSON.stringify({ sources, results }, null, 2),
);
fs.writeFileSync(
  "src/v4/roleData.ts",
  '// UD KAIST, GSD and EWT treebank contributors, CC BY-SA 4.0. See docs/linguistic-notices.md.\nexport const ROLE_DATA="' +
    Buffer.from(Q).toString("base64") +
    '";\n',
);
