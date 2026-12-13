import {
  alignedFields,
  parallelNotes,
  totalBand,
  tableGuide,
  arrangements,
  discourse,
  metricTable,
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
import { FigureBook } from "./edits";
import { semanticPretextEngine } from "../measurement/PretextMeasurementEngine";
import type { AchmageSettings } from "../settings";
import type { Design, FrameKind } from "./presets";
import { type Block, type Group, plain, escape } from "./source";
import { chart, diagrams } from "./figures";

export interface Page {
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
function inBounds(area: HTMLElement) {
  const box = area.getBoundingClientRect();
  if (
    area.scrollHeight > area.clientHeight + 1 ||
    area.scrollWidth > area.clientWidth + 1
  )
    return false;
  for (const el of Array.from(
    area.querySelectorAll<HTMLElement>(
      ":scope > *, .item, td, th, .bar, pre, img, math, .diagram, .composition>*,.composition p,.discourse>*,.field-matrix>div,.comparison-notes>div,.comparison-notes li,.atlas-guide>*,.coverage>*,.guide-items>*",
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
  progress?: (pages: Page[], group: number) => void,
): Promise<Page[]> {
  const probe = host.createElement("iframe");
  probe.className = "achmage-measure-plane";
  probe.setAttribute("aria-hidden", "true");
  host.body.appendChild(probe);
  try {
    const doc = probe.contentDocument!;
    const css = doc.createElement("style");
    css.textContent = "body{margin:0}" + d.css;
    doc.head.appendChild(css);
    await Promise.all([
      doc.fonts.load("400 28px " + d.font, "한글 ABC"),
      doc.fonts.load("760 40px " + d.font, "한글 ABC"),
      doc.fonts.load('24px "JetBrains Mono"', "test"),
    ]);
    await doc.fonts.ready;
    const pages: Page[] = [];
    let chapter = 0;
    const measured = new Map<string, number>();
    function width(html: string) {
      const text = plain(html);
      let cached = measured.get(text);
      if (cached !== undefined) return cached;
      cached = semanticPretextEngine.measureText({
        text,
        font: "430 " + d.base + "px " + d.font,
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
        progress(pages, group);
        if (group % 4 === 0)
          await new Promise<void>((resolve) => setTimeout(resolve, 0));
      }
      const g = groups[group];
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
      if (cache?.reuse(group, chapter, pages, book.entries)) {
        chapter =
          pages[pages.length - 1].chapter +
          (["cover", "divider"].includes(pages[pages.length - 1].kind) ? 1 : 0);
        continue;
      }
      if (cache) cache.stats.measured++;
      const reserve = Math.max(0, Math.min(d.height * 0.4, shrink[group] ?? 0));
      const areaHeight = Math.floor(d.height - reserve);
      const root = fragment(
        doc,
        d.sheet("body", group, g.name, 1, chapter, ""),
      ).firstElementChild!;
      doc.body.replaceChildren(root);
      const area = root.querySelector<HTMLElement>(".area")!;
      area.style.height = areaHeight + "px";
      let held = "",
        pending = g.heading
          ? '<div class="headline">' + g.heading + "</div>"
          : "";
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
      const trial = (html: string) => {
        signal?.throwIfAborted();
        area.replaceChildren(...Array.from(fragment(doc, html).childNodes));
        return inBounds(area);
      };
      function commit(html: string, kind: FrameKind = "body", last = through) {
        if (!html) return;
        if (!trial(html))
          throw new Error(
            "Slide " + (pages.length + 1) + " exceeds its safe area.",
          );
        const meta =
          !g.heading || html.startsWith('<div class="headline">')
            ? ""
            : context;
        const body = d.sheet(
          kind,
          group,
          meta,
          pages.length + 1,
          chapter,
          html,
        );
        const sheet = fragment(doc, body).firstElementChild!;
        doc.body.replaceChildren(sheet);
        if (!inBounds(sheet.querySelector<HTMLElement>(".area")!))
          throw new Error(
            "Slide " + (pages.length + 1) + " failed the final bounds check.",
          );
        let plan: LayoutPlan | undefined;
        if (g.semantic) {
          const content = sheet.querySelector<HTMLElement>(".area")!;
          const rect = content.getBoundingClientRect();
          const boxes = Array.from(content.children, (el) => {
            const r = el.getBoundingClientRect();
            return [
              r.left - rect.left,
              r.top - rect.top,
              r.width,
              r.height,
            ].map((v) => Math.round(v * 100) / 100);
          });
          const height = boxes.length
            ? Math.ceil(
                boxes[boxes.length - 1][1] +
                  boxes[boxes.length - 1][3] -
                  boxes[0][1],
              )
            : 0;
          const grammar =
            content.querySelector<HTMLElement>("[data-grammar]")?.dataset
              .grammar ??
            (content.querySelector(".pair")
              ? "table + chart"
              : (content.querySelector(".prose")?.className ??
                (content.querySelector(".hero,.lead")
                  ? "hero"
                  : content.querySelector("table")
                    ? "table"
                    : content.querySelector(".diagram")
                      ? "diagram"
                      : decision.grammar)));
          const rows = Array.from(
            content.querySelectorAll("[data-row]"),
            (el) => Number(el.getAttribute("data-row")!.split("-").pop()),
          );
          const to = last + (content.querySelector(".table-note") ? 1 : 0);
          plan = {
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
          decision = emptyDecision(policy);
        }
        pages.push({
          plan,
          key: "",
          chapter,
          html: sheet.outerHTML,
          group,
          title: context,
          kind,
        });
        firstBlock = Math.max(0, activeBlock);
        doc.body.replaceChildren(root);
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
        while (body.lastElementChild?.matches("h1,h2,h3,h4,h5,h6,.headline")) {
          const last = body.lastElementChild;
          tail = last.outerHTML + tail;
          last.remove();
        }
        if (
          tail &&
          trial(tail + pending) &&
          (!body.children.length || trial(body.innerHTML))
        ) {
          held = body.children.length ? body.innerHTML : "";
          pending = tail + pending;
        }
        flush();
      }
      // A pathological paragraph may contain nested formatting. Clone DOM ranges at
      // grapheme boundaries. Markup on both sides remains balanced, even inside links.
      function split(html: string, kind: FrameKind = "body") {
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
        points[points.length - 1] = [container, container.childNodes.length];
        let cursor = 0;
        while (cursor < points.length - 1) {
          const slice = (length: number) => {
            const range = doc.createRange();
            range.setStart(...points[cursor]);
            range.setEnd(...points[cursor + length]);
            // Expand through the common ancestor so a continuation retains pre, code,
            // blockquote, emphasis, and nested list formatting.
            const target = doc.createElement("div");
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
            return target.innerHTML;
          };
          const length = prefix(
            Math.min(10000, points.length - 1 - cursor),
            (n) => trial(slice(n)),
          );
          if (length < 1)
            throw new Error(
              "An indivisible element does not fit on slide " +
                (pages.length + 1),
            );
          commit(slice(length), kind);
          cursor += length;
        }
      }
      if (!g.blocks.length && g.heading) {
        const hero = '<div class="hero">' + g.heading + "</div>";
        if (trial(hero)) commit(hero, g.cover ? "cover" : "divider");
        else if (trial(g.heading)) commit(g.heading);
        else split(g.heading);
        continue;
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
      ) {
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
            if (trial(pending + first)) commit(pending + first, kind);
            else split(pending + first, kind);
            pending = "";
            at++;
            continue;
          }
          const html = pending + make(at, n);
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
      function list(b: Extract<Block, { kind: "list" }>) {
        if (
          modern &&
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
                : spans(n, weights, d.h);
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
                  !(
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
        if (modern && s.tier2Layouts && b.items.length > 1) {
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
          const branches = b.branches;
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
                  (br) =>
                    '<article class="cluster"><header>' +
                    br.title +
                    "</header><ul>" +
                    br.children.map((c) => "<li>" + c + "</li>").join("") +
                    "</ul></article>",
                )
                .join("") +
              "</div>";
            if (density !== "sparse" && trial(held + pending + matrix)) {
              commit(held + pending + matrix);
              held = pending = "";
              return;
            }
            carryHeading();
            const intro = overview(branches.map((br) => br.title));
            if (trial(pending + intro)) {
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
                  heading +
                  '<div class="branch-list" data-grammar="nested-detail">' +
                  br.children
                    .slice(at, at + n)
                    .map((v) => "<div>" + v + "</div>")
                    .join("") +
                  "</div>",
                max,
                "body",
                (i) => heading + "<div>" + br.children[i] + "</div>",
              );
            }
            return;
          }
          if (
            !branches &&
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
              spans(n, weights.slice(at, at + n), d.h),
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
                (i) =>
                  '<div class="long-item">' +
                  (b.start === null
                    ? "• "
                    : String(b.start + first + i) + ". ") +
                  b.items[first + i] +
                  "</div>",
                true,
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
            (content !== feature && trial(held + pending + feature)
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
          (i) =>
            '<div class="long-item">' +
            (b.start === null ? "• " : String(b.start + i) + ". ") +
            b.items[i] +
            "</div>",
          true,
        );
      }
      async function table(
        b: Extract<Block, { kind: "table" }>,
        id: string,
        after?: Block,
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
        let graph =
          !policy.pref.hideAuto &&
          s.autoChart !== false &&
          (modern ||
            !b.rows.some((r) => /(?:백만원|톤)$/.test(plain(r[1] ?? ""))))
            ? chart(b.head, b.rows, id)
            : "";
        const canJoin =
          modern &&
          density !== "sparse" &&
          !!graph &&
          !policy.pref.alternate &&
          !!held &&
          !/<(?:table|pre|blockquote|figure)|class="tiles/.test(held) &&
          plain(held).length < 290;
        const totalRule =
          modern && s.tier3BodyPolishing && !policy.pref.alternate
            ? totalBand(b, plain)
            : "";
        if ((graph && !canJoin) || (!modern && panels.length > 1))
          carryHeading();
        if (graph) {
          const entry = await book.add(
            { family: "bar", labels: b.rows.map((r) => plain(r[0])) },
            g.heading,
            JSON.stringify({ kind: b.kind, head: b.head, rows: b.rows }),
            pages.length,
          );
          graph = entry.hidden
            ? ""
            : chart(b.head, b.rows, id, entry.current.labels).replace(
                "<figure ",
                '<figure data-figure="' + entry.key + '" ',
              );
        }
        for (let panel = 0; panel < panels.length; panel++) {
          const cols = panels[panel];
          const sum = cols.reduce((a, i) => a + widths[i], 0);
          const markup = (at: number, n: number) => {
            const head = cols
              .map((i) => '<th scope="col">' + b.head[i] + "</th>")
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
                        "<td" +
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
              '<table data-panel="' +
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
          if (
            modern &&
            !panel &&
            !graph &&
            (panels.length > 1 ||
              b.rows.length > 18 ||
              (b.rows.length > 4 && !trial(markup(0, b.rows.length))))
          ) {
            const guide = policy.pref.alternate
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
            const footer =
              after?.kind === "flow" &&
              (paragraph(after) ||
                /^<p><strong>[^<]+<\/strong><br>/.test(after.html)) &&
              !infer(after) &&
              plain(after.html).length <= 180 &&
              width(after.html) <= d.width * 3.15
                ? '<div class="table-note">' + after.html + "</div>"
                : "";
            if (b.rows.length <= 18) {
              const data = markup(0, b.rows.length);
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
                  for (const scale of s.tier3BodyPolishing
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
                      commit(candidate, "dense");
                      held = pending = "";
                      return !!note;
                    }
                  }
                }
              }
            }
            carryHeading();
          }
          if (graph && canJoin) {
            const joined =
              '<article class="chart-context" data-grammar="chart-context"><div class="chart-copy">' +
              held +
              pending +
              '</div><div class="pair">' +
              markup(0, b.rows.length) +
              graph +
              "</div></article>";
            if (trial(joined)) {
              decision.rule = "앞 문단과 인접한 2열 수치 표 · 원표와 막대";
              commit(joined, "chart");
              held = pending = "";
              return;
            }
            carryHeading();
          }
          if (graph) {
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
              '<div class="record" data-row="' +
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
          );
        }
        if (graph) {
          if (trial(graph)) commit(graph, "chart");
          else {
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
      const paragraph = (b: Block) => b?.kind === "flow" && isParagraph(b.html);
      function infer(b: Block) {
        if (
          policy.pref.hideAuto ||
          s.autoDiagrams === false ||
          b?.kind !== "flow" ||
          !paragraph(b) ||
          /<(?:code|a)\b/.test(b.html)
        )
          return;
        return inferDiagram(plain(b.html));
      }
      async function illustrate(
        b: Extract<Block, { kind: "flow" }>,
        id: string,
      ) {
        const spec = infer(b);
        if (!spec) return false;
        carryHeading();
        const entry = await book.add(spec, g.heading, b.html, pages.length);
        if (entry.hidden) return false;
        const caption = '<div class="evidence">' + b.html + "</div>";
        const landscape =
          entry.current.direction === "LR" ||
          entry.current.family === "timeline";
        const heading =
          pending && trial(pending)
            ? area.firstElementChild!.getBoundingClientRect().height + 26
            : 0;
        if (!trial(pending + caption)) return false;
        const available = areaHeight - heading;
        const height = Math.floor(
          available -
            (landscape
              ? area.lastElementChild!.getBoundingClientRect().height + 44
              : 12),
        );
        if (height < 210) return false;
        const width = landscape ? d.width : d.width * 0.55;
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
        if (!trial(candidate)) return false;
        commit(candidate, "overview");
        pending = "";
        for (const detail of pics.slice(1)) commit(detail.html, "detail");
        return true;
      }
      // Inspect the entire local run before consuming it. Candidate rendering
      // never advances figure ordinals or changes the edit ledger on rejection.
      async function composeRun(
        start: number,
        to: number,
        parts: string[],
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
          b?.kind !== "table" ||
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
        const raw =
          caption?.kind === "flow" && paragraph(caption)
            ? inferDiagram(plain(caption.html))
            : undefined;
        const linked =
          raw?.family === "flowchart" &&
          fence?.kind === "code" &&
          /^(?:pele|mermaid)$/.test(fence.lang) &&
          raw.labels.length >= 2 &&
          raw.labels.every((v) => fence.text.includes(v));
        // A linked diagram is already explicit in the source. Never generate a
        // second flowchart simply because its caption contains arrows.
        const figure = linked ? fence.node?.observation : undefined;
        if (!axis && !figure) return 0;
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
        for (const choice of proposed.slice(0, 8)) {
          const { name } = choice;
          let pic = "",
            label = "";
          const nextBook = book.trial();
          if (choice.figure) {
            if (!linked || caption.kind !== "flow" || fence.kind !== "code")
              continue;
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
              { family: "mermaid", code: fence.text, labels: [] },
              g.heading,
              fence.text,
              pages.length,
            );
            if (entry.hidden || entry.custom) continue;
            try {
              const pics = diagrams(
                entry.source,
                blockId(to + 2),
                d.font,
                d.base,
                Math.floor(d.width * dims[0]) - 34,
                Math.floor(dims[1]),
              );
              if (pics.length !== 1) {
                why.push(name + " · 도식 확대 필요");
                continue;
              }
              pic = pics[0].html.replace(
                "<figure ",
                '<figure data-figure="' + entry.key + '" ',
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
          through = choice.figure ? to + 2 : to;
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
            if (pics.length !== 1) break;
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
              commit(before);
              held = tail;
            }
          }
          if (width(held) < d.width * 1.95 || tail) {
            pending = held + pending;
            held = "";
          } else flush();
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
      for (let i = 0; i < g.blocks.length; i++) {
        const b = g.blocks[i];
        activeBlock = through = i;
        if (!held && !pending.includes('class="evidence"')) firstBlock = i;
        const id = blockId(i);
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
          list(b);
          continue;
        }
        if (b.kind === "code") {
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
                    Math.floor(areaHeight - (pending ? headingHeight : 0)) - 4,
                  );
            } catch {
              pics = [];
            }
            if (
              pics.length &&
              pics.every((p) => trial((p.detail ? "" : pending) + p.html))
            ) {
              for (const pic of pics) {
                commit(
                  pending +
                    pic.html.replace(
                      "<figure ",
                      '<figure data-figure="' + entry.key + '" ',
                    ),
                  pic.detail ? "detail" : "overview",
                );
                pending = "";
              }
              continue;
            }
          }
          const lines = b.text.match(/[^\n]*\n|[^\n]+$/g) ?? [""];
          const pre = (at: number, n: number) =>
            "<pre><code>" +
            escape(lines.slice(at, at + n).join("")) +
            "</code></pre>";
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
            if (!held) firstBlock = i;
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
        if (paragraph(b)) {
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
              paragraph(g.blocks[to]) &&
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
              spec.labels.every((label) => following.text.includes(label))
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
              paragraph(g.blocks[end]) &&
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
          g.blocks.length === 1 &&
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
      flush(true);
      if (pending) commit(pending);
    }
    return pages;
  } finally {
    probe.remove();
  }
}
