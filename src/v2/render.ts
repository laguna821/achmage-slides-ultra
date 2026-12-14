import { makeElement } from "./dom";
import { atlasCss } from "../v3/panels";
import { legacyArea } from "../v3/routes";
import { semanticCss, readingCss } from "../v3/styles";
import { automatic, bodyMinimum } from "../v4/typography";
import { motionEngine } from "./motion";
import { digest, LayoutCache } from "./cache";
import { adjusted, takeIdentity } from "./direct";
import type { Vault } from "obsidian";
import type {
  RenderedDeck,
  SlideRendererRenderOptions,
} from "../engine/slideRenderer";
import type { AchmageSettings } from "../settings";
import { buildVideoDeckArtifactDraft } from "../video/videoTypes";
import { parseNote } from "./source";
import { videoCss } from "../v5/videoLinks";
import { calloutCss } from "../v5/callouts";
import { presetFor } from "../settingsDefaults";
import { design } from "./presets";
import { paginate, type Page } from "./layout";
import { FigureBook } from "./edits";
import { player, type PlayerState } from "./player";

interface RenderOptions extends SlideRendererRenderOptions {
  /** Keep HTML lazy only for the live, same-origin preview. */
  livePreview?: boolean;
  onFirstSection?: (state: PlayerState) => void | Promise<void>;
}
interface MeasuredDeck extends RenderedDeck {
  preview?: PlayerState;
}

