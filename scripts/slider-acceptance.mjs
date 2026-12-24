import assert from "node:assert/strict";
import { openFixtureBrowser } from "./fixture-browser.mjs";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { build } from "esbuild";

const projectRoot = path.resolve(import.meta.dirname, "..");
const tempDir = await mkdtemp(path.join(os.tmpdir(), "asu-slider-acceptance-"));
const fixtureBundle = path.join(tempDir, "sliderAcceptance.js");
const fixturePage = path.join(tempDir, "sliderAcceptance.html");
const obsidianRuntimeStub = () => ({
  name: "obsidian-slider-runtime-stub",
  setup(builder) {
    builder.onResolve({ filter: /^obsidian$/ }, () => ({
      path: "obsidian-slider-runtime-stub",
      namespace: "obsidian-slider-runtime-stub",
    }));
    builder.onLoad({ filter: /.*/, namespace: "obsidian-slider-runtime-stub" }, () => ({
      contents: String.raw`
        export class App {}
        export const Platform = { isMobile: false, isDesktop: true };
        export class Modal {}
        export class FuzzySuggestModal {}
        export class Notice { constructor(message) { this.message = message; } }
        export class WorkspaceLeaf {}
        export class TFile {}
        export const debounce = (callback) => callback;
        export const normalizePath = (value) => String(value).replace(/\\/g, "/");
        export const requestUrl = async () => { throw new Error("requestUrl is not available in slider acceptance"); };

        export class PluginSettingTab {
          constructor(app, plugin) {
            this.app = app;
            this.plugin = plugin;
            this.containerEl = document.createElement("div");
          }
        }

        export class ItemView {
          constructor(leaf) {
            this.leaf = leaf;
            this.app = leaf?.app ?? {};
            this.containerEl = document.createElement("div");
            this.containerEl.append(document.createElement("div"), document.createElement("div"));
          }
          registerEvent() {}
        }

        export class SliderComponent {
          constructor(containerEl) {
            this.sliderEl = document.createElement("input");
            this.sliderEl.type = "range";
            this.instant = false;
            this.changeCallback = null;
            containerEl.appendChild(this.sliderEl);
            this.sliderEl.addEventListener("input", () => {
              if (this.instant) this.emit();
            });
            this.sliderEl.addEventListener("change", () => {
              if (!this.instant) this.emit();
            });
          }
          emit() {
            if (this.changeCallback) void this.changeCallback(this.getValue());
          }
          setDisabled(disabled) { this.sliderEl.disabled = disabled; return this; }
          setInstant(instant) { this.instant = instant; return this; }
          setLimits(min, max, step) {
            if (min === null) this.sliderEl.removeAttribute("min"); else this.sliderEl.min = String(min);
            if (max === null) this.sliderEl.removeAttribute("max"); else this.sliderEl.max = String(max);
            this.sliderEl.step = String(step);
            return this;
          }
          getValue() { return Number(this.sliderEl.value); }
          setValue(value) {
            const next = String(value);
            if (this.sliderEl.value === next) return this;
            this.sliderEl.value = next;
            if (this.changeCallback) void this.changeCallback(this.getValue());
            return this;
          }
          setDynamicTooltip() { return this; }
          showTooltip() { return this; }
          onChange(callback) { this.changeCallback = callback; return this; }
        }

        class DropdownComponent {
          constructor(containerEl) {
            this.selectEl = document.createElement("select");
            containerEl.appendChild(this.selectEl);
          }
          addOption(value, label) {
            const option = document.createElement("option");
            option.value = value;
            option.textContent = label;
            this.selectEl.appendChild(option);
            return this;
          }
          setValue(value) { this.selectEl.value = value; return this; }
          onChange(callback) {
            this.selectEl.addEventListener("change", () => void callback(this.selectEl.value));
            return this;
          }
        }

        class TextComponent {
          constructor(containerEl) {
            this.inputEl = document.createElement("input");
            this.inputEl.type = "text";
            containerEl.appendChild(this.inputEl);
          }
          setPlaceholder(value) { this.inputEl.placeholder = value; return this; }
          setValue(value) { this.inputEl.value = value; return this; }
          onChange(callback) {
            this.inputEl.addEventListener("change", () => void callback(this.inputEl.value));
            return this;
          }
        }

        class ToggleComponent {
          constructor(containerEl) {
            this.toggleEl = document.createElement("input");
            this.toggleEl.type = "checkbox";
            containerEl.appendChild(this.toggleEl);
          }
          setValue(value) { this.toggleEl.checked = value; return this; }
          onChange(callback) {
            this.toggleEl.addEventListener("change", () => void callback(this.toggleEl.checked));
            return this;
          }
        }

        class ButtonComponent {
          constructor(containerEl) {
            this.buttonEl = document.createElement("button");
            containerEl.appendChild(this.buttonEl);
          }
          setButtonText(value) { this.buttonEl.textContent = value; return this; }
          setTooltip(value) { this.buttonEl.title = value; return this; }
          onClick(callback) {
            this.buttonEl.addEventListener("click", () => void callback());
            return this;
          }
        }

        export class Setting {
          constructor(containerEl) {
            this.settingEl = document.createElement("div");
            this.settingEl.className = "setting-item";
            this.infoEl = document.createElement("div");
            this.infoEl.className = "setting-item-info";
            this.nameEl = document.createElement("div");
            this.nameEl.className = "setting-item-name";
            this.descEl = document.createElement("div");
            this.descEl.className = "setting-item-description";
            this.controlEl = document.createElement("div");
            this.controlEl.className = "setting-item-control";
            this.infoEl.append(this.nameEl, this.descEl);
            this.settingEl.append(this.infoEl, this.controlEl);
            containerEl.appendChild(this.settingEl);
          }
          setName(value) { this.nameEl.textContent = value; this.settingEl.dataset.settingName = value; return this; }
          setDesc(value) { this.descEl.textContent = String(value); return this; }
          setHeading() { this.settingEl.classList.add("setting-item-heading"); return this; }
          addSlider(callback) { callback(new SliderComponent(this.controlEl)); return this; }
          addDropdown(callback) { callback(new DropdownComponent(this.controlEl)); return this; }
          addText(callback) { callback(new TextComponent(this.controlEl)); return this; }
          addToggle(callback) { callback(new ToggleComponent(this.controlEl)); return this; }
          addButton(callback) { callback(new ButtonComponent(this.controlEl)); return this; }
        }
      `,
      loader: "js",
    }));
  },
});

