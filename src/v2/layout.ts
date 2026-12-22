import {createMast,prepareHeading,promoteOpening,fitReading,fitQuotation} from "../v4/slideType";
import {measureFocusAt,sourceAnchors,preservesFocus,type Optics} from "../../studies/reading/surface";
import {projectedRelation} from "../../studies/reading/proseViews";
import {finishProse,finishWhole} from "../../studies/reading/prose/page";
import {fitRoles} from "../../studies/reading/prose/scale";
import {sourceFlags as lockedReading} from "../../studies/reading/task-tree";
import {arm as variant, type DocumentGroup} from "../../studies/document/ownership";
import {options as candidates50} from "../../studies/document/projection";
import {agrees,openTail,preservesJoin,replayComponents,tableTrack} from "../../studies/reading/physical";
import type {Edge as ReadingEdge} from "../../studies/document/planner";
import {footprint} from "../../studies/reading/spread";
import {pace} from "../../studies/reading/pace";
import {onScale,type Scale} from "../../studies/reading/band";
import {panels} from "../../studies/reading/excerpt";
import {transform} from "../../studies/reading/transaction";
import {authorize,gridReceipt,permit,receipt} from "../../studies/reading/rights";
import {measuredDecisions} from "../v3/decision";
import {assessSlide,finalReview,type PageReview} from "../../studies/reading/review";
import {chartQuestion,slideIntent} from "../../studies/reading/slide-intent";
import {nativeSurfaces,prefixSurfaces,proseCost} from "../../studies/reading/reserve";
import {nativeRelation,proseViews} from "../../studies/reading/proseViews";
import {comparisonPage,linkedList,linkedVoice} from "../../studies/reading/editorial";
import {exampleChoices,paragraphPages,paragraphChoices,fitParagraphs,fitIsolated,fitVoices,fitCompactBoard} from "../../studies/reading/paragraphs";
import {taskGaps} from "../../studies/reading/task-tree";
import {allocate as search,stageTask,reopenWindows,type ReviewSearch} from "../../studies/reading/search";
import {allocate,geometry} from "../../studies/section/measure";
import {combine,smallTable,type Lease} from "../../studies/section/compose";
import type {Indexed} from "../../studies/section/ownership";
import {comparisonFigure as compare50} from "../../src/v4/compose";
import {titleLines} from "../../studies/reading/headline";
import {refineTitle,insideBoard} from "../../studies/document/presentation";
import {denseOptions,visualOwners,fitPassage} from "../v5/density";
import { layoutArm, controlLayout } from "../v6/experiment";
import { passageOptions, physicalFailure } from "../v6/frontier";
import type { FrontierProof, RecoveryProof } from "../v6/composition";
import { calloutBreaks } from "../v5/callouts";
import { videoPanel } from "../v5/videoLinks";
import {
  chooseGridCounts,
  classifyListIR,
  detectChronologicalProse,
  detectCodeSeries,
  detectSubheadSeries,
  detectSubheadVersus,
  extractPureArrowFlow,
} from "../v5/semanticIR";
import {
  renderCalloutSplit,
  renderCaseGrid,
  renderCodeGallery,
  renderCodeSplit,
  renderListArchetype,
  renderTimeline,
  renderVersus,
} from "../v5/archetypes";
import { makeElement, measurementDocument } from "./dom";
import { attachBundle } from "../v4/liveFonts";
import { narrative } from "../v4/narrative";
import { captureIdentity } from "./direct";
import { mixedPlan, verifiedGrid, comparisonFigure } from "../v4/compose";
import {
  automatic,
  focalPlans,
  fitDisplay,
  displayRole,
  focalMarkup,
  focalRole,
  sourceSpans,
  type TypographyPlan,
} from "../v4/typography";
import {
  alignedFields,
  parallelNotes,
  totalBand,
  tableGuide,
  arrangements,
  discourse,
  metricTable,
  compareInProse,
  percentAxis,
  panel,
  shapeText,
  validGeometry,
} from "../v3/composition";
import {
  rankLayouts,
  sectionPolicy,
  emptyDecision,
  partition,
  budgetFor,
  preferenceFor,
  type LayoutPlan,
  type LayoutNode,
} from "../v3/planner";
import { isLabeled, type Preference } from "../v3/semantic";
import type { LayoutCache } from "./cache";
import { prosePages, isParagraph } from "./prose";
import { inferDiagram } from "./atlas";
import {sectionCosts} from "../v4/pagination";
import {readingPlan} from "../v4/reading";
import {simpleList} from "../v4/proposals";
import {evidenceStages} from "../v4/diagnostics";
import {structurePlan} from "../v4/structurePlan";
import {expressions} from "../v4/representation";
import { FigureBook } from "./edits";
import { semanticPretextEngine } from "../measurement/PretextMeasurementEngine";
import type { AchmageSettings } from "../settings";
import type { Design, FrameKind } from "./presets";
import { type Block, type Group, plain, escape } from "./source";
import { measureOccupancy, measurementSession } from "../v4/measurement";
import { fitMedia } from "../v4/fitMedia";

// Keep ownership in the source graph. Only a single-level list with an
// asserted relation is eligible for this alternate reading surface.
function readingSurface(b: Block): Block {
  if (b.kind !== "list" || !simpleList(b)) return b;
  // Keep each list item addressable for assistive technology and the
  // editor. Visual numbering is independent of the inline text runs.
  const html = '<p><span role="list" class="v4-evidence-list">'+
    b.items.map((text,j)=>'<span role="listitem"'+
      (b.start===null?'':' data-index="'+(b.start+j)+'"')+
      '>'+text.replace(/^<p>(.*)<\/p>$/s,"$1")+'</span>').join('')+'</span></p>';
  return {kind:"flow",html,node:b.node,semantics:b.semantics,
    restricted:b.restricted,superseded:b.superseded};
}
import {besideDiagram} from "../../studies/reading/authored";
import { diagrams } from "./figures";
import {
  depicts,
  documentEvidence,
  echoed,
  representation,
} from "../v3/representation";
import { measure, settle, type Sequence, type Surface } from "../v3/fit";
import { portfolio, registers, balanceStrip, periodMap } from "../v3/folio";
import {focusLoss,listChoice,listOverview,structured} from "../../studies/reading/editorial";
import { readingPolicy } from "../v3/readingPolicy";
import { facetReceipt, traceOf, type SelectionTrace, type FacetWitness } from "../v3/selectionProof";
import { prepareCharts, panelHtml } from "../v3/panels";

function rangeChart(
  axis: NonNullable<import("../v3/composition").Observation["axis"]>,
  b: Extract<Block, { kind: "table" }>,
  axisId: string,
  lo: number,
  hi: number,
  report: string,
) {
  const traces = axis.indices
    .map((j, l) => {
      const x = 252 + (338 * (axis.values[l] - lo)) / (hi - lo),
        y = 36 + l * 54;
      return (
        '<g data-vm="' +
        l +
        '" data-vr="' +
        axisId +
        '-0" data-vc="' +
        j +
        '" data-vx="' +
        x +
        '" data-vy="' +
        y +
        '" data-ve="tip" data-vl="' +
        escape(plain(b.head[j]) + " · " + plain(b.rows[0][j])) +
        '"><text x="15" y="' +
        (y + 9) +
        '">' +
        escape(plain(b.head[j])) +
        '</text><path d="M252 ' +
        y +
        'H590" stroke="var(--border)" stroke-width="6"/><circle cx="' +
        x +
        '" cy="' +
        y +
        '" r="10" fill="' +
        (j === axis.focus ? "var(--accent)" : "var(--key)") +
        '"/><text x="794" text-anchor="end" y="' +
        (y + 9) +
        '">' +
        escape(plain(b.rows[0][j])) +
        "</text></g>"
      );
    })
    .join("");
  const chart =
    '<figure class="chart viz" data-viz="metric:range" tabindex="0" aria-label="' +
    escape(report) +
    '"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 820 ' +
    (axis.indices.length * 54 + 15) +
    '" fill="var(--ink)" font-size="28" font-weight="660">' +
    traces +
    "</svg></figure>";

  return chart;
}
export interface Page {
  slideReview?:PageReview;
  selectionTrace?: SelectionTrace[];
  allocation52?:import("../../studies/reading/search").SurfaceCost[];
  direction52?:string;
  key: string;
  chapter: number;
  group: number;
  title: string;
  html: string;
  kind: FrameKind;
  plan?: LayoutPlan;
  legacyKey?: string;
  semanticHash?: string;
  legacyHash?: string;
}
function prefix(max: number, ok: (n: number) => boolean) {
  let l = 0,
    r = max + 1;
  while (l + 1 < r) {
    const n = Math.floor((l + r) / 2);
    if (ok(n)) l = n;
    else r = n;
  }
  return l;
}
function fragment(doc: Document, html: string) {
  const parsed = new DOMParser().parseFromString(html, "text/html");
  return doc.importNode(parsed.body, true);
}

// mixedPlan emits one board per candidate. Only its container attributes
// change between many trials. Reuse the descendants iff both the preceding
// heading and the entire inner markup (including auxiliary plots) match.
function resizeBoard(area: HTMLElement, before: string, after: string) {
  const board = area.lastElementChild;
  if (!board?.classList.contains("v4-board")) return false;
  const tag =
    /<article data-grammar="(evidence-[\w-]+)" class="(v4-board [\w -]+)" style="([\w:;.-]+)">/;
  const prev = tag.exec(before);
  const next = tag.exec(after);
  if (
    !prev ||
    !next ||
    before.slice(0, prev.index) !== after.slice(0, next.index) ||
    before.slice(prev.index + prev[0].length) !==
      after.slice(next.index + next[0].length)
  )
    return false;
  board.setAttribute("data-grammar", next[1]);
  board.setAttribute("class", next[2]);
  board.setAttribute("style", next[3]);
  return true;
}
function inBounds(area: HTMLElement) {
  if (!verifiedGrid(area)) return false;
  for (const p of Array.from(area.querySelectorAll<HTMLElement>(".v4-poster p,.tiles,.tiles .item,.v4-cell"))) {
    if (p.scrollHeight>p.clientHeight+1 || p.scrollWidth>p.clientWidth+1) return false;
  }
  const box = area.getBoundingClientRect();
  const sheet=area.parentElement;
  if(sheet?.hasAttribute("data-ultra-type")){
    // A component may fit its own oversized box while leaving the slide.
    const page=sheet.getBoundingClientRect();
    const style=area.ownerDocument.defaultView!.getComputedStyle(sheet);
    const footer=parseFloat(style.getPropertyValue("--asu-bottom"));
    const top=parseFloat(style.getPropertyValue("--asu-top"));
    const zoom=page.height/1080;
    if(box.bottom>page.bottom-footer*zoom+1 || box.top<page.top+top*zoom-1 ||
       box.left<page.left-1 || box.right>page.right+1)return false;
  }
  if (
    area.scrollHeight > area.clientHeight + 1 ||
    area.scrollWidth > area.clientWidth + 1
  )
    return false;
  for (const el of Array.from(
    area.querySelectorAll<HTMLElement>(
      ":scope > *, .item, td, th, .bar, pre, img, math, .diagram, .composition>*,.composition p,.discourse>*,.field-matrix>div,.comparison-notes>div,.comparison-notes li,.atlas-guide>*,.coverage>*,.guide-items>*,.atlas-stack>*,.atlas-report>*,.report-copy>*,.report-figure>*,.viz,.viz-grid,.viz>svg",
    ),
  )) {
    const r = el.getBoundingClientRect();
    if (
      r.left < box.left - 0.6 ||
      r.top < box.top - 0.6 ||
      r.right > box.right + 0.6 ||
      r.bottom > box.bottom + 0.6
    )
      return false;
    if (el.clientWidth > 0 && el.scrollWidth > el.clientWidth + 1) return false;
  }
  return (
    !area.querySelector(
      ".composition,.discourse,.field-matrix,.comparison-notes",
    ) || validGeometry(area)
  );
}

function pageGeometry(content: HTMLElement) {
  const rect = content.getBoundingClientRect();
  const boxes = Array.from(content.children, el => {
    const r = el.getBoundingClientRect();
    return [r.left - rect.left, r.top - rect.top, r.width, r.height].map(v => Math.round(v * 100) / 100);
  });
  const height = boxes.length ? Math.ceil(boxes.at(-1)![1] + boxes.at(-1)![3] - boxes[0][1]) : 0;
  return { rect, boxes, height };
}

function spans(n: number, weights: number[], hallym: boolean): number[] {
  const large = weights.indexOf(Math.max(...weights));
  const first = large === 0;
  if (n === 2) return first ? [7, 5] : [5, 7];
  if (
    n === 3 &&
    Math.max(...weights) > 1.55 * Math.min(...weights) &&
    large !== 1
  )
    return first ? [6, 3, 3] : [3, 3, 6];
  if (n === 4 && hallym && Math.max(...weights) < 42) return [3, 3, 3, 3];
  if (n === 5) return first ? [7, 5, 4, 4, 4] : [5, 7, 4, 4, 4];
  if (n === 7) return [4, 4, 4, 3, 3, 3, 3];
  const cols =
    n % 3 === 0 ? 3 : n % 4 === 0 && n >= 8 ? 4 : n % 2 === 0 ? 2 : 1;
  if (cols === 1 && n > 3)
    return [...spans(n - 2, weights.slice(0, -2), hallym), 6, 6];
  return Array(n).fill(12 / cols) as number[];
}

