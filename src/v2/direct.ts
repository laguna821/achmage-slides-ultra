import { editedReview } from "../../studies/reading/review";
import { makeElement } from "./dom";
import { measureOccupancy } from "../v4/measurement";
import type { Page } from "./layout";
import { escape } from "./source";
/** Half-open UTF-16 offsets in a single original text run. No HTML or CSS crosses the frame boundary. */
interface InlineStyle {
  flags: number; // bold 1, italic 2, underline 4, line-through 8
  size: number; // percent of the original semantic size
  shade: number;
  href: string;
}
interface Mark extends InlineStyle { from: number; to: number }
export interface Change {
  x?: number;
  y?: number;
  scale?: number;
  accent?: boolean;
  text?: Record<string, string>;
  formats?: Record<string, Mark[]>;
  align?: "left" | "center" | "right";
  /** Boundaries and inline tags within the text authenticated by the page key. */
  runMap?: string;
  /** A child card keeps its own address without shifting any 5.3 block. */
  card?: string;
}
export type Adjustment = Record<string, Change>;
export type Adjustments = Record<string, Adjustment>;

// Capture the addressable runs while the winning, measured DOM still exists.
// Keep this transient data out of IndexedDB. Only the final hashes persist.
const identities = new WeakMap<Page, string>();
export function captureIdentity(page: Page, measured: HTMLElement) {
  if (!page.plan) return;
  let area = measured;
  // Secondary evidence can change when a distant ledger changes. Exclude it
  // from the edit address without modifying the measured DOM.
  if (area.querySelector("[data-evidence]")) {
    area = measured.cloneNode(true) as HTMLElement;
    area.querySelectorAll("[data-evidence]").forEach((e) => e.remove());
  }
  const units = Array.from(area.children).flatMap((c) =>
    c.matches(
      ".tiles,.pair,.prose,.illustrated,.study,.flow-set,.clusters,.schema-map,.branch-list",
    )
      ? Array.from(c.children)
      : [c],
  );
  const signatures = units.map((el) => [
    el.tagName,
    el.textContent,
    Array.from(el.querySelectorAll("img"), (x) => x.getAttribute("src")),
    Array.from(el.querySelectorAll("td,th,li,pre,code,strong,a"), (x) => [
      x.tagName,
      x.textContent,
      // Include link destinations only in the hash input. A text-only
      // run map cannot distinguish two links with the same caption.
      ...(x.tagName === "A" ? [x.getAttribute("href")] : []),
    ]),
    el.getAttribute("data-figure"),
  ]);
  identities.set(
    page,
    JSON.stringify([page.plan.groupId, page.kind, signatures]),
  );
}
export function takeIdentity(page: Page, area: string) {
  if (!identities.has(page))
    captureIdentity(
      page,
      new DOMParser().parseFromString(area, "text/html").body,
    );
  const identity = identities.get(page)!;
  identities.delete(page);
  return identity;
}

/** Validate the message before anything from the iframe is persisted. */
export function safeAdjustment(raw: unknown): Adjustment {
  if (!raw || typeof raw !== "object" || Array.isArray(raw) || JSON.stringify(raw).length > 120000)
    throw Error("수정 범위를 확인하세요.");
  const out: Adjustment = {};
  for (const [i, c] of Object.entries(raw as Adjustment)) {
    if (!/^(0|[1-9]\d{0,4})$/.test(i) || typeof c !== "object" || !c || Array.isArray(c))
      throw Error("대상을 찾지 못했습니다.");
    const { x = 0, y = 0, scale = 1, accent = false, text = {}, runMap, card } = c;
    if (
      ![x, y, scale].every(Number.isFinite) ||
      Math.abs(x) > 1920 ||
      Math.abs(y) > 1080 ||
      scale < 0.5 ||
      scale > 2 ||
      (runMap !== undefined && typeof runMap !== "string") ||
      (card !== undefined && typeof card !== "string") ||
      !text || typeof text !== "object" || Array.isArray(text) ||
      typeof accent !== "boolean"
    )
      throw Error("편집 범위를 벗어났습니다.");
    for (const [k, t] of Object.entries(text))
      if (!/^(0|[1-9]\d{0,5})$/.test(k) || typeof t !== "string" || !t.trim())
        throw Error("표시 문구를 확인하세요.");
    const { align, formats } = c;
    if (align !== undefined && !["left","center","right"].includes(align))
      throw Error("정렬을 확인하세요.");
    const clean: Record<string, Mark[]> = {};
    if (formats !== undefined) {
      if (!formats || typeof formats !== "object" || Array.isArray(formats))
        throw Error("서식을 확인하세요.");
      for (const [k, spans] of Object.entries(formats)) {
        if (!/^(0|[1-9]\d{0,5})$/.test(k) || !Array.isArray(spans))
          throw Error("서식 위치를 확인하세요.");
        let last = 0;
        clean[k] = spans.map(({ from, to, flags, size, shade, href }) => {
          if (![from,to,flags,size,shade].every(Number.isInteger) ||
              from < last || from >= to || to > 120000 ||
              flags < 0 || flags > 15 || size < 60 || size > 200 ||
              shade < 0 || shade > 3 || typeof href !== "string" ||
              (href && (!/^(?:https?:\/\/|mailto:)\S+$/i.test(href) ||
                href.length > 2048 || !URL.canParse(href))))
            throw Error("서식 또는 링크를 확인하세요.");
          last = to;
          return {from,to,flags,size,shade,href};
        });
      }
    }
    out[i] = { x, y, scale, accent, text, runMap, card,
      ...(align ? {align} : {}), ...(formats ? {formats:clean} : {}) };
  }
  return out;
}

