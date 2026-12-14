// R-046 / P-023 / AC-2305. Windows, Node 24. Run only in the prepared,
// already trusted, single-plugin Obsidian-Lab. Close the lab before starting.
// node scripts/benchmark-v4.mjs --lab <Obsidian-Lab> --v2 <public-479454826> --v4 <staged-alpha> [--dev --rounds 1]
// Run the complete comparison only after the corpus and review build are frozen.
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import {
  existsSync,
  lstatSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  realpathSync,
  writeFileSync,
} from "node:fs";
import { basename, join, relative, resolve } from "node:path";
import { setTimeout as sleep } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { parseArgs } from "node:util";
import { chromium } from "playwright-core";

const root = fileURLToPath(new URL("../", import.meta.url));
const id = "achmage-slides-ultra";
const files = ["main.js", "styles.css", "manifest.json"];
const sha = (data) => createHash("sha256").update(data).digest("hex");
const baseline =
  "57b00cdd3a65e9e93294dadf890c3b3211334aa4257c6133e9dafbbcb52cf30d";
const debug = process.env.ASU_BENCH_DEBUG === "1";
let phase = "preflight",
  diagnosed;
function diagnostic(error) {
  if (!debug || diagnosed === error) return;
  diagnosed = error;
  try {
    let folder = root;
    for (const item of ["build", "v4", "bench"]) {
      folder = join(folder, item);
      if (!existsSync(folder)) mkdirSync(folder);
      local(folder, true);
    }
    const file = join(folder, "error.txt");
    if (existsSync(file)) local(file, false, true);
    writeFileSync(
      file,
      new Date().toISOString() +
        " " +
        phase +
        "\n" +
        String(error?.stack ?? error) +
        "\n",
      { flag: existsSync(file) ? "a" : "ax" },
    );
  } catch {
    console.error("Unable to record the local diagnostic.");
  }
}
const usage =
  "--lab <Obsidian-Lab> --v2 <public-479454826> --v4 <staged-alpha> [--dev --rounds 1]";

function check(ok, message) {
  if (!ok) throw new Error("Benchmark: " + message);
}
export function options(args) {
  const { values } = parseArgs({
    args,
    options: {
      lab: { type: "string" },
      v2: { type: "string" },
      v4: { type: "string" },
      dev: { type: "boolean", default: false },
      rounds: { type: "string", default: "5" },
    },
  });
  check(values.lab && values.v2 && values.v4, usage);
  check(
    /^[1-5]$/.test(values.rounds) && (values.dev || values.rounds === "5"),
    "use five rounds for the frozen corpus",
  );
  const lab = resolve(values.lab);
  check(
    basename(lab) === "Obsidian-Lab",
    "expected an isolated Obsidian-Lab directory",
  );
  return { ...values, lab, rounds: Number(values.rounds) };
}

// Canonical paths also reject a junction in an intermediate directory.
// No shared writable links are allowed, including hard links to another installation.
function local(path, directory = false, writable = false) {
  const stat = lstatSync(path);
  check(
    !stat.isSymbolicLink() &&
      (directory ? stat.isDirectory() : stat.isFile()) &&
      !relative(resolve(path), realpathSync.native(path)) &&
      (!writable || stat.nlink === 1),
    "expected a regular local lab path",
  );
  return path;
}
const read = (path) => readFileSync(local(path));
const json = (path) =>
  JSON.parse(
    read(path)
      .toString("utf8")
      .replace(/^\uFEFF/, ""),
  );
const only = (list, expected) => list.length === 1 && list[0] === expected;

function stage(path, version) {
  const dir = local(resolve(path), true);
  const data = Object.fromEntries(
    files.map((file) => [file, read(join(dir, file))]),
  );
  const manifest = JSON.parse(
    data["manifest.json"].toString("utf8").replace(/^\uFEFF/, ""),
  );
  const hashes = Object.fromEntries(
    files.map((file) => [file, sha(data[file])]),
  );
  check(
    manifest.id === id && data["styles.css"].length && data["main.js"].length,
    "stage three intact plugin assets",
  );
  if (version === 2) {
    check(
      manifest.version === "2.0.0" && hashes["main.js"] === baseline,
      "expected the public 2.0.0 release bundle",
    );
  } else {
    check(
      /^4\.0\.0-alpha(?:[.-][0-9a-z.-]+)?$/i.test(manifest.version),
      "expected a 4.0.0-alpha review bundle",
    );
  }
  return { dir, data, hashes, manifest };
}