/** The same stylesheet, fonts and 1920×1080 geometry are used for trials and output. */
export async function paginate(
  groups: Group[],
  d: Design,
  s: AchmageSettings,
  host: Document,
  shrink: Record<number, number> = {},
  signal?: AbortSignal,
  book = new FigureBook({}),
  cache?: LayoutCache,
  prefs: Record<string, Preference> = {},
  progress?: (pages: Page[], group: number) => void | "published" | "interactive" | Promise<void>,
  joinAnalysis?: ()=>Promise<void>,
  staticOutput = false,
): Promise<Page[]> {
  const arm = layoutArm(s);
  const probe = makeElement(host, "iframe");
  probe.className = "achmage-measure-plane";
  probe.setAttribute("aria-hidden", "true");
  host.body.appendChild(probe);
  try {
    const doc = measurementDocument(probe);
    doc.documentElement.lang = "ko";
    const css = makeElement(doc, "style");
    const shared = attachBundle(host, doc);
    // The backdrop is an absolutely positioned paint layer. Keep all
    // selectors and layout styles, but skip decoding it on the probe plane.
    const rules = shared ? d.css.slice(d.faceLength) : d.css;
    css.textContent =
      "body{margin:0}" +
      (d.background ? rules.replace(d.background, "none") : rules);
    doc.head.appendChild(css);
    await Promise.all([
      doc.fonts.load("400 28px " + d.font, "한글 ABC"),
      doc.fonts.load("760 40px " + d.font, "한글 ABC"),
      doc.fonts.load('24px "JetBrains Mono"', "test"),
    ]);
    if(d.types) await doc.fonts.load("840 "+d.types.scale.size(3)+"px "+d.font,"한글 ABC 1");
    await doc.fonts.ready;
    const mast = d.types && createMast(doc,d.types,groups,d.font);
    const pages: Page[] = [];
    const recentArchetypes: string[] = [];
    const bindings=new Map<number,ReturnType<typeof readingPolicy>["bind"]>();
    const proofsByGroup=new Map<number,Map<string,FacetWitness>>();
    let links = joinAnalysis ? [[]] : cache?.references ?? documentEvidence(groups);
    let chapter = 0;
    let lastYield = performance.now();
    let behindPlayer = false;
    const win = host.defaultView ?? window;
    const scheduler = (win as Window & { scheduler?: {
      yield?(): Promise<void>;
      postTask?(task: () => void, options: { priority: "background"; signal?: AbortSignal }): Promise<void>;
    } }).scheduler;
    const measures = measurementSession(d.font);
    const measured = new Map<string, number>();
    function width(html: string) {
      const text = plain(html);
      let cached = measured.get(text);
      if (cached !== undefined) return cached;
      const font = "430 " + d.base + "px " + d.font;
      cached = automatic(s)
        ? semanticPretextEngine.intrinsicWidth(text, font)
        : semanticPretextEngine.measureText({
            text,
            font,
            maxWidth: d.width,
            lineHeight: d.base * 1.48,
            language: "mixed",
            wordBreak: "normal",
          }).naturalWidth;
      measured.set(text, cached);
      return cached;
    }
    for (let group = 0; group < groups.length; group++) {
      signal?.throwIfAborted();
      if (group && progress && !groups[group - 1].semantic?.provisional) {
        const painting = progress(pages, group);
        if (painting === "interactive") behindPlayer = true;
        if (painting && typeof painting !== "string") {
          await painting;
          lastYield = performance.now();
        } else if (painting || performance.now() - lastYield >= (behindPlayer ? 8 : 12)) {
          // srcdoc navigation, parsing and input are separate browser tasks.
          // A boosted yield continuation can run ahead of them repeatedly.
          // Let all remaining layout use spare time without waiting for load,
          // a paint count, or a minimum duration of the two-page preview.
          if (behindPlayer && scheduler?.postTask)
            await scheduler.postTask(() => undefined, { priority: "background", signal });
          else if (!behindPlayer && scheduler?.yield)
            await scheduler.yield();
          else await new Promise<void>((resolve) => win.setTimeout(resolve, 0));
          lastYield = performance.now();
        }
        signal?.throwIfAborted();
      }
      if(group===1 && joinAnalysis){
        await joinAnalysis();
        signal?.throwIfAborted();
        links=cache?.references ?? documentEvidence(groups);
      }
      const original:DocumentGroup & Indexed = groups[group];
      const pref = preferenceFor(original,prefs);
      const documentEngine=!!original.semantic&&s.layoutEngine==="semantic"&&variant(s)==="E";
      const unified=documentEngine&&s.semanticSelection==="combined";
      // Explicit document mode retains 5.1 automatic diagrams and prose.
      // Reusing a licensed edit is independent of granting new chart rights.
      const guarded=documentEngine&&s.semanticSelection!=="baseline"&&!unified;
      const editorial=guarded&&(s.semanticSelection==="combined"||s.semanticSelection==="rules");
      const paintedFocus=new WeakMap<Page,number>();
      const anchors=s.semanticSelection==="combined"&&editorial?sourceAnchors(original):[];
      const paintedOptics=new WeakMap<Page,Optics[]>();
      const paintedProse=new WeakMap<Page,number>();
      // An approved interval can start *before* the list that supplies
      // its operands. Keep the whole interval addressable in the same mode.
      const listMembers=new Set<number>();
      if(original.semantic && !pref?.pinned && !pref?.alternate && !pref?.hideAuto &&
          s.autoDiagrams!==false && original.blocks.some(b=>b.kind==="list")) {
        original.blocks.forEach((b,i)=>{
          for(const f of [...(b.semantics?.relations.filter(r=>r.status==="confirmed")??[]),
            ...(b.node?.proposals?.filter(o=>pref?.approved?.includes(o.view.key)).map(o=>o.fact)??[])])
            for(let j=i;j<=i+(f.through??0);j++)
              if(original.blocks[j]?.kind==="list")listMembers.add(j);
        });
      }
      let g=listMembers.size ? {...original,blocks:original.blocks.map((b,i)=>listMembers.has(i)?readingSurface(b):b)} : original;
      const modern = !!g.semantic;
      const policy = sectionPolicy(
        g,
        s.density ?? "adaptive",
        preferenceFor(g, prefs),
      );
      const density = modern ? policy.density : "adaptive";
      let decision = emptyDecision(policy);
      book.anchor = g.semantic?.duplicate ? undefined : g.semantic?.id;
      book.group = group;
      if (cache?.reuse(group, chapter, pages, book.entries, d)) {
        chapter =
          pages[pages.length - 1].chapter +
          (["cover", "divider"].includes(pages[pages.length - 1].kind) ? 1 : 0);
        continue;
      }
      if (cache) cache.stats.measured++;
      const hasApproval = (b: Block) => !b.media?.length &&
        s.autoDiagrams !== false && !pref?.hideAuto &&
        b.node?.proposals?.filter(({ view, fact }) =>
          pref?.approved?.includes(view.key) &&
          (s.autoChart !== false || !["bar", "pie"].includes(fact.option!.spec.family)),
        ).length === 1;
      const copies=(!guarded||book.hasSavedEdits)&&variant(s)==="E"&&s.autoDiagrams!==false&&s.autoChart!==false&&!policy.pref.hideAuto&&
          !pref?.pinned&&!pref?.alternate&&!g.semantic?.duplicate?
          await panels(g,book,b=>!hasApproval(b)&&!b.superseded,guarded):undefined;
      const preserve = (b: Block) => (b.kind === "table" && !!b.restricted) ||
        (!!b.superseded && !hasApproval(b));
      const paragraph = (b: Block) => b?.kind === "flow" && !preserve(b) &&
        (isParagraph(b.html) || (b.node?.source.token.endsWith("_list_open") && b.html.includes("v4-evidence-list")) ||
          // Preserve explicit line breaks in the caption. Only the eligibility
          // test treats them as spaces, and only for a user-selected diagram.
          (hasApproval(b) && (!!b.semantics?.graph?.callout ||
            isParagraph(b.html.replace(/<br\s*\/?>/gi, " ")))));
      // A paragraph run may precede or follow a table. Resolve a unique
      // context once, without changing adjacency to an authored diagram.
      const evidenceTables = new Map<Block, Extract<Block, { kind: "table" }> | null>();
      if (modern) {
        for (let i = 0; i < g.blocks.length;) {
          if (!paragraph(g.blocks[i])) { i++; continue; }
          const start = i;
          while (paragraph(g.blocks[i])) i++;
          const left = g.blocks[start - 1], right = g.blocks[i];
          const table = left?.kind === "table"
            ? right?.kind === "table" ? null : left
            : right?.kind === "table" ? right : null;
          for (let k = start; k < i; k++) evidenceTables.set(g.blocks[k], table);
        }
      }
      const choices = new Map(
        g.blocks.map((b, j) => [
          b,
          representation(
            b,
            g.blocks[j + 1],
            policy.pref,
            s.autoDiagrams !== false && !preserve(b),
            s.autoChart !== false && !preserve(b),
            evidenceTables.get(b),
          ),
        ]),
      );
      // A saved drawing must match the exact source occurrence.
      const editedFigures=new Set<number>();
      const sourceOrder=guarded&&book.hasSavedEdits?book.trial():undefined;
      if(unified&&s.autoDiagrams!==false&&!pref?.pinned&&!pref?.alternate&&!pref?.hideAuto){
        // Lossless flow guard: allow Pele diagrams ONLY for pure arrow chains
        // (`A → B → C`) or explicit approved proposals; block destructive prose
        // sentence chopping (`첫째 --> 파일 탐색기에서...`).
        for(const b of g.blocks){
          if(b.kind!=="flow"||hasApproval(b))continue;
          const nodes=extractPureArrowFlow(b.html);
          if(nodes){
            choices.set(b,{
              mode:"visual",
              spec:{family:"flowchart",direction:"LR",labels:nodes},
              reason:"순수 화살표 흐름 · Pele 도식",
            });
          }else{
            const prev=choices.get(b);
            if(prev?.spec&&prev.spec.family==="flowchart"){
              choices.set(b,{mode:"text",reason:"산문 원문 보존",proposals:prev.proposals});
            }
          }
        }
      }
      if(guarded)for(const [j,b] of g.blocks.entries()){
        const owner=original.blocks[j];
        if(owner.kind!=="flow")continue;
        const approved=hasApproval(b);
        const pick=choices.get(b);
        if(sourceOrder&&pick?.spec&&b.kind==="flow"){
          const saved=async(spec:typeof pick.spec,through=0)=>{
            const run=g.blocks.slice(j,j+1+through);
            if(run.length!==through+1||run.some(block=>block.kind!=="flow"))return false;
            const source=run.map(part=>part.kind==="flow"?part.html:"").join("");
            const slot=await sourceOrder.add(spec,g.heading,source,pages.length,true);
            return Object.keys(book.options(slot.key)).length>0;
          };
          if(pick.options?.length){
            const options:typeof pick.options=[];
            for(const o of pick.options)if(await saved(o.spec,o.fact.through))options.push(o);
            const first=options[0];
            if(first&&!approved){
              choices.set(b,{...pick,options,spec:first.spec,reason:first.reason,evidence:first.fact});
              editedFigures.add(j);continue;
            }
          }else if(await saved(pick.spec)){editedFigures.add(j);continue}
        }
        if(approved)continue;
        if(editorial&&s.autoDiagrams!==false&&!pref?.pinned&&!pref?.alternate&&!pref?.hideAuto&&
            pick?.mode==="paired"&&pick.spec&&nativeRelation(original,j,pick.evidence))continue;
        choices.set(b,{mode:"text",reason:"원문 문장과 강조 유지",proposals:pick?.proposals});
      }
      let section:ReturnType<typeof sectionCosts>|undefined;
      let proof:import("../v4/typography").ResolvedLayoutPlan["composition"];
      let frontier: FrontierProof | undefined;
      let sequencePlan: Sequence | undefined;
      const ordinaryTypePlans=new WeakSet<object>();
      let typePlan: TypographyPlan | undefined;
      const canSize =
        modern && automatic(s) && !policy.pref.pinned && !policy.pref.alternate;
      const experimental = arm !== "A" && canSize && s.proseLayout !== false &&
        s.tier3BodyPolishing && !g.semantic?.provisional ? arm : undefined;
      const reserved=canSize&&(density==="dense"||experimental)?visualOwners(g.blocks, b=>!!choices.get(b)?.spec||hasApproval(b),paragraph):undefined;
      let refs: string[] = [];
      const reserve = Math.max(0, Math.min(d.height * 0.4, shrink[group] ?? 0));
      const areaHeight = Math.floor(d.height - reserve);
      const root = fragment(
        doc,
        d.sheet("body", group, g.name, 1, chapter, ""),
      ).firstElementChild as HTMLElement;
      const common = d.types && (editorial || unified) && canSize && !policy.pref.hideAuto && !g.semantic?.provisional
        ? d.types : undefined;
      if(common){root.dataset.ultraType="modular";mast?.prepare(root);}
      doc.body.replaceChildren(root);
      const area = root.querySelector<HTMLElement>(".area")!;
      const trialFrame = d.frame("body", chapter, "");
      const running = root.querySelector(".running span")!;
      const folio = root.querySelector(".folio");
      if (reserve) {
        if(common)area.style.bottom="calc(var(--asu-bottom) + "+reserve+"px)";
        else area.style.height=areaHeight+"px";
      }
      let held = "",
        pending = g.heading
          ? '<div class="headline">' + g.heading + "</div>"
          : "";
      if(common&&pending){
        area.replaceChildren(...Array.from(fragment(doc,pending).childNodes));
        prepareHeading(area,common);
        pending=area.innerHTML;
      }
      const context = g.name;
      // Track the source run separately from DOM text. A continuation keeps its
      // parent block even when only a fragment of that block appears on a page.
      let firstBlock = 0,
        activeBlock = -1,
        through = -1;
      const namespace =
        g.semantic && !g.semantic.duplicate
          ? String(parseInt(g.semantic.id.slice(0, 12), 16))
          : String(group);
      const blockId = (index: number) => "g" + namespace + "b" + index;
      const tracing=modern && s.layoutEngine!=="blocks" && s.layoutEngine!=="v2" &&
        !!s.semanticSelection && s.semanticSelection!=="baseline";
      const {sources:savedProjections,assertions:savedAssertions}=await book.savedClaims(
        documentEngine?original.structure50?.charts??[]:[],g.heading,pages.length);
      const reader=tracing&&(s.semanticSelection==="rules"||s.semanticSelection==="combined")?readingPolicy(original,savedProjections):undefined;
      // A native lookahead can temporarily shorten g.blocks. Only the real
      // source group can establish a standalone paragraph in presentation mode.
      const allowPoster=!editorial||unified||original.blocks.length===1&&reader?.standalone.has(0)&&
        !policy.pref.hideAuto&&!g.semantic?.provisional;
      const traces=new Map<string,SelectionTrace>();
      const facetProofs=new Map<string,FacetWitness>();
      const pairedSources=new Map<string,import("../../studies/reading/claim").License[]>();
      if(reader){
        proofsByGroup.set(group,facetProofs);
        bindings.set(group,reader.bind);
      }
      const manualFigure=(node:HTMLElement)=>Array.from(node.querySelectorAll<HTMLElement>("figure[data-figure],table[data-figure]"))
        .some(f=>!!Object.keys(book.options(f.dataset.figure!)).length||traces.get(f.dataset.figure!)?.evidence==="user");
      const gridProofs=new Map<string,{key:string;proofs:import("../../studies/reading/claim").License[]}>();
      const registerSeries=(id:string,p:Awaited<ReturnType<typeof prepareCharts>>)=>{
        if(tracing&&p){
          const at=Number(id.slice(id.lastIndexOf("b")+1));
          if(p.witness){facetProofs.set(p.entry.key,p.witness);latestTrial=undefined;}
          if(p.pairedClaims&&p.candidates.length){
            pairedSources.set(p.entry.key,p.pairedClaims);
            reader?.ledger.series(p.pairedClaims,"generated");
          }
          const prev=traces.get(p.entry.key);
          if(!prev||prev.layout==="pending")traces.set(p.entry.key,traceOf(at,"table",p.selection,p.pairedClaims?.length??p.certified.length,!!Object.keys(p.entry.visual?.patch??{}).length));
        }
        if(p?.certified.length&&p.candidates.length){
          gridProofs.set(id,{key:p.entry.key,proofs:p.certified});
          reader?.ledger.series(p.certified,"generated");
          latestTrial=undefined;
        }
      };
      let latestTrial: string | undefined;
      let fits = false;
      let recovery: RecoveryProof | undefined;
      const trial = (html: string) => {
        signal?.throwIfAborted();
        if (latestTrial === html) return fits;
        if(area.dataset.quoteStep){
          delete area.dataset.quoteStep;
          area.style.removeProperty("--quote-size");
        }
        if(area.dataset.readingStep){
          delete area.dataset.readingStep;
          area.style.removeProperty("--reading-size");
        }
        if (!latestTrial || !resizeBoard(area, latestTrial, html))
          area.replaceChildren(...Array.from(fragment(doc, html).childNodes));
        latestTrial = html;
        fits = inBounds(area)&&(!tracing||!html.includes('data-variant="small-multiples"')||facetReceipt(area,facetProofs))&&(!copies||!html.includes("data-pair-id=")||copies.trial(area))&&(!html.includes("data-grid-series=")||gridReceipt(area,gridProofs));
        if(!unified&&fits&&reader&&(html.includes("data-viz=")||html.includes("data-variant="))&&!manualFigure(area)){
          fits=!measuredDecisions(area,staticOutput,facetProofs).reasons.some(reason=>/^(recipe|veto):/.test(reason));
        }
        if(reader&&pairedSources.size&&html.includes('data-variant="before-after-two-up"')){
          for(const f of Array.from(area.querySelectorAll<HTMLElement>('figure[data-variant="before-after-two-up"]'))){
            const pair=pairedSources.get(f.dataset.figure??"");
            if(!pair)continue;
            reader.ledger.series(pair,"probed");
            if(fits)reader.ledger.series(pair,"fit");
          }
        }
        if(reader&&html.includes("data-grid-series=")){
          for(const f of Array.from(area.querySelectorAll<HTMLElement>("figure[data-grid-series]"))){
            const grid=gridProofs.get(f.dataset.gridOwner??"");
            const proof=grid?.proofs[Number(f.dataset.gridSeries)];
            if(!proof)continue;
            reader.ledger.series([proof],"probed");
            if(fits)reader.ledger.series([proof],"fit");
          }
        }
        if (recovery) {
          recovery.mandatory.trials++;
          if (!fits) recovery.mandatory.rejected++;
        }
        return fits;
      };
      // Companions go after the last frame containing their source. The
      // paragraph or list stays intact, even when it spans multiple pages.
      const listSlices=new Map<number,import("../../studies/reading/slide-intent").SourceSlice>();
      function pageIntent(first:number,end:number){
        const slices=Array.from(listSlices.values()).filter(s=>s.block>=first&&s.block<end);
        return slices.length?reader!.bind(slideIntent(original,first,end,slices)):reader!.intent(first,end);
      }
      function listRange(from:number,n:number,columns?:number[]){
        const b=original.blocks[activeBlock];
        if(reader&&b?.kind==="list"&&(from>0||n<b.items.length))listSlices.set(activeBlock,{block:activeBlock,from,to:from+n});
        if(reader&&b?.kind==="table"&&columns&&(from>0||n<b.rows.length||columns.length<b.head.length))
          listSlices.set(activeBlock,{block:activeBlock,from,to:from+n,columns:[...columns]});
      }
      const companions = new Map<number, number>();
      const ledger52:import("../../studies/reading/search").SurfaceCost[]=[];
      const startPage=pages.length;
      let inserting=false;
      const hasClips = g.blocks.some(b=>b.clips?.length&&!b.onlyClip);
      function commit(html: string, kind: FrameKind = "body", last = through, measuredBody=false) {
        if (!html) return;
        // Only a committed boundary can prove the paragraph stands alone.
        // Require the entire source block, never a split range or a caption.
        const only = firstBlock === last ? g.blocks[firstBlock] : undefined;
        if (
          kind === "body" &&
          canSize && allowPoster &&
          !recovery && !typePlan && !decision.measured &&
          s.tier3BodyPolishing &&
          !g.semantic?.provisional &&
          only?.kind === "flow" && !only.superseded && (!common||!lockedReading(only).fixed&&!lockedReading(only).quoted) &&
          only.html === html &&
          isParagraph(html) &&
          !choices.get(only)?.spec &&
          !/<(?:code|img|math|br)\b/.test(html)
        ) {
          const text = plain(html);
          if (text && text.length <= 172) {
            const role=common ? displayRole(text) : focalRole(text) ?? "body";
            if(role)html = measureFocus(html, role, "") ?? html;
          }
        }
        if(!common&&editorial&&kind==="body"&&canSize&&s.tier3BodyPolishing&&!g.semantic?.provisional&&
            !policy.pref.hideAuto&&!recovery&&!typePlan&&only?.kind==="flow"&&
            !listSlices.has(firstBlock)&&!choices.get(only)?.spec&&!hasApproval(only)&&
            !reader?.together.some(k=>k===firstBlock||k===firstBlock+1))
          html=fitIsolated(area,html,only,d.base,trial)??html;
        if(editorial&&kind==="body"&&canSize&&s.tier3BodyPolishing&&!g.semantic?.provisional&&
           !policy.pref.hideAuto&&!typePlan&&!recovery&&firstBlock<last&&html.includes("asu-quote")){
          const sources=original.blocks.slice(firstBlock,last+1);
          if(sources.every((b,i)=>!choices.get(b)?.spec&&!hasApproval(b)&&!listSlices.has(firstBlock+i)))
            html=fitVoices(area,html,sources,d.base,trial)??html;
        }
        if(editorial&&kind==="body"&&canSize&&s.tier3BodyPolishing&&!g.semantic?.provisional&&
           !policy.pref.hideAuto&&!typePlan&&!recovery&&last>=firstBlock&&last-firstBlock<=5&&
           original.blocks.slice(firstBlock,last+1).every((b,i)=>!b.restricted&&!b.superseded&&!b.media?.length&&
             !b.clips?.length&&!hasApproval(b)&&!choices.get(b)?.spec&&!listSlices.has(firstBlock+i)))
          html=fitCompactBoard(area,html,x=>trial(x)&&verifiedGrid(area)&&insideBoard(area)&&!!geometry(area))??html;
        if (!trial(html))
          throw new Error(
            "Slide " + (pages.length + 1) + " exceeds its safe area.",
          );
        if(!frontier&&!recovery&&kind==="body"&&canSize&&density==="dense"&&s.tier3BodyPolishing&&
           !g.semantic?.provisional){
          const result=fitPassage(area,html,d.base,Math.min(8-decision.measured,64-decision.considered),trial);
          if(result){
            html=result.html;
            decision.considered+=result.measured;
            decision.measured+=result.measured;
            if(result.changed){
              decision.rule=decision.rule.replace(/ · \d+px/u,"")+" · 남은 공간 실측 "+result.size+"px";
            }
          }
        }
        const reading=common&&(!typePlan||typePlan.role==="body"&&!proof)&&!recovery&&kind==="body"&&s.tier3BodyPolishing&&
          firstBlock>=0&&last>=firstBlock&&last<original.blocks.length&&last-firstBlock<=2&&
          original.blocks.slice(firstBlock,last+1).every((b,i)=>b.kind==="flow"&&!b.restricted&&
            !lockedReading(b).fixed&&!lockedReading(b).quoted&&!b.media?.length&&!b.clips?.length&&
            !hasApproval(b)&&!choices.get(b)?.spec&&!listSlices.has(firstBlock+i));
        if(common&&reading&&!g.heading&&
           only?.kind==="flow"&&!only.superseded){
          const lifted=promoteOpening(area,common,only.html);
          if(lifted){
            if(trial(lifted)&&geometry(area)){
              html=lifted;
              typePlan=undefined;
            }
            else trial(html);
          }
        }
        const meta =
          !g.heading || html.startsWith('<div class="headline">')
            ? ""
            : context;
        const sheet = root;
        const finalFrame = d.frame(kind, chapter, html);
        if (sheet.className !== finalFrame.classes)
          sheet.className = finalFrame.classes;
        if (kind !== "body") sheet.setAttribute("data-kind", kind);
        if (finalFrame.art && finalFrame.backdrop !== trialFrame.backdrop)
          sheet.setAttribute("data-backdrop", finalFrame.backdrop);
        const sectionTitles=original.structure50?.topics.filter(j=>j>=firstBlock&&j<=last).map(j=>{
          const x=g.blocks[j];return x.kind==="flow"?plain(x.html):"";
        }).filter(Boolean);
        if(sectionTitles?.length)sheet.setAttribute("data-topic",sectionTitles.join(" · "));
        else sheet.removeAttribute("data-topic");
        const heading = finalFrame.hero || editorial ? "" : (original.sectionIndex&&sectionTitles&&sectionTitles.length>1?meta:(sectionTitles?.[0]??meta));
        if (!common && running.textContent !== heading) running.textContent = heading;
        if (folio)
          folio.textContent = String(pages.length + 1).padStart(2, "0");
        if (reserve) area.style.removeProperty(common?"bottom":"height");
        // Always validate the final classes, backdrop, folio and full area,
        // even if a previous trial succeeded under the same geometry.
        if (!inBounds(sheet.querySelector<HTMLElement>(".area")!)||!geometry(sheet.querySelector<HTMLElement>(".area")!))
          throw new Error(
            "Slide " + (pages.length + 1) + " failed the final bounds check.",
          );

        if (!measuredBody&&s.semanticSelection==="combined"&&reader&&editorial&&canSize&&kind==="body"&&!recovery&&!reserve&&
            !g.semantic?.provisional&&!policy.pref.hideAuto&&s.tier3BodyPolishing&&
            firstBlock>=0&&last>=firstBlock&&last<original.blocks.length&&!manualFigure(area)&&
            area.querySelector(".headline,.v4-caption,.asu-callout,.lead")&&
            original.blocks.slice(firstBlock,last+1).every((b,i)=>!lockedReading(b).fixed&&!b.superseded&&!b.clips?.length&&
              !hasApproval(b)&&!choices.get(b)?.spec&&!listSlices.has(firstBlock+i))) {
          const intent=pageIntent(firstBlock,last+1);
          const prior=finalReview(intent,area,facetProofs,false,staticOutput);
          if(prior.status!=="protected"&&prior.status!=="violation"){
            const gained=fitRoles(area,html,d.base,trial,()=>{
              if (!inBounds(area)||!geometry(area))return false;
              const fresh=finalReview(intent,area,facetProofs,false,staticOutput);
              if(fresh.status==="violation"||fresh.status==="protected"||prior.status==="pass"&&fresh.status!=="pass")return false;
              return !prior.satisfied?.some(id=>!fresh.satisfied?.includes(id));
            });
            if(gained)html=gained.html;
          }
        }

        if(!measuredBody&&s.semanticSelection==="combined"&&reader&&editorial&&canSize&&kind==="body"&&!recovery&&!reserve&&
           !g.semantic?.provisional&&!policy.pref.hideAuto&&s.tier3BodyPolishing&&firstBlock>=0&&last>=firstBlock&&
           last<original.blocks.length&&last-firstBlock<=3&&!manualFigure(area)&&
           area.querySelector(":scope>p,:scope>.asu-passage,:scope>.asu-passages,:scope>article.discourse")){
          const sources=original.blocks.slice(firstBlock,last+1);
          const intent=pageIntent(firstBlock,last+1);
          const prior=finalReview(intent,area,facetProofs,false,staticOutput);
          const room=Math.min(8-decision.measured,64-decision.considered);
          const allowed=sources.every((b,i)=>b.kind==="flow"&&!lockedReading(b).fixed&&!b.superseded&&!b.media?.length&&!b.clips?.length&&
            !hasApproval(b)&&!choices.get(b)?.spec&&!listSlices.has(firstBlock+i)&&
            b.node?.source?.token==="paragraph_open"&&b.node?.source?.tokenLevel===0);
          if(room>0&&!typePlan&&allowed&&prior.status!=="protected"){
            const polished=finishProse(area,html,sources,room,trial,()=>{
              if(!inBounds(area)||!geometry(area))return false;
              const fresh=finalReview(intent,area,facetProofs,false,staticOutput);
              if(fresh.status==="protected"||fresh.status==="violation"||prior.status==="pass"&&fresh.status!=="pass")return false;
              if(fresh.risk>prior.risk||fresh.reasons.some(k=>!prior.reasons.includes(k)))return false;
              return !prior.satisfied?.some(k=>!fresh.satisfied?.includes(k));
            },undefined);
            if(polished){
              html=polished.html;
              decision.measured+=polished.measured;
              decision.considered+=polished.measured;
            }
          }
        }

        if(!measuredBody&&s.semanticSelection==="combined"&&kind==="body"&&firstBlock>=0&&last>=firstBlock&&last<original.blocks.length&&area.querySelector("p")){
          const blocks=original.blocks.slice(firstBlock,last+1);
          const cap=Math.min(8-decision.measured,64-decision.considered);
          const free=reader&&editorial&&canSize&&!reserve&&!recovery&&!g.semantic?.provisional&&s.tier3BodyPolishing&&
            !policy.pref.hideAuto&&!manualFigure(area);
          const allowed=blocks.every((b,i)=>b.kind==="flow"&&!lockedReading(b).fixed&&!b.superseded&&!b.media?.length&&!b.clips?.length&&
             !hasApproval(b)&&!choices.get(b)?.spec&&!listSlices.has(firstBlock+i)&&b.node?.source?.token==="paragraph_open"&&b.node?.source?.tokenLevel===0);
          const autoSource=!!typePlan&&ordinaryTypePlans.has(typePlan)&&typePlan.role==="body";
          const automaticBody=typePlan?.role==="body"&&!policy.pref.pinned&&!policy.pref.alternate&&
             !proof&&!sequencePlan&&!area.querySelector("[data-focal],.headline,.hero,.v4-poster,[data-size-lock]");
          if(cap>0&&free&&allowed&&(!typePlan||autoSource||automaticBody)){
            const intent=pageIntent(firstBlock,last+1),prior=finalReview(intent,area,facetProofs,false,staticOutput);
            if(prior.status!=="protected"&&prior.status!=="violation"){
              const kept=finishWhole(area,html,blocks,cap,trial,()=>{
                if(!inBounds(area)||!geometry(area))return false;
                const fresh=finalReview(intent,area,facetProofs,false,staticOutput);
                if(fresh.status==="protected"||fresh.status==="violation"||prior.status==="pass"&&fresh.status!=="pass")return false;
                if(fresh.risk>prior.risk||fresh.reasons.some(k=>!prior.reasons.includes(k)))return false;
                return !prior.satisfied?.some(k=>!fresh.satisfied?.includes(k));
              },undefined);
              if(kept){
                html=kept.html;
                decision.measured+=kept.measured;decision.considered+=kept.measured;
              }
            }
          }
        }
        if(!unified&&reader&&canSize&&area.querySelector("table")&&area.querySelector("figure.chart")&&!manualFigure(area)){
          const intent=pageIntent(Math.max(0,firstBlock),Math.min(original.blocks.length,last+1));
          const candidate=assessSlide(intent,area,facetProofs,staticOutput);
          if(candidate.status==="violation"&&candidate.repair==="representation"){
            const copy=area.cloneNode(true) as HTMLElement;
            const tables=Array.from(copy.querySelectorAll<HTMLElement>("table[data-figure],[data-figure]:has(table)"));
            for(const f of Array.from(copy.querySelectorAll<HTMLElement>("figure.chart[data-figure]"))){
              if(tables.some(t=>t.dataset.figure===f.dataset.figure))f.remove();
            }
            for(const empty of Array.from(copy.querySelectorAll(".viz-grid:empty,.atlas-stack:empty")))empty.remove();
            const source=copy.innerHTML;
            if(source!==area.innerHTML&&trial(source)&&geometry(area)){
              html=source;
              decision.rule="원표 유지 · 비교 표현 불일치";
            }else trial(html);
          }
        }
        if (recovery) {
          recovery.mandatory.final++;
          recovery.total = recovery.optional.measured + recovery.mandatory.trials + recovery.mandatory.final;
          // An intact paragraph replaces the reserved restoration and final
          // checks. Split and specialist costs stay explicit in recovery.
          if (recovery.owner === "flow" && !recovery.split && recovery.optional.measured <= 6)
            decision.measured = recovery.total;
        }
        if(common&&kind==="body"&&!recovery&&s.tier3BodyPolishing&&only?.kind==="flow"&&
           !lockedReading(only).fixed&&!only.superseded&&!choices.get(only)?.spec&&!hasApproval(only))
          fitQuotation(area,common,()=>inBounds(area)&&!!geometry(area));
        if(common&&reading)
          fitReading(area,common,()=>inBounds(area)&&!!geometry(area));
        if(unified&&kind==="body"&&!recovery&&s.tier3BodyPolishing&&!area.querySelector("table,figure.chart,.diagram,img")){
          delete area.dataset.scaleBoost;
          const target=area.querySelector<HTMLElement>(".asu-arch,.asu-cluster-wrap,.clusters,.branch-list");
          if(target&&!target.matches(".asu-bento,.asu-kpi-strip")){
            const box=area.getBoundingClientRect();
            const used=target.getBoundingClientRect().bottom-(area.firstElementChild?.getBoundingClientRect().top??box.top);
            if(used<box.height*0.72){
              for(const step of ["3","2","1"]){
                area.dataset.scaleBoost=step;
                if(inBounds(area)&&geometry(area))break;
                delete area.dataset.scaleBoost;
              }
            }
          }
        }
        let plan: LayoutPlan | undefined;
        if (g.semantic) {
          const content = sheet.querySelector<HTMLElement>(".area")!;
          const { rect, boxes, height } = pageGeometry(content);
          const archKind = content.querySelector<HTMLElement>("[data-archetype]")?.dataset.archetype;
          const grammar =
            archKind ??
            content.querySelector<HTMLElement>("[data-grammar]")?.dataset
              .grammar ??
            (content.querySelector(".pair:not(.asu-passages)")
              ? "table + chart"
              : (content.querySelector(".prose")?.className ??
                (content.querySelector(".hero,.lead")
                  ? "hero"
                  : content.querySelector("table")
                    ? "table"
                    : content.querySelector(".diagram")
                      ? "diagram"
                      : content.querySelector(".v4-poster")
                        ? "poster"
                        : decision.grammar)));
          if (grammar) {
            recentArchetypes.push(grammar);
            if (recentArchetypes.length > 4) recentArchetypes.shift();
          }
          const rows = Array.from(
            content.querySelectorAll(content.querySelector("figure[data-grid-series]")
              ? "table tr[data-row],.record[data-row]" : "[data-row]"),
            (el) => Number(el.getAttribute("data-row")!.split("-").pop()),
          );
          const to = last;
          const selected = g.blocks
            .slice(firstBlock, to + 1)
            .map((b) => choices.get(b)!);
          const diagram = content.querySelector(
            ".diagram,.chart,.viz,.relation-figure,.registry,.clusters,.field-matrix,.extent,.accounts,.sampling",
          );
          const mode = diagram
            ? content.querySelector(
                "table,.evidence,.brief,.path-label,.flow-set,.accounts,.sampling",
              )
              ? "paired"
              : "visual"
            : "text";
          const intent = selected.find((v) => v.mode === mode) ?? selected[0];
          plan = {
            sequence: sequencePlan,
            representation: {
              mode,
              reason:
                sequencePlan ||
                typePlan ||
                refs.length ||
                content.querySelector(".accounts,.sampling,.registry")
                  ? decision.rule
                  : (intent?.reason ?? decision.rule),
              references: refs,
            },
            rowRange: rows.length
              ? [rows[0], rows[rows.length - 1]]
              : undefined,
            groupId: g.semantic.id,
            locked: g.semantic.duplicate,
            provisional: g.semantic.provisional,
            boxes,
            sourceIds: g.semantic.nodes
              .slice(firstBlock, to + 1)
              .map((n) => n.id),
            decision: { ...decision, grammar, height, capacity: areaHeight },
          };
          if (s.autoDiagrams !== false && !plan.locked && !plan.provisional) {
            const proposals = selected.flatMap((choice) => choice?.proposals ?? []);
            if (proposals.length) {
              // Only a graphic at this exact source can witness an approval.
              // A failed visual trial can still leave its choices available.
              const index=proof?.figure??(firstBlock===to?firstBlock:undefined);
              const visible=index!==undefined&&content.querySelector("figure[data-auto]")?
                choices.get(g.blocks[index])?.reading?.units.find(u=>u.approved)?.fact.option?.key:undefined;
              plan.proposals=proposals.map(p=>({...p,applied:p.key===visible}));
            }
          }
          const sample =
            content.querySelector<HTMLElement>(
              ".v4-copy p,.v4-story p,.v4-notes p,.v4-cell p,.v4-cell li",
            ) ??
            content.querySelector<HTMLElement>("p,td,li,code,.hero,h2,h1") ??
            content;
          const style = doc.defaultView!.getComputedStyle(sample);
          const px = Number.parseFloat(style.fontSize);
          const textHeight = Number.parseFloat(style.lineHeight) || px * 1.45;
          const occupancy = measureOccupancy(content, !!frontier);
          if (frontier) {
            const reason = physicalFailure(frontier.intent, frontier.envelope, occupancy);
            if (reason) throw Error("Slide " + (pages.length + 1) + " failed final check · " + reason);
            frontier.sources = occupancy.sources ?? [];
          }
          plan.resolved = {
            ...(frontier ? { frontier } : {}),
            ...(recovery ? { recovery } : {}),
            stages: evidenceStages(g.blocks.slice(firstBlock,to+1), selected, content, plan.proposals?.length ?? 0),
            origin:
              g.headingSource?.start ?? g.semantic.nodes[0]?.source.start ?? 0,
            spans: sourceSpans(
              g,
              firstBlock,
              to,
              !!content.querySelector(".headline,.hero"),
            ),
            structure: grammar,
            occupancy,
            composition: proof,
            components: proof || content.querySelector(".v4-source") ? Array.from(content.querySelectorAll<HTMLElement>(".v4-copy>div,.v4-plot,.v4-data table,.v4-notes,.v4-aux,.v4-cell"),el=>{
              const r=el.getBoundingClientRect();
              return {role:el.className||el.tagName,box:[r.left-rect.left,r.top-rect.top,r.width,r.height].map(Math.round),size:parseFloat(doc.defaultView!.getComputedStyle(el.querySelector("td,p")??el).fontSize)};
            }):undefined,
            boxes,
            representation: plan.representation!,
            typography:
              typePlan?.role === "body" || typePlan?.role === "comparison"
                ? {
                    ...typePlan,
                    fontSize: px,
                    weight: Number(style.fontWeight) || typePlan.weight,
                    lineHeight: textHeight / px,
                    width: Math.round(sample.getBoundingClientRect().width),
                    lines: Math.max(
                      1,
                      Math.round(
                        sample.getBoundingClientRect().height / textHeight,
                      ),
                    ),
                  }
                : (typePlan ?? {
                    role: rows.length ? "comparison" : "body",
                    fontSize: px,
                    weight: Number(style.fontWeight) || 430,
                    lineHeight: textHeight / px,
                    width: Math.round(sample.getBoundingClientRect().width),
                    lines: Math.round(
                      sample.getBoundingClientRect().height / textHeight,
                    ),
                  }),
          };
          proof=undefined;
          frontier=undefined;
          // The original frontier is charged once. Each further page owns
          // only its own mandatory trials and actual final-class validation.
          if (recovery) recovery = {
            ...recovery, continuation: true, total: 0, optional: { considered: 0, measured: 0 },
            mandatory: { trials: 0, rejected: 0, final: 0 },
          };
          typePlan = undefined;
          decision = emptyDecision(policy);
          sequencePlan = undefined;
          refs = [];
        }
        const review=reader&&finalReview(pageIntent(Math.max(0,firstBlock),Math.min(original.blocks.length,last+1)),
          area,facetProofs,!!(policy.pref.pinned||policy.pref.alternate)||manualFigure(area),staticOutput);
        if(reader&&review?.status==="pass"&&pairedSources.size){
          for(const f of Array.from(area.querySelectorAll<HTMLElement>('figure[data-recipe="before-after-two-up"]'))){
            const pair=pairedSources.get(f.dataset.figure??"");
            if(!pair)continue;
            reader.ledger.series(pair,"chosen");
            for(const proof of pair)reader.ledger.visible(proof);
          }
        }
        const trace:SelectionTrace[]=reader?.report(firstBlock,last,sheet,gridProofs)??[];
        if (tracing) {
          for (const [key,record] of traces) {
            const present=Array.from(sheet.querySelectorAll<HTMLElement>("figure[data-figure]")).find(f=>f.dataset.figure===key);
            if(!present&&(record.block<firstBlock||record.block>last||record.layout!=="pending"))continue;
            const paired=!!present&&Array.from(sheet.querySelectorAll("table")).some(t=>t.getAttribute("data-figure")===key||t.closest("[data-figure]")?.getAttribute("data-figure")===key);
            record.layout=present?(paired?"paired":"separate"):"source";
            const recipe=present?.dataset.recipe;
            const verified=!!recipe&&recipe===record.recipeCheck?.id&&record.recipeCheck.status==="complete"&&
              review?.status==="pass"&&!review.reasons.some(code=>code.startsWith("recipe:"));
            record.verified=present?(review?.status==="violation"||review?.status==="protected"?"pending":
              present.dataset.variant==="small-multiples"||verified?"marks":"existing"):"source";
            trace.push({...record,recipe:verified?recipe:undefined,focus:record.verified==="marks"?record.focus:undefined});
          }
        }
        if (common) mast?.apply(sheet,area,g,finalFrame.hero);
        const page: Page = {
          ...(trace.length?{selectionTrace:trace}:{}),
          ...(review?{slideReview:review}:{}),
          allocation52:pages.length===startPage?ledger52:undefined,
          direction52:(editorial&&review?tableTrack(original,review.first,review.end,area):undefined)??
            (variant(s)==="E"&&kind==="body"?footprint(area,!!reader,editorial?review:undefined):undefined),
          plan,
          key: "",
          chapter,
          html: sheet.outerHTML,
          group,
          title: context,
          kind,
        };
        if (plan)
          captureIdentity(page, sheet.querySelector<HTMLElement>(".area")!);
        if(hasClips&&!inserting){
          for(let index=firstBlock;index<=last;index++){
            const item=g.blocks[index];
            if(item?.clips&&!item.onlyClip)companions.set(index,pages.length);
          }
        }
        for(const index of listSlices.keys())if(index<=last)listSlices.delete(index);
        copies?.commit(area,pages.length);
        if(editorial&&review){
          if(anchors.length)paintedOptics.set(page,measureFocusAt(area,anchors,review.first,review.end));
          paintedFocus.set(page,focusLoss(pageIntent(review.first,review.end),area));
          paintedProse.set(page,proseCost(area));
        }
        pages.push(page);
        firstBlock = Math.max(0, activeBlock);
        if (sheet.className !== trialFrame.classes)
          sheet.className = trialFrame.classes;
        if (kind !== "body") sheet.setAttribute("data-kind", "body");
        if (finalFrame.art && finalFrame.backdrop !== trialFrame.backdrop)
          sheet.setAttribute("data-backdrop", trialFrame.backdrop);
        if (reserve) {
          if(common)area.style.bottom="calc(var(--asu-bottom) + "+reserve+"px)";
          else area.style.height=areaHeight+"px";
        }
        if (kind === "cover" || kind === "divider") chapter++;
      }
      function flush(includingCurrent = false) {
        if (held)
          commit(
            held,
            "body",
            includingCurrent ? through : Math.max(firstBlock, activeBlock - 1),
          );
        held = "";
      }
      // Move trailing headings with the block they introduce. Compare parsed
      // siblings because HTML entities can change length on serialization.
      function carryHeading() {
        if (!held) return;
        const body = fragment(doc, held);
        let tail = "";
        let moved = 0;
        while (body.lastElementChild?.matches("h1,h2,h3,h4,h5,h6,.headline")) {
          const last = body.lastElementChild;
          if (!last.classList.contains("headline")) moved++;
          tail = last.outerHTML + tail;
          last.remove();
        }
        if (
          tail &&
          trial(tail + pending) &&
          (!body.children.length || trial(body.innerHTML))
        ) {
          const start = Math.max(firstBlock, activeBlock - moved);
          if (body.children.length)
            commit(body.innerHTML, "body", Math.max(firstBlock, start - 1));
          firstBlock = start;
          held = "";
          pending = tail + pending;
          return;
        }
        flush();
      }
      // A pathological paragraph may contain nested formatting. Clone DOM ranges at
      // grapheme boundaries. Markup on both sides remains balanced, even inside links.
      function split(html: string, kind: FrameKind = "body") {
        if (recovery) recovery.split = true;
        const container = fragment(doc, html);
        const walker = doc.createTreeWalker(
          container,
          NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
        );
        const points: [Node, number][] = [[container, 0]];
        const segmenter = new Intl.Segmenter("ko", { granularity: "grapheme" });
        let node: Node | null;
        while ((node = walker.nextNode())) {
          if (node.nodeType === 3) {
            for (const seg of segmenter.segment(node.nodeValue ?? ""))
              points.push([node, seg.index + seg.segment.length]);
          } else if (
            ["IMG", "BR", "HR"].includes(node.nodeName) &&
            node.parentNode
          ) {
            points.push([
              node.parentNode,
              Array.from<Node>(node.parentNode.childNodes).indexOf(node) + 1,
            ]);
          }
        }
        if (points.length < 2)
          throw new Error(
            "An indivisible object exceeds the slide. Check the embedded source.",
          );
        const breaks=calloutBreaks(container,points);
        points[points.length - 1] = [container, container.childNodes.length];
        let cursor = 0;
        while (cursor < points.length - 1) {
          const slice = (length: number) => {
            const range = doc.createRange();
            range.setStart(...points[cursor]);
            range.setEnd(...points[cursor + length]);
            // Expand through the common ancestor so a continuation retains pre, code,
            // blockquote, emphasis, and nested list formatting.
            const target = makeElement(doc, "div");
            let part: Node = range.cloneContents();
            let ancestor: Node | null = range.commonAncestorContainer;
            if (ancestor.nodeType === 3) ancestor = ancestor.parentNode;
            while (ancestor && ancestor !== container) {
              const parent = ancestor.cloneNode(false);
              parent.appendChild(part);
              part = parent;
              ancestor = ancestor.parentNode;
            }
            target.appendChild(part);
            if(breaks&&cursor){
              const box=target.querySelector(".asu-callout");
              if(box&&!box.querySelector(".asu-callout-title")){
                box.classList.add("asu-continued");
                if(!breaks.has(cursor)&&points[cursor][0].parentElement?.closest("li"))
                  box.querySelector("li")?.classList.add("asu-carry");
              }
            }
            return target.innerHTML;
          };
          let length = prefix(
            Math.min(10000, points.length - 1 - cursor),
            (n) => trial(slice(n)),
          );
          if (length < 1)
            throw new Error(
              "An indivisible element does not fit on slide " +
                (pages.length + 1),
            );
          if(breaks&&cursor+length<points.length-1){
            for(let at=cursor+length;at>cursor;at--){
              if(breaks.has(at)&&trial(slice(at-cursor))){length=at-cursor;break;}
            }
          }
          commit(slice(length), kind);
          cursor += length;
        }
      }
      const opening =
        group === 0 && /^<h1>/.test(g.heading) && !g.semantic?.provisional;
      function measureFocus(
        html: string,
        role: TypographyPlan["role"],
        heading: string,
        suffix = "",
      ) {
        if (common) {
          const fit=fitDisplay(html,role,d,s,markup=>{
            if(!trial(heading+markup+suffix))return;
            return area.querySelector<HTMLElement>("[data-modular-display]")??undefined;
          },heading?common.scale.size(3):0);
          if(!fit)return;
          typePlan=fit.plan;
          decision.considered=decision.measured=fit.measured;
          decision.rule="비례 활자 실측 · "+role+" · "+fit.plan.fontSize+"px";
          return heading+fit.markup+suffix;
        }
        const proposals = focalPlans(html, role, d, s);
        if(role==="title"&&proposals.length&&variant(s)!=="A"&&variant(s)!=="B"){
          const {best,measured}=refineTitle(proposals,p=>{
            const panel=heading+focalMarkup(html,p)+suffix;
            if(!trial(panel))return 0;
            const el=area.querySelector<HTMLElement>("[data-focal]")!;
            return titleLines(el,p);
          });
          if(best){
            typePlan=best;decision.considered=decision.measured=measured;
            decision.rule="제목 실측 "+best.fontSize+"px";
            return heading+focalMarkup(html,best)+suffix;
          }
          return;
        }
        for (const [n, proposal] of proposals.entries()) {
          const markup = heading + focalMarkup(html, proposal) + suffix;
          if (!trial(markup)) continue;
          const display = area.querySelector<HTMLElement>("[data-focal]")!;
          const text = display.firstElementChild ?? display;
          const lines = Math.max(
            1,
            Math.round(
              text.getBoundingClientRect().height /
                (proposal.lineHeight * proposal.fontSize),
            ),
          );
          if (lines > (role === "title" ? 4 : 5)) continue;
          typePlan = { ...proposal, lines };
          decision.rule =
            (role === "title"
              ? "제목 길이와 표시 폭"
              : "독립된 " +
                {
                  question: "질문",
                  number: "수치",
                  conclusion: "결론",
                  statement: "문장",
                  comparison: "비교",
                  body: "본문",
                  note: "주석",
                }[role]) +
            " · " +
            proposal.fontSize +
            "px · " +
            lines +
            "줄";
          decision.considered = proposals.length;
          decision.measured = n + 1;
          return markup;
        }
      }
      function focus(
        html: string,
        role: TypographyPlan["role"],
        heading: string,
        suffix = "",
      ) {
        const markup = measureFocus(html, role, heading, suffix);
        if (!markup) return false;
        commit(
          markup,
          role === "title"
            ? g.cover || opening
              ? "cover"
              : "divider"
            : "body",
        );
        pending = "";
        return true;
      }
      if(g.headingClips?.length){
        for(const clip of g.headingClips){
          const panel=videoPanel(clip,escape);
          if(pending&&!trial(pending+panel)){split(pending);pending="";}
          commit(pending+panel,"overview",-1);
          pending="";
        }
        if(!g.blocks.length)continue;
      }
      if (!g.blocks.length && g.heading) {
        // Lower-level organizational labels are wayfinding, even when a
        // Markdown divider leaves them on their own. Preserve every word.
        if(common&&!g.cover&&!opening&&/^<h[2-6]\b/u.test(g.heading)&&
           !/(?:[?!。？！]$)/u.test(g.name)&&
           !/data-(?:font|size)-lock|font-size\s*:|contenteditable|<(?:img|math|code)\b/iu.test(g.heading)){
          let placed=false;
          for(const k of [6,5,4,3]){
            const size=common.scale.size(k);
            if(size>common.scale.base*4)continue;
            const section='<div data-section-label="" style="--section-size:'+size+'px">'+g.heading+'</div>';
            if(!trial(section))continue;
            commit(section,"divider");placed=true;break;
          }
          if(placed)continue;
        }
        if (canSize && focus(g.heading, "title", "")) continue;
        const hero = '<div class="hero">' + g.heading + "</div>";
        if (trial(hero)) commit(hero, g.cover ? "cover" : "divider");
        else if (trial(g.heading)) commit(g.heading);
        else split(g.heading);
        continue;
      }
      // The opening H1 stands at the document boundary even at dense settings.
      // Consume only its heading. All authored body blocks keep their offsets.
      if(editorial&&opening&&canSize&&!g.headingClips&&!g.headingMedia?.length&&pending){
        if(!focus(g.heading,"title","")){
          const hero='<div class="hero">'+g.heading+'</div>';
          if(trial(hero))commit(hero,"cover",-1);
          else if(trial(pending))commit(pending,"cover",-1);
          else split(pending,"cover");
          pending="";
        }
      }
      const subtitle = g.blocks[0];
      // A real source boundary takes precedence over the generic single-line
      // editorial treatment. Never promote an orphan left by pagination.
      if(common && allowPoster && !pending && s.tier3BodyPolishing && subtitle?.kind==="flow" &&
        !subtitle.restricted && !subtitle.superseded && !subtitle.media?.length && !subtitle.clips?.length &&
        !hasApproval(subtitle) && !choices.get(subtitle)?.spec && !lockedReading(subtitle).fixed && !lockedReading(subtitle).quoted &&
        isParagraph(subtitle.html)) {
        const role=displayRole(plain(subtitle.html));
        if(role){
          activeBlock=through=0;
          if(focus(subtitle.html,role,""))continue;
        }
      }
      const subPlain = subtitle?.kind === "flow" ? plain(subtitle.html) : "";
      const subSentences = subPlain
        .split(/(?:[.!?。？！])(?:\s+|$)/u)
        .filter((part) => part.trim().length > 0).length;
      if (
        canSize &&
        pending && !g.headingClips && g.blocks.length === 1 &&
        /^<h1>/.test(g.heading) &&
        subtitle?.kind === "flow" && !subtitle.clips && !subtitle.superseded &&
        isParagraph(subtitle.html) &&
        !choices.get(subtitle)?.spec &&
        subPlain.length <= (unified ? 72 : 100) &&
        (!unified || subSentences <= 1) &&
        !/[?？]$/.test(subPlain)
      ) {
        activeBlock = through = 0;
        if (
          focus(
            g.heading,
            "title",
            "",
            '<div class="v4-sub">' + subtitle.html + "</div>",
          )
        )
          continue;
      }
      // Keep H1 cover slides pure and monumental whenever the opening body is a
      // full paragraph/blockquote rather than a concise 1-line metadata subtitle.
      if (
        canSize &&
        pending && opening && !g.headingClips &&
        (g.blocks.length > 1 || (unified && g.blocks.length === 1)) &&
        (policy.pref.density ?? s.density) !== "dense"
      ) {
        focus(g.heading, "title", "");
      }
      if (pending && !trial(pending)) {
        split(g.heading);
        pending = "";
      }
      // Consume only measured slices. Each iteration advances a source cursor,
      // hands an oversized atom to split(), or releases the pending header.
      function sequence(
        total: number,
        make: (from: number, n: number) => string,
        limit: number,
        kind: FrameKind,
        atom: (i: number) => string,
        keep = false,
        listOffset?:number,
        columns?:number[],
      ) {
        if (recovery) recovery.split = true;
        let at = 0;
        carryHeading();
        while (at < total) {
          const remaining = total - at;
          const cap = Math.min(limit, remaining);
          const fits = (n: number) => trial(pending + make(at, n));
          // Card height is not monotone in item count. A third column can
          // make six items shorter than five. Search this small set directly.
          let n = keep ? cap : prefix(cap, fits);
          if (keep) {
            while (n && !fits(n)) n--;
            if (n && remaining > n && remaining <= 2 * limit) {
              for (let k = Math.ceil(remaining / 2); k < n; k++) {
                if (fits(k) && trial(make(at + k, remaining - k))) {
                  n = k;
                  break;
                }
              }
            }
          }
          if (
            (keep || kind === "dense") &&
            n > 2 &&
            remaining === n + 1 &&
            fits(n - 1) &&
            trial(make(at + n - 1, 2))
          )
            n--;
          if (!n) {
            const first = atom(at);
            if(listOffset!==undefined)listRange(at+listOffset,1,columns);
            if (trial(pending + first)) commit(pending + first, kind);
            else split(pending + first, kind);
            pending = "";
            at++;
            continue;
          }
          const html = pending + make(at, n);
          if(listOffset!==undefined)listRange(at+listOffset,n,columns);
          pending = "";
          at += n;
          if (keep && at === total) held = html;
          else commit(html, kind);
        }
      }
      function overview(labels: string[]) {
        return (
          '<div class="schema-map" data-grammar="overview">' +
          labels.map((v) => "<div>" + v + "</div>").join("") +
          "</div>"
        );
      }
      function list(b: Extract<Block, { kind: "list" }>, fallback = false, nextAfter?: Block): boolean | void {
        const trailingNote =
          unified &&
          !fallback &&
          nextAfter?.kind === "flow" &&
          !nextAfter.media?.length &&
          !nextAfter.clips?.length &&
          !/^<h[1-6]\b|<(?:table|pre|img|video)\b/i.test(nextAfter.html) &&
          plain(nextAfter.html).length > 0 &&
          plain(nextAfter.html).length <= 360
            ? nextAfter.html
            : undefined;
        if (
          !fallback && modern &&
          b.branches &&
          b.start === null &&
          density !== "sparse" &&
          !held &&
          !policy.pref.alternate &&
          !policy.pref.pinned &&
          s.tier2Layouts
        ) {
          const proof = links[group][activeBlock];
          const candidates = registers(
            b.branches,
            policy.pref.hideAuto ? {} : proof,
          );
          let winner: { html: string; score: number; cols: number } | undefined;
          for (const c of candidates) {
            decision.considered++;
            decision.measured++;
            const html = pending + c.html;
            if (!trial(html)) continue;
            const m = measure(area, "lanes", c.prior);
            if (typeof m !== "string" && (!winner || m.score > winner.score))
              winner = { html, score: m.score, cols: c.cols };
            else if (typeof m === "string") decision.rejected.push(m);
          }
          if (winner) {
            refs = policy.pref.hideAuto
              ? []
              : [...new Set(proof.subtotals?.map((s) => s.ref))];
            decision.rule =
              "상위 그룹별 " +
              b.branches.map((l) => l.children.length).join("·") +
              "개 · " +
              winner.cols +
              "열 가변 행" +
              (refs.length ? " · 하위 금액과 기관별 편성액 일치" : "");
            commit(winner.html);
            pending = "";
            return;
          }
        }
        if (
          !fallback && modern &&
          density !== "sparse" &&
          !held &&
          !b.branches &&
          b.start === null &&
          !policy.pref.alternate &&
          s.tier2Layouts
        ) {
          const fields = alignedFields(b.items, escape);
          if (fields && trial(pending + fields.html)) {
            decision.rule = fields.rule;
            decision.considered = decision.measured = 1;
            commit(pending + fields.html);
            pending = "";
            return;
          }
        }
        if (
          unified &&
          !fallback &&
          modern &&
          !b.branches &&
          !policy.pref.alternate &&
          s.tier2Layouts &&
          b.items.length >= 2 &&
          b.items.length <= 7
        ) {
          const avoid =
            recentArchetypes.length >= 2 &&
            recentArchetypes[recentArchetypes.length - 1] ===
              recentArchetypes[recentArchetypes.length - 2]
              ? [recentArchetypes[recentArchetypes.length - 1]]
              : [];
          const ir = classifyListIR(b.items, b.start !== null, g.name, avoid);
          if (ir) {
            const rendered = renderListArchetype(ir);
            if (trailingNote) {
              const bundled =
                '<div class="asu-cluster-wrap">' +
                rendered +
                '<aside class="asu-cluster-note" data-role="quote">' +
                trailingNote +
                "</aside></div>";
              if (trial(held + pending + bundled)) {
                decision.rule = ir.reason + " + 후속 주석 결합";
                decision.considered = decision.measured = 1;
                through = activeBlock + 1;
                commit(held + pending + bundled);
                held = pending = "";
                return true;
              }
            }
            if (trial(held + pending + rendered)) {
              decision.rule = ir.reason;
              decision.considered = decision.measured = 1;
              commit(held + pending + rendered);
              held = pending = "";
              return false;
            }
          }
        }
        // All continuation slices clone this wrapper, while the visible
        // marker belongs to the first fragment only.
        const longItem = (i: number) => {
          if (b.start === null) return '<div class="long-item">• ' + b.items[i] + '</div>';
          const n = b.start + i;
          return '<div class="long-item" data-list-piece="' + activeBlock +
            '" data-index="' + n + '"><span data-list-ordinal="' + n + '">' +
            n + '.</span> ' + b.items[i] + '</div>';
        };
        const cards = (at: number, n: number, shape?: LayoutNode) => {
          const part = b.items.slice(at, at + n);
          const weights = part.map((v) => Math.max(1, width(v) / d.base));
          const flat = !s.tier2Layouts || n === 1;
          const labeled = modern
            ? part.every(isLabeled)
            : part.every((v) => /^<strong>/.test(v));
          const entries = shape
            ? shape.grammar === "matrix" || shape.grammar === "stack"
            : !flat &&
              (weights.some((w) => w > 100) ||
                (labeled && Math.max(...weights) > 58));
          const columns =
            entries && n >= 4 && n % 2 === 0 && Math.max(...weights) < 106;
          const spec = shape
            ? shape.spans
            : entries
              ? part.map(() => (columns ? 6 : 12))
              : flat
                ? part.map(() => 12)
                : spans(n, weights, !common && d.h);
          const ordered = b.start !== null;
          const brief = !flat && n <= 5 && weights.every((w) => w < 44);
          const mode = flat
            ? "flat"
            : entries
              ? "entries" +
                (ordered ? " ordered" : "") +
                (labeled ? " labeled" : "")
              : (brief ? "brief " : "") + (ordered ? "steps" : "");
          const tiles =
            '<div class="tiles ' +
            mode +
            '" role="list"' +
            (shape ? ' data-grammar="' + shape.grammar + '"' : "") +
            ">" +
            part
              .map((item, i) => {
                const strong =
                  (!reader || unified) && !(
                    modern &&
                    part.some((v) =>
                      /(?:[?？]|까|미정|가능성|가설|예시|않는다)[.。\s]*$/.test(
                        plain(v),
                      ),
                    )
                  ) &&
                  !flat &&
                  !entries &&
                  !ordered &&
                  i === weights.indexOf(Math.max(...weights)) &&
                  n <= 5;
                const label =
                  flat && !ordered
                    ? "•"
                    : String((b.start ?? 1) + at + i).padStart(2, "0");
                return (
                  '<div role="listitem" tabindex="0" class="item' +
                  (strong ? " key" : "") +
                  '" data-index="' +
                  label +
                  '" style="--span:' +
                  spec[i] +
                  '">' +
                  (flat || entries
                    ? item
                    : '<div class="item-copy">' + item + "</div>") +
                  "</div>"
                );
              })
              .join("") +
            "</div>";
          return tiles;
        };
        if (!fallback && modern && s.tier2Layouts && b.items.length > 1) {
          const weights = b.items.map((item) =>
            Math.max(1, width(item) / d.base),
          );
          const mean = weights.reduce((a, b) => a + b, 0) / weights.length;
          const max =
            mean > Math.min((d.width * 1.2) / d.base, 66)
              ? 4
              : budgetFor(b, policy);
          const boundary = partition(
            weights,
            density === "dense" ? 510 : density === "sparse" ? 118 : 290,
            max,
            b.start !== null,
          );
          // Project the source ordinal once for every grouped display path.
          // Keep the bare owner name available for cross-block comparisons.
          const branches = b.branches?.map((br) => br.ordinal === undefined ? br : {
            ...br,
            title: '<span data-list-ordinal="' + br.ordinal + '">' +
              br.ordinal + '. </span>' + br.title,
          });
          if (branches && branches.length <= 4) {
            const raw = branches.map((br) =>
              Math.max(1, Math.sqrt(br.children.length)),
            );
            const matrix =
              '<div class="clusters" data-grammar="nested" style="grid-template-columns:' +
              raw.map((n) => n.toFixed(2) + "fr").join(" ") +
              '">' +
              branches
                .map(
                  (br, idx) =>
                    '<article class="cluster" tabindex="0" data-role="card" data-index="' +
                    String(idx + 1).padStart(2, "0") +
                    '"><header>' +
                    br.title +
                    "</header><ul>" +
                    br.children.map((c) => "<li>" + c + "</li>").join("") +
                    "</ul></article>",
                )
                .join("") +
              "</div>";
            if (density !== "sparse" && trailingNote) {
              const bundled =
                '<div class="asu-cluster-wrap">' +
                matrix +
                '<aside class="asu-cluster-note" data-role="quote">' +
                trailingNote +
                "</aside></div>";
              if (trial(held + pending + bundled)) {
                through = activeBlock + 1;
                decision.rule = "중첩 목록 클러스터 + 후속 주석 결합";
                commit(held + pending + bundled);
                held = pending = "";
                return true;
              }
            }
            if (density !== "sparse" && trial(held + pending + matrix)) {
              commit(held + pending + matrix);
              held = pending = "";
              return false;
            }
            carryHeading();
            const intro = overview(branches.map((br) => br.title));
            if (!editorial && trial(pending + intro)) {
              commit(pending + intro, "overview");
              pending = "";
            }
            for (const br of branches) {
              const heading =
                '<div class="cluster-title">' + br.title + "</div>";
              if (!br.children.length) {
                split(pending + heading);
                pending = "";
                continue;
              }
              sequence(
                br.children.length,
                (at, n) =>
                  (!editorial||at===0?heading:"") +
                  '<div class="branch-list" data-grammar="nested-detail">' +
                  br.children
                    .slice(at, at + n)
                    .map((v) => "<div>" + v + "</div>")
                    .join("") +
                  "</div>",
                max,
                "body",
                (i) => (!editorial||i===0?heading:"") + "<div>" + br.children[i] + "</div>",
              );
            }
            return;
          }
          if(!unified&&editorial&&canSize&&!policy.pref.hideAuto&&!g.semantic?.provisional&&density!=="sparse"){
            const whole=listOverview(b);
            if(whole&&trial(held+pending+whole)){
              decision.rule="목록 전체 · 원문 순서와 항목별 설명 유지";
              decision.considered=decision.measured=1;
              held+=pending+whole;
              pending="";
              return;
            }
          }
          if (
            !editorial && !branches &&
            b.items.length > max &&
            (b.node?.role === "comparison" || b.node?.role === "definition")
          ) {
            const names = b.items.map((i) => plain(i).split(/[:：]/)[0]);
            if (
              names.every((n) => n.length <= 32) &&
              b.items.some((i) => plain(i).includes(":"))
            ) {
              const intro = overview(names.map(escape));
              carryHeading();
              if (trial(pending + intro)) {
                commit(pending + intro, "overview");
                pending = "";
              }
            }
          }
          let at = 0;
          while (at < b.items.length) {
            const n = boundary[at];
            const part = b.items.slice(at, at + n);
            const ranked = rankLayouts(
              part,
              spans(n, weights.slice(at, at + n), !common && d.h),
              b.start !== null,
              policy,
              d,
              areaHeight,
            );
            const attempt = () => {
              decision = emptyDecision(policy);
              decision.considered = ranked.considered;
              if (ranked.filtered)
                decision.rejected.push("Pretext 공간 부족 " + ranked.filtered);
              for (const option of ranked.options) {
                const candidate = cards(at, n, option);
                decision.measured++;
                if (trial(held + pending + candidate)) return candidate;
                decision.rejected.push(
                  option.grammar + " " + option.spans.join("/") + " 실측 초과",
                );
              }
              return "";
            };
            let result = attempt();
            if (!result && held) {
              carryHeading();
              result = attempt();
            }
            if (result) {
              listRange(at,n);
              held += pending + result;
              pending = "";
              if (at + n < b.items.length) flush(true);
            } else {
              const first = at;
              sequence(
                n,
                (i, count) => cards(i + first, count),
                max,
                "body",
                (i) => longItem(first + i),
                true,first,
              );
              if (at + n < b.items.length) flush(true);
            }
            at += n;
          }
          return;
        }
        const limit = !s.tier2Layouts
          ? 22
          : b.items.length >= 6 &&
              !b.items.every((v) => v.startsWith("<strong>")) &&
              b.items.reduce((sum, v) => sum + width(v), 0) / b.items.length >
                Math.min(d.width * 1.2, d.base * 66)
            ? 4
            : 12;
        if (
          b.items.length <= Math.min(12, limit) &&
          trial(held + pending + cards(0, b.items.length))
        ) {
          const content = cards(0, b.items.length);
          const feature = content.replace(
            "tiles entries",
            "tiles entries feature",
          );
          held +=
            pending +
            (!recovery && (!reader||canSize&&!policy.pref.hideAuto) && content !== feature && trial(held + pending + feature)
              ? feature
              : content);
          pending = "";
          return;
        }
        sequence(
          b.items.length,
          cards,
          limit,
          "body",
          longItem,
          true,0,
        );
      }
      async function table(
        b: Extract<Block, { kind: "table" }>,
        id: string,
        after?: Block,
        leadList?: Extract<Block, { kind: "list" }>,
        fallback = false,
      ) {
        const count = b.head.length;
        // Column widths are pinned for EVERY continuation of a given panel.
        const cap = Math.max(2, Math.floor(d.width / (d.base * 4.6)));
        const widths = b.head.map((v, i) => {
          let w = width(v);
          for (const row of b.rows) w = Math.max(w, width(row[i] ?? ""));
          return Math.min(
            d.width * 0.45,
            Math.max(d.base * 3, w + 1.4 * d.base),
          );
        });
        const panels: number[][] = [];
        for (let i = 0; i < count; ) {
          const cols: number[] = i ? [0] : [];
          while (cols.length < cap && i < count) cols.push(i++);
          panels.push(cols);
        }
        const prepared =
          !preserve(b) &&
          (!modern || choices.get(b)?.mode === "paired") &&
          !policy.pref.hideAuto &&
          s.autoChart !== false &&
          (modern ||
            !b.rows.some((r) => /(?:백만원|톤)$/.test(plain(r[1] ?? ""))))
            ? await prepareCharts(
                b,
                id,
                book,
                g.heading,
                pages.length,
                policy.pref.density ?? s.density ?? "adaptive",
                !modern,
                modern && s.layoutEngine !== "blocks" ? s.semanticSelection : undefined,
                reader?chartQuestion(original,original.blocks.indexOf(b)):undefined,
              )
            : undefined;
        registerSeries(id,prepared);
        let graph = prepared?.candidates.length
          ? prepared.certified.length>1&&prepared.certified.length===prepared.candidates.length
            ? panelHtml(prepared.candidates).replace('class="viz-grid"','class="viz-grid complete-grid"')
            : panelHtml(prepared.candidates)
          : "";
        if (prepared?.why.length) decision.rule = prepared.why.join(" · ");
        const canJoin =
          modern &&
          density !== "sparse" &&
          !!graph &&
          !policy.pref.alternate &&
          !!held &&
          !/<(?:table|pre|blockquote|figure)|class="tiles/.test(held) &&
          plain(held).length < 290;
        const totalRule =
          modern && !preserve(b) && s.tier3BodyPolishing && !policy.pref.alternate
            ? totalBand(b, plain)
            : "";
        if ((graph && !canJoin) || (!modern && panels.length > 1))
          carryHeading();
        for (let panel = 0; panel < panels.length; panel++) {
          const cols = panels[panel];
          const sum = cols.reduce((a, i) => a + widths[i], 0);
          // A column is numeric only when every body row is a witnessed
          // quantity. For partial columns retain the existing cell alignment.
          const approved = new Set(prepared?.certified.flatMap(p=>
            (p.coordinates??[]).map(cell=>cell.row+":"+cell.column)));
          const measures = new Set(cols.filter(i=>approved.size&&b.rows.length&&
            b.rows.every((_,r)=>approved.has((r+1)+":"+i))));
          const markup = (at: number, n: number, annotate=false) => {
            const head = cols
              .map((i) => '<th scope="col"'+(annotate&&measures.has(i)?' data-quantity=""':'')+'>' + b.head[i] + "</th>")
              .join("");
            const col = cols
              .map(
                (i) =>
                  '<col style="width:' +
                  100 * (0.45 / cols.length + (0.55 * widths[i]) / sum) +
                  '%">',
              )
              .join("");
            const rows = b.rows
              .slice(at, at + n)
              .map(
                (r, k) =>
                  '<tr tabindex="0" data-row="' +
                  id +
                  "-" +
                  (k + at) +
                  '">' +
                  cols
                    .map(
                      (i) =>
                        "<td" + (annotate&&measures.has(i)?' data-quantity=""':'') +
                        (/^[\d%+,. -]+$/.test(plain(r[i] ?? ""))
                          ? ' class="num"'
                          : "") +
                        ">" +
                        (r[i] ?? "") +
                        "</td>",
                    )
                    .join("") +
                  "</tr>",
              )
              .join("");
            return (
              "<table" +
              (prepared?.tag ?? "") +
              ' data-panel="' +
              panel +
              '"><colgroup>' +
              col +
              "</colgroup><thead><tr>" +
              head +
              "</tr></thead><tbody>" +
              rows +
              "</tbody></table>"
            );
          };
          // Measure the composite before consuming the table, list, or adjacent diagram.
          // Empty/rejected candidates must never advance edit ordinals.
          if (
            !fallback && modern &&
            density !== "sparse" &&
            !policy.pref.alternate &&
            panels.length === 1 &&
            b.rows.length <= 18 &&
            !held &&
            !panel
          ) {
            const figs = prepared?.board?.candidates ?? prepared?.candidates ?? [];
            const ref = prepared?.entry;
            const tab = markup(0, b.rows.length);
            const adjacent =
              after?.kind === "code" &&
              ["mermaid", "pele"].includes(after.lang);
            const items =
              leadList ?? (after?.kind === "list" ? after : undefined);
            const cards =
              items &&
              !items.media?.length &&
              !items.branches &&
              items.items.length >= 2 &&
              items.items.length <= 12
                ? '<div class="atlas-cards" style="--ac:' +
                  (items.items.length > 6 ? 3 : 2) +
                  '">' +
                  items.items
                    .map(
                      (z, j) =>
                        '<div class="item">' +
                        (items.start == null ? "" : items.start + j + ". ") +
                        z +
                        "</div>",
                    )
                    .join("") +
                  "</div>"
                : "";
            let diagram = "";
            const preview = book.trial();
            if (adjacent && after.kind === "code") {
              const next = await preview.add(
                { family: "mermaid", code: after.text, labels: [] },
                g.heading,
                after.text,
                pages.length,
              );
              try {
                const pics = next.hidden
                  ? []
                  : diagrams(
                      next.source,
                      id + "z",
                      d.font,
                      d.base,
                      875,
                      figs.length ? 423 : 780,
                    );
                if (pics[0]?.readable)
                  diagram = pics[0].html.replace(
                    "<figure ",
                    '<figure data-figure="' + next.key + '" ',
                  );
              } catch {
                diagram = "";
              }
            }
            if (
              (cards || diagram || figs.length >= 2) &&
              (!leadList || cards) &&
              (figs.length || diagram || cards)
            ) {
              const stack = (parts: string[]) =>
                '<div class="atlas-stack">' + parts.join("") + "</div>";
              const candidates: {
                html: string;
                use: number;
                score: number;
                why: string;
              }[] = [];
              const max = Math.min(figs.length, diagram ? 1 : 3);
              const intact = canSize && !g.semantic?.provisional && !diagram && !cards && max >= 2 && max === figs.length &&
                prepared?.certified.length === max && prepared.certified.every(l=>l.marks) &&
                !Object.keys(ref?.visual?.patch ?? {}).length &&
                figs.every(z=>z.includes('data-grid-series=')&&z.includes('class="chart"'));
              const completeTable = intact ? markup(0,b.rows.length,true) : tab;
              let attempted = 0;
              for (let use = max; use >= (intact ? max : Math.max(0, max - 1)); use--) {
                if (!use && figs.length) continue;
                const charts = figs.slice(0, use),
                  matched = charts.every((z) =>
                    z.includes('class="chart viz"'),
                  );
                const side = [
                  ...(leadList ? [cards, tab] : [tab, cards]),
                ].filter(Boolean);
                if (use === 3 && matched) side.push(charts.pop()!);
                const other = [...charts, diagram].filter(Boolean);
                if (!other.length && cards) {
                  side.splice(0, side.length, leadList ? cards : tab);
                  other.push(leadList ? tab : cards);
                }
                if (!other.length) continue;
                const partitions = [0.5, 0.46, 0.55, 0.41].map(ratio=>({ratio,scale:0}));
                if(intact)for(const scale of [1.32,1.16,1,.88])partitions.push({ratio:.5,scale});
                for (const {ratio,scale} of partitions) {
                  attempted++;
                  const html = scale ?
                    pending +
                    '<article class="atlas-board full-register" data-grammar="evidence-board" style="--series-count:' +
                    use + ';--register-scale:' + scale + '">' + stack([completeTable]) + stack(charts) + '</article>' :
                    pending +
                    '<article class="atlas-board" data-grammar="evidence-board" style="--cols:minmax(0,' +
                    ratio +
                    "fr) minmax(0," +
                    (1 - ratio) +
                    'fr)">' +
                    stack(side) +
                    stack(other) +
                    "</article>";
                  if (!trial(html)) continue;
                  if(reader&&!manualFigure(area)&&area.querySelector("figure.chart")&&
                     assessSlide(reader.intent(firstBlock,Math.min(original.blocks.length,activeBlock+1)),area,facetProofs,staticOutput).status==="violation")continue;
                  const stacks = Array.from(
                    area.querySelectorAll<HTMLElement>(".atlas-stack"),
                  );
                  const graphs = Array.from(
                    area.querySelectorAll<SVGSVGElement>(".atlas-board svg"),
                  );
                  if (
                    stacks.some(
                      (s) =>
                        s.scrollHeight > s.clientHeight + 1 ||
                        s.scrollWidth > s.clientWidth + 1,
                    ) ||
                    graphs.some((s) => {
                      const r = s.getBoundingClientRect(),
                        vb = s.viewBox.baseVal;
                      const min = s.closest(".viz")
                        ? Math.max(15.5, d.base * 0.51)
                        : Math.max(17, d.base * 0.61);
                      return (
                        r.height < 190 ||
                        Math.min(r.width / vb.width, r.height / vb.height) *
                          (s.closest(".viz") ? 19 : d.base * 0.85) <
                          min - 0.5
                      );
                    })
                  )
                    continue;
                  const occupied = measure(area, "panel");
                  if (typeof occupied === "string") {
                    decision.rejected.push("조합 · " + occupied);
                    continue;
                  }
                  const score =
                    use * 155 +
                    occupied.score -
                    Math.round(Math.abs(ratio - 0.5) * 1000) -
                    graphs.reduce((s, svg) => {
                      const r = svg.getBoundingClientRect();
                      return (
                        s +
                        Math.round(
                          Math.abs(
                            r.width / r.height -
                              svg.viewBox.baseVal.width /
                                svg.viewBox.baseVal.height,
                          ) * 100,
                        )
                      );
                    }, 0);
                  candidates.push({
                    html,
                    score,
                    use,
                    why: [
                      scale ? "전체 너비 원표와 병렬 비교 · " + occupied.min + "px 이상" : cards ? "목록과 원표" : "원표",
                      ...((prepared?.board ?? prepared)?.why.slice(0, use) ?? []),
                      diagram ? "인접 도식" : "",
                    ]
                      .filter(Boolean)
                      .join(" · "),
                  });
                }
              }
              const best = candidates.sort((a, b) => b.score - a.score)[0];
              if (best) {
                decision.rule = best.why;
                decision.considered =
                  (prepared?.considered ?? 0) + candidates.length;
                decision.measured = attempted;
                const take = !!diagram || (!leadList && !!cards);
                if (take) through++;
                if (diagram) book.accept(preview);
                if (ref) ref.page = pages.length;
                commit(best.html, "chart");
                pending = "";
                held = "";
                return take;
              }
            }
          }
          if (leadList) {
            list(leadList);
            carryHeading();
            leadList = undefined;
            firstBlock = activeBlock;
          }
          if (
            graph &&
            prepared &&
            !prepared.certified.length &&
            prepared.candidates.length > 1 &&
            b.rows.length < 19
          )
            graph = prepared.candidates[0];
          if (
            !editorial && !fallback && modern &&
            !panel &&
            !graph &&
            (panels.length > 1 ||
              b.rows.length > 18 ||
              (b.rows.length > 4 && !trial(markup(0, b.rows.length))))
          ) {
            const extra =
              density !== "sparse" &&
              choices.get(b)?.mode === "paired" &&
              !policy.pref.alternate &&
              !policy.pref.pinned &&
              !reserve;
            const budget = extra ? balanceStrip(b) : undefined;
            const values = extra ? periodMap(b, id) : undefined;
            const detailed =
              values ??
              (budget
                ? {
                    ...budget,
                    html:
                      '<article class="atlas-board fiscal" data-grammar="directory">' +
                      budget.html +
                      "</article>",
                  }
                : undefined);
            const eligible =
              detailed &&
              !/<(?:table|pre)|class="tiles/.test(held) &&
              trial(held + pending + detailed.html) &&
              typeof measure(area, "guide") !== "string";
            const guide = eligible
              ? detailed
              : policy.pref.alternate
                ? undefined
                : tableGuide(b, plain, escape);
            const showGuide =
              guide &&
              trial(guide.html) &&
              (!held || trial(held + pending + guide.html));
            const intro = showGuide
              ? guide.html
              : overview(b.head.filter(Boolean));
            const reason = showGuide ? guide.rule : "원표 열 제목";
            if (b.head.length > 1 && b.head.length <= 36 && trial(intro)) {
              if (
                held &&
                !/<(?:table|pre)|class="tiles/.test(held) &&
                trial(held + pending + intro)
              ) {
                decision.rule = "표 앞의 설명 · " + reason;
                commit(held + pending + intro, "overview");
                held = pending = "";
              } else {
                carryHeading();
                if (trial(pending + intro)) {
                  decision.rule = reason;
                  commit(pending + intro, "overview");
                  pending = "";
                }
              }
            }
          }
          if (modern && !panel && panels.length > 1 && held) carryHeading();
          if (!graph && panels.length === 1) {
            const footer = tableNote(after);
            if (b.rows.length <= 18) {
              const data = markup(0, b.rows.length);
              if (
                !fallback && totalRule &&
                density !== "sparse" &&
                !policy.pref.pinned &&
                !reserve &&
                !footer &&
                choices.get(b)?.mode === "paired" &&
                !/<(?:table|pre)|class="tiles/.test(held)
              ) {
                const balance = balanceStrip(b);
                if (balance) {
                  const html =
                    held +
                    pending +
                    '<article class="atlas-board fiscal" data-grammar="total-row">' +
                    balance.html +
                    data.replace("<table ", '<table class="summary-table" ') +
                    "</article>";
                  if (
                    trial(html) &&
                    typeof measure(area, "total") !== "string"
                  ) {
                    decision.rule = balance.rule;
                    decision.considered = decision.measured = 1;
                    commit(html, "dense");
                    held = pending = "";
                    return false;
                  }
                }
              }
              // If the whole group cannot fit, retry with the trailing
              // heading separated from preceding content before paginating.
              const allowPreface =
                footer &&
                trial(data + footer) &&
                /<p>/.test(held) &&
                !/<\/h[1-6]>$/.test(held);
              for (let attempt = 0; attempt < 2; attempt++) {
                if (attempt) {
                  if (!held) break;
                  // Give a real introduction its own composition if that keeps
                  // the table and its source note on the same page.
                  if (
                    allowPreface &&
                    !/<(?:table|pre)|class="tiles/.test(held)
                  ) {
                    const preface = '<div class="preface">' + held + "</div>";
                    if (trial(preface)) held = preface;
                  }
                  carryHeading();
                }
                for (const note of footer
                  ? !attempt && allowPreface
                    ? [footer]
                    : [footer, ""]
                  : [""]) {
                  for (const scale of s.tier3BodyPolishing && !fallback
                    ? ["spacious", "comfortable", ""]
                    : [""]) {
                    const candidate =
                      held +
                      pending +
                      (scale || totalRule
                        ? data.replace(
                            "<table ",
                            '<table class="' +
                              (totalRule ? "summary-table " : "") +
                              scale +
                              '" ' +
                              (totalRule ? 'data-grammar="total-row" ' : ""),
                          )
                        : data) +
                      note;
                    if (trial(candidate)) {
                      if (totalRule) decision.rule = totalRule;
                      commit(candidate, "dense", through + Number(!!note));
                      held = pending = "";
                      return !!note;
                    }
                  }
                }
              }
            }
            carryHeading();
          }
          if (graph && canJoin && panels.length === 1 && b.rows.length <= 18) {
            const copy=held+pending;
            const top=common?copy.match(/^<div class="headline">[\s\S]*?<\/div>/u)?.[0]??"":"";
            const joined = top +
              '<article class="chart-context" data-grammar="chart-context"><div class="chart-copy">' +
              copy.slice(top.length) +
              '</div><div class="pair">' +
              markup(0, b.rows.length) +
              graph +
              "</div></article>";
            if (trial(joined)) {
              decision.rule =
                "앞 문단과 인접한 " +
                (prepared?.why.join(" · ") || "원표와 차트");
              commit(joined, "chart");
              held = pending = "";
              return;
            }
            carryHeading();
          }
          if (graph && panels.length === 1 && b.rows.length <= 18) {
            const pair =
              pending +
              '<div class="pair">' +
              markup(0, b.rows.length) +
              graph +
              "</div>";
            if (trial(pair)) {
              commit(pair, "chart");
              pending = "";
              return;
            }
          }
          if (graph && prepared?.selection && panels.length===1 && b.rows.length<=18 &&
              !prepared.certified.length && !prepared.board && prepared.candidates.length===1) {
            // Retry only a proved alternative to this exact table, with the same editor key.
            for (const alt of prepared.alternates.slice(0,2)) {
              const pair=pending+'<div class="pair">'+markup(0,b.rows.length)+alt.html+"</div>";
              if (!trial(pair)) continue;
              decision.rule="같은 지면 대안 · "+alt.reason;
              commit(pair,"chart");
              pending="";
              return;
            }
          }
          if (!b.rows.length) {
            const empty = pending + markup(0, 0);
            pending = "";
            if (trial(empty)) commit(empty, "dense");
            else
              split(
                empty.replace(/<table[\s\S]+$/, "") +
                  b.head.map((h) => "<p>" + h + "</p>").join(""),
                "dense",
              );
          }
          sequence(
            b.rows.length,
            markup,
            density === "sparse" ? 8 : 64,
            "dense",
            (at) =>
              '<div class="record" data-panel="' + panel + '" data-row="' +
              id +
              "-" +
              at +
              '">' +
              cols
                .map(
                  (i) =>
                    "<p><strong>" +
                    b.head[i] +
                    "</strong> " +
                    (b.rows[at][i] ?? "") +
                    "</p>",
                )
                .join("") +
              "</div>",
            false,0,cols,
          );
        }
        if (graph) {
          if (trial(graph)) {
            if (prepared) prepared.entry.page = pages.length;
            commit(graph, "chart");
          } else if (prepared?.certified.length) {
            // The original table already committed. Never split a rejected
            // certified figure into unlabelled bars or detach one metric.
            return;
          } else if (prepared && graph.includes("viz")) {
            for (const chart of prepared.candidates)
              if (trial(chart)) commit(chart, "chart");
          } else {
            const parts = Array.from(
              fragment(doc, graph).querySelectorAll(".bar"),
              (e) => e.outerHTML,
            );
            sequence(
              parts.length,
              (at, n) =>
                '<figure class="chart">' +
                parts.slice(at, at + n).join("") +
                "</figure>",
              14,
              "chart",
              (i) => parts[i],
            );
          }
        }
      }
      function tableNote(after?: Block) {
        return after?.kind === "flow" &&
          (paragraph(after) ||
            /^<p><strong>[^<]+<\/strong><br>/.test(after.html)) &&
          !infer(after) &&
          plain(after.html).length <= 180 &&
          width(after.html) <= d.width * 3.15
            ? '<div class="table-note">' + after.html + "</div>"
            : "";
      }
      function infer(b: Block) {
        if (
          policy.pref.hideAuto ||
          s.autoDiagrams === false ||
          b?.kind !== "flow" ||
          !paragraph(b) ||
          (!modern && /<(?:code|a)\b/.test(b.html))
        )
          return;
        const choice = choices.get(b);
        if (choice?.evidence?.through) return;
        return modern ? choice?.spec : inferDiagram(plain(b.html));
      }
      // A single automatic graphic can be declined by its native owner.
      // Record only the adjacent attempt and only before any registration.
      const native52={attempt:-1,entries:-1,released:-1};
      async function illustrate(
        b: Extract<Block, { kind: "flow" }>,
        id: string,
      ) {
        const spec = infer(b);
        if (!spec) return false;
        carryHeading();
        let draft = book.trial();
        let entry = await draft.add(spec, g.heading, b.html, pages.length);
        if (spec.assertion && !Object.keys(book.options(entry.key)).length) {
          for (const o of choices.get(b)?.options ?? []) {
            if (o.spec.family !== spec.family || o.spec === spec) continue;
            const fork = book.trial();
            const edited = await fork.add(o.spec, g.heading, b.html, pages.length);
            if (Object.keys(book.options(edited.key)).length && !edited.hidden) {
              entry = edited;
              draft = fork;
              break;
            }
          }
        }
        const following52=g.blocks[activeBlock+1];
        if(following52?.kind==="code"&&(following52.lang==="mermaid"||following52.lang==="pele")&&
           !entry.hidden&&!entry.custom&&!Object.keys(book.options(entry.key)).length){
          native52.attempt=activeBlock;
          native52.entries=book.entries.length;
        }
        if (entry.hidden) {
          book.accept(draft);
          return false;
        }
        const caption = '<div class="evidence">' + b.html + "</div>";
        if (entry.current.family === "bar" && !entry.custom) {
          const picture = comparisonFigure(entry.current, id).replace(
            "<figure ",
            '<figure data-figure="' + entry.key + '" data-auto="bar" ',
          );
          if (!picture || !trial(pending + caption + picture)) return false;
          book.accept(draft);
          commit(pending + caption + picture, "chart");
          pending = "";
          return true;
        }
        const landscape =
          entry.current.direction === "LR" ||
          entry.current.family === "timeline";
        const heading =
          pending && trial(pending)
            ? area.firstElementChild!.getBoundingClientRect().height + 26
            : 0;
        if (!trial(pending + caption)) return false;
        const available = areaHeight - heading;
        const baseHeight = Math.floor(
          available -
            (landscape
              ? area.lastElementChild!.getBoundingClientRect().height + 64
              : 32),
        );
        if (baseHeight < 180) return false;
        const width = landscape ? d.width : d.width * 0.55;
        for (const scaleH of [1, 0.84, 0.68]) {
          const height = Math.floor(baseHeight * scaleH);
          if (height < 160) break;
          let pics: ReturnType<typeof diagrams>;
          try {
            pics = diagrams(entry.source, id, d.font, d.base, width, height);
          } catch {
            return false;
          }
          if (!pics.length) return false;
          const visual = pics[0].html.replace(
            "<figure ",
            '<figure data-figure="' +
              entry.key +
              '" data-auto="' +
              spec.family +
              '" ',
          );
          const candidate =
            pending +
            (landscape
              ? caption + visual
              : '<div class="illustrated">' + caption + visual + "</div>");
          if (trial(candidate)) {
            book.accept(draft);
            commit(candidate, "overview");
            pending = "";
            return true;
          }
        }
        return false;
      }
      // Inspect the entire local run before consuming it. Candidate rendering
      // never advances figure ordinals or changes the edit ledger on rejection.
      async function composeRun(
        start: number,
        to: number,
        parts: string[],
        authoredOnly = false,
      ): Promise<number> {
        if (parts.length < 2 || !g.semantic || g.semantic.provisional) return 0;
        const b = g.blocks[to];
        const end = !b || b.node?.role === "heading";
        if (end && !policy.pref.alternate) {
          const found = discourse(
            g.semantic.nodes.slice(start, to),
            parts,
            plain,
          );
          if (found && trial(pending + found.html)) {
            decision.rule = found.rule;
            decision.considered = decision.measured = 1;
            through = to - 1;
            commit(pending + found.html);
            pending = "";
            return to - start;
          }
        }
        if (
          b?.kind !== "table" || preserve(b) ||
          b.rows.length !== 1 ||
          b.head.length < 3 ||
          b.head.length > 8 ||
          b.head.length !== b.rows[0].length ||
          g.blocks[to + 1]?.node?.role === "quote"
        )
          return 0;
        const axis = b.node?.observation?.axis,
          caption = g.blocks[to + 1],
          fence = g.blocks[to + 2];
        // Resolve a real source interval and one editable figure, whether its
        // program came from a fence or from explicit order in the caption.
        const raw =
          caption?.kind === "flow" && paragraph(caption)
            ? (expressions(readingPlan(caption.semantics?.relations ?? []),false)
                .find(o=>o.goal==="follow")?.spec ??
              (!caption.semantics
                ? inferDiagram(plain(caption.html))
                : undefined))
            : undefined;
        const sourceFigure =
          raw?.family === "flowchart" &&
          fence?.kind === "code" &&
          /^(?:pele|mermaid)$/.test(fence.lang) &&
          raw.labels.length >= 2 &&
          depicts(raw.labels, fence.text)
            ? fence
            : undefined;
        if (authoredOnly && !sourceFigure) return 0;
        const inferred =
          !sourceFigure &&
          fence?.kind !== "code" &&
          caption &&
          infer(caption)?.family === "flowchart"
            ? infer(caption)
            : undefined;
        const linked = sourceFigure
          ? {
              spec: {
                family: "mermaid" as const,
                code: sourceFigure.text,
                labels: [],
              },
              source: sourceFigure.text,
              at: to + 2,
              observation: sourceFigure.node?.observation,
            }
          : inferred && caption?.kind === "flow"
            ? {
                spec: inferred,
                source: caption.html,
                at: to + 1,
                observation: {
                  shape:
                    inferred.condition === undefined
                      ? ("chain" as const)
                      : ("decision" as const),
                  orientation:
                    inferred.direction === "TD"
                      ? ("vertical" as const)
                      : ("horizontal" as const),
                },
              }
            : undefined;
        const figure = linked?.observation;
        if (!axis && !figure) return 0;
        const proof = links[group][to];
        const echo = axis && echoed(axis, parts.map(plain));
        const combine =
          (parts.length === 3 || !!proof.budget || !!proof.peers) &&
          !!figure?.shape &&
          !policy.pref.pinned &&
          !reserve &&
          (density === "dense" ||
            (density === "adaptive" &&
              echo &&
              figure.shape !== "dialogue" &&
              (figure.shape !== "decision" || percentAxis(axis))));
        const proposed = arrangements(
          figure,
          axis,
          density,
          !!policy.pref.alternate,
        );
        const tbl = metricTable(
          b,
          blockId(to),
          axis,
          !policy.pref.hideAuto && s.autoChart !== false,
        );
        let attempted = 0;
        const why: string[] = [];
        const minTable = b.head.reduce(
          (total, h, j) =>
            total + Math.max(width(h), width(b.rows[0][j])) + d.base,
          0,
        );
        const report = axis
          ? (axis.purpose === "period"
              ? "연도별 동일 단위"
              : "기준·관측·목표 중 같은 단위") +
            " (" +
            axis.unit +
            ")"
          : "";
        // A numeric comparison is independent of a Mermaid fence. If a
        // paragraph explicitly repeats both measurements, its own evidence
        // can be paired with the raw row even in an ordinary unmarked note.
        if (
          axis &&
          !figure &&
          echo &&
          choices.get(b)?.mode === "paired" &&
          density !== "sparse" &&
          !reserve &&
          !policy.pref.pinned &&
          !policy.pref.alternate &&
          axis.indices.length <= 4
        ) {
          const lo = percentAxis(axis) ? 0 : Math.min(...axis.values),
            hi = percentAxis(axis) ? 100 : Math.max(...axis.values);
          if (hi > lo) {
            const chart = rangeChart(axis, b, blockId(to), lo, hi, report);
            const variants = portfolio(
              parts,
              chart,
              "",
              "",
              tbl,
              "metric",
              proof,
              plain(b.head[axis.focus]),
              plain(b.rows[0][axis.focus]),
            );
            const alternatives: Surface[] = [];
            for (const v of variants) {
              const test = trial(pending + v.html)
                ? measure(area, v.frame, 0)
                : "안전 영역";
              if (typeof test === "string") why.push(v.frame + " · " + test);
              else alternatives.push(test);
            }
            alternatives.sort(
              (a, b) => b.score - a.score || (a.frame < b.frame ? -1 : 1),
            );
            if (alternatives.length) {
              decision.rule =
                report + " · 본문에 명시된 기준과 관측값을 원표 옆에 표시";
              refs = proof.budget?.refs ?? [];
              sequencePlan = {
                alternatives,
                reason: decision.rule,
                schema: proof.peers ?? b.head.map(plain).join("/"),
                role: "metric",
              };
              decision.considered = decision.measured = variants.length;
              decision.rejected = why;
              through = to;
              commit(
                pending +
                  variants.find((v) => v.frame === alternatives[0].frame)!.html,
                "chart",
              );
              pending = "";
              return through - start + 1;
            }
          }
        }
        // Co-locate original evidence, the observed range and its procedure. The
        // quantitative axis comes from the table, never from a diagram's geometry.
        if (
          (combine ||
            density === "dense" ||
            (density === "adaptive" &&
              compareInProse(axis, parts.map(plain)))) &&
          (figure?.shape !== "dialogue" || combine) &&
          choices.get(b)?.mode === "paired" &&
          axis &&
          linked &&
          caption.kind === "flow" &&
          parts.length >= 2 &&
          parts.length <= 4 &&
          !policy.pref.alternate &&
          !policy.pref.hideAuto &&
          s.autoChart !== false
        ) {
          const nextBook = book.trial(),
            entry = await nextBook.add(
              linked.spec,
              g.heading,
              linked.source,
              pages.length,
            );
          const bounded = percentAxis(axis);
          const lo = bounded ? 0 : Math.min(...axis.values),
            hi = bounded ? 100 : Math.max(...axis.values);
          const axisId = blockId(to);
          if (!entry.hidden && hi > lo && axis.indices.length <= 4) {
            const chart = rangeChart(axis, b, axisId, lo, hi, report);
            let pics: ReturnType<typeof diagrams> = [];
            try {
              pics = diagrams(
                entry.source,
                blockId(linked.at),
                d.font,
                d.base,
                combine ? 1070 : 865,
                combine ? 680 : 348,
              );
            } catch {
              pics = [];
            }
            if (pics[0]?.readable) {
              const pic = pics[0].html.replace(
                "<figure ",
                '<figure data-figure="' +
                  entry.key +
                  '" ' +
                  (inferred ? 'data-auto="flowchart" ' : ""),
              );
              if (combine && figure?.shape && !entry.custom) {
                const alternatives: Surface[] = [];
                const variants = portfolio(
                  parts,
                  chart,
                  caption.html,
                  pic,
                  tbl,
                  figure.shape,
                  proof,
                  plain(b.head[axis.focus]),
                  plain(b.rows[0][axis.focus]),
                );
                for (const v of variants) {
                  const result = trial(pending + v.html)
                    ? measure(area, v.frame, v.prior)
                    : "안전 영역";
                  if (typeof result === "string")
                    why.push(v.frame + " · " + result);
                  else alternatives.push(result);
                }
                alternatives.sort(
                  (a, b) => b.score - a.score || (a.frame < b.frame ? -1 : 1),
                );
                if (alternatives.length) {
                  decision.considered = decision.measured = variants.length;
                  decision.rejected = why;
                  refs = proof.budget?.refs ?? [];
                  decision.rule = [
                    report,
                    echo ? "본문과 기준·관측값 일치" : "원표 근거",
                    shapeText[figure.shape],
                    proof.budget
                      ? "관리번호·기관·사업명과 예산 원장 대조"
                      : proof.conflict
                        ? "원거리 근거 불일치 · 연결 보류"
                        : "",
                  ]
                    .filter(Boolean)
                    .join(" · ");
                  sequencePlan = {
                    alternatives,
                    reason: decision.rule,
                    schema: proof.peers ?? "",
                    role: figure.shape,
                  };
                  through = linked.at;
                  commit(
                    pending +
                      variants.find((v) => v.frame === alternatives[0].frame)!
                        .html,
                    "chart",
                  );
                  book.accept(nextBook);
                  pending = "";
                  return through - start + 1;
                }
              }
              const body =
                pending +
                '<article class="atlas-board atlas-report" data-grammar="report-board" data-shape="' +
                (figure?.shape ?? "") +
                '" data-passages="' +
                parts.length +
                '"><div class="report-copy">' +
                parts.map((p) => "<div>" + p + "</div>").join("") +
                '</div><div class="report-figure">' +
                chart +
                '<div class="path-label">' +
                caption.html +
                "</div>" +
                pic +
                "</div>" +
                tbl +
                "</article>";
              if (
                !combine &&
                trial(body) &&
                Array.from(
                  area.querySelectorAll<HTMLElement>(".atlas-report>*"),
                ).every((e) => e.scrollHeight <= e.clientHeight + 1) &&
                Array.from(
                  area.querySelectorAll<SVGSVGElement>(".atlas-report svg"),
                ).every((e) => {
                  const r = e.getBoundingClientRect(),
                    v = e.viewBox.baseVal;
                  return (
                    Math.min(r.width / v.width, r.height / v.height) *
                      Math.min(28, d.base * 0.85) >=
                    16
                  );
                })
              ) {
                decision.considered = proposed.length + 1;
                decision.measured = 1;
                decision.rule =
                  report +
                  " · 설명 " +
                  parts.length +
                  "개 · " +
                  (bounded ? "0~100% 척도" : "관측 범위") +
                  "와 절차 병치" +
                  (density === "adaptive" ? " · 본문에 기준·관측값 일치" : "");
                through = linked.at;
                commit(body, "chart");
                book.accept(nextBook);
                pending = "";
                return through - start + 1;
              }
            }
          }
        }
        for (const choice of proposed.slice(0, 8)) {
          const { name } = choice;
          let pic = "",
            label = "";
          const nextBook = book.trial();
          if (choice.figure) {
            if (!linked || caption.kind !== "flow") continue;
            const dims = {
              strip: [0.65, 174],
              parallel: [0.425, 324],
              exchange: [0.46, 350],
              rail: [0.3, 465],
            }[name as "strip" | "parallel" | "exchange" | "rail"];
            if (!dims) continue;
            if (name === "rail" && minTable > d.width * 0.67) {
              why.push(name + " · 표 최소 폭");
              continue;
            }
            const entry = await nextBook.add(
              linked.spec,
              g.heading,
              linked.source,
              pages.length,
            );
            if (entry.hidden || entry.custom) continue;
            try {
              const pics = diagrams(
                entry.source,
                blockId(linked.at),
                d.font,
                d.base,
                Math.floor(d.width * dims[0]) - 34,
                Math.floor(dims[1]),
              );
              if (!pics[0]?.readable) {
                why.push(name + " · 도식 확대 필요");
                continue;
              }
              pic = pics[0].html.replace(
                "<figure ",
                '<figure data-figure="' +
                  entry.key +
                  '" ' +
                  (inferred ? 'data-auto="flowchart" ' : ""),
              );
              label = '<div class="path-label">' + caption.html + "</div>";
            } catch {
              why.push(name + " · 도식 별도 처리");
              continue;
            }
          }
          const markup = pending + panel(name, parts, tbl, label, pic);
          attempted++;
          if (!trial(markup)) {
            why.push(name + " · 안전 영역 부족");
            continue;
          }
          decision.considered = proposed.length;
          decision.measured = attempted;
          decision.rejected = why;
          decision.rule = [
            report,
            figure?.shape
              ? shapeText[figure.shape] + (choice.figure ? " 병치" : " 분리")
              : "",
          ]
            .filter(Boolean)
            .join(" · ");
          through = choice.figure && linked ? linked.at : to;
          commit(markup, "body");
          if (choice.figure) book.accept(nextBook);
          pending = "";
          return through - start + 1;
        }
        return 0;
      }
      async function flows(index: number) {
        if (!modern || density === "sparse" || policy.pref.alternate) return 0;
        const run: {
          spec: NonNullable<ReturnType<typeof infer>>;
          html: string;
        }[] = [];
        for (const next of g.blocks.slice(index, index + 8)) {
          const spec = infer(next);
          if (
            next.kind !== "flow" ||
            spec?.family !== "flowchart" ||
            spec.direction !== "LR" ||
            spec.labels.length > 5 ||
            width(next.html) > d.width * 0.44
          )
            break;
          run.push({ spec, html: next.html });
        }
        if (run.length < 2) return 0;
        carryHeading();
        for (const count of density === "dense" ? [6, 4, 2] : [4, 2]) {
          if (run.length < count) continue;
          const bookTrial = book.trial();
          const height = count === 6 ? 148 : count === 4 ? 225 : 320;
          const cells: string[] = [];
          for (const [k, item] of run.slice(0, count).entries()) {
            const entry = await bookTrial.add(
              item.spec,
              g.heading,
              item.html,
              pages.length,
            );
            if (
              entry.hidden ||
              entry.custom ||
              entry.current.direction !== "LR"
            )
              break;
            let pics: ReturnType<typeof diagrams>;
            try {
              pics = diagrams(
                entry.source,
                blockId(index + k),
                d.font,
                d.base,
                d.width / 2 - 44,
                height,
              );
            } catch {
              break;
            }
            if (!pics[0]?.readable) break;
            const pic = pics[0].html.replace(
              "<figure ",
              '<figure data-figure="' + entry.key + '" data-auto="flowchart" ',
            );
            cells.push(
              '<article><div class="evidence">' +
                item.html +
                "</div>" +
                pic +
                "</article>",
            );
          }
          if (cells.length !== count) continue;
          const candidate =
            pending +
            '<div class="flow-set" data-grammar="flow">' +
            cells.join("") +
            "</div>";
          if (!trial(candidate)) continue;
          decision.rule =
            "연속된 절차 " + count + "개 · 같은 방향의 명시적 관계";
          through = index + count - 1;
          commit(candidate, "overview");
          pending = "";
          book.accept(bookTrial);
          return count;
        }
        return 0;
      }
      function speak(parts: string[]) {
        // Keep a short introduction or subheading with the first sentence.
        // When space runs short, prefer moving only the trailing heading.
        if (held) {
          const parts = fragment(doc, held);
          const heading = parts.lastElementChild;
          const tail = heading?.matches("h1,h2,h3,h4,h5,h6")
            ? heading.outerHTML
            : "";
          if (tail && held.endsWith(tail) && width(held) > d.width * 1.75) {
            const before = held.slice(0, -tail.length);
            if (before && trial(before) && trial(tail)) {
              const start = Math.max(firstBlock, activeBlock - 1);
              commit(before, "body", Math.max(firstBlock, start - 1));
              firstBlock = start;
              held = tail;
            }
          }
          if (width(held) < d.width * 1.95 || tail) {
            pending = held + pending;
            held = "";
          } else flush();
        }
        if (
          canSize &&
          !g.semantic?.provisional &&
          !/<(?:img|math)\b/.test(pending) &&
          parts.length
        ) {
          const story = narrative(parts, width, d, density, s, pending, trial);
          if (story) {
            const first = activeBlock,
              prefixStart = firstBlock;
            for (const [index, section] of story.entries()) {
              // A heading buffered in the source precedes the first prose
              // atom. Only the page that actually prints it owns that range.
              firstBlock =
                index === 0 && pending ? prefixStart : first + section.first;
              through = first + section.last;
              typePlan = section.type;
              decision.rule = section.reason;
              decision.measured = section.measured;
              decision.considered = section.considered;
              decision.rejected = section.rejected;
              commit(section.html);
              pending = "";
            }
            return;
          }
        }
        const layouts = prosePages(
          parts,
          width,
          d.base,
          d.width,
          density === "dense" ? 1.52 : density === "sparse" ? 0.68 : 1,
        );
        for (const choices of layouts) {
          if (modern && policy.pref.alternate && choices.length > 1)
            choices.push(choices.shift()!);
          const choice = choices.find((c) => trial(pending + c));
          if (choice) commit(pending + choice);
          else
            split(
              pending +
                (policy.pref.alternate && choices.length > 1
                  ? choices[choices.length - 2]
                  : choices[choices.length - 1]),
            );
          pending = "";
        }
      }
      // The source gate also covers the non-tracing modes and ledger cards.
      const outline=original.structure50;
      const structure=documentEngine&&outline?{...outline,charts:outline.charts.filter(p=>
        !guarded||structured(original,p)||!!p.license?.ok&&savedProjections.has(p.license.sourceOccurrenceId))
          .map(p=>p.assertion&&savedAssertions.has(p.assertion)?{...p,assertion:savedAssertions.get(p.assertion)}:p)}:outline;
      const locked51=(b:Block,i:number):Lease|undefined=>{
        const x=choices.get(g.blocks[i]);
        const approvals=b.node?.proposals?.filter(p=>!!pref?.approved?.includes(p.view.key))??[];
        const manual=approvals.length||hasApproval(b)||editedFigures.has(i);
        if(!manual&&x?.mode!=="paired"&&!x?.spec)return;
        const length=1+Math.max(x?.evidence?.through??0,...approvals.map(p=>p.fact.through??0));
        const projected=b.kind!=="table"&&length===1&&structure?.charts.some(p=>p.first===i&&p.last===i);
        return {kind:manual?"approved":projected?"competing":"paired",length};
      };
      // A lock belongs to the full interval, including the continuation
      // blocks that have no proposal of their own.
      const reservedSource=new Set<number>(),manualSource=new Set<number>();
      if(reader&&canSize)for(const [i,b] of original.blocks.entries()){
        const lease=locked51(b,i);
        if(lease)for(let j=i;j<Math.min(original.blocks.length,i+lease.length);j++){
          reservedSource.add(j);
          if(lease.kind!=="competing")manualSource.add(j);
        }
      }
      const tableSlots=new Map<number,{tag:string;graphic:string;custom?:boolean}>();
      let textOnly51=new Set<number>();
      const prepareSlot=async(i:number,editing:typeof book,position=pages.length)=>{
        const b=original.blocks[i];if(b.kind!=="table")return;
        const result=await prepareCharts(b,blockId(i),editing,original.heading,position,policy.pref.density??s.density??"adaptive",false,s.layoutEngine==="blocks"?undefined:s.semanticSelection,reader?chartQuestion(original,i):undefined);
        if(!result)return;
        registerSeries(blockId(i),result);
        const custom=Object.keys(editing.options(result.entry.key)).length>0;
        return {tag:result.tag,custom,graphic:(!textOnly51.has(i)||custom)&&result.candidates.length?panelHtml(result.candidates):""};
      };
      if(original.sectionIndex&&canSize&&s.tier3BodyPolishing&&s.proseLayout!==false&&!policy.pref.hideAuto&&s.autoChart!==false){
        for(const [i,b] of original.blocks.entries()){
          if(!smallTable(b)||locked51(b,i)?.kind!=="paired")continue;
          const slot=await prepareSlot(i,book.trial());
          if(slot)tableSlots.set(i,slot);
        }
      }
      const options51=structure&&canSize&&s.tier3BodyPolishing&&s.proseLayout!==false?candidates50({...original,structure50:structure},s,d.base,density,blockId,b=>hasApproval(b)||!!(pref?.hideAuto&&structure.charts.length)||!!b.node?.proposals?.some(p=>!!pref?.approved?.includes(p.view.key)),reader?.admit):undefined;
      const passages=editorial&&reader&&canSize&&s.tier3BodyPolishing&&s.proseLayout!==false&&
          !g.semantic?.provisional&&!policy.pref.hideAuto?
        paragraphPages(original,reader,density,d.base,width,j=>locked51(original.blocks[j],j)?.length??0):undefined;
      const forced=new Set(reader&&canSize?reader.boundaries:[]);
      const passageChoices=passages&&reader?paragraphChoices(passages,d.base,d.width,areaHeight,density,reader.together,forced):undefined;
      // Only the native fallback observes the old paragraph packing. A
      // presentation proof can cross a suggested cut, never an author's turn.
      const fallbackCuts=[...passages?.fences??[]].filter(k=>!reader?.columnTies.has(k));
      const assessment:ReviewSearch|undefined=reader&&canSize?{
        keep:new Set(reader.together),obligations:reader.obligations,fences:forced,measuredOnly:editorial,
        refine:s.semanticSelection==="combined"&&s.tier3BodyPolishing&&!policy.pref.hideAuto&&
          !policy.pref.pinned&&!policy.pref.alternate&&!g.semantic?.provisional?(c,fit)=>{
            if(c.end-c.start>4||!area.querySelector("p")||area.querySelector("img,figure,table,pre,code,blockquote,svg")||
               manualFigure(area))return;
            const blocks=original.blocks.slice(c.start,c.end);
            if(!blocks.every((b,j)=>b.kind==="flow"&&!lockedReading(b).fixed&&!b.clips?.length&&!b.media?.length&&
               !hasApproval(b)&&!choices.get(b)?.spec&&!listSlices.has(c.start+j)&&
               b.node?.source?.token==="paragraph_open"&&b.node.source.tokenLevel===0))return;
            const intent=c.intent??reader.intent(c.start,c.end);
            const prior=finalReview(intent,area,facetProofs,false,staticOutput);
            if(prior.status==="protected"||prior.status==="violation")return;
            const valid=()=>{
              if(!inBounds(area)||!geometry(area))return false;
              const now=finalReview(intent,area,facetProofs,false,staticOutput);
              return now.status!=="violation"&&now.status!=="protected"&&now.risk<=prior.risk&&
                (prior.status!=="pass"||now.status==="pass")&&!now.reasons.some(x=>!prior.reasons.includes(x))&&
                !prior.satisfied?.some(id=>!now.satisfied?.includes(id));
            };
            const polished=finishProse(area,c.html,blocks,4,fit,valid,undefined);
            const html=polished?.html??c.html,room=4-(polished?.measured??0);
            const full=room>0?finishWhole(area,html,blocks,room,fit,valid,undefined):undefined;
            return full?.html??polished?.html;
          }:undefined,
        observe:anchors.length?(start,end,node)=>measureFocusAt(node,anchors,start,end):undefined,
        track:editorial?(start,end,node)=>tableTrack(original,start,end,node)??footprint(node,true,reader.intent(start,end)):undefined,
        assess:(choice,node)=>assessSlide(choice.intent??reader.intent(choice.start,choice.end),node,facetProofs,staticOutput),
      }:undefined;
      const paths50=(()=>{
        if(unified||!structure||!options51)return [];
        const prior=pages.slice(-3).map(p=>p.plan?.decision.grammar??"");
        const priorTrack=pages.slice(-3).map(p=>p.direction52??"");
        const probe=(body:string,start:number)=>{
          if(!trial((start?"":pending)+body)||!verifiedGrid(area)||!insideBoard(area))return;
          return measureOccupancy(area).occupied;
        };
        const together=reader?.together??g.blocks.flatMap((b,j)=>b.readWithNext?[j+1]:[]);
        const breaks=reader?.breaks??structure.breaks;
        const allowed=permit(options51).allowed;
        // Only plain, unsplit source paragraphs and headings are fungible.
        // A table, approved drawing, caption, alternate or editor-owned block
        // stays a reservation for its original native owner.
        const rankWithSource=(rows:typeof allowed)=>{
          if(!reader||!assessment||g.semantic?.provisional||policy.pref.hideAuto)
            return reader?.rank(rows)??rows;
          const portions=g.blocks.map((b,j)=>{
            if(b.kind!=="flow"||b.restricted||b.superseded||b.media?.length||b.clips?.length||
                b.semantics?.graph?.callout||listMembers.has(j)||reservedSource.has(j)||
                (!editorial&&(b.node?.proposals?.length||b.semantics?.relations.some(r=>r.status==="confirmed")))||
                (j&&g.blocks[j-1].readWithNext&&g.blocks[j-1].kind!=="flow")||
                !/^(?:<p\b|<h[1-6]\b)/i.test(b.html)||/<(?:img|math|figure|table|video|svg)\b/i.test(b.html))return;
            return b.html;
          });
          const runs=nativeSurfaces(portions,forced,reader.obligations);
          const combinations=prefixSurfaces(rows,portions,forced);
          const treatments=reader.editorial(portions,forced,d.base);
          const relations=s.autoDiagrams!==false?proseViews(original,portions,forced,d.base,s.semanticSelection==="combined"?{width:d.width,height:areaHeight,density}:undefined):undefined;
          return reader.rank(rows.map((row,i)=>{
            const list=s.tier2Layouts&&listChoice(original.blocks[i],row);
            if(list)treatments[i].push(list);
            const plain=runs[i].filter(x=>!rows.slice(i,x.end).some(xs=>xs.some(c=>c.figure||c.claims?.length)));
            const linked=portions[i]&&s.tier2Layouts&&!forced.has(i+1)&&!listMembers.has(i+1)&&
              original.blocks[i+1]?.kind==="list"&&!reservedSource.has(i+1)?
              linkedList(original,i,d.base):[];
            const visual=s.autoChart===false||s.autoDiagrams===false?[]:
              comparisonPage(original,allowed[i],d.base,portions)
                .filter(c=>!original.blocks.slice(i,c.end).some((_,j)=>manualSource.has(i+j)));
            const voice=s.tier2Layouts?linkedVoice(original,i,d.base,
              j=>!reservedSource.has(j)&&!listMembers.has(j)&&(!(j>i)||!forced.has(j))):[];
            const examples=s.semanticSelection==="combined"&&portions[i]&&s.tier2Layouts&&s.tier3BodyPolishing&&
              !manualSource.has(i)&&!policy.pref.pinned?exampleChoices(area.ownerDocument,original.blocks[i],i,d.base):[];
            const candidates=[...examples,...visual,...voice,...linked,...(relations?.[i]??[]),...(passageChoices?.[i]??[])];
            for(const c of [...treatments[i],...plain,...row,...combinations[i]]){
              // Long paragraphs need independent tracks. Keep alternatives
              // that prove an actual relation or deliver a licensed mark.
              if(!c.figure&&!c.claims?.length&&passages?.owned.size&&
                 c.shape!=="editorial-series"&&
                 original.blocks.slice(c.start,c.end).some((_,j)=>passages.owned.has(c.start+j)))continue;
              candidates.push(c);
            }
            return candidates;
          }));
        };
        if(!original.sectionIndex||variant(s)!=="E")
          {const eligible=rankWithSource(allowed);
          if(assessment)return search(eligible,priorTrack,probe,breaks,together,area,density,ledger52,true,reader?.ledger,assessment);
          return allocate(eligible,prior,probe,variant(s)==="E",breaks,together,area,()=>eligible,false);}
        const islands=allowed.flatMap(row=>row.filter(e=>e.figure&&e.shape==="measured-table"));
        const composed=combine(allowed,original,d.base,density,blockId,locked51,tableSlots,islands,reader);
        const pool=pace(composed,d.font,d.base,s.typographyMode!=="fixed");
        return search(rankWithSource(pool),priorTrack,probe,breaks,together,area,density,ledger52,!!reader,reader?.ledger,assessment);
      })();
      const selected50=new Map(paths50.filter(e=>e.html).map(e=>[e.start,e]));
      const full50=g;

      const recoveryGaps=assessment?taskGaps(original,assessment.keep):undefined;
      // A staged plain page is transactional too. A later rejection must
      // discard all dependent drafts and their private figure counts.
      if(recoveryGaps)for(const o of reader?.obligations??[])
        for(let at=o.start+1;at<o.end;at++)if(!forced.has(at))recoveryGaps.add(at);
      const rollbackFences=new Set(forced);
      for(const [j,b] of original.blocks.entries()){
        const lease=locked51(b,j);
        if(lease?.kind==="approved"||b.restricted||tableSlots.get(j)?.custom){
          rollbackFences.add(j);rollbackFences.add(j+(lease?.length??1));
        }
      }
      let windows=reopenWindows(paths50,recoveryGaps,rollbackFences);
      // Capture only the active connected component, never the entire deck.
      // FigureBook.trial copies occurrence counters without retaining entries.
      function journal(start:number,end:number){
        const prefix=pages.length,entries=book.entries.length,counts=book.trial();
        const cursor={held,pending,firstBlock,activeBlock,through,chapter};
        const state={...native52};
        const sources=reader?.ledger.checkpoint(start,end);
        const remember=<K,V>(target:Map<K,V>,copy=(v:V)=>v)=>{
          const saved=[...target].map(([k,v])=>[k,copy(v)] as const);
          return ()=>{target.clear();for(const [k,v] of saved)target.set(k,copy(v))};
        };
        const restore=[remember(listSlices),remember(companions),remember(facetProofs),remember(gridProofs),
          remember(pairedSources),remember(traces,t=>({...t}))];
        const accepted=ledger52.slice(start,end).map(r=>r.committed);
        return {start,end,prior:pages.slice(-3).map(p=>p.direction52??""),undo(){
          // Excerpt entries can be shared by the trial and the next pass.
          // Their page ordinal is also the "already committed" guard.
          for(const entry of book.entries.slice(entries))entry.page=-1;
          pages.length=prefix;book.entries.length=entries;book.accept(counts.trial());
          ({held,pending,firstBlock,activeBlock,through,chapter}=cursor);
          for(const reset of restore)reset();
          sources?.();Object.assign(native52,state);
          accepted.forEach((n,j)=>{ledger52[start+j].committed=n});
          decision=emptyDecision(policy);section=undefined;proof=undefined;frontier=undefined;
          sequencePlan=undefined;typePlan=undefined;recovery=undefined;refs=[];latestTrial=undefined;
        }};
      }
      let checkpoint:ReturnType<typeof journal>|undefined;
      const replay=new Map<number,ReadingEdge>();
      let observedAt=0;
      function installReplay(path:ReadingEdge[],from:number){
        for(const at of replay.keys())if(at>=from)replay.delete(at);
        if(assessment?.measuredOnly){
          for(const edge of path)if(edge.sheets)replay.set(edge.start,edge);
          windows=replayComponents(path,recoveryGaps,rollbackFences);
        }else windows=reopenWindows(path,recoveryGaps,rollbackFences);
      }
      const recoveredEnds=new Set<number>();
      const stops=()=>[...new Set([...selected50.keys(),...replay.keys(),...recoveredEnds,...forced,...fallbackCuts,full50.blocks.length])].sort((a,b)=>a-b);
      let bounds50=stops();
      let boundary50=0;
      // If replay diverges, keep the unaffected prefix and suffix. Never
      // loop on a failed geometry or carry its claim into an unmeasured page.
      function restoreComponent(){
        if(!checkpoint)return;
        const {start,end}=checkpoint;
        checkpoint.undo();checkpoint=undefined;
        recoveredEnds.add(end);
        for(let k=start;k<end;k++){replay.delete(k);selected50.delete(k);windows.delete(k)}
        bounds50=stops();boundary50=0;
        if(ledger52[0]?.route)ledger52[0].route.exact=false;
        return start;
      }
      let observing:ReadingEdge|undefined;
      const separate=new Set<number>();
      const observedSheets=()=>pages.slice(observedAt).map(p=>({foot:p.direction52,verdict:p.slideReview!,optics:paintedOptics.get(p)}));
      // The first realization is a transaction, never a duplicate render
      // request. It uses native list/table splitting, real headers, bitmap
      // sizes and the actual FigureBook. A protected region is not reopened.
      const trialStart=pages.length;
      const canReopen=assessment?.realize&&(assessment.measuredOnly||paths50.some(x=>!x.html))&&
        ledger52.some(r=>r.probes+(r.nativeTrials??0)>r.rejected)&&
        (assessment.measuredOnly||!rollbackFences.size)&&!pref?.pinned&&!pref?.alternate;
      const nativeTrial=canReopen?journal(0,full50.blocks.length):undefined;
      let measuredSource=false;
      const priceNative=()=>{
        if(measuredSource)return;
        if(!nativeTrial||!assessment?.realize)return;
        const printed=pages.slice(trialStart);
        if(printed.some(p=>!p.slideReview||!assessment.measuredOnly&&p.slideReview.status==="protected")){
          assessment.realize([],nativeTrial.prior);return;
        }
        const runs:Parameters<NonNullable<ReviewSearch["realize"]>>[0]=[];
        // A heading carried into a chosen neighbour or a slice ending
        // outside its owner's interval is still open. It is never credited
        // as an independent sheet in this comparison.
        let start=0;
        if(assessment.measuredOnly){
          measuredSource=true;
          // Only overlapping fragments are indivisible. Their internal
          // page ends still count, but are not alternate entry points.
          for(let k=0;k<printed.length;){
            const first=k,lo=printed[k].slideReview!.first;
            let end=printed[k++].slideReview!.end;
            while(k<printed.length&&printed[k].slideReview!.first<end)
              end=Math.max(end,printed[k++].slideReview!.end);
            const pieces=printed.slice(first,k),sheets=pieces.map(p=>({foot:p.direction52,verdict:p.slideReview!,optics:paintedOptics.get(p)}));
            const locked=sheets.some(x=>x.verdict.status==="protected");
            const invalid=sheets.some(x=>x.verdict.status==="violation");
            const uncertain=sheets.some(x=>x.verdict.status==="unknown");
            runs.push({start:lo,end,sheets,pageEnds:sheets.map(x=>x.verdict.end),
              continuation:JSON.stringify(sheets.map(s=>[s.verdict.first,s.verdict.end,s.foot,s.verdict.slices])),
              focusLoss:pieces.reduce((n,p)=>n+(paintedFocus.get(p)??0),0),
              proseCost:pieces.reduce((n,p)=>n+(paintedProse.get(p)??0),0),
              verdict:{status:locked?"protected":invalid?"violation":uncertain?"unknown":"pass",
                risk:sheets.reduce((n,x)=>n+x.verdict.risk,0),
                reasons:[...new Set(sheets.flatMap(x=>x.verdict.reasons))],
                satisfied:sheets.length===1?sheets[0].verdict.satisfied:[]}});
          }
        }
        const consumed=[...selected50.values()].sort((a,b)=>a.start-b.start);
        if(!assessment.measuredOnly)for(const next of [...consumed,{start:full50.blocks.length,end:full50.blocks.length}]){
          const end=next.start;
          if(end>start){
            const pagesInRun=printed.filter(p=>p.slideReview!.end>start&&p.slideReview!.first<end);
            const observations=pagesInRun.map(p=>p.slideReview!);
            if(observations[0]?.first===start&&observations.at(-1)?.end===end&&
                observations.every((v,j)=>v.first>=start&&v.end<=end&&
                  (!j||v.first<=observations[j-1].end))){
              const last=pagesInRun.at(-1)!;
              runs.push({start,end,pageEnds:observations.map(v=>v.end),
                sheets:pagesInRun.map(p=>({foot:p.direction52,verdict:p.slideReview!,optics:paintedOptics.get(p)})),
                continuation:JSON.stringify([last.direction52,last.slideReview?.slices?.length??0,
                  pagesInRun.map(p=>p.plan?.decision.grammar),book.entries.length]),
                verdict:{status:observations.some(v=>v.status==="violation")?"violation":observations.some(v=>v.status==="unknown")?"unknown":"pass",
                  risk:observations.reduce((n,v)=>n+v.risk,0),
                  reasons:[...new Set(observations.flatMap(v=>v.reasons))],
                  satisfied:observations.flatMap(v=>v.satisfied??[])}});
            }
          }
          start=next.end;
        }
        const refined=assessment.realize(runs,nativeTrial.prior);
        if(!refined.length)return;
        const chosen=refined.filter(x=>x.html);
        if(chosen.length===consumed.length&&chosen.every((e,k)=>e===consumed[k]))return;
        nativeTrial.undo();checkpoint=undefined;selected50.clear();
        for(const edge of chosen)selected50.set(edge.start,edge);
        installReplay(refined,0);
        bounds50=stops();boundary50=0;
        ledger52[0].resumes=(ledger52[0].resumes??0)+1;
        return true;
      };
      for (let i = 0; i <= full50.blocks.length; i++) {
        if(recoveredEnds.has(i)){
          flush(true);
          if(pending){commit(pending);pending=""}
          section=undefined;
        }
        // Closing every observed run here would turn a measurement into
        // an artificial break. Stage a still-open tail with its successor.
        const join=observing&&i===observing.end&&held&&!separate.has(i)&&through===i-1
          ?openTail(observing.sheets!,observedSheets(),firstBlock,selected50.get(i),rollbackFences,windows.get(i)):undefined;
        if(!join&&observing&&i===observing.end){
          flush(true);
          if(pending){commit(pending);pending=""}
          const actual=observedSheets();
          const same=actual.every(s=>s.verdict)&&agrees(observing.sheets!,actual);
          observing=undefined;
          if(!same){
            const retry=restoreComponent();
            if(retry!==undefined){i=retry-1;continue}
          }
        }
        if(i===full50.blocks.length){
          g=full50;flush(true);
          if(pending)commit(pending);
          if(priceNative()){i=-1;continue;}
          break;
        }
        if(!join&&checkpoint&&(i>=checkpoint.end||rollbackFences.has(i)))checkpoint=undefined;
        const until=windows.get(i);
        if(!join&&until!==undefined)checkpoint=journal(i,until);
        if(!join&&replay.has(i)){observedAt=pages.length;observing=replay.get(i)}
        while(bounds50[boundary50]<i)boundary50++;
        const limit=bounds50[boundary50]===i&&!selected50.has(i)?bounds50[boundary50+1]:bounds50[boundary50];
        // Native lookahead may consume the run of skipped blocks, but cannot
        // annex a selected successor before it gets its own measured turn.
        const size50=limit>i?limit:full50.blocks.length;
        if(g.blocks.length!==size50)section=undefined;
        g=limit>i&&limit<full50.blocks.length?{...full50,blocks:full50.blocks.slice(0,limit)}:full50;
        const b = g.blocks[i];
        activeBlock = through = i;
        if((forced.has(i)||passages?.fences.has(i)&&!reader?.columnTies.has(i))&&held)flush();
        if (!held && !pending.includes('class="evidence"')) firstBlock = i;
        const id = blockId(i);
        const nextBlock = g.blocks[i + 1];
        if (
          unified &&
          !held &&
          s.tier2Layouts &&
          !policy.pref.alternate &&
          b.kind === "flow" &&
          b.html.includes("asu-coalesced-lead") &&
          nextBlock
        ) {
          // Pair coalesced callout/Key Trigger lead with the following block
          // into an intentional thesis-first Callout Anchor + Body composition!
          let bodyMarkup = "";
          let ribbon = false;
          if (nextBlock.kind === "list" && !nextBlock.branches && nextBlock.items.length >= 2 && nextBlock.items.length <= 6) {
            const ir = classifyListIR(nextBlock.items, nextBlock.start !== null, g.name, []);
            bodyMarkup = ir
              ? renderListArchetype(ir)
              : "<ul>" + nextBlock.items.map((x) => "<li>" + x + "</li>").join("") + "</ul>";
            ribbon = !!ir && (ir.kind === "bento" || ir.kind === "timeline" || ir.kind === "kpi-strip");
          } else if (nextBlock.kind === "flow" && !/<(?:table|pre|img|svg)\b/i.test(nextBlock.html)) {
            bodyMarkup = '<div class="lead">' + nextBlock.html + "</div>";
          }
          if (bodyMarkup) {
            const splitHtml = renderCalloutSplit(b.html, bodyMarkup, ribbon);
            if (trial(pending + splitHtml)) {
              through = i + 1;
              decision.rule = ribbon ? "도입 콜아웃 리본 + 본문" : "콜아웃 앵커 + 본문 분할";
              decision.considered = decision.measured = 1;
              commit(pending + splitHtml);
              pending = "";
              i = through;
              continue;
            }
          }
        }
        if (
          unified &&
          !held &&
          s.tier2Layouts &&
          !policy.pref.alternate &&
          (b.kind === "code" || b.kind === "flow")
        ) {
          const codeRun = detectCodeSeries(g.blocks, i);
          if (codeRun) {
            const galleryCandidates: Array<{ html: string; end: number }> = [
              {
                html: renderCodeGallery(codeRun.snippets, codeRun.introHtml, codeRun.noteHtml),
                end: codeRun.end,
              },
            ];
            if (codeRun.noteHtml) {
              galleryCandidates.push({
                html: renderCodeGallery(codeRun.snippets, codeRun.introHtml),
                end: codeRun.end - 1,
              });
            }
            if (codeRun.snippets.length > 4) {
              const offset = codeRun.introHtml ? 1 : 0;
              galleryCandidates.push({
                html: renderCodeGallery(codeRun.snippets.slice(0, 4), codeRun.introHtml),
                end: i + offset + 4,
              });
            }
            let committedGallery = false;
            for (const cand of galleryCandidates) {
              if (trial(pending + cand.html)) {
                through = cand.end - 1;
                decision.rule = "연속 코드·프롬프트 고밀도 갤러리";
                decision.considered = galleryCandidates.length;
                decision.measured = 1;
                commit(pending + cand.html);
                pending = "";
                i = through;
                committedGallery = true;
                break;
              }
            }
            if (committedGallery) continue;
          }
        }
        if (
          unified &&
          !held &&
          s.tier2Layouts &&
          !policy.pref.alternate &&
          b.kind === "flow" &&
          !/^<h[1-6]\b/i.test(b.html) &&
          !/<(?:table|pre|img|svg)\b/i.test(b.html) &&
          plain(b.html).length <= 300 &&
          nextBlock?.kind === "code" &&
          nextBlock.lang !== "mermaid" &&
          nextBlock.lang !== "pele" &&
          nextBlock.text.split("\n").length <= 22
        ) {
          const tailNote =
            i + 2 === g.blocks.length - 1 &&
            g.blocks[i + 2]?.kind === "flow" &&
            !/^<h[1-6]\b|<(?:table|pre|img|svg|blockquote)\b/i.test((g.blocks[i + 2] as Extract<Block, { kind: "flow" }>).html) &&
            plain((g.blocks[i + 2] as Extract<Block, { kind: "flow" }>).html).length <= 280
              ? (g.blocks[i + 2] as Extract<Block, { kind: "flow" }>).html
              : undefined;
          const withNote = tailNote ? renderCodeSplit(b.html, nextBlock.text, nextBlock.lang, tailNote) : undefined;
          if (withNote && trial(pending + withNote)) {
            through = i + 2;
            decision.rule = "설명 + 코드 + 해설 통합 분할";
            decision.considered = decision.measured = 1;
            commit(pending + withNote);
            pending = "";
            i = through;
            continue;
          }
          const codeSplit = renderCodeSplit(b.html, nextBlock.text, nextBlock.lang);
          if (trial(pending + codeSplit)) {
            through = i + 1;
            decision.rule = "설명 + 코드 분할";
            decision.considered = decision.measured = 1;
            commit(pending + codeSplit);
            pending = "";
            i = through;
            continue;
          }
        }
        if (
          unified &&
          s.tier2Layouts &&
          !policy.pref.alternate &&
          b.kind === "flow" &&
          (/^<h[3-6]\b/i.test(b.html) ||
            (!held && nextBlock?.kind === "flow" && /^<h[3-6]\b/i.test(nextBlock.html)))
        ) {
          const canFlushForSub = !held || !/<\/h[1-6]>$/.test(held);
          if (canFlushForSub && /^<h[3-6]\b/i.test(b.html)) {
            const pair = detectSubheadVersus(g.blocks, i);
            if (pair) {
              const versusHtml = renderVersus(pair.sides);
              if (trial(pending + versusHtml)) {
                if (held) flush();
                through = pair.end - 1;
                decision.rule = "이항 소제목 대비 축";
                decision.considered = decision.measured = 1;
                commit(pending + versusHtml);
                pending = "";
                i = through;
                continue;
              }
            }
          }
          if (canFlushForSub) {
            const series = detectSubheadSeries(g.blocks, i);
            if (series) {
              const avgChars =
                series.cards.reduce((sum, c) => sum + c.chars, 0) / series.cards.length;
              const compact = avgChars <= 210 && !series.introHtml;
              const counts = chooseGridCounts(series.cards.length, compact);
              let committedGrid = false;
              for (const count of counts) {
                const slice = series.cards.slice(0, count);
                const gridHtml = renderCaseGrid(slice, series.sequential, series.introHtml);
                if (trial(pending + gridHtml)) {
                  if (held) flush();
                  through = slice[slice.length - 1].end - 1;
                  decision.rule = "다중 소제목 고밀도 그리드 (" + count + "건)";
                  decision.considered = counts.length;
                  decision.measured = 1;
                  commit(pending + gridHtml);
                  pending = "";
                  i = through;
                  committedGrid = true;
                  break;
                }
              }
              if (committedGrid) continue;
            }
          }
        }
        if (
          unified &&
          !held &&
          s.tier2Layouts &&
          !policy.pref.alternate &&
          b.kind === "flow" &&
          /^<p\b/i.test(b.html)
        ) {
          const chrono = detectChronologicalProse(g.blocks, i);
          if (chrono) {
            const tlHtml = renderTimeline(chrono.steps, false);
            if (trial(pending + tlHtml)) {
              through = chrono.end - 1;
              decision.rule = "연대기 산문 스파인";
              decision.considered = decision.measured = 1;
              commit(pending + tlHtml);
              pending = "";
              i = through;
              continue;
            }
          }
        }
        const picked=selected50.get(i);
        if(picked?.html){
          if(held){
            if(ledger52[i])ledger52[i].carry++;
            if(!join&&!trial(held+pending+picked.html))carryHeading();
          }
          const batch=await stageTask(picked,selected50,recoveryGaps,rollbackFences,
            {book,markup:"",first:firstBlock,prefix:""},async(picked,previous,offset)=>{
            const first=offset?picked.start:firstBlock;
            const prefix=offset?"":held+pending;
            const position=pages.length+offset;
            let markup=picked.html??"";
            const account=ledger52[picked.start];
            const drawings=picked.claims??(picked.figure?[picked.figure]:[]);
            const receipts:Array<()=>boolean>=[];
            const swaps:[string,string][]=[];
            const scales=new Map<string,Scale>();
            const staged=previous.book.trial();
            if(picked.shape.startsWith("s51-")||picked.shape==="s52-primary"||picked.shape==="s52-support"){
              for(let j=picked.start;j<picked.end;j++){
                const before=tableSlots.get(j);if(!before)continue;
                const now=await prepareSlot(j,staged,position);
                // Keys depend on occurrence order. A mismatched dry run is not
                // safe to install, so leave the range to native pagination.
                if(!now||before.tag!==now.tag||before.graphic!==now.graphic||!markup.includes(now.tag)){markup="";break}
              }
            }
            for(const fields of drawings){
              const entry=await staged.add(fields.spec,g.heading,fields.origin,position);
              if(fields.spec.domain&&!entry.hidden){
                if(entry.custom||!fields.spec.points||entry.current.labels.some((v,k)=>v!==fields.spec.labels[k])){markup="";break}
                scales.set(entry.key,{bounds:fields.spec.domain,points:fields.spec.points});
              }
              if(!entry.hidden&&!entry.custom){
                const permitted=fields.license&&authorize(fields.license,staged.options(entry.key).labels,entry.original.labels);
                receipts.push(()=>!!permitted&&receipt(area,permitted,entry.key));
              }
              let pic=compare50(entry.current,fields.id,fields.metric);
              if(entry.custom&&!entry.hidden){
                try{
                  const pictures=diagrams(entry.source,fields.id,d.font,d.base,Math.floor(d.width*.4),340);
                  pic=pictures[0]?.readable?pictures[0].html:"";
                }catch{pic=""}
              }
              if(!pic&&!entry.hidden)markup="";
              else{
                const at=fields.markup.indexOf(' data-measure=');
                const measure=fields.markup.slice(at,fields.markup.indexOf('" ',at+15)+1);
                swaps.push([fields.markup,entry.hidden?"":pic.replace("<figure ",()=>'<figure data-figure="'+entry.key+'" '+measure+' ')]);
              }
            }
            markup=transform(markup,swaps)??"";if(markup&&account)account.final++;
            if(markup&&trial(prefix+markup)&&verifiedGrid(area)&&insideBoard(area)&&geometry(area)&&receipts.every(valid=>valid())&&(picked.shape!=="s52-matrix"||onScale(area,scales))&&
                (!assessment||!reader||first===picked.start||!assessment.measuredOnly||join&&!offset)){
              if(assessment&&reader){
                if(picked.composition&&projectedRelation(picked as import("../../studies/document/planner").Choice,area)!==true)return;
                if(picked.optics?.length&&!preservesFocus(picked.optics,measureFocusAt(area,anchors,first,picked.end)))return;
                const final=assessSlide(pageIntent(first,picked.end),area,facetProofs,staticOutput);
                if(join&&!offset&&(!picked.verdict||!preservesJoin(join,picked.verdict,final)))return;
                if(final.status==="violation"||picked.verdict?.satisfied?.some(id=>!final.satisfied?.includes(id)))return;
              }
              return {book:staged,markup,first,prefix};
            }
            return undefined;
          });
          if(join&&batch.failed){
            // The trial book was never accepted. Close and verify the old
            // page on re-entry, then try the successor alone exactly once.
            separate.add(i);activeBlock=through=i-1;i--;continue;
          }
          if(!batch.failed){
            if(join)observing=undefined;
            for(const {edge,value} of batch.ready){
              const {markup,prefix,first,book:staged}=value;
              const account=ledger52[edge.start];
              activeBlock=edge.start;firstBlock=first;through=edge.end-1;
              reader?.ledger.count({...edge,html:markup,benefit:edge.benefit??0},"chosen");
              if(account)account.committed++;
              decision.rule="원문 묶음 · "+edge.shape;
              decision.measured=edge.measured??1;decision.considered=edge.considered??decision.measured;
              commit(prefix+markup,"body",through,!!assessment?.refine&&!prefix&&!!edge.html&&!edge.figure&&!edge.claims?.length);
              if(staged.entries.length)book.accept(staged);
              pending=held="";
            }
            i=through;continue;
          }
          const restart=checkpoint?.start??i;
          const suffix=assessment?.reject?.(batch.failed, checkpoint?.prior??pages.slice(-3).map(p=>p.direction52??""),restart);
          if(suffix?.length){
            checkpoint?.undo();checkpoint=undefined;
            for(const at of selected50.keys())if(at>=restart)selected50.delete(at);
            for(const edge of suffix)if(edge.html)selected50.set(edge.start,edge);
            installReplay(suffix,restart);
            bounds50=stops();boundary50=0;i=restart-1;continue;
          }
          if(assessment?.measuredOnly&&checkpoint){
            const retry=restoreComponent();
            if(retry!==undefined){i=retry-1;continue}
          }
          const next=bounds50[boundary50+1];
          if(next<full50.blocks.length){section=undefined;g={...full50,blocks:full50.blocks.slice(0,next)}}
        }
        const fallback=passages?.pages.get(i);
        const remaining=passages?.owned.has(i)&&passages.parts[i];
        const passage=fallback&&fallback.end<=g.blocks.length?fallback:
          remaining&&!assessment?.keep.has(i+1)&&!assessment?.keep.has(i)?{end:i+1,parts:[remaining]}:undefined;
        if(passage&&!held&&passage.end<=g.blocks.length){
          // The same physical trial and commit as the rest of the deck.
          // A grid that fails at reading size yields to individual paragraphs.
          const measure=(html:string)=>trial(pending+html);
          const page=fitParagraphs(passage,d.base,d.width,areaHeight,measure);
          if(page){
            through=passage.end-1;
            commit(pending+page);
            pending="";i=through;continue;
          }
          if(passage.parts.length>1){
            const singles=passage.parts.map((p,j)=>fitParagraphs({end:i+j+1,parts:[p]},
              d.base,d.width,areaHeight,j?trial:measure));
            if(singles.every((v):v is string=>!!v)){
              for(const [index,html] of singles.entries()){
                firstBlock=activeBlock=through=i+index;
                commit(pending+html);pending="";
              }
              i=through;continue;
            }
          }
        }
        if(b.clips&&b.onlyClip){
          carryHeading();
          for(const c of b.clips){
            const panel=videoPanel(c,escape);
            if(pending&&!trial(pending+panel)){commit(pending);pending="";}
            commit(pending+panel,"overview",i);
            pending="";
          }
          continue;
        }
        if (held && hasApproval(b) && choices.get(b)?.evidence?.through) {
          carryHeading();
          if (held) { flush(); firstBlock=i; }
        }
        if (modern && !policy.pref.pinned && (b.kind === "flow" || b.kind === "list") &&
            b.media?.some((m) => !m.unavailable)) {
          const caption = nextBlock?.kind === "flow" && paragraph(nextBlock) && !nextBlock.media?.length &&
            !nextBlock.semantics?.relations.length && plain(nextBlock.html).length <= 230
            ? nextBlock.html : "";
          carryHeading();
          const fit = fitMedia(b, pending, caption, area, trial);
          if (fit) {
            if (fit.paired) through = i + 1;
            if (fit.split) split(fit.html);
            else commit(fit.html, "overview");
            pending = "";
            if (fit.paired) i++;
            continue;
          }
        }
        // Resolve an authored table, caption and diagram as an interval
        // before a derived graphic can consume the table. An unsuccessful
        // join leaves the page cursor and the figure ledger untouched.
        if (modern && !held && !policy.pref.pinned && !policy.pref.alternate &&
            !policy.pref.hideAuto && density!=="sparse" && s.proseLayout!==false &&
            !g.semantic?.provisional && paragraph(b) && !controlLayout(s)) {
          const parts:string[]=[];
          let to=i, competing=false;
          for(;to<g.blocks.length&&parts.length<4;to++){
            const part=g.blocks[to];
            if(part.kind!=="flow"||!paragraph(part)||hasApproval(part)||part.restricted||
               part.clips?.length||part.media?.length||part.semantics?.graph?.callout||
               original.blocks[to].kind==="list")break;
            parts.push(part.html);
            competing ||= !!infer(part);
          }
          const next=g.blocks[to],caption=g.blocks[to+1],fence=g.blocks[to+2];
          if(competing&&parts.length>=2&&next?.kind==="table"&&caption?.kind==="flow"&&
              !hasApproval(caption)&&!caption.media?.length&&!caption.clips?.length&&
              !caption.restricted&&!caption.semantics?.graph?.callout&&fence?.kind==="code"&&
              !fence.restricted&&(fence.lang==="mermaid"||fence.lang==="pele")){
            const consumed=await composeRun(i,to,parts,true);
            if(consumed){i+=consumed-1;continue;}
          }
        }
        // A headline pending in the prose buffer belongs to the next visual
        // group. Test it in place so a rejected alternative never flushes it.
        const leadHeading =
          !!held &&
          /<\/h[1-6]>$/.test(held) &&
          !/<(?:p|li|pre|figure|table|blockquote)\b/.test(held);
        const hasSource = canSize && (density === "dense" || experimental) && (!held || leadHeading) && s.proseLayout !== false &&
          s.tier3BodyPolishing && !g.semantic?.provisional && (nextBlock || paragraph(b)) &&
          g.blocks.slice(i, i + 7).some(block => block.kind === "flow" ||
            (experimental && (block.kind === "list" || block.kind === "table")));
        if (!hasSource && modern && (!held || leadHeading) && !policy.pref.pinned &&
            !policy.pref.alternate && !g.semantic?.provisional &&
            s.proseLayout !== false && density !== "sparse" && nextBlock &&
            !g.blocks.slice(i,i+7).some(x=>x.kind==="code" && /^(?:pele|mermaid)$/.test(x.lang)) &&
            g.blocks.slice(i,i+7).some(x=>x.kind==="list" || x.kind==="table")) {
          const plan=structurePlan(g.blocks,i,choices,d,measures,
            areaHeight-(held || pending?134:0),canSize,blockId,
            (html)=>trial(held+pending+html),
            (end)=>(section??=sectionCosts(g.blocks,choices,width,d))[end].cost);
          if(plan){
            decision.considered=plan.considered;
            decision.measured=plan.measured;
            decision.rejected=plan.rejected;
            decision.rule="원문 순서와 목록 소속 유지 · "+plan.rows+"행 · 본문 "+plan.size+"px";
            typePlan={role:"body",weight:460,fontSize:plan.size,lineHeight:1.43,width:d.width,lines:0};
            through=plan.through;
            commit(held+pending+plan.html);
            i=through;
            held=pending="";
            continue;
          }
        }
        const boards = modern &&
          (!held || leadHeading) &&
          !policy.pref.pinned &&
          !policy.pref.alternate &&
          !g.semantic?.provisional &&
          s.proseLayout !== false &&
          (experimental || density !== "sparse" || (hasApproval(b) && !!choices.get(b)?.evidence?.through)) &&
          (paragraph(b) || b.kind === "table") &&
          nextBlock &&
          !policy.pref.hideAuto;
        if (boards || hasSource) {
          const plan = await mixedPlan({
            arm: experimental,
            trialSuffix: experimental === "D" ? trial : undefined,
            boards: !!boards,
            previous: pages.at(-1)?.plan,
            source: hasSource ? (limit, release, tableHandle, start = i) => {
              if (!limit || (reserved?.has(start) && release === undefined)) return [];
              const mayCompose = (index: number) => {
                const block = g.blocks[index];
                if (listMembers.has(index) || hasApproval(block) || block.superseded) return false;
                if (experimental && (block.restricted || block.semantics?.graph?.callout || block.clips?.length)) return false;
                if (release !== undefined && index < release) return true;
                if (tableHandle?.index === index && !reserved?.has(index)) return true;
                return !reserved?.has(index) && choices.get(block)?.mode !== "paired";
              };
              const window = {
                blocks: g.blocks, start, design: d, measures, id: blockId, advance: width, tableNote, tableHandle,
                available: areaHeight - (start === i && (held || pending) ? 134 : 0), mayCompose,
              };
              if (!experimental) return denseOptions(window, limit);
              const mixed = g.blocks.slice(start, start + 7).some(x => x.kind === "list" || x.kind === "table");
              const reserve = release !== undefined || tableHandle ? limit :
                mixed || density === "dense" ? Math.ceil(limit * .65) : density === "sparse" ? 0 : Math.floor(limit * .4);
              const grids = reserve ? denseOptions({ ...window, project: true }, reserve) : [];
              const passages = release === undefined ? passageOptions({
                ...window, width, arm: experimental, density, settings: s,
              }, limit - grids.length) : [];
              return [...grids, ...passages];
            } : undefined,
            measures,
            blocks: g.blocks,
            start: i,
            width,
            choices,
            policy,
            diagrams: s.autoDiagrams !== false,
            charts: s.autoChart !== false,
            design: d,
            heading: g.heading,
            page: pages.length,
            blockId,
            book,
            available: areaHeight,
            area,
            hasHeader: !!(held || pending),
            continuation: (end) => (section??=sectionCosts(g.blocks,choices,width,d,experimental ? density : undefined))[end].cost,
            probe: (at) => {
              const end=(section??=sectionCosts(g.blocks,choices,width,d))[at]?.end;
              if(!end || end<=at) return;
              const run=g.blocks.slice(at,end);
              // Exact original prose at the full frame width is the fallback
              // plan for an unadorned suffix. Never flatten another figure,
              // table, held heading or edited item to make a probe cheaper.
              if(!run.every(b=>b.kind==="flow" && paragraph(b) && !b.media?.length &&
                !choices.get(b)?.spec && !b.node?.proposals?.length)) return;
              const fit=trial(run.map(b=>b.kind==="flow"?b.html:"").join(""));
              const height=area.lastElementChild!.getBoundingClientRect().bottom -
                area.firstElementChild!.getBoundingClientRect().top;
              return {start:at,end,fit,height:Math.round(height)};
            },
            trial: (html) => trial(held + pending + html),
            auto: canSize,
          });
          if (plan) {
            decision.considered = plan.considered;
            decision.measured = plan.measured;
            decision.rejected = plan.rejected;
            if (plan.kind === "failed") {
              // Preserve trial evidence. The mandatory source paginator
              // may split an oversized atom but cannot restart composition.
              decision.rule = "조합 실측 후 원문 순서 유지";
              const owner = original.blocks[i];
              if (experimental) recovery = {
                arm: experimental, owner: owner.kind === "flow" && infer(b) ? "illustrate" : owner.kind,
                optional: { considered: plan.considered, measured: plan.measured },
                mandatory: { trials: 0, rejected: 0, final: 0 },
                continuation: false, split: false, total: 0,
              };
              try {
                if (owner.kind === "list") {
                  list(owner, true);
                  // A held last slice must not lend its spent allowance to
                  // the following source or lose its diagnostic attribution.
                  if (recovery) flush(true);
                } else if (b.kind === "table") await table(b, id, undefined, undefined, true);
                else if (b.kind === "flow" && !(await illustrate(b, id))) {
                  const raw = held + pending + b.html;
                  if (trial(raw)) commit(raw);
                  else split(raw);
                  held = pending = "";
                }
              } finally {
                recovery = undefined;
              }
              continue;
            }
            decision.rule = plan.reason;
            frontier = plan.frontier;
            through = plan.through;
            if (plan.kind === "source") {
              typePlan = { role: "body", weight: 460, fontSize: plan.size, lineHeight: 1.37, width: d.width, lines: 0 };
            ordinaryTypePlans.add(typePlan);
              commit(held + pending + plan.markup);
              if (plan.book) book.accept(plan.book);
            } else {
              const copy = area.querySelector<HTMLElement>(".v4-copy");
              typePlan = {
                role: g.blocks.slice(i, through + 1).some(b => b.kind === "table") ? "comparison" : "body",
                weight: 430,
                fontSize: plan.size,
                lineHeight: 1.4,
                width: Math.round(copy?.getBoundingClientRect().width ?? d.width),
                lines: Math.round((copy?.getBoundingClientRect().height ?? 0) / (plan.size * 1.4)),
              };
              proof = plan.proof;
              commit(held + pending + plan.markup, "chart");
              book.accept(plan.book);
            }
            i = through;
            held = pending = "";
            continue;
          }
        }
        if (
          modern &&
          !held &&
          density !== "sparse" &&
          !policy.pref.alternate &&
          b.kind === "list" &&
          !b.branches &&
          b.items.length >= 2 &&
          b.items.length <= 12 &&
          nextBlock?.kind === "table" &&
          nextBlock.rows.length <= 15 &&
          nextBlock.head.length <= 5
        ) {
          const before = i;
          activeBlock = through = ++i;
          firstBlock = before;
          if (
            await table(
              nextBlock,
              blockId(i),
              g.blocks[i + 1]?.kind === "code" ? g.blocks[i + 1] : undefined,
              b,
            )
          )
            i++;
          continue;
        }
        if (b.kind === "table") {
          if (
            await table(
              b,
              id,
              paragraph(g.blocks[i + 2]) ? undefined : g.blocks[i + 1],
            )
          )
            i++;
          continue;
        }
        if (b.kind === "list") {
          if (list(b, false, nextBlock)) i++;
          continue;
        }
        if (b.kind === "code") {
          if ((b.lang==="mermaid"||b.lang==="pele") && variant(s)==="E" && canSize &&
              density!=="sparse" && s.tier3BodyPolishing && s.proseLayout!==false &&
              s.autoDiagrams!==false && !policy.pref.hideAuto && !recovery && !frontier && !proof) {
            const joined=await besideDiagram({
              group:original,first:firstBlock,fence:i,limit:g.blocks.length,buffered:held+pending,
              protectedAt:j=>!(j===i-1&&j===native52.released)&&!!locked51(original.blocks[j],j),
            },book,pages.length,id,d,area,areaHeight,trial);
            if(joined){
              through=joined.last;
              decision.rule="원본 도식과 인접 문단의 실제 크기 확인";
              decision.considered=decision.measured=2;
              commit(joined.html,"overview",through);
              book.accept(joined.staged);
              held=pending="";
              i=through;
              continue;
            }
          }
          carryHeading();
          if (b.lang === "pele" || b.lang === "mermaid") {
            const entry = await book.add(
              { family: "mermaid", code: b.text, labels: [] },
              g.heading,
              b.text,
              pages.length,
            );
            const headingHeight =
              pending && trial(pending)
                ? area.lastElementChild!.getBoundingClientRect().bottom -
                  area.firstElementChild!.getBoundingClientRect().top +
                  26
                : 0;
            if (headingHeight > areaHeight * 0.5) {
              commit(pending);
              pending = "";
            }
            const baseDiagHeight = Math.max(
              220,
              Math.floor(areaHeight - (pending ? headingHeight + 28 : 0)) - 24,
            );
            let committedDiagram = false;
            for (const scaleH of [1, 0.84, 0.68]) {
              const targetH = Math.floor(baseDiagHeight * scaleH);
              if (targetH < 180) break;
              let pics: ReturnType<typeof diagrams>;
              try {
                pics = entry.hidden
                  ? []
                  : diagrams(
                      entry.source,
                      id,
                      d.font,
                      d.base,
                      d.width,
                      targetH,
                    );
              } catch {
                pics = [];
              }
              const pic = pics[0];
              if (pic && trial(pending + pic.html)) {
                commit(
                  pending + pic.html.replace(
                    "<figure ",
                    '<figure data-figure="' + entry.key + '" ',
                  ),
                  "overview",
                );
                pending = "";
                committedDiagram = true;
                break;
              }
            }
            if (committedDiagram) continue;
          }
          const lines = b.text.match(/[^\n]*\n|[^\n]+$/g) ?? [""];
          const pre = (at: number, n: number) =>
            "<pre><code>" +
            escape(lines.slice(at, at + n).join("")) +
            "</code></pre>";
          if (
            unified &&
            (nextBlock || held) &&
            lines.length <= 6 &&
            b.text.trim().length <= 280 &&
            trial(held + pending + pre(0, lines.length))
          ) {
            held += pending + pre(0, lines.length);
            pending = "";
            continue;
          }
          sequence(lines.length, pre, 80, "dense", (at) => pre(at, 1));
          continue;
        }
        const subheading = /^<h[1-6]>/.test(b.html);
        if (
          subheading &&
          modern &&
          density !== "sparse" &&
          !policy.pref.alternate &&
          s.tier2Layouts
        ) {
          const proposals = parallelNotes(g.blocks, i, density);
          let selected = false;
          for (const [idx, option] of proposals.entries()) {
            const mayJoin =
              held &&
              plain(held).length < 210 &&
              !/<(?:table|pre|figure)|class="tiles/.test(held);
            if (!mayJoin && held) flush();
            const markup = held + pending + option.html;
            if (!trial(markup)) continue;
            through = i + option.count * 2 - 1;
            decision.rule = option.rule;
            decision.considered = proposals.length;
            decision.measured = idx + 1;
            commit(markup);
            i = through;
            pending = held = "";
            selected = true;
            break;
          }
          if (selected) continue;
        }
        if (subheading && held && !/<\/h[1-6]>$/.test(held) && s.tier2Layouts)
          flush();
        if (
          s.proseLayout !== false &&
          /^<p><strong>[^<]+<\/strong><br>/.test(b.html)
        ) {
          const facts = [];
          for (const v of g.blocks.slice(i, i + 3)) {
            if (
              v.kind !== "flow" ||
              hasApproval(v) ||
              !/^<p><strong>[^<]+<\/strong><br>/.test(v.html)
            )
              break;
            facts.push("<div>" + v.html + "</div>");
          }
          const panel =
            '<article class="prose facts">' + facts.join("") + "</article>";
          if (facts.length > 1 && trial(held + pending + panel)) {
            through = i + facts.length - 1;
            commit(held + pending + panel);
            held = pending = "";
            i += facts.length - 1;
            continue;
          }
        }
        // A list projected as an inline caption is only a candidate. If a
        // composite or illustration cannot use it whole, return ownership to
        // the original list paginator before prose segmentation can split it.
        const owner = original.blocks[i];
        if (owner.kind === "list" && b.kind === "flow") {
          if (!(await illustrate(b, id))) list(owner);
          continue;
        }
        if (paragraph(b)) {
          if (
            canSize && allowPoster && !b.superseded && (!common||!lockedReading(b).fixed&&!lockedReading(b).quoted) &&
            g.blocks.length === 1 &&
            s.tier3BodyPolishing &&
            !infer(b) &&
            !/<(?:code|img|math|br)\b/.test(b.html)
          ) {
            const role = common ? displayRole(plain(b.html)) : focalRole(plain(b.html));
            if (
              role &&
              (common || role !== "statement" || density !== "dense") &&
              focus(b.html, role, pending)
            )
              continue;
          }
          const following = g.blocks[i + 1];
          if (
            modern &&
            s.proseLayout !== false &&
            density !== "sparse" &&
            !held &&
            !infer(b)
          ) {
            const passages: string[] = [];
            let to = i;
            while (
              to < g.blocks.length &&
              original.blocks[to].kind !== "list" && paragraph(g.blocks[to]) &&
              !hasApproval(g.blocks[to]) &&
              !infer(g.blocks[to]) &&
              passages.length < 4
            ) {
              passages.push(
                (g.blocks[to] as Extract<Block, { kind: "flow" }>).html,
              );
              to++;
            }
            const next = g.blocks[to];
            const consumed = await composeRun(i, to, passages);
            if (consumed) {
              i += consumed - 1;
              continue;
            }
            if (
              passages.length >= 2 &&
              next?.kind === "table" &&
              next.rows.length <= 4 &&
              next.head.length > 2 &&
              next.head.length <= Math.floor(d.width / (d.base * 4.6))
            ) {
              const last = passages[passages.length - 1];
              const rest = passages.slice(0, -1).join("");
              const metric = /<strong>|\d[\d,.]*\s*(?:%|[가-힣]|[a-z])/i.test(
                last,
              );
              const panel =
                '<article class="study" data-grammar="evidence"><div>' +
                rest +
                "</div><aside>" +
                last +
                "</aside></article>";
              const lead =
                '<article class="study focus" data-grammar="feature"><div>' +
                passages[0] +
                "</div><aside>" +
                passages.slice(1).join("") +
                "</aside></article>";
              const choices =
                metric !== !!policy.pref.alternate
                  ? [panel, lead]
                  : [lead, panel];
              const chosen = choices.find(
                (v) =>
                  trial(pending + v) &&
                  area.scrollHeight <= areaHeight + 1 &&
                  area.lastElementChild!.getBoundingClientRect().height +
                    d.base * (next.rows.length + 1) * 2.1 +
                    120 <
                    areaHeight,
              );
              if (chosen) {
                decision.rule =
                  "설명 " + passages.length + "개와 바로 뒤의 원표";
                through = to - 1;
                held = pending + chosen;
                pending = "";
                i = to - 1;
                continue;
              }
            }
          }
          if (
            modern &&
            following?.kind === "code" &&
            /^(?:pele|mermaid)$/.test(following.lang)
          ) {
            const spec = inferDiagram(plain(b.html));
            if (
              spec?.family === "flowchart" &&
              depicts(spec.labels, following.text)
            ) {
              const caption = '<div class="evidence">' + b.html + "</div>";
              carryHeading();
              if (
                trial(pending + caption) &&
                area.lastElementChild!.getBoundingClientRect().height <
                  areaHeight * 0.28
              ) {
                pending += caption;
                decision.rule = "원문 절차와 같은 항목을 포함한 명시 도식";
                continue;
              }
            }
          }
          const packed = await flows(i);
          if (packed) {
            i += packed - 1;
            continue;
          }
          if (await illustrate(b, id)) continue;
          if(native52.attempt===i&&native52.entries===book.entries.length){
            const lease=locked51(b,i);
            if(lease?.kind==="paired"&&lease.length===1)native52.released=i;
          }
          const beforeTable =
            g.blocks[i + 1]?.kind === "table" &&
            width(b.html) <= d.width * 3.15;
          if (
            beforeTable &&
            held &&
            !/<\/h[1-6]>$/.test(held) &&
            width(held) > d.width * 1.6
          )
            flush();
          if (!beforeTable && s.proseLayout !== false) {
            const parts = [b.html];
            let end = i + 1;
            while (
              end < g.blocks.length &&
              original.blocks[end].kind !== "list" && paragraph(g.blocks[end]) &&
              !hasApproval(g.blocks[end]) &&
              !infer(g.blocks[end])
            ) {
              parts.push(
                (g.blocks[end] as Extract<Block, { kind: "flow" }>).html,
              );
              end++;
            }
            if (
              s.tier3BodyPolishing &&
              parts.length === 2 &&
              /^<p><em>[^<]+<\/em><\/p>$/.test(parts[0])
            ) {
              const profile =
                '<article class="prose profile"><div>' +
                parts[0] +
                "</div><div>" +
                parts[1] +
                "</div></article>";
              if (trial(held + pending + profile)) {
                through = end - 1;
                commit(held + pending + profile);
                held = pending = "";
                i = end - 1;
                continue;
              }
            }
            const total = parts.reduce((sum, html) => sum + width(html), 0);
            if (
              total > Math.min(d.width * 2.05, d.base * 108) ||
              parts.length >= 3
            ) {
              through = end - 1;
              speak(parts);
              i = end - 1;
              continue;
            }
          }
        }
        const lead =
          g.blocks.length === 1 && !b.superseded &&
          s.tier3BodyPolishing &&
          width(b.html) < d.width * 2.4;
        const large = '<div class="lead">' + b.html + "</div>";
        const html = lead && trial(pending + large) ? large : b.html;
        if (held && !trial(held + html)) carryHeading();
        if (pending && !trial(pending + html)) {
          split(pending + html);
          pending = "";
          continue;
        }
        if (!trial(html)) split(html);
        else {
          held += pending + html;
          pending = "";
        }
      }
      copies?.restore();
      if(companions.size){
        // Preserve the page object behind every editable figure. Renumber the
        // printed folios and editor references only after ordering is final.
        inserting=true;
        const before=pages.slice(startPage);
        const attached=new Map<number,Page[]>();
        for(const [index,anchor] of companions){
          for(const clip of g.blocks[index].clips??[]){
            firstBlock=activeBlock=through=index;
            commit(videoPanel(clip,escape),"overview",index);
            const list=attached.get(anchor)??[];
            list.push(pages.pop()!);
            attached.set(anchor,list);
          }
        }
        pages.length=startPage;
        const positions=new Map<number,number>();
        for(const [index,page] of before.entries()){
          const was=startPage+index;
          positions.set(was,pages.length);
          pages.push(page,...(attached.get(was)??[]));
        }
        for(let pos=startPage;pos<pages.length;pos++){
          pages[pos].html=pages[pos].html.replace(/(<div class="folio">)\d+(?=<\/div>)/,(_,opening:string)=>opening+String(pos+1).padStart(2,"0"));
        }
        for(const entry of book.entries)if(entry.group===group)entry.page=positions.get(entry.page)??entry.page;
      }
    }
    settle(pages, (p, html, frame) => {
      const sheet = fragment(doc, html).firstElementChild!;
      doc.body.replaceChildren(sheet);
      const content = sheet.querySelector<HTMLElement>(".area")!;
      if (!inBounds(content) || typeof measure(content, frame) === "string") return false;
      if(p.slideReview){
        const prior=p.slideReview;
        const current=slideIntent(groups[p.group],prior.first,prior.end,prior.slices);
        const updated=finalReview(bindings.get(p.group)?.(current)??current,content,proofsByGroup.get(p.group),prior.status==="protected",staticOutput);
        if(updated.status==="violation"||prior.status==="pass"&&updated.status!=="pass")return false;
        if(prior.satisfied?.some(id=>!updated.satisfied?.includes(id)))return false;
        p.slideReview=updated;
        if(p.direction52?.startsWith("columns:"))p.direction52=tableTrack(groups[p.group],updated.first,updated.end,content);
      }
      if (p.plan?.resolved) {
        const { boxes, height } = pageGeometry(content);
        p.plan.boxes = p.plan.resolved.boxes = boxes;
        p.plan.decision.height = height;
        p.plan.resolved.occupancy = measureOccupancy(content);
        captureIdentity(p, content);
      }
      return true;
    });
    return pages;
  } finally {
    probe.remove();
  }
}
