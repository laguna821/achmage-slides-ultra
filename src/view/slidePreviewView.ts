import type { Decoration,Project } from "../studio7/scene";
import { mountReview } from "../studio7/review";
import { frameScene,openStudio,readLinked } from "../studio7/obsidian";
import { makeElement } from "../v2/dom";
import { mediaPermission, mediaSummary, type MediaReport } from "../v6/media";
import { hasBundle, attachBundle } from "../v4/liveFonts";
import { choosePreset, externalImagePolicy, PRESETS, setScene } from "../settingsDefaults";
import { safeAdjustment } from "../v2/direct";
import {
  htmlDestination,
  incompleteMarkdown,
  matchesNote,
} from "../v4/exportSource";
import { validateEdit, type EditorEntry } from "../v2/edits";
import {
  locatePage,
  patchPlayer,
  player,
  type PlayerState,
  type PreviewWindow,
} from "../v2/player";
import {
  ItemView,
  Notice,
  WorkspaceLeaf,
  TFile,
  type Editor,
  type MarkdownView,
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
  which?: number;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
  repeat?: boolean;
}

type EditKind = "layout" | "figure" | "adjust";

export class SlidePreviewView extends ItemView {
  private plugin: AchmageSlides;
  private iframe: HTMLIFrameElement | null = null;
  private currentFile: TFile | null = null;
  private statusEl: HTMLElement | null = null;
  private shareButton: HTMLButtonElement | null = null;
  private exportHtmlButton: HTMLButtonElement | null = null;
  private exportMp4Button: HTMLButtonElement | null = null;
  private updateMedia?: (report?: MediaReport) => void;
  private refreshTimer?: number;
  private editor?: Editor;
  private mounted?: { path: string; state: PlayerState; doc: Document };
  private editable = false;
  private awaitingSave?: { source: string; summary: string };
  private exportSource?: string;
  private exportToken = 0;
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
  private displayedGeneration = "";
  private writing = false;
  private editQueue = Promise.resolve();
  private editorEntries: EditorEntry[] = [];
  private pageKeys: string[] = [];
  private groups = new Set<string>();

  private review?:ReturnType<typeof mountReview>;
  private originalExports?:HTMLElement;
  private savedToggle?:HTMLButtonElement;
  private lastSaved?:{project:Project;decorate?:Decoration;path:string};
  private syncSavedSwitch(){
    const saved=this.lastSaved,doc=this.mounted?.doc;
    const active=!!saved&&!this.review;
    if(this.savedToggle)this.savedToggle.hidden=!active;
    const edit=doc?.getElementById("studio-edit");
    if(edit){
      edit.textContent=active?"저장본 편집":"편집";
      edit.setAttribute("aria-label",edit.textContent);
    }
    doc?.getElementById("studio-saved")?.remove();
    if(!active||!doc||!edit)return;
    const button=makeElement(doc,"button");button.id="studio-saved";button.textContent="저장한 편집본 보기";
    button.onclick=()=>this.resumeSaved();edit.after(button);
  }
  private resumeSaved(){
    const saved=this.lastSaved;
    if(!saved||saved.path!==this.currentFile?.path)return;
    const key=this.mounted?.doc.querySelector<HTMLElement>("#stage .slide:not([hidden]) > .sheet")?.dataset.key;
    const index=key?saved.project.deck.slides.findIndex(s=>s.scene?.key===key):-1;
    this.showLinked(saved.project,saved.decorate,index>=0?index:undefined);
  }
  private preferAuto(path:string,revision:string|null){
    this.app.saveLocalStorage?.("asu7-auto:"+path,revision);
  }
  private automaticView(){
    const saved=this.lastSaved,frame=this.mounted;
    if(!saved||!frame)return;
    const selected=saved.project.deck.slides[this.review?.index()??0];
    const index=Array.from(frame.doc.querySelectorAll<HTMLElement>("#stage .slide > .sheet")).findIndex(s=>s.dataset.key===selected?.scene?.key);
    this.preferAuto(saved.path,saved.project.deck.revision);
    this.leaveReview();this.iframe?.focus();
    const win=this.iframe?.contentWindow as PreviewWindow|null;
    if(index>=0)win?.achmageShowPage?.(index);
    this.setStatus("자동 렌더링 사용 중 · 저장한 편집본은 보관됩니다.");
  }
  private leaveReview(clear=false){
    this.review?.destroy();this.review=undefined;
    this.iframe?.classList.remove("asu-showing-edit");
    this.originalExports?.classList.remove("asu-showing-edit");
    if(clear)this.lastSaved=undefined;
    this.syncSavedSwitch();
  }
  private showLinked(project:Project,decorate?:Decoration,start?:number){
    const iframe=this.iframe,file=this.currentFile;
    if(!iframe||!file||this.mounted?.path!==file.path||project.deck.source!==this.exportSource)return;
    this.leaveReview();
    this.lastSaved={project,decorate,path:file.path};
    const host=makeElement(iframe.ownerDocument,"div");host.className="asu-saved-view";
    iframe.after(host);
    try{
      this.review=mountReview(host,project,index=>this.launchStudio(index),()=>this.automaticView(),decorate,start);
      this.preferAuto(file.path,null);
      iframe.classList.add("asu-showing-edit");this.originalExports?.classList.add("asu-showing-edit");
      this.syncSavedSwitch();
      this.setStatus("Studio 편집본 · "+project.deck.slides.length+"장 · 저장됨");
    }catch{host.remove();this.leaveReview();new Notice("저장된 파일을 미리 볼 수 없습니다. Studio에서 다시 열어 주세요.")}
  }
  async prepareStudio(file:TFile){
    if(this.editInStudio(file))return;
    if(this.currentFile?.path===file.path)await this.renderCurrentFile();
    if(!this.editInStudio(file))new Notice("장표를 준비하지 못했습니다. 원고의 저장 상태를 확인해 주세요.");
  }
  editInStudio(file:TFile){
    if(file.path!==this.currentFile?.path||!this.editable||!this.mounted)return false;
    this.launchStudio();return true;
  }

