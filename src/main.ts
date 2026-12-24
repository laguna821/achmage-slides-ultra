import { registerStudio } from "./studio7/obsidian";
import { attachMediaEvents } from "./v4/media";
import { mediaSummary } from "./v6/media";
import { closeLanguage } from "./v4/language";
import { forgetWords } from "./v4/graph";
import { registerBundle } from "./v4/liveFonts";
import { htmlDestination, incompleteMarkdown, matchesNote } from "./v4/exportSource";
import { requestUrl, Platform, FileSystemAdapter, FuzzySuggestModal, Notice, Plugin, TFile, type TAbstractFile, TFolder } from "obsidian";
import {
  type AchmageSettings,
  DEFAULT_SETTINGS,
  AchmageSettingTab,
} from "./settings";
import { loadVisuals, visuals } from "./assets/visuals";
import { stockPlate } from "./assets/plate";
import { migrate, type Preset } from "./settingsDefaults";
import { NoteRenderer } from "./v2/render";
import { SlidePreviewView, SLIDE_VIEW_TYPE } from "./view/slidePreviewView";
import { VideoExportService } from "./video/videoExportService";
import { registerSharing, ShareDialog } from "./share/plugin";

const MP4_FORMAT_NAME = "MP4";

export default class AchmageSlides extends Plugin {
  settings: AchmageSettings = DEFAULT_SETTINGS;
  renderer!: NoteRenderer;
  videoExportService!: VideoExportService;
  private tier3ResolvedOverrides: Record<string, string> = {};

  async onload(): Promise<void> {
    await loadVisuals(this);
    this.register(attachMediaEvents(this.app.vault, this.app.metadataCache,
      url=>requestUrl({url, throw:false, headers:{Accept:"image/*"}})));
    this.register(() => { closeLanguage(); forgetWords(); });
    await this.injectBundledFonts();
    await this.loadSettings();
    this.renderer = new NoteRenderer(this.settings);
    registerSharing(this);
    registerStudio(this);
    // v7.0 — 로컬 override 이미지를 미리 data URI로 읽어 렌더러에 주입(있을 때만).
    await this.resolveTier3Overrides();
    this.videoExportService = new VideoExportService({
      app: this.app,
      createRenderer: () => this.createVideoRendererSnapshot(),
    });
    this.register(() => this.videoExportService.dispose());

    // Register the slide preview view
    this.registerView(
      SLIDE_VIEW_TYPE,
      (leaf) => new SlidePreviewView(leaf, this),
    );

    // Command: Open slide preview
    this.addCommand({
      id: "open-slide-preview",
      name: "Open slide preview",
      callback: () => this.activateSlideView(),
    });

    // Command: Export current file as HTML slides
    this.addCommand({
      id: "export-html",
      name: "Export slides as HTML",
      callback: () => this.exportCurrentFileAsHTML(),
    });

    this.addCommand({
      id: "export-mp4",
      name: `Export current note as ${MP4_FORMAT_NAME}`,
      checkCallback: (checking) => {
        const file = this.app.workspace.getActiveFile();
        const available = !Platform?.isMobile && Boolean(file && file.extension === "md");
        if (!checking && file && available) this.openVideoExport(file);
        return available;
      },
    });

    // PR3 — bind +/- to base font size from anywhere. Default hotkey is left
    // unset (Obsidian convention) so the user maps a shortcut via Settings →
    // Hotkeys to whatever doesn't conflict with their workflow. The Type
    // Quick Controls popover (slidePreviewView) covers the in-toolbar path.
    this.addCommand({
      id: "increase-base-font-size",
      name: "Increase base font size (1px)",
      callback: async () => {
        const next = Math.min(40, this.settings.baseFontSize + 1);
        if (next !== this.settings.baseFontSize) {
          this.settings.baseFontSize = next;
          await this.saveSettings();
        }
      },
    });
    this.addCommand({
      id: "decrease-base-font-size",
      name: "Decrease base font size (1px)",
      callback: async () => {
        const next = Math.max(16, this.settings.baseFontSize - 1);
        if (next !== this.settings.baseFontSize) {
          this.settings.baseFontSize = next;
          await this.saveSettings();
        }
      },
    });

    // Add settings tab
    this.addSettingTab(new AchmageSettingTab(this.app, this));

    // Add ribbon icon
    this.addRibbonIcon("presentation", "Open Achmage Slides", () => {
      void this.activateSlideView();
    });
  }

  /**
   * Register the bundled fonts on the MAIN Obsidian document via the FontFace
   * API before the first Pretext measurement. Preview and HTML use matching faces.
   */
  private async injectBundledFonts(): Promise<void> {
    const host = activeDocument;
    const fonts=host.fonts;
    const { google, pretendard, mono } = visuals();
    const faces = [
      new FontFace("Google Sans Flex", `url(${google})`, {
        weight: "100 900",
        display: "block",
      }),
      new FontFace("Pretendard Variable", `url(${pretendard})`, {
        weight: "100 900",
        display: "block",
      }),
      new FontFace("JetBrains Mono", `url(${mono})`, {
        weight: "100 800",
        display: "block",
      }),
    ];
    await Promise.all(
      faces.map(async (face) => {
        try {
          fonts.add(await face.load());
          this.register(() => fonts.delete(face));
        } catch (e) {
          console.warn("Bundled font unavailable", face.family, e);
        }
      }),
    );
    this.register(registerBundle(host,faces));
  }