// Pure browser functions below are also serialized into the preview. They never
// evaluate user strings. Annotated runs are addressed by their original DOM order.
export function surface(sheet: HTMLElement) {
  const area = sheet.querySelector<HTMLElement>(".area")!;
  const blocks = Array.from(area.children).flatMap((c) => {
    if (
      c.matches(
        ".tiles,.pair,.prose,.illustrated,.study,.flow-set,.clusters,.schema-map,.branch-list",
      )
    )
      return Array.from(c.children);
    return [c];
  }) as HTMLElement[];
  const roots = blocks.length;
  const parents = blocks.map(() => -1);
  const keys = blocks.map((): string | undefined => undefined);
  const cards = ".asu-bento-card,.asu-case-card,.asu-code-card,.asu-step,.asu-kpi,.asu-versus-col,.asu-ledger-row,.asu-callout-anchor,.asu-callout-main,.asu-code-copy,.asu-code-frame";
  for (let i = 0; i < roots; i++) {
    const group = blocks[i];
    const children = Array.from(group.querySelectorAll<HTMLElement>(cards))
      .filter(c => !c.closest("[data-evidence]") && !c.parentElement?.closest(cards));
    if (children.length < 2) continue;
    let offset = 0;
    for (const child of children) {
      blocks.push(child);
      parents.push(i);
      const length = child.textContent?.length ?? 0;
      keys.push(JSON.stringify([i,child.classList[0],child.dataset.index,offset,length,children.length]));
      offset += length;
    }
  }
  const doc = sheet.ownerDocument;
  type Run = {node:Text; view:Text|HTMLElement; start:number; value:string; locked:boolean; marks:Mark[]};
  const runs: Run[][] = [];
  const locked = "[data-evidence],[aria-hidden='true'],a,button,.asu-bento-idx,.asu-case-idx,.asu-step-badge,.asu-kpi-num,.asu-kpi-val,.asu-kpi-value,.asu-kpi-unit,.asu-kpi-delta,.asu-ledger-idx,.asu-versus-idx,.asu-code-idx";
  blocks.forEach((b,i) => {
    // Both addresses must keep pointing at the same node after editing or undo.
    if (i >= roots) {
      runs.push(runs[parents[i]].filter(r=>b.contains(r.node)));
      return;
    }
    const walker = doc.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    const texts: Run[] = [];
    let offset = 0;
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const start = offset;
      if (!n.parentElement?.closest("[data-evidence]"))
        offset += n.nodeValue?.length ?? 0;
      if (!n.nodeValue?.trim() || n.parentElement?.closest("svg,math,.chart,.diagram"))
        continue;
      const node=n as Text;
      texts.push({node,view:node,value:node.data,start,locked:!!node.parentElement?.closest(locked),marks:[]});
    }
    runs.push(texts);
  });
  // The existing semantic hash covers the concatenated unit text. Record
  // exact UTF-16 spans and enclosing inline tags as well, so redistributing
  // emphasis cannot change which text is replaced. No extra source text is
  // retained in settings.
  const maps = runs.map((_,index) => {
    return JSON.stringify(
      runs[index].map(({ node, value, start }) => {
        const tags: string[] = [];
        for (
          let el = node.parentElement;
          el && el !== blocks[index];
          el = el.parentElement
        )
          tags.push(el.tagName);
        return [start, value.length, tags];
      }),
    );
  });
  const runMap = (index: number) => maps[index];
  // Always build trusted DOM. The plain export uses the same renderer without
  // the editor, its draft history or the source address table.
  const shrunk=new WeakSet<Element>();
  let needsSizeCheck=false;
  function render(host: HTMLElement, text: string, marks: Mark[], draft=false) {
    host.replaceChildren();
    let cursor = 0;
    for (const {from,to,flags,size,shade,href} of marks) {
      if (from > cursor) host.append(text.slice(cursor,from));
      const node = doc.createElementNS("http://www.w3.org/1999/xhtml",
        href && !draft ? "a" : (flags & 1) ? "strong" : (flags & 2) ? "em" : "span");
      if (href && !draft) {
        node.setAttribute("href",href);
        node.setAttribute("rel","noopener noreferrer");
        node.setAttribute("target","_blank");
      }
      const style: Record<string,string> = {};
      if (flags & 1) style["font-weight"]="800";
      if (flags & 2) style["font-style"]="italic";
      if (flags & 12 || href) style["text-decoration-line"]=
        [(flags & 4 || href) ? "underline" : "",(flags & 8) ? "line-through" : ""].join(" ").trim();
      if (size !== 100) style["font-size"]=size+"%";
      if (!draft && size<100) {shrunk.add(node);needsSizeCheck=true}
      if (shade) {
        style["background-color"]=["","#ffe685","#abf6dc","#ffc5e5"][shade];
        style.color="#172036";
      }
      for (const [name,value] of Object.entries(style)) node.style.setProperty(name,value);
      node.textContent=text.slice(from,to);
      host.append(node);
      cursor=to;
    }
    if (cursor<text.length) host.append(text.slice(cursor));
  }
  const win = doc.defaultView!;
  // Measure the slide's native typography independently of preview zoom.
  // Only an explicit shrink can introduce a new violation.
  function vector(el: Element): el is SVGGraphicsElement {
    return el.namespaceURI === "http://www.w3.org/2000/svg" && "getScreenCTM" in el && typeof el.getScreenCTM === "function";
  }
  function readable(block: HTMLElement, scale: number) {
    if (scale >= 1 && !needsSizeCheck) return true;
    const floor = parseFloat(
      win.getComputedStyle(sheet).getPropertyValue("--direct-body-floor"),
    );
    if (!floor) return true;
    const walker = sheet.ownerDocument.createTreeWalker(
      block,
      NodeFilter.SHOW_TEXT,
    );
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const el = n.parentElement;
      if (!el || !n.nodeValue?.trim() || !el.getClientRects().length) continue;
      if (scale >= 1 && !shrunk.has(el)) continue;
      const small = el.closest(
        "table,.chart,figcaption,.table-note,.time-ref,small,svg,math,code,pre,[data-evidence]",
      );
      const minimum = small ? 16 : floor;
      let factor = scale;
      if (vector(el)) {
        const ctm = el.getScreenCTM();
        const zoom = sheet.getBoundingClientRect().width / 1920;
        if (ctm && zoom) factor = Math.hypot(ctm.c, ctm.d) / zoom;
      }
      if (
        parseFloat(win.getComputedStyle(el).fontSize) * factor + 0.01 <
        minimum
      )
        return false;
    }
    return true;
  }
  const alignment = blocks.map(b => b.style.textAlign);
  let drawn: Adjustment = {};
  function pose(i: number, p?: Change) {
    const b = blocks[i];
    const align = p?.align ?? alignment[i];
    if (b.style.textAlign !== align) b.style.setProperty("text-align",align);
    if (p) {
      b.style.transform = "translate(" + (p.x ?? 0) + "px," + (p.y ?? 0) +
        "px) scale(" + (p.scale ?? 1) + ")";
      b.classList.toggle("accented", !!p.accent);
    } else {
      b.style.removeProperty("transform");
      b.classList.remove("accented");
    }
  }
  function draw(items: Adjustment) {
    drawn = items;
    needsSizeCheck=false;
    blocks.forEach((_, i) => {
      const p = items[i];
      pose(i,p);
      runs[i].forEach((r, j) => {
        if (i >= roots && p?.text?.[j] === undefined && !p?.formats?.[j]) return;
        const text = p?.text?.[j] ?? (i < roots ? r.value : r.view.textContent ?? r.value);
        r.marks = p?.formats?.[j] ?? [];
        const multiline=text!==r.value && text.includes("\n");
        if (!r.marks.length && !multiline) {
          if (r.node.data !== text) r.node.data=text;
          if (r.view !== r.node) r.view.replaceWith(r.node);
          r.view=r.node;
        } else {
          const span=doc.createElementNS("http://www.w3.org/1999/xhtml","span");
          span.style.setProperty("white-space",multiline ? "pre-wrap" : "");
          render(span,text,r.marks);
          r.view.replaceWith(span);
          r.view=span;
        }
      });
    });
  }
  function valid() {
    const box = area.getBoundingClientRect();
    const children = parents.map((parent,i) => parent >= 0 && !!drawn[i]);
    const active = new Set(parents.filter((_,i) => children[i]));
    const rects = blocks.map((b,i) => {
      if (i >= roots && !active.has(parents[i])) return undefined;
      const rect = b.getBoundingClientRect();
      if (b.scrollHeight <= b.clientHeight + 1 || (active.has(i) && win.getComputedStyle(b).overflowY === "visible")) return rect;
      // Large display faces can extend below the CSS line box. Their visible
      // ink must fit inside the padded poster, the safe area and every gap.
      if (
        !b.matches(".v4-poster > p") ||
        win.getComputedStyle(b).overflowY !== "visible"
      )
        return undefined;
      const bottom =
        rect.bottom +
        (b.scrollHeight - b.clientHeight) *
          (rect.width / Math.max(1, b.offsetWidth));
      if (bottom > b.parentElement!.getBoundingClientRect().bottom)
        return undefined;
      return {
        left: rect.left,
        right: rect.right,
        top: rect.top,
        width: rect.width,
        bottom,
      };
    });
    if (!box.width || !box.height) return false;
    for (let i = 0; i < rects.length; i++) {
      const r = rects[i];
      if (i >= roots && !active.has(parents[i])) continue;
      if (
        !r?.width ||
        !readable(blocks[i], (drawn[i]?.scale ?? 1) * (drawn[parents[i]]?.scale ?? 1)) ||
        r.left < box.left - 0.75 ||
        r.right > box.right + 0.75 ||
        r.top < box.top - 0.75 ||
        r.bottom > box.bottom + 0.75 ||
        (blocks[i].scrollWidth > blocks[i].clientWidth + 1 &&
          !(active.has(i) && win.getComputedStyle(blocks[i]).overflowX === "visible"))
      )
        return false;
      for (let j = 0; j < i; j++) {
        const q = rects[j];
        if (!q || j === parents[i]) continue;
        if (
          Math.min(q.right, r.right) - Math.max(q.left, r.left) > 1 &&
          Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 1
        )
          return false;
      }
    }
    return true;
  }
  return { area, blocks, roots, parents, keys, runs, runMap, draw, valid, pose, render };
}