  private launchStudio(index?:number) {
    const frame: PreviewWindow | null | undefined = this.iframe?.contentWindow;
    const group = frame?.achmageGroupIndex ?? 0;
    const source = this.awaitingSave?.source ?? this.exportSource;
    const file = this.currentFile;
    if (!file || !this.editable || this.mounted?.path !== file.path || source === undefined) {
      new Notice("현재 원고의 미리보기가 준비되면 다시 열어 주세요.");
      return;
    }
    const current = this.mounted.doc.querySelector<HTMLElement>("#stage .slide:not([hidden]) > .sheet");
    const state = this.mounted.state;
    const edited = Object.keys(state.actions).length > 0 || !!this.plugin.settings.figureEdits?.[file.path] ||
      !!this.mounted.doc.querySelector("[data-direct-dirty]");
    void openStudio(this.plugin, file, group, {
      selected: current?.querySelector(".chosen")?.textContent ?? "",
      visible: current?.querySelector(".area")?.textContent ?? "",
      source, edited,
    },{frame:this.mounted,index:index??this.review?.index(),onSaved:(project,decorate)=>{
      if(this.currentFile?.path===file.path)this.showLinked(project,decorate);
    }});
  }

  private reply(kind: EditKind, ok: boolean, message: string) {
    this.iframe?.contentWindow?.postMessage(
      {
        __achmage: kind + "-result",
        path: this.renderedPath,
        generation: this.displayedGeneration,
        ok,
        message,
      },
      "*",
    );
  }

  private async persistEdit(kind: EditKind, rollback: () => void) {
    const mounted = this.mounted;
    const source = this.exportSource;
    const token = this.renderToken;
    this.exportToken++;
    this.writing = true;
    this.mark("unsaved");
    let error = "";
    try {
      await this.plugin.persistDisplay();
    } catch (cause) {
      rollback();
      error = "저장 실패 · " + String(cause);
    } finally {
      this.writing = false;
    }
    if (
      this.mounted !== mounted ||
      this.currentFile?.path !== this.renderedPath
    )
      return;
    this.reply(kind, !error, error || "이 장에 저장했습니다.");
    if (error) this.setStatus(error);
    if (kind === "adjust" ? !!error : !error) {
      // A failed direct change is already visible in the iframe. Restore
      // validated originals. Layout and figure changes render on success.
      await this.renderCurrentFile();
    } else if (
      source !== undefined &&
      token === this.renderToken &&
      matchesNote(this.app, this.currentFile, this.renderedPath, source)
    ) {
      this.mark("ready", source);
    }
  }