  async loadSettings(): Promise<void> {
    const loaded = (await this.loadData()) as Partial<AchmageSettings> | null;
    this.settings = migrate(loaded);
    if ((loaded?.settingsVersion ?? 0) < this.settings.settingsVersion) await this.saveData(this.settings);
  }

  openShare(file?:TFile,configure=false) {
    new ShareDialog(this,file,configure).open();
  }

  private saving: Promise<void> = Promise.resolve();
  /** A pointer release is a settings write, never a full preview refresh. */
  persistDisplay(): Promise<void> {
    this.saving = this.saving
      .catch(() => undefined)
      .then(() => this.saveData(this.settings));
    return this.saving;
  }
  sceneThumbnail(key: Preset) {
    const mode = this.settings.tier3WashMode;
    const dark = mode === "dark" || (mode === "auto" &&
      (key === "signature" || key === "hallym" || key === "spectrum" || key === "oxide"));
    return this.tier3ResolvedOverrides[key] || stockPlate(visuals().plates, key, dark);
  }
  pickSceneImage(after?: () => void): void {
    const theme = this.settings.defaultTheme;
    const select = (file: TFile) => {
      this.settings.tier3BgOverrides[theme] = file.path;
      this.settings.tier3Backgrounds = true;
      void this.saveSettings().then(after);
    };
    // Browse one requested folder at a time without listing the whole vault.
    const browse = (folder: TFolder) => {
      const picker = new (class extends FuzzySuggestModal<TAbstractFile> {
        getItems() {
          const entries = folder.children.filter(f =>
            !(f instanceof TFile) || /^(webp|png|jpg|jpeg|gif|svg)$/i.test(f.extension));
          return folder.parent ? [folder.parent, ...entries] : entries;
        }
        getItemText(item: TAbstractFile) {
          if (item === folder.parent) return "../ " + item.path;
          return item instanceof TFile ? item.path : item.name + "/";
        }
        onChooseItem(item: TAbstractFile) {
          if (item instanceof TFile) select(item);
          else if (item instanceof TFolder) browse(item);
        }
      })(this.app);
      picker.setPlaceholder("배경 이미지 · " + folder.path);
      picker.open();
    };
    browse(this.app.vault.getRoot());
  }

  async saveDisplaySettings(): Promise<void> {
    this.renderer.updateSettings(this.settings);
    for (const { view } of this.app.workspace.getLeavesOfType(
      SLIDE_VIEW_TYPE,
    )) {
      if (view instanceof SlidePreviewView) view.syncDisplay();
    }
    await this.persistDisplay();
  }

  async saveSettings(): Promise<void> {
    await this.persistDisplay();
    this.renderer.updateSettings(this.settings);
    // v7.0 — override 입력이 바뀌었을 수 있으니 로컬 이미지를 다시 해석한 뒤 재렌더.
    await this.resolveTier3Overrides();
    // Force re-render of any open slide preview so settings changes
    // (typography, theme, layout) take effect immediately.
    this.app.workspace.getLeavesOfType(SLIDE_VIEW_TYPE).forEach((leaf) => {
      const view = leaf.view;
      if (view instanceof SlidePreviewView) {
        view.refresh();
      }
    });
  }

  private imageRequest = 0;
  private async resolveTier3Overrides(): Promise<void> {
    const out: Record<string, string> = {};
    const request = ++this.imageRequest;
    const overrides = {
      ...this.settings.tier3BgOverrides,
      mark: this.settings.hallymMark ?? "",
    };
    for (const [themeId, raw] of Object.entries(overrides)) {
      const ref = (raw ?? "").trim();
      if (!ref) continue;
      if (/^(https?:|data:|app:)/i.test(ref)) continue; // URL은 렌더러가 직접 처리
      const dataUri = await this.readLocalImageAsDataUri(ref);
      if (dataUri) out[themeId] = dataUri;
    }
    if (request !== this.imageRequest) return;
    this.tier3ResolvedOverrides = { ...out };
    this.renderer.setTier3ResolvedOverrides(this.tier3ResolvedOverrides);
  }

  /** Create one export-only renderer detached from later settings mutations. */
  private createVideoRendererSnapshot(): NoteRenderer {
    const settings = JSON.parse(
      JSON.stringify(this.settings),
    ) as AchmageSettings;
    const renderer = new NoteRenderer(settings);
    renderer.setTier3ResolvedOverrides({ ...this.tier3ResolvedOverrides });
    return renderer;
  }

