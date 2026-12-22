
import {makeElement} from "./dom";
import {taskObligations} from "../../studies/reading/task-tree";
import {slideIntent} from "../../studies/reading/slide-intent";
import {attachBundle, fontBundleKey} from "../v4/liveFonts";
import type {design} from "./presets";
import { externalImagePolicy, sceneArt } from "../settingsDefaults";
import {clearMedia, filesFor, revision} from "../v4/media";
import {forgetWords} from "../v4/graph";
import {LEX_VERSION} from "../v4/language";
import type { Vault } from "obsidian";
import type { AchmageSettings } from "../settings";
import type { SlideRendererRenderOptions } from "../engine/slideRenderer";
import type { EditorEntry, FigurePatch } from "./edits";
import type { Page } from "./layout";
import type { Group } from "./source";
import type { MediaReport } from "../v6/media";
import { precedingLayout } from "../v6/sectionPlan";

import { documentEvidence } from "../v3/representation";
function styleEngineVersion(): string {
  if (typeof window === "undefined") return "headless";
  const runtime = window as Window & { process?: { versions?: { chrome?: string } } };
  return runtime.process?.versions?.chrome ?? (runtime.process ? "desktop" : "browser");
}
const measuredFonts = new WeakMap<object, {
  family: string;
  ratio: number;
  metrics: (string | number[] | string[][])[][];
}>();
async function fontMetrics(host:Document,d:ReturnType<typeof design>){
  const bundle = fontBundleKey(host);
  const ratio = host.defaultView?.devicePixelRatio ?? 1;
  const cached = bundle && measuredFonts.get(bundle);
  if (cached?.family === d.font && cached.ratio === ratio) return cached.metrics;
  const plane=makeElement(host,"iframe");
  plane.className="achmage-measure-plane";
  plane.setAttribute("aria-hidden","true");host.body.appendChild(plane);
  try{
    const doc=plane.contentDocument!;
    const shared = attachBundle(host,doc);
    if(!shared){
      const css=makeElement(doc,"style");
      css.textContent=d.css.slice(0,d.faceLength);
      doc.head.appendChild(css);
    }
    const probe=makeElement(doc,"canvas").getContext("2d")!;
    const samples=["한글 읽기 폭과 의미","AVi MW09.82% +−", "依存 관계"];
    const fonts=["400 28px "+d.font,"760 40px "+d.font,'24px "JetBrains Mono"'];
    const loaded=await Promise.all(fonts.map(f=>doc.fonts.load(f,samples.join(""))));
    await doc.fonts.ready;
    const metrics = fonts.map((f,i)=>{
      probe.font=f;
      return [f,loaded[i].map(face=>[face.family,face.weight,face.status]),...samples.map(text=>{
        const m=probe.measureText(text);
        return [m.width,m.actualBoundingBoxAscent,m.actualBoundingBoxDescent];
      })];
    });
    if (shared && bundle && loaded.every((faces) => faces.length > 0))
      measuredFonts.set(bundle, { family: d.font, ratio, metrics });
    return metrics;
  }finally{plane.remove()}
}
const SCHEMA = {
  parser: 15,
  document: 2,
  lex: LEX_VERSION,
  relations: 30,
  reading: 14,
  representation: 7,
  measurement: 56,
  grammar: 43,
  typography: 17,
  atlas: 6,
  fonts: 2,
  themes: 3,
};
const LIMIT = 80 * 1024 * 1024;
interface Snapshot {
  id: string;
  at: number;
  engine: string;
  source: string;
  patch: string;
  parts: string[];
  resources: [string,string|null][];
  media?: MediaReport;
  pages: Page[];
  entries: EditorEntry[];
  bytes: number;
}
export interface LayoutStats {
  parsed: boolean;
  measured: number;
  reused: number;
  storage: "disabled" | "miss" | "partial" | "hit" | "unavailable";
  held: number;
}
export const digest = async (t: string) =>
  Array.from(
    new Uint8Array(
      await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t)),
    ),
    (v) => v.toString(16).padStart(2, "0"),
  ).join("");