function preflight(lab) {
  check(
    process.platform === "win32" &&
      /^[a-z]:\\/i.test(lab) &&
      basename(local(lab, true)) === "Obsidian-Lab",
    "only a local Windows lab is supported",
  );
  const vault = local(join(lab, "Slides Test"), true);
  const profile = local(join(lab, "Roaming", "obsidian"), true);
  if (existsSync(join(lab, "Local"))) local(join(lab, "Local"), true);
  const entries = Object.values(json(join(profile, "obsidian.json")).vaults);
  check(
    entries.length === 1 &&
      entries[0].open === true &&
      !relative(vault, resolve(entries[0].path)),
    "the lab profile must open only Slides Test",
  );
  const config = join(vault, ".obsidian");
  const plugins = local(join(config, "plugins"), true);
  check(
    only(readdirSync(plugins), id) &&
      only(json(join(config, "community-plugins.json")), id),
    "only Slides Ultra may be installed and enabled",
  );
  const target = local(join(plugins, id), true);
  for (const file of files) local(join(target, file), false, true);
  check(
    json(join(target, "manifest.json")).id === id,
    "unexpected installed plugin",
  );
  return { vault, profile, target };
}

export function corpus(dev) {
  return (dev ? ["dev"] : ["dev", "blind"]).flatMap((set) => {
    const dir = local(join(root, "examples", "v4", set), true);
    const names = readdirSync(dir)
      .filter((f) => f.endsWith(".md"))
      .sort();
    check(
      names.length === 4,
      "each corpus partition must contain exactly four Markdown files",
    );
    return names.map((file) => {
      const input = read(join(dir, file));
      const md = input.toString("utf8");
      check(md.trim() && Buffer.from(md).equals(input), "invalid UTF-8 corpus");
      return {
        name: set + "/" + file,
        title: basename(file, ".md"),
        md,
        bytes: input.length,
        sha256: sha(input),
      };
    });
  });
}

