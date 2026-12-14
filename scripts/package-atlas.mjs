// Run after the complete four-theme inspection and recording pass.
import {
  readFileSync,
  writeFileSync,
  copyFileSync,
  mkdirSync,
  statSync,
  existsSync,
} from "node:fs";
import { join, resolve } from "node:path";
import assert from "node:assert/strict";
const root = resolve("build/atlas"),
  dist = join(root, "atlas"),
  site = resolve(process.argv[2] || "build/atlas/site"),
  output = join(site, "atlas");
assert.notEqual(dist, output);
const data = JSON.parse(readFileSync(join(dist, "catalog.json"), "utf8"));
const approved = JSON.parse(readFileSync(join(root, "audit.json"), "utf8"));
assert.equal(approved.errors.length + approved.requests.length, 0);
const brands = ["signature", "hallym", "spectrum", "bloom"];
assert.deepEqual(
  ["pele", "ztd", "board"].map(
    (x) => data.filter((o) => o.provider === x).length,
  ),
  [32, 47, 12],
);
assert.equal(new Set(data.map((o) => o.key)).size, 91);
assert.equal(approved.results.length, 364);
const files = new Set();
const inspect = (text, file) => {
  if (
    /KIAT|[A-Z]:[\\/]+Users[\\/]|file:\/\/|[\w.-]+@(?:gmail|naver|daum)\.|회의록|V\d{5}Q\b/.test(
      text,
    )
  )
    throw Error("review required " + file);
};
for (const o of data) {
  assert.match(o.key, /^[A-Za-z0-9-]+$/);
  for (const theme of brands) {
    const f = o.key + "-" + theme + ".html",
      text = readFileSync(join(dist, f), "utf8");
    assert.ok(
      approved.results.some((a) => a.key === o.key && a.brand === theme),
    );
    inspect(text, f);
    files.add(f);
    for (const asset of text.match(/player-[a-f0-9]{14}\.(?:js|css)/g) || [])
      files.add(asset);
    if (theme === "spectrum" && o.provider === "board") {
      const cards = (text.match(/class="item"/g) || []).length;
      const charts = (text.match(/data-viz="ztd:/g) || []).length;
      const diagrams = (text.match(/data-viz="pele:/g) || []).length;
      o.caption = [
        cards && "카드 " + cards,
        charts && "차트 " + charts,
        diagrams && "도식 " + diagrams,
        "원표",
      ]
        .filter(Boolean)
        .join(" · ");
    }
  }
  if (o.provider !== "board") files.add(o.key + ".mp4");
}
const catalog = JSON.stringify(data).replaceAll("<", "\\u003c");
inspect(catalog, "catalog");
for (const f of files) {
  const file = join(dist, f);
  const size = statSync(file).size;
  if (!size || size > 24000000) throw Error("file bounds " + f + " " + size);
  if (/\.(?:js|css)$/.test(f)) inspect(readFileSync(file, "utf8"), f);
}
const reports = [],
  sizes = {};
for (const theme of brands)
  for (const density of ["adaptive", "dense", "sparse"]) {
    const f = theme + "-" + density + ".html",
      raw = readFileSync(join("build/v3", f), "utf8");
    inspect(raw, f);
    assert.ok(raw.includes("해온"));
    const count = (raw.match(/class="sheet /g) || []).length;
    assert.ok(count > 0);
    if (sizes[density]) assert.equal(count, sizes[density]);
    sizes[density] = count;
    assert.ok(raw.includes(")(document,0,0,"));
    // Only section numbers from the synthetic comparison are permitted as start points.
    const nav = raw.replace(
      ")(document,0,0,",
      ")(document,([6,7,9,10,14].find(i=>String(i)===new URLSearchParams(location.search).get('section'))||0),0,",
    );
    reports.push({ f, nav });
  }
mkdirSync(output, { recursive: true });
for (const f of files) copyFileSync(join(dist, f), join(output, f));
for (const { f, nav } of reports) writeFileSync(join(site, f), nav);
writeFileSync(
  join(output, "compare.html"),
  readFileSync("scripts/atlas-compare.html", "utf8").replace(
    "__SIZES__",
    JSON.stringify(sizes),
  ),
);
copyFileSync("scripts/atlas-gallery.html", join(output, "index.html"));
copyFileSync("scripts/atlas-gallery.js", join(output, "gallery.js"));
writeFileSync(
  join(output, "catalog.js"),
  "const atlasCatalog=" + catalog + ";\n",
);
const home = join(site, "index.html");
if (existsSync(home)) {
  let text = readFileSync(home, "utf8");
  if (!text.includes('href="atlas/"')) {
    assert.ok(text.includes('<a href="#report">테마와 밀도</a>'));
    text = text
      .replace(
        '<a href="#report">테마와 밀도</a>',
        '<a href="atlas/">도식 79종</a><a href="#report">테마와 밀도</a>',
      )
      .replace(
        "</p></header>",
        '</p><div class="row" style="margin-top:18px"><a href="atlas/" class="pill primary">도식 실험실 · 79종</a><a href="atlas/#board-panel-3" class="link">고밀도 복합 조판 12개</a></div></header>',
      );
  }
  text = text
    .replace(
      /(혼합형<strong>)\d+장/,
      (_, prefix) => prefix + sizes.adaptive + "장",
    )
    .replace(/혼합형 \d+장 열기/, "혼합형 " + sizes.adaptive + "장 열기")
    .replace("81장 전체 영상", "이전 빌드 81장 전체 영상")
    .replaceAll("이전 빌드 이전 빌드", "이전 빌드");
  if (!text.includes("atlas/compare.html"))
    text = text.replace(
      "고밀도 복합 조판 12개</a>",
      '고밀도 복합 조판 12개</a><a class="link" href="atlas/compare.html">원문별 밀도 비교</a>',
    );
  writeFileSync(home, text);
}
console.log({
  publishedFiles: files.size + 4,
  reports: reports.length,
  clips: [...files].filter((x) => x.endsWith(".mp4")).length,
  boards: data.filter((x) => x.provider === "board").map((x) => x.caption),
});
