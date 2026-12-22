import type { Preset } from "../settingsDefaults";
import type { Visuals } from "./visuals";

type Plates = Visuals["plates"];
const pairs: Record<Preset, readonly [keyof Plates, keyof Plates]> = {
  signature: ["signature", "signatureDark"],
  hallym: ["hallym", "hallymDark"],
  spectrum: ["spectrumLight", "spectrum"],
  bloom: ["bloom", "bloomDark"],
  mono: ["mono", "monoDark"],
  oxide: ["oxide", "oxideDark"],
};

// Index first. Reading both properties would unpack the inactive background.
export function stockPlate(plates: Plates, key: Preset, dark: boolean): string {
  return plates[pairs[key][dark ? 1 : 0]];
}
