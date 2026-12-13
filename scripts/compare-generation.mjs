// Package only the pinned public fictional example, never a caller-provided note.
// Run from the project root after acceptance-representation with an existing gallery dist.
import { resolve, join } from "node:path";
import { mkdirSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
const read = (path) => readFileSync(path, "utf8");
const hash = (v) => createHash("sha256").update(v).digest("hex");
const site = resolve(process.argv[2] || "build/r43/preview");
const to = join(site, "review"),
  base = "build/r43/before/",
  after = "build/r43/current/";
const md = read("examples/haeon-2032.md");
assert.equal(
  hash(readFileSync(base + "main.js")),
  "132aa9b9f0ae8edcf4d022df665f49d32bba479bb36d31b025ab93a7bf2cd9a3",
);
assert.equal(read(base + "haeon-2032.md"), md);
assert.equal(
  hash(md.replace(/\r\n/g, "\n")),
  "ee1eeece3a01656f1e3661c12fa569d3617f481fdba0e627634a222ca5119502",
);
const audit = JSON.parse(read(after + "audit.json"));
assert.equal(audit.results.length, 12);
mkdirSync(join(to, "assets"), { recursive: true });
function asset(content, ext) {
  const name = hash(content).slice(0, 20) + "." + ext;
  writeFileSync(join(to, "assets", name), content);
  return "/review/assets/" + name;
}
const safe = (text) => {
  if (
    /(?:[a-z]:[\\/]+Users|file:[/\\]|AppData[\\/]|KIAT|\.obsidian[\\/]|Human[- ]?Vault|Dropbox[\\/])/i.test(
      text,
    )
  )
    throw Error("not a synthetic report");
};
function pack(input, out) {
  const html = read(input);
  const pages = [
    ...html.matchAll(
      /<div class="slide" data-title="([^"]*)"[^>]*><section [^>]*data-section="(\d+)"/g,
    ),
  ].map((m) => ({ title: m[1], section: +m[2] }));
  assert.ok(pages.length >= 50 && pages[0].title === "해온권 2032");
  assert.equal(new Set(pages.map((p) => p.section)).size, 35);
  const style = html
    .match(/<style>([\s\S]*?)<\/style>/)[1]
    .replace(
      /data:(font\/woff2|image\/webp);base64,([A-Za-z0-9+/=]+)/g,
      (_, mime, data) => asset(Buffer.from(data, "base64"), mime.split("/")[1]),
    );
  const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
  assert.equal(script.split(")(document,0,0,").length, 2);
  const js =
    "const reportParam=k=>Math.max(0,Math.min(500,parseInt(new URLSearchParams(location.search).get(k),10)||0));\n" +
    script.replace(
      ")(document,0,0,",
      ')(document,reportParam("section"),reportParam("frame"),',
    );
  const web = html
    .replace(
      /<style>[\s\S]*?<\/style>/,
      '<link rel="stylesheet" href="' + asset(style, "css") + '">',
    )
    .replace(
      /<script>[\s\S]*?<\/script>/,
      '<script src="' + asset(js, "js") + '"></script>',
    )
    .replace(
      "img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline';",
      "img-src 'self' data:; font-src 'self' data:; style-src 'self' 'unsafe-inline'; script-src 'self';",
    );
  assert.ok(web.includes("script-src 'self'"));
  [style, js, web].forEach(safe);
  writeFileSync(out, web);
  return pages;
}
const manifest = {};
for (const row of audit.results) {
  const key = row.theme + "-" + row.density;
  assert.match(
    key,
    /^(signature|hallym|spectrum|bloom)-(dense|adaptive|sparse)$/,
  );
  const old = pack(base + key + ".html", join(to, "before-" + key + ".html"));
  const current = pack(after + key + ".html", join(site, key + ".html"));
  const reports = JSON.parse(read(after + key + ".json"));
  assert.deepEqual(
    current.map((p) => p.section),
    reports.map((p) => p.section),
  );
  assert.deepEqual(
    [...new Set(current.map((p) => p.title))],
    [...new Set(old.map((p) => p.title))],
  );
  const before = old.map((p) => p.section);
  const pages = reports.map(
    ({ section, grammar, rule, proof, chosen, choices, transition }) => ({
      section,
      grammar,
      rule,
      mode: proof.mode,
      refs: proof.references.length,
      frame: chosen?.frame,
      min: chosen?.min,
      ink: chosen?.ink,
      choices,
      transition,
    }),
  );
  manifest[key] = {
    before,
    pages,
    labels: Object.fromEntries(current.map((p) => [p.section, p.title])),
    projects: row.projects,
  };
}
const summary = JSON.stringify(manifest).replaceAll("<", "\\u003c");
safe(summary);
safe(md);
writeFileSync(
  join(to, "index.html"),
  read("scripts/generation-gallery.html").replace(
    "/*REPORT_DATA*/null",
    () => summary,
  ),
);
writeFileSync(join(site, "haeon-2032.md"), md);
function inject(name, token, html) {
  const f = join(site, name);
  if (!existsSync(f)) return;
  const src = read(f);
  if (src.includes('href="/review/"')) return;
  assert.ok(src.includes(token), name);
  writeFileSync(f, src.replace(token, html + token));
}
inject(
  "index.html",
  '<a href="atlas/">도식 79종',
  '<a href="/review/">조판 전후 비교</a>',
);
inject(
  "atlas/index.html",
  '<a href="../">기존 갤러리',
  '<a href="/review/">조판 전후 비교</a>',
);
inject(
  "atlas/compare.html",
  '<a href="index.html">도식 실험실',
  '<a href="/review/">조판 전후 비교</a>',
);
console.log(
  Object.keys(manifest).length,
  "synthetic comparisons · source",
  hash(md),
);
