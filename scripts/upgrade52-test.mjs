import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

// Exercise the production settings tab and parser without a browser, vault,
// network connection or filesystem writes.
const bundle = await build({
  stdin: {
    contents: `
      export * from "./src/settingsDefaults";
      export { AchmageSettingTab } from "./src/settings";
      export { parseNote } from "./src/v2/source";
      export { attachMediaEvents } from "./src/v4/media";
      export { mediaDetails } from "./src/v4/fitMedia";`,
    resolveDir: process.cwd(),
  },
  bundle: true, write: false, platform: "node", format: "esm",
  footer: { js: "//# sourceURL=upgrade52-fixture.js" },
  plugins: [{ name: "settings-host", setup(b) {
    b.onResolve({ filter: /^(obsidian|\.\/v2\/cache)$/ }, ({ path }) => ({ path, namespace: "mock" }));
    b.onLoad({ filter: /.*/, namespace: "mock" }, ({ path }) => ({
      contents: path !== "obsidian" ? 'export function clearLayoutCache() { throw Error("unexpected cache clear"); }' : `
        export class PluginSettingTab {}
        export class Setting {
          constructor(target) { this.options = {}; target.ownerDocument.rows.push(this); }
          setName(name) { this.name = name; return this; }
          setDesc(desc) { this.desc = desc; return this; }
          addOption(key, label) { this.options[key] = label; return this; }
          setValue(value) { this.value = value; return this; }
          onChange(handler) { this.change = handler; return this; }
          addDropdown(f) { f(this); return this; }
          addToggle(f) { f(this); return this; }
          addSlider() { return this; }
          addText() { return this; }
          addButton(f) { f(this); return this; }
          setButtonText(text) { this.button = text; return this; }
          onClick(handler) { this.click = handler; return this; }
        }`,
    }));
  }}],
});
const api = await import("data:text/javascript;base64," + Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
const { migrate, swapSnapshot, upgradeBackups, AchmageSettingTab } = api;
const restart = s => migrate(JSON.parse(JSON.stringify(s)));
const fixture = (version = 14) => ({
  settingsVersion: version, layoutEngine: "semantic", externalImages: false,
  density: "sparse", typographyMode: "fixed", baseFontSize: 31,
  slideEdits: { "Note.md": { slide: { accent: 2 } } },
  figureEdits: { "Note.md": { chart: { labels: ["Original"] } } },
  groupPreferences: { "Note.md": { group: { pinned: true, approved: ["chart"] } } },
});

test("new installs and 5.1 defaults use presentation, with exactly one independent pre-upgrade copy", () => {
  const fresh = migrate(null);
  assert.equal(fresh.settingsVersion, 15);
  assert.deepEqual([fresh.layoutEngine, fresh.semanticSelection], ["semantic", "combined"]);
  assert.equal(upgradeBackups(restart(fresh)).length, 0);
  for (const old of [fixture(), { settingsVersion: 14 }]) {
    const upgraded = migrate(old);
    assert.deepEqual([upgraded.layoutEngine, upgraded.semanticSelection], ["semantic", "combined"]);
    assert.deepEqual(upgradeBackups(restart(restart(upgraded))), [old]);
    const restored = restart(swapSnapshot(restart(upgraded)));
    assert.deepEqual([restored.settingsVersion, restored.layoutEngine, restored.semanticSelection], [15, "semantic", "baseline"]);
    const again = restart(swapSnapshot(restored));
    assert.equal(again.semanticSelection, "combined");
    assert.equal(upgradeBackups(again).length, 1);
  }
});

test("the restored edition follows the saved schema and the selected backup slot", () => {
  const input = { ...fixture(), upgradeSnapshot: fixture(13), priorUpgradeSnapshot: fixture(12),
    olderUpgradeSnapshots: [{ ...fixture(11), layoutEngine: "v2" }] };
  const original = structuredClone(input);
  const s = migrate(input);
  assert.deepEqual(input, original);
  assert.deepEqual(upgradeBackups(s).map(x => x.settingsVersion), [14, 13, 12, 11]);
  assert.equal(s.upgradeSnapshot.upgradeSnapshot, undefined);
  s.slideEdits["Note.md"].slide.accent = 8;
  s.figureEdits["Note.md"].chart.labels[0] = "Revised";
  s.groupPreferences["Note.md"].group.pinned = false;
  for (const [index, engine] of ["semantic", "blocks", "blocks", "v2"].entries()) {
    const restored = restart(swapSnapshot(restart(s), index));
    assert.equal(restored.layoutEngine, engine);
    assert.equal(restored.externalImages, false);
    assert.deepEqual(restored.slideEdits, original.slideEdits);
    assert.deepEqual(restored.figureEdits, original.figureEdits);
    assert.deepEqual(restored.groupPreferences, original.groupPreferences);
    const active = restart(swapSnapshot(restored, index));
    assert.deepEqual(active.slideEdits, s.slideEdits);
    assert.deepEqual(active.figureEdits, s.figureEdits);
    assert.deepEqual(active.groupPreferences, s.groupPreferences);
    assert.equal(upgradeBackups(active).length, 4);
    assert.equal(active.semanticSelection, "combined");
  }
});

test("explicit legacy and development choices, locked groups and manual type settings survive", () => {
  for (const layout of [
    { layoutEngine: "blocks" }, { layoutEngine: "v2" }, { settingsVersion: 12, layoutEngine: "v2" },
    ...["combined", "baseline", "rules", "forms"].map(semanticSelection => ({ semanticSelection })),
  ]) {
    const input = { ...fixture(), ...layout };
    const active = restart(migrate(input));
    for (const current of [active, restart(swapSnapshot(active)), restart(swapSnapshot(swapSnapshot(active)))]) {
      for (const key of ["layoutEngine", "semanticSelection", "density", "typographyMode", "baseFontSize",
        "externalImages", "slideEdits", "figureEdits", "groupPreferences"]) {
        if (key in input) assert.deepEqual(current[key], input[key], key);
      }
    }
  }
});

test("previous preferences restore their edition while retaining current edits and a denied permission", () => {
  const s = migrate({ ...fixture(), previousSettings: { settingsVersion: 14, externalImages: true } });
  const restored = restart(migrate(s, true));
  assert.deepEqual([restored.layoutEngine, restored.semanticSelection], ["semantic", "baseline"]);
  assert.equal(restored.externalImages, false);
  assert.deepEqual(restored.slideEdits, s.slideEdits);
  assert.deepEqual(restored.figureEdits, s.figureEdits);
  assert.deepEqual(restored.groupPreferences, s.groupPreferences);
  assert.deepEqual(upgradeBackups(restored), upgradeBackups(s));
});

const allowed = settings => api.externalImagePolicy(settings).allowed;
const v51 = { ...fixture(), externalImages: true };
const v520 = { settingsVersion: 15, layoutEngine: "semantic", semanticSelection: "combined", externalImages: true };

test("Presentation retains the full source without generating extra cropped slides", () => {
  const screen = { actualWidth: 1819, actualHeight: 2048, label: "Page" };
  const fit = { media: [screen], scales: [907 / 2048], sources: ["data:image/png;base64,AA=="] };
  const details = settings => [...api.mediaDetails(fit, 1776, 908, settings)];
  assert.equal(details({ ...v520, semanticSelection: "baseline" }).length, 3);
  for (const settings of [api.DEFAULT_SETTINGS, migrate(v51), migrate(v520), { ...v520, externalImages: false }])
    assert.deepEqual(details(settings), []);
});

test("Presentation restores a saved 5.1 choice directly and through a real 5.2.0 upgrade backup", () => {
  assert.equal(allowed(api.DEFAULT_SETTINGS), false);
  for (const input of [v51, { ...v520, upgradeSnapshot: v51 }, { ...v520, priorUpgradeSnapshot: v51 },
    { ...v520, olderUpgradeSnapshots: [v51] }]) {
    const s = migrate(input);
    assert.equal(allowed(s), true);
    assert.equal(allowed(restart(s)), true);
    assert.equal(allowed(restart(swapSnapshot(swapSnapshot(s)))), true);
  }
  for (const input of [null, {}, { settingsVersion: 14 }, { settingsVersion: 14, externalImages: "true" },
    fixture(), v520, { ...v520, previousSettings: v51 }, { ...v520, legacyLayout: v51 },
    { ...v520, upgradeSnapshot: { settingsVersion: 13, externalImages: true } },
    { ...v520, upgradeSnapshot: { settingsVersion: 14 } }, { ...v520, upgradeSnapshot: fixture() },
    { ...v520, upgradeSnapshot: fixture(), priorUpgradeSnapshot: v51 },
    { ...v520, upgradeSnapshot: v51, presentationExternalImages: false },
    ...[null,0,"false"].map(v=>({ ...v520, upgradeSnapshot: { ...v51, presentationExternalImages: v } })),
    { ...v520, upgradeSnapshot: v51, externalImages: false },
    { ...v520, upgradeSnapshot: v51, externalImages: undefined }]) {
    const s = migrate(input);
    assert.equal(allowed(s), false, JSON.stringify(input));
    assert.equal(allowed(restart(s)), false);
  }
});

test("restoring preferences, layouts or snapshots cannot grant Presentation permission", () => {
  const permitted = migrate(v51);
  const fresh = migrate({ ...v520, previousSettings: permitted, legacyLayout: permitted, upgradeSnapshot: permitted });
  const states = [migrate(fresh, true), swapSnapshot(fresh)];
  api.swapLayout(fresh);
  api.swapLayout(fresh);
  for (const s of [...states, fresh]) assert.equal(allowed(restart(s)), false);
  const denied = { ...permitted, externalImages: false };
  for (const s of [denied, swapSnapshot(denied), swapSnapshot(swapSnapshot(denied))]) {
    assert.equal(allowed(restart(s)), false);
  }
});

test("a 5.1 rollback that re-saves unknown 5.2.1 fields preserves the offline choice", () => {
  const rolledBack = { ...migrate(null), settingsVersion: 14 };
  assert.equal(rolledBack.externalImages, true);
  assert.equal(allowed(restart(rolledBack)), false);
  assert.equal(allowed(restart({ ...v520, upgradeSnapshot: rolledBack })), false);
});

test("the real parser requests approved images and posters only, including inside callouts", async t => {
  const vault = {}, calls = [];
  const previous = globalThis.window;
  globalThis.window = { setTimeout, clearTimeout };
  t.after(() => { if (previous === undefined) delete globalThis.window; else globalThis.window = previous; });
  t.after(api.attachMediaEvents(vault, undefined, async url => {
    calls.push(new URL(url).hostname);
    return { status: 404, headers: {}, arrayBuffer: new ArrayBuffer(0) };
  }));
  const note = [
    "![](https://img.example/a)", "> [!note] Evidence\n> ![](https://callout.example/b)",
    "![](https://img.example/a)", "![](https://user:password@private.example/a)",
    "![](http://127.0.0.1/local)", "[Clip](https://youtu.be/aqz-KE-bpKQ)",
  ].join("\n\n");
  for (const settings of [migrate(null), migrate(v520), migrate(fixture()), { ...migrate(v51), semanticSelection: "rules" }]) {
    await api.parseNote(note, vault, settings);
    assert.equal(calls.length, 0);
  }
  await api.parseNote(note, vault, migrate({ ...v520, upgradeSnapshot: v51 }));
  assert.deepEqual(calls.sort(), ["callout.example", "i.ytimg.com", "img.example"]);
});

test("Rules remains local only and legacy layouts retain their saved behavior", () => {
  for (const [layoutEngine, semanticSelection, localOnly] of [
    ["semantic", "rules", true],
    ["semantic", "baseline", false], ["semantic", "forms", false],
    ["blocks", "combined", false], ["v2", "combined", false],
  ]) {
    for (const externalImages of [false, true, undefined]) {
      const s = Object.freeze({ layoutEngine, semanticSelection, externalImages });
      assert.deepEqual(api.externalImagePolicy(s), { localOnly, allowed: !localOnly && externalImages !== false });
    }
  }
});

function panel(lang, settings) {
  const doc = { documentElement: { lang }, rows: [] };
  const element = () => ({
    ownerDocument: doc, dataset: {}, empty() {}, addClass() {}, addEventListener() {},
    setAttribute() {}, createDiv: element, createEl: element, createSpan: element, querySelectorAll: () => [],
  });
  const plugin = { settings, async saveSettings() { this.settings = restart(this.settings); } };
  const tab = new AchmageSettingTab({}, plugin);
  tab.containerEl = element();
  const root = element();
  root.createDiv = () => ({ ...element(), empty() { doc.rows = []; } });
  tab.getSettingDefinitions()[0].render({ settingEl: root });
  return {
    plugin,
    composition() {
      const controls = doc.rows.filter(row => Object.values(row.options).some(label => /5\.[012]/.test(label)));
      assert.equal(controls.length, 1, "one composition control");
      return controls[0];
    },
    media: () => doc.rows.find(row => /^(외부 이미지와 동영상 표지|External images and video posters)$/.test(row.name)),
    backup: () => doc.rows.find(row => /^(설정과 편집 백업|Settings and edit backup)/.test(row.name)),
  };
}

for (const lang of ["ko-KR", "en-US"]) {
  test(lang + " presents one version selector and the effective media policy, including undo", async () => {
    const kr = lang === "ko-KR";
    const ui = panel(lang, migrate({ ...fixture(), externalImages: true }));
    const labels = kr ? ["발표 · 5.2", "문서 · 5.1", "블록 · 5.0"] :
      ["Presentation · 5.2", "Document · 5.1", "Blocks · 5.0"];
    assert.deepEqual(Object.values(ui.composition().options), labels);
    assert.equal(ui.composition().value, "combined");
    assert.equal(ui.media().value, true);
    assert.equal(typeof ui.media().change, "function");
    await ui.backup().click();
    assert.equal(ui.composition().value, "baseline");
    assert.equal(ui.media().value, true);
    await ui.media().change(false);
    await ui.backup().click();
    assert.equal(ui.composition().value, "combined");
    assert.equal(ui.plugin.settings.externalImages, false);
    for (const picked of ["blocks", "baseline", "combined"]) {
      await ui.composition().change(picked);
      assert.equal(ui.composition().value, picked);
      assert.equal(ui.plugin.settings.layoutEngine, picked === "blocks" ? "blocks" : "semantic");
      if (picked !== "blocks") assert.equal(ui.plugin.settings.semanticSelection, picked);
      assert.equal(ui.media().value, false);
      assert.deepEqual(ui.plugin.settings.groupPreferences, fixture().groupPreferences);
    }
  });

  test(lang + " permits opt-in and revocation from Presentation after a restart", async () => {
    for (const input of [null, v520, { ...v520, externalImages: false, upgradeSnapshot: v51 }]) {
      const ui = panel(lang, migrate(input));
      assert.equal(ui.media().value, false);
      await ui.media().change(true);
      assert.equal(allowed(ui.plugin.settings), true);
      const reopened = panel(lang, restart(ui.plugin.settings));
      assert.equal(reopened.media().value, true);
      await reopened.media().change(false);
      assert.equal(allowed(restart(reopened.plugin.settings)), false);
    }
  });
}

test("only actual historical choices appear alongside the three releases", async () => {
  for (const mode of ["v2", "rules", "forms"]) {
    const old = mode === "v2" ? { layoutEngine: mode, legacyLayout: { ...fixture(), baseFontSize: 25 } } :
      { semanticSelection: mode };
    const ui = panel("en", migrate({ ...fixture(), ...old, externalImages: true }));
    assert.equal(ui.composition().value, mode);
    assert.deepEqual(Object.keys(ui.composition().options), ["combined", "baseline", "blocks", mode]);
    assert.equal(!!ui.media().change, mode !== "rules");
    await ui.composition().change("combined");
    assert.equal(ui.plugin.settings.baseFontSize, mode === "v2" ? 25 : 31);
    assert.ok(ui.composition().options[mode]);
    await ui.composition().change(mode);
    assert.equal(ui.composition().value, mode);
    assert.equal(ui.plugin.settings.baseFontSize, 31);
    assert.equal(ui.plugin.settings.externalImages, true);
    assert.deepEqual(ui.plugin.settings.figureEdits, fixture().figureEdits);
    assert.deepEqual(ui.plugin.settings.groupPreferences, fixture().groupPreferences);
    assert.equal(upgradeBackups(ui.plugin.settings).length, 1);
  }
});

test("the toggle and parser agree across layouts without turning a legacy default into consent", async () => {
  const ui = panel("en", migrate({ ...v520, upgradeSnapshot: { settingsVersion: 13, semanticSelection: "rules" } }));
  const check = async (mode, expected) => {
    await ui.composition().change(mode);
    assert.equal(allowed(ui.plugin.settings), expected);
    if (mode === "rules") {
      assert.equal(ui.media().change, undefined);
      assert.match(ui.media().desc, /blocked/i);
    } else assert.equal(ui.media().value, expected);
  };
  await check("baseline", true);
  await check("blocks", true);
  await check("combined", false);
  await ui.media().change(true);
  await check("rules", false);
  await check("combined", true);
  await ui.media().change(false);
  await check("baseline", false);
  await check("combined", false);
});