const openStores = new Map<string, Promise<IDBDatabase>>();
function open(name: string) {
  let existing = openStores.get(name);
  if (!existing) {
    existing = new Promise<IDBDatabase>((resolve, reject) => {
      const r = indexedDB.open("asu-layout-" + name, 1);
      r.onupgradeneeded = () =>
        r.result
          .createObjectStore("notes", { keyPath: "id" })
          .createIndex("age", "at");
      r.onerror = () => reject(r.error ?? new Error("Cache unavailable"));
      r.onsuccess = () => {
        r.result.onversionchange = () => {
          r.result.close();
          openStores.delete(name);
        };
        resolve(r.result);
      };
    });
    openStores.set(name, existing);
  }
  return existing;
}
function request<T>(r: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error ?? new Error("Cache operation failed"));
  });
}
async function location(vault: Vault) {
  const adapter = vault.adapter as { getBasePath?: () => string } | undefined;
  return digest(adapter?.getBasePath?.() ?? vault.getName());
}
export async function clearLayoutCache(vault: Vault) {
  clearMedia(vault);
  forgetWords();
  const db = await open(await location(vault));
  await request(
    db.transaction("notes", "readwrite").objectStore("notes").clear(),
  );
}
async function write(db: IDBDatabase, data: Snapshot) {
  const tx = db.transaction("notes", "readwrite");
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () =>
      reject(tx.error ?? new Error("Layout cache unavailable"));
    const store = tx.objectStore("notes");
    store.put(data);
    const cursor = store.index("age").openCursor(null, "prev");
    let bytes = 0,
      count = 0;
    cursor.onsuccess = () => {
      const c = cursor.result;
      if (!c) return;
      // Avoid deserializing the deck we just wrote merely to read its size.
      bytes += c.primaryKey === data.id ? data.bytes : (c.value as Snapshot).bytes;
      if (++count > 25 || bytes > LIMIT) c.delete();
      c.continue();
    };
  });
}

export class LayoutCache {
  stats: LayoutStats = {
    parsed: true,
    measured: 0,
    reused: 0,
    storage: "disabled",
    held: 0,
  };
  private db?: IDBDatabase;
  private old?: Snapshot;
  get warm(){return !!this.old}
  private parts: string[] = [];
  private resources = new Map<string,string|null>();
  private preferences: Record<string, import("../v3/semantic").Preference> = {};
  private id = "";
  private engine = "";
  private source = "";
  private patch = "";
  private patches: Record<string, FigurePatch> = {};

