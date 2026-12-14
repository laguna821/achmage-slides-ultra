import type { Plugin } from "obsidian";
import type { Visuals } from "./visuals";

// SHA-256 of the generated rules only. Never import arbitrary host styles,
// user overrides or external URLs into the presentation or video artifact.
declare const ASU_VISUALS_SHA256: string;
let installed: Visuals | undefined;

export async function loadVisuals({ manifest, app: { vault } }: Plugin) {
  const dir = manifest.dir ?? `${vault.configDir}/plugins/${manifest.id}`;
  const css = await vault.adapter.read(`${dir}/styles.css`);
  const start = css.indexOf("/* ASU visuals:begin */");
  const end = css.indexOf("/* ASU visuals:end */", start);
  const block = css.slice(start, end).replaceAll("\r\n", "\n");
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(block));
  const hash = Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
  if (start < 0 || end < 0 || hash !== ASU_VISUALS_SHA256)
    throw Error("Missing or damaged Slides Ultra assets. Reinstall the matching styles.css.");

  // These are the eleven strictly ordered data URLs emitted by build-assets.
  // Reconstruct all export CSS from templates instead of copying CSS text.
  const urls = Array.from(block.matchAll(/url\("([^"]+)"\)/g), (match) => match[1]);
  if (urls.length !== 11) throw Error("Incomplete Slides Ultra stylesheet.");
  const [pretendard, mono, google, signature, hallym, spectrum, bloom, monoPlate, oxide, monoDark, oxideDark] = urls;
  installed = { pretendard, mono, google, plates: { signature, hallym, spectrum, bloom, mono:monoPlate, oxide, monoDark, oxideDark } };
}

export function visuals(): Visuals {
  if (!installed) throw Error("Slides Ultra assets are not loaded.");
  return installed;
}
