import type { makeElement } from "./dom";
/** A part uses physical slide coordinates after all text edits, transforms and pagination.
 * No note text or executable input is included in the video description. */
type Box = [number, number, number, number];
type Role =
  | "cap"
  | "rule"
  | "rail"
  | "spine"
  | "section"
  | "folio"
  | "header"
  | "cell"
  | "row"
  | "card"
  | "metric"
  | "poster"
  | "step"
  | "bullet"
  | "block"
  | "quote"
  | "note"
  | "photo"
  | "code"
  | "bar"
  | "diagram"
  | "subhead"
  | "mark"
  | "cover";
type Diagram = {
  kind: string;
  parts: Box[];
  lines: number[][];
  nodeTimes?: number[];
  effects?: string[];
  lineTimes?: number[];
  span?: number;
  circle?: Box;
};
export type Part = {
  role: Role;
  box: Box;
  start: number;
  ms: number;
  sign?: number;
  together?: boolean;
  edge?: string;
  color?: string;
  diagram?: Diagram;
};
export type MotionPlan = {
  brand: string;
  dark: boolean;
  parts: Part[];
  duration: number;
};
type Paint = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;

// All runtime helpers live in the factory. Its source also travels inside offline HTML.
export function motionEngine() {
  const clamp = (n: number) => Math.min(1, Math.max(0, n));
  const round = (n: number) => Math.round(n * 100) / 100;
  function measure(sheet: HTMLElement, deferredPaths?: Map<HTMLElement, () => void>) {
    const win = sheet.ownerDocument.defaultView!;
    const page = sheet.getBoundingClientRect(),
      scale = 1920 / page.width;
    const box = (e: Element): Box => {
      const r = e.getBoundingClientRect();
      return [
        round((r.left - page.x) * scale),
        round((r.top - page.y) * scale),
        round(r.width * scale),
        round(r.height * scale),
      ];
    };
    const brand =
      ["spectrum", "hallym", "bloom", "mono", "oxide"].find((b) =>
        sheet.classList.contains(b),
      ) ?? "signature";
    const bloom = brand === "bloom",
      hallym = brand === "hallym",
      spectrum = brand === "spectrum";
    const parts: Part[] = [],
      targets: HTMLElement[] = [];
    const plan: MotionPlan = {
      brand,
      dark: sheet.classList.contains("dark"),
      parts,
      duration: 0,
    };
    const css = (e: Element, p?: string) => win.getComputedStyle(e, p);
    // Hidden edit slots still occupy their full grid box. Check ancestors as
    // well, since an invisible group can contain individually visible children.
    const visibility = new WeakMap<Element, boolean>();
    function visible(e: Element): boolean {
      const known = visibility.get(e);
      if (known !== undefined) return known;
      const style = css(e);
      const show = !e.matches("[hidden],[inert]") &&
        style.display !== "none" && style.visibility === "visible" &&
        Number(style.opacity) > 0 &&
        (e === sheet || !e.parentElement || visible(e.parentElement));
      visibility.set(e, show);
      return show;
    }
    const all = (q: string) =>
      Array.from(sheet.querySelectorAll<HTMLElement>(q)).filter(visible);
    const accent = css(sheet).getPropertyValue("--accent").trim();
    function add(
      e: HTMLElement,
      role: Role,
      start: number,
      ms: number,
      rect = box(e),
      extra: Partial<Part> = {},
    ) {
      if (!rect.every(Number.isFinite) || rect[2] <= 0 || rect[3] <= 0 || !visible(e)) return;

      if (role === "block" && (e.closest("[data-r6-line]") || e.matches("[data-r6-body]") ||
          e.querySelector(":scope > p[data-r6-body]") || e.matches("p[data-r6-whole]") || e.querySelector("p[data-r6-whole]"))) {
        start = 70; ms = 265; extra = {...extra,together:true};
      }
      start = Math.min(810, Math.round(start));
      ms = Math.min(1200 - start, Math.round(ms));
      targets.push(e);
      parts.push({ role, box: rect, start, ms, ...extra });
      plan.duration = Math.max(plan.duration, start + ms);
    }
    const gap = (i: number, n: number, span = 220) =>
      Math.round(i * Math.min(64, span / Math.max(1, n - 1)));
    const hasTitle = !!sheet.querySelector(".headline,.asu-topic,.hero");
    const intro = hasTitle ? 75 : 30;
    for (const e of all(".hero,.headline,.asu-topic,.running,.folio")) {
      const [x, y, w, h] = box(e),
        style = css(e, "::before"),
        s = css(e);
      const f = e.offsetWidth ? w / e.offsetWidth : 1;
      const cap = e.matches(".hero,.headline,.asu-topic"),
        folio = e.matches(".folio");
      if (style.display !== "none" && style.content !== "none") {
        const width = parseFloat(style.width) * f,
          height = parseFloat(style.height) * f;
        const left = x + parseFloat(s.paddingLeft) * f;
        add(
          e,
          cap ? "cap" : folio ? "folio" : "section",
          folio ? 180 : 0,
          cap ? 255 : 230,
          [left, cap ? y : y + (h - height) / 2, width, height],
          { edge: "before", color: accent, sign: e.matches(".hero") ? 1 : 0 },
        );
      }
      if (e.matches(".headline,.asu-topic,.running")) {
        const t = parseFloat(s.borderBottomWidth) * f;
        if (t >= 0.8) {
          add(
            e,
            "rule",
            e.matches(".running") ? 0 : hallym ? 0 : 32,
            e.matches(".running") ? 210 : 270,
            [x, y + h - t, w, t],
            {
              edge: "bottom",
              color: s.borderBottomColor,
            },
          );
        }
      }
      if (e.matches(".hero")) add(e, "cover", 25, 520);
    }
    // Preserve real rules. Only their paint is replaced while growing.
    function border(
      e: HTMLElement,
      side: "left" | "top" | "bottom",
      start: number,
    ) {
      const [x, y, w, h] = box(e),
        s = css(e),
        f = e.offsetWidth ? w / e.offsetWidth : 1;
      const t = parseFloat(s.getPropertyValue("border-" + side + "-width")) * f;
      if (t < 2.2) return;
      add(
        e,
        side === "left" ? "rail" : "spine",
        start,
        265,
        side === "left"
          ? [x, y, t, h]
          : [x, side === "bottom" ? y + h - t : y, w, t],
        { edge: side, color: s.getPropertyValue("border-" + side + "-color") },
      );
    }
    const atom = ".item,.cluster,.asu-case-card,.asu-code-card,.asu-bento-card,.asu-callout-anchor,blockquote,.table-note,.diagram,pre,table,.prose";
    all("blockquote,.table-note,.asu-cluster-note,.asu-gallery-note,.asu-case-intro,.asu-gallery-intro")
      .filter((e) => !e.parentElement!.closest(atom))
      .forEach((e, i, a) => {
        const note = e.matches(".table-note,.asu-cluster-note,.asu-gallery-note"),
          t = note ? 190 : intro + gap(i, a.length, 160);
        border(e, "left", t);
        add(e, note ? "note" : "quote", t + 36, 285);
      });
    const headings = all(
      ".area>h1,.area>h2,.area>h3,.area>h4,.area>h5,.area>h6,.preface> :is(h1,h2,h3,h4,h5,h6)",
    );
    headings.forEach((e, i, a) => {
      const t = gap(i, a.length, 130);
      border(e, "left", t);
      add(e, "subhead", t + 20, 245);
    });
    // The same entry plan drives live playback, replay and video. Target
    // each meaningful part once, never a parent and a child together.
    const readings = all(".asu-voice-layout .asu-introduction>p,.asu-voice-layout .asu-utterance,.asu-coda .asu-example-intro,.asu-coda .asu-expression,.asu-coda .asu-insight,.asu-prose-view [data-prose-part],.asu-linked-list>p,.asu-linked-list li,.asu-measure>div>p,.asu-measure aside,.asu-passages>p,.asu-sequence>div,.asu-passage:not(.asu-sequence)>p,.asu-lead>p,.asu-editorial>p,.schema-map>[role=listitem]");

    // A premise and a qualifier share one appearance. Only separately
    // readable rows are staggered. Text is never clipped mid-negation.
    const revealGroups=readings.map(e=>{
      const surface=e.closest<HTMLElement>('.r6[data-r6-sync]');
      if(!surface)return e;
      if(surface.matches('.r6-between,.r6-limits,.r6-range,.r6-modifiers,.r6-relay,.r6-turn,.r6-exception,.r6-reported,.r6-questions,.r6-pivot,.r6-continuity,.r6-amounts,.r6-actions,.r6-activities')||
         surface.querySelector('.tail,.closing,.head'))return surface;
      return e.closest<HTMLElement>('.r6-record,.r6-exchange,.r6-set,.r6-two,.r6-example-field,.r6-bunch,.r6-lines,.r6-staves')??e;
    });
    const groupOrder=[...new Set(revealGroups)];
    readings.forEach((e,i,a)=>{
      const kind=e.dataset.prosePart;
      const role=kind==="step"?"step":kind==="member"||kind==="left"||kind==="right"?"card":
        e.matches("li,[role=listitem]")?"bullet":e.matches("aside")?"note":"block";

      const together=!!e.closest('.r6[data-r6-sync],.asu-prose-view[data-r6-whole-sequence]');
      const t=together?intro+gap(groupOrder.indexOf(revealGroups[i]),groupOrder.length,180):intro+gap(i,a.length,220);
      for(const edge of ["left","top"] as const)border(e,edge,t);
      add(e,role,t+16,together?220:role==="step"?240:275,box(e),{...(together?{together:true}:{}),sign:kind==="left"?-1:kind==="right"?1:0});
    });
    for (const strip of all(".asu-kpi-strip")) border(strip, "top", intro);
    const cards = all(".tiles>.item,.clusters>.cluster,.branch-list>div,.asu-bento>.asu-bento-card,.asu-kpi-strip>.asu-kpi,.asu-versus>.asu-versus-col,.asu-timeline>.asu-step,.asu-ledger>.asu-ledger-row,.asu-case-grid>.asu-case-card,.asu-code-grid>.asu-code-card,.asu-callout-layout>[data-role],.asu-code-split>.asu-code-copy,.asu-code-split>.asu-code-frame");
    const pivot = cards.find((e) => e.matches(".key,.is-key,.is-focus")) ?? cards[0];
    const order = cards.slice().sort((a, b) => {
      if (a === b) return 0;
      if (a === pivot) return -1;
      if (b === pivot) return 1;
      if (!bloom || a.closest(".steps,.entries,.flat,.asu-timeline,.asu-ledger,.asu-versus,.asu-code-split")) return 0;
      const distance = (e: HTMLElement) =>
        Math.hypot(
          e.offsetLeft - pivot.offsetLeft,
          e.offsetTop - pivot.offsetTop,
        );
      return distance(a) - distance(b);
    });
    order.forEach((e, i, a) => {
      const kind: Role =
        e.matches(".asu-kpi")
          ? "metric"
          : e.matches(".asu-ledger-row") || (e.closest(".flat,.entries") && !e.closest(".ordered"))
            ? "bullet"
            : e.matches(".asu-step") || e.closest(".steps,.ordered,.flat")
              ? "step"
              : e.matches(".asu-callout-anchor")
                ? "quote"
                : e.matches(".asu-code-frame")
                  ? "code"
                  : "card";
      const t = intro + gap(i, a.length, kind === "step" || kind === "bullet" ? 210 : 225);
      if (e.matches(".cluster,.asu-case-card,.asu-code-card,.asu-versus-col,.asu-step")) {
        border(e, "top", t);
      } else if (e.matches(".asu-code-copy,.asu-callout-anchor")) {
        border(e, "left", t);
      }
      const versusLeft = e.matches(".asu-versus-col:first-child,.asu-code-copy");
      const versusRight = e.matches(".asu-versus-col:last-child,.asu-code-frame");
      add(
        e,
        kind,
        t,
        kind === "card" ? 315 : kind === "metric" ? 300 : kind === "code" ? 305 : 255,
        box(e),
        {
          sign: versusLeft
            ? -1
            : versusRight || e.matches(".key,.is-key,.is-focus,.is-accent")
              ? 1
              : 0,
        },
      );
    });
    for (const poster of all(".v4-poster")) {
      const [px, py, pw] = box(poster),
        pStyle = css(poster, "::before"),
        pBox = css(poster);
      const f = poster.offsetWidth ? pw / poster.offsetWidth : 1;
      if (pStyle.display !== "none" && pStyle.content !== "none") {
        const bw = parseFloat(pStyle.width) * f,
          bh = parseFloat(pStyle.height) * f;
        add(
          poster,
          "cap",
          20,
          280,
          [px + parseFloat(pBox.paddingLeft) * f, py, bw, bh],
          { edge: "before", color: accent, sign: 1 },
        );
      }
      border(poster, "left", 30);
      add(poster, "poster", 55, 390);
    }
    all(
      ".v5-dense>.v4-cell:not(.v4-tab),.v4-sub,.v4-caption,.area>[data-section-label],.v4-story>div,.v4-copy>div,.v4-notes,.v4-values>div,.prose>div,.area>.prose.solo,.area>.prose.basic,.lead,.evidence,.area>p:not(.asu-coda),.preface>p,.long-item,.area>ul>li,.area>ol>li,.record",
    )
      .filter(
        (e) =>
          !e.closest(".item,.cluster,.asu-case-card,.asu-code-card,.asu-bento-card,.asu-callout-anchor,.asu-callout-main") &&
          !e.closest(".r6[data-r6-sync],.asu-prose-view[data-r6-whole-sequence]") &&
          !e.parentElement?.matches(".prose.solo,.prose.basic") &&
          !e.querySelector("img,blockquote,pre,table,.diagram,.table-note,.asu-arch"),
      )
      .forEach((e, i, a) => {
        const parent = e.parentElement!,
          idx = Array.from(parent.children).indexOf(e);
        const strataBody = parent.matches(".v4-story.strata") && idx > 0;
        const turnBeat =
          idx > 0 &&
          parent.matches(".resolve,.thesis,.afterword,.continuation,.pivot,.verdict");
        const t =
          intro +
          gap(i, a.length, 210) +
          (strataBody ? 70 : turnBeat ? 75 : 0);
        const reverse = parent.matches(".contrast") && idx === 0;
        for (const edge of ["left", "top", "bottom"] as const)
          border(e, edge, t);
        const role: Role = e.matches("li,.long-item")
          ? "bullet"
          : parent.matches(".facts,.ask,.resolve,.v4-values,.ledger,.three") || strataBody
            ? "card"
            : parent.matches(".thesis,.afterword,.focus") && (idx > 0 || parent.matches(".focus"))
              ? "quote"
              : "block";
        add(e, role, t + 20, 305, box(e), {
          sign: reverse ? -1 : parent.matches(".contrast,.pivot,.verdict") && idx > 0 ? 1 : 0,
        });
      });
    for (const table of all(".area table").filter(
      (e) => !e.closest(".item,blockquote,.prose"),
    )) {
      const rows = Array.from(table.querySelectorAll<HTMLElement>("tbody>tr"));
      const cols = table.querySelectorAll("thead th").length;
      const continued =
        !!Number(table.dataset.panel) ||
        (!!rows[0] && !rows[0].dataset.row?.endsWith("-0"));
      const small =
        !continued &&
        !table.hasAttribute("data-divided") &&
        rows.length <= 4 &&
        cols <= 5 &&
        rows.length * cols <= 16;
      if (!continued)
        Array.from(table.querySelectorAll<HTMLElement>("thead th")).forEach(
          (e, i) => {
            add(e, "header", Math.round((i * 65) / Math.max(1, cols - 1)), 165);
          },
        );
      rows.forEach((row, i) => {
        if (small) {
          Array.from(row.children).forEach((child, j) => {
            const u = i / Math.max(rows.length - 1, 1),
              v = j / Math.max(cols - 1, 1);
            const phase = bloom
              ? Math.hypot(u - 0.5, v - 0.5) * 1.4
              : spectrum
                ? (i + j) / Math.max(1, cols + rows.length - 2)
                : hallym
                  ? (j * rows.length + i) / Math.max(1, cols * rows.length - 1)
                  : 0.68 * u + 0.32 * v;
            add(
              child as HTMLElement,
              "cell",
              60 + Math.round(180 * phase),
              195,
              box(child),
              { sign: j % 2 ? -1 : 1 },
            );
          });
        } else {
          const t = (continued ? 5 : 85) + gap(i, rows.length, 195);
          const r = box(row);
          // A repeated key column in a split panel stays readable throughout.
          if (continued && cols > 1 && row.firstElementChild) {
            const dx = box(row.firstElementChild)[2];
            r[0] += dx;
            r[2] -= dx;
          }
          add(row, "row", t, 195, r, { sign: continued && cols > 1 ? 1 : 0 });
        }
      });
    }
    all(".track i").filter((e) => e.style.opacity !== "0").forEach((e, i, a) => {
      const zero = e.parentElement?.querySelector<HTMLElement>("b");
      add(e, "bar", intro + gap(i, a.length, 210), 360, box(e), {
        sign:
          zero && parseFloat(e.style.left) < parseFloat(zero.style.left)
            ? -1
            : 1,
      });
    });
    all(".track > .asu-endpoint").forEach((e, i, a) =>
      add(e, "block", intro + gap(i, a.length, 210), 235),
    );
    all(".area pre,.area img")
      .filter((e) => !e.parentElement?.closest(atom) && !e.closest(".asu-code-frame"))
      .forEach((e) => add(e, e.matches("img") ? "photo" : "code", intro, 330));
    all(".area mark,.area>p>strong,.lead strong")
      .filter((e) => !e.closest(atom) && e.getClientRects().length === 1)
      .forEach((e, i, a) => add(e, "mark", 215 + gap(i, a.length, 160), 220));
    for (const e of all(".area .diagram,.area .viz")) {
      const r = box(e),
        svg = e.querySelector("svg");
      const d: Diagram = { kind: "figure", parts: [], lines: [] };
      if (svg && (e.dataset.detail === "0" || e.dataset.viz)) {
        const kind =
          (e.dataset.viz || svg.getAttribute("data-viz"))?.split(":")[1] ??
          svg.getAttribute("aria-roledescription") ??
          "";
        const vparts = Array.from(
          svg.querySelectorAll<SVGElement>("[data-vm]"),
        );
        if (
          vparts.length &&
          !svg.hasAttribute("data-network") &&
          !svg.querySelector(".pele-slices") &&
          kind !== "timeline"
        ) {
          d.kind = kind;
          d.effects = [];
          d.nodeTimes = [];
          const seq = vparts
            .map((el) => ({ el, rect: box(el) }))
            .filter((z) => z.rect[2] > 0 && z.rect[3] > 0);
          if (seq.length <= 150) {
            for (const [
              j,
              {
                el,
                rect: [x, y, w, h],
              },
            ] of seq.entries()) {
              d.parts.push([
                round(x - r[0] - 2),
                round(y - r[1] - 2),
                w + 4,
                h + 4,
              ]);
              d.effects.push(el.getAttribute("data-ve") ?? "");
              const at=Number(el.dataset.traceTime);
              const paired=e.dataset.variant==="before-after-two-up";
              const step=paired?Number(el.dataset.vi):j;
              const fraction=Number.isFinite(at)?at:step/Math.max(1,(paired?seq.length/2:seq.length)-1);
              d.nodeTimes.push(round(.62*fraction));
            }
          }
          add(e, "diagram", intro, 640, r, { diagram: d });
          continue;
        }
        const nodes = Array.from(
          svg.querySelectorAll(
            kind === "timeline"
              ? ".pele-period,.pele-node,[data-vm]"
              : ".pele-node",
          ),
        );
        const edges = Array.from(
          svg.querySelectorAll<SVGPathElement>(
            "path.pele-axis,.pele-edge>path:not(.pele-marker),path.pele-edge",
          ),
        );
        const slices = svg.querySelector(".pele-slices");
        if (slices) {
          d.kind = "pie";
          const [x, y, w, h] = box(slices);
          d.circle = [
            round(x - r[0] + w / 2),
            round(y - r[1] + h / 2),
            Math.max(w, h) / 2 + 3,
            0,
          ];
          for (const legend of Array.from(
            svg.querySelectorAll(".pele-legend-item"),
          )) {
            const [lx, ly, lw, lh] = box(legend);
            d.parts.push([lx - r[0], ly - r[1], lw, lh]);
          }
        } else if (nodes.length && nodes.length <= 32 && edges.length <= 48) {
          // A cycle or an undirected graph has no unambiguous playback order.
          const depth = Number(svg.getAttribute("data-depth"));
          if (svg.hasAttribute("data-network") && !depth) {
            add(e, "diagram", intro, 640, r, { diagram: d });
            continue;
          }
          d.kind = kind;
          const root = nodes.findIndex((n) => n.matches(".pele-root"));
          if (root > 0) nodes.unshift(...nodes.splice(root, 1));
          if (depth > 0) {
            d.nodeTimes = nodes.map(
              (n) => (0.68 * Number(n.getAttribute("data-level"))) / depth,
            );
            d.lineTimes = [];
            d.span = 0.12 + 0.68 / depth;
          }
          // Video always needs the canvas geometry. The player only needs it
          // when the original SVG cannot animate, including a partial failure.
          const trace = () => {
            for (const node of nodes) {
              const [x, y, w, h] = box(node);
              d.parts.push([
                round(x - r[0] - 2),
                round(y - r[1] - 2),
                w + 4,
                h + 4,
              ]);
            }
            for (const path of edges) {
              const tx = path.getScreenCTM(),
                len = path.getTotalLength();
              if (!tx || !len) continue;
              const pts: number[] = [];
              for (let i = 0; i <= 12; i++) {
                const p = path
                  .getPointAtLength((len * i) / 12)
                  .matrixTransform(tx);
                pts.push(
                  round((p.x - page.x) * scale - r[0]),
                  round((p.y - page.y) * scale - r[1]),
                );
              }
              d.lineTimes?.push(
                0.07 +
                  (0.68 *
                    Number(
                      path.closest(".pele-edge")?.getAttribute("data-level"),
                    )) /
                    depth,
              );
              d.lines.push(pts);
            }
          };
          if (deferredPaths && depth > 0) deferredPaths.set(e, trace);
          else trace();
        }
      }
      add(e, "diagram", intro, 640, r, { diagram: d });
    }
    return { plan, targets };
  }

  // A union of local shapes works as a CSS clip in Chromium and as a Canvas path
  // in the compositor. No graph text needs to be copied or drawn with a second font.
  function diagramPath(d: Diagram, t: number, w: number, h: number) {
    if (t >= 0.965) return "";
    let path = "M0 0";
    function rect(x: number, y: number, a: number, b: number) {
      if (a > 0 && b > 0)
        path += "M" + x + " " + y + "h" + a + "v" + b + "h" + -a + "Z";
    }
    if (d.circle) {
      const [x, y, r] = d.circle,
        a = Math.PI * 2 * clamp(t * 1.04);
      path +=
        "M" +
        x +
        " " +
        y +
        "v" +
        -r +
        "A" +
        r +
        " " +
        r +
        " 0 " +
        (a > Math.PI ? 1 : 0) +
        " 1 " +
        (x + r * Math.sin(a)) +
        " " +
        (y - r * Math.cos(a)) +
        "Z";
    }
    const timeline = d.kind === "timeline";
    d.parts.forEach(([x, y, a, b], i) => {
      const delay = d.circle
        ? (0.76 * i) / d.parts.length
        : timeline
          ? 0.22 + (0.5 * i) / d.parts.length
          : (d.nodeTimes?.[i] ?? (0.68 * i) / Math.max(1, d.parts.length - 1));
      const p = clamp((t - delay) * 4.7);
      const fx = d.effects?.[i] ?? "";
      if (
        /grow|ribbon|draw|gap|interval|bridge|poly|message|flight|edge|branch|port|span|tip|bits|fold|rail|bone|target|tilt|whisker|handoff/.test(
          fx,
        )
      )
        rect(x, y, a * p, b);
      else if (/wick|bin|front|band|accumulate|ridge|column|split/.test(fx))
        rect(x, y + b * (1 - p), a, b * p);
      else if (/fall|rank|frame|members|list/.test(fx)) rect(x, y, a, b * p);
      else rect(x + (a * (1 - p)) / 2, y + (b * (1 - p)) / 2, a * p, b * p);
    });
    if (d.effects) rect(0, 0, w, h * clamp((t - 0.66) / 0.27));
    // Follow the actual routed polyline. Fall back to a whole-diagram wipe
    // for dense graphs, opaque families and tiled details.
    d.lines.forEach((pts, i) => {
      const p = clamp(
        (t -
          (timeline
            ? 0
            : (d.lineTimes?.[i] ??
              0.08 + (0.54 * i) / Math.max(1, d.lines.length)))) /
          (d.span ?? 1 / 3),
      );
      for (let j = 2; j < pts.length && j - 2 < p * (pts.length - 2); j += 2) {
        const x = pts[j - 2],
          y = pts[j - 1],
          f = clamp((p * (pts.length - 2) - j + 2) / 2);
        const dx = (pts[j] - x) * f,
          dy = (pts[j + 1] - y) * f;
        rect(
          x + Math.min(0, dx) - 6,
          y + Math.min(0, dy) - 6,
          Math.abs(dx) + 12,
          Math.abs(dy) + 12,
        );
      }
    });
    if (!d.parts.length && !d.circle) rect(0, 0, w * clamp(t * 1.16), h);
    return path;
  }

  function sample(plan: MotionPlan, part: Part, time: number) {
    const {
      box: [, , w, h],
      sign,
      role,
      diagram,
    } = part;
    const u = clamp((time - part.start) / part.ms);
    const bloom = plan.brand === "bloom",
      spectrum = plan.brand === "spectrum",
      academy = plan.brand === "hallym";
    // Deliberate anticipation, fast travel, then a quiet landing.
    const p = plan.brand==="mono" ? 1-(1-u)**4 : plan.brand==="oxide" ? u*(2-u) : bloom
      ? clamp(1 - Math.pow(1 - u, 3.3))
      : academy
        ? 1 - (1 - u) ** 2
        : spectrum
          ? u * u * (3 - 2 * u)
          : 1 - (1 - u) ** 3;
    let x = 0,
      y = 0,
      width = w,
      height = h,
      dx = 0,
      dy = 0,
      opacity = 1,
      radius = 0,
      path = "";
    if (part.edge) {
      if (part.edge === "left") {
        height = h * p;
        y = bloom ? (h - height) / 2 : 0;
      } else {
        width = w * p;
        x = bloom ? (w - width) / 2 : 0;
      }
    } else if (role === "diagram" && diagram) {
      path = diagramPath(diagram, u, w, h);
    } else if (part.together) {
      // The accent is animated by paint(). The argument itself must be
      // complete from frame zero, in the player and in exported video.
      opacity=1;
    } else if (role === "cell" || role === "header" || role === "row") {
      opacity = clamp(p * 2.5);
      const inset = (1 - p) * Math.min(8, h * 0.16, w * 0.1);
      dx =
        role === "row" ? 0 : inset * (academy ? 0 : spectrum ? -1 : sign || 1);
      dy = inset * (academy ? -1 : 1);
      x = inset;
      y = inset;
      width = w - x * 2;
      height = h - y * 2;
      radius = bloom ? inset * 3 : 0;
    } else if (role === "metric") {
      const k = 1 - p;
      opacity = clamp(u * 4.5);
      dy = Math.round(k * 20);
      y = k * h * 0.22;
      height = h - y;
    } else if (role === "poster") {
      const k = 1 - p;
      opacity = 0.22 + 0.78 * p;
      dy = Math.round(k * 16);
    } else if (role === "card" || role === "photo") {
      const k = 1 - p;
      if (sign === -1 || sign === 1) {
        dx = Math.round(k * (sign === -1 ? -18 : 18));
      }
      x = k * w * (bloom ? 0.42 : academy ? 0.12 : spectrum ? 0.26 : sign === 1 ? 0.14 : 0);
      y = k * h * (bloom ? 0.42 : academy ? 0.42 : spectrum ? 0.26 : 0);
      width =
        w * (1 - (bloom ? 0.84 : academy ? 0.24 : spectrum ? 0.52 : 0.78) * k);
      height = h * (1 - (bloom ? 0.84 : academy ? 0.84 : spectrum ? 0.52 : 0.14) * k);
      radius = bloom ? k * Math.min(w, h) * 0.56 : spectrum ? 28 * k : 0;
      opacity = clamp(u * 6);
    } else if (role === "bar") {
      width = w * p;
      x = sign === -1 ? w - width : 0;
    } else if (role === "code") {
      height = h * p;
    } else if (role === "cover") {
      opacity = 0.42 + 0.58 * p;
    } else if (role === "block") {
      opacity = 0.18 + 0.82 * p;
      width = w * (0.38 + 0.62 * p);
      x = sign === -1 ? w - width : 0;
    } else {
      width = w * p;
      if (role === "subhead") opacity = 0.4 + 0.6 * p;
    }
    return { u, p, x, y, width, height, dx, dy, opacity, radius, path };
  }

  type Sample = ReturnType<typeof sample>;
  function colors(plan: MotionPlan) {
    if(plan.brand==="mono")return plan.dark?["#ffffff","#dad9d2","#dddcd2"]:["#12110f","#64635f","#292821"];
    if(plan.brand==="oxide")return plan.dark?["#ff8564","#5ed4c6","#f2cb6c"]:["#c44123","#00665c","#435863"];
    return plan.brand === "bloom"
      ? ["#ff8c31", "#ff2d78", "#ffcc69"]
      : plan.brand === "spectrum"
        ? ["#16dfff", "#315aff", "#bc5eff"]
        : plan.brand === "hallym"
          ? ["#00b5ad", "#0066b3", "#009dba"]
          : plan.dark
            ? ["#5de1d3", "#8fcaff", "#c1fff2"]
            : ["#00716c", "#1864a8", "#00b8a0"];
  }
  // One painting path for canvas in the player and the MP4. The settled
  // pixels always come from the original frame, including repeated headers.
  function paint(c: Paint, plan: MotionPlan, part: Part, s: Sample) {

    if (!s.u || s.u === 1) return;
    if(part.together){
      const [x,y,,h]=part.box;
      c.save();c.globalAlpha=.48*Math.sin(s.u*Math.PI);c.fillStyle=colors(plan)[0];
      c.fillRect(x-6,y+1,2,Math.max(0,(h-2)*s.p));c.restore();return;
    }
    const {
      role,
      box: [x, y, w, h],
      sign,
      edge,
    } = part;
    const { u, p } = s,
      [lead, base, hit] = colors(plan);
    const bloom = plan.brand === "bloom",
      academy = plan.brand === "hallym",
      energy = bloom || plan.brand === "spectrum";
    const power = Math.sin(Math.PI * u);
    c.save();
    c.translate(x, y);
    function glint(a: number, b: number, r: number, alpha: number) {
      const g = c.createRadialGradient(a, b, 0, a, b, r);
      g.addColorStop(0, hit);
      g.addColorStop(0.32, lead + "99");
      g.addColorStop(1, base + "00");
      c.fillStyle = g;
      c.globalAlpha = alpha * power;
      c.fillRect(a - r, b - r, r * 2, r * 2);
    }
    function line(
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      size: number,
      alpha = 1,
    ) {
      const g = c.createLinearGradient(x1, y1, x2, y2);
      g.addColorStop(0, lead);
      if (academy) {
        g.addColorStop(0.55, lead);
        g.addColorStop(0.55, base);
      } else {
        g.addColorStop(0.64, base);
        g.addColorStop(0.94, hit);
      }
      g.addColorStop(1, base);
      c.lineCap = academy ? "butt" : "round";
      c.globalAlpha = alpha;
      c.strokeStyle = g;
      c.lineWidth = size;
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2, y2);
      c.stroke();
    }
    if (edge) {
      const vertical = edge === "left",
        thick = vertical ? w : h;
      const a = vertical ? w / 2 : s.x + s.width,
        b = vertical ? s.y + s.height : h / 2;
      const k = role === "cap" ? 1 + 0.35 * power : 1;
      line(vertical ? a : s.x, vertical ? s.y : b, a, b, thick * k);
      if (part.color && u > 0.65 && !(academy && part.role === "cap")) {
        c.globalAlpha = clamp((u - 0.65) / 0.35);
        c.fillStyle = part.color;
        c.fillRect(s.x, s.y, s.width, s.height);
      }
      if (energy) {
        glint(a, b, role === "cap" ? 63 : 40, 0.92);
        if (bloom) glint(vertical ? a : s.x, vertical ? s.y : b, 39, 0.77);
      } else if (!academy) {
        c.globalAlpha = power;
        c.fillStyle = hit;
        c.beginPath();
        c.arc(a, b, thick * 0.58 + 2, 0, 7);
        c.fill();
      }
    } else if (role === "cover") {
      const X = 1920 - x - w;
      if (X > 90) {
        c.translate(w + 22, -y);
        c.globalAlpha = power * 0.74;
        c.lineWidth = academy ? 9 : 5;
        c.lineCap = "round";
        for (let j = 0; j < (energy ? 3 : 2); j++) {
          const k = clamp((u - j * 0.075) * 1.48);
          c.strokeStyle = [lead, base, hit][j];
          c.setLineDash([1800 * k, 2200]);
          c.beginPath();
          if (academy) {
            c.moveTo(0, 915 - j * 18);
            c.lineTo(X * 0.52, 915 - j * 18);
            c.lineTo(X * 0.52, 165 + j * 18);
            c.lineTo(X, 165 + j * 18);
          } else {
            c.moveTo(0, 1090);
            c.bezierCurveTo(
              X * (bloom ? 1 : 0.38),
              820 - j * 130,
              X * (bloom ? -0.18 : 0.86),
              407 + j * 120,
              X * (0.75 + j * 0.085),
              -16,
            );
          }
          c.stroke();
        }
        if (energy) glint(X * 0.52, 1080 * (1 - p), 200, 0.38);
      }
    } else if (role === "cell" || role === "header" || role === "row") {
      const at = role === "row" ? w * p : w * 0.98;
      if (role === "cell") {
        // A short bevel makes contact visible even on white, borderless tables.
        const pad = (1 - p) * 7 + 1;
        const g = c.createLinearGradient(0, pad, w, h - pad);
        g.addColorStop(0, lead + "59");
        g.addColorStop(0.58, base + "15");
        g.addColorStop(1, hit + "54");
        c.globalAlpha = power * 0.84;
        c.fillStyle = g;
        c.beginPath();
        c.roundRect(
          pad,
          pad,
          Math.max(0, w - 2 * pad),
          Math.max(0, h - 2 * pad),
          bloom ? 15 * (1 - p) : academy ? 0 : 4,
        );
        c.fill();
        c.lineWidth = 2;
        c.strokeStyle = lead;
        c.stroke();
        line(pad, pad, (w - pad) * p, pad, 4, power * 0.9);
      }
      line(0, h - 1, at, h - 1, role === "header" ? 5 : 3, power * 0.89);
      if (energy && u > 0.22) glint(at, h - 1, role === "row" ? 32 : 23, 0.7);
    } else if (role === "metric") {
      line(0, 3, w * p, 3, sign ? 6 : 4, power * 0.95);
      if (sign || energy) glint(w * p, 3, sign ? 48 : 30, 0.82);
    } else if (role === "poster") {
      line(0, h - 2, w * p, h - 2, 3, power * 0.55);
      if (energy) glint(w * p, h * 0.5, 110, 0.34);
    } else if (role === "card" || role === "photo") {
      const a = s.x + s.width,
        b = s.y + s.height;
      if (bloom) {
        c.globalAlpha = power * 0.82;
        c.strokeStyle = hit;
        c.lineWidth = 4;
        c.beginPath();
        c.roundRect(
          s.x + 2,
          s.y + 2,
          Math.max(0, s.width - 4),
          Math.max(0, s.height - 4),
          Math.min(49, s.radius + 14),
        );
        c.stroke();
        glint(a - 18, s.y + 16, 95, 0.62);
      } else if (academy) {
        line(s.x, s.y, a, s.y, 6, power);
        line(a, b, s.x, b, 4, power);
      } else if (energy) {
        line(s.x + 12, b - 3, a - 9, b - 3, 5, power);
        glint(a - 9, b - 4, 66, 0.96);
        line(s.x + 4, b - 15, s.x + 4, s.y + 13, 4, power);
      } else {
        line(1, 2, 1, b - 4, 5, power);
        line(1, b - 4, a, b - 4, 4, power);
      }
    } else if (role === "bar") {
      const a = sign === -1 ? s.x : s.width;
      if (energy) glint(a, h / 2, 37, 0.86);
      else line(a, 0, a, h, 4, power);
    } else if (role === "code") {
      line(1, 0, 1, s.height, 5, power);
    } else if (role === "mark") {
      c.fillStyle = lead;
      c.globalAlpha = power * 0.28;
      c.fillRect(0, h * (1 - p), w, h * p);
      line(0, h - 2, w * p, h - 2, 4, power);
    } else if (role === "step" || role === "bullet") {
      c.fillStyle = lead;
      c.globalAlpha = power * 0.85;
      c.beginPath();
      c.arc(Math.min(w * 0.06, 30), Math.min(h * 0.5, 32), 5 + 5 * power, 0, 7);
      c.fill();
      line(0, h - 2, s.width, h - 2, 3, power);
    } else if (role === "quote" || role === "note") {
      if (energy) glint(s.width, Math.min(26, h / 2), 42, 0.33);
    } else if (role === "diagram" && part.diagram) {
      const d = part.diagram;
      if (d.effects)
        for (const [i, [x, y, width, height]] of d.parts.entries()) {
          const phase = clamp((u - (d.nodeTimes?.[i] ?? 0)) * 4.7);
          if (phase > 0 && phase < 1)
            glint(
              x + width * phase,
              y + height * 0.5,
              energy ? 24 : 10,
              energy ? 0.82 : 0.42,
            );
        }
      for (const [i, l] of d.lines.entries()) {
        const t = clamp(
          (u -
            (d.lineTimes?.[i] ??
              0.08 + (0.54 * i) / Math.max(1, d.lines.length))) /
            (d.span ?? 1 / 3),
        );
        if (t > 0 && t < 1) {
          const j = 2 * Math.floor(t * (l.length / 2 - 1));
          glint(l[j], l[j + 1], energy ? 26 : 13, 0.77);
        }
      }
    } else {
      const end = sign === -1 ? w - s.width : s.width;
      line(sign === -1 ? w : 0, h - 2, end, h - 2, 4, power * 0.84);
      if (energy) glint(end, h - 2, 35, 0.75);
    }
    c.restore();
  }
  return { measure, paint, sample };
}

