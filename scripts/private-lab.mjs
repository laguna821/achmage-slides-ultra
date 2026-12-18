// Desktop-only private acceptance. Install public plugin files into a fresh OS temp
// profile. Markdown and references exist only in the virtual vault in memory.
import { pathToFileURL } from "node:url";
import { spawn } from "node:child_process";
import { tmpdir } from "node:os";
import { join, resolve, dirname, relative, isAbsolute } from "node:path";
import { randomBytes, createHash } from "node:crypto";
import {
  existsSync,
  readFileSync as read,
  writeFileSync as write,
  mkdirSync,
  mkdtempDisposableSync,
  realpathSync,
} from "node:fs";
import { chromium } from "playwright-core";
import { setTimeout as wait } from "node:timers/promises";
import { localLibrary } from "./private-sampling.mjs";
const id = "achmage-slides-ultra";
const emit = (object) => process.stdout.write(JSON.stringify(object) + "\n");
const must = (x) => {
  if (!x) throw Error("lab check");
};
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
        (/^[456]\./.test(manifest.version) &&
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

async function checkView(lab, { md, file: path, assets, edit }) {
  lab.verify();
  const real = lab.host.plugins.plugins[lab.id];
  const events = new Map(),
    on = (name, fn) => events.set(name, fn);
  const file = {
    path,
    extension: "md",
    name: path.split("/").at(-1),
    basename: path.split("/").at(-1).slice(0, -3),
    stat: { size: md.length, mtime: 1 },
  };
  let buffer = md;
  const binaries = new Map(
    assets.map((a) => [
      a.path,
      Uint8Array.from(atob(a.base64), (c) => c.charCodeAt(0)),
    ]),
  );
  const files = [
    file,
    ...assets.map((a) => ({
      name: a.name,
      path: a.path,
      extension: a.name.split(".").pop(),
      stat: { size: binaries.get(a.path).length, mtime: 1 },
    })),
  ];
  const vault = {
    on,
    getName: () => "isolated",
    getFileByPath: (p) => files.find(f=>f.path === p) ?? null,
    getAbstractFileByPath: (p) => files.find((x) => x.path === p) ?? null,
    read: async (f) => {
      if (file !== f) throw Error("foreign");
      return buffer;
    },
    readBinary: async (f) => binaries.get(f.path).buffer,
  };
  const app = {
    vault,
    workspace: { on, getActiveFile: () => null, getLeavesOfType: () => [] },
  };
  const root = document.createElement("div");
  root.style.cssText =
    "position:fixed;left:-12000px;top:0;width:1280px;height:720px;pointer-events:none";
  root.append(document.createElement("div"), document.createElement("div"));
  root.lastElementChild.style.height = "100%";
  const leaf = Object.create(
    lab.host.workspace.getMostRecentLeaf() ?? Object.prototype,
    { app: { value: lab.host }, containerEl: { value: root } },
  );
  const view = lab.factory(leaf);
  const renderer = Object.create(real.renderer);
  renderer.updateSettings({ ...real.settings, cacheLayouts: false });
  let phases = 0,
    unsafe = 0;
  const render = renderer.renderMeasured.bind(renderer);
  renderer.renderMeasured = async (s, v, o) => {
    if (v !== vault || !o.livePreview || s !== buffer)
      throw Error("projection");
    const d = await render(s, v, o);
    phases++;
    if (d.layoutStats?.storage !== "disabled") unsafe++;
    return d;
  };
  const scoped = Object.create(real, {
    renderer: { value: renderer },
    app: { value: app },
    saveSettings: {
      value: async () => {
        throw Error("write");
      },
    },
  });
  Object.defineProperties(view, {
    app: { value: app },
    containerEl: { value: root },
    registerEvent: { value: () => {} },
    plugin: { value: scoped },
  });
  document.body.append(root);
  try {
    await view.onOpen();
    view.currentFile = file;
    const measure = async () => {
      await view.renderCurrentFile();
      const frame = view.iframe,
        d = frame?.contentDocument;
      await d?.fonts.ready;
      if (
        !d?.querySelector("#stage .sheet") ||
        frame.inert ||
        view.renderedPath !== path
      )
        throw Error("preview");
      return d;
    };
    const start = performance.now(),
      first = await measure(),
      sheets = first.querySelectorAll("#stage .slide .sheet").length;
    const broken = [...first.querySelectorAll("#stage img.asu-media")].filter(
      (x) => !x.src.startsWith("data:image/"),
    ).length;
    const usable = !!first.querySelector("#find")?.onclick;
    const elapsed = Math.round(performance.now() - start);
    let moved = 0;
    if (sheets > 1) {
      const q = "#stage>.slide:not([hidden])";
      const a = first.querySelector(q);
      const win = first.defaultView;
      first.body.dispatchEvent(
        new win.KeyboardEvent("keydown", {
          key: "ArrowRight",
          code: "ArrowRight",
          bubbles: true,
        }),
      );
      await new Promise((done) => setTimeout(done, 45));
      moved = Number(first.querySelector(q) !== a);
    }
    if (edit) {
      buffer = md + "\n\n## Local check\n\nA temporary test paragraph.\n";
      await measure();
      buffer = md;
      await measure();
    }
    return {
      sheets,
      broken,
      usable: Number(usable),
      moved,
      multiple: Number(sheets > 1),
      phases,
      unsafe,
      elapsed,
    };
  } finally {
    await view.onClose();
    root.remove();
    binaries.clear();
  }
}
async function connect(child, profile) {
  const file = join(profile, "DevToolsActivePort");
  for (let n = 0; n < 150; n++) {
    must(child.exitCode === null);
    if (existsSync(file)) {
      const [port, path] = read(file, "utf8").trim().split(/\r?\n/);
      if (/^\d+$/.test(port) && /^\/devtools\/browser\/[a-f0-9-]+$/i.test(path))
        return chromium.connectOverCDP("ws://127.0.0.1:" + port + path, {
          timeout: 12000,
        });
    }
    await wait(200);
  }
  throw Error("timeout");
}

export async function runLab(frozen) {
  const test = !frozen && process.argv[2] === "--smoke";
  must(
    test ||
      ((frozen || process.argv[2] === "--cohort") &&
        process.env.ASU_LOCAL_ONLY === "1"),
  );
  must(!process.env.DEBUG && !process.env.PWDEBUG);
  // A smoke run uses the actual release files and its synthetic input only.
  const stage = resolve(test ? "." : "build/v4/p028/alpha");
  const base = realpathSync(tmpdir()),
    disposable = mkdtempDisposableSync(join(base, "asu-isolated-"));
  const lab = realpathSync(disposable.path),
    rel = relative(base, lab);
  must(
    dirname(lab) === base &&
      /^asu-isolated-[\w-]+$/.test(rel) &&
      !isAbsolute(rel),
  );
  const profile = join(lab, "Roaming", "obsidian"),
    vault = join(lab, "Temp"),
    cfg = join(vault, ".obsidian"),
    plugin = join(cfg, "plugins", id);
  const main = join(process.env.ProgramFiles, "Obsidian", "Obsidian.exe");
  let phase = 0,
    child,
    browser,
    page,
    owned = false,
    requests = 0,
    errors = 0,
    passed = false,
    complete = false;
  const total = { attempted: 0, checked: 0, failed: 0 };
  try {
    for (const dir of [profile, plugin, join(lab, "Local")])
      mkdirSync(dir, { recursive: true });
    const fresh = (path, value) =>
      write(path, JSON.stringify(value), { flag: "wx" });
    fresh(join(profile, "obsidian.json"), {
      vaults: {
        [randomBytes(8).toString("hex")]: {
          path: vault,
          open: true,
          ts: Date.now(),
        },
      },
      updateDisabled: true,
    });
    fresh(join(cfg, "core-plugins.json"), []);
    fresh(join(cfg, "community-plugins.json"), [id]);
    fresh(join(cfg, "app.json"), {
      showReleaseNotes: false,
      alwaysUpdateLinks: false,
      spellcheck: false,
    });
    for (const name of ["main.js", "manifest.json", "styles.css"])
      write(join(plugin, name), read(join(stage, name)), { flag: "wx" });
    const manifest = JSON.parse(read(join(plugin, "manifest.json"), "utf8"));
    const hash = createHash("sha256")
      .update(read(join(plugin, "main.js")))
      .digest("hex");
    if (process.env.ASU_LAB_SHA256) must(hash === process.env.ASU_LAB_SHA256);
    emit({ installed: hash });
    // Compare to package metadata independently of the staged manifest.
    const expected = test ? JSON.parse(read(resolve("package.json"), "utf8")).version : "4.0.0-alpha";
    must(manifest.id === id && manifest.version === expected);
    phase = 1;
    child = spawn(
      main,
      [
        "--user-data-dir=" + profile,
        "--remote-debugging-address=127.0.0.1",
        "--remote-debugging-port=0",
        "--disable-breakpad",
        "--disable-crash-reporter",
        "--disable-background-networking",
        "--disable-component-update",
        "--disable-sync",
        "--no-first-run",
        "--disable-translate",
        "--host-resolver-rules=MAP * ~NOTFOUND",
        "--disable-background-timer-throttling",
        "--start-minimized",
      ],
      {
        windowsHide: true,
        stdio: "ignore",
        env: {
          ...process.env,
          APPDATA: join(lab, "Roaming"),
          LOCALAPPDATA: join(lab, "Local"),
          TMP: lab,
          TEMP: lab,
        },
      },
    );
    child.on("error", () => {});
    browser = await connect(child, profile);
    const cdp = await browser.newBrowserCDPSession(),
      info = await cdp.send("SystemInfo.getProcessInfo");
    must(
      info.processInfo.some((p) => p.type === "browser" && p.id === child.pid),
    );
    owned = true;
    phase = 2;
    const [ctx] = browser.contexts();
    must(browser.contexts().length === 1);
    await ctx.route(/^https?:/i, (r) => {
      if (phase >= 5) requests++;
      return r.abort();
    });
    await ctx.routeWebSocket("**/*", (r) => {
      requests++;
      r.close();
    });
    for (let i = 0; i < 125 && !ctx.pages().length; i++) await wait(150);
    must(ctx.pages().length === 1);
    [page] = ctx.pages();
    page.on("pageerror", (err) => {
      if (test) emit({ phase, name:err.name, error:err.message.split("\n")[0].slice(0,120),
        source:(err.stack??"").split("\n").slice(1,4).map(line=>line.replace(/.*[\\/]/u,"").slice(-90)) });
      errors++;
    });
    await page.waitForFunction(() => window.app?.workspace?.layoutReady, null, {
      timeout: 26000,
      polling: 100,
    });
    await page.evaluate(
      async ({ vault, id }) => {
        const { vault: v, plugins: m } = window.app;
        if (
          v.adapter.getBasePath().replaceAll("/", "\\").toLowerCase() !==
            vault.toLowerCase() ||
          Object.keys(m.manifests).join(",") !== id
        )
          throw Error("identity");
        if (!m.plugins[id]) {
          const accept = [...document.querySelectorAll(".modal button")].find(
            (b) =>
              [
                "작성자를 신뢰하고 플러그인 사용하기",
                "Trust author and enable plugins",
              ].includes(b.textContent.trim()),
          );
          if (accept) {
            accept.click();
            for (let i = 0; i < 60 && !m.plugins[id]?.renderer; i++)
              await new Promise((r) => setTimeout(r, 100));
          }
          if (!m.plugins[id]) await m.enablePlugin(id);
        }
        if (!m.plugins[id]?.renderer) throw Error("enable");
      },
      { vault, id },
    );
    phase = 3;
    if (test) {
      // Obsidian may open Settings in another window. Resolve the panel from
      // its actual owner, not from the document running the synthetic note.
      const settings = await page.evaluate(async id => {
        const host = window.app.setting;
        await host.open();
        try {
          await host.openTabById(id);
          const root = host.activeTab.containerEl;
          const panel = root.querySelector(".asu-settings-editor");
          const buttons = [...panel.querySelectorAll(".asu-tabs button")];
          const visible = buttons.map(button => {
            button.click();
            return button.getAttribute("aria-selected") === "true" &&
              root.querySelector("#" + button.getAttribute("aria-controls")).getBoundingClientRect().width > 0;
          });
          return {
            themes: root.querySelectorAll(".asu-preset").length,
            detached: root.ownerDocument !== document,
            width: Math.floor(panel.getBoundingClientRect().width),
            controls: panel.querySelectorAll("input, select, button").length,
            visible,
          };
        } finally {
          host.close();
        }
      }, id);
      emit({ settings });
      must(settings.themes === (/^[56]\./.test(manifest.version) ? 6 : 4) && settings.width > 200 && settings.controls > 4 &&
        settings.visible.length === 4 && settings.visible.every(Boolean));
    }
    const handle = await page.evaluateHandle(laboratory, { vault, id });
    await handle.evaluate((c) => c.disable());
    await handle.evaluate((c, m) => c.enable(m), manifest);
    await ctx.setOffline(true);
    phase = 4;
    const fake = {
      file: "synthetic.md",
      md: "# Check\n\n## Section\n\nSimple source.\n\n- A record\n- Another record\n\n| Site | Count |\n|---|---|\n| North | 14 |\n| South | 25 |\n\n## Last\n\nFinish.",
      assets: [],
      edit: true,
    };
    if (/^6\./.test(manifest.version))
      fake.md += "\n\n## 현장 기록\n\n무엇을 관찰할까? 어떤 차이를 기록할까? 다음에는 누구와 검토할까?";
    const smoke = await handle.evaluate(checkView, fake);
    must(
      smoke.sheets > 0 &&
        smoke.phases === 3 &&
        !smoke.unsafe &&
        smoke.usable &&
        smoke.moved === smoke.multiple &&
        !requests,
    );
    phase = 5;
    if (test) emit({ fixture: smoke });
    else {
      const input = frozen?.input ?? localLibrary(),
        selected = frozen?.selected ?? input.selected;
      for (const rec of selected.lab) {
        total.attempted++;
        try {
          const v = await handle.evaluate(checkView, {
            ...input.input(rec),
            edit: true,
          });
          for (const k of Object.keys(smoke)) {
            must(Number.isSafeInteger(v[k]) && v[k] >= 0);
            total[k] = (total[k] || 0) + v[k];
          }
          if (
            v.unsafe ||
            v.broken ||
            v.phases !== 3 ||
            v.moved !== v.multiple ||
            !v.usable
          )
            total.failed++;
          else total.checked++;
        } catch {
          total.failed++;
        }
        must(!requests && !total.unsafe);
      }
    }
    passed = !requests && !errors && !total.failed;
    complete = true;
  } catch (error) {
    if (test) emit({ fixturePhase: phase, problem: String(error.message).split("\n")[0].slice(0,160) });
  } finally {
    if (owned && page && !page.isClosed()) await page.close().catch(() => {});
    if (owned && browser) await browser.close().catch(() => {});
    for (let k = 0; child && child.exitCode === null && k < 80; k++)
      await wait(150);
    if (!child || child.exitCode !== null) {
      must(realpathSync(disposable.path) === lab);
      disposable.remove();
      must(!existsSync(lab));
    } else throw Error("disposal");
    emit({
      phase,
      complete,
      passed,
      requests,
      errors,
      total,
      disposed: !existsSync(lab),
    });
  }
  if (!passed) process.exitCode = complete ? 2 : 1;
}
if (import.meta.url === pathToFileURL(process.argv[1]).href)
  runLab().catch(() => {
    emit({ incomplete: true });
    process.exitCode = 1;
  });