let fixture;
try {
  await build({
    entryPoints: [path.join(projectRoot, "src", "tests", "sliderAcceptance.ts")],
    outfile: fixtureBundle,
    bundle: true,
    loader: { ".webp": "dataurl" },
    platform: "browser",
    format: "iife",
    target: "es2022",
    logLevel: "silent",
    plugins: [obsidianRuntimeStub()],
  });
  await writeFile(
    fixturePage,
    `<!doctype html><html><head><meta charset="utf-8"></head><body><script src="${pathToFileURL(fixtureBundle).href}"></script></body></html>`,
    "utf8"
  );
  assert.ok((await readFile(fixtureBundle, "utf8")).includes("sliderAcceptanceFixture"));

  fixture = await openFixtureBrowser("slider");
  const { cdp } = fixture;
  await cdp.send("Page.enable");
  await cdp.send("Runtime.enable");
  await cdp.send("Page.navigate", { url: pathToFileURL(fixturePage).href });
  const outcome = await waitForOutcome(cdp);
  if (outcome.error) throw new Error(`Slider acceptance fixture failed:\n${outcome.error}`);
  assert.ok(outcome.result, "fixture result missing");
  assert.ok(outcome.result.assertions >= 60, `expected >=60 assertions, got ${outcome.result.assertions}`);
  assert.deepEqual(outcome.result.selectors, [
    ".achmage-setting-base-font-slider",
    ".achmage-setting-wash-opacity-slider",
    ".achmage-preview-font-size-slider",
  ]);
  console.log(
    `Slider acceptance: PASS (${outcome.result.assertions} fixture assertions, ` +
    `${outcome.result.settingsSaves} settings saves, ${outcome.result.previewSaves} preview saves)`
  );
} finally {
  try {
    await fixture?.close();
  } finally {
    await removeTempDir(tempDir);
  }
}

async function waitForOutcome(cdp) {
  const deadline = Date.now() + 10_000;
  while (Date.now() < deadline) {
    const response = await cdp.send("Runtime.evaluate", {
      expression: `({
        result: window.sliderAcceptanceFixture ?? null,
        error: window.sliderAcceptanceFixtureError ?? null,
      })`,
      returnByValue: true,
    });
    const value = response.result.value;
    if (value?.result || value?.error) return value;
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
  throw new Error("Timed out waiting for slider acceptance fixture");
}

async function removeTempDir(directory) {
  for (let attempt = 0; attempt < 20; attempt += 1) {
    try {
      await rm(directory, { recursive: true, force: true, maxRetries: 2, retryDelay: 50 });
      return;
    } catch (error) {
      if (error?.code !== "EBUSY" && error?.code !== "EPERM") throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  console.warn(`Slider acceptance cleanup deferred: ${directory}`);
}
