import type { makeElement } from "../v2/dom";
import type { parse } from "pele";

// Version 2 keyed slide edits on the serialized area. Strip only our
// generated graph attributes for that lookup. Never normalize source text.
export function legacyArea(area: string): string {
  if (area.includes("data-vm="))
    area = area.replace(/<[^>]* data-v(?:m|iz)="[^"]*"[^>]*>/g, (tag) =>
      tag
        .replace(/ data-v(?:m|k|n|l|e|g|iz)="[^"]*"/g, "")
        .replace(/ role="img" aria-label="[^"]*"/g, ""),
    );
  if (!area.includes('data-network="1"')) return area;
  return area.replace(/<(?:svg|g)\s[^>]*>/g, (tag) =>
    /\bclass="pele(?: pele-flowchart|-edge|-node)(?: |")/.test(tag)
      ? tag.replace(
          / data-(?:network|depth|level|from|to|directed)="[^"]*"/g,
          "",
        )
      : tag,
  );
}

// Use the parser's endpoints, never the spelling of a generated SVG ID. Keep
// the map on the rendered SVG so export, zoom and persisted pages agree.
export function bindRoutes(svg: Element, model: ReturnType<typeof parse>) {
  if (
    model.type !== "flowchart" ||
    !model.edges.length ||
    model.edges.length > 240
  )
    return;
  const nodes = Array.from(svg.querySelectorAll(".pele-node[data-id]"));
  const edges = Array.from(svg.querySelectorAll(".pele-edge[data-id]"));
  const byId = new Map(nodes.map((n) => [n.getAttribute("data-id")!, n]));
  const paths = new Map(edges.map((n) => [n.getAttribute("data-id")!, n]));
  if (
    !nodes.length ||
    byId.size !== nodes.length ||
    paths.size !== edges.length ||
    paths.size !== model.edges.length ||
    new Set(model.edges.map((e) => e.id)).size !== paths.size ||
    model.edges.some(
      (e) =>
        !e.id || !paths.has(e.id) || !byId.has(e.start) || !byId.has(e.end),
    )
  )
    return;

  const incoming = new Map(Array.from(byId.keys(), (key) => [key, 0]));
  const next = new Map<string, string[]>();
  let ordered = true;
  for (const edge of model.edges) {
    const path = paths.get(edge.id!)!;
    path.setAttribute("data-from", edge.start);
    path.setAttribute("data-to", edge.end);
    if (edge.type !== "arrow_point") {
      ordered = false;
      continue;
    }
    path.setAttribute("data-directed", "1");
    incoming.set(edge.end, incoming.get(edge.end)! + 1);
    const list = next.get(edge.start) ?? [];
    list.push(edge.end);
    next.set(edge.start, list);
  }
  svg.setAttribute("data-network", "1");
  // Topological layers are well defined only for a directed acyclic graph.
  // All entrants to a merge finish before the shared successor is introduced.
  if (!ordered) return;
  const queue = Array.from(byId.keys()).filter(
    (key) => incoming.get(key) === 0,
  );
  const rank = new Map(queue.map((k) => [k, 0]));
  let depth = 0;
  for (const key of queue) {
    for (const dest of next.get(key) ?? []) {
      const level = Math.max(rank.get(dest) ?? 0, rank.get(key)! + 1);
      depth = Math.max(depth, level);
      rank.set(dest, level);
      const left = incoming.get(dest)! - 1;
      incoming.set(dest, left);
      if (!left) queue.push(dest);
    }
  }
  if (queue.length !== nodes.length || !depth) return;
  svg.setAttribute("data-depth", String(depth));
  for (const [key, n] of byId)
    n.setAttribute("data-level", String(rank.get(key)!));
  for (const e of model.edges)
    paths.get(e.id!)!.setAttribute("data-level", String(rank.get(e.start)!));
}