  private async saveLayout(key: string, raw: unknown) {
    const file = this.currentFile;
    if (
      !this.editable ||
      !file ||
      this.renderedPath !== file.path ||
      !this.groups.has(key)
    )
      return;
    const settings = this.plugin.settings;
    const before = settings.groupPreferences;
    const all = { ...before },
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
      const offered = new Set(
        this.mounted?.state.pages.flatMap((page) =>
          page.plan?.groupId === key
            ? (page.plan.proposals ?? []).map((item) => item.key)
            : [],
        ),
      );
      const approved = Array.isArray(p.approved)
        ? [
            ...new Set(
              [...(note[key]?.approved ?? []).filter(id => !offered.has(id)), ...p.approved.filter(
                (id): id is string => typeof id === "string" && offered.has(id),
              )],
            ),
          ]
        : note[key]?.approved;
      note[key] = {
        ...(approved?.length ? { approved } : {}),
        density,
        pinned: p.pinned === true,
        alternate: p.alternate === true,
        hideAuto: p.hideAuto === true,
      };
    }
    all[file.path] = note;
    settings.groupPreferences = all;
    await this.persistEdit("layout", () => {
      if (settings.groupPreferences === all) settings.groupPreferences = before;
    });
  }
  private async saveAdjustment(key: string, raw: unknown) {
    const file = this.currentFile;
    if (
      !this.editable ||
      !file ||
      this.renderedPath !== file.path ||
      !this.pageKeys.includes(key)
    )
      return;
    try {
      const patch = safeAdjustment(raw);
      const settings = this.plugin.settings;
      const before = settings.slideEdits;
      const all = { ...before };
      const note = { ...all[file.path] };
      if (Object.keys(patch).length) note[key] = patch;
      else delete note[key];
      if (Object.keys(note).length) all[file.path] = note;
      else delete all[file.path];
      settings.slideEdits = all;
      await this.persistEdit("adjust", () => {
        if (settings.slideEdits === all) settings.slideEdits = before;
      });
    } catch (err) {
      this.reply("adjust", false, "저장 실패 · " + String(err));
      await this.renderCurrentFile();
    }
  }
  private async saveFigure(key: string, raw: unknown) {
    const file = this.currentFile;
    const entry = this.editorEntries.find((e) => e.key === key);
    if (!this.editable || !file || !entry || this.renderedPath !== file.path)
      return;
    try {
      const s = this.plugin.settings;
      const before = s.figureEdits;
      const edits = { ...s.figureEdits };
      const note = { ...edits[file.path] };
      if (raw === null) delete note[key];
      else note[key] = validateEdit(entry, raw);
      if (Object.keys(note).length) edits[file.path] = note;
      else delete edits[file.path];
      s.figureEdits = edits;
      await this.persistEdit("figure", () => {
        if (s.figureEdits === edits) s.figureEdits = before;
      });
    } catch (err) {
      this.reply(
        "figure",
        false,
        err instanceof Error ? err.message : "도식을 저장하지 못했습니다.",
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
  private toolbarObserver?: MutationObserver;
  syncDisplay(): void {
    this.exportToken++;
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
    const menuState = () => toolbar.classList.toggle("asu-menu-active", Boolean(
      toolbar.querySelector("details[open], .achmage-typo-popover:not([hidden])"),
    ));
    const observer = new MutationObserver(menuState);
    observer.observe(toolbar, { subtree: true, attributes: true, attributeFilter: ["open", "hidden"] });
    this.toolbarObserver?.disconnect();
    this.toolbarObserver = observer;
    menuState();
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
    const studio = toolbar.createEl("button", { text: "Studio 7" });
    studio.addEventListener("click", () => this.launchStudio());
    this.savedToggle=toolbar.createEl("button",{text:"저장한 편집본 보기"});
    this.savedToggle.hidden=true;
    this.savedToggle.onclick=()=>this.resumeSaved();
    const refreshBtn = toolbar.createEl("button", {
      text: ko ? "새로고침" : "Refresh",
    });
    refreshBtn.addEventListener("click", () => void this.renderCurrentFile());

    const share = toolbar.createEl("details", { cls: "asu-export" });
    this.originalExports=share;
    share.createEl("summary", { text: ko ? "내보내기" : "Export" });
    const formats = share.createDiv("asu-export-menu");
    const media = formats.createEl("small", {
      cls: "achmage-video-status",
      attr: { role: "status" },
    });
    this.updateMedia = report => {
      media.textContent = report
        ? mediaSummary(report, media.ownerDocument)
        : mediaPermission(externalImagePolicy(this.plugin.settings).allowed, media.ownerDocument);
    };
    this.updateMedia();
    const publishBtn = formats.createEl("button", { text: ko ? "웹에 공유" : "Share on the web" });
    this.shareButton = publishBtn;
    publishBtn.disabled = true;
    publishBtn.addEventListener("click",()=>{
      share.open = false;
      const file = this.currentFile;
      if (file && this.exportSource !== undefined && matchesNote(this.app, file, this.renderedPath, this.exportSource))
        this.plugin.openShare(file);
    });
    const manageBtn = formats.createEl("button", { text: ko ? "공유한 슬라이드" : "Shared slides" });
    manageBtn.addEventListener("click",()=>{
      share.open = false;
      this.plugin.openShare();
    });
    const exportBtn = formats.createEl("button", {
      text: ko ? "HTML 문서" : "Export HTML",
    });
    this.exportHtmlButton = exportBtn;
    exportBtn.disabled = true;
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
      if (
        file &&
        this.exportSource !== undefined &&
        matchesNote(this.app, file, this.renderedPath, this.exportSource)
      )
        this.plugin.openVideoExport(file);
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
    this.statusEl.setAttribute("role", "status");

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

    // Invalidate immediately, including unsaved editor input. Other notes must
    // never cancel the trailing refresh of this note.
    this.registerEvent(
      this.app.workspace.on("editor-change", (editor, info) => {
        if (!info.file || info.file.path !== this.currentFile?.path) return;
        this.editor = editor;
        this.scheduleRefresh();
      }),
    );
    this.registerEvent(
      this.app.vault.on("modify", (file) => {
        if (file.path !== this.currentFile?.path) return;
        if (this.awaitingSave && this.currentFile)
          void this.checkSave(this.currentFile);
        else this.scheduleRefresh();
      }),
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
    this.leaveReview(true);
    this.toolbarObserver?.disconnect();
    this.toolbarObserver = undefined;
    window.clearTimeout(this.foldTimeout);
    window.clearTimeout(this.refreshTimer);
    this.controller?.abort();
    this.renderToken++;
    this.exportToken++;
    if (this.hotkeyBridgeListener) {
      window.removeEventListener("message", this.hotkeyBridgeListener);
      this.hotkeyBridgeListener = null;
    }
    this.exportMp4Button = null;
    this.shareButton = null;
    this.exportHtmlButton = null;
    this.updateMedia = undefined;
    this.mounted = undefined;
    this.awaitingSave = undefined;
    this.exportSource = undefined;
    this.editor = undefined;
    this.currentFile = null;
    this.statusEl = null;
    this.iframe = null;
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
        path?: string;
        generation?: string;
        items?: unknown;
      } | null;
      if (
        change?.__achmage === "controls" &&
        typeof change.auto === "boolean"
      ) {
        this.setAuto(change.auto);
        return;
      }
      if (
        change &&
        typeof change.key === "string" &&
        (change.__achmage === "layout" ||
          change.__achmage === "adjust" ||
          change.__achmage === "figure")
      ) {
        const { key, path, generation } = change;
        this.editQueue = this.editQueue
          .then(async () => {
            // The WindowProxy survives iframe navigation. Check the actual
            // displayed revision again as each serialized save starts.
            if (
              !this.editable ||
              !path ||
              path !== this.currentFile?.path ||
              path !== this.renderedPath ||
              generation !== this.displayedGeneration
            )
              return;
            if (change.__achmage === "layout")
              await this.saveLayout(key, change.patch);
            else if (change.__achmage === "adjust")
              await this.saveAdjustment(key, change.items);
            else await this.saveFigure(key, change.patch);
          })
          .catch((error) => this.setStatus("저장 실패 · " + String(error)));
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
    } else this.updateMedia?.();
  }

  private onActiveFileChange(): void {
    const file = this.app.workspace.getActiveFile();
    if (!file || file.extension !== "md") return;
    if (this.currentFile === file && this.renderedPath === file.path) return;
    if (this.currentFile !== file) this.editor = undefined;
    this.currentFile = file;
    if (this.iframe) this.iframe.title = `Slides: ${file.basename}`;
    void this.renderCurrentFile();
  }

  private mark(
    phase: "pending" | "provisional" | "unsaved" | "ready" | "failed",
    source?: string,
  ) {
    this.editable = phase === "ready" || phase === "unsaved";
    if (phase === "pending" || phase === "failed") this.updateMedia?.();
    this.exportSource = phase === "ready" ? source : undefined;
    if (this.shareButton) this.shareButton.disabled = this.exportSource === undefined;
    if (this.exportHtmlButton)
      this.exportHtmlButton.disabled = this.exportSource === undefined;
    if (this.exportMp4Button)
      this.exportMp4Button.disabled = this.exportSource === undefined;
    const doc = this.iframe?.contentDocument;
    if (doc) {
      for (const id of ["compose-layout", "edit", "pin", "studio-edit"]) {
        const button = doc.getElementById(id) as HTMLButtonElement | null;
        if (button) button.disabled = !this.editable;
      }
      if (this.editable) delete doc.documentElement.dataset.preview;
      else {
        doc.documentElement.dataset.preview = phase;
        doc.dispatchEvent(new Event("previewpending"));
      }
    }
    this.iframe?.setAttribute("aria-busy", String(phase === "pending"));
  }

  private invalidate() {
    this.controller?.abort();
    window.clearTimeout(this.refreshTimer);
    this.awaitingSave = undefined;
    this.exportToken++;
    this.mark("pending");
    this.setStatus("갱신 중 · 내보내기 대기");
    return ++this.renderToken;
  }

  private async checkSave(file: TFile) {
    const token = this.renderToken;
    try {
      const source = await this.app.vault.read(file);
      if (token !== this.renderToken) return;
      // Obsidian sends a modify event after saving the text we already
      // measured. Confirm that exact source without disturbing the player.
      if (
        this.awaitingSave &&
        this.sameSource(source, this.awaitingSave.source) &&
        matchesNote(this.app, file, this.renderedPath, source)
      ) {
        this.setStatus(this.awaitingSave.summary);
        this.editor = undefined;
        this.awaitingSave = undefined;
        this.mark("ready", source);
        return;
      }
    } catch {
      // A normal render will report any persistent vault error.
    }
    if (token === this.renderToken) this.scheduleRefresh();
  }

  private sameSource(a: string, b: string) {
    return a === b || a.replace(/\r\n?/g, "\n") === b.replace(/\r\n?/g, "\n");
  }

  private openEditor(file: TFile, stored: string) {
    // A pane can re-use an Editor for another note between the event and
    // the scheduled refresh. Verify the association before reading any text.
    const editors = (this.app.workspace.getLeavesOfType?.("markdown") ?? [])
      .map((leaf) => leaf.view as MarkdownView)
      .filter((view) => view.file === file && view.editor)
      .map((view) => view.editor);
    const latest = this.editor;
    this.editor = undefined;
    if (latest && editors.includes(latest)) return latest;
    return editors.find(
      (editor) => !this.sameSource(editor.getValue(), stored),
    );
  }

  private deferForEditing() {
    if (
      !this.editable ||
      this.mounted?.path !== this.currentFile?.path ||
      (!this.writing &&
        !this.mounted?.doc.querySelector(
          ".typing,#stage.dragging,#editbox[open],#layout-panel[open],body[data-adjusting]",
        ))
    )
      return false;
    // Keep unsent text, drag state and editor fields alive until the user
    // commits or cancels. A later source change supersedes this same timer.
    this.controller?.abort();
    this.renderToken++;
    this.exportToken++;
    this.awaitingSave = undefined;
    this.mark("unsaved");
    this.setStatus("직접 편집 중 · 원문 갱신 대기");
    window.clearTimeout(this.refreshTimer);
    this.refreshTimer = window.setTimeout(
      () => void this.renderCurrentFile(),
      100,
    );
    return true;
  }

  private scheduleRefresh() {
    if (this.deferForEditing()) return;
    this.invalidate();
    this.refreshTimer = window.setTimeout(
      () => void this.renderCurrentFile(),
      40,
    );
  }

  /** A load belongs to one render. Never patch a previous iframe document
   * while its replacement is still parsing. */
  private async mount(
    state: PlayerState,
    path: string,
    current: number,
    signal: AbortSignal,
  ) {
    const iframe = this.iframe!;
    const generation = this.renderToken;
    const reuse = !!state.faceLength && hasBundle(iframe.ownerDocument);
    const group = state.pages[current].group;
    const frame = current - state.pages.findIndex((p) => p.group === group);
    this.mounted = undefined;
    iframe.inert = true;
    await new Promise<void>((resolve, reject) => {
      // Bind the exact fonts before installPlayer reads the stage. The load
      // path remains a fallback for hosts without same-origin frame events.
      let prepared: Document | undefined;
      const prepare = () => {
        const doc = iframe.contentDocument;
        if (
          prepared === doc ||
          signal.aborted ||
          generation !== this.renderToken ||
          doc?.body?.dataset.generation !== String(generation) ||
          !doc.getElementById("stage")
        )
          return;
        if (state.background)
          doc.documentElement.style.setProperty(
            "--preview-plate",
            state.background,
          );
        if (reuse && !attachBundle(iframe.ownerDocument, doc)) {
          const style = makeElement(doc, "style");
          style.textContent = state.css.slice(0, state.faceLength);
          doc.head.appendChild(style);
        }
        prepared = doc;
      };
      const finish = (error?: Error) => {
        iframe.removeEventListener("achmage-prepare-stage", prepare);
        window.clearTimeout(timeout);
        iframe.removeEventListener("load", loaded);
        signal.removeEventListener("abort", cancelled);
        if (error) reject(error);
        else resolve();
      };
      const loaded = () => {
        const doc = iframe.contentDocument;
        if (
          signal.aborted ||
          doc?.body?.dataset.generation !== String(generation) ||
          !doc.getElementById("stage")
        )
          return;
        if (!doc.getElementById("count")?.textContent) {
          finish(new Error("Preview player did not initialize"));
          return;
        }
        prepare();
        this.mounted = { path, state, doc };
        const launch = () => this.launchStudio();
        const tray=doc.getElementById("tray");
        if(tray&&!doc.getElementById("studio-edit")){
          const edit=makeElement(doc,"button");edit.id="studio-edit";edit.textContent="편집";
          edit.setAttribute("aria-label","편집");edit.title="이 장표를 Studio에서 편집";
          edit.addEventListener("click",event=>{event.stopPropagation();launch()});
          tray.insertBefore(edit,doc.getElementById("tone"));
        }
        const more=doc.getElementById("direct-more");
        if(more){
          const edit=makeElement(doc,"button");edit.textContent="Studio 7 · 삽입과 디자인";
          edit.addEventListener("click",event=>{event.stopPropagation();launch()});more.append(edit);
        }
        doc.getElementById("stage")?.addEventListener("contextmenu",event=>{
          const target=event.target as Element;
          if(event.defaultPrevented||!target.closest(".sheet")||target.closest("button,input,a,textarea,[contenteditable]")||doc.getSelection()?.toString())return;
          event.preventDefault();launch();
        });
        this.mark("pending");
        // The settled prefix supports navigation, reading and zoom. Its
        // edit controls and both export paths remain locked until complete.
        iframe.inert = false;
        finish();
      };
      const cancelled = () => finish();
      const timeout = window.setTimeout(
        () => finish(new Error("Preview load timeout")),
        8000,
      );
      iframe.addEventListener("achmage-prepare-stage", prepare);
      iframe.addEventListener("load", loaded);
      signal.addEventListener("abort", cancelled, { once: true });
      // srcdoc parses the control document first. The exact same local
      // image is installed before interaction without changing standalone HTML.
      const css = reuse ? state.css.slice(state.faceLength) : state.css;
      const initial = {
        ...state,
        css: state.background
          ? css.replace(state.background, "var(--preview-plate,none)")
          : css,
      };
      iframe.srcdoc = player(initial, group, frame, generation);
    });
  }

  private async renderCurrentFile(): Promise<void> {
    if (!this.currentFile || !this.iframe) return;
    if (this.deferForEditing()) return;
    if(this.lastSaved?.path!==this.currentFile.path)this.leaveReview(true);
    const iframe = this.iframe;
    const file = this.currentFile;
    const path = file.path;
    const token = this.invalidate();
    this.controller = new AbortController();
    const signal = this.controller.signal;
    let prefixTimer: number | undefined;
    const stale = () =>
      signal.aborted || token !== this.renderToken || file.path !== path;
    try {
      const stored = await this.app.vault.read(file);
      if (stale()) return;
      const editor = this.openEditor(file, stored);
      const buffer = editor?.getValue() ?? stored;
      const markdown = this.sameSource(buffer, stored) ? stored : buffer;
      const unsaved =
        markdown !== stored || !matchesNote(this.app, file, path, stored);
      this.editor = unsaved ? editor : undefined;
      let opening: Promise<void> | undefined;
      const deck = await this.plugin.renderer.renderMeasured(
        markdown,
        this.app.vault,
        {
          title: file.basename,
          titleOrigin: "file",
          sourcePath: path,
          host: iframe.ownerDocument,
          signal,
          editable: true,
          livePreview: true,
          onFirstSection:
            this.mounted?.path === path
              ? undefined
              : (state) => {
                  if (stale()) return;
                  this.setStatus("화면 갱신 중 · 내보내기 대기");
                  // Two measured pages can already answer the first Next.
                  // Defer a lone cover on a short note to avoid mounting
                  // and immediately expanding a temporary player.
                  const show = () => {
                    if(stale())return;
                    opening = this.mount(state, path, 0, signal).then(() => {
                      if (!stale()) this.setStatus(state.pages.length === 2
                        ? "첫 두 장 준비 완료 · 나머지 갱신 중"
                        : "첫 섹션 준비 완료 · 나머지 갱신 중");
                    }, () => undefined);
                  };
                  if (state.pages.length >= 2 || markdown.length >= 8192) show();
                  else prefixTimer = window.setTimeout(show, 160);
                },
        },
      );
      window.clearTimeout(prefixTimer);
      if (opening) await opening;
      if (stale()) return;
      const next = deck.preview;
      if (next) {
        const prev =
          this.mounted?.path === path &&
          this.mounted.doc === iframe.contentDocument
            ? this.mounted.state
            : undefined;
        let current = 0,
          patched = false;
        if (prev) {
          try {
            const win = iframe.contentWindow as PreviewWindow;
            current = locatePage(
              prev,
              next,
              win.achmageGroupIndex ?? 0,
              win.achmageFrameIndex ?? 0,
            );
            patched = patchPlayer(win, prev, next, current);
          } catch {
            // Detached or incompatible document. Restore the same source anchor.
          }
        }
        if (patched)
          this.mounted = { path, state: next, doc: iframe.contentDocument! };
        else await this.mount(next, path, current, signal);
        if (stale()) return;
      } else {
        // Preserve the renderer contract for older integrations.
        this.mounted = undefined;
        iframe.srcdoc = deck.html;
      }
      this.renderedPath = path;
      this.displayedGeneration = String(token);
      const doc = iframe.contentDocument;
      const held = new Set(deck.heldKeys);
      if (doc?.body && next) {
        doc.body.dataset.path = path;
        doc.body.dataset.generation = this.displayedGeneration;
        for (const sheet of Array.from(
          doc.querySelectorAll<HTMLElement>("#stage .sheet[data-key]"),
        )) {
          sheet.toggleAttribute("data-edit-held", held.has(sheet.dataset.key!));
        }
      }
      this.editorEntries = deck.editorEntries ?? [];
      this.pageKeys = (deck.pageKeys ?? []).filter(
        (key, i) =>
          !held.has(key) &&
          !deck.plans?.[i]?.locked &&
          !deck.plans?.[i]?.provisional,
      );
      this.groups = new Set(
        deck.plans?.flatMap((p) =>
          p && !p.locked && !p.provisional ? [p.groupId] : [],
        ),
      );
      iframe.inert = false;
      this.syncDisplay();
      const provisional =
        deck.plans?.some((p) => p?.provisional) || incompleteMarkdown(markdown);
      const waiting = unsaved || !matchesNote(this.app, file, path, markdown);
      this.mark(
        provisional ? "provisional" : waiting ? "unsaved" : "ready",
        markdown,
      );
      const stats = deck.layoutStats;
      this.updateMedia?.(deck.media);
      const summary =
        deck.slideCount +
        " slides" +
        (deck.media ? " · " + mediaPermission(deck.media.externalImages, iframe.ownerDocument) : "") +
        (stats?.storage === "hit"
          ? " · cached"
          : stats?.storage === "partial"
            ? " · " + stats.reused + " sections reused"
            : "") +
        (stats?.held ? " · " + stats.held + "개 편집 보류" : "");
      if (waiting && !provisional)
        this.awaitingSave = { source: markdown, summary };
      this.setStatus(
        provisional
          ? "입력 중인 표 또는 코드 · 임시 미리보기 · " + summary
          : waiting
            ? "원문 저장 대기 · " + summary
            : summary,
      );
      if(!waiting&&!provisional&&this.mounted){
        const frame=this.mounted;
        try{
          const linked=await readLinked(this.app,file,markdown);
          if(stale())return;
          if(linked){
            const scene=await frameScene(frame,markdown,file.basename);
            if(stale())return;
            if(this.app.loadLocalStorage?.("asu7-auto:"+path)===linked.deck.revision){
              this.lastSaved={project:linked,decorate:scene.decorate,path};
              this.leaveReview();this.setStatus("자동 렌더링 사용 중 · 저장한 편집본은 보관됩니다.");
            }else this.showLinked(linked,scene.decorate);
          }else this.leaveReview(true);
        }catch(error){
          if(!stale()){this.leaveReview(true);this.setStatus(error instanceof Error?error.message:"편집본을 불러오지 못했습니다.")}
        }
      }else this.leaveReview(true);
    } catch (error) {
      window.clearTimeout(prefixTimer);
      if (stale()) return;
      this.mark("failed");
      iframe.inert = false;
      console.error("Achmage Slides render error:", error);
      this.setStatus(`Error: ${error}`);
    }
  }

  private async exportHTML(): Promise<void> {
    const file = this.currentFile;
    const source = this.exportSource;
    const path = this.renderedPath;
    const exportPath = htmlDestination(path);
    if (
      !file ||
      source === undefined ||
      !exportPath ||
      exportPath === path ||
      incompleteMarkdown(source) ||
      !matchesNote(this.app, file, path, source)
    )
      return;
    const token = ++this.exportToken;
    const current = () =>
      token === this.exportToken &&
      file === this.currentFile &&
      matchesNote(this.app, file, path, source) &&
      source === this.exportSource;
    try {
      if ((await this.app.vault.read(file)) !== source || !current()) return;
      const deck = await this.plugin.renderer.renderMeasured(
        source,
        this.app.vault,
        {
          title: file.basename,
          titleOrigin: "file",
          sourcePath: path,
          signal: this.controller?.signal,
        },
      );
      if (!current()) return;
      if (
        deck.plans?.some((p) => p?.provisional) ||
        (await this.app.vault.read(file)) !== source
      ) {
        if (current()) this.scheduleRefresh();
        return;
      }
      if (
        !current() ||
        htmlDestination(file.path) !== exportPath ||
        exportPath === file.path
      )
        return;
      if (deck.media) new Notice(mediaSummary(deck.media, this.containerEl.ownerDocument), 10000);
      await this.app.vault.adapter.write(exportPath, deck.html);
      if (current()) this.setStatus(`Exported: ${exportPath}`);
    } catch (error) {
      if (!current()) return;
      console.error("Achmage Slides export error:", error);
      this.setStatus(`Export error: ${error}`);
    }
  }

  private setStatus(text: string): void {
    if (this.statusEl) {
      this.statusEl.textContent = text;
      this.statusEl.parentElement?.classList.toggle(
        "needs-attention",
        /error|실패|편집 보류|입력 중|저장 대기|갱신 중|갱신 대기/i.test(text),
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
