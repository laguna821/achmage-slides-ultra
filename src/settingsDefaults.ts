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
  settingsVersion: 15,
  layoutEngine: "semantic",
  semanticSelection: "combined",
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
  presentationExternalImages: false,
  cacheLayouts: true,
};

export function compositionMode(s: Partial<AchmageSettings>) {
  if (s.layoutEngine === "blocks" || s.layoutEngine === "v2") return s.layoutEngine;
  return s.semanticSelection ?? "baseline";
}

/** Rules is offline. Presentation needs a verified 5.1 preference or an opt-in. */
export function externalImagePolicy(s: Partial<AchmageSettings> = DEFAULT_SETTINGS) {
  const mode = compositionMode(s);
  const localOnly = mode === "rules";
  const allowed = mode === "combined"
    ? s.externalImages === true && s.presentationExternalImages === true
    : !localOnly && s.externalImages !== false;
  return { localOnly, allowed };
}

export function layoutTarget(s: AchmageSettings) {
  if (s.layoutEngine !== "v2") return "v2";
  return s.legacyLayout?.layoutEngine === "blocks" ? "blocks" : "semantic";
}

export function swapLayout(s: AchmageSettings) {
  const layoutEngine = layoutTarget(s);
  const {
    legacyLayout,
    externalImages,
    presentationExternalImages,
    olderUpgradeSnapshots,
    priorUpgradeSnapshot,
    upgradeSnapshot,
    slideEdits,
    figureEdits,
    groupPreferences,
    previousSettings,
    ...saved
  } = s;
  if (legacyLayout) Object.assign(s, legacyLayout);
  Object.assign(s, {
    legacyLayout: saved,
    externalImages,
    presentationExternalImages,
    olderUpgradeSnapshots,
    priorUpgradeSnapshot,
    upgradeSnapshot,
    slideEdits,
    figureEdits,
    groupPreferences,
    previousSettings,
    layoutEngine,
    settingsVersion: DEFAULT_SETTINGS.settingsVersion,
  });
}

/** This copy includes the note edits. It must never alias active objects or
 * recursively include the other side of the reversible swap. */
function snapshot(input:Partial<AchmageSettings>) {
  const copy={...input};
  delete copy.upgradeSnapshot;
  delete copy.priorUpgradeSnapshot;
  delete copy.olderUpgradeSnapshots;
  return JSON.parse(JSON.stringify(copy)) as Partial<AchmageSettings>;
}
export function upgradeBackups(input: Partial<AchmageSettings>) {
  return [input.upgradeSnapshot, input.priorUpgradeSnapshot, ...(input.olderUpgradeSnapshots ?? [])]
    .filter((item): item is Partial<AchmageSettings> => !!item);
}

// 5.2.0 wrote the same externalImages=true for fresh installs and upgrades.
// Only a 5.1 setting in the upgrade history distinguishes the latter. Resolve
// it before swapping backups, then always carry forward the current choice.
function presentationPermission(input: Partial<AchmageSettings> | null) {
  if (input?.externalImages !== true) return false;
  if (input.settingsVersion !== 14 && input.settingsVersion !== 15) return false;
  // A downgrade to 5.1 may write schema 14 while preserving newer fields.
  if (input.presentationExternalImages !== undefined) return input.presentationExternalImages === true;
  if (input.settingsVersion === 14) return true;
  const saved = upgradeBackups(input).find(item => item.settingsVersion === 14);
  return saved?.externalImages === true &&
    (saved.presentationExternalImages === undefined || saved.presentationExternalImages === true);
}

function backupFields([upgradeSnapshot, priorUpgradeSnapshot, ...older]: Partial<AchmageSettings>[]) {
  return { upgradeSnapshot, priorUpgradeSnapshot, olderUpgradeSnapshots: older.length ? older : undefined };
}
// The published 5.1 schema did not store a semanticSelection. Interpret its
// absence at restore time only. The initial upgrade gets the new default, and
// the backup itself keeps its original fields and schema.
function savedComposition(saved: Partial<AchmageSettings>): Partial<AchmageSettings> {
  if (saved.layoutEngine === "blocks" || saved.layoutEngine === "v2" || saved.semanticSelection)
    return {};
  switch (saved.settingsVersion) {
    case 14: return { layoutEngine: "semantic", semanticSelection: "baseline" };
    case 13:
    case 12:
    case 11: return { layoutEngine: "blocks", semanticSelection: "baseline" };
    case 10: return { layoutEngine: "v2" };
    default: return {};
  }
}
export function swapSnapshot(input: AchmageSettings, earlier: boolean | number = false) {
  const backups = upgradeBackups(input);
  const index = Number(earlier);
  const other = backups[index];
  if (!other) return input;
  backups[index] = snapshot(input);
  return migrate({
    ...snapshot(other),
    ...savedComposition(other),
    ...backupFields(backups),
    settingsVersion: DEFAULT_SETTINGS.settingsVersion,
    externalImages: input.externalImages !== false,
    presentationExternalImages: presentationPermission(input),
  });
}
// Experiment flags are render-local even if an old settings file or
// one of its restoration slots contains the same unknown property.
// Leave edit dictionaries alone. A note can itself be named "__tri6".
function persisted(input:Partial<AchmageSettings>):Partial<AchmageSettings>{
  const copy:Partial<AchmageSettings>&{__tri6?:unknown}={...input};
  delete copy.__tri6;
  for(const key of ["previousSettings","legacyLayout","upgradeSnapshot","priorUpgradeSnapshot"] as const){
    const backup=copy[key];
    if(backup)copy[key]=persisted(backup);
  }
  if(copy.olderUpgradeSnapshots)copy.olderUpgradeSnapshots=copy.olderUpgradeSnapshots.map(persisted);
  return copy;
}
export function migrate(
  input: Partial<AchmageSettings> | null,
  restore = false,
): AchmageSettings {
  if(input)input=persisted(input);
  const old = restore ? input?.previousSettings : input;
  const backups = input ? upgradeBackups(input) : [];
  if (input && (input.settingsVersion ?? 0) < DEFAULT_SETTINGS.settingsVersion) {
    backups.unshift(input);
  }
  const previousSettings =
    input?.previousSettings ??
    (old && (old.settingsVersion ?? 0) < 10
      ? (JSON.parse(JSON.stringify(old)) as Partial<AchmageSettings>)
      : undefined);
  const s = {
    ...DEFAULT_SETTINGS,
    ...old,
    ...(restore && old ? savedComposition(old) : {}),
    externalImages: input?.externalImages !== false,
    presentationExternalImages: presentationPermission(input),
    previousSettings,
    ...backupFields(backups.map(snapshot)),
    settingsVersion: DEFAULT_SETTINGS.settingsVersion,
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
            olderUpgradeSnapshots: undefined,
          }
        : undefined),
  };
  if (s.layoutEngine !== "blocks" && s.layoutEngine !== "v2") s.layoutEngine = "semantic";
  if (s.semanticSelection !== "baseline" && s.semanticSelection !== "forms" &&
      s.semanticSelection !== "rules") s.semanticSelection = "combined";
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
