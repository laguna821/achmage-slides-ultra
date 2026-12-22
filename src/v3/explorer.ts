import type { makeElement } from "../v2/dom";
import type { EditorEntry } from "../v2/edits";

// Kept closed so the exact same interactions travel inside standalone HTML.
export function installAtlas(
  doc: Document,
  stop: () => void,
  entries: EditorEntry[],
  createNode: typeof makeElement,
) {
  const win = doc.defaultView!,
    ns = "http://www.w3.org/2000/svg";
  const selector = "[data-vm],.bar[data-row],tr[data-row]";
  type Hit = (HTMLElement | SVGElement) & { dataset: DOMStringMap };
  const all = (e: ParentNode, s: string) =>
    Array.from(e.querySelectorAll<Hit>(s));
  const hint = createNode(doc, "aside");
  hint.id = "atlas-hint";
  hint.hidden = true;
  hint.setAttribute("aria-label", "자료 비교");
  const status = createNode(doc, "span");
  status.setAttribute("role", "status");
  const list = createNode(doc, "select");
  list.setAttribute("aria-label", "원자료에서 선택");
  const button = (label: string, fn: () => void) => {
    const b = createNode(doc, "button");
    b.type = "button";
    b.textContent = label;
    b.onclick = fn;
    hint.append(b);
    return b;
  };
  hint.append(status, list);
  const pin = button("비교 +", () => {
    if (active) toggle(active);
  });
  const link = button("연결 저장", () => {
    if (!active || pins.length !== 2) return;
    const table = pins.find(
      (m) =>
        (m.closest("[data-figure]") && m.dataset.vr) ||
        m.closest("table[data-figure]"),
    );
    const node = pins.find((m) => m.dataset.vk != null);
    const entry = entries.find(
      (q) =>
        q.key === table?.closest<HTMLElement>("[data-figure]")?.dataset.figure,
    );
    const other = node?.closest<HTMLElement>("[data-figure]")?.dataset.figure;
    const row =
      table && (table.dataset.vi ?? table.dataset.row?.split("-").pop());
    if (
      !entry?.visual ||
      !other ||
      !node ||
      !row ||
      row.includes(" ") ||
      !node.dataset.vk
    ) {
      status.textContent = "원표 한 행과 도식 한 항목을 골라 주세요.";
      return;
    }
    const p = entry.visual.patch,
      links = [
        ...(p.links ?? []).filter((a) => a[0] !== row || a[1] !== other),
        [row, other, node.dataset.vk],
      ];
    win.parent.postMessage(
      { __achmage: "figure", path: doc.body.dataset.path, generation: doc.body.dataset.generation, key: entry.key, patch: { ...p, links } },
      "*",
    );
  });
  button("×", () => clear());
  // One auto-sized surface for concurrent mark comparisons and route
  // exploration. The zoom dialog has its own, separate coordinate space.
  const inspector = createNode(doc, "div");
  inspector.id = "viz-inspector";
  doc.body.appendChild(inspector);
  inspector.appendChild(hint);
  let pins: Hit[] = [],
    active: Hit | undefined,
    held = false,
    delay = 0,
    focusOwner: Element | undefined,
    frame = 0;
  let decorated: Hit[] = [];
  const marker = (t: EventTarget | null) =>
    t instanceof Element ? t.closest<Hit>(selector) : null;
  const sheet = (e: Element) => e.closest(".sheet") ?? doc.body;
  const figure = (m: Element) =>
    m.closest<HTMLElement>("[data-viz],figure,table")!;
  const values = (m: Hit) =>
    m.dataset.vr?.split(" ") ?? (m.dataset.row ? [m.dataset.row] : []);
  const text = (m: Hit) =>
    m.dataset.vl || Array.from(m.children, (x) => x.textContent).join(" · ");
  const identity = (m: Hit) =>
    [
      m.closest("[data-figure]")?.getAttribute("data-figure") || "",
      figure(m)?.dataset.viz,
      m.dataset.vk ?? m.dataset.vm ?? m.dataset.row,
    ].join("\u0001");
  function erase() {
    for (const z of decorated) {
      delete z.dataset.vstate;
      delete z.dataset.vactive;
    }
    decorated = [];
    all(doc, "[data-guide]").forEach((n) => n.remove());
  }
  function clear() {
    win.clearTimeout(delay);
    win.cancelAnimationFrame(frame);
    erase();
    active = undefined;
    pins = [];
    held = false;
    hint.hidden = true;
    focusOwner = undefined;
  }
  function overlay(m: Hit) {
    const svg = m.closest("svg");
    if (!svg || !svg.getScreenCTM()) return;
    const r = m.getBoundingClientRect(),
      p = new DOMPoint(r.x + r.width / 2, r.y + r.height / 2).matrixTransform(
        svg.getScreenCTM()!.inverse(),
      );
    const x = Number(m.dataset.vx ?? p.x),
      y = Number(m.dataset.vy ?? p.y),
      fx = m.dataset.ve ?? "",
      v = svg.viewBox.baseVal;
    if (![x, y].every(Number.isFinite) || v.width <= 0) return;
    const g = doc.createElementNS(ns, "g");
    g.setAttribute("data-guide", fx);
    g.setAttribute("aria-hidden", "true");
    const line = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      dashed = true,
    ) => {
      const s = doc.createElementNS(ns, "path");
      s.setAttribute("d", "M" + x1 + " " + y1 + "L" + x2 + " " + y2);
      s.setAttribute("fill", "none");
      s.setAttribute("stroke", "var(--accent)");
      s.setAttribute("stroke-width", "2");
      if (dashed) s.setAttribute("stroke-dasharray", "6 5");
      g.append(s);
    };
    const circle = (cx: number, cy: number, radius: number) => {
      const s = doc.createElementNS(ns, "circle");
      s.setAttribute("cx", String(cx));
      s.setAttribute("cy", String(cy));
      s.setAttribute("r", String(radius));
      s.setAttribute("fill", "none");
      s.setAttribute("stroke", "var(--accent)");
      s.setAttribute("stroke-width", "3");
      g.append(s);
    };
    const left = v.x,
      top = v.y,
      right = left + v.width,
      bottom = top + v.height;
    if (
      /cross|rank|cell|cohort|day|wick|point|project|score|fold|front|event|frame|tilt|bin/.test(
        fx,
      )
    )
      line(x, top + 8, x, bottom - 12);
    if (
      /cell|point|cohort|day|area|project|cross|column|event|message|rank|tilt/.test(
        fx,
      )
    )
      line(left + 8, y, right - 8, y);
    if (/spoke/.test(fx))
      line(
        v.width * (svg.closest(".viz") ? 0.444 : 0.5),
        v.height / 2,
        x,
        y,
        false,
      );
    const scale = svg.getScreenCTM()!.a || 1,
      w = r.width / scale,
      h = r.height / scale;
    if (
      /bits|interval|gap|whisker|members|target|gene|boundary|tip|span|column|proof|transition|port|time|parent|domain|list/.test(
        fx,
      )
    ) {
      const start = Math.max(left, x - w / 2),
        end = Math.min(right, x + w / 2),
        b = Math.min(bottom - 5, y + h / 2 + 5);
      line(start, b, end, b, false);
      line(start, b - 5, start, b + 3, false);
      line(end, b - 5, end, b + 3, false);
    }
    if (
      /day|cross|point|spoke|project|vertex|event|rank|merge|swarm|tip|score|wick/.test(
        fx,
      )
    )
      circle(x, y, 12);
    if (
      /message|ribbon|handoff|exchange|flight|rail|edge|branch|bone|gate|draw|poly/.test(
        fx,
      )
    ) {
      const src = m instanceof SVGPathElement ? m : m.querySelector("path");
      if (src && src.getScreenCTM()) {
        const copy = doc.createElementNS(ns, "path");
        const matrix = svg
          .getScreenCTM()!
          .inverse()
          .multiply(src.getScreenCTM()!);
        copy.setAttribute(
          "transform",
          "matrix(" +
            [matrix.a, matrix.b, matrix.c, matrix.d, matrix.e, matrix.f].join(
              " ",
            ) +
            ")",
        );
        copy.setAttribute("d", src.getAttribute("d") ?? "");
        copy.setAttribute("class", "atlas-ray");
        copy.setAttribute("pathLength", "1");
        g.append(copy);
      }
    }
    if (g.children.length) svg.append(g);
  }
  function select(m: Hit, sticky = false) {
    if (!m.isConnected || !figure(m) || !m.getBoundingClientRect().width)
      return;
    stop();
    win.clearTimeout(delay);
    erase();
    active = m;
    held = sticky;
    const area = sheet(m),
      fig = figure(m);
    const peers = all(area, selector);
    const links = new Map<string, string[]>();
    for (const el of all(area, "[data-vlinks]")) {
      const table = el.closest("table") ?? el;
      const prefix =
        table
          .querySelector("[data-row]")
          ?.getAttribute("data-row")
          ?.split("-")[0] ??
        table
          .querySelector("[data-vr]")
          ?.getAttribute("data-vr")
          ?.split("-")[0];
      if (!prefix) continue;
      for (const [idx, other, key] of JSON.parse(
        el.dataset.vlinks ?? "[]",
      ) as string[][])
        links.set(other + "/" + key, [prefix + "-" + idx]);
    }
    // Only explicitly labelled unique ID columns are join keys between independent inputs.
    for (const table of all(area, "table[data-figure]")) {
      const j = all(table, "th").findIndex((t) =>
        /^(?:id|항목id|사업id|노드id|식별자|코드)$/i.test(
          t.textContent.replace(/\s/g, ""),
        ),
      );
      if (j < 0) continue;
      const rows = all(table, "tr[data-row]"),
        ids = rows.map((t) => t.children[j]?.textContent?.trim());
      if (new Set(ids).size !== rows.length) continue;
      for (const other of all(area, ".diagram[data-figure]"))
        for (const z of all(other, "[data-vk]")) {
          const i = ids.indexOf(z.dataset.vk ?? "");
          if (i >= 0 && !links.has(other.dataset.figure + "/" + z.dataset.vk))
            links.set(other.dataset.figure + "/" + z.dataset.vk, [
              rows[i].dataset.row!,
            ]);
        }
    }
    const keys = (el: Hit) =>
      el.dataset.vk
        ? (links.get(
            el.closest<HTMLElement>("[data-figure]")?.dataset.figure +
              "/" +
              el.dataset.vk,
          ) ?? [])
        : values(el);
    function flag(el: Hit, s: string) {
      if (
        !el.dataset.vstate ||
        s === "A" ||
        s === "B" ||
        (s === "main" && el.dataset.vstate === "related")
      ) {
        el.dataset.vstate = s;
        decorated.push(el);
      }
    }
    for (const [j, z] of [...pins, m].entries()) {
      const rows = new Set(keys(z)),
        near = new Set<string>(JSON.parse(z.dataset.vn ?? "[]") as string[]);
      const root = figure(z);
      for (const el of peers) {
        const own = figure(el) === root;
        const same = own && z.dataset.vk && z.dataset.vk === el.dataset.vk;
        if (el === z || same) {
          flag(el, j === pins.length ? "main" : j ? "B" : "A");
          continue;
        }
        if (
          keys(el).some(
            (r) =>
              rows.has(r) || (own && z.dataset.overlap?.split(" ").includes(r)),
          ) ||
          (own &&
            (near.has(el.dataset.vk ?? "") ||
              (z.dataset.vg && el.dataset.vg === z.dataset.vg)))
        ) {
          flag(el, "related");
          if (
            el.tagName === "TR" &&
            z.dataset.vc != null &&
            el.children[+z.dataset.vc]
          )
            flag(el.children[+z.dataset.vc] as Hit, "main");
        }
      }
    }
    if (fig.dataset.viz) {
      fig.dataset.vactive = "1";
      decorated.push(fig);
    }
    overlay(m);
    const pinNames = pins.map((q, i) => (i ? "B  " : "A  ") + text(q));
    status.textContent = [
      ...pinNames,
      ...(pins.includes(m) ? [] : [text(m)]),
    ].join("    /    ");
    status.title = status.textContent;
    pin.textContent = pins.includes(m) ? "고정 해제" : "비교 +";
    link.hidden = !(
      entries.length &&
      pins.length === 2 &&
      pins.some((z) => z.dataset.vk) &&
      pins.some((z) => z.dataset.row || z.dataset.vr)
    );
    const modal = m.closest("#zoom");
    if (hint.parentNode !== (modal ?? inspector))
      (modal ?? inspector).appendChild(hint);
    hint.classList.toggle(
      "upper",
      !modal && m.getBoundingClientRect().top > win.innerHeight * 0.58,
    );
    hint.hidden = false;
    if (focusOwner !== fig) {
      focusOwner = fig;
      list.replaceChildren();
      for (const [i, z] of all(fig, selector).entries()) {
        const o = createNode(doc, "option");
        o.value = String(i);
        o.textContent = text(z);
        list.appendChild(o);
      }
    }
    list.selectedIndex = all(fig, selector).indexOf(m);
  }
  function toggle(m: Hit) {
    const k = identity(m);
    pins = pins.some((q) => identity(q) === k)
      ? pins.filter((q) => identity(q) !== k)
      : [...pins, m].slice(-2);
    select(m, true);
  }
  list.onchange = () => {
    if (focusOwner) {
      const m = all(focusOwner, selector)[list.selectedIndex];
      if (m) select(m, true);
    }
  };
  function leave() {
    win.clearTimeout(delay);
    if (!pins.length && !held) delay = win.setTimeout(clear, 370);
  }
  hint.onpointerenter = () => win.clearTimeout(delay);
  hint.onpointerleave = leave;
  doc.getElementById("dock")?.addEventListener("pointerenter", () => {
    if (!held && !pins.length) clear();
  });
  doc.addEventListener("pointerover", (e) => {
    if (e.pointerType === "touch" || e.buttons) return;
    const m = marker(e.target);
    if (!m || m === active || m.closest(".chosen,[contenteditable]")) return;
    if (m.closest("svg[data-network]") && !pins.length && m.closest("#picture"))
      return;
    win.cancelAnimationFrame(frame);
    frame = win.requestAnimationFrame(() => select(m));
  });
  doc.addEventListener("pointerout", (e) => {
    if (marker(e.target)) leave();
  });
  doc.addEventListener(
    "click",
    (e) => {
      if (!e.target || !("nodeType" in e.target) || e.target.nodeType !== 1) return;
      const target = e.target as Element;
      const m = marker(target);
      if (!m) {
        if (
          !target.closest(
            "#atlas-hint,.atlas-control,#zoom,.chosen",
          )
        )
          clear();
        return;
      }
      if (m.closest(".chosen,[contenteditable]")) return;
      if (e.shiftKey) {
        e.stopPropagation();
        e.preventDefault();
        toggle(m);
        return;
      }
      if (m.closest(".diagram") && !m.closest("#picture")) {
        if (
          m.closest(".atlas-board") &&
          !target.closest("[data-zoom]")
        ) {
          e.stopPropagation();
          select(m, true);
        }
        return;
      }
      if (m.dataset.ve === "rank" && m.closest("[data-frame]")) pause();
      select(m, true);
    },
    true,
  );
  doc.addEventListener(
    "keydown",
    (e) => {
      const t = e.target;
      if (e.key === "Escape") {
        clear();
        return;
      }
      if (
        !(t instanceof Element) ||
        e.ctrlKey ||
        e.metaKey ||
        e.altKey ||
        t.closest("input,select,textarea,button,[contenteditable],.chosen")
      )
        return;
      const fig = t.closest(".viz,.diagram,table");
      if (!fig) return;
      if (
        fig.querySelector("svg[data-network]") &&
        !fig.closest(".atlas-board") &&
        e.key !== " "
      )
        return;
      const items = all(fig, selector).filter(
        (z) => z.getBoundingClientRect().width > 0,
      );
      if (!items.length) return;
      const cur = active && items.includes(active) ? active : marker(t);
      if (/^Arrow/.test(e.key)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        const dir = /Left|Up/.test(e.key) ? -1 : 1,
          index = cur ? items.indexOf(cur) : dir < 0 ? 0 : -1;
        select(
          items[(Math.max(-1, index) + dir + items.length) % items.length],
          true,
        );
      } else if (e.key === " " || (e.key === "Enter" && cur)) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (e.key === " " || e.shiftKey) toggle(cur ?? items[0]);
        else select(cur ?? items[0], true);
      }
    },
    true,
  );
  let timer = 0,
    playing: Element | undefined;
  function pause() {
    win.clearInterval(timer);
    if (playing) {
      const b = playing.querySelector(".atlas-control button");
      if (b) b.textContent = "▶";
    }
    playing = undefined;
  }
  // Direct editing restores the original sheet before the first mount and
  // before previewpatch. Reused graphs keep their slider and current frame.
  const mounted = new WeakSet<Element>();
  function mountRace(graph: Hit) {
    const caption = graph.querySelector("figcaption");
    if (!caption) return;
    const prior = caption.querySelector(".atlas-control");
    if (prior && mounted.has(prior)) return;
    prior?.remove();
    const frames = all(graph, "[data-frame]"),
      controls = createNode(doc, "span");
    if (!frames.length) return;
    let current = Math.max(0, frames.findIndex((e) => e.getAttribute("display") !== "none"));
    const move = (by: number) => {
      stop();
      clear();
      frames[current].setAttribute("display", "none");
      current = (current + by + frames.length) % frames.length;
      frames[current].removeAttribute("display");
      slide.value = String(current);
    };
    controls.className = "atlas-control";
    const play = createNode(doc, "button");
    play.textContent = "▶";
    play.setAttribute("aria-label", "순위 재생 또는 일시정지");
    play.onclick = () => {
      if (playing === graph) {
        pause();
        return;
      }
      pause();
      playing = graph;
      play.textContent = "Ⅱ";
      timer = win.setInterval(() => {
        move(1);
        if (current === frames.length - 1) pause();
      }, 1100);
    };
    const slide = createNode(doc, "input");
    slide.type = "range";
    slide.min = "0";
    slide.max = String(frames.length - 1);
    slide.value = String(current);
    slide.setAttribute("aria-label", "시점 이동");
    slide.oninput = () => {
      pause();
      move(Number(slide.value) - current);
    };
    controls.append(play, slide);
    caption.append(controls);
    mounted.add(controls);
  }
  function mountRaces() {
    if (playing && !playing.isConnected) pause();
    for (const graph of all(doc.getElementById("stage") ?? doc, '[data-viz="ztd:barRace"]'))
      mountRace(graph);
  }
  mountRaces();
  doc.addEventListener("previewpatch", mountRaces);
  function reset() {
    pause();
    clear();
  }
  doc.addEventListener("pagechange", reset);
  doc.addEventListener("asu-edit-state", reset);
  doc.getElementById("zoom")?.addEventListener("close", clear);
  win.addEventListener("beforeprint", reset);
  win.addEventListener("blur", reset);
}
export const atlasSkin = `
#viz-inspector{position:fixed;z-index:25;bottom:min(12vh,max(78px,6%));left:50%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;width:max-content;max-width:96vw;pointer-events:none}
#viz-inspector:has(>#atlas-hint.upper:not([hidden])){top:3%;bottom:auto}
#viz-inspector>#route-hint:not(:empty){position:static;transform:none;order:-1}
#viz-inspector:has(>#atlas-hint:not([hidden])):has(>#route-hint:not(:empty)){border-radius:15px;background:#122339fa;box-shadow:0 6px 25px #08182924}
#viz-inspector:has(>#atlas-hint:not([hidden]))>#route-hint:not(:empty){background:none;box-shadow:none;padding:6px 12px 0;font-size:13px;color:#c1e3ed}
#viz-inspector:has(>#route-hint:not(:empty))>#atlas-hint{background:none;box-shadow:none}
#atlas-hint{pointer-events:auto;background:#122339f5;color:#fff;display:flex;max-width:94vw;align-items:center;gap:10px;padding:8px 12px;border-radius:15px;box-shadow:0 6px 25px #08182924;font:550 15px/1.4 Pretendard,sans-serif}
#atlas-hint[hidden],#atlas-hint [hidden]{display:none!important}
#atlas-hint span{white-space:pre-line;max-width:49vw;overflow:auto;max-height:24vh;overflow-wrap:anywhere}
#atlas-hint :is(select,button){background:#ffffff18;border:1px solid #ffffff33;border-radius:9px;color:white;padding:6px 10px;white-space:nowrap;cursor:pointer}
#atlas-hint select{max-width:155px}
#atlas-hint option{background:#122339}
#zoom #atlas-hint{position:fixed;bottom:2vh;left:50%;transform:translateX(-50%);z-index:3}
#zoom:has(#route-hint:not(:empty)) #atlas-hint{display:none}
.atlas-control{float:right;display:inline-flex;align-items:center;gap:6px}
.atlas-control button{background:var(--accent);color:var(--paper);border:none;border-radius:99px;cursor:pointer;width:2em;height:2em}
.atlas-control input{accent-color:var(--accent)}
[data-vm]{cursor:pointer}
[data-guide]{pointer-events:none}
.atlas-ray{fill:none;stroke:var(--accent);stroke-width:4;stroke-dasharray:.2 .8}
.reactive .atlas-ray{animation:atlas-flow .58s ease-out 1 both}
@keyframes atlas-flow{from{stroke-dashoffset:1}to{stroke-dashoffset:0}}
[data-vactive] [data-vm]:not([data-vstate],:has([data-vstate])){opacity:.46}
[data-vstate=related]{filter:drop-shadow(0 0 4px var(--accent))}
[data-vstate=main],[data-vstate=A],[data-vstate=B]{outline:3px solid var(--accent);outline-offset:3px}
[data-vstate=B]{outline:4px dashed var(--key)}
:is(tr,.bar,td)[data-vstate]{background:color-mix(in srgb,var(--accent) 16%,var(--paper))!important;box-shadow:inset 4px 0 var(--accent)}
.reactive [data-vm]{transition:opacity .18s ease,filter .18s ease}
.reactive [data-guide] path:not(.atlas-ray){animation:atlas-rule .26s ease-out;transform-box:fill-box;transform-origin:center}
@keyframes atlas-rule{from{transform:scale(.02)}}
.reactive :is(.spectrum,.bloom) [data-vstate=main]{filter:drop-shadow(0 0 8px var(--accent))}
.reactive .bloom [data-guide] circle{animation:atlas-ripple .38s cubic-bezier(.15,.8,.35,1.45);transform-box:fill-box;transform-origin:center}
@keyframes atlas-ripple{from{transform:scale(.25);opacity:.2}}
.reactive .spectrum [data-guide]{filter:drop-shadow(0 0 5px var(--key))}
.hallym [data-vstate=main]{outline-offset:1px;outline-width:2px}
@media(max-width:680px){#atlas-hint{box-sizing:border-box;font-size:12px;flex-wrap:wrap;width:94vw;gap:4px}#atlas-hint span{max-width:100%;width:100%;overflow:auto;max-height:18vh}#atlas-hint :is(button,select){padding:5px 8px}}
@media(max-width:400px){#atlas-hint select{max-width:27vw}}
@media print{#viz-inspector,#atlas-hint,.atlas-control,[data-guide]{display:none!important}}
`;