  openVideoExport(
    file: TFile | null = this.app.workspace.getActiveFile(),
  ): void {
    if (!file || file.extension !== "md") return;
    if (Platform?.isMobile) { new Notice("MP4 내보내기는 데스크톱에서 지원합니다."); return; }
    this.videoExportService.open(file);
  }

  /**
   * 파일명/상대경로/절대경로를 받아 vault adapter로 읽어 base64 data URI로 변환.
   * 후보 경로(순서대로 시도): ① 절대경로면 vault 루트를 떼어 vault-relative化,
   * ② 입력 그대로(vault-relative), ③ 플러그인 폴더 기준(파일명만 넣은 경우).
   * 어느 것도 없으면 null → 호출부가 번들 기본으로 폴백.
   */
  private async readLocalImageAsDataUri(ref: string): Promise<string | null> {
    const adapter = this.app.vault.adapter;
    const norm = ref.replace(/\\/g, "/").trim();
    const candidates: string[] = [];
    let base = "";
    if (!Platform?.isMobile && FileSystemAdapter && adapter instanceof FileSystemAdapter) {
      try {
        base = adapter.getBasePath().replace(/\\/g, "/").replace(/\/+$/, "");
      } catch {
        base = "";
      }
    }
    if (base && norm.toLowerCase().startsWith(base.toLowerCase() + "/")) {
      candidates.push(norm.slice(base.length + 1));
    }
    if (
      norm.split("/").includes("..") ||
      !/\.(?:webp|png|jpg|jpeg|gif|svg)$/i.test(norm)
    )
      return null;
    if (!norm.startsWith("/") && !norm.includes(":")) candidates.push(norm);
    if (this.manifest.dir) candidates.push(`${this.manifest.dir}/${norm}`);

    for (const p of candidates) {
      try {
        if (await adapter.exists(p)) {
          const buf = await adapter.readBinary(p);
          return `data:${this.mimeFromExt(p)};base64,${this.arrayBufferToBase64(buf)}`;
        }
      } catch {
        // 다음 후보 시도
      }
    }
    return null;
  }

  private mimeFromExt(p: string): string {
    const e = p.toLowerCase();
    if (e.endsWith(".png")) return "image/png";
    if (e.endsWith(".jpg") || e.endsWith(".jpeg")) return "image/jpeg";
    if (e.endsWith(".gif")) return "image/gif";
    if (e.endsWith(".svg")) return "image/svg+xml";
    return "image/webp";
  }

  private arrayBufferToBase64(buf: ArrayBuffer): string {
    const bytes = new Uint8Array(buf);
    let binary = "";
    const chunk = 0x8000;
    for (let i = 0; i < bytes.length; i += chunk) {
      binary += String.fromCharCode(
        ...bytes.subarray(i, Math.min(i + chunk, bytes.length)),
      );
    }
    return btoa(binary);
  }

  async editCurrentNoteInStudio(file:TFile):Promise<void>{
    await this.activateSlideView();
    const view=this.app.workspace.getLeavesOfType(SLIDE_VIEW_TYPE)[0]?.view;
    if(view instanceof SlidePreviewView)await view.prepareStudio(file);
    else new Notice("슬라이드 미리보기를 열 수 없습니다.");
  }

  private async activateSlideView(): Promise<void> {
    const { workspace } = this.app;

    let leaf = workspace.getLeavesOfType(SLIDE_VIEW_TYPE)[0];

    if (!leaf) {
      const rightLeaf = workspace.getRightLeaf(false);
      if (rightLeaf) {
        leaf = rightLeaf;
        await leaf.setViewState({
          type: SLIDE_VIEW_TYPE,
          active: true,
        });
      }
    }

    if (leaf) {
      await workspace.revealLeaf(leaf);
    }
  }

  private async exportCurrentFileAsHTML(): Promise<void> {
    const activeFile = this.app.workspace.getActiveFile();
    if (!activeFile || activeFile.extension !== "md") {
      return;
    }

    const path = activeFile.path;
    const output=htmlDestination(path);
    const markdown = await this.app.vault.read(activeFile);
    const current = () => matchesNote(this.app,activeFile,path,markdown);
    if (!output || !current() || incompleteMarkdown(markdown)) {
      new Notice("노트를 저장한 후 다시 내보내세요.");
      return;
    }
    const deck = await this.renderer.renderMeasured(markdown, this.app.vault, {
      title: activeFile.basename,
      titleOrigin: "file",
      sourcePath: path,
    });
    if (deck.plans?.some((plan)=>plan?.provisional) || !current() ||
        (await this.app.vault.read(activeFile))!==markdown || !current()) {
      new Notice("노트가 변경되었거나 작성 중인 표와 코드가 있습니다. 편집을 마친 뒤 다시 내보내세요.");
      return;
    }
    if (deck.media) new Notice(mediaSummary(deck.media, activeDocument), 10000);
    await this.app.vault.adapter.write(output,deck.html);
  }
}
