import { choosePreset, PRESETS, setScene } from "../settingsDefaults";
import { safeAdjustment } from "../v2/direct";
import { validateEdit, type EditorEntry } from "../v2/edits";
import {
  ItemView,
  WorkspaceLeaf,
  TFile,
  debounce,
  SliderComponent,
} from "obsidian";
import type AchmageSlides from "../main";
import { TYPOGRAPHIC_SCALES, type TypographicScaleName } from "../settings";

export const SLIDE_VIEW_TYPE = "achmage-slide-preview";
const MP4_FORMAT_NAME = "MP4";

/** UX patch — fast path baseline for the toolbar TYPE Reset button. */
const TYPO_RESET_BASE_FONT_SIZE = 26;
const TYPO_RESET_SCALE: TypographicScaleName = "minorSecond";

interface IframeHotkeyMessage {
  __achmage: "hotkey";
  key: string;
  code: string;
  keyCode?: number;
  which?: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  repeat?: boolean;
}

export class SlidePreviewView extends ItemView {
  private plugin: AchmageSlides;
  private iframe: HTMLIFrameElement | null = null;
  private currentFile: TFile | null = null;
  private statusEl: HTMLElement | null = null;
  private exportMp4Button: HTMLButtonElement | null = null;
  // PR3 hot-reload preservation — last-known navigation state inside the
  // iframe. Captured before each srcdoc swap and replayed via render() opts so
  // the user stays on the slide they were presenting when settings change.
  private lastViewedGroup = 0;
  private lastViewedFrame = 0;
  // PR3 follow-up — listener that bridges keydown events from the iframe
  // (which holds keyboard focus during slide presentation) back to Obsidian's
  // global keymap. Stored so onClose() can remove it.
  private hotkeyBridgeListener: ((e: MessageEvent) => void) | null = null;
  // PR3 follow-up (2026-05-19) — Type Quick Controls popover owns the
  // "Type NNpt" button label + computed sizes preview. When the user changes
  // base font size via hotkey (or any other path that doesn't go through
  // the popover), the label was stale until the user opened the popover.
  // installTypoQuickControl populates this with its renderLabels closure so
  // refresh() can re-sync the toolbar after settings changes.
  private updateTypoLabel: (() => void) | null = null;
  // v5.5 Phase 4 — monotonically increasing token; a newer render() invalidates
  // an in-flight closed-loop audit so stale passes abandon instead of fighting.
  private renderToken = 0;
  private controller?: AbortController;
  private renderedPath = "";
  private editorEntries: EditorEntry[] = [];
  private pageKeys: string[] = [];
  private groups = new Set<string>();
  private async saveLayout(key: string, raw: unknown) {
    const file = this.currentFile;
    if (!file || this.renderedPath !== file.path || !this.groups.has(key))
      return;
    const all = { ...this.plugin.settings.groupPreferences },
      note = { ...all[file.path] };
    if (raw === null) delete note[key];
    else {
      if (typeof raw !== "object") return;
      const p = raw as Record<string, unknown>;
      const density = p.density;
      if (
        density !== undefined &&
        density !== "adaptive" &&
        density !== "sparse" &&
        density !== "dense"
      )
        return;
      note[key] = {
        density,
        pinned: p.pinned === true,
        alternate: p.alternate === true,
        hideAuto: p.hideAuto === true,
      };
    }
    all[file.path] = note;
    this.plugin.settings.groupPreferences = all;
    try {
      await this.plugin.persistDisplay();
      await this.renderCurrentFile();
    } catch (e) {
      this.setStatus("구성 저장 실패 · " + String(e));
    }
  }
  private async saveAdjustment(key: string, raw: unknown) {
    const file = this.currentFile;
    if (
      !file ||
      this.renderedPath !== file.path ||
      !this.pageKeys.includes(key)
    )
      return;
    let message = "이 장에 저장했습니다.";
    try {
      const patch = safeAdjustment(raw);
      const all = { ...this.plugin.settings.slideEdits };
      const note = { ...all[file.path] };
      if (Object.keys(patch).length) note[key] = patch;
      else delete note[key];
      if (Object.keys(note).length) all[file.path] = note;
      else delete all[file.path];
      this.plugin.settings.slideEdits = all;
      await this.plugin.persistDisplay();
    } catch (err) {
      message = "저장 실패 · " + String(err);
    }
    this.iframe?.contentWindow?.postMessage(
      { __achmage: "adjust-result", message },
      "*",
    );
  }
  private async saveFigure(key: string, raw: unknown) {
    const file = this.currentFile;
    const entry = this.editorEntries.find((e) => e.key === key);
    if (!file || !entry || this.renderedPath !== file.path) return;
    try {
      const s = this.plugin.settings;
      const edits = { ...s.figureEdits };
      const note = { ...edits[file.path] };
      if (raw === null) delete note[key];
      else note[key] = validateEdit(entry, raw);
      if (Object.keys(note).length) edits[file.path] = note;
      else delete edits[file.path];
      s.figureEdits = edits;
      await this.plugin.persistDisplay();
      await this.renderCurrentFile();
    } catch (err) {
      this.iframe?.contentWindow?.postMessage(
        {
          __achmage: "figure-error",
          message:
            err instanceof Error ? err.message : "도식을 저장하지 못했습니다.",
        },
        "*",
      );
    }
  }

