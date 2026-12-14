import type { AchmageSettings } from "./settings";

export const PRESETS = {
  signature: "Achmage Signature",
  hallym: "Hallym",
  spectrum: "Energy Spectrum",
  bloom: "Energy Bloom",
  mono: "Mono",
  oxide: "Oxide",
};
export type Preset = keyof typeof PRESETS;
export function presetFor(name: string): Preset {
  if (Object.prototype.hasOwnProperty.call(PRESETS, name))
    return name as Preset;
  if (name === "hallym-light") return "hallym";
  if (name === "arctic-violet" || name === "obsidian-cyan") return "spectrum";
  if (name === "graphite-topaz" || name === "cobalt-sand") return "bloom";
  return "signature";
}

export const sceneDefaults = {
  signature: { scene: 0.95, wash: 0.3, body: 0.55 },
  hallym: { scene: 0.9, wash: 0.4, body: 0.6 },
  spectrum: { scene: 1, wash: 0.15, body: 0.5 },
  bloom: { scene: 0.95, wash: 0.2, body: 0.55 },
  mono: { scene: 0.9, wash: 0.12, body: 0.45 },
  oxide: { scene: 1, wash: 0.14, body: 0.42 },
} satisfies Record<Preset, SceneLevels>;
export type SceneLevels = { scene: number; wash: number; body: number };
const unit = (v: number, fallback: number) =>
  Number.isFinite(v) ? Math.max(0, Math.min(1, v)) : fallback;
export function setScene(
  s: AchmageSettings,
  scene: number,
  wash: number,
  body = s.bodyWashOpacity,
) {
  const key = presetFor(s.defaultTheme),
    initial = sceneDefaults[key];
  const pair = {
    scene: unit(scene, initial.scene),
    wash: unit(wash, initial.wash),
    body: unit(body ?? initial.body, initial.body),
  };
  s.sceneLevels = { ...s.sceneLevels, [key]: pair };
  s.tier3WashOpacity = pair.wash;
  s.sceneOpacity = pair.scene;
  s.bodyWashOpacity = pair.body;
}
export function choosePreset(s: AchmageSettings, theme: string, reset = false) {
  const key = presetFor(theme);
  s.defaultTheme = key;
  const pair = (!reset && s.sceneLevels?.[key]) || sceneDefaults[key];
  setScene(s, pair.scene, pair.wash, pair.body ?? sceneDefaults[key].body);
  if (reset) {
    delete s.tier3BgOverrides[key];
    s.tier3WashMode = "auto";
    s.tier3Backgrounds = true;
    if (s.sceneArt) delete s.sceneArt[key];
  }
}
export const DEFAULT_SETTINGS: AchmageSettings = {
  settingsVersion: 13,
  layoutEngine: "semantic",
  density: "adaptive",
  typographyMode: "auto",
  defaultTheme: "signature",
  baseFontSize: 28,
  typographicScale: "minorThird",
  headingDivider: [1, 2],
  autoPaginate: true,
  defaultTransition: "fade",
  mathEngine: "katex",
  autoContinuedFrames: true,
  tier2Layouts: true,
  tier3BodyPolishing: true,
  tier3Backgrounds: true,
  tier3WashMode: "auto",
  tier3WashOpacity: sceneDefaults.signature.wash,
  sceneOpacity: sceneDefaults.signature.scene,
  bodyWashOpacity: sceneDefaults.signature.body,
  autoHideControls: true,
  tier3BgOverrides: {},
  fontChoice: "auto",
  hallymMark: "",
  motion: "auto",
  autoChart: true,
  autoDiagrams: true,
  proseLayout: true,
  externalImages: true,
  cacheLayouts: true,
};

/** This copy includes the note edits. It must never alias active objects or
 * recursively include the other side of the reversible swap. */
function snapshot(input:Partial<AchmageSettings>) {
  const copy={...input};
  delete copy.upgradeSnapshot;
  delete copy.priorUpgradeSnapshot;
  return JSON.parse(JSON.stringify(copy)) as Partial<AchmageSettings>;
}
export function swapSnapshot(input:AchmageSettings,earlier=false) {
  const other=earlier?input.priorUpgradeSnapshot:input.upgradeSnapshot;
  if (!other) return input;
  return migrate({...snapshot(other),settingsVersion:13,externalImages:input.externalImages!==false,
    upgradeSnapshot:earlier?input.upgradeSnapshot:snapshot(input),
    priorUpgradeSnapshot:earlier?snapshot(input):input.priorUpgradeSnapshot});
}
export function migrate(
  input: Partial<AchmageSettings> | null,
  restore = false,
): AchmageSettings {
  const old = restore ? input?.previousSettings : input;
  const previousSettings =
    input?.previousSettings ??
    (old && (old.settingsVersion ?? 0) < 10
      ? (JSON.parse(JSON.stringify(old)) as Partial<AchmageSettings>)
      : undefined);
  const s = {
    ...DEFAULT_SETTINGS,
    ...old,
    externalImages:input?.externalImages!==false,
    previousSettings,
    priorUpgradeSnapshot:input?.priorUpgradeSnapshot ?? (input?.upgradeSnapshot && (input.settingsVersion ?? 0) < 13 ? snapshot(input.upgradeSnapshot) : undefined),
    upgradeSnapshot:input && (input.settingsVersion ?? 0) < 13 ? snapshot(input) : input?.upgradeSnapshot,
    settingsVersion: 13,
    legacyLayout:
      input?.legacyLayout ??
      (old?.settingsVersion === 10
        ? {
            ...old,
            slideEdits: undefined,
            figureEdits: undefined,
            previousSettings: undefined,
            upgradeSnapshot: undefined,
            priorUpgradeSnapshot: undefined,
          }
        : undefined),
  };
  if (!restore && (old?.settingsVersion ?? 0)<13) s.layoutEngine="semantic";
  const upgrading = (old?.settingsVersion ?? 0) < 10 && !restore;
  if (upgrading)
    s.tier2Layouts = s.tier3BodyPolishing = s.tier3Backgrounds = true;
  s.defaultTheme = presetFor(s.defaultTheme);
  s.baseFontSize = Math.round(
    Math.min(40, Math.max(16, Number(s.baseFontSize) || 28)),
  );
  if (upgrading) {
    s.tier3WashMode = "auto";
    s.sceneLevels = {};
  }
  if (restore && input) {
    s.slideEdits = input.slideEdits;
    s.figureEdits = input.figureEdits;
    s.groupPreferences = input.groupPreferences;
  }
  if (restore && old)
    setScene(
      s,
      old.sceneOpacity ?? sceneDefaults[presetFor(s.defaultTheme)].scene,
      s.tier3WashOpacity,
    );
  choosePreset(s, s.defaultTheme);
  s.tier3BgOverrides = {};
  for (const [key, value] of Object.entries(old?.tier3BgOverrides ?? {})) {
    if (typeof value !== "string" || /^(?:https?:|data:|app:)/i.test(value))
      continue;
    if (key === old?.defaultTheme || !s.tier3BgOverrides[presetFor(key)])
      s.tier3BgOverrides[presetFor(key)] = value;
  }
  return s;
}

// The scene itself is regenerated for every render. The optional SVG
// contours are part of cached sheet markup, so their presence is structural.
export function sceneArt(s:AchmageSettings,assets:Record<string,string>){
 const key=presetFor(s.defaultTheme),img=assets[key];
 const custom=img&&/^data:image\/[\w+.-]+;base64,[\da-z+/=]+$/i.test(img)?img:"";
 const artStyle=custom?"image":s.sceneArt?.[key]??"layered";
 return {custom,artStyle};
}