  async lookup(
    text: string,
    vault: Vault,
    settings: AchmageSettings,
    assets: Record<string, string>,
    opts: SlideRendererRenderOptions,
    host:Document, designSpec:ReturnType<typeof design>, staticOutput=false,
  ) {
    if (
      !opts.sourcePath ||
      !vault.getName ||
      settings.cacheLayouts === false ||
      Object.keys(opts.budgetShrink ?? {}).length
    )
      return;
    try {
      const {
        figureEdits,
        slideEdits,
        shareLibrary,
        previousSettings,
        legacyLayout,
        olderUpgradeSnapshots,
        priorUpgradeSnapshot,
        upgradeSnapshot,
        groupPreferences,
        autoHideControls,
        bodyWashOpacity,
        sceneOpacity,
        sceneLevels,
        tier3WashOpacity,
        tier3BgOverrides,
        ...style
      } = settings;
      void autoHideControls;
      void bodyWashOpacity;
      void sceneOpacity;
      void sceneLevels;
      void tier3WashOpacity;
      void tier3BgOverrides;
      void slideEdits;
      void shareLibrary;
      void previousSettings;
      void legacyLayout;
      void olderUpgradeSnapshots;
      void priorUpgradeSnapshot;
      void upgradeSnapshot;
      this.preferences = groupPreferences?.[opts.sourcePath] ?? {};
      this.patches = figureEdits?.[opts.sourcePath] ?? {};
      // Only the vault and path are needed to start the read. Validate the
      // retrieved snapshot against all source, font and edit keys as before.
      const semantic = settings.semanticSelection && settings.semanticSelection !== "baseline";
      const [{ db, id, value }, patch, source, engine] = await Promise.all([
        Promise.all([location(vault).then(open), digest(opts.sourcePath)]).then(async ([db, id]) => {
          const value = (await request(
            db.transaction("notes").objectStore("notes").get(id),
          )) as Snapshot | undefined;
          return { db, id, value };
        }),
        digest(JSON.stringify([this.patches, this.preferences])),
        digest(JSON.stringify([opts.titleOrigin, opts.title, text])),
        (semantic ? fontMetrics(host, designSpec) : Promise.resolve(null)).then((metrics) =>
          digest(JSON.stringify([
            SCHEMA,
            semantic ? ["reading-contract-p067-composition-1", externalImagePolicy(settings).allowed,
              settings.semanticSelection, staticOutput, metrics, bodyWashOpacity, sceneOpacity,
              sceneLevels, tier3WashOpacity, tier3BgOverrides, assets] : "reading-52-guarded-reserve-11",
            styleEngineVersion(),
            settings.semanticSelection === "combined" ? opts.title : undefined,
            style,
            sceneArt(settings, assets).artStyle,
            assets.mark,
          ])),
        ),
      ]);
      this.db = db;
      this.id = id;
      this.patch = patch;
      this.source = source;
      this.engine = engine;
      this.stats.storage = "miss";
      if (
        value?.engine !== this.engine ||
        !Array.isArray(value.pages) ||
        (settings.layoutEngine!=="blocks"&&settings.layoutEngine!=="v2"&&
          (settings.semanticSelection==="combined"||settings.semanticSelection==="rules")&&
          value.pages.some(p=>p.slideReview?.phase!=="final"||p.slideReview.policy!==3)) ||
        !Array.isArray(value.entries) ||
        !Array.isArray(value.parts)
      )
        return;
      // A saved diagram can reappear on a section that previously emitted
      // no entry. There is no section-level revision to compare for that key.
      if(value.patch!==this.patch&&Object.keys(this.patches).length){
        const known=new Set(value.entries.map(entry=>entry.key));
        if(Object.keys(this.patches).some(key=>!known.has(key)))return;
      }
      this.old = value;
      if (value.source === this.source && value.patch === this.patch) {
        if (!Array.isArray(value.resources)) return;
        if (value.resources.length) {
          const resolve=filesFor(vault,opts.sourcePath);
          for (const [path,stamp] of value.resources) {
            if(path===":remote")return;
            const file=resolve(path);
            if ((file ? revision(file, vault) : null)!==stamp) return;
          }
        }
        this.stats.parsed = false;
        this.stats.storage = "hit";
        this.stats.reused = value.parts.length;
        return value;
      }
    } catch {
      this.stats.storage = "unavailable";
      this.db = undefined;
    }
  }
  references?: ReturnType<typeof documentEvidence>;
  private groups: Group[] = [];
  async prepare(groups: Group[]) {
    this.groups = groups;
    const refs = (this.references = documentEvidence(groups));
    if(groups.some(g=>g.blocks.some(b=>b.semantics?.graph?.unavailable))){
      // An engine failure cannot become a permanent hit after recovery.
      this.db=undefined;this.old=undefined;this.stats.storage="unavailable";
    }
    if (this.db) for (const g of groups) {
      if(g.headingClips||g.blocks.some(b=>b.clips))this.resources.set(":remote",null);
      for (const m of g.headingMedia ?? []) this.resources.set(/^https?:/i.test(m.src)?":remote":m.src, m.revision ?? null);
      for (const b of g.blocks) for (const m of b.media ?? [])
        this.resources.set(/^https?:/i.test(m.src)?":remote":m.src, m.revision ?? null);
    }
    if (this.db)
      this.parts = await Promise.all(
        groups.map((g, i) =>
          digest(
            JSON.stringify([
              g.name,
              g.heading,
              g.lineage,g.localSource,
              g.headingMedia,
              g.headingClips,
              g.cover,
              i === 0 && /^<h1>/.test(g.heading),
              g.semantic?.duplicate,
              g.semantic?.provisional,
              refs[i],
              g.document?.dependencies,
              // Per-section occurrences, after upstream and downstream role
              // resolution. Equal character counts do not imply equal scope.
              (g as import("../../studies/document/ownership").DocumentGroup).structure50 ? taskObligations(g) : undefined,(g as import("../../studies/document/ownership").DocumentGroup).structure50,(g as import("../../studies/section/ownership").Indexed).sectionIndex,
              g.blocks.map(({ node, semantics, ...b }) => [
                node?.source.hash,
                // Proof offsets are absolute. The section's decision depends
                // on its local content and link witnesses, not its file position.
                semantics?.relations.map(({proof: _proof,binding: _binding,...local})=>local),
                node && b.media?.length ? [b.kind,b.media,b.clips] :
                node && b.kind==="table" && b.verifiedSeries ? {
                  ...b,
                  // The DOM binds a certified table by its cell coordinates.
                  // Retain the claim, source digest, labels, conditions and
                  // cell-relative offsets. File offsets change on insertion.
                  verifiedSeries:b.verifiedSeries.map(({sourceOccurrenceId:_origin,
                    evidenceIds:_witnesses,representationId:_presentation,marks,...series})=>({
                    ...series, marks:marks?.map(({start,end,...m})=>({
                      ...m,start:start-node.source.start,end:end-node.source.start
                    }))
                  }))
                } : b,
              ]),
              this.preferences[g.semantic?.id ?? ""],
            ]),
          ),
        ),
      );
  }
  reuse(group: number, chapter: number, pages: Page[], entries: EditorEntry[],
    design: { base: number; width: number }) {
    const old = this.old;
    if (!old) return false;
    const part = this.parts[group];
    const prev = old.parts[group] === part ? group : old.parts.indexOf(part);
    if (prev < 0 || (prev !== group && old.parts.lastIndexOf(part) !== prev))
      return false;
    const prior = old.pages.filter((p) => p.group === prev);
    const history=(xs:Page[])=>JSON.stringify(xs.slice(-3).map(p=>[p.plan?.decision.grammar,p.direction52,p.slideReview?.key,p.slideReview?.slices]));
    // Only a measured section candidate competes on the previous three
    // slide shapes. Plain native blocks have no such dependency. Their
    // own geometry and edit guards are evaluated below.
    const contextual = prior[0]?.allocation52?.some(entry => entry?.probes > 0 || (entry?.nativeTrials??0)>0)
      || prior.some(p => p.html.includes('class="doc-board '));
    if (contextual && history(old.pages.slice(0,old.pages.indexOf(prior[0])))!==history(pages))return false;
    if (prev !== group && prior.some((p) => !p.plan || p.plan.locked))
      return false;
    if (!prior.length || prior[0].chapter !== chapter) return false;
    const dependsOnPrior = prior.some(p=>p.plan?.resolved?.frontier || p.plan?.resolved?.recovery);
    if (prior[0].plan?.resolved?.composition || prior[0].html.includes("v5-dense") || dependsOnPrior) {
      const geometry=(p?:Page)=>JSON.stringify([p?.plan?.decision.grammar,p?.plan?.resolved?.components?.map(x=>x.box),
        dependsOnPrior ? precedingLayout(p?.plan, design) : undefined]);
      if(geometry(old.pages[old.pages.indexOf(prior[0])-1])!==geometry(pages.at(-1)))return false;
    }
    const changes = old.entries.filter((e) => e.group === prev);
    // A migrated 2.0 patch may still refer to a numeric section. Recheck
    // those ids across insertions; unaffected figures can move as a unit.
    if (prev !== group && changes.length && Object.keys(this.patches).length)
      return false;
    if (
      changes.some(
        (e) => JSON.stringify(this.patches[e.key] ?? null) !== e.revision,
      )
    )
      return false;
    const current = this.groups[group];
    if(prior.some(p=>p.slideReview&&slideIntent(current,p.slideReview.first,p.slideReview.end,p.slideReview.slices).key!==p.slideReview.key))return false;
    const heading = current.headingSource;
    const ranges = new Map(
      current.semantic?.nodes.map((n) => [n.id, n.source]),
    );
    if (heading) ranges.set("heading-" + heading.hash, heading);
    if (
      prior.some((p) => p.plan?.resolved?.spans.some((r) => !ranges.has(r.id)))
    )
      return false;
    // A measured figure embeds absolute witnesses. Rebinding its plan
    // spans alone cannot move those attributes in cached markup.
    if (prior.some(p => p.html.includes(" data-measure=") &&
      (!p.plan?.resolved?.spans.length || p.plan.resolved.spans.some(({id,start,end}) => {
        const current = ranges.get(id);
        return !current || current.start !== start || current.end !== end;
      })))) return false;
    const offset = pages.length - old.pages.indexOf(prior[0]);
    for (const e of changes)
      entries.push({ ...e, group, page: e.page + offset });
    for (const p of prior) {
      // Offsets belong to the current source even if the measured section moved.
      const resolved = p.plan?.resolved;
      if (resolved) {
        resolved.origin =
          heading?.start ?? current.semantic?.nodes[0]?.source.start ?? 0;
        resolved.spans = resolved.spans.map(({ id }) => {
          const { start, end } = ranges.get(id)!;
          return { id, start, end };
        });
      }
      const num = String(pages.length + 1).padStart(2, "0");
      pages.push({
        ...p,
        group,
        html: p.html
          .replace(/data-section="\d+"/, 'data-section="' + group + '"')
          .replace(
            /(<div class="folio">)\d+(?=<\/div>)/,
            (_, tag: string) => tag + num,
          ),
      });
    }
    this.stats.reused++;
    this.stats.storage = "partial";
    return true;
  }
  async save(pages: Page[], entries: EditorEntry[], signal?: AbortSignal, media?: MediaReport) {
    if (!this.db || signal?.aborted) return;
    const bytes =
      pages.reduce((n, p) => n + p.html.length * 2, 0) +
      JSON.stringify(entries).length * 2;
    if (bytes > LIMIT / 2) return;
    try {
      await write(this.db, {
        id: this.id,
        source: this.source,
        patch: this.patch,
        engine: this.engine,
        at: Date.now(),
        bytes,
        pages,
        entries,
        parts: this.parts,
        resources: [...this.resources],
        // Remote references always re-parse. Domain lists stay in memory.
        media: media && !this.resources.has(":remote") && !Object.keys(media.domains).length ? media : undefined,
      });
    } catch {
      this.stats.storage = "unavailable";
    }
  }
}
