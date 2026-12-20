import { clearLayoutCache } from "./v2/cache";
import {
  App,
  type DropdownComponent,
  type SettingDefinitionItem,
  PluginSettingTab,
  Setting,
} from "obsidian";
import type AchmageSlides from "./main";
import {
  choosePreset,
  compositionMode,
  externalImagePolicy,
  presetFor,
  migrate,
  swapLayout,
  swapSnapshot,
  upgradeBackups,
  PRESETS,
  setScene,
  type Preset,
  type SceneLevels,
} from "./settingsDefaults";

export type TypographicScaleName =
  | "minorSecond"
  | "majorSecond"
  | "minorThird"
  | "majorThird"
  | "perfectFourth"
  | "augmentedFourth"
  | "perfectFifth"
  | "goldenRatio";

export const TYPOGRAPHIC_SCALES: Record<
  TypographicScaleName,
  { label: string; ratio: number }
> = {
  minorSecond: { label: "Minor Second (1.067)", ratio: 1.067 },
  majorSecond: { label: "Major Second (1.125)", ratio: 1.125 },
  minorThird: { label: "Minor Third (1.200)", ratio: 1.2 },
  majorThird: { label: "Major Third (1.250)", ratio: 1.25 },
  perfectFourth: { label: "Perfect Fourth (1.333)", ratio: 1.333 },
  augmentedFourth: { label: "Augmented Fourth (1.414)", ratio: 1.414 },
  perfectFifth: { label: "Perfect Fifth (1.500)", ratio: 1.5 },
  goldenRatio: { label: "Golden Ratio (1.618)", ratio: 1.618 },
};

// ---------------------------------------------------------------------------
// Settings Interface
// ---------------------------------------------------------------------------

export interface AchmageSettings {
  shareLibrary?: import("./share/library").Library;
  /** Settings schema version for migrations */
  settingsVersion: number;
  semanticSelection?: import("./v3/selection").SelectionMode;
  layoutEngine?: "v2" | "semantic" | "blocks";
  typographyMode?: "auto" | "fixed";
  density?: import("./v3/semantic").Density;
  groupPreferences?: Record<
    string,
    Record<string, import("./v3/semantic").Preference>
  >;
  legacyLayout?: Partial<AchmageSettings>;
  upgradeSnapshot?: Partial<AchmageSettings>;
  priorUpgradeSnapshot?: Partial<AchmageSettings>;
  olderUpgradeSnapshots?: Partial<AchmageSettings>[];
  /** Theme to use when frontmatter doesn't specify one */
  defaultTheme: string;
  /** Base font size in px */
  baseFontSize: number;
  /** Typographic scale ratio */
  typographicScale: TypographicScaleName;

  headingDivider: number[];
  autoPaginate: boolean;
  defaultTransition: string;
  mathEngine: "mathjax" | "katex";
  autoContinuedFrames: boolean;
  tier2Layouts: boolean;
  tier3BodyPolishing: boolean;
  sceneArt?: Partial<Record<Preset, "layered" | "lines" | "image">>;
  tier3Backgrounds: boolean;
  tier3WashMode: "auto" | "light" | "dark";
  tier3WashOpacity: number;
  tier3BgOverrides: Record<string, string>;
  fontChoice?: "auto" | "pretendard" | "google";
  hallymMark?: string;
  motion?: "auto" | "reduce";
  externalImages?: boolean;
  /** 5.2.0 saved externalImages=true even for new, offline Presentation installs. */
  presentationExternalImages?: boolean;
  cacheLayouts?: boolean;
  autoHideControls?: boolean;
  sceneOpacity?: number;
  bodyWashOpacity?: number;
  sceneLevels?: Partial<Record<Preset, SceneLevels>>;
  slideEdits?: Record<string, Record<string, import("./v2/direct").Adjustment>>;
  autoChart?: boolean;
  autoDiagrams?: boolean;
  proseLayout?: boolean;
  figureEdits?: import("./v2/edits").PatchStore;
  previousSettings?: Partial<AchmageSettings>;
}
export { DEFAULT_SETTINGS } from "./settingsDefaults";

