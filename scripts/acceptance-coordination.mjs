import assert from "node:assert/strict";
import { build } from "esbuild";
const bundle = await build({
  stdin: {
    contents: `export {relations} from './src/v4/evidence';export {parseNote} from "./src/v2/source";export {representation} from "./src/v3/representation";export {DEFAULT_SETTINGS} from "./src/settingsDefaults";`,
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

const { relations, parseNote, representation, DEFAULT_SETTINGS } = await import(
  "data:text/javascript;base64," +
    Buffer.from(bundle.outputFiles[0].contents).toString("base64")
);
const documents = async (md) =>
  (await parseNote(md, {}, DEFAULT_SETTINGS)).flatMap((g) => g.blocks);
const checked = async (md) =>
  (await documents(md))
    .flatMap((b) => b.semantics?.relations ?? [])
    .filter((f) => f.status === "confirmed");

const accepted = [
  [
    "도서 수는 산들 42권, 소리 71권, 여울 27권이다.",
    "comparison",
    ["산들", "소리", "여울"],
    ["42권", "71권", "27권"],
  ],
  [
    "The reserves reached 15 kg for Hawthorn, 9 kg for Linden, and 22 kg for Maple.",
    "comparison",
    ["Hawthorn", "Linden", "Maple"],
    ["15 kg", "9 kg", "22 kg"],
  ],
  [
    "Levels: ash at 1.4 m, spruce at 0.8 m, and elm at 2.6 m.",
    "comparison",
    ["ash", "spruce", "elm"],
    ["1.4 m", "0.8 m", "2.6 m"],
  ],
  [
    "등록은 2033년 8월 7일, 배정은 2033년 8월 9일, 발권은 2033년 8월 15일에 진행했다.",
    "time",
    ["등록", "배정", "발권"],
    ["2033년 8월 7일", "2033년 8월 9일", "2033년 8월 15일"],
  ],
  [
    "We saw thaw on 2024-01-05, bloom on 2024-03-07, and harvest on 2024-09-02.",
    "time",
    ["thaw", "bloom", "harvest"],
    ["2024-01-05", "2024-03-07", "2024-09-02"],
  ],
  [
    "The board consists of Wood, Cloth, and Brass.",
    "hierarchy",
    ["The board", "Wood", "Cloth", "Brass"],
  ],
  [
    "기본 분류는 채색, 명암, 비율로 구성된다.",
    "hierarchy",
    ["기본 분류", "채색", "명암", "비율"],
  ],
  [
    "순서는 혼합, 숙성, 성형, 건조 순이다.",
    "sequence",
    ["혼합", "숙성", "성형", "건조"],
  ],
  [
    "The route starts with the pier, continues with the inlet, and ends with the falls.",
    "sequence",
    ["the pier", "the inlet", "the falls"],
  ],
];
const blocked = [
  "The reserves would reach 15 kg for Elm, 9 kg for Oak, and 22 kg for Fir.",
  "The reserves reached 15 kg for Elm, 9 km for Oak, and 22 kg for Fir.",
  "The reserves reached 15 kg for Elm, 9 kg for Elm, and 22 kg for Fir.",
  "The board consists of Wood or Cloth, depending on the month.",
  "The board consists of Wood, Cloth, or Brass.",
  "산들 42권, 소리 71권, 여울 27권이라고 가정한다.",
  "We saw thaw on 2024-01-05, bloom on 2024-02-31, and harvest on 2024-09-02.",
  "명단에 적은 단어는 혼합, 숙성, 성형, 건조다.",
  "Entry 6 kg, exit 13 kg, total 19 kg.",
  "The route starts with the pier, continues with the inlet, and ends with the falls?",
];
let failures = 0;
for (const [md, kind, labels, values] of accepted) {
  const matches = await checked(md);
  if (
    !matches.some(
      (f) =>
        f.kind === kind &&
        JSON.stringify([f.labels, f.observations]) ===
          JSON.stringify([labels, values]),
    )
  ) {
    console.log(
      md,
      matches.map((f) => [f.labels, f.observations]),
    );
    failures++;
  }
}
for (const md of blocked) {
  const x = await checked(md);
  if (x.length) {
    console.log(
      "unexpected",
      md,
      x.map((f) => f.labels),
    );
    failures++;
  }
}
console.log({
  positives: accepted.length,
  negatives: blocked.length,
  failures,
});
assert.equal(failures, 0);
