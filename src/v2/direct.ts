import { editedReview } from "../../studies/reading/review";
import { makeElement } from "./dom";
import { measureOccupancy } from "../v4/measurement";
import type { Page } from "./layout";
import { escape } from "./source";
export interface Change {
  x?: number;
  y?: number;
  scale?: number;
  accent?: boolean;
  text?: Record<string, string>;
  /** Boundaries and inline tags within the text authenticated by the page key. */
  runMap?: string;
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
  if (!raw || typeof raw !== "object" || JSON.stringify(raw).length > 120000)
    throw Error("수정 범위를 확인하세요.");
  const out: Adjustment = {};
  for (const [i, c] of Object.entries(raw as Adjustment)) {
    if (!/^(0|[1-9]\d{0,4})$/.test(i) || typeof c !== "object" || !c)
      throw Error("대상을 찾지 못했습니다.");
    const { x = 0, y = 0, scale = 1, accent = false, text = {}, runMap } = c;
    if (
      ![x, y, scale].every(Number.isFinite) ||
      Math.abs(x) > 1920 ||
      Math.abs(y) > 1080 ||
      scale < 0.5 ||
      scale > 2 ||
      (runMap !== undefined && typeof runMap !== "string") ||
      typeof accent !== "boolean"
    )
      throw Error("편집 범위를 벗어났습니다.");
    for (const [k, t] of Object.entries(text))
      if (!/^(0|[1-9]\d{0,5})$/.test(k) || typeof t !== "string" || !t.trim())
        throw Error("표시 문구를 확인하세요.");
    out[i] = { x, y, scale, accent, text, runMap };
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
  const runs = blocks.map((b) => {
    const walker = sheet.ownerDocument.createTreeWalker(
      b,
      NodeFilter.SHOW_TEXT,
    );
    const texts: { node: Text; value: string; start: number }[] = [];
    let offset = 0;
    let n: Node | null;
    while ((n = walker.nextNode())) {
      const start = offset;
      if (!n.parentElement?.closest("[data-evidence]"))
        offset += n.nodeValue?.length ?? 0;
      if (
        !n.nodeValue?.trim() ||
        n.parentElement?.closest("svg,math,.chart,.diagram")
      )
        continue;
      texts.push({ node: n as Text, value: n.nodeValue, start });
    }
    return texts;
  });
  // The existing semantic hash covers the concatenated unit text. Record
  // exact UTF-16 spans and enclosing inline tags as well, so redistributing
  // emphasis cannot change which text is replaced. No extra source text is
  // retained in settings.
  function runMap(index: number) {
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
  }
  const win = sheet.ownerDocument.defaultView!;
  // Measure the slide's native typography independently of preview zoom.
  // Only an explicit shrink can introduce a new violation.
  function vector(el: Element): el is SVGGraphicsElement {
    return el.namespaceURI === "http://www.w3.org/2000/svg" && "getScreenCTM" in el && typeof el.getScreenCTM === "function";
  }
  function readable(block: HTMLElement, scale: number) {
    if (scale >= 1) return true;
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
  let drawn: Adjustment = {};
  function draw(items: Adjustment) {
    drawn = items;
    blocks.forEach((b, i) => {
      const p = items[i];
      if (p) {
        b.style.transform =
          "translate(" +
          (p.x ?? 0) +
          "px," +
          (p.y ?? 0) +
          "px) scale(" +
          (p.scale ?? 1) +
          ")";
        b.classList.toggle("accented", !!p.accent);
      } else {
        b.style.removeProperty("transform");
        b.classList.remove("accented");
      }
      runs[i].forEach((r, j) => {
        r.node.data = p?.text?.[j] ?? r.value;
      });
    });
  }
  function valid() {
    const box = area.getBoundingClientRect();
    const rects = blocks.map((b) => {
      const rect = b.getBoundingClientRect();
      if (b.scrollHeight <= b.clientHeight + 1) return rect;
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
      if (
        !r?.width ||
        !readable(blocks[i], drawn[i]?.scale ?? 1) ||
        r.left < box.left - 0.75 ||
        r.right > box.right + 0.75 ||
        r.top < box.top - 0.75 ||
        r.bottom > box.bottom + 0.75 ||
        blocks[i].scrollWidth > blocks[i].clientWidth + 1
      )
        return false;
      for (let j = 0; j < i; j++) {
        const q = rects[j]!;
        if (
          Math.min(q.right, r.right) - Math.max(q.left, r.left) > 1 &&
          Math.min(q.bottom, r.bottom) - Math.max(q.top, r.top) > 1
        )
          return false;
      }
    }
    return true;
  }
  return { blocks, runs, runMap, draw, valid };
}

function attach(doc: Document, create: typeof surface, createNode: typeof makeElement) {
  const stage = doc.getElementById("stage")!;
  const tool = doc.getElementById("tweak")!;
  const grip = doc.getElementById("grip")!;
  const toast = doc.getElementById("toast")!;
  let saved = JSON.parse(
    doc.getElementById("adjustments")!.textContent || "{}",
  ) as Adjustments;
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
  const clone = (a: Adjustment) => JSON.parse(JSON.stringify(a)) as Adjustment;
  function clear() {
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
    tool.hidden = grip.hidden = false;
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
    const index = state.blocks.findIndex((b) => b.contains(target));
    if (index < 0) {
      clear();
      return;
    }
    clear();
    item = index;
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
    copy[item] = { ...copy[item], ...delta };
    if (delta.text) copy[item].runMap = state.runMap(item);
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
      // An interactive mark owns taps and comparisons. Drag the surround
      // (or Alt-drag a mark) to adjust the containing layout block.
      if (
        !e.altKey &&
        target.closest(
          "[data-vm], .atlas-board tr[data-row], table[data-figure] tr[data-row], .bar[data-row]",
        )
      ) {
        clear();
        return;
      }
      choose(target);
    }
    if (!selected || !sheet) return;
    const obj = selected;
    const factor = sheet.getBoundingClientRect().width / 1920;
    const r = obj.getBoundingClientRect();
    const start = items[item] ?? {},
      scale = start.scale ?? 1;
    let next: Adjustment | undefined;
    function move(m: PointerEvent) {
      if (m.pointerId !== e.pointerId || selected !== obj) return;
      const dx = m.clientX - e.clientX,
        dy = m.clientY - e.clientY;
      if (!next && Math.hypot(dx, dy) < 5) return;
      if (!next) {
        obj.setPointerCapture(m.pointerId);
        stage.classList.add("dragging");
        doc.getSelection()?.removeAllRanges();
      }
      m.preventDefault();
      next = clone(items);
      if (resize) {
        const ratio =
          1 +
          (2 * (dx * r.width + dy * r.height)) /
            (r.width * r.width + r.height * r.height);
        next[item] = {
          ...start,
          scale:
            Math.round(100 * Math.max(0.5, Math.min(2, scale * ratio))) / 100,
        };
      } else {
        const snap = (v: number) => (Math.abs(v) < 6 ? 0 : Math.round(v));
        next[item] = {
          ...start,
          x: snap((start.x ?? 0) + dx / factor),
          y: snap((start.y ?? 0) + dy / factor),
        };
      }
      state.draw(next);
      place();
      obj.classList.toggle("conflict", !state.valid());
    }
    function stop(m: PointerEvent) {
      if (m.pointerId !== e.pointerId) return;
      doc.removeEventListener("pointermove", move);
      doc.removeEventListener("pointerup", stop, true);
      doc.removeEventListener("pointercancel", stop, true);
      stage.classList.remove("dragging");
      obj.classList.remove("conflict");
      if (!next) return;
      m.stopPropagation();
      if (m.type === "pointercancel") state.draw(items);
      else apply(next);
      suppress = true;
      window.setTimeout(() => {
        suppress = false;
      }, 0);
    }
    doc.addEventListener("pointermove", move);
    doc.addEventListener("pointerup", stop, true);
    doc.addEventListener("pointercancel", stop, true);
  }
  function type(index: number) {
    if (typing || !selected) return;
    const run = state.runs[item][index];
    if (!run) {
      status("도식은 도식 편집에서 수정할 수 있습니다.");
      return;
    }
    if (run.node.parentElement?.closest("[data-evidence]")) {
      status("연결된 값은 원자료에서 수정하세요.");
      return;
    }
    const input = createNode(doc, "span");
    input.contentEditable = "plaintext-only";
    input.className = "typing";
    const prior = run.node.data;
    input.textContent = prior;
    run.node.replaceWith(input);
    typing = input;
    tool.hidden = grip.hidden = true;
    let cancel = false;
    input.onkeydown = (e) => {
      e.stopPropagation();
      if (e.isComposing) return;
      if (e.key === "Escape" || (e.key === "Enter" && !e.shiftKey)) {
        e.preventDefault();
        cancel = e.key === "Escape";
        input.blur();
      }
    };
    input.onblur = () => {
      const value = input.innerText;
      input.replaceWith(run.node);
      typing = null;
      if (!cancel && value.trim() && value !== prior)
        change({ text: { ...items[item]?.text, [index]: value } });
      place();
    };
    input.focus();
    const range = doc.createRange();
    range.selectNodeContents(input);
    const sel = doc.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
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
    const found = runs.findIndex((r) => r.node === pos?.offsetNode);
    type(
      found >= 0
        ? found
        : Math.max(
            0,
            runs.findIndex((r) => el.contains(r.node)),
          ),
    );
  });
  tool.onpointerdown = (e) => e.preventDefault();
  tool.onclick = (e) => {
    if (!selected) return;
    switch ((e.target as HTMLElement).dataset.op) {
      case "text":
        type(0);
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
      if (e.key === "Escape") clear();
      else if (e.key === "F2") type(0);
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
  stage.addEventListener("scroll", place);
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
<button data-op="text" title="표시 문구 (F2)">Aa</button><button data-op="accent">강조</button><button data-op="smaller">−</button><button data-op="larger">+</button><button data-op="undo" title="되돌리기">↶</button><button data-op="redo" title="다시 실행">↷</button><button data-op="reset">복원</button><button data-op="done">✓</button></div>
<button id="grip" hidden aria-label="크기 조절"></button><output hidden id="toast" role="status"></output>`;
}
export const directStyle = `
#tweak,#grip{position:fixed;top:0;left:0;z-index:5;touch-action:none}
#tweak{background:#111c30;color:white;border-radius:15px;padding:4px;box-shadow:0 4px 16px #00163644}
#tweak button{padding:7px 9px;background:transparent}
#tweak button:hover{background:#314661}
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
            // A legacy key hashes the full markup. An older semantic key
            // alone cannot prove which of several text runs was edited.
            (Object.keys(delta.text ?? {}).length > 0 &&
              (delta.runMap === undefined
                ? !!p.plan && p.key !== p.legacyKey
                : delta.runMap !== state.runMap(Number(index)))) ||
            Object.keys(delta.text ?? {}).some((run) => {
              const target = state.runs[Number(index)]?.[Number(run)];
              return (
                !target || target.node.parentElement?.closest("[data-evidence]")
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