// Only the video copy is stamped. The cache, editable source runs and their page
// hashes are independent of the presentation timeline.
export const hiddenRails = `
[data-rail~="before"]::before{visibility:hidden!important}
[data-rail~="left"]{border-left-color:transparent!important}
[data-rail~="bottom"]{border-bottom-color:transparent!important}
[data-rail~="top"]{border-top-color:transparent!important;border-image:none!important}
`;
export function stageMotion(
  doc: Document,
  engine: ReturnType<typeof motionEngine>,
  enabled: () => boolean,
  createNode: typeof makeElement,
) {
  const win = doc.defaultView!;
  let dispose: () => void = () => {},
    serial = 0;
  function stop() {
    serial++;
    dispose();
    dispose = () => {};
  }
  // Keep the immutable sheet as the final frame. The HTML player owns only its
  // temporary animations. Canvas/video continue to sample the same settled SVG.
  win.addEventListener("beforeprint",stop);
  function enterDiagram(host:HTMLElement, delay:number, duration:number, owned:Animation[]){
    const svg=host.querySelector("svg");
    if(!svg||!svg.animate)return false;
    const type=host.dataset.variant??host.dataset.viz?.split(":")[1]??"diagram";
    const marks=Array.from(svg.querySelectorAll<SVGElement>("[data-vm]"));
    const begin=owned.length;
    function play(el:SVGElement,frames:Keyframe[],at:number,span:number,kind:string,ease="cubic-bezier(.24,.7,.25,1)"){
      const a=el.animate(frames,{delay:delay+at*duration,duration:Math.max(1,span*duration),easing:ease,fill:"backwards"});
      a.id="asu-"+type+"-"+kind;
      owned.push(a);
    }
    function stroke(line:SVGPathElement,at:number,span:number,n=line.getTotalLength(),opacity="1"){
      if(!(Number.isFinite(n)&&n>0))return false;
      const dash=n+" "+n;
      play(line,[{strokeDasharray:dash,strokeDashoffset:n,opacity:0},{strokeDasharray:dash,strokeDashoffset:n*.97,opacity,offset:.03},
        {strokeDasharray:dash,strokeDashoffset:0,opacity}],at,span,"draw","linear");
      return true;
    }
    // bindRoutes assigns layers only to directed acyclic graphs. SVG paint
    // order puts edges first, so the generic mark sequence is wrong here.
    const depth = Number(svg.dataset.depth);
    if (svg.hasAttribute("data-network") && Number.isInteger(depth) && depth > 0 && marks.length <= 190) {
      // Each node belongs to at most one layer. Do not re-run three CSS
      // selectors per mark every time a diagram re-enters the viewport.
      const vertices:SVGElement[]=[],links:SVGElement[]=[];
      const labels=new Map<string | undefined,SVGElement>();
      for(const m of marks){
        const c=m.classList;
        if(c.contains("pele-node"))vertices.push(m);
        else if(c.contains("pele-edge"))links.push(m);
        else if(c.contains("pele-edge-label"))labels.set(m.dataset.id,m);
      }
      if (vertices.length && vertices.length <= 32 && links.length && links.length <= 48 &&
          vertices.length + links.length + labels.size === marks.length) {
        const levels = new Map(vertices.map(n => [n.dataset.id, Number(n.dataset.level)]));
        // Keep the last arrival within 60% of the clip. The node fade
        // then finishes before the former generic mark sequence.
        const step = Math.min(.26, .60 / depth);
        const routes = [];
        // Read lengths before starting animations. All siblings launch together,
        // and a longer edge into a merge travels until its actual target layer.
        for (const link of links) {
          const from = levels.get(link.dataset.from), to = levels.get(link.dataset.to);
          const line = link.querySelector<SVGPathElement>("path:not(.pele-marker)");
          if (!line || from == null || to == null || !(from >= 0 && from < to && to <= depth)) return false;
          const style = win.getComputedStyle(line);
          const length = style.strokeDasharray === "none" && style.markerEnd === "none"
            ? Number(line.getAttribute("pathLength")) || line.getTotalLength() : 0;
          const start = from * step + Math.min(.08, .30 * step);
          const end = to * step;
          const label = labels.get(link.dataset.id);
          labels.delete(link.dataset.id);
          routes.push({line, length, opacity:style.opacity, start, end, label,
            markers:Array.from(link.querySelectorAll<SVGElement>(".pele-marker"))});
        }
        if (labels.size) return false;
        // Fade to the authored opacity, without moving nodes off their anchors
        // or replacing an existing dash pattern with a solid drawing stroke.
        const fade = (el: SVGElement, at: number, span: number, kind: string) =>
          play(el, [{opacity:0}, {}], at, span, kind);
        for (const node of vertices) fade(node, Number(node.dataset.level) * step, .17, "node");
        for (const {line, length, opacity, start, end, label, markers} of routes) {
          if (!stroke(line, start, end - start, length, opacity)) fade(line, start, end - start, "edge");
          if (label) fade(label, (start + end) / 2, .12, "label");
          for (const marker of markers) fade(marker, end, .06, "marker");
        }
        return true;
      }
    }
    const steps=Array.from(svg.querySelectorAll<SVGPathElement>("path[data-trace-start]"));
    const nodes=Array.from(svg.querySelectorAll<SVGElement>(".pele-node,.pele-period")).filter(x=>!x.closest("[data-vm]"));
    const edges=Array.from(svg.querySelectorAll<SVGPathElement>(".pele-edge>path:not(.pele-marker),path.pele-edge")).filter(x=>!x.closest("[data-vm]"));
    // Preserve the original route clip for dense and opaque graphics.
    const count=marks.length+steps.length+nodes.length+edges.length;
    if(!count||count>190)return false;
    // All panels run on the actual shared calendar, including irregular gaps.
    for(const line of steps){
      const start=Number(line.dataset.traceStart),end=Number(line.dataset.traceEnd);
      if(start>=0&&end<=1&&end>start)stroke(line,.06+.76*start,.76*(end-start));
    }
    for(const [j,path] of edges.entries())stroke(path,.12+.42*j/Math.max(1,edges.length-1),.34);
    for(const [j,node] of nodes.entries()){
      const level=Number(node.dataset.level);
      const at=.55*(Number.isFinite(level)?level/(level+2):j/Math.max(1,nodes.length-1));
      play(node,[{opacity:0,translate:"0 5px"},{opacity:1,translate:"0 0"}],at,.29,"node");
    }
    for(const [j,mark] of marks.entries()){
      const effect=mark.dataset.ve??"";
      const ratio=type==="before-after-two-up"
        ? Number(mark.dataset.vi)/Math.max(1,marks.length/2-1)
        : j/Math.max(1,marks.length-1);
      const when=Number(mark.dataset.traceTime);
      const track=mark.querySelector<SVGPathElement>('path[fill="none"]');
      if(track&&/^(line|slope|bump|sparkline|sparkTable)$/.test(type)&&
         (mark.dataset.vi??"").includes(" ")&&stroke(track,.045,.79))continue;
      if(Number.isFinite(when)){
        play(mark,[{opacity:0,scale:".35",transformOrigin:"center",transformBox:"fill-box"},
          {opacity:1,scale:"1",transformOrigin:"center",transformBox:"fill-box"}],.025+.76*when,.16,"point");
      }else if(/grow|interval|bridge|gap|span|target|rail|handoff|fold|ribbon|draw|message|port|bits|bone|edge|branch/.test(effect)){
        play(mark,[{clipPath:"inset(0 100% 0 0) fill-box"},{clipPath:"inset(0 0% 0 0) fill-box"}],.42*ratio,.46,"extend");
      }else if(/wick|bin|front|band|accumulate|ridge|column|split/.test(effect)){
        play(mark,[{clipPath:"inset(100% 0 0 0) fill-box"},{clipPath:"inset(0% 0 0 0) fill-box"}],.46*ratio,.4,"rise");
      }else if(/pie|donut|sunburst|radialBar|gauge|chord/.test(type)){
        play(mark,[{opacity:0,scale:".82",transformOrigin:"center",transformBox:"view-box"},
          {opacity:1,scale:"1",transformOrigin:"center",transformBox:"view-box"}],.6*ratio,.28,"sector");
      }else{
        play(mark,[{opacity:0,scale:".74",transformOrigin:"center",transformBox:"fill-box"},
          {opacity:1,scale:"1",transformOrigin:"center",transformBox:"fill-box"}],.61*ratio,.27,"mark");
      }
    }
    return owned.length>begin;
  }
  function start(sheet: HTMLElement) {
    stop();
    if (!enabled()) return;
    const token = serial;
    function run() {
      if (
        token !== serial ||
        !enabled() ||
        !sheet.getBoundingClientRect().width
      )
        return;
      const deferredPaths = new Map<HTMLElement, () => void>();
      const { plan, targets } = engine.measure(sheet, deferredPaths);
      if (!plan.duration) return;
      const canvas = createNode(doc, "canvas");
      canvas.width = 1920;
      canvas.height = 1080;
      canvas.className = "entry-fx";
      canvas.setAttribute("aria-hidden", "true");
      const c = canvas.getContext("2d");
      if (!c) return;
      const factors = targets.map(
        (e, i) => e.offsetWidth / plan.parts[i].box[2],
      );
      const owned:Animation[]=[];
      const animated=new Set<number>();
      for(const [i,part] of plan.parts.entries()){
        if(part.role!=="diagram")continue;
        const before=owned.length;
        try{if(enterDiagram(targets[i],part.start,part.ms,owned))animated.add(i)}
        catch{for(const a of owned.splice(before))a.cancel()}
        if(!animated.has(i))deferredPaths.get(targets[i])?.();
      }
      // Snapshot only the properties the entrance may touch. The same reset
      // runs for a settled part, a pointer interruption and a cancelled replay.
      function capture(e: HTMLElement) {
        const styled = e.hasAttribute("style");
        const saved = ["opacity", "translate", "clip-path"].map((prop) =>
          [prop, e.style.getPropertyValue(prop), e.style.getPropertyPriority(prop)] as const);
        const style = win.getComputedStyle(e);
        return {
          opacity: Number(style.opacity),
          movable: style.translate === "none",
          clip: style.clipPath === "none",
          restore() {
            for (const [prop, value, priority] of saved)
              e.style.setProperty(prop, value, priority);
            if (!styled && !e.getAttribute("style")) e.removeAttribute("style");
          },
        };
      }
      const originals = new Map<HTMLElement, ReturnType<typeof capture>>();
      for (const [i, part] of plan.parts.entries()) {
        if (part.edge || part.role === "mark" || animated.has(i)) continue;
        const target = targets[i];
        originals.set(target, capture(target));
        if (part.role === "row" && part.sign)
          for (const cell of Array.from(target.children).slice(1) as HTMLElement[])
            originals.set(cell, capture(cell));
      }
      function reveal(e: HTMLElement, opacity: number, dx: number, dy: number) {
        const base = originals.get(e)!;
        e.style.opacity = String(base.opacity * opacity);
        if (base.movable && (dx || dy || e.style.translate))
          e.style.translate = dx + "px " + dy + "px";
      }
      const begin = win.performance.now();
      let raf = 0;
      sheet.parentElement!.appendChild(canvas);
      function reset(e: HTMLElement) {
        if (e.dataset.motionPart === "row")
          for (const cell of Array.from(e.children) as HTMLElement[])
            originals.get(cell)?.restore();
        e.removeAttribute("data-motion-part");
        originals.get(e)?.restore();
      }
      dispose = () => {
        win.cancelAnimationFrame(raf);
        for(const a of owned)a.cancel();
        canvas.remove();
        for (const e of targets) {
          if (e.hasAttribute("data-motion-part")) reset(e);
          e.removeAttribute("data-rail");
        }
      };
      const draw = (now: number) => {
        if (token !== serial) return;
        const t = Math.max(0, now - begin);
        if (!enabled() || t >= plan.duration) {
          stop();
          return;
        }
        c.clearRect(0, 0, 1920, 1080);
        for (const [i, part] of plan.parts.entries()) {
          if(animated.has(i))continue;
          const e = targets[i],
            s = engine.sample(plan, part, t);
          if (part.edge) {
            const edges = new Set(
              (e.dataset.rail ?? "").split(" ").filter(Boolean),
            );
            if (s.u === 1) edges.delete(part.edge);
            else edges.add(part.edge);
            if (edges.size) e.dataset.rail = [...edges].join(" ");
            else e.removeAttribute("data-rail");
          } else if (part.role === "mark") {
            // Inline highlights remain fully selectable throughout.
          } else if (s.u === 1) {
            if (e.dataset.motionPart) reset(e);
          } else {
            e.dataset.motionPart = part.role;
            const [, , w, h] = part.box;
            const pct = (v: number, total: number) =>
              Math.max(0, (v * 100) / total) + "%";
            const clip = originals.get(e)!.clip;
            if (clip && part.role === "diagram") {
              const factor = factors[i];
              const path = s.path.replace(/-?(?:\d+\.?\d*|\.\d+)/g, (n) =>
                String(+n * factor),
              );
              // Arc flags must remain integers for scaled pie charts.
              e.style.clipPath = s.path
                ? "path('" + (part.diagram?.circle ? s.path : path) + "')"
                : "none";
            } else if (clip && !part.together && part.role !== "cover" && part.role !== "poster") {
              const radius = s.radius ? " round " + s.radius + "px" : "";
              const sticky = part.role === "row" && part.sign;
              const left = sticky ? 0 : pct(s.x, w);
              const top = sticky ? 0 : pct(s.y, h);
              e.style.clipPath =
                "inset(" +
                top +
                " " +
                pct(w - s.width - s.x, w) +
                " " +
                (sticky ? "0" : pct(h - s.height - s.y, h)) +
                " " +
                left +
                radius +
                ")";
            }
            if (part.role === "row" && part.sign) {
              const first = e.firstElementChild as HTMLElement;
              for (const td of Array.from(e.children) as HTMLElement[])
                if (td !== first) reveal(td, s.opacity, 0, s.dy);
            } else {
              reveal(e, s.opacity, s.dx, s.dy);
            }
          }
          engine.paint(c, plan, part, s);
        }
        raf = win.requestAnimationFrame(draw);
      };
      draw(begin);
    }
    if (doc.fonts.status === "loading") void doc.fonts.ready.then(run);
    else run();
  }
  return { start, stop, enterDiagram };
}