// Preserve the original title and every byte outside the selected insertion.
// Pick a prose line near the middle, away from tables, lists, fences and frontmatter.
export function variants(md) {
  let fence = "",
    frontmatter = false;
  const prose = [];
  for (const line of md.matchAll(/^[^\r\n]+/gm)) {
    const text = line[0].replace(/^\uFEFF/, "");
    if (!line.index && /^---\s*$/.test(text)) frontmatter = true;
    if (frontmatter) {
      if (line.index && /^(---|\.\.\.)\s*$/.test(text)) frontmatter = false;
      continue;
    }
    const marker = text.match(/^\s*([~]{3,}|[\x60]{3,})/);
    if (marker) {
      if (!fence) fence = marker[1];
      else if (marker[1].startsWith(fence)) fence = "";
      continue;
    }
    if (!fence && /^[\p{L}]/u.test(text) && !text.includes("|"))
      prose.push(line);
  }
  check(prose.length > 0, "no ordinary prose line for a controlled edit");
  const center = prose[Math.floor(prose.length / 2)];
  const at = center.index + center[0].trimEnd().length;
  const edit = md.slice(0, at) + " 기록을 다시 확인했다." + md.slice(at);
  const intro = "## 추가 확인\n\n기록의 첫 항목을 확인했다.\n\n";
  const start = edit.match(
    /^\uFEFF?(?:---\r?\n[\s\S]*?\r?\n(?:---|\.\.\.)\s*\r?\n)?(?:#\s[^\r\n]*\r?\n(?:\r?\n)*)?/,
  )[0].length;
  const prefix =
    edit.slice(0, start) +
    intro.replaceAll("\n", md.includes("\r\n") ? "\r\n" : "\n") +
    edit.slice(start);
  return { edit, prefix };
}

export function* schedule(count, rounds) {
  for (let round = 1; round <= rounds; round++) {
    for (let offset = 0; offset < count; offset++) {
      const index = (offset + round - 1) % count;
      const order = (round + index) % 2 ? [2, 4] : [4, 2];
      for (const version of order) yield { index, round, version };
    }
  }
}

// This handle stays in the verified renderer. Capture the real registered view
// factory for this plugin without opening a workspace tab or reading a note.
// During enable only, supply fresh defaults and absorb the migration save in
// memory. Restore every host method synchronously on success or exception.
function laboratory({ vault, id }) {
  const host = window.app;
  const manager = host.plugins;
  const normalize = (s) =>
    s.replaceAll("/", "\\").replace(/\\+$/, "").toLowerCase();
  function verify() {
    if (
      window.app !== host ||
      normalize(host.vault.adapter.getBasePath()) !== normalize(vault) ||
      Object.keys(manager.manifests).join(",") !== id ||
      Object.keys(manager.plugins).some((key) => key !== id) ||
      normalize(manager.manifests[id].dir) !== ".obsidian\\plugins\\" + id
    )
      throw Error("Benchmark: lab identity changed");
  }
  verify();
  const plugin = manager.plugins[id];
  if (
    !plugin ||
    !host.workspace.layoutReady ||
    host.workspace.getLeavesOfType("achmage-slide-preview").length
  )
    throw Error(
      "Benchmark: start with the plugin enabled and preview tabs closed",
    );
  const base = Object.getPrototypeOf(Object.getPrototypeOf(plugin));
  const dir = manager.manifests[id].dir;
  return {
    host,
    verify,
    id,
    async disable() {
      verify();
      if (manager.plugins[id]) await manager.disablePlugin(id);
      if (manager.plugins[id]) throw Error("Benchmark: plugin did not unload");
      this.factory = null;
    },
    async enable(manifest) {
      verify();
      if (manifest.id !== id || manager.plugins[id])
        throw Error("Benchmark: unexpected activation");
      manager.manifests[id] = { ...manifest, dir };
      const original = new Map();
      const lab = this;
      function intercept(name, own) {
        const descriptor = Object.getOwnPropertyDescriptor(base, name);
        if (!descriptor?.writable || typeof descriptor.value !== "function")
          throw Error("Benchmark: unsupported Obsidian plugin interface");
        original.set(name, descriptor);
        base[name] = function (...args) {
          if (this.app === host && this.manifest?.id === id)
            return own.call(this, ...args);
          return descriptor.value.apply(this, args);
        };
      }
      try {
        intercept("loadData", async () => null);
        intercept("saveData", async () => undefined);
        intercept("registerView", function (type, factory) {
          if (type === "achmage-slide-preview") lab.factory = factory;
          return original.get("registerView").value.call(this, type, factory);
        });
        await manager.enablePlugin(id);
      } finally {
        for (const [name, descriptor] of original)
          Object.defineProperty(base, name, descriptor);
      }
      const active = manager.plugins[id];
      if (
        !this.factory ||
        active?.manifest.version !== manifest.version ||
        !active.renderer?.renderMeasured ||
        (manifest.version.startsWith("4.") &&
          (active.settings.layoutEngine !== "semantic" ||
            active.settings.typographyMode !== "auto" ||
            active.settings.density !== "adaptive"))
      )
        throw Error(
          "Benchmark: requested release did not register its production viewer",
        );
      this.verify();
      const {
        defaultTheme,
        baseFontSize,
        typographicScale,
        headingDivider,
        motion,
        cacheLayouts,
        layoutEngine,
        typographyMode,
        density,
      } = active.settings;
      return {
        defaultTheme,
        baseFontSize,
        typographicScale,
        headingDivider,
        motion,
        cacheLayouts,
        layoutEngine,
        typographyMode,
        density,
      };
    },
  };
}

// Executed inside Obsidian. The real view supplies the two release-specific
// renderMeasured options, refresh delays, first-section mount, patch and flags.
// File contents and host events are the only virtual inputs. Use an isolated
// IndexedDB namespace so the normal 25-entry LRU cannot evict other lab notes.
async function trial(lab, { sourcePath, title, md, edit, prefix, version }) {
  lab.verify();
  const host = lab.host;
  const plugin = host.plugins.plugins[lab.id];
  const check = (value, message) => {
    if (!value) throw Error("Benchmark: " + message);
  };
  const now = () => performance.now();
  const file = { basename: title, path: sourcePath, extension: "md" };
  const events = new Map();
  const on = (name, fn) => events.set(name, fn);
  let stored = md;
  const vault = {
    on,
    getName: () => host.vault.getName(),
    getFiles: () => [],
    adapter: {
      getBasePath: () => host.vault.adapter.getBasePath() + "/benchmark-v4",
    },
    getAbstractFileByPath: (name) => (name === sourcePath ? file : null),
    read: async (f) => {
      check(f === file, "unexpected source request");
      return stored;
    },
  };
  const workspace = {
    on,
    getActiveFile: () => null,
    getLeavesOfType: () => [],
  };
  const app = { vault, workspace };
  const root = document.createElement("div");
  root.style.cssText =
    "position:fixed;inset:0;z-index:2147483647;width:100vw;height:100vh";
  root.append(document.createElement("div"), document.createElement("div"));
  root.lastElementChild.style.height = "100%";
  // ItemView's constructor installs its drag/drop handlers from the real App.
  // Retain the host only during construction, never attach to the source leaf.
  const leaf = Object.create(
    host.workspace.getMostRecentLeaf() ?? Object.prototype,
    {
      app: { value: host },
      containerEl: { value: root },
    },
  );
  const view = lab.factory(leaf);
  const render = view.renderCurrentFile.bind(view);
  const renderer = Object.create(plugin.renderer);
  const scoped = Object.create(plugin, { renderer: { value: renderer } });
  Object.defineProperties(view, {
    app: { value: app },
    containerEl: { value: root },
    registerEvent: { value: () => {} },
    plugin: { value: scoped },
  });
  document.body.append(root);
  try {
    await view.onOpen();
    const frame = view.iframe;
    view.currentFile = file;
    check(
      frame?.isConnected && events.has("modify"),
      "preview hooks unavailable",
    );
    const doc = () => frame.contentDocument;
    const active = (d) =>
      d.querySelector("#stage > .slide:not([hidden]) > .sheet");
    const slides = (d) =>
      Array.from(d.querySelectorAll("#stage > .slide > .sheet"));
    const paint = async (d) => {
      const win = d.defaultView;
      await new Promise((done, reject) => {
        const timeout = setTimeout(
          () => reject(Error("Benchmark: frame paint timeout")),
          10000,
        );
        d.fonts.ready.then(() => {
          if (win && d === doc())
            win.requestAnimationFrame(() =>
              win.requestAnimationFrame(() => {
                clearTimeout(timeout);
                done();
              }),
            );
        });
      });
      const box = active(d)?.getBoundingClientRect();
      check(
        d === doc() &&
          !d.hidden &&
          box?.width > 0 &&
          box.height > 0 &&
          d.querySelector("#count")?.textContent,
        "player did not paint visibly",
      );
      return now();
    };
    const canUse = (d) =>
      !frame.inert &&
      !d.querySelector("#find")?.disabled &&
      !!d.querySelector("#find")?.onclick;
    async function memory() {
      const proc = window.process;
      const info = await proc?.getProcessMemoryInfo?.().catch(() => null);
      return {
        rendererPrivateKiB: info?.private ?? null,
        rendererRssKiB: proc?.memoryUsage?.().rss / 1024 || null,
        jsHeapKiB: performance.memory?.usedJSHeapSize / 1024 || null,
      };
    }
    async function measure(name, text, change = false) {
      const old = doc();
      const previous = new Set(slides(old));
      let loads = 0,
        deck,
        renderStart,
        renderEnd,
        firstSection,
        firstVisible,
        firstUsable;
      let finish, fail;
      const completed = new Promise((resolve, reject) => {
        finish = resolve;
        fail = reject;
      });
      const timer = setTimeout(
        () => fail(Error("Benchmark: preview timed out at " + name)),
        60000,
      );
      function loaded() {
        const d = doc();
        if (!d?.querySelector("#stage")) return;
        loads++;
        // Observe a genuinely presented frame without blocking further pagination.
        if (name === "cold" && version === 4) {
          paint(d).then(
            (time) => {
              firstVisible ??= time;
              if (canUse(d)) firstUsable ??= time;
            },
            () => {},
          ); // A rejected partial may be replaced by the complete frame.
        }
        if (version === 2 && deck) finish();
      }
      frame.addEventListener("load", loaded);
      renderer.renderMeasured = async (input, store, opts) => {
        check(
          input === text &&
            store === vault &&
            opts.sourcePath === sourcePath &&
            opts.editable &&
            !!opts.livePreview === (version === 4),
          "render contract mismatch",
        );
        renderStart = now();
        const first = opts.onFirstSection;
        if (first)
          opts.onFirstSection = (state) => {
            firstSection = { pages: state.pages.length, ms: now() - start };
            return first(state);
          };
        deck = await plugin.renderer.renderMeasured(input, store, opts);
        renderEnd = now();
        return deck;
      };
      view.renderCurrentFile = async () => {
        try {
          await render();
          check(
            deck?.slideCount > 0 && !/^Error/i.test(view.statusEl.textContent),
            "production preview failed during " + name,
          );
          if (version === 4) finish();
        } catch (error) {
          fail(error);
        }
      };
      stored = text;
      const start = now();
      try {
        if (change) events.get("modify")(file);
        else void view.renderCurrentFile();
        await completed;
        const d = doc();
        const end = await paint(d);
        const current = slides(d);
        check(
          canUse(d) && current.length === deck.slideCount,
          "incomplete player",
        );
        if (version === 2)
          check(old !== d && loads === 1, "2.0 did not replace the iframe");
        if (version === 4)
          check(
            deck.preview &&
              d.body.dataset.path === sourcePath &&
              typeof d.defaultView.achmagePatch === "function",
            "4.0 live preview unavailable",
          );
        const stats = deck.layoutStats;
        if (name === "cold")
          check(stats.storage === "miss", "expected cold cache miss");
        if (name === "warm")
          check(
            stats.storage === "hit" && !stats.measured,
            "warm rerun missed",
          );
        if (change) {
          check(stats.storage !== "hit", "changed source was not recomputed");
          check(
            d
              .getElementById("stage")
              .textContent.replace(/\s/g, "")
              .includes(
                name === "edit"
                  ? "기록을다시확인했다"
                  : "기록의첫항목을확인했다",
              ),
            "edited text missing from displayed deck",
          );
        }
        return {
          ms: end - start,
          renderToPaintMs: end - renderStart,
          delayMs: renderStart - start,
          renderMs: renderEnd - renderStart,
          ...(name === "cold" && {
            firstSection,
            firstVisibleMs: (firstVisible ?? end) - start,
            firstUsableMs: (firstUsable ?? end) - start,
          }),
          // Content amount is a diagnostic. Coverage is checked separately
          // against the source, since text in diagrams can repeat a label.
          content: {
            characters: current.reduce(
              (n, s) =>
                n +
                s.querySelector(".area").textContent.replace(/\s/g, "").length,
              0,
            ),
            rows: d.querySelectorAll("#stage .area tbody tr").length,
            figures: d.querySelectorAll("#stage .area figure").length,
          },
          pages: current.length,
          sections: d.querySelectorAll("#sections button").length,
          loads,
          sameDocument: d === old,
          retainedSheets: current.filter((s) => previous.has(s)).length,
          cache: {
            storage: stats.storage,
            measured: stats.measured,
            reused: stats.reused,
            held: stats.held,
          },
          memory: await memory(),
        };
      } finally {
        clearTimeout(timer);
        frame.removeEventListener("load", loaded);
      }
    }
    const viewport = [
      frame.clientWidth,
      frame.clientHeight,
      window.devicePixelRatio,
    ];
    const before = await memory();
    const cold = await measure("cold", md);
    const d = doc(),
      nextMs = [],
      menuMs = [];
    const button = (name) => d.getElementById(name);
    for (let i = 0; i < 4; i++) {
      const prior = active(d);
      check(!button("next").disabled, "at least two pages required");
      button("next").focus({ preventScroll: true });
      const nextStart = now();
      button("next").click();
      nextMs.push((await paint(d)) - nextStart);
      check(active(d) !== prior, "next did not navigate");
      button("prev").click();
      await paint(d);
      check(active(d) === prior, "failed to return to original slide");
      const menuStart = now();
      button("find").click();
      menuMs.push((await paint(d)) - menuStart);
      check(
        button("index").open &&
          button("index").getBoundingClientRect().width > 0 &&
          button("results").children.length > 0,
        "slide index did not open",
      );
      button("index").close();
      await paint(d);
    }
    const warm = await measure("warm", md);
    check(warm.pages === cold.pages, "warm page count changed");
    const modified = await measure("edit", edit, true);
    const inserted = await measure("prefix", prefix, true);
    return {
      viewport,
      before,
      cold,
      nextMs,
      menuMs,
      warm,
      edit: modified,
      prefix: inserted,
    };
  } finally {
    try {
      await view.onClose();
    } finally {
      root.remove();
    }
  }
}

export function median(values) {
  const sorted = values.toSorted((a, b) => a - b);
  const n = sorted.length;
  check(n && sorted.every(Number.isFinite), "missing measurement");
  return (sorted[Math.floor((n - 1) / 2)] + sorted[Math.floor(n / 2)]) / 2;
}
export function p95(values) {
  check(
    values.length && values.every(Number.isFinite),
    "missing input measurement",
  );
  return values.toSorted((a, b) => a - b)[Math.ceil(0.95 * values.length) - 1];
}
const rounded = (n) => Math.round(n * 100) / 100;
const metrics = {
  firstVisible: (r) => r.cold.firstVisibleMs,
  firstUsable: (r) => r.cold.firstUsableMs,
  fullLayout: (r) => r.cold.renderMs,
  fullPaint: (r) => r.cold.ms,
  edit: (r) => r.edit.ms,
  editRenderToPaint: (r) => r.edit.renderToPaintMs,
  prefix: (r) => r.prefix.ms,
  prefixRenderToPaint: (r) => r.prefix.renderToPaintMs,
  warm: (r) => r.warm.ms,
  warmRender: (r) => r.warm.renderMs,
};
const targets = {
  firstVisible: 30,
  firstUsable: 30,
  fullLayout: 15,
  fullPaint: 15,
  edit: 25,
  prefix: 50,
  warm: 0,
};

function compare(rows) {
  const groups = [2, 4].map((version) =>
    rows.filter((r) => r.version === version),
  );
  const medianMs = {};
  for (const [key, select] of Object.entries(metrics)) {
    const [a, b] = groups.map((g) => median(g.map(select)));
    check(a > 0 && b >= 0, "invalid duration");
    const target = targets[key];
    medianMs[key] = {
      v2: rounded(a),
      v4: rounded(b),
      reductionPct: rounded((100 * (a - b)) / a),
      ...(target != null && {
        targetPct: target,
        met: 100 * (a - b) >= target * a,
      }),
    };
  }
  const inputP95Ms = {};
  for (const event of ["nextMs", "menuMs"]) {
    const [a, b] = groups.map((g) => p95(g.flatMap((r) => r[event])));
    inputP95Ms[event] = { v2: rounded(a), v4: rounded(b), met: b <= 100 };
  }
  const counts = groups.map((g) => {
    const entries = g.flatMap((r) => [r.cold, r.warm, r.edit, r.prefix]);
    const memory = {};
    for (const key of ["rendererPrivateKiB", "rendererRssKiB", "jsHeapKiB"]) {
      const samples = entries.map((v) => v.memory[key]).filter(Number.isFinite);
      memory[key] = samples.length
        ? { median: rounded(median(samples)), maxSample: Math.max(...samples) }
        : null;
    }
    return {
      version: g[0].version,
      trials: g.length,
      next: g.flatMap((r) => r.nextMs).length,
      menu: g.flatMap((r) => r.menuMs).length,
      coldPages: median(g.map((r) => r.cold.pages)),
      content: {
        characters: median(g.map((r) => r.cold.content.characters)),
        rows: median(g.map((r) => r.cold.content.rows)),
        figures: median(g.map((r) => r.cold.content.figures)),
      },
      maxMs: Object.fromEntries(
        Object.entries(metrics).map(([key, select]) => [
          key,
          rounded(Math.max(...g.map(select))),
        ]),
      ),
      warmHits: g.filter((r) => r.warm.cache.storage === "hit").length,
      iframeLoads: entries.reduce((s, e) => s + e.loads, 0),
      retainedSheets: entries.reduce((s, e) => s + e.retainedSheets, 0),
      measured: entries.reduce((s, e) => s + e.cache.measured, 0),
      reused: entries.reduce((s, e) => s + e.cache.reused, 0),
      memory,
    };
  });
  const met = [...Object.values(medianMs), ...Object.values(inputP95Ms)].every(
    (m) => m.met !== false,
  );
  return { medianMs, inputP95Ms, counts, met };
}

export function summarize({ dev, rounds, inputs, samples }) {
  const plan = [...schedule(inputs.length, rounds)];
  check(
    plan.length === samples.length &&
      plan.every(
        ({ index, round, version }, i) =>
          samples[i].name === inputs[index].name &&
          samples[i].round === round &&
          samples[i].version === version,
      ),
    "incomplete or unpaired observations",
  );
  check(
    new Set(samples.map((r) => JSON.stringify(r.viewport))).size === 1,
    "viewport changed",
  );
  const documents = inputs.map(({ name }) => ({
    name,
    ...compare(samples.filter((r) => r.name === name)),
  }));
  const overall = compare(samples);
  const longNames = new Set(
    inputs.filter((r) => r.characters >= 15000).map((r) => r.name),
  );
  check(
    longNames.size === (dev ? 1 : 2),
    "expected one independent report in each partition",
  );
  const reports = compare(samples.filter((r) => longNames.has(r.name)));
  return {
    decision: dev
      ? "DEV_ONLY"
      : reports.met && overall.met && documents.every((d) => d.met)
        ? "MET"
        : "HOLD",
    reports,
    overall,
    documents,
  };
}

const method = [
  "Real registered SlidePreviewView and NoteRenderer in one isolated desktop process. Both versions start from bundled defaults. The synthetic vault supplies only the measured text, event callbacks and an isolated IndexedDB namespace.",
  "Each document gets paired 2/4 then 4/2 runs in alternating rounds. A cold run uses a unique source key. The application, OS, fonts and engine are not cold-started for each sample.",
  "Visible and usable are sampled after font readiness and two iframe animation frames. Usable additionally requires a non-inert player with the search index wired. Frame timestamps estimate presentation, without a hardware display probe.",
  "Full layout ends at renderMeasured resolution. Full paint ends after the complete deck has been mounted or patched and painted. First section callback time alone never counts as paint.",
  "One unchanged refresh, one middle prose edit and one new leading section after the title. Edit and prefix start at the vault modify event and include the shipped refresh delay. Render-to-paint starts at renderer invocation. No disk I/O or editor autosave time.",
  "Four DOM clicks each on Next and the slide index per trial. Actual page change or open dialog is verified after two iframe animation frames. This excludes hardware input latency and animation completion.",
  "Nearest-rank input p95. Medians and percent changes computed before rounding, over the 15,000+ character reports, all trials and separately per document. No outliers removed. Each measured target must hold per document and overall. Development runs have no release decision.",
  "Memory is sampled in the shared renderer after each phase. Private and RSS depend on Electron APIs. JS heap is a separate estimate. Values include the host, caches and GC effects, not isolated plugin allocation or a process peak.",
];

async function connect(child, profile, started) {
  const endpoint = join(profile, "DevToolsActivePort");
  for (let attempt = 0; attempt < 120; attempt++) {
    check(
      child.exitCode === null && child.pid,
      "dedicated lab process unavailable",
    );
    if (
      existsSync(endpoint) &&
      lstatSync(local(endpoint)).mtimeMs >= started - 1
    ) {
      const [port, path] = read(endpoint)
        .toString("utf8")
        .trim()
        .split(/\r?\n/);
      if (
        /^\d+$/.test(port) &&
        +port <= 65535 &&
        /^\/devtools\/browser\/[a-f0-9-]+$/i.test(path)
      )
        return chromium.connectOverCDP("ws://127.0.0.1:" + port + path, {
          timeout: 12000,
        });
    }
    await sleep(150);
  }
  throw Error("Benchmark: no fresh isolated lab endpoint");
}

async function run(opts) {
  const { lab, dev, rounds } = opts;
  const { profile, vault, target } = preflight(lab);
  const stages = { 2: stage(opts.v2, 2), 4: stage(opts.v4, 4) };
  for (const { dir } of Object.values(stages))
    check(
      relative(target, dir),
      "stage the inputs outside the installed plugin",
    );
  const corpusFiles = corpus(dev);
  const all = corpusFiles.map((doc) => ({ ...doc, ...variants(doc.md) }));
  const executable = local(
    join(process.env.ProgramFiles, "Obsidian", "Obsidian.exe"),
  );
  const output = join(root, "build", "v4", "bench", dev ? "dev" : "");
  mkdirSync(output, { recursive: true });
  local(output, true);
  const save = (name, value) => {
    const path = join(output, name + ".json");
    if (existsSync(path)) local(path, false, true);
    writeFileSync(path, JSON.stringify(value, null, 2) + "\n");
  };
  const record = {
    research: "R-046",
    plan: "P-023",
    acceptance: "AC-2305",
    dev,
    rounds,
    method,
    started: new Date().toISOString(),
    status: "running",
    inputs: corpusFiles.map(({ name, md, bytes, sha256 }) => ({
      name,
      characters: [...md].length,
      bytes,
      sha256,
    })),
    stages: Object.values(stages).map(({ manifest, hashes }) => ({
      version: manifest.version,
      hashes,
    })),
    samples: [],
  };
  save("results", record);
  save("summary", { decision: "INCOMPLETE" });
  const runKey = randomUUID();
  const started = Date.now();
  const child = spawn(
    executable,
    [
      "--user-data-dir=" + profile,
      "--remote-debugging-address=127.0.0.1",
      "--remote-debugging-port=0",
      "--disable-background-networking",
      "--disable-component-update",
      "--no-first-run",
      "--disable-sync",
      "--host-resolver-rules=MAP * ~NOTFOUND",
    ],
    {
      windowsHide: true,
      stdio: "ignore",
      env: {
        ...process.env,
        APPDATA: join(lab, "Roaming"),
        LOCALAPPDATA: join(lab, "Local"),
      },
    },
  );
  child.on("error", () => {});
  let browser,
    page,
    control,
    changed = false,
    installed,
    errors = 0,
    interrupted = false;
  const interrupt = () => {
    interrupted = true;
  };
  process.on("SIGINT", interrupt);
  process.on("SIGTERM", interrupt);
  function copy(version) {
    check(preflight(lab).target === target, "lab installation changed");
    changed = true;
    for (const file of files) {
      const path = local(join(target, file), false, true);
      writeFileSync(path, stages[version].data[file]);
      check(
        sha(read(path)) === stages[version].hashes[file],
        "asset verification failed",
      );
    }
  }
  async function activate(version) {
    phase = "disable plugin before v" + version;
    await control.evaluate((c) => c.disable());
    installed = undefined;
    phase = "copy v" + version;
    copy(version);
    phase = "enable v" + version;
    const settings = await control.evaluate(
      (c, manifest) => c.enable(manifest),
      stages[version].manifest,
    );
    record.stages.find(
      (s) => s.version === stages[version].manifest.version,
    ).settings = settings;
    installed = version;
  }
  try {
    phase = "launch lab";
    browser = await connect(child, profile, started);
    const cdp = await browser.newBrowserCDPSession();
    const { processInfo } = await cdp.send("SystemInfo.getProcessInfo");
    check(
      processInfo.some((p) => p.type === "browser" && p.id === child.pid),
      "debugging endpoint does not belong to this launch",
    );
    check(
      browser.contexts().length === 1,
      "expected exactly one browser context",
    );
    const [ctx] = browser.contexts();
    await ctx.route(/^https?:/, (route) => route.abort());
    for (let i = 0; i < 120 && !ctx.pages().length; i++) await sleep(150);
    check(ctx.pages().length === 1, "expected one lab window");
    const [candidate] = ctx.pages();
    await candidate.waitForFunction(
      (key) =>
        window.app?.workspace?.layoutReady &&
        window.app.plugins.plugins[key]?.renderer,
      id,
      { timeout: 25000 },
    );
    phase = "verify lab";
    control = await candidate.evaluateHandle(laboratory, { vault, id });
    page = candidate;
    page.on("pageerror", () => {
      errors++;
    });
    record.runtime = await page.evaluate(() => {
      let obsidian = null;
      try {
        obsidian = window.require?.("obsidian")?.apiVersion ?? null;
      } catch {
        /* A host may scope require() to plugin modules. */
      }
      return {
        obsidian,
        electron: window.process?.versions?.electron ?? null,
        chrome: window.process?.versions?.chrome ?? null,
      };
    });
    for (const { index, round, version } of schedule(all.length, rounds)) {
      check(!interrupted, "interrupted before the next trial");
      check(
        ctx.pages().length === 1 && ctx.pages()[0] === page,
        "lab window changed",
      );
      const doc = all[index];
      console.log("Round", round, doc.name, "v" + version);
      if (installed !== version) await activate(version);
      phase = "trial " + doc.name + " v" + version;
      const sample = await control.evaluate(trial, {
        ...doc,
        sourcePath:
          "bench-" + runKey + "-" + round + "-" + index + "-" + version + ".md",
        version,
      });
      check(!errors, "an uncaught exception occurred in the preview");
      record.samples.push({ name: doc.name, round, version, ...sample });
      save("results", record);
    }
  } catch (error) {
    diagnostic(error);
    throw error;
  } finally {
    try {
      if (changed && installed !== 4) {
        if (page && !page.isClosed()) {
          try {
            await activate(4);
          } finally {
            if (installed !== 4) copy(4);
          }
        } else copy(4);
      }
    } finally {
      if (page) await page.close().catch(() => {});
      if (browser) await browser.close().catch(() => {});
      for (let i = 0; i < 20 && child.exitCode === null; i++) await sleep(150);
      if (child.exitCode === null && child.pid) child.kill();
      process.off("SIGINT", interrupt);
      process.off("SIGTERM", interrupt);
      record.status = "incomplete";
      save("results", record);
    }
  }
  const summary = summarize(record);
  record.status = "complete";
  record.finished = new Date().toISOString();
  save("results", record);
  save("summary", summary);
  console.log(
    JSON.stringify({ decision: summary.decision, ...summary.overall }, null, 2),
  );
  if (summary.decision === "HOLD") process.exitCode = 2;
}

if (
  process.argv[1] &&
  pathToFileURL(process.argv[1]).href === import.meta.url
) {
  try {
    await run(options(process.argv.slice(2)));
  } catch (error) {
    diagnostic(error);
    // Playwright and filesystem errors can contain absolute paths or page content.
    const message = String(error?.message).split(/\r?\n/)[0];
    const safe = message.includes("Benchmark: ")
      ? message.slice(message.indexOf("Benchmark: "))
      : "Benchmark could not complete (" +
        (error.code ?? error.name) +
        "). Check the prepared lab and inputs.";
    console.error(safe);
    process.exitCode = 1;
  }
}