export class AchmageSettingTab extends PluginSettingTab {
  constructor(
    app: App,
    private plugin: AchmageSlides,
  ) {
    super(app, plugin);
  }
  private selectedPane = 0;
  private panel?: HTMLElement;
  getSettingDefinitions(): SettingDefinitionItem[] {
    const kr = (this.containerEl.ownerDocument.documentElement.lang || navigator.language).startsWith("ko");
    return [{
      name: kr ? "슬라이드 디자인 · 글꼴 · 구성 · 발표와 저장" : "Slide design, type, layout and playback",
      desc: kr
        ? "테마, 배경, 본문 크기, 제목 비율, 밀도, 도식, 애니메이션, 캐시 및 이전 설정"
        : "Theme, background, font size, heading scale, density, diagrams, animation, cache and previous preferences",
      render: (setting) => {
        const root = setting.settingEl;
        root.addClass("asu-settings-host");
        const panel = root.createDiv("asu-settings-editor");
        this.panel = panel;
        this.renderPane();
        return () => { if (this.panel === panel) this.panel = undefined; };
      },
    }];
  }
  private renderPane(): void {
    const el = this.panel;
    if (!el) return;
    el.empty();
    el.addClass("achmage-settings-tab");
    const kr = (
      el.ownerDocument.documentElement.lang || navigator.language
    ).startsWith("ko");
    const ko: Record<string, string> = {
      "Auto-hide presentation controls": "도구 자동 숨김",
      "Move to either edge or focus a control to reveal the tools. The progress line stays visible.":
        "화면 위아래에 마우스를 대거나 탭 키로 도구를 엽니다. 진행선은 항상 표시됩니다.",
      "Color mode": "화면 명암",
      "Automatic alternates Hallym covers and dividers. Body slides stay light.":
        "한림 자동 모드는 표지와 간지에서 네이비와 흰색을 교차하고 본문은 밝게 유지합니다.",
      Automatic: "자동",
      Light: "라이트",
      Dark: "다크",
      Typeface: "서체",
      "Bundled fonts work offline. Korean uses Pretendard.":
        "한글은 내장 프리텐다드를 사용합니다.",
      "Match preset": "테마에 맞추기",
      "Base font size": "본문 크기",
      "Body text size in pixels (16–40)": "16–40px",
      "Heading scale": "제목 크기 비율",
      "Slide breaks": "섹션 시작",
      "Start a section at these heading levels. Large blocks always continue safely.":
        "새 섹션을 시작할 제목 수준을 쉼표로 구분합니다. 예시 1, 2",
      "Automatic card layouts": "목록을 벤토 카드로",
      "Plain lists work without bold labels or colons.":
        "일반 글머리표나 번호 목록도 카드로 배치합니다.",
      "Emphasize short passages": "짧은 문장 강조",
      "Pace long passages": "긴 글 나누기",
      "Use paragraph and sentence boundaries to compose a readable sequence.":
        "문단과 문장 경계를 찾아 발표 분량으로 나눕니다.",
      "Illustrate explicit relationships": "관계가 분명한 문장에 도식 추가",
      "Keep the complete paragraph alongside supported processes, timelines, categories and shares.":
        "순서·연표·분류·비율을 도식화하고 문단을 보존합니다.",
      "Chart compatible two-column tables": "두 열 수치 표에 차트 추가",
      "Always keep the complete table.": "원래 표와 모든 행을 유지합니다.",
      "Page numbers": "쪽 번호",
      "Reduce motion": "동작 줄이기",
      "System preferences always take priority.":
        "시스템에서 동작 줄이기를 켜면 자동 적용됩니다.",
      "Background artwork": "배경 이미지",
      "Every slide uses the artwork with a mask chosen for its content.":
        "글·표·도식마다 다른 필터로 글자를 보호합니다.",
      "Scene strength": "이미지 강도",
      "Image intensity for this preset": "선택한 테마의 모든 장에 적용됩니다.",
      "Cover wash": "표지 워시",
      "Cover and section titles": "높일수록 제목 뒤의 사진이 연해집니다.",
      "Body wash": "본문 워시",
      "Keep text readable over the full image.":
        "글과 표 뒤에 보이는 이미지 농도를 조절합니다.",
      "Reset artwork": "테마 배경 복원",
      "Restore this preset’s image, scene and wash. Use automatic colors.":
        "이 테마의 사진과 강도를 복원하고 명암을 자동으로 바꿉니다.",
      "Custom image": "내 이미지",
      "Bundled image": "기본 배경",
      "Choose image": "이미지 선택",
      "Local emblem": "내 학교 표식",
      "Optional vault or plugin image path. Included in your exports when enabled.":
        "볼트나 플러그인 폴더 안의 이미지 경로를 입력합니다. 내보내기에도 포함됩니다.",
      "Remember slide layouts": "배치 기억하기",
      "Reuse the most recent version of each note in local device storage.":
        "이 기기에 노트별 최신 렌더링을 보관합니다.",
      "Local slide cache": "로컬 캐시",
      "Clearing the cache keeps your display edits.":
        "캐시를 지워도 화면 편집은 유지됩니다.",
      "Previous preferences": "업데이트 전 설정",
      "Restore your pre-upgrade settings with the closest offline preset. The backup stays available.":
        "이전 설정에 가장 가까운 테마로 되돌립니다. 백업은 유지됩니다.",
      Restore: "복원",
      "Clear cache": "캐시 지우기",
      Cleared: "지웠습니다",
    };
    const tr = (label: string) => (kr ? (ko[label] ?? label) : label);
    const names = kr
      ? ["디자인", "글꼴", "슬라이드 구성", "발표·저장"]
      : ["Design", "Type", "Layout", "Playback"];
    const tabs = el.createDiv("asu-tabs");
    tabs.setAttribute("role", "tablist");
    tabs.setAttribute("aria-label", kr ? "슬라이드 설정" : "Slide settings");
    const panes = names.map((title, i) => {
      const panel = el.createDiv("asu-pane");
      panel.id = "asu-pane-" + i;
      panel.setAttribute("role", "tabpanel");
      panel.setAttribute("aria-labelledby", "asu-tab-" + i);
      const btn = tabs.createEl("button", { text: title });
      btn.id = "asu-tab-" + i;
      btn.type = "button";
      btn.setAttribute("role", "tab");
      btn.setAttribute("aria-controls", panel.id);
      btn.onclick = () => show(i, true);
      btn.onkeydown = (e) => {
        const next: Record<string, number> = {
          ArrowRight: i + 1,
          ArrowLeft: i - 1,
          Home: 0,
          End: names.length - 1,
        };
        if (!Object.hasOwn(next, e.key)) return;
        e.preventDefault();
        e.stopPropagation();
        show((next[e.key] + names.length) % names.length, true);
      };
      return { btn, panel };
    });
    const show = (idx: number, focus = false) => {
      this.selectedPane = idx;
      panes.forEach(({ btn, panel }, i) => {
        panel.hidden = i !== idx;
        btn.tabIndex = i === idx ? 0 : -1;
        btn.setAttribute("aria-selected", String(i === idx));
      });
      if (focus) panes[idx].btn.focus({ preventScroll: true });
    };
    show(this.selectedPane);
    const [design, containerEl, layout, playback] = panes.map((p) => p.panel);
    let target = playback;
    const choices = (d: DropdownComponent, options: Record<string, string>) => {
      for (const [key, label] of Object.entries(options))
        d.addOption(key, tr(label));
      return d;
    };
    const s = this.plugin.settings;
    const save = async (refresh = false) => {
      await this.plugin.saveSettings();
      if (refresh) this.renderPane();
    };
    const row = (name: string, desc = "") =>
      new Setting(target).setName(tr(name)).setDesc(tr(desc));
    row(kr ? "웹 공유" : "Web sharing", kr ? "내 GitHub Pages에 발표를 공개하고 같은 주소에서 관리합니다." : "Publish to your personal GitHub Pages site.")
      .addButton(b=>b.setButtonText(kr?"GitHub 연결":"Connect GitHub").onClick(()=>this.plugin.openShare(undefined,true)))
      .addButton(b=>b.setButtonText(kr?"공유한 슬라이드":"Shared slides").onClick(()=>this.plugin.openShare()));
    row(
      "Auto-hide presentation controls",
      "Move to either edge or focus a control to reveal the tools. The progress line stays visible.",
    ).addToggle((d) =>
      d.setValue(s.autoHideControls !== false).onChange(async (v) => {
        s.autoHideControls = v;
        await this.plugin.saveDisplaySettings();
      }),
    );
    target = design;
    const gallery = design.createDiv("asu-presets");
    gallery.setAttribute("role", "group");
    gallery.setAttribute("aria-label", kr ? "디자인 프리셋" : "Design preset");
    for (const [key, title] of Object.entries(PRESETS)) {
      const btn = gallery.createEl("button", { cls: "asu-preset" });
      btn.type = "button";
      btn.dataset.theme = key;
      btn.dataset.tone = s.tier3WashMode;
      btn.setAttribute("aria-pressed", String(key === s.defaultTheme));
      const img = this.plugin.sceneThumbnail?.(key as Preset);
      if (img) {
        const plate = btn.createEl("img");
        plate.alt = "";
        plate.src = img;
      } else btn.createDiv("asu-plate");
      btn.createSpan({ text: key === "signature" ? "Signature" : title });
      btn.setAttribute("aria-label", title);
      btn.addEventListener("click", () => {
        if (key === s.defaultTheme) return;
        choosePreset(s, key);
        void save(true).then(() =>
          el
            .querySelector<HTMLButtonElement>(
              '.asu-preset[aria-pressed="true"]',
            )
            ?.focus({ preventScroll: true }),
        );
      });
    }
    row(
      "Color mode",
      s.defaultTheme === "hallym"
        ? "Automatic alternates Hallym covers and dividers. Body slides stay light."
        : kr
          ? "자동은 선택한 테마에 맞춰 글자와 바탕을 함께 바꿉니다."
          : "Automatic coordinates text and background with the preset.",
    ).addDropdown((d) =>
      choices(d, { auto: "Automatic", light: "Light", dark: "Dark" })
        .setValue(s.tier3WashMode)
        .onChange(async (v) => {
          s.tier3WashMode = v as AchmageSettings["tier3WashMode"];
          await save(true);
        }),
    );
    target = containerEl;
    row(
      "Typeface",
      "Bundled fonts work offline. Korean uses Pretendard.",
    ).addDropdown((d) =>
      choices(d, {
        auto: "Match preset",
        pretendard: "Pretendard",
        google: "Google Sans Flex",
      })
        .setValue(s.fontChoice ?? "auto")
        .onChange(async (v) => {
          s.fontChoice = v as AchmageSettings["fontChoice"];
          await save();
        }),
    );
    if (s.layoutEngine !== "v2") {
      row(
        kr ? "글자 크기 조정" : "Type sizing",
        kr
          ? "자동은 제목과 핵심 문장을 키우고, 비교할 때 본문을 기준 크기의 85%까지 조정합니다. 표와 주석은 16px 이상으로 유지합니다."
          : "Grow short titles and focal sentences. Dense text can use 85% of the base. Tables and notes keep a 16px minimum.",
      ).addDropdown((d) =>
        choices(d, kr
          ? {auto: "의미 기반 자동 조정", fixed: "기존 고정 스케일"}
          : {auto: "Semantic sizing", fixed: "Fixed scale"})
          .setValue(s.typographyMode ?? "auto")
          .onChange(async (v) => {
            s.typographyMode = v === "fixed" ? "fixed" : "auto";
            await save(true);
          }),
      );
    }
    // Live preview element for computed sizes
    const typoPreviewEl = containerEl.createEl("p", {
      cls: "setting-item-description",
    });
    typoPreviewEl.addClass("asu-type-sample");
    const updateTypoPreview = () => {
      const s = this.plugin.settings;
      const ratio = TYPOGRAPHIC_SCALES[s.typographicScale].ratio;
      const h3 = Math.round(s.baseFontSize * ratio);
      const h2 = Math.round(s.baseFontSize * Math.pow(ratio, 2));
      const h1 = Math.round(s.baseFontSize * Math.pow(ratio, 3));
      typoPreviewEl.empty();
      typoPreviewEl.createEl("strong", {
        text: kr ? "다음 장면을 읽는 법" : "Read the next scene",
      });
      typoPreviewEl.createSpan({
        text:
          (s.typographyMode !== "fixed" && s.layoutEngine !== "v2" ? (kr ? "기준 · " : "Reference · ") : "") +
          (kr ? "본문 " : "Body ") +
          s.baseFontSize +
          "px   ·   H3 " +
          h3 +
          "px   ·   H2 " +
          h2 +
          "px   ·   H1 " +
          h1 +
          "px",
      });
      typoPreviewEl.dataset.size =
        s.baseFontSize < 23 ? "sm" : s.baseFontSize < 33 ? "md" : "lg";
    };
    updateTypoPreview();

    new Setting(containerEl)
      .setName(tr("Base font size"))
      .setDesc(tr("Body text size in pixels (16–40)"))
      .addSlider((slider) => {
        slider.sliderEl.classList.add("achmage-setting-base-font-slider");
        slider.sliderEl.setAttribute("aria-label", "Base font size");

        // Keep the current value as an editable number input next to the
        // theme-native slider so users can drag or type (16-40, clamped).
        const baseInputEl = createEl("input");
        baseInputEl.type = "number";
        baseInputEl.min = "16";
        baseInputEl.max = "40";
        baseInputEl.step = "1";
        baseInputEl.className = "achmage-base-value";
        baseInputEl.value = String(this.plugin.settings.baseFontSize);
        baseInputEl.title = "Click to type a value (16–40)";

        const commitInput = async () => {
          const raw = parseInt(baseInputEl.value, 10);
          const fallback = this.plugin.settings.baseFontSize;
          const clamped = Math.max(
            16,
            Math.min(40, Number.isFinite(raw) ? raw : fallback),
          );
          baseInputEl.value = String(clamped);
          if (this.plugin.settings.baseFontSize !== clamped) {
            this.plugin.settings.baseFontSize = clamped;
            // SliderComponent.setValue() invokes its change callback in real
            // Obsidian. Direct DOM synchronization avoids a duplicate save.
            slider.sliderEl.value = String(clamped);
            updateTypoPreview();
            await this.plugin.saveSettings();
          }
        };

        baseInputEl.addEventListener("change", () => {
          void commitInput();
        });
        baseInputEl.addEventListener("keydown", (e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            baseInputEl.blur();
          }
        });

        slider
          .setLimits(16, 40, 1)
          .setValue(this.plugin.settings.baseFontSize)

          .onChange(async (value) => {
            this.plugin.settings.baseFontSize = value;
            baseInputEl.value = String(value);
            updateTypoPreview();
            await this.plugin.saveSettings();
          });

        slider.sliderEl.parentElement?.appendChild(baseInputEl);
      });