  constructor(leaf: WorkspaceLeaf, plugin: AchmageSlides) {
    super(leaf);
    this.plugin = plugin;
  }

  getViewType(): string {
    return SLIDE_VIEW_TYPE;
  }

  getDisplayText(): string {
    return this.currentFile
      ? `Slides: ${this.currentFile.basename}`
      : "Achmage Slides";
  }

  getIcon(): string {
    return "presentation";
  }

  private updateTools?: () => void;
  private foldTimeout?: number;
  syncDisplay(): void {
    this.updateTools?.();
    const s = this.plugin.settings;
    if (!s) return;
    this.iframe?.contentWindow?.postMessage(
      {
        __achmage: "controls",
        auto: s.autoHideControls !== false,
        scene: s.sceneOpacity ?? 1,
        wash: s.tier3WashOpacity,
        bodyWash: s.bodyWashOpacity,
      },
      "*",
    );
  }
  private setAuto(auto: boolean) {
    this.plugin.settings.autoHideControls = auto;
    void this.plugin
      .saveDisplaySettings()
      .catch(() => this.setStatus("Error: toolbar preference"));
  }

  private installDisplayTools(
    toolbar: HTMLElement,
    container: HTMLElement,
    hotspot: HTMLElement,
  ) {
    const reveal = () => {
      window.clearTimeout(this.foldTimeout);
      container.classList.add("tools-open");
    };
    const fold = () => {
      window.clearTimeout(this.foldTimeout);
      this.foldTimeout = window.setTimeout(
        () => container.classList.remove("tools-open"),
        600,
      );
    };
    for (const edge of [hotspot, toolbar]) {
      edge.addEventListener("pointerenter", reveal);
      edge.addEventListener("pointerleave", fold);
      edge.addEventListener("focusin", reveal);
      edge.addEventListener("focusout", fold);
    }
    hotspot.addEventListener("click", () => {
      reveal();
      toolbar.querySelector("button")?.focus();
    });
    const pin = toolbar.createEl("button", { cls: "asu-pin" });
    pin.onclick = () =>
      this.setAuto(this.plugin.settings.autoHideControls === false);
    if (!this.plugin.settings) return;
    const menu = toolbar.createEl("details", { cls: "asu-scene" });
    const summary = menu.createEl("summary", { text: "배경" });
    const panel = menu.createDiv("asu-scene-menu");
    const themes = panel.createEl("select", {
      attr: { "aria-label": "디자인 프리셋" },
    });
    for (const [value, text] of Object.entries(PRESETS))
      themes.createEl("option", { value, text });
    themes.onchange = () => {
      choosePreset(this.plugin.settings, themes.value);
      void this.plugin.saveSettings();
    };
    const mode = panel.createEl("select", {
      attr: { "aria-label": "바탕과 글자 색상" },
    });
    for (const [value, text] of Object.entries({
      auto: "자동 명암",
      light: "라이트",
      dark: "다크",
    }))
      mode.createEl("option", { value, text });
    mode.onchange = () => {
      this.plugin.settings.tier3WashMode = mode.value as
        | "auto"
        | "light"
        | "dark";
      void this.plugin.saveSettings();
    };
    function range(title: string) {
      const label = panel.createEl("label", { text: title });
      const input = label.createEl("input", {
        type: "range",
        attr: { min: "0", max: "100", step: "5", "aria-label": title },
      });
      const value = label.createEl("output");
      return {
        input,
        show: (v: number) => {
          input.value = String(Math.round(v * 100));
          value.textContent = input.value + "%";
        },
      };
    }
    const scene = range("이미지"),
      wash = range("표지 워시"),
      bodyWash = range("본문 워시");
    for (const { input } of [scene, wash, bodyWash]) {
      input.oninput = () => {
        setScene(
          this.plugin.settings,
          Number(scene.input.value) / 100,
          Number(wash.input.value) / 100,
          Number(bodyWash.input.value) / 100,
        );
        this.syncDisplay();
      };
      input.onchange = () => void this.plugin.saveDisplaySettings();
    }
    const actions = panel.createDiv("asu-scene-actions");
    const enabled = actions.createEl("button");
    enabled.onclick = () => {
      this.plugin.settings.tier3Backgrounds =
        !this.plugin.settings.tier3Backgrounds;
      void this.plugin.saveSettings();
    };
    actions.createEl("button", { text: "내 이미지" }).onclick = () => {
      menu.open = false;
      this.plugin.pickSceneImage();
    };
    actions.createEl("button", { text: "초기화" }).onclick = () => {
      choosePreset(
        this.plugin.settings,
        this.plugin.settings.defaultTheme,
        true,
      );
      void this.plugin.saveSettings();
    };
    menu.addEventListener("toggle", () => {
      if (menu.open) {
        const other = toolbar.querySelector<HTMLElement>(
          ".achmage-typo-popover",
        );
        if (other) other.hidden = true;
      }
    });
    menu.addEventListener("focusout", (e) => {
      if (!menu.contains(e.relatedTarget as Node | null)) menu.open = false;
    });
    toolbar.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        menu.open = false;
        summary.blur();
        this.iframe?.focus();
        container.classList.remove("tools-open");
      }
    });
    this.updateTools = () => {
      const s = this.plugin.settings,
        auto = s.autoHideControls !== false;
      container.dataset.brand = s.defaultTheme;
      container.classList.toggle("asu-auto-tools", auto);
      pin.textContent = auto ? "고정" : "자동 숨김";
      pin.setAttribute("aria-pressed", String(!auto));
      scene.show(s.sceneOpacity ?? 1);
      wash.show(s.tier3WashOpacity);
      bodyWash.show(s.bodyWashOpacity ?? 0.55);
      scene.input.disabled =
        wash.input.disabled =
        bodyWash.input.disabled =
          !s.tier3Backgrounds;
      enabled.textContent = s.tier3Backgrounds ? "배경 끄기" : "배경 켜기";
      mode.value = s.tier3WashMode;
      themes.value = s.defaultTheme;
    };
    this.updateTools();
  }

  async onOpen(): Promise<void> {
    const container = this.containerEl.children[1] as HTMLElement;
    container.empty();
    container.addClass("achmage-slide-container");

    const hotspot = container.createEl("button", {
      cls: "asu-top-edge",
      attr: { "aria-label": "상단 도구 열기" },
    });
    // Create toolbar
    const toolbar = container.createDiv("achmage-toolbar");

    const ko = (
      toolbar.ownerDocument.documentElement.lang || navigator.language
    ).startsWith("ko");
    const refreshBtn = toolbar.createEl("button", {
      text: ko ? "새로고침" : "Refresh",
    });
    refreshBtn.addEventListener("click", () => void this.renderCurrentFile());

    const share = toolbar.createEl("details", { cls: "asu-export" });
    share.createEl("summary", { text: ko ? "내보내기" : "Export" });
    const formats = share.createDiv("asu-export-menu");
    const exportBtn = formats.createEl("button", {
      text: ko ? "HTML 문서" : "Export HTML",
    });
    exportBtn.addEventListener("click", () => {
      share.open = false;
      void this.exportHTML();
    });
    share.addEventListener("focusout", (e) => {
      if (!share.contains(e.relatedTarget as Node | null)) share.open = false;
    });
    share.addEventListener("keydown", (e) => {
      if (e.key === "Escape") share.open = false;
    });

    this.exportMp4Button = formats.createEl("button", {
      cls: "achmage-export-mp4-button",
      text: ko ? "MP4 동영상" : `Export ${MP4_FORMAT_NAME}`,
      attr: {
        type: "button",
        "aria-label": `Export current preview note as ${MP4_FORMAT_NAME}`,
      },
    });
    this.exportMp4Button.disabled = true;
    this.exportMp4Button.addEventListener("click", () => {
      const file = this.currentFile;
      share.open = false;
      if (file) this.plugin.openVideoExport(file);
    });

    // UX patch — quick typography control (TYPE NNpt button + popover with
    // BASE slider, SCALE dropdown, RESET). Persists to settings via
    // plugin.saveSettings(), which already triggers an iframe re-render.
    this.installTypoQuickControl(toolbar, container);
    this.installDisplayTools(toolbar, container, hotspot);

    this.statusEl = toolbar.createSpan({
      cls: "achmage-status",
      text: "",
    });

    // Create iframe for slide rendering (style isolation)
    this.iframe = container.createEl("iframe", {
      cls: "achmage-slide-iframe",
      attr: { title: "Achmage slide preview" },
    });
    this.iframe.addEventListener("focus", () => {
      for (const el of Array.from(toolbar.querySelectorAll("details")))
        el.open = false;
      const type = toolbar.querySelector<HTMLElement>(".achmage-typo-popover");
      if (type) type.hidden = true;
      toolbar.querySelector(".achmage-typo-btn")?.classList.remove("is-open");
      container.classList.remove("tools-open");
    });
    this.iframe.allowFullscreen = true;
    this.iframe.setAttribute(
      "sandbox",
      "allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox",
    );

    // Listen for active file changes
    this.registerEvent(
      this.app.workspace.on("active-leaf-change", () => {
        this.onActiveFileChange();
      }),
    );

    // Listen for file modifications (debounced)
    this.registerEvent(
      this.app.vault.on(
        "modify",
        debounce(
          (file: TFile) => {
            if (file === this.currentFile) {
              void this.renderCurrentFile();
            }
          },
          500,
          true,
        ),
      ),
    );

    // PR3 follow-up — install the iframe→parent hotkey bridge so user-bound
    // Obsidian hotkeys (e.g. base font size +/-) fire while the slide
    // preview iframe holds focus. The iframe posts keydown metadata for any
    // key it didn't handle internally; we match it against Obsidian's
    // registered commands and execute the matching one.
    this.installHotkeyBridge();

    // Initial render
    this.onActiveFileChange();
  }

  async onClose(): Promise<void> {
    window.clearTimeout(this.foldTimeout);
    this.controller?.abort();
    this.renderToken++;
    if (this.hotkeyBridgeListener) {
      window.removeEventListener("message", this.hotkeyBridgeListener);
      this.hotkeyBridgeListener = null;
    }
    this.exportMp4Button = null;
  }

  /**
   * PR3 follow-up — bridge iframe keydown events to Obsidian's command
   * system. The slide preview iframe captures all keystrokes when focused
   * (its sandboxed document is a separate keyboard scope), so Obsidian's
   * global hotkey watcher never sees them. This listener accepts postMessage
   * notifications from the iframe IIFE and:
   *   1. Looks for an Obsidian command whose hotkey matches the key combo.
   *      If found, calls `app.commands.executeCommandById` directly — this
   *      sidesteps the `isTrusted` synthetic-event quirk entirely.
   *   2. As a defensive fallback, re-dispatches a synthetic KeyboardEvent on
   *      the main document for any other listeners (Obsidian core, other
   *      plugins) that may want to handle the event.
   */
  private installHotkeyBridge(): void {
    if (this.hotkeyBridgeListener) return;
    const listener = (event: MessageEvent): void => {
      if (event.source !== this.iframe?.contentWindow || !event.source) return;
      const change = event.data as {
        __achmage?: string;
        key?: string;
        patch?: unknown;
        auto?: boolean;
      } | null;
      if (
        change?.__achmage === "controls" &&
        typeof change.auto === "boolean"
      ) {
        this.setAuto(change.auto);
        return;
      }
      if (change?.__achmage === "layout" && typeof change.key === "string") {
        void this.saveLayout(change.key, change.patch);
        return;
      }
      if (change?.__achmage === "adjust" && typeof change.key === "string") {
        void this.saveAdjustment(
          change.key,
          (event.data as { items: unknown }).items,
        );
        return;
      }
      if (change?.__achmage === "figure" && typeof change.key === "string") {
        void this.saveFigure(change.key, change.patch);
        return;
      }
      const data = event.data as IframeHotkeyMessage | null;
      if (!data || data.__achmage !== "hotkey") return;
      if (event.source !== this.iframe?.contentWindow) return;

      // 1) Try direct command lookup via Obsidian's hotkey API.
      const commandId = this.findCommandByHotkey(data);
      if (commandId) {
        const commands = (
          this.app as unknown as {
            commands: { executeCommandById: (id: string) => boolean };
          }
        ).commands;
        try {
          commands.executeCommandById(commandId);
        } catch {
          // swallow — the synthetic-event fallback below may still fire
        }
        return;
      }

      // 2) Fallback — re-dispatch a synthetic KeyboardEvent on the main
      // document so other plugins / core handlers get a chance.
      try {
        activeDocument.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: data.key,
            code: data.code,
            ctrlKey: data.ctrlKey,
            altKey: data.altKey,
            shiftKey: data.shiftKey,
            metaKey: data.metaKey,
            bubbles: true,
            cancelable: true,
          }),
        );
      } catch {
        // ignore
      }
    };
    window.addEventListener("message", listener);
    this.hotkeyBridgeListener = listener;
  }

  /**
   * Walk Obsidian's command registry + hotkey manager to find a command
   * whose bound key combo matches the iframe-forwarded keydown. Returns the
   * command id or null. Uses internal API (`app.commands.commands`,
   * `app.hotkeyManager.customKeys`) which is conventionally stable in
   * Obsidian plugin code but undocumented.
   */
  private findCommandByHotkey(data: IframeHotkeyMessage): string | null {
    const appAny = this.app as unknown as {
      commands?: {
        commands?: Record<
          string,
          {
            hotkeys?: { key: string; modifiers?: string[] }[];
          }
        >;
      };
      hotkeyManager?: {
        customKeys?: Record<string, { key: string; modifiers?: string[] }[]>;
      };
    };
    const customKeys = appAny.hotkeyManager?.customKeys ?? {};
    // User-customized bindings take precedence over command defaults.
    for (const [cmdId, hotkeys] of Object.entries(customKeys)) {
      for (const hk of hotkeys ?? []) {
        if (this.hotkeyMatches(hk, data)) return cmdId;
      }
    }
    const cmds = appAny.commands?.commands ?? {};
    for (const [cmdId, cmd] of Object.entries(cmds)) {
      // Skip commands the user explicitly customized — handled above.
      if (cmdId in customKeys) continue;
      for (const hk of cmd.hotkeys ?? []) {
        if (this.hotkeyMatches(hk, data)) return cmdId;
      }
    }
    return null;
  }

  private hotkeyMatches(
    hk: { key: string; modifiers?: string[] },
    data: IframeHotkeyMessage,
  ): boolean {
    // Obsidian stores keys with single uppercase letter for alpha (e.g. "A"),
    // and uses "Mod" as a cross-platform alias for Ctrl/Meta. Normalize both
    // sides before comparing.
    const wantKey = (hk.key ?? "").toLowerCase();
    const gotKey = (data.key ?? "").toLowerCase();
    if (wantKey !== gotKey) return false;
    const mods = (hk.modifiers ?? []).map((m) => m.toLowerCase());
    const hasCtrl = mods.includes("ctrl");
    const hasAlt = mods.includes("alt");
    const hasShift = mods.includes("shift");
    const hasMeta = mods.includes("meta");
    const hasMod = mods.includes("mod"); // cross-platform Ctrl on Win/Linux, Meta on macOS
    const ctrlOrMod = hasCtrl || hasMod;
    const metaOrMod = hasMeta || hasMod;
    // "Mod" matches either Ctrl OR Meta — accept whichever the OS sent.
    if (hasMod) {
      if (!(data.ctrlKey || data.metaKey)) return false;
    } else {
      if (ctrlOrMod !== data.ctrlKey) return false;
      if (metaOrMod !== data.metaKey) return false;
    }
    if (hasAlt !== data.altKey) return false;
    if (hasShift !== data.shiftKey) return false;
    return true;
  }

  /**
   * Re-render the currently displayed file. Called by the plugin after
   * settings change so the active view picks up the new typography/theme
   * without requiring the user to click "Refresh" or modify the file.
   *
   * PR3 follow-up — also re-syncs the Type Quick Controls toolbar label
   * (e.g. "Type 28pt") whose state lives in installTypoQuickControl's
   * closure. Without this the label was stale after a hotkey-driven
   * baseFontSize change until the user opened the popover.
   */
  refresh(): void {
    this.syncDisplay();
    if (this.updateTypoLabel) this.updateTypoLabel();
    if (this.currentFile) {
      void this.renderCurrentFile();
    }
  }

  private onActiveFileChange(): void {
    const activeFile = this.app.workspace.getActiveFile();
    if (activeFile && activeFile.extension === "md") {
      this.currentFile = activeFile;
      if (this.exportMp4Button) this.exportMp4Button.disabled = false;
      if (this.iframe) {
        this.iframe.title = `Slides: ${activeFile.basename}`;
      }
      void this.renderCurrentFile();
    }
  }

  private async renderCurrentFile(): Promise<void> {
    if (!this.currentFile || !this.iframe) return;

    const token = ++this.renderToken;
    this.controller?.abort();
    this.controller = new AbortController();
    const signal = this.controller.signal;
    try {
      this.setStatus("Rendering...");

      // PR3 — capture the iframe's current navigation state before we swap
      // srcdoc, so we can restore the same slide after re-render. The IIFE
      // exposes the indices via Object.defineProperty getters (see
      // slideRenderer's buildPresentationHTML INIT block). Sandbox is
      // allow-scripts + allow-same-origin so contentWindow access works for
      // srcdoc; the try/catch is defensive in case a future tightening of the
      // sandbox attribute makes the access throw.
      try {
        const win = this.iframe.contentWindow as unknown as {
          achmageGroupIndex?: number;
          achmageFrameIndex?: number;
        } | null;
        if (win && typeof win.achmageGroupIndex === "number") {
          this.lastViewedGroup = win.achmageGroupIndex;
          this.lastViewedFrame =
            typeof win.achmageFrameIndex === "number"
              ? win.achmageFrameIndex
              : 0;
        }
      } catch {
        // Cross-origin or detached — fall back to last-known values.
      }

      const iframe = this.iframe;
      const file = this.currentFile;
      const same = this.renderedPath === file.path;
      const markdown = await this.app.vault.read(file);
      if (signal.aborted) return;
      const deck = await this.plugin.renderer.renderMeasured(
        markdown,
        this.app.vault,
        {
          restoreGroup: same ? this.lastViewedGroup : 0,
          restoreFrame: same ? this.lastViewedFrame : 0,
          title: file.basename,
          sourcePath: file.path,
          host: iframe.ownerDocument,
          signal,
          editable: true,
          onPartial: (html, count) => {
            if (token !== this.renderToken || signal.aborted) return;
            this.setStatus(count + "개 섹션 배치 완료");
            if (!same && count === 2) iframe.srcdoc = html;
          },
        },
      );
      if (token !== this.renderToken) return;
      this.renderedPath = file.path;
      this.editorEntries = deck.editorEntries ?? [];
      this.pageKeys = (deck.pageKeys ?? []).filter(
        (_, i) => !deck.plans?.[i]?.locked && !deck.plans?.[i]?.provisional,
      );
      this.groups = new Set(
        deck.plans?.flatMap((p) =>
          p && !p.locked && !p.provisional ? [p.groupId] : [],
        ),
      );
      iframe.srcdoc = deck.html;
      const stats = deck.layoutStats;
      this.setStatus(
        deck.slideCount +
          " slides" +
          (stats?.storage === "hit"
            ? " · cached"
            : stats?.storage === "partial"
              ? " · " + stats.reused + " sections reused"
              : "") +
          (stats?.held ? " · " + stats.held + "개 편집 보류" : ""),
      );
    } catch (error) {
      if (token !== this.renderToken) return;
      console.error("Achmage Slides render error:", error);
      this.setStatus(`Error: ${error}`);
    }
  }

  private async exportHTML(): Promise<void> {
    if (!this.currentFile) return;

    try {
      const file = this.currentFile;
      const markdown = await this.app.vault.read(file);
      const deck = await this.plugin.renderer.renderMeasured(
        markdown,
        this.app.vault,
        { title: file.basename, sourcePath: file.path },
      );
      const exportPath = file.path.replace(/\.md$/, ".slides.html");
      await this.app.vault.adapter.write(exportPath, deck.html);
      this.setStatus(`Exported: ${exportPath}`);
    } catch (error) {
      console.error("Achmage Slides export error:", error);
      this.setStatus(`Export error: ${error}`);
    }
  }

  private setStatus(text: string): void {
    if (this.statusEl) {
      this.statusEl.textContent = text;
      this.statusEl.parentElement?.classList.toggle(
        "needs-attention",
        /error|편집 보류/i.test(text),
      );
    }
  }

  private installTypoQuickControl(
    toolbar: HTMLElement,
    container: HTMLElement,
  ): void {
    const typoBtn = toolbar.createEl("button", {
      cls: "achmage-typo-btn",
    });

    const popover = toolbar.createDiv("achmage-typo-popover");
    popover.hidden = true;

    // ── BASE row ──
    const baseRow = popover.createDiv("achmage-typo-row");
    baseRow.createEl("label", {
      cls: "achmage-typo-label",
      text: "Base",
    });
    const baseSliderComponent = new SliderComponent(baseRow)
      .setLimits(16, 40, 1)
      .setInstant(true)
      .setValue(this.plugin.settings.baseFontSize)
      .onChange((value) => {
        this.plugin.settings.baseFontSize = value;
        renderLabels();
        void this.plugin.saveSettings();
      });
    const baseSlider = baseSliderComponent.sliderEl;
    baseSlider.classList.add("achmage-preview-font-size-slider");
    baseSlider.setAttribute("aria-label", "Preview base font size");
    // Editable number input — click to type, Enter or blur to commit.
    const baseValue = baseRow.createEl("input", { cls: "achmage-typo-value" });
    baseValue.type = "number";
    baseValue.min = "16";
    baseValue.max = "40";
    baseValue.step = "1";
    baseValue.title = "Click to type a value (16–40)";
    baseRow.createSpan({ cls: "achmage-typo-unit", text: "px" });

    // ── SCALE row ──
    const scaleRow = popover.createDiv("achmage-typo-row");
    scaleRow.createEl("label", {
      cls: "achmage-typo-label",
      text: "Scale",
    });
    const scaleSelect = scaleRow.createEl("select", {
      cls: "achmage-typo-select",
    });
    for (const [key, info] of Object.entries(TYPOGRAPHIC_SCALES)) {
      const opt = scaleSelect.createEl("option", {
        value: key,
        text: info.label,
      });
      if (key === this.plugin.settings.typographicScale) opt.selected = true;
    }

    // ── computed display ──
    const computedEl = popover.createDiv("achmage-typo-computed");

    // ── reset row ──
    const resetBtn = popover.createEl("button", {
      cls: "achmage-typo-reset",
      text: `Reset → ${TYPO_RESET_BASE_FONT_SIZE}px · Minor Second`,
    });

    const renderLabels = () => {
      const s = this.plugin.settings;
      const ratio = TYPOGRAPHIC_SCALES[s.typographicScale].ratio;
      typoBtn.textContent = `Type ${s.baseFontSize}px`;
      // Only sync the input value when it isn't being edited so we don't
      // clobber the user's keystrokes mid-typing.
      if (activeDocument.activeElement !== baseValue) {
        baseValue.value = String(s.baseFontSize);
      }
      // Also sync the slider position so the popover reflects the current
      // value next time it's opened. Mirrors openPopover's sync logic but
      // also handles the case where the popover is already open while the
      // user presses a hotkey.
      if (activeDocument.activeElement !== baseSlider) {
        baseSlider.value = String(s.baseFontSize);
      }
      if (activeDocument.activeElement !== scaleSelect) {
        scaleSelect.value = s.typographicScale;
      }
      const h3 = Math.round(s.baseFontSize * ratio);
      const h2 = Math.round(s.baseFontSize * Math.pow(ratio, 2));
      const h1 = Math.round(s.baseFontSize * Math.pow(ratio, 3));
      computedEl.textContent = `H1 ${h1}px · H2 ${h2}px · H3 ${h3}px · Body ${s.baseFontSize}px (×${ratio.toFixed(3)})`;
    };
    renderLabels();
    // PR3 follow-up — expose to refresh() so external setting changes
    // (e.g. hotkey-driven baseFontSize updates) re-sync the toolbar.
    this.updateTypoLabel = renderLabels;

    const commitBaseInput = async () => {
      const raw = parseInt(baseValue.value, 10);
      const fallback = this.plugin.settings.baseFontSize;
      const clamped = Math.max(
        16,
        Math.min(40, Number.isFinite(raw) ? raw : fallback),
      );
      baseValue.value = String(clamped);
      if (this.plugin.settings.baseFontSize !== clamped) {
        this.plugin.settings.baseFontSize = clamped;
        baseSlider.value = String(clamped);
        renderLabels();
        await this.plugin.saveSettings();
      }
    };

    baseValue.addEventListener("change", () => {
      void commitBaseInput();
    });
    baseValue.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        baseValue.blur();
      }
    });

    scaleSelect.addEventListener("change", () => {
      this.plugin.settings.typographicScale =
        scaleSelect.value as TypographicScaleName;
      renderLabels();
      void this.plugin.saveSettings();
    });

    resetBtn.addEventListener("click", () => {
      this.plugin.settings.baseFontSize = TYPO_RESET_BASE_FONT_SIZE;
      this.plugin.settings.typographicScale = TYPO_RESET_SCALE;
      baseSlider.value = String(TYPO_RESET_BASE_FONT_SIZE);
      scaleSelect.value = TYPO_RESET_SCALE;
      renderLabels();
      void this.plugin.saveSettings();
    });

    const closePopover = () => {
      popover.hidden = true;
      typoBtn.removeClass("is-open");
    };
    const openPopover = () => {
      // Sync controls with current settings in case a different surface
      // (settings panel) edited them while the popover was closed.
      baseSlider.value = String(this.plugin.settings.baseFontSize);
      scaleSelect.value = this.plugin.settings.typographicScale;
      renderLabels();
      popover.hidden = false;
      typoBtn.addClass("is-open");
    };

    typoBtn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (popover.hidden) openPopover();
      else closePopover();
    });

    popover.addEventListener("click", (e) => e.stopPropagation());

    container.addEventListener("click", () => {
      if (!popover.hidden) closePopover();
    });

    this.containerEl.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && !popover.hidden) {
        closePopover();
      }
    });
  }
}
