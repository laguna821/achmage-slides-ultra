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
      ":scope > *, .item, td, th, .bar, pre, img, math, .diagram",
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
  return true;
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
      const g = groups[group];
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
      const trial = (html: string) => {
        signal?.throwIfAborted();
        area.replaceChildren(...Array.from(fragment(doc, html).childNodes));
        return inBounds(area);
      };
      function commit(html: string, kind: FrameKind = "body") {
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
        if (d.energy) {
          const cues = Array.from(
            sheet.querySelectorAll(
              ".hero,.headline,.item,.bar,.diagram,.prose>div",
            ),
            (e) => {
              const r = e.getBoundingClientRect();
              return [r.x, r.y, r.width, r.height].map(Math.round).join(",");
            },
          );
          if (cues.length) sheet.setAttribute("data-cues", cues.join(";"));
        }
        pages.push({
          key: "",
          chapter,
          html: sheet.outerHTML,
          group,
          title: context,
          kind,
        });
        doc.body.replaceChildren(root);
        if (kind === "cover" || kind === "divider") chapter++;
      }
      function flush() {
        if (held) commit(held);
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
      function list(b: Extract<Block, { kind: "list" }>) {
        const cards = (at: number, n: number) => {
          const part = b.items.slice(at, at + n);
          const weights = part.map((v) => Math.max(1, width(v) / d.base));
          const flat = !s.tier2Layouts || n === 1;
          const labeled = part.every((v) => /^<strong>/.test(v));
          const entries =
            !flat &&
            (weights.some((w) => w > 100) ||
              (labeled && Math.max(...weights) > 58));
          const columns =
            entries && n >= 4 && n % 2 === 0 && Math.max(...weights) < 106;
          const spec = entries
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
            '" role="list">' +
            part
              .map((item, i) => {
                const strong =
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
        let graph = s.autoChart !== false ? chart(b.head, b.rows, id) : "";
        if (graph || panels.length > 1) carryHeading();
        if (graph) {
          const entry = await book.add(
            { family: "bar", labels: b.rows.map((r) => plain(r[0])) },
            g.heading,
            JSON.stringify(b),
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
                      (scale
                        ? data.replace(
                            "<table ",
                            '<table class="' + scale + '" ',
                          )
                        : data) +
                      note;
                    if (trial(candidate)) {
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
            64,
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
        const layouts = prosePages(parts, width, d.base, d.width);
        for (const choices of layouts) {
          const choice = choices.find((c) => trial(pending + c));
          if (choice) commit(pending + choice);
          else split(pending + choices[choices.length - 1]);
          pending = "";
        }
      }
      for (let i = 0; i < g.blocks.length; i++) {
        const b = g.blocks[i];
        const id = "g" + group + "b" + i;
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
                ? area.firstElementChild!.getBoundingClientRect().height + 26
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
            commit(held + pending + panel);
            held = pending = "";
            i += facts.length - 1;
            continue;
          }
        }
        if (paragraph(b)) {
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
      flush();
      if (pending) commit(pending);
    }
    return pages;
  } finally {
    probe.remove();
  }
}