    new Setting(containerEl).setName(tr("Heading scale")).addDropdown((d) =>
      choices(
        d,
        Object.fromEntries(
          Object.entries(TYPOGRAPHIC_SCALES).map(([k, v]) => [k, v.label]),
        ),
      )
        .setValue(s.typographicScale)
        .onChange(async (v) => {
          s.typographicScale = v as TypographicScaleName;
          updateTypoPreview();
          await save();
        }),
    );
    target = layout;
    const modes: Record<string, string> = kr
      ? { combined: "발표 · 6.0", baseline: "문서 · 5.1", blocks: "블록 · 5.0" }
      : { combined: "Presentation · 6.0", baseline: "Document · 5.1", blocks: "Blocks · 5.0" };
    // Keep genuine older choices reachable without offering experimental modes
    // to new installations or relabeling them as one of the released layouts.
    const saved = [s, s.legacyLayout, ...upgradeBackups(s)];
    if (s.legacyLayout || saved.some(item => item?.layoutEngine === "v2"))
      modes.v2 = kr ? "이전 배치 · 2.0" : "Legacy layout · 2.0";
    if (saved.some(item => item?.semanticSelection === "rules"))
      modes.rules = kr ? "판단 기준 · 이전 설정" : "Rules · Saved setting";
    if (saved.some(item => item?.semanticSelection === "forms"))
      modes.forms = kr ? "소형 추이 · 이전 설정" : "Small multiples · Saved setting";
    const policy = externalImagePolicy(s);
    const permissionNote = !policy.allowed && s.externalImages !== false
      ? kr ? " 문서나 블록으로 전환하면 저장된 설정에 따라 외부 이미지를 불러옵니다."
           : " Switching to Document or Blocks allows external images under your saved preference."
      : "";
    row(
      kr ? "조판 방식" : "Composition",
      (kr ? "발표는 핵심 문장과 근거를 함께 배치합니다. 방식을 바꿔도 직접 편집은 유지됩니다."
          : "Presentation keeps key points with their evidence. Switching layouts preserves your edits.") + permissionNote,
    ).addDropdown(d => choices(d, modes)
      .setValue(compositionMode(s))
      .onChange(async value => {
        if (!Object.hasOwn(modes, value)) return;
        if ((s.layoutEngine === "v2") !== (value === "v2")) swapLayout(s);
        if (value === "blocks") s.layoutEngine = "blocks";
        else if (value === "combined" || value === "baseline" || value === "rules" || value === "forms") {
          s.layoutEngine = "semantic";
          s.semanticSelection = value;
        }
        await save(true);
      }),
    );
    if (s.layoutEngine !== "v2")
      row(
        kr ? "슬라이드 구성" : "Slide composition",
        kr
          ? "혼합형은 질문과 선언을 크게, 비교할 항목은 한 화면에 모읍니다."
          : "Adaptive emphasizes questions and keeps comparisons together.",
      ).addDropdown((d) =>
        choices(
          d,
          kr
            ? { adaptive: "혼합형", dense: "고밀도형", sparse: "저밀도형" }
            : { adaptive: "Adaptive", dense: "Dense", sparse: "Sparse" },
        )
          .setValue(s.density ?? "adaptive")
          .onChange(async (v) => {
            s.density = v === "dense" || v === "sparse" ? v : "adaptive";
            await save();
          }),
      );
    row(
      "Slide breaks",
      "Start a section at these heading levels. Large blocks always continue safely.",
    ).addText((t) =>
      t.setValue(s.headingDivider.join(", ")).onChange(async (v) => {
        s.headingDivider = Array.from(
          new Set(v.match(/[1-6]/g)?.map(Number) ?? []),
        );
        await save();
      }),
    );
    function enabled(
      key:
        | "tier2Layouts"
        | "tier3Backgrounds"
        | "autoChart"
        | "autoDiagrams"
        | "proseLayout"
        | "tier3BodyPolishing"
        | "autoPaginate",
      label: string,
      desc = "",
    ) {
      row(label, desc).addToggle((d) =>
        d.setValue(s[key] !== false).onChange(async (v) => {
          s[key] = v;
          await save(key === "tier3Backgrounds");
        }),
      );
    }
    enabled(
      "tier2Layouts",
      "Automatic card layouts",
      "Plain lists work without bold labels or colons.",
    );
    enabled("tier3BodyPolishing", "Emphasize short passages");
    enabled(
      "proseLayout",
      "Pace long passages",
      "Use paragraph and sentence boundaries to compose a readable sequence.",
    );
    enabled(
      "autoDiagrams",
      "Illustrate explicit relationships",
      "Keep the complete paragraph alongside supported processes, timelines, categories and shares.",
    );
    enabled(
      "autoChart",
      "Chart compatible two-column tables",
      "Always keep the complete table.",
    );
    target = playback;
    const media = kr ? "외부 이미지와 동영상 표지" : "External images and video posters";
    if (policy.localOnly) {
      row(media, kr
        ? "차단됨. 현재 조판 방식은 미리보기와 내보내기에 로컬 이미지만 사용합니다."
        : "Blocked. This layout uses only local images for preview and export.");
    } else {
      row(media, kr
        ? "미리보기와 내보내기에서 원격 이미지와 YouTube 표지를 불러옵니다. 끄면 로컬 이미지만 사용합니다."
        : "Fetch linked images and YouTube thumbnails for preview and export. Turn off for local images only.")
        .addToggle(d => d.setValue(policy.allowed).onChange(async value => {
          s.externalImages = value;
          s.presentationExternalImages = value;
          await save(true);
        }));
    }
    enabled("autoPaginate", "Page numbers");
    row("Reduce motion", "System preferences always take priority.").addToggle(
      (t) =>
        t.setValue(s.motion === "reduce").onChange(async (v) => {
          s.motion = v ? "reduce" : "auto";
          await save();
        }),
    );
    target = design;
    enabled(
      "tier3Backgrounds",
      "Background artwork",
      "Every slide uses the artwork with a mask chosen for its content.",
    );
    if (s.tier3Backgrounds) {
      const preset=presetFor(s.defaultTheme);
      if((preset==="mono"||preset==="oxide")&&!s.tier3BgOverrides[preset])
        row(kr?"배경 표현":"Artwork style",kr?"이 테마에만 적용":"Applies to this theme").addDropdown(d=>d
          .addOption("layered",kr?"선과 질감":"Lines and texture")
          .addOption("lines",kr?"선만":"Lines")
          .addOption("image",kr?"이미지만":"Image")
          .setValue(s.sceneArt?.[preset]??"layered")
          .onChange(async v=>{s.sceneArt={...s.sceneArt,[preset]:v};await save(true)}));
      row("Scene strength", "Image intensity for this preset").addSlider(
        (d) => {
          d.sliderEl.setAttribute("aria-label", "Scene strength");
          d.setLimits(0, 1, 0.05)
            .setValue(s.sceneOpacity ?? 1)

            .onChange(async (v) => {
              setScene(s, v, s.tier3WashOpacity);
              await this.plugin.saveDisplaySettings();
            });
        },
      );
      row("Cover wash", "Cover and section titles").addSlider((d) => {
        d.sliderEl.classList.add("achmage-setting-wash-opacity-slider");
        d.sliderEl.setAttribute("aria-label", "Wash opacity");
        d.setLimits(0, 1, 0.05)
          .setValue(s.tier3WashOpacity)

          .onChange(async (v) => {
            setScene(s, s.sceneOpacity ?? 1, v);
            if (this.plugin.saveDisplaySettings)
              await this.plugin.saveDisplaySettings();
            else await save();
          });
      });
      row("Body wash", "Keep text readable over the full image.").addSlider(
        (d) => {
          d.sliderEl.setAttribute("aria-label", tr("Body wash"));
          d.setLimits(0, 1, 0.05)
            .setValue(s.bodyWashOpacity ?? 0.55)
            .onChange(async (v) => {
              setScene(s, s.sceneOpacity ?? 1, s.tier3WashOpacity, v);
              await this.plugin.saveDisplaySettings();
            });
        },
      );
      row(
        "Custom image",
        s.tier3BgOverrides[s.defaultTheme] || "Bundled image",
      ).addButton((b) =>
        b
          .setButtonText(tr("Choose image"))
          .onClick(() => this.plugin.pickSceneImage(() => this.renderPane())),
      );
      row(
        "Reset artwork",
        "Restore this preset’s image, scene and wash. Use automatic colors.",
      ).addButton((b) =>
        b.setButtonText(tr("Restore")).onClick(async () => {
          choosePreset(s, s.defaultTheme, true);
          await save(true);
        }),
      );
    }
    if (s.defaultTheme === "hallym")
      row(
        "Local emblem",
        "Optional vault or plugin image path. Included in your exports when enabled.",
      ).addText((t) =>
        t.setValue(s.hallymMark ?? "").onChange(async (v) => {
          s.hallymMark = v.trim();
          await save();
        }),
      );
    target = playback;
    row(
      "Remember slide layouts",
      "Reuse the most recent version of each note in local device storage.",
    ).addToggle((d) =>
      d.setValue(s.cacheLayouts !== false).onChange(async (v) => {
        s.cacheLayouts = v;
        if (!v) await clearLayoutCache(this.plugin.app.vault);
        await save();
      }),
    );
    row(
      "Local slide cache",
      "Clearing the cache keeps your display edits.",
    ).addButton((b) =>
      b.setButtonText(tr("Clear cache")).onClick(async () => {
        await clearLayoutCache(this.plugin.app.vault);
        b.setButtonText(tr("Cleared"));
      }),
    );
    upgradeBackups(s).forEach((backup, index) => {
      const version = backup.settingsVersion;
      const name = kr ? "설정과 편집 백업" : "Settings and edit backup";
      const schema = version ? (kr ? " · 설정 버전 " : " · Schema ") + version : "";
      row(name + " " + (index + 1) + schema, kr
        ? "현재 설정과 편집을 백업과 맞바꿉니다. 다시 누르면 되돌립니다. 외부 이미지는 복원된 조판 방식과 현재 허용 설정을 따릅니다."
        : "Swap settings and edits with this backup. Choose again to undo. External images follow the restored layout and your current permission.")
        .addButton(b => b.setButtonText(kr ? "백업과 교환" : "Swap with backup").onClick(async () => {
          this.plugin.settings = swapSnapshot(s, index);
          await save(true);
        }));
    });
    if (s.previousSettings)
      row(
        "Previous preferences",
        "Restore your pre-upgrade settings with the closest offline preset. The backup stays available.",
      ).addButton((b) =>
        b.setButtonText(tr("Restore")).onClick(async () => {
          this.plugin.settings = migrate(s, true);
          await save(true);
        }),
      );
    // The host creates its native controls before exposing their element handles.
    for (const item of Array.from(el.querySelectorAll(".setting-item"))) {
      const label = item.querySelector(".setting-item-name")?.textContent;
      if (!label) continue;
      for (const ctrl of Array.from(
        item.querySelectorAll(
          "input:not([aria-label]),select,.checkbox-container",
        ),
      ))
        ctrl.setAttribute("aria-label", label);
    }
  }
}
