import { digest, LayoutCache } from "./cache";
import { adjusted } from "./direct";
import type { Vault } from "obsidian";
import type {
  RenderedDeck,
  SlideRendererRenderOptions,
} from "../engine/slideRenderer";
import type { AchmageSettings } from "../settings";
import { buildVideoDeckArtifactDraft } from "../video/videoTypes";
import { parseNote } from "./source";
import { design } from "./presets";
import { paginate } from "./layout";
import { FigureBook } from "./edits";
import { player } from "./player";

export async function compose(
  markdown: string,
  vault: Vault,
  settings: AchmageSettings,
  assets: Record<string, string>,
  options: SlideRendererRenderOptions = {},
): Promise<RenderedDeck> {
  const host = options.host ?? activeDocument;
  const s = { ...settings, headingDivider: [...settings.headingDivider] };
  const d = design(s, assets);
  const cache = new LayoutCache();
  const hit = await cache.lookup(markdown, vault, s, assets, options);
  options.signal?.throwIfAborted();
  const book = new FigureBook(s.figureEdits?.[options.sourcePath ?? ""] ?? {});
  const base = await (async () => {
    if (hit) return hit.pages;
    const groups = await parseNote(
      markdown,
      vault,
      s,
      options.title,
      options.sourcePath,
    );
    if (!groups.length) throw new Error("The note has no slides.");
    await cache.prepare(groups);
    const pages = await paginate(
      groups,
      d,
      s,
      host,
      options.budgetShrink,
      options.signal,
      book,
      cache,
    );
    const counts = new Map<string, number>();
    for (const p of pages) {
      const area =
        p.html
          .split('<div class="area">')[1]
          ?.split('<div class="folio">')[0] ?? p.html;
      const id = await digest(JSON.stringify([p.title, p.kind, area]));
      const index = counts.get(id) ?? 0;
      p.key = id + "-" + index;
      counts.set(id, index + 1);
      p.html = p.html.replace(
        /^<section (?:data-key="[^"]+" )?/,
        '<section data-key="' + p.key + '" ',
      );
    }
    options.signal?.throwIfAborted();
    await cache.save(pages, book.entries, options.signal);
    return pages;
  })();
  const entries = options.editable ? (hit?.entries ?? book.entries) : undefined;
  const {
    output: pages,
    originals,
    accepted,
    held,
  } = await adjusted(
    base,
    s.slideEdits?.[options.sourcePath ?? ""] ?? {},
    host,
    d.css,
  );
  cache.stats.held = held;
  if (!pages.length) throw new Error("No displayable content was found.");
  const deck: RenderedDeck = {
    slideCount: pages.length,
    editorEntries: entries,
    pageKeys: base.map((p) => p.key),
    layoutStats: cache.stats,
    html: player(
      pages,
      d.css,
      Math.max(0, options.restoreGroup ?? 0),
      Math.max(0, options.restoreFrame ?? 0),
      d.energy,
      s.motion === "reduce",
      entries,
      accepted,
      originals,
      s.autoHideControls !== false,
    ),
  };
  if (options.captureVideoArtifact) {
    const totals = pages.map(() => 0),
      ord = pages.map(() => 0);
    for (const p of pages) totals[p.group]++;
    const map = pages.map((p) => ({
      logical: p.group,
      frame: ord[p.group]++,
      title: p.title,
      totalFrames: totals[p.group],
    }));
    const slides = pages.map((p) => {
      const section = new DOMParser().parseFromString(p.html, "text/html").body
        .firstElementChild!;
      section.classList.add("asu-native-1920-v5");
      const body = new XMLSerializer().serializeToString(section);
      return (
        '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><foreignObject width="1920" height="1080">' +
        body +
        "</foreignObject></svg>"
      );
    });
    deck.videoArtifactDraft = buildVideoDeckArtifactDraft(slides, d.css, map);
  }
  return deck;
}

/** Production renderer. The legacy Marp engine is retained only for 1.x regression tests. */
export class NoteRenderer {
  private assets: Record<string, string> = {};
  constructor(private settings: AchmageSettings) {}
  setTier3ResolvedOverrides(assets: Record<string, string>) {
    this.assets = { ...assets };
  }
  updateSettings(settings: AchmageSettings) {
    this.settings = settings;
  }
  renderMeasured(
    markdown: string,
    vault: Vault,
    opts: SlideRendererRenderOptions = {},
  ) {
    return compose(markdown, vault, this.settings, this.assets, opts);
  }
}
