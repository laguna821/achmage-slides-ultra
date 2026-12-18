import { installBrowserStyles } from "./browser-styles.mjs";
import { createHash } from "node:crypto";
import { build } from "esbuild";
import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  writeFileSync,
  readdirSync,
} from "node:fs";

const bundle = await build({
  stdin: {
    contents: `import { compose } from './src/v2/render';
    import {diagramFrom} from "./src/v2/atlas"; import {relations} from "./src/v4/evidence"; Object.assign(window,{diagramFrom,relations});
    import {DEFAULT_SETTINGS as defaults} from "./src/settingsDefaults";
    import { clearLayoutCache } from './src/v2/cache';
    import {parseNote} from './src/v2/source';
    import {echoed,representation,documentEvidence} from './src/v3/representation';import {settle} from './src/v3/fit'; Object.assign(window,{echoed,representation,documentEvidence,settle,parseNote,defaults,compose,clearLayoutCache});`,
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
  target: "es2022",
  minify: true,
});
const executablePath = [
  process.env.ACHMAGE_BROWSER,
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((x) => x && existsSync(x));
const browser = await chromium.launch({ executablePath, headless: true });

const errors = [],
  requests = [];
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
page.on("pageerror", (e) => errors.push(e.message));
await page.route("https://local.invalid/", (r) =>
  r.fulfill({
    contentType: "text/html",
    body: "<!doctype html><html><body></body></html>",
  }),
);
await page.goto("https://local.invalid/");
await page.evaluate(() => {
  Object.defineProperty(Document.prototype, "win", {
    get() {
      return this.defaultView;
    },
  });
  window.activeDocument = document;
  window.createEl = (tag) => document.createElement(tag);
  window.sleep = (ms) => new Promise((r) => setTimeout(r, ms));
});
await page.route(/^https?:/, (route) => {
  requests.push(route.request().url());
  return route.abort();
});
await installBrowserStyles(page);
await page.addScriptTag({ content: bundle.outputFiles[0].text });

const set = process.argv[2] || "dev";
// An independent author fixes a new set and its expected operands before
// the candidate is frozen. Never mix those manuscripts with the known suite.
const seal = process.env.ACHMAGE_HOLDOUT_SHA256;
assert.ok((seal ? ["primary", "reserve"] : ["dev", "blind"]).includes(set));
const parent = (seal ? "build/v4/holdout/" : "examples/v4/") + set,
  dir = "build/v4/audit/" + set;
let topology;
if (seal) {
  const digest = (path) =>
    createHash("sha256").update(readFileSync(path)).digest("hex");
  const inventory = "build/v4/holdout/manifest.json";
  assert.equal(digest(inventory), seal);
  const { files } = JSON.parse(readFileSync(inventory, "utf8"));
  const actual = readdirSync(parent)
    .filter((x) => /\.md$|^truth\.json$/u.test(x))
    .sort();
  const required = Object.keys(files)
    .filter((k) => k.startsWith(set + "/"))
    .map((k) => k.slice(set.length + 1))
    .sort();
  assert.deepEqual(actual, required);
  for (const name of actual)
    assert.equal(digest(parent + "/" + name), files[set + "/" + name]);
  const edges = "build/v4/holdout/edges.json";
  assert.equal(digest(edges), process.env.ACHMAGE_EDGES_SHA256);
  topology = JSON.parse(readFileSync(edges, "utf8")).filter(
    (t) => t.set === set,
  );
}
const truth = JSON.parse(readFileSync(parent + "/truth.json", "utf8"));
if (seal) {
  assert.ok(truth.length && truth.some((t) => t.positive));
  assert.deepEqual(
    [...new Set(truth.map((t) => t.file))].sort(),
    readdirSync(parent)
      .filter((n) => n.endsWith(".md"))
      .sort(),
  );
  assert.equal(topology.length, truth.filter((t) => t.positive).length);
  for (const item of truth.filter((t) => t.positive)) {
    const keys = topology.filter(
      (r) =>
        r.file === item.file && r.quote === item.quote && r.kind === item.kind,
    );
    assert.equal(keys.length, 1);
    item.edges = keys[0].edges;
    assert.ok(
      item.edges.length &&
        item.edges.every(
          (row) =>
            row.length === 2 && row.every((v) => v && item.quote.includes(v)),
        ),
    );
  }
  for (const item of truth.filter((t) => t.positive))
    assert.ok(
      Array.isArray(item.expected) &&
        item.expected.length &&
        item.expected.every((v) => typeof v === "string" && v.trim()),
    );
}
const policies = (process.argv[3] || "adaptive,dense").split(",");
mkdirSync(dir, { recursive: true });
const all = [];
try {
  for (const file of readdirSync(parent)
    .filter((x) => x.endsWith(".md"))
    .sort()) {
    const md = readFileSync(parent + "/" + file, "utf8").replaceAll(
      "\r\n",
      "\n",
    );
    for (const density of policies) for (const mode of ["baseline", "combined"]) {
      const rows = truth.filter((t) => t.file === file);
      if (seal) {
        assert.ok(rows.length);
        for (const t of rows) {
          assert.ok(t.quote && md.includes(t.quote));
          assert.equal(md.indexOf(t.quote), md.lastIndexOf(t.quote));
        }
      }
      const audit = await page.evaluate(
        async ({ md, density, mode, rows, repeat }) => {
          const settings = { ...defaults, semanticSelection:mode, density, cacheLayouts: false };
          const src = await parseNote(md, {}, settings);
          const clean = (text) => text.replace(/[\s\u00a0\u200b]/gu, "");
          const expected = src.flatMap((g) =>
            g.blocks
              .filter((b) => b.kind === "table")
              .flatMap((b) =>
                b.rows.map((r) =>
                  r.map((x) =>
                    new DOMParser()
                      .parseFromString(x, "text/html")
                      .body.textContent.trim(),
                  ),
                ),
              ),
          );
          const at = performance.now();
          const deck = await compose(md, {}, settings, {}, { editable: true });
          const ms = Math.round(performance.now() - at);
          const hashes = [];
          if (repeat) {
            const hash = async (data) =>
              Array.from(
                new Uint8Array(
                  await crypto.subtle.digest(
                    "SHA-256",
                    new TextEncoder().encode(data),
                  ),
                ),
                (v) => v.toString(16).padStart(2, "0"),
              ).join("");
            const digest = async (d) => hash(JSON.stringify([d.html, d.plans]));
            hashes.push(await digest(deck));
            const vault = { getName: () => "comparison", getFiles: () => [] };
            const options = { sourcePath: "reference.md", editable: true };
            // Independent builds, a cache fill and a hit must give the same slide bytes.
            const input = { ...settings, cacheLayouts: true };
            await clearLayoutCache(vault);
            for (let i = 1; i < 10; i++) {
              const candidate = await compose(
                md,
                vault,
                i >= 8 ? input : settings,
                {},
                options,
              );
              if (i === 9 && candidate.layoutStats.storage !== "hit")
                throw Error("No cache reuse in determinism check");
              hashes.push(await digest(candidate));
            }
          }
          const parsed = new DOMParser().parseFromString(
            deck.html,
            "text/html",
          );
          const surface = document.createElement("iframe");
          surface.style.cssText =
            "position:fixed;top:0;left:-4000px;width:1920px;height:1080px;border:0";
          document.body.appendChild(surface);
          const doc = surface.contentDocument;
          doc.head.append(
            ...Array.from(parsed.querySelectorAll("style"), (x) =>
              doc.importNode(x, true),
            ),
          );
          doc.body.append(
            ...Array.from(parsed.querySelectorAll("section.sheet"), (x) =>
              doc.importNode(x, true),
            ),
          );
          doc.body.offsetHeight;
          await doc.fonts.ready;
          const sheets = [...doc.querySelectorAll("section.sheet")];
          const collapsed = [];
          const tables = sheets.flatMap((s) =>
            [...s.querySelectorAll("tbody tr[data-row]")].map((r) =>
              [...r.cells].map((x) => x.textContent.trim()),
            ),
          );
          const evidence = src.flatMap((g) =>
            g.blocks.flatMap(
              (b) =>
                b.semantics?.relations.map((r) => ({
                  ...r,
                  start: r.start + b.node.source.start,
                  end: r.end + b.node.source.start,
                })) ?? [],
            ),
          );
          // Require a visible figure with exactly the topology and data asserted
          // by the sentence. A neighboring automatic chart of the table is not proof.
          const signature = (spec) =>
            spec
              ? JSON.stringify([
                  spec.family,
                  spec.labels,
                  spec.values,
                  spec.measure,
                  spec.parents,
                  spec.condition,
                ])
              : null;
          const byKey = new Map(
            deck.editorEntries.map((entry) => [entry.key, entry]),
          );
          const unattested = [];
          const frames = sheets.map((s, i) => {
            const p = deck.plans[i];
            const area = s.querySelector(".area");
            const hasTable = !!area.querySelector("table");
            const visible = (el) => {
              const r = el.getBoundingClientRect(),
                css = doc.defaultView.getComputedStyle(el);
              return (
                r.width >= 10 &&
                r.height >= 10 &&
                css.display !== "none" &&
                css.visibility !== "hidden" &&
                +css.opacity > 0
              );
            };
            const graphics = [
              ...area.querySelectorAll(
                ".diagram,.viz,.chart,.relation-figure,.extent",
              ),
            ];
            const valid = graphics.filter(
              (el) =>
                visible(el) &&
                [...el.querySelectorAll(":scope>svg")].every(visible),
            );
            if (valid.length < graphics.length) collapsed.push(i + 1);
            const visual = valid.length > 0;
            const illustrations = valid
              .map((el) => byKey.get(el.dataset.figure))
              .filter((e) => e && !e.visual);
            const claims = illustrations.map((entry) =>
              signature(entry.original),
            );
            // Detect links across paragraph boundaries as well as individual blocks.
            for (const entry of illustrations) {
              const group = src[entry.group];
              const target = signature(entry.original);
              if (
                group.blocks.some((b) =>
                  b.semantics?.relations.some(
                    (e) =>
                      e.status === "confirmed" &&
                      signature(diagramFrom(e)) === target,
                  ),
                )
              )
                continue;
              let match = false;
              for (let from = 0; from < group.blocks.length; from++) {
                const parts = [];
                for (const b of group.blocks.slice(from, from + 12)) {
                  if (b.kind !== "flow" || !b.node || !b.html.startsWith("<p"))
                    break;
                  parts.push(b);
                  if (parts.length < 2) continue;
                  const start = parts[0].node.source.start,
                    end = b.node.source.end;
                  const raw = md
                    .slice(start, end)
                    .replace(/\r?\n\s*\r?\n/gu, "\n");
                  for (const proof of relations(raw)) {
                    if (
                      proof.status !== "confirmed" ||
                      signature(diagramFrom(proof)) !== target ||
                      !raw.slice(proof.start, proof.end).includes("\n")
                    )
                      continue;
                    const quote = raw
                      .slice(proof.start, proof.end)
                      .trim()
                      .split("\n");
                    const a = md.indexOf(quote[0], start),
                      last = quote.at(-1);
                    const z = md.indexOf(last, a + quote[0].length);
                    if (a >= start && z >= 0 && z + last.length <= end) {
                      evidence.push({
                        ...proof,
                        start: a,
                        end: z + last.length,
                      });
                      match = true;
                      break;
                    }
                  }
                  if (match) break;
                }
                if (match) break;
              }
              if (!match) unattested.push({ page: i + 1, target });
            }
            const v = area.cloneNode(true);
            v.querySelectorAll(
              "figure,svg,table,[data-evidence],.time-ref:not(p *)",
            ).forEach((x) => x.remove());
            return {
              i: i + 1,
              claims,
              group: +s.dataset.section,
              grammar: p.decision.grammar,
              word: clean(v.textContent),
              visual,
              hasTable,
              mode: p.representation.mode,
              role: p.resolved?.typography.role,
              spans: p.resolved?.spans,
              rule: p.decision.rule,
            };
          });
          const sourceText = frames.map((f) => f.word).join("");
          const missing = [];
          const key = ({ id, start, end }) => JSON.stringify([id, start, end]);
          const connected = new Set(
            frames.flatMap((f) => (f.spans ?? []).map(key)),
          );
          const origins = new Set();
          for (const g of src) {
            if (g.headingSource)
              origins.add(
                key({
                  id: "heading-" + g.headingSource.hash,
                  start: g.headingSource.start,
                  end: g.headingSource.end,
                }),
              );
            for (const n of g.semantic?.nodes ?? [])
              origins.add(
                key({ id: n.id, start: n.source.start, end: n.source.end }),
              );
          }
          for (const k of origins)
            if (!connected.has(k)) missing.push("missing origin " + k);
          for (const k of connected)
            if (!origins.has(k)) missing.push("stale origin " + k);
          for (const g of src)
            for (const b of g.blocks)
              if (b.kind === "flow") {
                const t = clean(
                  new DOMParser().parseFromString(b.html, "text/html").body
                    .textContent,
                );
                if (t && !sourceText.includes(t)) missing.push(t.slice(0, 82));
              }
          // Also audit every automatic claim outside the oracle. A chart
          // cannot earn credit just because no explicit negative covered it.
          const asserted = evidence.filter((r) => r.status === "confirmed");
          const unreviewed = asserted.filter(
            (r) =>
              !rows.some((t) => {
                if (!t.positive || t.kind !== r.kind) return false;
                const start = md.indexOf(t.quote);
                return (
                  start >= 0 &&
                  r.start < start + t.quote.length &&
                  start < r.end
                );
              }),
          );
          for (const group of src)
            for (const block of group.blocks) {
              if (block.kind !== "list") continue;
              for (const item of block.items) {
                const t = clean(
                  new DOMParser().parseFromString(item, "text/html").body
                    .textContent,
                );
                if (t && !sourceText.includes(t)) missing.push(t.slice(0, 82));
              }
            }
          const checked = rows.map((t) => {
            const start = md.indexOf(t.quote),
              end = start + t.quote.length;
            const range = evidence.filter(
              (r) => r.status === "confirmed" && start < r.end && r.start < end,
            );
            // Check the assertion, not the paragraph surrounding it. One
            // rendered claim must carry all operands. A numeric substring
            // inside an unrelated number does not count.
            const supports = (r) => {
              if (r.kind !== t.kind) return false;
              if (!t.expected?.length) return true;
              const spec = diagramFrom(r);
              if (!spec) return false;
              if (r.start !== start || r.end !== end || range.length !== 1)
                return false;
              // Bind words to one another as well as the source. Grading
              // does not supply a relation to any production parser or layout.
              const index = (part, token, from = 0) => {
                const target = clean(token),
                  source = clean(part ?? "");
                for (
                  let i = source.indexOf(target, from);
                  i !== -1;
                  i = source.indexOf(target, i + 1)
                ) {
                  if (
                    /^\d/u.test(target) &&
                    /[\d.,]/u.test(source[i - 1] ?? "")
                  )
                    continue;
                  if (
                    /\d$/u.test(target) &&
                    /(?:^\d|^[.,]\d)/u.test(source.slice(i + target.length))
                  )
                    continue;
                  // Korean numerals can also occur inside a larger number.
                  // Use the unstripped spacing to distinguish "값이 세 명"
                  // from "열세 명". Do not trust the parser being graded.
                  if (
                    /^(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|스물|스무|서른|마흔|쉰|예순|일흔|여든|아흔|[영일이삼사오육칠팔구십백천만억])/u.test(
                      target,
                    )
                  ) {
                    const raw = String(part ?? "");
                    let offset = 0,
                      count = 0;
                    while (count < i && offset < raw.length)
                      if (clean(raw[offset++])) count++;
                    if (
                      /(?:열|스물|서른|마흔|쉰|예순|일흔|여든|아흔|[십백천만억])$/u.test(
                        raw.slice(0, offset),
                      ) &&
                      !/^\s/u.test(raw.slice(offset))
                    )
                      continue;
                  }
                  return i;
                }
                return -1;
              };
              const has = (v, t) => index(v, t) >= 0;
              const labels = spec.labels,
                values = spec.values ?? [];
              // A complete key must also account for surplus nodes. A partial
              // result is a review item even if its visible subset is true.
              const expectedCount =
                t.edges.length +
                Number(t.kind === "sequence" || t.kind === "hierarchy");
              if (
                labels.length !== expectedCount ||
                (values.length && values.length !== labels.length)
              )
                return false;
              if (
                !t.edges.every(([left, right]) => {
                  if (t.kind === "sequence") {
                    const at = labels.findIndex((v) => has(v, left));
                    return (
                      at >= 0 &&
                      at + 1 < labels.length &&
                      has(labels[at + 1], right)
                    );
                  }
                  if (t.kind === "hierarchy")
                    return labels.some(
                      (label, k) =>
                        k > 0 &&
                        has(label, right) &&
                        has(labels[spec.parents?.[k] ?? 0], left),
                    );
                  if (t.kind === "time")
                    return values.some(
                      (v, k) =>
                        (has(v, left) ||
                          (/(?:에|에는|엔)$/u.test(left) &&
                            clean(t.quote).includes(clean(left)) &&
                            has(v, left.replace(/(?:에는|에|엔)$/u, "")))) &&
                        has(labels[k], right),
                    );
                  if (values.length)
                    return labels.some(
                      (v, k) => has(v, left) && has(values[k], right),
                    );
                  return labels.some((v) => has(v, left) && has(v, right));
                })
              )
                return false;
              const data = [
                ...spec.labels,
                ...(spec.values ?? []),
                spec.measure ?? "",
              ];
              return t.expected.every((token) =>
                data.some((part) => has(part, token)),
              );
            };
            const pages = frames.filter((f) => f.word.includes(clean(t.quote)));
            const matched = pages.filter((f) =>
              range.some(
                (r) =>
                  supports(r) && f.claims.includes(signature(diagramFrom(r))),
              ),
            );
            return {
              ...t,
              exactSpan: range.some(
                (r) => r.kind === t.kind && r.start === start && r.end === end,
              ),
              found: range.some(supports),
              overlap: range.some((r) => r.kind === t.kind),
              operands: t.expected
                ? range.map((r) => diagramFrom(r))
                : undefined,
              triggers: range.map((r) => r.kind),
              visual: matched.length > 0,
              combined: matched.some((f) => f.hasTable),
              pages: pages.map((f) => f.i),
            };
          });
          surface.remove();
          return {
            ms,
            hashes,
            unreviewed,
            unattested,
            collapsed,
            origins: origins.size,
            count: sheets.length,
            rows: tables.length,
            exact: JSON.stringify(tables) === JSON.stringify(expected),
            missing,
            frames,
            checked,
            html: deck.html,
          };
        },
        {
          md,
          density,
          mode,
          rows,
          repeat: process.argv.includes("--repeat") && density === "adaptive",
        },
      );
      const { html, ...record } = audit;
      const stem = dir + "/" + file.slice(0, -3) + "-" + density + (mode==="combined"?"-presentation":"");
      writeFileSync(stem + ".html", html);
      writeFileSync(stem + ".json", JSON.stringify(record, null, 2));
      if (record.hashes.length) {
        assert.equal(record.hashes.length, 10);
        assert.equal(
          new Set(record.hashes).size,
          1,
          file + " reproducibility " + JSON.stringify(record.hashes),
        );
      }
      const ok = record.checked.filter((t) => t.positive);
      const summary = {
        set,
        file,
        density,
        mode,
        n: record.count,
        origins: record.origins,
        ms: record.ms,
        rows: record.rows,
        exact: record.exact,
        missing: record.missing.length,
        unattested: record.unattested.length,
        collapsed: record.collapsed.length,
        positives: ok.length,
        exactSpans: ok.filter((t) => t.exactSpan).length,
        unreviewed: record.unreviewed.length,
        partial: ok.filter((t) => t.expected && t.triggers.length && !t.found)
          .length,
        overlap: ok.filter((t) => t.overlap).length,
        found: ok.filter((t) => t.found).length,
        falsePositives: record.checked.filter(
          (t) => !t.positive && t.triggers.length,
        ).length,
        visual: ok.filter((t) => t.visual).length,
        paired: ok.filter((t) => t.pair && t.combined).length,
        pairs: ok.filter((t) => t.pair).length,
        structures: new Set(record.frames.map((f) => f.grammar)).size,
      };
      console.log(JSON.stringify(summary));
      all.push(summary);
    }
  }
  writeFileSync(dir + "/report.json", JSON.stringify(all, null, 2));
  assert.deepEqual(errors, []);
  assert.deepEqual(requests, []);
  assert.ok(
    all.every(
      (r) =>
        r.exact &&
        !r.missing &&
        !r.collapsed &&
        !r.unattested &&
        !r.unreviewed &&
        !r.partial &&
        !r.falsePositives,
    ),
    "preservation or counterexample failure",
  );
  for (const mode of policies) for (const composition of ["baseline","combined"]) {
    const group = all.filter((r) => r.density === mode && r.mode === composition);
    assert.ok(group.length);
    const sum = (k) => group.reduce((s, r) => s + r[k], 0);
    assert.ok(sum("found") >= 0.85 * sum("positives"), "relation recall");
    // Only Document automatically draws the inferred paragraph charts
    // in this corpus. Both paths must preserve every row and source witness.
    if (mode === "dense" && composition === "baseline")
      assert.ok(sum("paired") >= 0.8 * sum("pairs"), "physical pair coverage");
  }
} finally {
  await browser.close();
}