// Serialized into the offline player. The live interaction has no dependency
// on the parser, a template index, a React runtime, or external data.
export function installRoutes(doc: Document, stop: () => void, createNode: typeof makeElement) {
  const selector = ".diagram[data-detail='0'] svg[data-network]";
  const label = createNode(doc, "div");
  label.id = "route-hint";
  label.setAttribute("role", "status");
  label.setAttribute("aria-live", "polite");
  const home = doc.getElementById("viz-inspector") ?? doc.body;
  home.appendChild(label);
  let active: Element | undefined;
  let root: Element | undefined;
  let sticky = false;
  function clear() {
    root?.removeAttribute("data-tracing");
    root
      ?.querySelectorAll("[data-trace]")
      .forEach((n) => n.removeAttribute("data-trace"));
    root?.querySelectorAll(".trace-ray").forEach((n) => n.remove());
    root = active = undefined;
    sticky = false;
    label.textContent = "";
    if (label.parentElement !== home) home.appendChild(label);
  }
  function reveal(n: Element, pin = false) {
    const svg = n.closest(selector);
    if (!svg || (n === active && pin === sticky)) return;
    clear();
    stop();
    root = svg;
    active = n;
    sticky = pin;
    const key = n.getAttribute("data-id")!;
    const nodes = Array.from(svg.querySelectorAll(".pele-node[data-id]"));
    const edges = Array.from(svg.querySelectorAll(".pele-edge[data-from]"));
    const route = new Set<Element>();
    const steps = new Map<string, number>([[key, 0]]);
    // Traverse each way independently. Never turn at a common parent or
    // common child to visit a sibling. Closed loops terminate via seen IDs.
    for (const reverse of [false, true]) {
      const seen = new Set([key]);
      const queue = [key];
      for (const here of queue) {
        for (const e of edges) {
          const a = e.getAttribute(reverse ? "data-to" : "data-from")!;
          const b = e.getAttribute(reverse ? "data-from" : "data-to")!;
          if (a !== here || (!e.hasAttribute("data-directed") && here !== key))
            continue;
          route.add(e);
          if (!steps.has(b))
            steps.set(b, steps.get(here)! + (reverse ? -1 : 1));
          if (e.hasAttribute("data-directed") && !seen.has(b)) {
            seen.add(b);
            queue.push(b);
          }
        }
      }
    }
    svg.setAttribute("data-tracing", "1");
    for (const x of nodes)
      if (steps.has(x.getAttribute("data-id")!))
        x.setAttribute("data-trace", n === x ? "focus" : "near");
    const ids = new Set<string>();
    const low = Math.min(...steps.values());
    const range = Math.max(1, Math.max(...steps.values()) - low);
    for (const edge of route) {
      ids.add(edge.getAttribute("data-id")!);
      edge.setAttribute("data-trace", "path");
      if (
        !doc.body.classList.contains("reactive") ||
        !edge.hasAttribute("data-directed") ||
        route.size > 48
      )
        continue;
      const path = edge.querySelector("path:not(.pele-marker)");
      // Preserve the original dashes and arrowheads on the underlying path.
      if (
        !path ||
        path.hasAttribute("stroke-dasharray") ||
        edge.hasAttribute("stroke-dasharray")
      )
        continue;
      const ray = path.cloneNode(false) as SVGPathElement;
      for (const name of ray.getAttributeNames()) ray.removeAttribute(name);
      for (const attr of ["d", "transform"])
        if (path.hasAttribute(attr))
          ray.setAttribute(attr, path.getAttribute(attr)!);
      ray.setAttribute("class", "trace-ray");
      ray.setAttribute("pathLength", "1");
      ray.setAttribute("aria-hidden", "true");
      const step = steps.get(edge.getAttribute("data-from")!) ?? 0;
      ray.style.animationDelay =
        Math.round(((step - low) * 420) / range) + "ms";
      edge.appendChild(ray);
    }
    for (const x of Array.from(
      svg.querySelectorAll(".pele-edge-label[data-id]"),
    ))
      if (ids.has(x.getAttribute("data-id")!))
        x.setAttribute("data-trace", "label");
    const title =
      Array.from(n.querySelectorAll("text"), (t) => t.textContent)
        .join(" ")
        .trim() || key;
    const zoom = svg.closest("dialog");
    if (zoom) zoom.appendChild(label);
    label.textContent =
      zoom && (doc.defaultView?.innerWidth ?? 1000) < 600
        ? title + " · 선 " + route.size + "개"
        : title +
          "　·　연결선 " +
          route.size +
          "개　·　" +
          (pin ? "선택 해제는 다시 누르기" : "↑ ↓ 탐색");
  }
  function hit(target: EventTarget | null) {
    const e = target as Element | null;
    return e?.closest?.(selector + " .pele-node[data-id]");
  }
  doc.addEventListener("pointerover", (e) => {
    if (sticky || e.pointerType === "touch" || e.buttons) return;
    const node = hit(e.target);
    if (node && !node.closest(".chosen,[contenteditable]")) reveal(node);
  });
  doc.addEventListener("pointerout", (e) => {
    if (
      !sticky &&
      root?.contains(e.target as Node) &&
      !root.contains(e.relatedTarget as Node | null)
    )
      clear();
  });
  doc.addEventListener("click", (e) => {
    const target = e.target as Element;
    if (!target.closest("#picture")) return;
    const n = hit(target);
    if (n && !(sticky && n === active)) reveal(n, true);
    else clear();
  });
  doc.addEventListener(
    "keydown",
    (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
      const figure = (e.target as Element).closest?.(".diagram");
      if (!figure) return;
      if (e.key === "Escape") {
        clear();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const list = Array.from(
        figure.querySelectorAll(selector + " .pele-node[data-id]"),
      );
      if (!list.length) return;
      e.preventDefault();
      e.stopPropagation();
      const i = active ? list.indexOf(active) : -1;
      const next =
        e.key === "ArrowDown" ? i + 1 : i < 0 ? list.length - 1 : i - 1;
      reveal(list[(next + list.length) % list.length]);
    },
    true,
  );
  doc.addEventListener("focusout", (e) => {
    const target = e.target as Element;
    if (root && target.matches?.(".diagram") && target.contains(root)) clear();
  });
  // HTMLDialogElement dispatches close asynchronously. The user may have
  // already moved the keyboard focus to a different graph on the slide.
  doc.getElementById("zoom")?.addEventListener("close", () => {
    if (root && (!root.isConnected || root.closest("#zoom"))) clear();
  });
  doc.addEventListener("pagechange", clear);
  doc.defaultView?.addEventListener("beforeprint", clear);
  doc.defaultView?.addEventListener("blur", clear);
  return {
    clear,
    select: (figure: Element, key: string) => {
      const n = Array.from(
        figure.querySelectorAll(selector + " .pele-node"),
      ).find((n) => n.getAttribute("data-id") === key);
      if (n) reveal(n, true);
    },
  };
}

export const routeStyle = `
#route-hint:not(:empty){pointer-events:none;position:fixed;z-index:25;inset:auto auto 6% 50%;transform:translateX(-50%);border-radius:12px;padding:9px 16px;background:#121c30f2;color:#fff;max-width:85vw;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font:600 clamp(12px,1.1vw,18px)/1.35 Pretendard,sans-serif;box-shadow:0 3px 20px #0003}
#zoom #route-hint:not(:empty){position:absolute;inset:20px 76px auto 116px;transform:none;text-align:center;color:white;padding:6px 0;background:none;box-shadow:none}
@media(max-width:600px){#zoom #route-hint:not(:empty){font-size:12px;inset:21px 64px auto 98px}}
svg[data-network] .pele-node{cursor:pointer}
svg[data-tracing] :is(.pele-node,.pele-edge,.pele-edge-label):not([data-trace]){opacity:.42}
svg[data-tracing] [data-trace=focus]>:is(rect,path,circle,ellipse,polygon){fill:color-mix(in srgb,var(--pulse,var(--key)) 20%,var(--paper));stroke:var(--pulse,var(--key));stroke-width:3px}
svg[data-tracing] [data-trace=focus] text{fill:var(--ink)}
svg[data-tracing] [data-trace=path]>path:not(.pele-marker){stroke:var(--pulse,var(--key));stroke-width:2.4}
svg[data-tracing] [data-trace=path]>.pele-marker{fill:var(--pulse,var(--key))}
.reactive [data-tracing] [data-trace=focus]{filter:drop-shadow(0 3px 6px var(--lit))}
.reactive .energy [data-tracing] [data-trace=focus]{filter:drop-shadow(0 0 10px var(--pulse))}
.reactive svg[data-tracing] [data-trace=path]>path.trace-ray{fill:none;pointer-events:none;stroke:var(--key);stroke-width:4.4;stroke-linecap:round;stroke-dasharray:.15 1;animation:asu-ray .58s cubic-bezier(.3,.1,.3,1) both}
.reactive .energy svg[data-tracing] [data-trace=path]>path.trace-ray{stroke:var(--shine);filter:drop-shadow(0 0 4px var(--wave))}
@keyframes asu-ray{0%{stroke-dashoffset:.18;opacity:0}22%,74%{opacity:1}100%{stroke-dashoffset:-1;opacity:0}}
@media(prefers-reduced-motion:reduce){.trace-ray{display:none!important}}
@media print{#route-hint,.trace-ray{display:none!important}}
`;
