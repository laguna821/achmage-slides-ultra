import assert from "node:assert/strict";
import { test } from "node:test";
import { build } from "esbuild";

// Exercise the production settings tab without a browser, vault or filesystem writes.
// Only the Obsidian controls and the unrelated cache clear action are replaced.
const bundle = await build({
  stdin: {
    contents: 'export * from "./src/settingsDefaults"; export { AchmageSettingTab } from "./src/settings";',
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

test("effective media permission is independent of the stored preference in local-only modes", () => {
  for (const [layoutEngine, semanticSelection, localOnly] of [
    ["semantic", "combined", true], ["semantic", "rules", true],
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
    assert.match(ui.media().desc, kr ? /차단/ : /blocked/i);
    assert.equal(ui.media().change, undefined);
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
      if (picked !== "combined") assert.equal(ui.media().value, false);
      assert.deepEqual(ui.plugin.settings.groupPreferences, fixture().groupPreferences);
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
