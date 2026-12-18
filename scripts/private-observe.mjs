import { build } from "esbuild";
import { chromium } from "playwright-core";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
const sha = (s) => createHash("sha256").update(s).digest("hex");

export async function compile(src, counters = false) {
  const bundle = await build({
    stdin: {
      resolveDir: src,
      contents: [
        'import {compose} from "./v2/render";',
        'import {diagramFrom} from "./v2/atlas";',
        'import {choosePreset} from "./settingsDefaults";',
        'import {DEFAULT_SETTINGS as defaults} from "./settingsDefaults";',
        'import {clearLayoutCache} from "./v2/cache";',
        'import {parseNote} from "./v2/source";',
        "Object.assign(window,{ASU:{compose,diagramFrom,choosePreset,defaults,clearLayoutCache,parseNote}});",
      ].join("\n"),
    },
    plugins: [
      {
        name: "offline-host",
        setup(ctx) {
          // Test-only counters. Neither Markdown nor raw page objects cross the
          // observer boundary. Keep production builds and the other suites intact.
          if (counters) ctx.onLoad({filter:/[\\/]v2[\\/]layout\.ts$/},({path})=>{
            const source=readFileSync(path,"utf8");
            const marker=/const recoveryGaps=[^;]+;/;
            if (!marker.test(source)||!source.includes("const forced=")) return;
            return {loader:"ts",contents:source.replace(marker,m=>m+
              "if(ledger52[0])ledger52[0].__fences=[...forced];")};
          });
          if (counters) ctx.onLoad({filter:/[\\/]v2[\\/]render\.ts$/},({path})=>{
            const source=readFileSync(path,"utf8"), marker=/slideCount:\s*pages\.length,/;
            if (!marker.test(source)) return;
            return {loader:"ts",contents:source.replace(marker,match=>match+`
              __cost: pages.flatMap(p=>p.allocation52??[]).filter(Boolean).map(a=>[
                a.generated??0,a.shortlist??0,a.probes??0,a.final??0,a.carry??0,
                a.states??0,a.nativeTrials??0,a.resumes??0,a.unmeasured??0]),
              __body: pages.map(p=>Number(p.kind==="body")),
              __boundaries: pages.map(p=>p.allocation52?.[0]?.__fences),
            `)};
          });
          ctx.onResolve({ filter: /^(node:crypto|obsidian)$/ }, ({ path }) => ({
            path,
            namespace: "stub",
          }));
          ctx.onLoad({ filter: /.*/, namespace: "stub" }, ({ path }) => ({
            contents:
              path === "node:crypto"
                ? 'export function createHash(){throw Error("Node-only hash")}'
                : 'export const normalizePath=x=>x; export class PluginSettingTab{}; export class Setting{}; export class Notice{}; export class TFile{}; export const requestUrl=()=>{throw Error("External request blocked")};',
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
  const script = bundle.outputFiles[0].text;
  const styles = readFileSync(join(src, "..", "styles.css"), "utf8");
  return { script, styles, bundleSha: sha(script), stylesSha: sha(styles) };
}

export async function launch({ script, styles }) {
  const executablePath = [
    process.env.ACHMAGE_BROWSER,
    process.env.CHROME_PATH,
    "C:/Program Files/Google/Chrome/Application/chrome.exe",
    "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
    "/usr/bin/google-chrome",
    "/usr/bin/chromium",
    "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  ].find((x) => x && existsSync(x));
  const browser = await chromium.launch({
    executablePath,
    headless: true,
    args: [
      "--disable-background-networking",
      "--disable-breakpad",
      "--disable-sync",
      "--no-first-run",
      "--disable-extensions",
      "--disable-crash-reporter",
      "--disable-component-update",
      "--disable-domain-reliability",
      "--disable-application-cache",
      "--disable-translate",
      "--host-resolver-rules=MAP * ~NOTFOUND",
    ],
  });
  try {
    const page = await browser.newPage({
      viewport: { width: 1440, height: 900 },
      serviceWorkers: "block",
      acceptDownloads: false,
      permissions: [],
      offline: true,
    });
    const errors = [],
      requests = [];
    page.on("dialog", (dialog) => dialog.dismiss());
    page.context().on("page", (popup) => popup.close());
    await page.context().routeWebSocket("**/*", (ws) => {
      requests.push("ws");
      ws.close();
    });

    page.on("pageerror", () => errors.push(1));
    const root = "https://test.invalid/";
    let first = true;
    await page.context().route("**/*", (route) => {
      const request = route.request();
      if (first && request.url() === root && request.isNavigationRequest()) {
        first = false;
        return route.fulfill({
          contentType: "text/html",
          headers: {
            "Content-Security-Policy":
              "default-src 'none'; img-src data: blob:; style-src 'unsafe-inline'; font-src data: blob:; script-src 'unsafe-inline' 'wasm-unsafe-eval' blob:; frame-src 'self' blob:; worker-src blob:; connect-src 'none'; base-uri 'none'; object-src 'none'; form-action 'none'; media-src 'none'",
          },
          body: "<!doctype html><html><body></body></html>",
        });
      }
      requests.push(new URL(request.url()).protocol);
      return route.abort();
    });
    await page.goto(root);
    await page.evaluate(() => {
      Object.defineProperty(Document.prototype, "win", {
        get() {
          return this.defaultView;
        },
      });
      window.activeDocument = document;
      window.createSpan = () => {
        const el = document.createElement("span");
        el.setCssStyles = (styles) => Object.assign(el.style, styles);
        return el;
      };
      window.createEl = (tag) => document.createElement(tag);
      window.sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    });
    await page.addStyleTag({ content: styles });
    await page.addScriptTag({ content: script });
    const theme = await page.evaluate(() => {
      window.privateBlocked = 0;
      for (const resource of [
        "localStorage",
        "sessionStorage",
        "indexedDB",
        "caches",
      ]) {
        Object.defineProperty(window, resource, {
          configurable: false,
          get() {
            window.privateBlocked++;
            throw Error("No storage");
          },
        });
      }
      return window.ASU.defaults.defaultTheme;
    });
    return { browser, page, errors, requests, theme };
  } catch (e) {
    await browser.close();
    throw e;
  }
}

export async function observe({
  md,
  assets,
  file,
  theme,
  density,
  repeat = 1,
  deep = false,
  compare = false,
  compareWindows = false,
}) {
  const {
    compose,
    defaults,
    parseNote,
    diagramFrom,
    choosePreset,
    clearLayoutCache,
  } = window.ASU;
  const settings = {
    ...structuredClone(defaults),
    // Private measurements never contact a media host, including when a URL is present.
    externalImages:false, presentationExternalImages:false,
    density,
    cacheLayouts: false,
  };
  choosePreset(settings, theme);
  const decoder = (x) => Uint8Array.from(atob(x), (c) => c.charCodeAt(0));
  const files = assets.map(({ name, path, base64 }) => ({
    name,
    path,
    extension: name.split(".").pop().toLowerCase(),
    stat: { mtime: 1, ctime: 1, size: decoder(base64).byteLength },
  }));
  const reads = new Set(),
    vault = {
      getName: () => "private-volatile",
      getFileByPath: path => files.find(file => file.path === path) ?? null,
      getAbstractFileByPath: (path) => files.find((f) => f.path === path),
      readBinary: async (f) => {
        const a = assets.find((x) => x.path === f.path);
        if (!a) throw Error("unexpected vault read");
        reads.add(f.path);
        return decoder(a.base64).buffer;
      },
    };
  if (compare) {
    // Both ledgers live exclusively inside the offline evaluator. A multiset
    // key includes the exact evidence location and every projected operand.
    const result = {
      notes: 1,
      noteWithClaim: 0,
      noteWithProposal: 0,
      both: 0,
      same: 0,
      added: 0,
      removed: 0,
      toReview: 0,
      toRejected: 0,
      changedAtSameRange: 0,
      heldQuoted: 0,
      heldScope: 0,
      heldTask: 0,
      heldProtected: 0,
      otherUnits: 0,
      fragment: 0,
      knownSupport: 0,
      unconfirmedLabels: 0,
      documentLabel: 0,
      groupLabel: 0,
      normalizedLabel: 0,
      labelExact: 0,
      offeredSources: 0,
      exposedOptions: 0,
      competing: 0,
      noOption: 0,
      owners: 0,
      operandPairs: 0,
      lexicalQuantity: 0,
      sequenceClauses: 0,
    };
    const clean = (x) =>
      String(x ?? "")
        .normalize("NFC")
        .toLowerCase()
        .replace(/[\s\u200b\u00ad]/gu, "");
    const flat = (x) => clean(x).replace(/[^\p{L}\p{N}]/gu, "");
    const body = clean(md);
    async function ledger(engine, prefix, details) {
      const groups = await engine.parseNote(
        md,
        vault,
        { ...structuredClone(engine.defaults), externalImages:false, presentationExternalImages:false, cacheLayouts: false },
        undefined,
        file,
      );
      const confirmed = new Map(),
        pending = new Set(),
        rejected = new Set(),
        positions = new Set();
      for (const name of [
        "confirmed",
        "suggested",
        "rejected",
        "flow",
        "list",
        "quote",
        "table",
        "others",
        "unavailable",
        "units",
        "clauses",
        "withTerms",
        "crossBlock",
        "tableWitness",
        "crossSuggested",
        "multiSupport",
        "unbound",
        "listBound",
        "sequence",
        "comparison",
        "time",
        "hierarchy",
        "fromCallout",
        "fromQuote",
        "fromList",
        "fromFlow",
        "fromOther",
        "sourceCount",
        "blocksWithReading",
        "moreThanOne",
        "unread",
      ])
        result[prefix + name] = 0;
      const add = (k, n = 1) => {
        if (!Object.hasOwn(result, prefix + k)) throw Error("Unknown category");
        result[prefix + k] += n;
      };
      for (const g of groups) {
        const context = details
          ? clean(
              g.blocks
                .map((b) =>
                  b.node?.source
                    ? md.slice(b.node.source.start, b.node.source.end)
                    : "",
                )
                .join(" "),
            )
          : "";
        for (const b of g.blocks) {
          const sem = b.semantics,
            graph = sem?.graph,
            src = b.node?.source;
          if (!src) continue;
          add("sourceCount");
          if (graph?.unavailable) add("unavailable");
          if (graph?.units.length) add("blocksWithReading");
          for (const u of graph?.units ?? []) {
            add("units");
            add("clauses", u.clauses.length);
            if (u.terms.length) add("withTerms");
            else add("unread");
            if (details) {
              if (u.fenced) result.heldProtected++;
              else if (u.task === false) result.heldTask++;
              else if (u.voice) result.heldQuoted++;
              else if (u.guard) result.heldScope++;
              else result.otherUnits++;
              if (u.guard === "fragment") result.fragment++;
              for (const c of u.clauses) {
                if (c.quantity) result.lexicalQuantity++;
                if (c.parent && c.children?.length) result.owners++;
                if (c.stamp && c.event) result.sequenceClauses++;
                if (c.quantity && (c.subject || c.actor)) result.operandPairs++;
              }
            }
          }
          const facts = sem?.relations ?? [],
            choices = b.node?.proposals ?? [];
          if (details) {
            result.exposedOptions += choices.length;
            if (choices.length) result.offeredSources++;
            const waiting = facts.filter(
              (r) => r.status === "suggested",
            ).length;
            if (waiting > 1) result.competing++;
            if (waiting && !choices.length) result.noOption++;
          }
          if (facts.filter((r) => r.status === "confirmed").length > 1)
            add("moreThanOne");
          for (const r of facts) {
            add(r.status);
            if (r.witness) add("tableWitness");
            if (r.support?.length>1) add("multiSupport");
            if (r.status==="suggested") {
              if (r.through) add("crossSuggested");
              if (!r.option?.key) add("unbound");
              else if (b.kind==="list") add("listBound");
            }
            const a = src.start + r.start,
              z = src.start + r.end;
            const at = JSON.stringify([a, z]);
            const key = JSON.stringify([
              a,
              z,
              r.kind,
              r.labels,
              r.observations,
              r.measure,
              r.condition,
              r.partition,
              r.branches,
            ]);
            if (r.status === "suggested") {
              pending.add(key);
              add(
                graph?.callout
                  ? "fromCallout"
                  : b.node.role === "quote" ||
                      graph?.units.some((u) => u.voice === "quotation")
                    ? "fromQuote"
                    : b.kind === "list"
                      ? "fromList"
                      : b.kind === "flow"
                        ? "fromFlow"
                        : "fromOther",
              );
              continue;
            }
            if (r.status !== "confirmed") {
              rejected.add(key);
              continue;
            }
            add(
              ["sequence", "comparison", "time", "hierarchy"].includes(r.kind)
                ? r.kind
                : "others",
            );
            add(
              b.node.role === "quote"
                ? "quote"
                : ["flow", "list", "table"].includes(b.kind)
                  ? b.kind
                  : "others",
            );
            if (r.through) add("crossBlock");
            positions.add(at);
            confirmed.set(key, (confirmed.get(key) || 0) + 1);
            if (details) {
              if (r.support?.length) result.knownSupport++;
              const raw = clean(md.slice(a, z));
              const spec = engine.diagramFrom(r);
              for (const label of spec?.labels ?? []) {
                if (raw.includes(clean(label))) result.labelExact++;
                else if (flat(label) && flat(raw).includes(flat(label)))
                  result.normalizedLabel++;
                else if (context.includes(clean(label))) result.groupLabel++;
                else if (body.includes(clean(label))) result.documentLabel++;
                else result.unconfirmedLabels++;
              }
            }
          }
        }
      }
      return { confirmed, pending, rejected, positions };
    }
    const before = await ledger(window.previousASU, "before_", false);
    const after = await ledger(window.ASU, "after_", true);
    for (const [key, n] of before.confirmed) {
      const kept = Math.min(n, after.confirmed.get(key) || 0);
      result.same += kept;
      if (n > kept) {
        result.removed += n - kept;
        if (after.pending.has(key)) result.toReview++;
        else if (after.rejected.has(key)) result.toRejected++;
        else if (
          after.positions.has(JSON.stringify(JSON.parse(key).slice(0, 2)))
        )
          result.changedAtSameRange++;
      }
    }
    result.added = result.after_confirmed - result.same;
    result.noteWithClaim = Number(result.after_confirmed > 0);
    result.noteWithProposal = Number(result.exposedOptions > 0);
    result.both = Number(result.noteWithClaim && result.noteWithProposal);
    return { ...result, blockedStorage: window.privateBlocked || 0 };
  }
  const options = { editable: true, sourcePath: file };
  const digest = async (data) =>
    Array.from(
      new Uint8Array(
        await crypto.subtle.digest(
          "SHA-256",
          typeof data === "string" ? new TextEncoder().encode(data) : data,
        ),
      ),
      (n) => n.toString(16).padStart(2, "0"),
    ).join("");
  const hashes = [],
    cache = [],
    times = [];

  let deck;
  for (let i = 0; i < repeat; i++) {
    const before = performance.now();
    const d = await compose(
      md,
      vault,
      { ...settings, cacheLayouts: false },
      {},
      options,
    );
    times.push(Math.round(performance.now() - before));
    if (repeat > 1)
      hashes.push(
        await digest(JSON.stringify([d.html, d.plans, d.editorEntries])),
      );
    cache.push(d.layoutStats?.storage);
    if (!deck) deck = d;
  }
  const groups = await parseNote(md, vault, settings, undefined, file);
  const clean = (x) => String(x ?? "").replace(/[\s\u200b\u00ad]/gu, "");
  const parser = new DOMParser();
  const plain = (h) =>
    parser.parseFromString(h, "text/html").body.textContent.trim();
  const origins = [],
    blocks = [],
    evidence = [],
    tables = [],
    invalid = [],
    suggested = [],
    rejected = [];
  const codes = [],
    sourceMedia = [],
    targets = [],
    guarded = [],
    optionsByGroup = new Set(),
    assertionsByGroup = new Set(),
    ordinals = [];
  const visualKey = (group, spec) =>
    JSON.stringify([
      group,
      spec.family,
      spec.labels,
      spec.values ?? [],
      spec.direction ?? "",
      spec.condition ?? null,
    ]);
  let protectedFailures = 0,
    longUnits = 0,
    unavailable = 0,
    proposals = 0,
    remoteImages = 0;
  const validRange = ({ start, end }) =>
    Number.isInteger(start) &&
    Number.isInteger(end) &&
    start >= 0 &&
    start < end &&
    end <= md.length;
  for (const [gi, g] of groups.entries()) {
    for (const m of g.headingMedia ?? []) {
      sourceMedia.push(m);
      if (/^(https?:)?\/\//i.test(m.src)) remoteImages++;
    }
    if (g.headingSource) {
      const h = g.headingSource;
      origins.push({
        group: gi,
        id: "heading-" + h.hash,
        start: h.start,
        end: h.end,
      });
      blocks.push({
        group: gi,
        kind: "heading",
        text: plain(g.heading),
        start: h.start,
        end: h.end,
      });
    }
    const ns =
      g.semantic && !g.semantic.duplicate
        ? String(parseInt(g.semantic.id.slice(0, 12), 16))
        : String(gi);
    for (const [bi, b] of g.blocks.entries()) {
      if (!b.node) {
        invalid.push("missing origin");
        continue;
      }
      const { start, end } = b.node.source;
      origins.push({ group: gi, id: b.node.id, start, end });
      const fields = { group: gi, kind: b.kind, start, end };
      if (b.kind === "table")
        tables.push({
          ...fields,
          sourceId: b.node.id,
          key: "g" + ns + "b" + bi,
          header: b.head.map(plain),
          rows: b.rows.map((r) => r.map(plain)),
        });
      else if (b.kind === "flow")
        blocks.push({ ...fields, text: plain(b.html) });
      else if (b.kind === "list")
        for (const [index, item] of b.items.entries()) {
          const text = plain(item);
          blocks.push({ ...fields, text });
          if (Number.isInteger(b.start)) {
            const title = b.branches?.[index]?.title;
            ordinals.push({
              source: b.node.id,
              group: gi,
              label: clean(text),
              owner: title ? clean(plain(title)) : null,
              index: b.start + index,
            });
          }
        }
      else if (b.kind === "code" && !/^(?:mermaid|pele)$/u.test(b.lang))
        blocks.push({ ...fields, text: b.text });
      // The block graph is the sole basis for confirmed + pending claims.
      // In particular, never re-run a recognizer on a different source window.
      if (b.kind === "code" && !/^(?:mermaid|pele)$/i.test(b.lang))
        codes.push(b.text);
      for (const m of b.media ?? []) {
        sourceMedia.push(m);
        if (/^(https?:)?\/\//i.test(m.src)) remoteImages++;
      }
      for (const { fact, view } of b.node.proposals ?? []) {
        if (fact.option?.spec)
          optionsByGroup.add(visualKey(gi, fact.option.spec));
        if (
          fact.status === "suggested" &&
          fact.option?.key === view.key &&
          b.semantics?.relations?.some(
            (r) =>
              r.status === "suggested" &&
              r.start === fact.start &&
              r.end === fact.end,
          )
        )
          targets.push(gi + "/" + view.key);
      }
      const graph = b.semantics?.graph;
      if (graph?.unavailable) unavailable++;
      for (const u of graph?.units ?? []) {
        if (u.value?.length > 2048) longUnits++;
        if (u.fenced || u.task === false || u.guard)
          guarded.push([start + u.start, start + u.end]);
      }
      for (const p of b.semantics?.relations ?? []) {
        if (!b.node.proposals && p.status === "suggested" && p.option?.key)
          targets.push(gi + "/" + p.option.key);
        if (
          p.status === "confirmed" &&
          !p.condition &&
          guarded.some(([a, b]) => a < start + p.end && b > start + p.start)
        )
          protectedFailures++;
        const support = (p.support ?? []).map((r) => [
          start + r.start,
          start + r.end,
        ]);
        const assertion = JSON.stringify([
          p.start,
          p.end,
          p.kind,
          p.labels,
          p.observations,
          p.measure,
          p.condition,
          p.partition,
          p.branches,
          p.option?.key,
        ]);
        const e = {
          kind: p.kind,
          group: gi,
          start: start + p.start,
          end: start + p.end,
          assertion,
          support,
          status: p.status,
          spec: diagramFrom(p),
        };
        if (
          !validRange(e) ||
          support.some(([a, z]) => !validRange({ start: a, end: z }))
        )
          invalid.push("claim span");
        if (p.status === "confirmed") {
          evidence.push(e);
          if (e.spec) assertionsByGroup.add(visualKey(gi, e.spec));
        } else if (p.status === "suggested") suggested.push(e);
        else if (p.status === "rejected") rejected.push(e);
        else invalid.push("claim state");
      }
    }
  }
  if (origins.some((x) => !validRange(x))) invalid.push("block span");
  const parsed = parser.parseFromString(deck.html, "text/html");
  const surface = document.createElement("iframe");
  surface.style.cssText =
    "position:fixed;top:0;left:-4000px;width:1920px;height:1080px;border:0";
  document.body.appendChild(surface);
  try {
    const doc = surface.contentDocument,
      win = doc.defaultView;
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
    void doc.body.offsetHeight;
    await Promise.all([
      doc.fonts.ready,
      ...Array.from(doc.images, (img) => {
        img.loading = "eager";
        return img.decode().catch(() => {});
      }),
    ]);
    const sheets = [...doc.querySelectorAll("section.sheet")];
    if (
      !sheets.length ||
      sheets.length !== deck.plans.length ||
      sheets.length !== deck.slideCount
    )
      throw Error("incomplete deck");
    const entries = new Map(deck.editorEntries.map((e) => [e.key, e]));
    const collapsed = [],
      overflow = [],
      overlap = [],
      unidentified = [],
      frames = [];
    const outside = (r, b, t = 2) =>
      r.left < b.left - t ||
      r.right > b.right + t ||
      r.top < b.top - t ||
      r.bottom > b.bottom + t;
    const seen = new WeakMap();
    const diag = {
      xScroll: 0,
      yScroll: 0,
      textClip: 0,
      outOfArea: 0,
      emptyTable: 0,
      rowShape: 0,
      headerShape: 0,
      fallbackRows: 0,
      headingBounds: 0,
      cardBounds: 0,
      mathBounds: 0,
      preClip: 0,
      codeInline: 0,
      embedded: 0,
      preVertical: 0,
      preRight: 0,
      preLeft: 0,
      preWhitespace: 0,
      preTabs: 0,
      mathVisible: 0,
      mathDisplay: 0,
      mathInline: 0,
      mathParagraph: 0,
      mathCanvas: 0,
      proseInsertions: 0,
      proseMismatches: 0,
      headlineChecks: 0,
      headlineWarnings: 0,
      missingLists: 0,
      missingFlow: 0,
      missingNumbers: 0,
      autoShown: 0,
      autoMatched: 0,
      stageRead: 0,
      stageEligible: 0,
      stageScoped: 0,
      stageOffered: 0,
      stageVisible: 0,
      stageSourceBoards: 0,
      autoUnresolved: 0,
      pendingShown: 0,
      ordinalMatched: 0,
      ordinalReview: 0,
      ordinalMissing: 0,
      ordinalLong: 0,
      ordinalInline: 0,
      ordinalStructural: 0,
      ordinalGrouped: 0,
      ordinalPlain: 0,
      ordinalOther: 0,
      codeWrapped: 0,
      codeRaw: 0,
      remoteNotes: 0,
      localNotes: 0,
    };
    const visible = (el, min = 0.1) => {
      const rect = el.getBoundingClientRect();
      if (rect.width < min || rect.height < min) return false;
      if (!seen.has(el)) {
        let on = true;
        for (
          let node = el;
          node && node !== doc.body;
          node = node.parentElement
        ) {
          const css = win.getComputedStyle(node);
          if (
            css.display === "none" ||
            ["hidden", "collapse"].includes(css.visibility) ||
            Number(css.opacity) <= 0
          ) {
            on = false;
            break;
          }
        }
        seen.set(el, on);
      }
      return seen.get(el);
    };
    const label = (el) =>
      el.closest("table")
        ? "table"
        : el.closest("pre")
          ? "code"
          : el.closest("li,[role=listitem]")
            ? "list"
            : el.tagName === "IMG"
              ? "image"
              : el.closest(".v4-board")
                ? "board"
                : "flow";
    const unique = (items, page, reason) => {
      if (!items.some((x) => x.page === page && x.reason === reason))
        items.push({ page, reason });
    };
    let pairs=0,thinPairs=0,pairContinuations=0,packed=0,packedCells=0;
    const hashMemo = new Map();
    const pieces = new Map();
    for (const [i, sheet] of sheets.entries()) {
      const page = i + 1,
        area = sheet.querySelector(".area"),
        p = deck.plans[i];
      const group = Number(sheet.dataset.section);
      const pair=area.querySelector(".v4-story.columns,.prose.columns,.prose.dual,.prose.contrast,.study");
      const duo=area.querySelector(".v5-dense");
      const twoColumns=duo?.children.length===2 && !duo.querySelector("table,ul,ol,blockquote") && Math.abs(duo.children[0].getBoundingClientRect().top-duo.children[1].getBoundingClientRect().top)<1;
      if(pair&&pair.children.length===2||twoColumns){
        pairs++;
        if((p?.decision?.height??0)<(p?.decision?.capacity??0)*.68)thinPairs++;
        if(sheets[i+1]?.dataset.section===sheet.dataset.section)pairContinuations++;
      }
      const packedBoard=area.querySelector(".v5-dense");
      if(packedBoard){packed++;packedCells+=packedBoard.children.length;}
      const frame = {
        page,
        group,
        grammar: p?.decision?.grammar,
        mode: p?.representation?.mode,
        role: p?.resolved?.typography?.role,
        composition: p?.resolved?.composition,
        components: p?.resolved?.components,
        section: groups[group]?.name,
        spans: p?.resolved?.spans ?? [],
        board: !!area.querySelector(".v4-board"),
        tables: [],
        figures: [],
        text: "",
        items: [],
        code: [],
        images: [],
      };
      proposals += p?.proposals?.length ?? 0;
      // Frame occurrences. Global claim counts come only from the parser ledger.
      const stages = p?.resolved?.stages;
      if (stages) {
        diag.stageRead+=stages.accepted;
        diag.stageEligible+=stages.eligible;
        diag.stageScoped+=stages.blocked;
        diag.stageOffered+=stages.offered;
        diag.stageVisible+=stages.painted;
        diag.stageSourceBoards+=Number(!!area.querySelector(".v4-source"));
      }
      for (const fig of area.querySelectorAll("[data-figure][data-auto]")) {
        diag.autoShown++;
        const spec = entries.get(fig.dataset.figure)?.original;
        if (spec && assertionsByGroup.has(visualKey(group, spec)))
          diag.autoMatched++;
        else if (spec && optionsByGroup.has(visualKey(group, spec)))
          diag.pendingShown++;
        else diag.autoUnresolved++;
      }
      const bounds = area.getBoundingClientRect(),
        canvas = sheet.getBoundingClientRect();
      if (
        outside(bounds, canvas) ||
        !visible(area) ||
        Math.abs(canvas.width - 1920) > 1 ||
        Math.abs(canvas.height - 1080) > 1
      )
        unique(overflow, page, "canvas");
      const within = (el, r) => {
        if (outside(r, bounds, 3)) return false;
        for (let node = el; node && node !== area; node = node.parentElement) {
          const css = win.getComputedStyle(node),
            box = node.getBoundingClientRect();
          if (
            (css.overflowX !== "visible" &&
              (r.left < box.left - 3 || r.right > box.right + 3)) ||
            (css.overflowY !== "visible" &&
              (r.top < box.top - 3 || r.bottom > box.bottom + 3))
          )
            return false;
        }
        return true;
      };
      for (const el of [
        area,
        ...area.querySelectorAll(
          ":scope>*,.v4-board>*,.v4-story>*,.atlas-board>*,.v4-plot,.v4-copy>*,.v4-notes>*,table,th,td,figure,p,li,pre,img,.item,blockquote,.v4-media",
        ),
      ]) {
        if (!visible(el)) continue;
        if (!within(el, el.getBoundingClientRect())) {
          diag.outOfArea++;
          unique(overflow, page, "bounds " + label(el));
        }
        if (
          el.clientWidth > 0 &&
          el.clientHeight > 0 &&
          (el.scrollWidth > el.clientWidth + 2 ||
            el.scrollHeight > el.clientHeight + 2)
        ) {
          if (el.scrollWidth > el.clientWidth + 2) diag.xScroll++;
          if (el.scrollHeight > el.clientHeight + 2) diag.yScroll++;
          if (el.matches("pre")) diag.codeRaw++;
          if (el.closest("li,.item,.cluster,.v4-board")) diag.cardBounds++;
          if (el.matches("h1,h2,h3,h4")) diag.headingBounds++;
          if (el.querySelector("math")) {
            diag.mathBounds++;
            if (win.getComputedStyle(el).overflowY === "visible")
              diag.mathVisible++;
            if (el.querySelector("math[display=block]")) diag.mathDisplay++;
            if (el.querySelector("math:not([display=block])"))
              diag.mathInline++;
            if (el.tagName === "P") diag.mathParagraph++;
            if (el === area) diag.mathCanvas++;
          }
          if (el.querySelector("code")) diag.codeInline++;
          if (el.querySelector("img")) diag.embedded++;
          unique(overflow, page, "scroll " + label(el));
        }
      }
      for (const board of [
        area,
        ...area.querySelectorAll(
          ".v4-board,.v4-story,.atlas-board,.v4-copy,.v4-notes,.columns,.tiles",
        ),
      ]) {
        const kids = Array.from(board.children).filter((el) => visible(el));
        for (const [j, k] of kids.entries()) {
          const a = k.getBoundingClientRect();
          for (const sib of kids.slice(0, j)) {
            const b = sib.getBoundingClientRect();
            if (
              Math.min(a.right, b.right) - Math.max(a.left, b.left) > 2 &&
              Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 2
            )
              unique(overlap, page, label(k) + " / " + label(sib));
          }
        }
      }
      const walker = doc.createTreeWalker(area, 4),
        range = doc.createRange();
      for (let leaf = walker.nextNode(); leaf; leaf = walker.nextNode()) {
        const el = leaf.parentElement;
        if (
          !leaf.textContent.trim() ||
          el.closest("script,style,svg,template,noscript") ||
          !visible(el)
        )
          continue;
        range.selectNodeContents(leaf);
        const rects = Array.from(range.getClientRects()).filter(
          (r) => r.height > 0 && r.width > 0,
        );
        if (!rects.length) continue;
        const cell = el.closest("th,td");
        if (
          rects.some(
            (r) =>
              !within(el, r) ||
              (cell && outside(r, cell.getBoundingClientRect(), 3)),
          )
        ) {
          diag.textClip++;
          if (el.closest("pre")) {
            diag.preClip++;
            const pre = el.closest("pre"),
              b = pre.getBoundingClientRect();
            if (rects.some((r) => r.left < bounds.left - 3)) diag.preLeft++;
            if (rects.some((r) => r.right > bounds.right + 3)) diag.preRight++;
            if (
              rects.some(
                (r) => r.top < bounds.top - 3 || r.bottom > bounds.bottom + 3,
              )
            )
              diag.preVertical++;
            if (leaf.data.includes("\t")) diag.preTabs++;
            if (/ +$/m.test(leaf.data)) diag.preWhitespace++;
          }
          unique(overflow, page, "text " + label(el));
        }
        if (!el.closest("figure,table,pre,[data-evidence],.time-ref:not(p *)"))
          frame.text += clean(leaf.textContent);
      }
      for (const pre of area.querySelectorAll("pre")) {
        if (!visible(pre)) unique(collapsed, page, "code");
        else frame.code.push(pre.textContent);
      }
      for (const part of area.querySelectorAll(".long-item[data-list-piece]")) {
        if (!visible(part)) continue;
        const ordinal = Number(part.dataset.index);
        const key = [group,part.dataset.listPiece,ordinal].join("/");
        const copy = part.cloneNode(true);
        const marker = copy.querySelector(":scope > [data-list-ordinal]");
        const badge = part.querySelector(":scope > [data-list-ordinal]");
        const prior = pieces.get(key);
        if (prior) {
          if (prior.page+1 !== page || marker?.textContent) diag.ordinalReview++;
          marker?.remove();
          prior.page = page;
          prior.item.label += clean(copy.textContent);
        } else {
          if (!badge || !visible(badge) || badge.textContent !== ordinal+"." ||
              Number(badge.dataset.listOrdinal) !== ordinal) diag.ordinalReview++;
          marker?.remove();
          const item = {ordinal,label:clean(copy.textContent)};
          frame.items.push(item);
          pieces.set(key,{page,item});
        }
      }
      for (const item of area.querySelectorAll(
        "li,[role=listitem],.cluster>header,.cluster-title",
      )) {
        if (item.closest("table,figure,svg") || !visible(item)) continue;
        const parent = item.parentElement;
        const n =
          parent?.localName === "ol"
            ? item.hasAttribute("value")
              ? item.value
              : parent.start + [...parent.children].indexOf(item)
            : /^\d+$/u.test(item.dataset.index ?? "")
              ? Number(item.dataset.index)
              : null;
        const c = item.cloneNode(true),
          badge = c.querySelector(":scope > [data-list-ordinal]");
        const ordinal = badge ? Number(badge.dataset.listOrdinal) : n;
        if (badge && badge.textContent.trim() !== ordinal + ".")
          diag.ordinalReview++;
        badge?.remove();
        const full = clean(c.textContent);
        c.querySelectorAll("ul,ol").forEach((x) => x.remove());
        frame.items.push({ label: clean(c.textContent), ordinal });
        if (full !== clean(c.textContent))
          frame.items.push({ label: full, ordinal });
      }
      for (const img of area.querySelectorAll("img")) {
        const src = img.getAttribute("src") ?? "";
        if (!hashMemo.has(src))
          hashMemo.set(
            src,
            /^data:image\/[\w+.-]+;base64,/iu.test(src)
              ? await digest(decoder(src.slice(src.indexOf(",") + 1)))
              : null,
          );
        const r = img.getBoundingClientRect();
        const css = win.getComputedStyle(img);
        const aspect = img.naturalWidth / img.naturalHeight;
        const full =
          ["contain", "scale-down"].includes(css.objectFit) ||
          Math.abs(r.width - r.height * aspect) < Math.max(2, r.width * 0.01);
        const ok =
          visible(img, 1) &&
          !!img.naturalWidth &&
          img.complete &&
          within(img, r) &&
          full;
        if (!ok) unique(collapsed, page, "image");
        frame.images.push({
          hash: hashMemo.get(src),
          width: img.naturalWidth,
          height: img.naturalHeight,
          alt: img.alt,
          ok,
        });
      }
      for (const t of area.querySelectorAll("table,.record[data-row]")) {
        if (t.matches(".record")) {
          const fields = [...t.querySelectorAll(":scope>p")];
          const header = fields.map(
            (p) => p.querySelector("strong")?.textContent?.trim() ?? "",
          );
          const values = fields.map((p) => {
            const copy = p.cloneNode(true);
            copy.querySelector("strong")?.remove();
            return copy.textContent.trim();
          });
          frame.tables.push({
            panel: Number(t.dataset.panel ?? 0),
            visible: visible(t),
            header,
            rows: [values],
            keys: [t.dataset.row],
          });
          if (!visible(t)) unique(collapsed, page, "record");
          continue;
        }
        const rows = [...t.querySelectorAll("tbody tr")],
          cells = [...t.querySelectorAll("td,th")];
        const isVisible = visible(t) && cells.every((c) => visible(c));
        if (!isVisible) unique(collapsed, page, "table");
        frame.tables.push({
          sourceIds: frame.spans.map((s) => s.id),
          group: frame.group,
          panel: Number(t.dataset.panel ?? 0),
          visible: isVisible,
          header: [...t.querySelectorAll("thead th")].map((c) =>
            c.textContent.trim(),
          ),
          rows: rows.map((r) => [...r.cells].map((c) => c.textContent.trim())),
          keys: rows.map((r) => r.dataset.row),
        });
      }

      // Do not execute any slide or Markdown code. Measure an inert DOM only.
      frame.mediaFallback = area.querySelectorAll(".missing").length;
      frame.textAll = clean(area.textContent);
      frame.imageMin = Array.from(
        area.querySelectorAll("img.asu-media"),
        (im) => {
          const r = im.getBoundingClientRect();
          const ratio = Math.min(
            r.width / im.naturalWidth,
            r.height / im.naturalHeight,
          );
          return Number.isFinite(ratio) && ratio < 0.36;
        },
      ).filter(Boolean).length;
      frame.thin =
        !!p?.resolved?.occupancy && p.resolved.occupancy.occupied < 0.12;
      frames.push(frame);
    }
    const ref = ({ group, id, start, end }) =>
      JSON.stringify([group, id, start, end]);
    const source = new Set(origins.map(ref)),
      out = new Set(
        frames.flatMap((f) =>
          f.spans.map((s) => ref({ ...s, group: f.group })),
        ),
      );
    const lost = [...source].filter((t) => !out.has(t)).length,
      unmapped = [...out].filter((t) => !source.has(t)).length;
    const expected = sourceMedia.filter((x) => !x.unavailable).length;
    const absent = sourceMedia.length - expected,
      fallback = frames.reduce((n, f) => n + f.mediaFallback, 0);
    const actualImages = frames.flatMap((f) => f.images);
    const byPath = new Map(
      await Promise.all(
        assets.map(async (a) => [a.path, await digest(decoder(a.base64))]),
      ),
    );
    const originals = new Set(byPath.values());
    const rendered = new Map();
    for (const x of actualImages)
      rendered.set(x.hash, (rendered.get(x.hash) || 0) + 1);
    let missingImages = 0;
    for (const m of sourceMedia)
      if (!m.unavailable) {
        const key = byPath.get(JSON.parse(m.revision)[0]);
        if (!key || !rendered.get(key)) missingImages++;
        else rendered.set(key, rendered.get(key) - 1);
      }
    const imageErrors = actualImages.filter(
      (o) => !o.ok || !originals.has(o.hash),
    ).length;
    const badNetwork = Array.from(
      doc.querySelectorAll("img,source,video,audio,iframe,object,embed"),
    ).filter((el) =>
      /^(https?:)?\/\//i.test(el.getAttribute("src") || ""),
    ).length;
    const cover = (n, k) => n.reduce((s, x) => s + x[k], 0);
    const panels = frames.flatMap((f) => f.tables);
    let tableFailure = 0;
    diag.remoteNotes = Number(remoteImages > 0);
    diag.localNotes = Number(assets.length > 0);
    diag.fallbackRows = doc.querySelectorAll(".record[data-row]").length;
    for (const t of tables) {
      if (!t.rows.length) diag.emptyTable++;
    }
    for (const t of tables) {
      const selected = panels.filter((p) =>
        t.rows.length
          ? p.keys.some((key) => key?.startsWith(t.key + "-"))
          : !p.keys.length &&
            p.group === t.group &&
            p.sourceIds.includes(t.sourceId),
      );
      const rows = t.rows.map(() => []),
        head = [];
      let col = -1,
        last = 0;
      for (const p of selected) {
        if (col !== p.panel) {
          if (col >= 0 && last !== t.rows.length) tableFailure++;
          col = p.panel;
          last = 0;
          head.push(...p.header.slice(col ? 1 : 0));
        }
        for (const [i, r] of p.rows.entries()) {
          if (!rows[last] || p.keys[i] !== t.key + "-" + last) {
            tableFailure++;
            continue;
          }
          rows[last++].push(...r.slice(col ? 1 : 0));
        }
      }
      if (clean(JSON.stringify(head)) !== clean(JSON.stringify(t.header)))
        diag.headerShape++;
      if (clean(JSON.stringify(rows)) !== clean(JSON.stringify(t.rows)))
        diag.rowShape++;
      if (
        clean(JSON.stringify(head)) !== clean(JSON.stringify(t.header)) ||
        clean(JSON.stringify(rows)) !== clean(JSON.stringify(t.rows))
      )
        tableFailure++;
    }
    const order = new Map();
    for (const f of frames)
      for (const item of f.items) {
        const k = f.group + "/" + item.label;
        if (!order.has(k)) order.set(k, []);
        order.get(k).push(item.ordinal);
      }
    for (const o of ordinals) {
      const values =
        order.get(o.group + "/" + o.label) ??
        (o.owner ? order.get(o.group + "/" + o.owner) : undefined);
      if (values?.includes(o.index)) diag.ordinalMatched++;
      else if (values?.length === 1 && Number.isInteger(values[0]))
        diag.ordinalReview++;
      else {
        diag.ordinalMissing++;
        const pages=sheets.filter((sheet,i)=>Number(sheet.dataset.section)===o.group &&
          deck.plans[i]?.sourceIds?.includes(o.source));
        const has=(s)=>pages.some(p=>p.querySelector(s));
        if(has(".long-item")) diag.ordinalLong++;
        else if(has(".v4-evidence-list")) diag.ordinalInline++;
        else if(has(".v4-source")) diag.ordinalStructural++;
        else if(has(".clusters,.cluster-title")) diag.ordinalGrouped++;
        else if(has("ol,.tiles")) diag.ordinalPlain++;
        else diag.ordinalOther++;
      }
    }
    const byGroup = new Map();
    for (const f of frames)
      byGroup.set(f.group, (byGroup.get(f.group) || "") + f.textAll);
    let proseWarnings = 0,
      matches = 0,
      mismatch = 0,
      observations = 0,
      supportErrors = 0,
      keyword = 0;
    for (const b of blocks) {
      if (b.kind === "code") continue;
      const word = clean(b.text),
        body = byGroup.get(b.group) ?? "";
      if (b.kind === "heading") {
        diag.headlineChecks++;
        if (!body.includes(word)) diag.headlineWarnings++;
        continue;
      }
      if (!body.includes(word)) {
        if (word.length >= 8) proseWarnings++;
        let pos = 0;
        for (const ch of word) {
          const n = body.indexOf(ch, pos);
          if (n < 0) {
            pos = -1;
            break;
          }
          pos = n + ch.length;
        }
        if (pos >= 0) diag.proseInsertions++;
        else {
          diag.proseMismatches++;
          if (b.kind === "list") diag.missingLists++;
          else diag.missingFlow++;
          if (
            (word.match(/[\d.]*\d[\d.]*/g) || []).some((n) => !body.includes(n))
          )
            diag.missingNumbers++;
        }
      }
    }
    for (const e of evidence) {
      const raw = clean(
        md.slice(e.start, e.end).normalize("NFC").toLowerCase(),
      );
      if (!e.spec || !raw) supportErrors++;
      for (const value of e.spec?.values ?? []) {
        observations++;
        if (!raw.includes(clean(value).toLowerCase())) mismatch++;
      }
      for (const label of e.spec?.labels ?? []) {
        keyword++;
        if (raw.includes(clean(label).normalize("NFC").toLowerCase()))
          matches++;
      }
    }
    const collapsedPages = new Set(collapsed.map((x) => x.page)).size;
    const shape = {};
    for (const kind of [
      "list",
      "image",
      "code",
      "flow",
      "table",
      "board",
      "canvas",
    ])
      shape[kind + "Bounds"] = new Set(
        overflow.filter((x) => x.reason.includes(kind)).map((x) => x.page),
      ).size;
    const renderedCode = frames.flatMap((f) => f.code).join("");
    const cleanCode = (x) => x.replace(/\r\n?/g, "\n").replace(/\n$/u, "");
    const codeMismatch = cleanCode(renderedCode) !== cleanCode(codes.join(""));
    const allProps = deck.plans.flatMap((p, i) =>
      (p?.proposals || []).map((v) => frames[i].group + "/" + v.key),
    );
    let transforms = 0,
      variantDiff = 0;
    if (deep) {
      const factsOf = (gs) =>
        JSON.stringify(
          gs.flatMap((g) =>
            g.blocks.flatMap(
              (b) =>
                b.semantics?.relations
                  ?.filter((e) => e.status === "confirmed")
                  .map((e) => [e.kind, e.labels, e.observations]) ?? [],
            ),
          ),
        );
      const baseline = factsOf(groups);
      const newline = md.includes("\r\n")
        ? md.replaceAll("\r\n", "\n")
        : md.replace(/\r?\n/g, "\r\n");
      if (newline !== md) {
        const changed = await parseNote(
          newline,
          vault,
          settings,
          undefined,
          file,
        );
        transforms++;
        variantDiff += Number(baseline !== factsOf(changed));
      }
    }
    // Only ordinal block bounds and pass bits are compared, in volatile RAM
    // for the same sample position. Never publish them with aggregate output.
    const costs=deck.__cost??[];
    const sum=k=>costs.reduce((n,a)=>n+a[k],0);
    const max=k=>costs.reduce((n,a)=>Math.max(n,a[k]),0);
    if(compareWindows){
      const boundaries=new Map();
      for(const [i,list] of (deck.__boundaries??[]).entries()){
        if(Array.isArray(list))boundaries.set(frames[i]?.group,list);
      }
      window.__intervals=frames.flatMap((frame,i)=>{
        const r=deck.slideReviews?.[i],cuts=boundaries.get(frame.group);
        if(!r||!deck.__body?.[i]||![frame.group,r.first,r.end].every(Number.isSafeInteger))return [];
        const safe=cuts!==undefined&&!r.slices?.length&&r.phase==="final"&&
          !["protected","violation"].includes(r.status)&&!r.reasons?.includes("independent-purposes");
        const proved=safe&&r.status==="pass"&&r.answerCount===1&&["decision","claim","question"].includes(r.purpose);
        return [[frame.group,r.first,r.end,Number(proved),Number(safe),...(cuts??[]).filter(v=>v>=r.first&&v<r.end)]];
      });
    }
    const countReview=(status,re)=>deck.slideReviews?.filter(x=>x?.status===status&&x.reasons.some(r=>re.test(r))).length??0;
    return {
      decks: 1,
      thinBody:frames.filter((x,i)=>x.thin&&deck.__body?.[i]).length,
      bodyPages:deck.__body?.filter(Boolean).length??0,
      generated:sum(0),shortlist:sum(1),probes:sum(2),rechecked:sum(3),carry:sum(4),
      maxStates:max(5),maxProbes:max(2),maxRetained:max(1),nativeTrials:sum(6),resumes:sum(7),unmeasured:sum(8),
      budgetOverruns:costs.filter(a=>a[1]>64||a[2]+a[6]>8).length,
      reviewConflict:countReview("violation",/^(?:conflicting-purposes)/),
      reviewMissing:countReview("violation",/^(?:evidence-missing|peer-missing)/),
      reviewOwnership:countReview("violation",/^(?:evidence-misbound|qualifier-misbound)/),
      reviewCondition:countReview("violation",/^(?:qualifier-missing|qualifier-unreadable)/),
      reviewHierarchy:countReview("violation",/^(?:unequal-peers|competing-focus|hierarchy-|scope-expanded|scope-narrowed)/),
      reviewChart:countReview("violation",/^(?:recipe:|veto:|wrong-window|wrong-focus|missing-focus)/),
      reviewUnknownTask:countReview("unknown",/^(?:unresolved-intent)/),
      reviewUnknownMain:countReview("unknown",/^(?:primary-unobserved)/),
      pages: frames.length,
      reviewPass:deck.slideReviews?.filter(x=>x?.status==="pass").length??0,
      reviewProtected:deck.slideReviews?.filter(x=>x?.status==="protected").length??0,
      reviewUnknown:deck.slideReviews?.filter(x=>x?.status==="unknown").length??0,
      reviewViolation:deck.slideReviews?.filter(x=>x?.status==="violation").length??0,
      repeatedGrammar:deck.plans.filter((p,i)=>i&&p?.decision?.grammar&&p.decision.grammar===deck.plans[i-1]?.decision?.grammar).length,
      pairs,thinPairs,pairContinuations,packed,packedCells,
      origins: source.size,
      lost,
      unmapped,
      invalid: invalid.length,
      tagsUnavailable: unavailable,
      protectedFailures,
      longUnits,
      networkRefs: badNetwork,
      blockedStorage: window.privateBlocked || 0,
      tables: tables.length,
      tableRows: tables.reduce((n, t) => n + t.rows.length, 0),
      tableFailure,
      codeBlocks: codes.length,
      codeWarnings: Number(codeMismatch),
      proseWarnings,
      listItems: blocks.filter((b) => b.kind === "list").length,
      checkedImages: expected,
      images: actualImages.length,
      imageErrors,
      missingImages,
      smallImages: cover(frames, "imageMin"),
      missingReferences: absent,
      externalImages: remoteImages,
      fallback,
      fallbackGaps: Math.max(0, absent - fallback),
      confirmed: evidence.length,
      suggested: suggested.length,
      rejected: rejected.length,
      offered: proposals,
      unknownChoices: allProps.filter((x) => !targets.includes(x)).length,
      values: observations,
      valueWarnings: mismatch,
      labels: keyword,
      labelWarnings: keyword - matches,
      supportErrors,
      sequences: evidence.filter((x) => x.kind === "sequence").length,
      comparisons: evidence.filter((x) => x.kind === "comparison").length,
      timelines: evidence.filter((x) => x.kind === "time").length,
      hierarchies: evidence.filter((x) => x.kind === "hierarchy").length,
      collapsedPages,
      overflowPages: new Set(overflow.map((x) => x.page)).size,
      overlapPages: new Set(overlap.map((x) => x.page)).size,
      ...diag,
      ...shape,
      thinPages: cover(frames, "thin"),
      transforms,
      variantDiff,
      repeatChecks: Number(repeat > 1),
      repeatFailure: Number(new Set(hashes).size > 1),
      staleCache: cache.filter((x) => x !== "disabled").length,
      ms: times[0],
    };
  } finally {
    surface.remove();
  }
}