function attach(doc: Document, create: typeof surface, createNode: typeof makeElement) {
  const stage = doc.getElementById("stage")!;
  const tool = doc.getElementById("tweak")!;
  const grip = doc.getElementById("grip")!;
  const toast = doc.getElementById("toast")!;
  let saved = JSON.parse(
    doc.getElementById("adjustments")!.textContent || "{}",
  ) as Adjustments;
  const position = doc.getElementById("direct-position")!;
  const xInput = doc.getElementById("direct-x") as HTMLInputElement;
  const yInput = doc.getElementById("direct-y") as HTMLInputElement;
  const grouping = doc.getElementById("direct-group")!;
  const guides = [doc.getElementById("direct-x-guide")!,doc.getElementById("direct-y-guide")!];
  let cancelDrag: (() => void) | undefined;
  let toastTimer = 0;
  function status(text: string) {
    toast.textContent = text;
    toast.hidden = false;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toast.hidden = true;
    }, 2200);
  }
  const surfaces = new WeakMap<HTMLElement, ReturnType<typeof surface>>();
  let sheet: HTMLElement | null = null,
    selected: HTMLElement | null = null;
  let state: ReturnType<typeof surface>,
    items: Adjustment = {},
    item = -1;
  let undo: Adjustment[] = [],
    redo: Adjustment[] = [];
  let typing: HTMLElement | null = null;
  let lastTarget:Element|null=null;
  let closeEditor: ((cancel:boolean)=>void) | undefined;
  const clone = (a: Adjustment) => JSON.parse(JSON.stringify(a)) as Adjustment;
  function clear() {
    closeEditor?.(true);
    lastTarget=null;
    cancelDrag?.();
    position.hidden = true;
    selected?.classList.remove("chosen");
    selected = null;
    tool.hidden = grip.hidden = true;
  }
  function place() {
    if (!selected || !selected.getBoundingClientRect().width) {
      clear();
      return;
    }
    const r = selected.getBoundingClientRect();
    grouping.hidden = state.parents[item] < 0;
    tool.hidden = false;
    grip.hidden = !!typing;
    const left = Math.max(
      4,
      Math.min(r.left, window.innerWidth - tool.offsetWidth - 4),
    );
    const top =
      r.top > tool.offsetHeight + 6
        ? r.top - tool.offsetHeight - 4
        : Math.min(window.innerHeight - tool.offsetHeight - 4, r.bottom + 4);
    tool.style.transform = "translate(" + left + "px," + top + "px)";
    grip.style.transform =
      "translate(" + (r.right - 10) + "px," + (r.bottom - 10) + "px)";
  }
  function choose(target: Element) {
    const found = target.closest<HTMLElement>(".sheet");
    if (
      !found ||
      !found.dataset.key ||
      found.hasAttribute("data-edit-held") ||
      doc.documentElement.dataset.preview ||
      found.closest(".reading") ||
      found.dataset.key?.startsWith("ambiguous-")
    ) {
      clear();
      return;
    }
    if (sheet !== found) {
      clear();
      sheet = found;
      state = surfaces.get(found) ?? create(found);
      surfaces.set(found, state);
      items = clone(saved[found.dataset.key] ?? {});
      undo = [];
      redo = [];
    }
    let index = state.blocks.findIndex((b) => b.contains(target));
    if (selected && index >= 0 && (item === index || state.parents[item] === index)) {
      const child = state.blocks.findIndex((b,j) => state.parents[j] === index && b.contains(target));
      if (child >= 0) index = child;
    }
    if (index < 0) {
      clear();
      return;
    }
    clear();
    item = index;
    lastTarget=target;
    selected = state.blocks[item];
    selected.classList.add("chosen");
    place();
  }
  function apply(next: Adjustment, remember = true) {
    if (!sheet || sheet.hasAttribute("data-edit-held")) return false;
    state.draw(next);
    if (!state.valid()) {
      state.draw(items);
      status("겹침, 여백 또는 최소 글자 크기를 확인하세요.");
      place();
      return false;
    }
    if (remember) {
      undo.push(items);
      if (undo.length > 50) undo.shift();
      redo = [];
    }
    items = next;
    saved[sheet.dataset.key!] = next;
    sheet.dataset.directDirty = "true";
    const { path, generation } = doc.body.dataset;
    if (path)
      doc.body.dataset.adjusting = String(
        Number(doc.body.dataset.adjusting ?? 0) + 1,
      );
    parent.postMessage(
      { __achmage: "adjust", path, generation, key: sheet.dataset.key, items },
      "*",
    );
    place();
    return true;
  }
  function change(delta: Change) {
    const copy = clone(items);
    copy[item] = { ...copy[item], ...delta, card:state.keys[item] };
    if (delta.text || delta.formats || delta.align) copy[item].runMap = state.runMap(item);
    if (JSON.stringify(copy).length>120000) {
      status("수정 범위를 나눠주세요.");
      return false;
    }
    return apply(copy);
  }
  function back(forward: boolean) {
    const stack = forward ? redo : undo,
      other = forward ? undo : redo;
    const prior = stack.pop();
    if (!prior) return;
    const old = items;
    if (apply(prior, false)) other.push(old);
  }
  let suppress = false;
  function pixelRatio() {
    return sheet!.getBoundingClientRect().width / 1920 * (items[state.parents[item]]?.scale ?? 1);
  }
  function down(e: PointerEvent) {
    if (
      e.button !== 0 ||
      !e.isPrimary ||
      typing ||
      (e.pointerType === "touch" && stage.classList.contains("reading"))
    )
      return;
    const target = e.target as Element;
    if(e.pointerType==="touch"&&stage.dataset.lensPointer===String(e.pointerId))return;
    const resize = target === grip;
    if (!resize) {
      if (target.closest("a,button,dialog,.atlas-control")) return;
      if (!e.altKey && target.closest(
        "[data-vm], .atlas-board tr[data-row], table[data-figure] tr[data-row], .bar[data-row]",
      )) {
        clear();
        return;
      }
      choose(target);
    }
    if (!selected || !sheet || cancelDrag) return;
    const obj = selected;
    const factor = pixelRatio();
    if (!factor) return;
    const r = obj.getBoundingClientRect();
    const start = items[item] ?? {}, scale = start.scale ?? 1;
    const area = state.area.getBoundingClientRect();
    const scope = state.parents[item];
    const peers = state.blocks.flatMap((b,i) =>
      i !== item && state.parents[i] === scope ? [b.getBoundingClientRect()] : []);
    function axis(vertical: boolean) {
      const lo = vertical ? "top" : "left", hi = vertical ? "bottom" : "right";
      const first = r[lo], last = r[hi], center = (first + last)/2, width = last - first;
      const targets: Array<{ delta: number; line: number }> = [];
      const add = (from: number, line: number) => targets.push({delta:line-from, line});
      for (const p of [...peers,area]) {
        add(first,p[lo]);
        add(last,p[hi]);
        add(center,(p[lo]+p[hi])/2);
      }
      add(first,first-(vertical ? start.y ?? 0 : start.x ?? 0)*factor);
      const ordered = [...peers].sort((a,b) => a[lo]-b[lo]);
      for (const [index,p] of ordered.entries()) {
        const q = ordered[index+1];
        if (!q || q[lo] <= p[hi]) continue;
        const gap = q[lo]-p[hi];
        if (gap >= width) add(center,(p[hi]+q[lo])/2);
        add(last,p[lo]-gap);
        add(first,q[hi]+gap);
      }
      let locked: typeof targets[number] | undefined;
      const guide = guides[Number(vertical)];
      return (distance: number, fast: boolean, free: boolean) => {
        guide.hidden = true;
        if (free || fast || (locked && Math.abs(locked.delta-distance) >= 8)) locked=undefined;
        if (free) return distance;
        let nearest = locked;
        if (!nearest) {
          for (const candidate of targets) {
            const d = Math.abs(candidate.delta-distance);
            if (d <= 8 && (!nearest || d < Math.abs(nearest.delta-distance))) nearest=candidate;
          }
        }
        if (!nearest) return distance;
        if (!fast && Math.abs(nearest.delta-distance) <= 4) locked = nearest;
        guide.hidden = false;
        guide.classList.toggle("attached", !!locked);
        guide.style.transform = (vertical ? "translateY(" : "translateX(")+nearest.line+"px)";
        return locked?.delta ?? distance;
      };
    }
    const horizontal = axis(false), vertical = axis(true);
    const allowed = (x:number,y:number) =>
      r.left+x>=area.left-0.75 && r.right+x<=area.right+0.75 &&
      r.top+y>=area.top-0.75 && r.bottom+y<=area.bottom+0.75 &&
      !peers.some(p=>Math.min(p.right,r.right+x)-Math.max(p.left,r.left+x)>1 &&
                      Math.min(p.bottom,r.bottom+y)-Math.max(p.top,r.top+y)>1);
    let next: Change | undefined, frame = 0, latest = e, fast = false, moved = false;
    function paint() {
      frame = 0;
      const dx = latest.clientX - e.clientX, dy = latest.clientY - e.clientY;
      next = {...start,card:state.keys[item]};
      let conflict = false;
      if (resize) {
        const ratio = 1 + (2 * (dx * r.width + dy * r.height)) /
            (r.width * r.width + r.height * r.height);
        next.scale = Math.round(100 * Math.max(0.5, Math.min(2, scale*ratio)))/100;
      } else {
        const free = latest.ctrlKey || latest.metaKey;
        let x = horizontal(dx,fast,free), y = vertical(dy,fast,free);
        if (!allowed(x,y) && (x !== dx || y !== dy)) {
          x=dx;
          y=dy;
          for (const g of guides) g.hidden=true;
        }
        conflict = !allowed(x,y);
        next.x = Math.round((start.x ?? 0)+x/factor);
        next.y = Math.round((start.y ?? 0)+y/factor);
      }
      state.pose(item,next);
      obj.classList.toggle("conflict",conflict);
      tool.hidden = grip.hidden = true;
    }
    function move(m: PointerEvent) {
      if (m.pointerId !== e.pointerId || selected !== obj) return;
      if (!moved && Math.hypot(m.clientX-e.clientX,m.clientY-e.clientY) < 5) return;
      if (!moved) {
        moved = true;
        if (obj.hasPointerCapture(e.pointerId) || m.buttons) obj.setPointerCapture(e.pointerId);
        stage.classList.add("dragging");
        doc.getSelection()?.removeAllRanges();
      }
      m.preventDefault();
      const delta = Math.hypot(m.clientX-latest.clientX,m.clientY-latest.clientY);
      fast = delta>6 && delta/Math.max(1,m.timeStamp-latest.timeStamp)>1.25;
      latest=m;
      if (!frame) frame=window.requestAnimationFrame(paint);
    }
    function stop(m?: PointerEvent) {
      if (m && m.pointerId !== e.pointerId) return;
      cancelDrag = undefined;
      doc.removeEventListener("pointermove",move);
      doc.removeEventListener("pointerup",stop,true);
      doc.removeEventListener("pointercancel",stop,true);
      window.removeEventListener("blur",cancel);
      window.removeEventListener("resize",cancel);
      if (frame) {
        window.cancelAnimationFrame(frame);
        if (m?.type === "pointerup") paint();
      }
      for (const g of guides) g.hidden=true;
      stage.classList.remove("dragging");
      obj.classList.remove("conflict");
      if (!moved) return;
      m?.stopPropagation();
      if (m?.type !== "pointerup" || !next) {
        state.draw(items);
        place();
      } else change(next);
      suppress = true;
      window.setTimeout(() => { suppress=false; },0);
    }
    function cancel(){stop()}
    cancelDrag = cancel;
    doc.addEventListener("pointermove",move);
    doc.addEventListener("pointerup",stop,true);
    doc.addEventListener("pointercancel",stop,true);
    window.addEventListener("blur",cancel);
    window.addEventListener("resize",cancel);
  }
  function type(index=-1) {
    if (typing || !selected) return;
    if (index<0) {
      const card=state.blocks.find((b,i)=>state.parents[i]===item && b.contains(lastTarget));
      const candidates=state.runs[item];
      if (lastTarget) index=candidates.findIndex(r=>!r.locked && lastTarget?.contains(r.view));
      if (index<0) index=candidates.findIndex(r=>!r.locked && (!card || card.contains(r.view)));
    }
    const run = state.runs[item][index];
    if (!run || run.locked) {
      status(run ? "연결된 값과 장식 번호는 원자료에서 수정하세요." : "편집할 문구를 선택하세요.");
      return;
    }
    // F2 on a group should address the chosen card, never its decorative index.
    const child = state.blocks.findIndex((b,i) => state.parents[i] === item && b.contains(run.view));
    if (child >= 0) {
      selected.classList.remove("chosen");
      selected = state.blocks[item=child];
      selected.classList.add("chosen");
      index = state.runs[item].indexOf(run);
    }
    const box=selected, rows=state.runs[item], input=createNode(doc,"span");
    const panel=doc.getElementById("direct-format")!;
    const size=doc.getElementById("format-size") as HTMLSelectElement;
    const url=doc.getElementById("format-url") as HTMLInputElement;
    const baseAlign=box.style.textAlign;
    const text=run.view.textContent ?? run.value;
    const empty: InlineStyle={flags:0,size:100,shade:0,href:""};
    type Draft = {text:string; formats:Record<string,Mark[]>; align?:Change["align"]};
    let draft:Draft={text,formats:{[index]:run.marks},align:items[item]?.align};
    const history: Draft[]=[], future: Draft[]=[];
    const mirrors = new Map<number,HTMLElement>();
    let from=0, to=text.length, whole=false, composing=false;
    const cells = (value:string,marks:Mark[]) => {
      const chars=Array<InlineStyle>(value.length).fill(empty);
      for (const m of marks) chars.fill(m,m.from,m.to);
      return chars;
    };
    function pack(chars:InlineStyle[]) {
      const out:Mark[]=[];
      chars.forEach(({flags,size,shade,href},i)=>{
        if (!flags && size===100 && !shade && !href) return;
        const last=out[out.length-1];
        if (last && last.to===i && last.flags===flags && last.size===size &&
          last.shade===shade && last.href===href) last.to++;
        else out.push({from:i,to:i+1,flags,size,shade,href});
      });
      return out;
    }
    function push(next:Draft) {
      history.push(draft);
      if (history.length>50) history.shift();
      future.length=0;
      draft=next;
    }
    function remember() {
      const sel=doc.getSelection();
      if (!sel?.rangeCount || !input.contains(sel.anchorNode) || !input.contains(sel.focusNode)) return;
      const range=sel.getRangeAt(0), prefix=doc.createRange();
      prefix.selectNodeContents(input);
      prefix.setEnd(range.startContainer,range.startOffset);
      from=prefix.toString().length;
      to=from+range.toString().length;
    }
    function select() {
      input.focus({preventScroll:true});
      const walker=doc.createTreeWalker(input,NodeFilter.SHOW_TEXT);
      const range=doc.createRange();
      let n:Node|null, offset=0;
      range.selectNodeContents(input);
      while ((n=walker.nextNode())) {
        const end=offset+(n.nodeValue?.length??0);
        if (from>=offset && from<=end) range.setStart(n,from-offset);
        if (to>=offset && to<=end) {range.setEnd(n,to-offset);break}
        offset=end;
      }
      const sel=doc.getSelection();
      sel?.removeAllRanges();
      sel?.addRange(range);
    }
    function controls() {
      const mark=draft.formats[index].find(m=>m.from<=from && m.to>from) ?? empty;
      size.value=String(mark.size);
      if (doc.activeElement!==url) url.value=mark.href;
      for (const button of Array.from(panel.querySelectorAll("button"))) {
        const op=button.dataset.format!;
        const flag=Number(op);
        if (flag || ["whole","shade","left","center","right"].includes(op))
          button.setAttribute("aria-pressed",String(flag ? !!(mark.flags & flag) :
            op==="whole" ? whole : op==="shade" ? !!mark.shade : draft.align===op));
      }
    }
    function paint() {
      from=Math.min(from,draft.text.length);
      to=Math.min(to,draft.text.length);
      state.render(input,draft.text,draft.formats[index],true);
      box.style.setProperty("text-align",draft.align ?? baseAlign);
      rows.forEach((r,i)=>{
        if (i===index || r.locked) return;
        const marks=draft.formats[i];
        let preview=mirrors.get(i);
        if (marks) {
          if (!preview) {
            preview=createNode(doc,"span");
            mirrors.set(i,preview);
            r.view.replaceWith(preview);
          }
          state.render(preview,r.view.textContent ?? r.value,marks,true);
        } else if (preview) {
          preview.replaceWith(r.view);
          mirrors.delete(i);
        }
      });
      controls();
      place();
      select();
    }
    // Browser composition owns the DOM until compositionend. Preserve marks
    // on the untouched prefix and suffix while normalizing plain-text input.
    function sync() {
      const next=input.textContent ?? "";
      const old=draft.text;
      if (next===old) return;
      const chars=cells(old,draft.formats[index]);
      let a=0,b=0;
      while (a<old.length && a<next.length && old[a]===next[a]) a++;
      while (b<old.length-a && b<next.length-a && old[old.length-b-1]===next[next.length-b-1]) b++;
      const fill=chars[a] ?? chars[a-1] ?? empty;
      const spans=pack(chars.slice(0,a).concat(Array<InlineStyle>(next.length-a-b).fill(fill),chars.slice(old.length-b)));
      push({...draft,text:next,formats:{...draft.formats,[index]:spans}});
      remember();
    }
    function insert(value:string) {
      remember();
      const chars=cells(draft.text,draft.formats[index]);
      const spans=pack(chars.slice(0,from).concat(Array<InlineStyle>(value.length).fill(chars[from]??chars[from-1]??empty),chars.slice(to)));
      push({...draft,text:draft.text.slice(0,from)+value+draft.text.slice(to),
        formats:{...draft.formats,[index]:spans}});
      from=to=from+value.length;
      paint();
    }
    function markdown() {
      if (draft.text===text || !/[*~]/.test(draft.text) || input.closest("pre,code")) return;
      const chars=cells(draft.text,draft.formats[index]);
      const out:InlineStyle[]=[];
      let result="", last=0;
      const re=/(\*{1,3}|~~)([^\s*~](?:[^\n*~]*?[^\s*~])?)\1/g;
      for (const m of draft.text.matchAll(re)) {
        const at=m.index, key=m[1], content=m[2];
        result+=draft.text.slice(last,at)+content;
        for (let i=last;i<at;i++) out.push(chars[i]);
        const flag=key==="~~" ? 8 : key.length===3 ? 3 : key.length===2 ? 1 : 2;
        for(let i=0;i<content.length;i++) {
          const style=chars[at+key.length+i];
          out.push({...style,flags:style.flags|flag});
        }
        last=at+m[0].length;
      }
      if (!last) return;
      draft={...draft,text:result+draft.text.slice(last),formats:{...draft.formats,[index]:pack(out.concat(chars.slice(last)))}};
    }
    function finish(cancel=false) {
      if (typing!==input) return;
      if (!cancel) {sync();markdown()}
      closeEditor=undefined;
      typing=null;
      doc.removeEventListener("pointerdown",outside,true);
      doc.removeEventListener("selectionchange",track);
      panel.onclick=panel.onkeydown=size.onchange=null;
      input.replaceWith(run.view);
      for (const [i,preview] of mirrors) preview.replaceWith(rows[i].view);
      box.style.setProperty("text-align",baseAlign);
      tool.classList.remove("formatting");
      panel.hidden=true;
      if (!cancel && draft.text.trim() && (
        draft.text!==text || draft.align!==items[item]?.align ||
        Object.entries(draft.formats).some(([k,m])=>JSON.stringify(rows[Number(k)].marks)!==JSON.stringify(m)))) {
        const delta:Change={formats:{...items[item]?.formats,...draft.formats},align:draft.align};
        if (draft.text!==text) delta.text={...items[item]?.text,[index]:draft.text};
        change(delta);
      }
      place();
    }
    function action(op:string) {
      if (composing) return;
      if (op==="cancel" || op==="save") {finish(op==="cancel");return}
      if (op==="undo" || op==="redo") {
        const previous=(op==="undo" ? history : future).pop();
        if (previous) {
          (op==="undo" ? future : history).push(draft);
          draft=previous;
          from=0;to=draft.text.length;
          paint();
        }
        return;
      }
      if (op==="whole") {whole=!whole;controls();select();return}
      if (op==="left" || op==="center" || op==="right") {
        push({...draft,align:op});
        paint();
        return;
      }
      const href=url.value.trim();
      if (op==="link" && href && (!/^(?:https?:\/\/|mailto:)\S+$/i.test(href) || href.length>2048 || !URL.canParse(href))) {
        status("http, https 또는 mailto 링크를 입력하세요.");
        return;
      }
      const flag=Number(op), formats={...draft.formats};
      const mark=formats[index].find(m=>m.from<=from && m.to>from) ?? empty;
      rows.forEach((r,i)=>{
        if (r.locked || (i!==index && !whole)) return;
        const chars=cells(i===index ? draft.text : r.view.textContent ?? r.value, formats[i] ?? r.marks);
        const [start,end]=whole || from===to ? [0,chars.length] : [from,to];
        for(let n=start;n<end;n++) {
          const m=chars[n];
          if (flag) chars[n]={...m,flags:(mark.flags&flag)?m.flags&~flag:m.flags|flag};
          else if (op==="size") chars[n]={...m,size:Number(size.value)};
          else if (op==="shade") chars[n]={...m,shade:(mark.shade+1)%4};
          else if (op==="link") chars[n]={...m,href};
          else if (op==="clear") chars[n]=empty;
        }
        formats[i]=pack(chars);
      });
      push({...draft,formats,align:op==="clear" && whole ? undefined : draft.align});
      paint();
    }
    function track() {
      if (doc.activeElement===input && !composing) {remember();controls()}
    }
    function outside(e:PointerEvent) {
      const node=e.target as Node;
      if (!panel.contains(node) && !input.contains(node)) finish(false);
    }
    panel.onclick=e=>{
      const op=(e.target as Element).closest("button")?.dataset.format;
      if (op) action(op);
    };
    size.onchange=()=>action("size");
    panel.onkeydown=e=>{
      e.stopPropagation();
      if (e.isComposing) return;
      if (e.key==="Escape") {e.preventDefault();finish(true)}
      else if (e.key==="Enter" && e.target===url) {e.preventDefault();action("link")}
    };
    input.contentEditable="plaintext-only";
    input.className="typing";
    input.setAttribute("role","textbox");
    input.setAttribute("aria-label","표시 문구 편집");
    input.addEventListener("compositionstart",()=>{composing=true});
    input.addEventListener("compositionend",()=>{composing=false;sync()});
    input.oninput=()=>{if (!composing) sync()};
    input.onpaste=e=>{
      e.preventDefault();
      const value=e.clipboardData?.getData("text/plain");
      if (!composing && value) insert(value);
    };
    input.onkeydown=e=>{
      e.stopPropagation();
      if (composing || e.isComposing) return;
      if (e.key==="Escape") {e.preventDefault();finish(true)}
      else if (e.key==="Enter") {
        e.preventDefault();
        if (e.shiftKey) insert("\n");
        else finish(false);
      } else if (e.ctrlKey || e.metaKey) {
        const keys:Record<string,string>={b:"1",i:"2",u:"4",z:e.shiftKey?"redo":"undo",y:"redo"};
        const op=keys[e.key.toLowerCase()];
        if (op) {e.preventDefault();remember();action(op)}
      }
    };
    doc.addEventListener("pointerdown",outside,true);
    doc.addEventListener("selectionchange",track);
    run.view.replaceWith(input);
    typing=input;
    closeEditor=finish;
    tool.classList.add("formatting");
    position.hidden=true;
    panel.hidden=false;
    paint();
  }
  // A short tap selects an evidence block for the next edit. A held touch
  // belongs to the lens, so it cannot move the block or turn the page.
  stage.addEventListener("asu-evidence-tap",e=>{
    if(typing||stage.classList.contains("reading"))return;
    const target=e.target as Element;
    if(!target.closest("[data-vm],.atlas-board tr[data-row],table[data-figure] tr[data-row],.bar[data-row]"))choose(target);
  });
  stage.addEventListener("pointerdown", down);
  grip.addEventListener("pointerdown", down);
  stage.addEventListener("dragstart", (e) => e.preventDefault());
  stage.addEventListener(
    "click",
    (e) => {
      if (suppress) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
  stage.addEventListener("dblclick", (e) => {
    const el = e.target as Element;
    if (el.closest(".chart,.diagram,a,svg,math") || !selected) return;
    const pos = doc.caretPositionFromPoint?.(e.clientX, e.clientY);
    const runs = state.runs[item];
    const found = runs.findIndex((r) => !!pos && r.view.contains(pos.offsetNode));
    type(
      found >= 0
        ? found
        : Math.max(
            0,
            runs.findIndex((r) => !r.locked && (el.contains(r.view) || r.view.contains(el))),
          ),
    );
  });
  tool.onpointerdown = (e) => {
    if ((e.target as Element).closest("button")) e.preventDefault();
  };
  tool.addEventListener("keydown", e => {
    if (!(e.target as Element).closest("#direct-position input")) return;
    e.stopPropagation();
    if (e.key === "Enter") {
      e.preventDefault();
      tool.querySelector<HTMLButtonElement>('[data-op="move"]')?.click();
    }
  });
  function locate() {
    xInput.value=String(items[item]?.x ?? 0);
    yInput.value=String(items[item]?.y ?? 0);
    place();
  }
  tool.onclick = (e) => {
    if (!selected || typing) return;
    switch ((e.target as HTMLElement).dataset.op) {
      case "group":
        if (state.parents[item] >= 0) {
          clear();
          item = state.parents[item];
          selected = state.blocks[item];
          selected.classList.add("chosen");
          place();
        }
        break;
      case "position":
        position.hidden=!position.hidden;
        locate();
        break;
      case "move": {
        const x=xInput.valueAsNumber, y=yInput.valueAsNumber;
        if (Number.isFinite(x) && Number.isFinite(y) && Math.abs(x)<=1920 && Math.abs(y)<=1080)
          change({x:Math.round(x),y:Math.round(y)});
        else status("위치 입력값을 확인하세요.");
        locate();
        break;
      }
      case "align": {
        const a = state.area.getBoundingClientRect(), r=selected.getBoundingClientRect();
        const edge = (e.target as HTMLElement).dataset.edge!;
        const f = pixelRatio();
        if (!f) break;
        if (edge === "top" || edge === "bottom" || edge === "middle") {
          const dy = edge === "middle" ? (a.top+a.bottom-r.top-r.bottom)/2 : a[edge]-r[edge];
          change({y:Math.round((items[item]?.y??0)+dy/f)});
        } else {
          const dx = edge === "left" || edge === "right" ? a[edge]-r[edge] : (a.left+a.right-r.left-r.right)/2;
          change({x:Math.round((items[item]?.x??0)+dx/f)});
        }
        locate();
        break;
      }
      case "text":
        type();
        break;
      case "accent":
        change({ accent: !items[item]?.accent });
        break;
      case "smaller":
      case "larger": {
        const add =
          (e.target as HTMLElement).dataset.op === "larger" ? 0.05 : -0.05;
        change({
          scale: Math.min(
            2,
            Math.max(
              0.5,
              Math.round(100 * ((items[item]?.scale ?? 1) + add)) / 100,
            ),
          ),
        });
        break;
      }
      case "undo":
        back(false);
        break;
      case "redo":
        back(true);
        break;
      case "reset": {
        const c = clone(items);
        delete c[item];
        apply(c);
        break;
      }
      case "done":
        clear();
        break;
    }
  };
  doc.addEventListener(
    "keydown",
    (e) => {
      if (
        !selected ||
        e.isComposing ||
        typing ||
        doc.querySelector("dialog[open]")
      )
        return;
      if ((e.target as Element)?.closest?.("#tweak input") && e.key !== "Escape") return;
      if (e.key === "Escape") clear();
      else if (e.key === "F2") type();
      else if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "z")
        back(e.shiftKey);
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },
    true,
  );
  window.addEventListener("message", (e) => {
    const msg = e.data as {
      __achmage?: string;
      path?: string;
      generation?: string;
      message?: string;
    } | null;
    const data = doc.body.dataset;
    if (
      e.source !== parent ||
      msg?.__achmage !== "adjust-result" ||
      msg.path !== data.path ||
      msg.generation !== data.generation
    )
      return;
    const pending = Number(data.adjusting ?? 0) - 1;
    if (pending > 0) data.adjusting = String(pending);
    else delete data.adjusting;
    status(msg.message ?? "저장했습니다.");
  });
  stage.addEventListener("scroll", () => { cancelDrag?.(); place(); });
  window.addEventListener("resize", place);
  doc.addEventListener("pagechange", () => {
    clear();
    sheet = null;
  });
  doc.addEventListener("previewpending", clear);
  doc.addEventListener("pointerdown", (e) => {
    if (!(e.target as Element).closest("#stage,#grip,#tweak")) clear();
  });
  // The initial preview already contains validated display copies. Recover the
  // base text for Reset without keeping a second copy of every page.
  function recover() {
    const bases = JSON.parse(
      doc.getElementById("original-runs")?.textContent || "{}",
    ) as Record<string, string>;
    for (const el of Array.from(
      stage.querySelectorAll<HTMLElement>(".sheet[data-key]"),
    )) {
      const key = el.dataset.key!;
      if (!bases[key] || surfaces.has(el)) continue;
      const node = new DOMParser().parseFromString(bases[key], "text/html").body
        .firstElementChild!;
      el.replaceChildren(...Array.from(node.childNodes));
      const state = create(el);
      surfaces.set(el, state);
      state.draw(saved[key] ?? {});
    }
  }
  recover();
  doc.addEventListener("previewpatch", () => {
    saved = JSON.parse(
      doc.getElementById("adjustments")!.textContent || "{}",
    ) as Adjustments;
    recover();
  });
}