export async function compose(
  markdown: string,
  vault: Vault,
  settings: AchmageSettings,
  assets: Record<string, string>,
  options: RenderOptions = {},
): Promise<MeasuredDeck> {
  const host = options.host ?? activeDocument;
  const s = { ...settings, headingDivider: [...settings.headingDivider] };
  const d = design(s, assets);
  const path = options.sourcePath ?? "";
  const prefs = s.groupPreferences?.[path] ?? {};
  const slideEdits = s.slideEdits?.[path] ?? {};
  if (s.layoutEngine !== "v2") d.css += semanticCss + atlasCss;
  d.css += videoCss + calloutCss(presetFor(s.defaultTheme));
  if (automatic(s))
    d.css += ".sheet{--direct-body-floor:" + bodyMinimum(d.base) + "px}";
  const live = !!(
    options.livePreview &&
    options.editable &&
    !options.captureVideoArtifact
  );
  const display = {
    faceLength: d.faceLength,
    background: d.background,
    css: d.css + (s.layoutEngine === "v2" ? "" : readingCss),
    energy: d.energy,
    reduce: s.motion === "reduce",
    hideControls: s.autoHideControls !== false,
    live,
  };
  const group = Math.max(0, options.restoreGroup ?? 0);
  const frame = Math.max(0, options.restoreFrame ?? 0);
  let sectionCount = 0;
  const cache = new LayoutCache();
  const hit = await cache.lookup(markdown, vault, s, assets, options);
  options.signal?.throwIfAborted();
  const book = new FigureBook(s.figureEdits?.[options.sourcePath ?? ""] ?? {});
  const base = await (async () => {
    if (hit) return hit.pages;
    let remaining:Promise<void>|undefined;
    const groups = await parseNote(
      markdown,
      vault,
      s,
      options.title,
      options.sourcePath,
      options.titleOrigin,
      options.signal,
      !cache.warm && (live || options.onPartial) ? task=>{remaining=task} : undefined,
    );
    options.signal?.throwIfAborted();
    if (!groups.length) throw new Error("The note has no slides.");
    sectionCount = groups.length;
    if(!remaining)await cache.prepare(groups);
    options.signal?.throwIfAborted();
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
      live || options.onPartial
        ? (batch, count) => {
            if (
              count !== 1 ||
              (!options.onFirstSection && !options.onPartial) ||
              options.signal?.aborted ||
              !batch.length ||
              batch.some((p) => p.plan?.provisional)
            )
              return;
            // Pagination appends to batch and key assignment mutates pages.
            // A partial view must own an immutable copy of that prefix.
            const first: PlayerState = {
              ...display,
              pages: batch.map((p) => ({
                ...p,
                plan: p.plan && structuredClone(p.plan),
              })),
              entries: live ? [] : undefined,
              controls:
                live && s.layoutEngine !== "v2"
                  ? { prefs, held: [] }
                  : undefined,
              actions: {},
              bases: {},
            };
            const opening = options.onFirstSection?.(first);
            options.onPartial?.(player(first, group, frame), count);
            return opening;
          }
        : undefined,
      remaining ? async()=>{await remaining;await cache.prepare(groups);} : undefined,
    );
    // Partial-cache pages already have hashes. Hash fresh pages concurrently,
    // then resolve duplicate keys strictly in document order.
    await Promise.all(
      pages.map(async (p) => {
        if (p.legacyHash && (!p.plan || p.semanticHash)) return;
        const area =
          p.html
            .split(/<div class="area"[^>]*>/)[1]
            ?.split('<div class="folio">')[0] ?? p.html;
        // settle() may still change data-frame, so the legacy digest must
        // come from final markup. Source runs are independent of that choice.
        const [legacy, semantic] = await Promise.all([
          p.legacyHash ??
            digest(JSON.stringify([p.title, p.kind, legacyArea(area)])),
          p.plan
            ? (p.semanticHash ?? digest(takeIdentity(p, area)))
            : undefined,
        ]);
        p.legacyHash = legacy;
        p.semanticHash = semantic;
      }),
    );
    options.signal?.throwIfAborted();
    if (!groups.some((g) => g.semantic?.provisional))
      await cache.save(pages, book.entries, options.signal);
    return pages;
  })();
  options.signal?.throwIfAborted();
  // Direct edits are intentionally omitted from the layout cache key. Resolve
  // legacy/semantic aliases afresh on hits as well as fresh and moved pages.
  function bindKeys(pages: Page[]) {
    const counts = new Map<string, number>();
    const mapped = new Map<string, Page[]>();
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
            counts.get(p.legacyHash!) === 1 &&
            slideEdits[p.legacyKey!] &&
            !slideEdits[id + "-0"]
              ? p.legacyKey!
              : id + "-0";
      }
    for (const p of pages) {
      p.html = p.html.replace(
        /^<section (?:data-key="[^"]+" )?/,
        '<section data-key="' + p.key + '" ',
      );
    }
  }
  bindKeys(base);
  const allEntries = hit?.entries ?? book.entries;
  const entries = options.editable ? allEntries : undefined;
  const blocked = base
    .filter((p) => p.plan?.locked || p.plan?.provisional)
    .map((p) => p.key);
  const savedFigures = s.figureEdits?.[path] ?? {};
  const orphanFigures = Object.keys(savedFigures).filter((k) => {
    const entry = allEntries.find((e) => e.key === k);
    if (!entry) return true;
    if (entry.hidden) return false;
    const patch = savedFigures[k];
    if (patch.labels && patch.labels.length !== entry.current.labels.length)
      return true;
    // Tables also carry data-figure for cross-selection. A table handle alone
    // does not prove an edited chart survived the selected composition.
    const requiresGraphic =
      patch.labels ||
      patch.code ||
      patch.direction ||
      patch.kind ||
      patch.channels ||
      patch.focus != null;
    if (!requiresGraphic) return false;
    const marker = 'data-figure="' + entry.key + '"';
    const graphics = base.flatMap((page) =>
      page.html.includes(marker)
        ? Array.from(page.html.matchAll(/(<figure\b[^>]*>)[\s\S]*?<\/figure>/g))
            .filter(([, tag]) => tag.includes(marker))
            .map(([html]) => html)
        : [],
    );
    if (!graphics.length) return true;
    if (!patch.labels || !entry.visual) return false;
    // Some encodings (e.g. aggregations) expose no row labels. Never
    // silently claim an edit is attached to the table's own text.
    const doc = new DOMParser().parseFromString(graphics.join(""), "text/html");
    const marks = Array.from(doc.querySelectorAll("[data-vi]"));
    return patch.labels.some(
      (value, i) =>
        value !== entry.original.labels[i] &&
        !(marks.length
          ? marks.some(
              (el) =>
                el.getAttribute("data-vi")?.split(" ").includes(String(i)) &&
                (el.getAttribute("data-vl")?.includes(value) ||
                  el.textContent?.includes(value)),
            )
          : doc.body.textContent?.includes(value)),
    );
  });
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
    options.signal,
  );
  options.signal?.throwIfAborted();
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
  const state: PlayerState = {
    ...display,
    pages,
    entries,
    actions: accepted,
    bases: originals,
    controls:
      options.editable && s.layoutEngine !== "v2"
        ? { prefs, held: heldKeys }
        : undefined,
  };
  const deck: MeasuredDeck = {
    slideCount: pages.length,
    editorEntries: entries,
    pageKeys: base.map((p) => p.key),
    plans: pages.map((p) => p.plan),
    heldKeys,
    layoutStats: cache.stats,
    html: live ? "" : player(state, group, frame),
  };
  if (live) {
    deck.preview = state;
    let html: string | undefined;
    Object.defineProperty(deck, "html", {
      enumerable: true,
      get: () => (html ??= player(state, group, frame)),
    });
  }
  if (
    sectionCount &&
    options.onPartial &&
    !pages.some((p) => p.plan?.provisional)
  )
    options.onPartial(deck.html, sectionCount);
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
    const viewport = makeElement(host, "iframe");
    viewport.className = "achmage-measure-plane";
    host.body.appendChild(viewport);
    try {
      const doc = viewport.contentDocument!;
      const style = makeElement(doc, "style");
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
  renderMeasured(markdown: string, vault: Vault, opts: RenderOptions = {}) {
    return compose(markdown, vault, this.settings, this.assets, opts);
  }
}
