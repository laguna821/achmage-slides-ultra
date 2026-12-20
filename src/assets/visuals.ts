// Source and browser harnesses have no plugin directory. The desktop build
// replaces this adapter with runtime.ts, backed by the installed stylesheet.
import type { Plugin } from "obsidian";
import { PRETENDARD_WOFF2_DATAURL, JETBRAINS_MONO_WOFF2_DATAURL } from "./fonts.generated";
import { GOOGLE_SANS } from "../v2/fonts";
import signature from "./scenes/signature.webp";
import hallym from "./scenes/hallym.webp";
import spectrum from "./scenes/spectrum.webp";
import bloom from "./scenes/bloom.webp";

import monoPlate from "./scenes/mono.webp";
import oxide from "./scenes/oxide.webp";
import monoDark from "./scenes/mono-dark.webp";
import oxideDark from "./scenes/oxide-dark.webp";
import signatureDark from "./scenes/signature-dark.webp";
import hallymDark from "./scenes/hallym-dark.webp";
import spectrumLight from "./scenes/spectrum-light.webp";
import bloomDark from "./scenes/bloom-dark.webp";

const embedded = {
  pretendard: PRETENDARD_WOFF2_DATAURL,
  mono: JETBRAINS_MONO_WOFF2_DATAURL,
  google: GOOGLE_SANS,
  plates: {
    signature, hallym, spectrum, bloom, mono: monoPlate, oxide,
    monoDark, oxideDark, signatureDark, hallymDark, spectrumLight, bloomDark,
  },
};
export type Visuals = typeof embedded;

export function loadVisuals(_plugin: Plugin): Promise<void> {
  return Promise.resolve();
}

export function visuals(): Visuals {
  return embedded;
}