export function directMarkup(
  edits: Adjustments,
  bases: Record<string, string>,
) {
  return `<div hidden id="adjustments">${escape(JSON.stringify(edits))}</div><div hidden id="original-runs">${escape(JSON.stringify(bases))}</div>
<div id="tweak" hidden role="toolbar" aria-label="슬라이드 요소">
<div id="direct-format" hidden>
<div><button data-format="whole" title="선택 구간 또는 박스의 모든 문구" aria-pressed="false">박스 전체</button>
<button data-format="1" title="굵게 (Ctrl+B)" aria-label="굵게">B</button><button data-format="2" title="기울임 (Ctrl+I)" aria-label="기울임">I</button><button data-format="4" title="밑줄 (Ctrl+U)" aria-label="밑줄">U</button><button data-format="8" title="취소선" aria-label="취소선">S</button>
<select id="format-size" aria-label="글자 크기"><option value="60">60%</option><option value="75">75%</option><option value="85">85%</option><option value="90">90%</option><option value="100">100%</option><option value="110">110%</option><option value="120">120%</option><option value="125">125%</option><option value="140">140%</option><option value="150">150%</option><option value="175">175%</option><option value="200">200%</option></select>
<button data-format="shade" title="노랑, 민트, 분홍, 강조 없음">강조색</button><button data-format="clear">서식 지우기</button></div>
<div><button data-format="left">왼쪽</button><button data-format="center">가운데</button><button data-format="right">오른쪽</button>
<input type="url" id="format-url" placeholder="https://" aria-label="링크 주소"><button data-format="link" title="빈 주소는 링크를 지웁니다">링크</button></div>
<div><button data-format="undo" aria-label="편집 취소" title="편집 취소">↶</button><button data-format="redo" aria-label="다시 실행">↷</button>
<button data-format="cancel">취소</button><button data-format="save">적용</button></div></div>
<button id="direct-group" data-op="group" hidden>묶음</button><button data-op="text" title="표시 문구 (F2)">Aa</button><button data-op="accent">강조</button><button data-op="smaller">−</button><button data-op="larger">+</button><button data-op="position" title="정렬 및 위치 조절">위치</button><button data-op="undo" title="되돌리기">↶</button><button data-op="redo" title="다시 실행">↷</button><button data-op="reset">복원</button><button data-op="done" title="선택 해제">✓</button>
<div id="direct-position" hidden>
<div><button data-op="align" data-edge="left">왼쪽</button><button data-op="align" data-edge="center">가운데</button><button data-op="align" data-edge="right">오른쪽</button>
<button data-op="align" data-edge="top">위</button><button data-op="align" data-edge="middle">중간</button><button data-op="align" data-edge="bottom">아래</button></div>
<label>X <input id="direct-x" type="number" min="-1920" max="1920" aria-label="가로 이동량"></label>
<label>Y <input id="direct-y" type="number" min="-1080" max="1080" aria-label="세로 이동량"></label>
<button data-op="move">적용</button></div></div>
<div id="direct-x-guide" hidden></div><div id="direct-y-guide" hidden></div>
<button id="grip" hidden aria-label="크기 조절"></button><output hidden id="toast" role="status"></output>`;
}
export const directStyle = `
#tweak,#grip{position:fixed;top:0;left:0;z-index:5;touch-action:none}
#tweak{max-width:calc(100vw - 8px);box-sizing:border-box;font-size:14px;background:#111c30;color:white;border-radius:15px;padding:4px;box-shadow:0 4px 16px #00163644}
#tweak button{padding:7px 9px;background:transparent}
#tweak button:hover{background:#314661}
#tweak.formatting>:not(#direct-format){display:none}
#direct-format{max-width:min(465px,calc(100vw - 20px));max-height:calc(100dvh - 20px);overflow:auto;touch-action:pan-y}
#direct-format>div{display:flex;flex-wrap:wrap;align-items:center;gap:2px}
#direct-format>div+div{border-top:1px solid #415471}
#direct-format>div:last-child{justify-content:flex-end}
#direct-format input,#direct-format select{font:inherit;background:#20324c;color:white;padding:5px;border:1px solid #546e94;border-radius:6px}
#direct-format input{width:120px;min-width:60px;flex:1}
#direct-format button{color:white;border-radius:6px;min-height:32px}
#direct-format [aria-pressed=true],#direct-format [data-format=save]{background:#255fc6}
#direct-format [data-format="1"]{font-weight:900}
#direct-format [data-format="2"]{font-style:italic}
#direct-format [data-format="4"]{text-decoration:underline}
#direct-format [data-format="8"]{text-decoration:line-through}
#stage .sheet .typing{user-select:text;touch-action:auto;white-space:pre-wrap}
#direct-position{padding:4px;text-align:center;border-top:1px solid #456}
#direct-position input{width:66px;background:#20324c;color:white;padding:5px 8px;border-radius:6px}
#direct-x-guide,#direct-y-guide{position:fixed;top:0;left:0;pointer-events:none;z-index:4;background:#3489ffb8}
#direct-x-guide{height:100vh;width:1px}#direct-y-guide{width:100vw;height:1px}
#direct-x-guide.attached,#direct-y-guide.attached{background:#ee3695}
#stage .sheet .chosen{transition:none;touch-action:none}
#grip{width:20px;height:20px;padding:0;border-radius:6px;border:3px solid white;background:#2365fa;cursor:nwse-resize}
.sheet .chosen{outline:3px solid #347afb;outline-offset:4px;cursor:move}
.sheet .conflict{outline-color:#ed315c}
.sheet .typing{background:var(--paper);color:var(--ink);outline:2px solid #3572f8;cursor:text}
.dragging{user-select:none}
#toast{position:fixed;bottom:104px;left:50%;transform:translateX(-50%);z-index:7;color:white;background:#11223e;border-radius:18px;padding:10px 20px}
`;
export function directScript() {
  return "(" + attach.toString() + ")(document," + surface.toString() + "," + makeElement.toString() + ");";
}

