import {typeStyles} from "../v4/slideType";
import {resolvedPrefix} from "../../studies/reading/ready";
import {arm as variant} from "../../studies/document/ownership";
import {prepare} from "../../studies/document/projection";
import {proseViewCss} from "../../studies/reading/proseViews";
import {compositionCss} from "../../studies/reading/editorial";
import {spreadStyle} from "../../studies/reading/spread";
import {readingStyle} from "../../studies/reading/transaction";
import {sourceGridCss} from "../../studies/reading/sourcegrid";
import {css as reading52} from "../../studies/reading/options";
import {excerptCss,panelRestored} from "../../studies/reading/excerpt";
import {sectionCss} from "../../studies/section/measure";
import {attachSections} from "../../studies/section/cues";
import {style50} from "../../studies/document/presentation";
import { attachDestinations } from "../v6/provenance";
import { mediaReport, type MediaAsset } from "../v6/media";
import { makeElement, measurementDocument } from "./dom";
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
import { parseNote, type Group } from "./source";
import { meaningArm, layoutArm, controlReading } from "../v6/experiment";
import { smallest } from "../../studies/document/ownership";
import { inspectable, suggest } from "../v4/evidence";
import { videoCss } from "../v5/videoLinks";
import { calloutCss } from "../v5/callouts";
import { archetypeCss } from "../v5/archetypes";
import { externalImagePolicy, presetFor } from "../settingsDefaults";
import { design } from "./presets";
import { paginate, type Page } from "./layout";
import { FigureBook } from "./edits";
import { player, type PlayerState } from "./player";

/** A lease on one fully resolved source. Never serialized into a deck, a
 * presentation preference, or the persistent layout cache. */
