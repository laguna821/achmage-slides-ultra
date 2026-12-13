import { atlasCss } from "../v3/panels";
import { legacyArea } from "../v3/routes";
import { semanticCss, readingCss } from "../v3/styles";
import { motionEngine } from "./motion";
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
import { paginate, type Page } from "./layout";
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
  const path = options.sourcePath ?? "";
  const prefs = s.groupPreferences?.[path] ?? {};
  const slideEdits = s.slideEdits?.[path] ?? {};
  if (s.layoutEngine !== "v2") d.css += semanticCss + atlasCss;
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
      prefs,
      options.onPartial && groups.length > 3
        ? (batch, count) => {
            if (count !== 2 && count % 10 !== 0) return;
            if (
              options.signal?.aborted ||
              !batch.length ||
              batch.some((p) => p.plan?.provisional)
            )
              return;
            options.onPartial?.(
              player(
                batch,
                d.css + readingCss,
                options.restoreGroup ?? 0,
                options.restoreFrame ?? 0,
                d.energy,
                true,
              ),
              count,
            );
          }
        : undefined,
    );
    const counts = new Map<string, number>();
    const mapped = new Map<string, Page[]>();
    // Partial-cache pages already have hashes. Hash fresh pages concurrently,
    // then resolve duplicate keys strictly in document order.
    await Promise.all(
      pages.map(async (p) => {
        if (p.legacyHash && (!p.plan || p.semanticHash)) return;
        const area =
          p.html
            .split('<div class="area">')[1]
            ?.split('<div class="folio">')[0] ?? p.html;
        p.legacyHash ??= await digest(
          JSON.stringify([p.title, p.kind, legacyArea(area)]),
        );
        if (p.plan && !p.semanticHash) {
          // Text runs, row membership and edit targets stay in source order even
          // when card spans, typography, internal SVG ids or page numbers change.
          const body = new DOMParser().parseFromString(area, "text/html").body;
          // Secondary evidence can change when a distant ledger changes. It is not an edit target.
          body.querySelectorAll("[data-evidence]").forEach((e) => e.remove());
          const units = Array.from(body.children).flatMap((c) =>
            c.matches(
              ".tiles,.pair,.prose,.illustrated,.study,.flow-set,.clusters,.schema-map,.branch-list",
            )
              ? Array.from(c.children)
              : [c],
          );
          const signatures = units.map((el) => [
            el.tagName,
            el.textContent,
            Array.from(el.querySelectorAll("img"), (x) =>
              x.getAttribute("src"),
            ),
            Array.from(
              el.querySelectorAll("td,th,li,pre,code,strong,a"),
              (x) => [x.tagName, x.textContent],
            ),
            el.getAttribute("data-figure"),
          ]);
          p.semanticHash = await digest(
            JSON.stringify([p.plan.groupId, p.kind, signatures]),
          );
        }
      }),
    );
    for (const p of pages) {
      const id = p.legacyHash!;
      const index = counts.get(id) ?? 0;
      p.legacyKey = id + "-" + index;
      p.key = p.legacyKey;
      counts.set(id, index + 1);
      if (p.plan && p.semanticHash) {
        const list = mapped.get(p.semanticHash) ?? [];
        list.push(p);
        mapped.set(p.semanticHash, list);
      }
    }
    for (const [id, list] of mapped)
      for (const [i, p] of list.entries()) {
        if (list.length !== 1 || p.plan!.locked) {
          p.plan!.locked = true;
          p.key = "ambiguous-" + id + "-" + i;
        } else
          p.key =
            slideEdits[p.legacyKey!] && !slideEdits[id + "-0"]
              ? p.legacyKey!
              : id + "-0";
      }
    for (const p of pages) {
      p.html = p.html.replace(
        /^<section (?:data-key="[^"]+" )?/,
        '<section data-key="' + p.key + '" ',
      );
    }
    options.signal?.throwIfAborted();
    if (!groups.some((g) => g.semantic?.provisional))
      await cache.save(pages, book.entries, options.signal);
    return pages;
  })();
  const allEntries = hit?.entries ?? book.entries;
  const entries = options.editable ? allEntries : undefined;
  const blocked = base
    .filter((p) => p.plan?.locked || p.plan?.provisional)
    .map((p) => p.key);
  const orphanFigures = Object.keys(s.figureEdits?.[path] ?? {}).filter(
    (k) => !allEntries.some((e) => e.key === k),
  );
  const {
    output: pages,
    originals,
    accepted,
    held,
    pending,
  } = await adjusted(
    base,
    Object.fromEntries(
      Object.entries(slideEdits).filter(([k]) => !blocked.includes(k)),
    ),
    host,
    d.css,
  );
  const blockedEdits = blocked.filter((k) => slideEdits[k]);
  const heldKeys = [...pending, ...orphanFigures, ...blockedEdits];
  cache.stats.held = held + orphanFigures.length + blockedEdits.length;
  if (!pages.length) throw new Error("No displayable content was found.");
  // Resolve split tables even when loading cached RC2 pages. Mark only the
  // presentation copy, after stable edit addresses have been assigned.
  const divided = new Set<string>();
  const seen = new Set<string>();
  for (const p of pages) {
    for (const [, id] of p.html.matchAll(
      /<tr [^>]*data-row="(g\d+b\d+)-\d+"/g,
    )) {
      if (!seen.has(id)) continue;
      divided.add(id);
    }
    for (const [, id] of p.html.matchAll(/<tr [^>]*data-row="(g\d+b\d+)-\d+"/g))
      seen.add(id);
  }
  if (divided.size)
    for (const [index, p] of pages.entries()) {
      const html = p.html.replace(
        /<table\b(?=[^>]*data-panel)[^>]*>[\s\S]*?<\/table>/g,
        (table) => {
          const id = table.match(/data-row="(g\d+b\d+)-/)?.[1];
          return id && divided.has(id)
            ? table.replace("<table ", '<table data-divided="true" ')
            : table;
        },
      );
      if (html !== p.html) pages[index] = { ...p, html };
    }
  const deck: RenderedDeck = {
    slideCount: pages.length,
    editorEntries: entries,
    pageKeys: base.map((p) => p.key),
    plans: base.map((p) => p.plan),
    heldKeys,
    layoutStats: cache.stats,
    html: player(
      pages,
      d.css + (s.layoutEngine === "v2" ? "" : readingCss),
      Math.max(0, options.restoreGroup ?? 0),
      Math.max(0, options.restoreFrame ?? 0),
      d.energy,
      s.motion === "reduce",
      entries,
      accepted,
      originals,
      s.autoHideControls !== false,
      options.editable && s.layoutEngine !== "v2"
        ? { prefs, held: heldKeys }
        : undefined,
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
    const slides: string[] = [];
    const viewport = host.createElement("iframe");
    viewport.className = "achmage-measure-plane";
    host.body.appendChild(viewport);
    try {
      const doc = viewport.contentDocument!;
      const style = doc.createElement("style");
      style.textContent = "body{margin:0}" + d.css;
      doc.head.appendChild(style);
      const engine = motionEngine();
      for (const page of pages) {
        options.signal?.throwIfAborted();
        const section = doc.importNode(
          new DOMParser().parseFromString(page.html, "text/html").body
            .firstElementChild!,
          true,
        ) as HTMLElement;
        section.classList.add("asu-native-1920-v5");
        doc.body.replaceChildren(section);
        void section.offsetWidth;
        await doc.fonts.ready;
        const { plan, targets } = engine.measure(section);
        plan.parts.forEach(({ edge, role, sign }, i) => {
          const target = targets[i];
          if (edge)
            target.dataset.rail = (
              (target.dataset.rail ?? "") +
              " " +
              edge
            ).trim();
          else if (role === "row" && sign) {
            for (const cell of Array.from(target.children).slice(1))
              cell.setAttribute("data-frag", "cell");
          } else if (role !== "mark") target.dataset.frag = role;
        });
        section.dataset.motion = btoa(JSON.stringify(plan));
        const body = new XMLSerializer().serializeToString(section);
        slides.push(
          '<svg xmlns="http://www.w3.org/2000/svg" width="1920" height="1080" viewBox="0 0 1920 1080"><foreignObject width="1920" height="1080">' +
            body +
            "</foreignObject></svg>",
        );
      }
    } finally {
      viewport.remove();
    }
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
