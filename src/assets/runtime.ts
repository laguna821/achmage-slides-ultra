import { base64, installLexicon, unpackDictionary } from "./desktop";
import { makeElement } from "../v2/dom";
import type { Plugin } from "obsidian";
import type { Visuals } from "./visuals";

// SHA-256 of the generated rules only. Never import arbitrary host styles,
// user overrides or external URLs into the presentation or video artifact.
declare const ASU_VISUALS_SHA256: string;
declare const ASU_VISUALS_TEMPLATE: string;
let installed: Visuals | undefined;

export async function loadVisuals(plugin: Plugin) {
  const { manifest, app: { vault, workspace } } = plugin;
  const dir = manifest.dir ?? `${vault.configDir}/plugins/${manifest.id}`;
  const css = await vault.adapter.read(`${dir}/styles.css`);
  const start = css.indexOf("/* ASU visuals:begin */");
  const end = css.indexOf("/* ASU visuals:end */", start);
  const block = css.slice(start, end).replaceAll("\r\n", "\n");
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(block));
  const hash = Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, "0")).join("");
  if (start < 0 || end < 0 || hash !== ASU_VISUALS_SHA256)
    throw Error("Missing or damaged Slides Ultra assets. Reinstall the matching styles.css.");

  // These are fixed binary resources, never stylesheet or script input.
  // Build data URLs from checked bytes and a fixed list of MIME types.
  const rows = block.trimEnd().split("\n").slice(2);
  if (rows.length !== 12) throw Error("Incomplete Slides Ultra stylesheet.");
  const unpack = (i: number, kind: string) => {
    const prefix = "/* " + kind + " ";
    const row = rows[i];
    if (!row.startsWith(prefix) || !row.endsWith(" */")) throw Error("Invalid Slides Ultra resource");
    return unpackDictionary(row.slice(prefix.length, -3).replaceAll("* /", "*/"));
  };
  const urls = rows.slice(0, 11).map((_, i) => {
    const mime = i < 3 ? "font/woff2" : "image/webp";
    return "data:" + mime + ";base64," + base64(unpack(i, mime));
  });
  installLexicon(unpack(11, "ko-prefix"));
  const rules = ASU_VISUALS_TEMPLATE.replace(/__asu_(\d+)__/g, (_, i: string) => urls[Number(i)]);
  const mounted = new WeakSet<Document>();
  const mount = (doc: Document) => {
    if (mounted.has(doc)) return;
    const style = makeElement(doc, "style");
    style.textContent = rules;
    doc.head.appendChild(style);
    mounted.add(doc);
    plugin.register(() => style.remove());
  };
  mount(activeDocument);
  if (workspace) {
    workspace.iterateAllLeaves(leaf => mount(leaf.view.containerEl.ownerDocument));
    plugin.registerEvent(workspace.on("window-open", (_, win) => mount(win.document)));
  }
  const [pretendard, mono, google, signature, hallym, spectrum, bloom, monoPlate, oxide, monoDark, oxideDark] = urls;
  installed = { pretendard, mono, google, plates: { signature, hallym, spectrum, bloom, mono:monoPlate, oxide, monoDark, oxideDark } };
}

export function visuals(): Visuals {
  if (!installed) throw Error("Slides Ultra assets are not loaded.");
  return installed;
}