export interface ResolvedDocument {
  matches(md:string,vault:Vault,input:string):boolean;
  copy():{groups:Group[];media:MediaAsset[]};
}
interface RenderOptions extends SlideRendererRenderOptions {
  /** Render from the manuscript without applying saved per-note layout or figure edits. */
  automaticOnly?:boolean;
  resolvedDocument?: ResolvedDocument;
  onResolved?: (result:ResolvedDocument)=>void;
  /** Keep HTML lazy only for the live, same-origin preview. */
  livePreview?: boolean;
  onFirstSection?: (state: PlayerState) => void | Promise<void>;
}
interface MeasuredDeck extends RenderedDeck {
  slideReviews?:Page["slideReview"][];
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
  const s = {
    ...settings,
    ...(options.automaticOnly?{slideEdits:undefined,figureEdits:undefined,groupPreferences:undefined}:{}),
    headingDivider: [...settings.headingDivider],
    externalImages: externalImagePolicy(settings).allowed,
  };
  const d = design(s, assets, options.title);
  if (options.captureVideoArtifact && d.tone.other && d.tone.mode === "auto")
    d.css += d.tone.other();
  const path = options.sourcePath ?? "";
  const prefs = s.groupPreferences?.[path] ?? {};
  const slideEdits = s.slideEdits?.[path] ?? {};
  if (layoutArm(s)!=="A" && Object.keys(slideEdits).length)
    Object.assign(s,{__tri6:{meaning:meaningArm(s),layout:"A"}});
  if(s.layoutEngine==="v2")
    Object.assign(s,{__doc50:"A"});
  Object.assign(s,{__doc50:variant(s)});
  const snapshot=options.resolvedDocument;
  const isolated=!!(snapshot||options.onResolved);
  const parseKey=isolated?JSON.stringify(["source-composition-1",(s as {__section51?:boolean}).__section51,(s as {__cues51?:boolean}).__cues51,variant(s),meaningArm(s),controlReading(s),s.layoutEngine,s.semanticSelection,s.headingDivider,
    s.externalImages,path,options.title,options.titleOrigin]):"";
  if(snapshot&&!snapshot.matches(markdown,vault,parseKey))throw Error("Incompatible source snapshot");
  if (s.layoutEngine !== "v2") d.css += semanticCss + atlasCss + archetypeCss;
  d.css += videoCss + calloutCss(presetFor(s.defaultTheme));if(variant(s)!=="A")d.css+=variant(s)==="B"?style50.slice(style50.indexOf(".sheet .doc-board{")):style50;d.css+=sectionCss+reading52+sourceGridCss+excerptCss+readingStyle+spreadStyle+compositionCss+proseViewCss;
  if (d.types) d.css += typeStyles(d.types);
  if (automatic(s))
    d.css += ".sheet{--direct-body-floor:" + bodyMinimum(d.base) + "px}";
  const live = !!(
    options.livePreview &&
    options.editable &&
    !options.captureVideoArtifact
  );
  const display = {
    tone: d.tone,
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
  const hit = isolated ? undefined : await cache.lookup(markdown, vault, s, assets, options, host, d, !!options.captureVideoArtifact);
  const assetsUsed: MediaAsset[] = [];
  let media = hit?.media;
  if (media) media.local.cached = media.local.loaded;
  options.signal?.throwIfAborted();
  const book = new FigureBook(s.figureEdits?.[options.sourcePath ?? ""] ?? {});
  const base = await (async () => {
    if (hit) return hit.pages;
    let remaining:Promise<void>|undefined;
    const replay=snapshot?.copy();
    if(replay)assetsUsed.push(...replay.media);
    const groups = replay?.groups ?? await parseNote(
      markdown,
      vault,
      s,
      options.title,
      options.sourcePath,
      options.titleOrigin,
      options.signal,
      variant(s)==="A" && !isolated && !cache.warm && (live || options.onPartial) ? task=>{remaining=task} : undefined,
      assetsUsed,
    );
    options.signal?.throwIfAborted();
    if (!groups.length) throw new Error("The note has no slides.");
    if(options.onResolved){
      const data=structuredClone({groups,media:assetsUsed});
      options.onResolved(Object.freeze({
        matches:(md:string,other:Vault,input:string)=>md===markdown&&other===vault&&input===parseKey,
        copy(){
          const copy=structuredClone(data);
          for(const group of copy.groups)for(const block of group.blocks)
            block.semantics?.relations.forEach(inspectable);
          return copy;
        },
      }));
    }
    // Preserve what the parser recognized. A claim about one item cannot
    // authorize a chart of the entire list. Apply the same display policy to
    // fresh, provisional and replayed groups before resolving any prefix.
    if (variant(s) === "E") for (const group of groups) for (const block of group.blocks) {
      if (block.kind !== "list") continue;
      for (const fact of block.semantics?.relations ?? []) {
        if (fact.kind !== "comparison") continue;
        const doc = block.node?.source, proof = fact.proof, n = block.items.length;
        const aligned = !block.restricted && !block.branches && !block.superseded &&
          !block.clips?.length && !block.media?.length && doc && proof && n > 1 &&
          fact.binding?.state === "bound" && fact.binding.rows.length === n &&
          proof.values.length === n && proof.labels.length === n &&
          proof.values.every((value, k) => !!value && smallest(doc, value)?.index === k &&
            smallest(doc, proof.labels[k])?.index === k);
        if (!aligned) suggest(fact, "목록 범위 확인");
      }
    }
    const complete = variant(s)==="E" ? resolvedPrefix(groups,markdown) :
      groups.some(g=>g.semantic?.provisional) ? undefined : {groups,raw:markdown};
    if(complete){
      await prepare(complete.groups,complete.raw,s,options.signal);
      if(variant(s)==="E")await attachSections(complete.groups,s,options.signal);
    }
    sectionCount = groups.length;
    if(!remaining)await cache.prepare(groups);
    options.signal?.throwIfAborted();
    // On a cold open, make the first turn usable as soon as two pages are
    // measured. Tiny notes keep their deferred mount, and the public HTML
    // progress callback still reports a whole first section.
    const paired = live && !!options.onFirstSection && !options.onPartial &&
      (groups.length > 4 || markdown.length >= 8192);
    let published = false;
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
              published ||
              (!options.onFirstSection && !options.onPartial) ||
              options.signal?.aborted ||
              !batch.length ||
              (paired ? batch.length < 2 : count !== 1)
            )
              return;
            published = true;
            const prefix = paired ? batch.slice(0, 2) : batch;
            if (prefix.some((p) => p.plan?.provisional)) return;
            // A saved box override needs the final identity map. A chart
            // sequence can still change frame when the next group arrives.
            if (live && !options.onPartial && (Object.keys(slideEdits).length ||
                prefix.some((p) => (p.plan?.sequence?.alternatives.length ?? 0) > 1)))
              return;
            // Pagination appends to batch and key assignment mutates pages.
            // A partial view must own an immutable copy of that prefix.
            const first: PlayerState = {
              ...display,
              pages: prefix.map((p) => ({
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
            return opening ?? (paired ? "interactive" : "published");
          }
        : undefined,
      remaining ? async()=>{await remaining;await cache.prepare(groups);} : undefined,
      !!options.captureVideoArtifact,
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
    attachDestinations(pages,groups);
    media = mediaReport(assetsUsed, pages, s.externalImages);
    if (!groups.some((g) => g.semantic?.provisional))
      await cache.save(pages, book.entries, options.signal, media);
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
    if(entry.original.assertion?.startsWith("paired-copy:"))return !panelRestored(base,entry);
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
  const offered = new Map<string, Set<string>>();
  for (const {plan} of base) {
    if (!plan?.groupId || plan.locked || plan.provisional) continue;
    const keys = offered.get(plan.groupId) ?? new Set<string>();
    for (const proposal of plan.proposals ?? [])
      if ("applied" in proposal && proposal.applied===true) keys.add(proposal.key);
    offered.set(plan.groupId, keys);
  }
  const orphanPreferences = Object.keys(prefs).filter(key =>
    !offered.has(key) || prefs[key].approved?.some(id => !offered.get(key)?.has(id)));
  const heldKeys = [...pending, ...orphanFigures, ...blockedEdits, ...orphanPreferences];
  cache.stats.held = held + orphanFigures.length + blockedEdits.length + orphanPreferences.length;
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
  // Design assets are separate roles from note images. Count only actual
  // user-provided assets, outside the cached note media report.
  if (media) {
    const custom = assets[presetFor(s.defaultTheme)];
    const plate = !!custom && d.background === 'url("' + custom + '")';
    const logo = d.h && !!assets.mark;
    if (plate || logo) {
      const local = { ...media.local };
      local.loaded += Number(plate) + Number(logo);
      local.included += Number(plate && pages.some(p => p.html.includes("data-backdrop=")))
        + Number(logo && pages.some(p => p.html.includes('<img alt="" src="' + assets.mark + '"')));
      media = { ...media, local };
    }
  }
  const deck: MeasuredDeck = {
    media,
    slideCount: pages.length,
    editorEntries: entries,
    pageKeys: base.map((p) => p.key),
    plans: pages.map((p) => p.plan),
    ...(pages.some(p=>p.slideReview)?{slideReviews:pages.map(p=>p.slideReview)}:{}),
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
      const doc = measurementDocument(viewport);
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