export async function adjusted(
  pages: Page[],
  changes: Adjustments,
  host: Document,
  style: string,
  signal?: AbortSignal,
) {
  const originals: Record<string, string> = {};
  const accepted: Adjustments = {};
  const output = pages.slice();
  const keys = new Set(pages.map((p) => p.key));
  const pending = Object.keys(changes).filter((k) => !keys.has(k));
  let held = pending.length;
  if (!pages.some((p) => changes[p.key]))
    return { output, originals, accepted, held, pending };
  const frame = makeElement(host, "iframe");
  frame.className = "achmage-measure-plane";
  host.body.appendChild(frame);
  try {
    const doc = frame.contentDocument!;
    const css = makeElement(doc, "style");
    css.textContent = "body{margin:0}" + style;
    doc.head.appendChild(css);
    for (const [i, p] of pages.entries()) {
      signal?.throwIfAborted();
      if (!changes[p.key]) continue;
      const el = doc.importNode(
        new DOMParser().parseFromString(p.html, "text/html").body
          .firstElementChild!,
        true,
      ) as HTMLElement;
      doc.body.replaceChildren(el);
      const state = surface(el);
      let patch: Adjustment;
      try {
        patch = safeAdjustment(changes[p.key]);
      } catch {
        pending.push(p.key);
        held++;
        continue;
      }
      if (
        Object.entries(patch).some(
          ([index, delta]) =>
            !state.blocks[Number(index)] ||
            delta.card !== state.keys[Number(index)] ||
            // A legacy key hashes the full markup. An older semantic key
            // alone cannot prove which of several text runs was edited.
            ((!!delta.formats || !!delta.align) && delta.runMap !== state.runMap(Number(index))) ||
            (Object.keys(delta.text ?? {}).length > 0 &&
              (delta.runMap === undefined
                ? !!p.plan && p.key !== p.legacyKey
                : delta.runMap !== state.runMap(Number(index)))) ||
            Object.entries(delta.formats ?? {}).some(([key,marks]) => {
              const target=state.runs[Number(index)]?.[Number(key)];
              if (!target || target.locked) return true;
              const parent=state.parents[Number(index)];
              const inherited=parent<0 ? undefined : patch[parent]?.text?.[state.runs[parent].indexOf(target)];
              const text=delta.text?.[key] ?? inherited ?? target.value;
              return marks.some(({from,to}) => to>text.length ||
                /[\uDC00-\uDFFF]/.test(text.charAt(from)) ||
                /[\uDC00-\uDFFF]/.test(text.charAt(to)));
            }) ||
            Object.keys(delta.text ?? {}).some((run) => {
              const target = state.runs[Number(index)]?.[Number(run)];
              return (
                !target || (target.locked && !!(delta.card || delta.formats || delta.align)) ||
                target.node.parentElement?.closest("[data-evidence]")
              );
            }),
        )
      ) {
        pending.push(p.key);
        held++;
        continue;
      }
      state.draw(patch);
      void el.offsetWidth;
      await doc.fonts.ready;
      if (!state.valid()) {
        pending.push(p.key);
        held++;
        continue;
      }
      originals[p.key] = p.html;
      accepted[p.key] = patch;
      const area = el.querySelector<HTMLElement>(".area");
      const plan = p.plan?.resolved && area
        ? { ...p.plan, resolved: { ...p.plan.resolved, occupancy: measureOccupancy(area) } }
        : p.plan;
      output[i] = { ...p, plan, html: el.outerHTML, ...(p.slideReview?{
        slideReview:editedReview(p.slideReview,area),
        selectionTrace:p.selectionTrace?.map(t=>({...t,recipe:undefined,recipeCheck:undefined,focus:undefined,
          path:t.path?{...t.path,shown:0,chosen:0,stage:"commit" as const}:undefined,verified:"pending" as const})),
      }:{}) };
    }
  } finally {
    frame.remove();
  }
  return { output, originals, accepted, held, pending };
}
