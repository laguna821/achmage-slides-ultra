// Per-part interactions in the exported player. All coordinates are local to the
// target. Decorations never intercept a click or take ownership of a drag.
export function installInteractions(
  doc: Document,
  canMove: () => boolean,
  stop: () => void,
) {
  const stage = doc.getElementById("stage")!;
  const win = doc.defaultView!;
  const query =
    "[data-role],.gd-chip,.v4-poster,.v5-anchor,.v4-cell,.v4-story>div,.v4-notes,.v4-copy,.v4-plot,.hero,.v4-sub,.v4-caption,.headline,.asu-topic,.item,.cluster,.branch-list>div,.asu-callout,.running,.folio,.bar,th,td,tr,blockquote:not(.asu-case-body blockquote,.asu-cluster-note blockquote),.table-note,.prose>div,.prose.solo,pre:not(.asu-code-card-pre,.asu-case-code),.area img,mark,.area a,.area>h3,.preface>h3,.diagram,.area>.viz,.area>[data-section-label],.area>p,li:not(.cluster li,.asu-case-body li,.asu-versus-body li),.lead,.evidence,.asu-voice-layout .asu-introduction>p,.asu-voice-layout .asu-utterance,.asu-coda .asu-example-intro,.asu-coda .asu-expression,.asu-coda .asu-insight,.asu-prose-view [data-prose-part],.asu-linked-list>p,.asu-measure>div>p,.asu-measure aside,.asu-passages>p,.asu-sequence>div,.asu-passage:not(.asu-sequence)>p,.asu-lead>p,.asu-editorial>p,.schema-map>[role=listitem]";
  const editing = "[contenteditable],.chosen,.dragging,[hidden],[inert]";
  const lift = ".asu-bento-card,.asu-case-card,.asu-code-card,.asu-step,.cluster";
  let last: HTMLElement | undefined,
    timer = 0,
    tick = 0,
    untilX = 0,
    untilY = 0;
  let pending: PointerEvent | undefined,
    pressed = false;
  const touched = new Set<Element>();
  const local = new Map<HTMLElement, Map<string, [string, string]>>();
  function set(e: HTMLElement, prop: string, value: string) {
    let saved = local.get(e);
    if (!saved) local.set(e, saved = new Map<string, [string, string]>());
    if (!saved.has(prop))
      saved.set(prop, [e.style.getPropertyValue(prop), e.style.getPropertyPriority(prop)]);
    e.style.setProperty(prop, value);
  }
  function mark(e: Element | undefined | null) {
    if (!e) return;
    touched.add(e);
    e.classList.add("motion-peer");
  }
  function reset() {
    for (const [e, saved] of local) {
      for (const [prop, [value, priority]] of saved)
        e.style.setProperty(prop, value, priority);
      if (!e.getAttribute("style")) e.removeAttribute("style");
    }
    local.clear();
    last?.removeAttribute("data-point");
    last?.classList.remove("motion-fixed-pose", "motion-fixed-shadow");
    last = undefined;
    for (const e of touched) {
      e.classList.remove("motion-peer", "contrast-peer");
    }
    touched.clear();
  }
  function clear() {
    win.cancelAnimationFrame(tick);
    tick = 0;
    pending = undefined;
    win.clearTimeout(timer);
    timer = 0;
    reset();
    pressed = false;
    for (const e of Array.from(doc.querySelectorAll(".linked")))
      e.classList.remove("linked");
  }
  function illuminate(node: Element, e: HTMLElement) {
    if (e.matches("td,th")) {
      const table = e.closest("table")!,
        j = (e as HTMLTableCellElement).cellIndex;
      for (const row of Array.from(table.rows)) mark(row.cells[j]);
      mark(e.parentElement);
    }
    if (e.matches("tr,.bar,td,th")) {
      const id = e.closest<HTMLElement>("[data-row]")?.dataset.row;
      if (id)
        for (const row of Array.from(
          e.closest(".sheet")!.querySelectorAll<HTMLElement>("[data-row]"),
        ))
          if (row.dataset.row === id) row.classList.add("linked");
    }
    if (e.matches(".table-note")) mark(e.previousElementSibling);
    if (e.matches(".headline,.area>h3,.preface>h3")) mark(e.nextElementSibling);
    if (e.matches(".asu-topic")) mark(e.closest(".sheet")?.querySelector(".area > *"));
    if (e.matches(".hero")) mark(e.closest(".sheet")?.querySelector(".scene"));
    if (e.matches(".asu-step")) {
      mark(e.querySelector(".asu-step-rail"));
      mark(e.querySelector(".asu-step-badge"));
      mark(e.previousElementSibling?.querySelector(".asu-step-rail"));
    }
    if (e.matches(".asu-versus-col")) {
      for (const peer of Array.from(e.parentElement?.children ?? [])) {
        if (peer !== e) {
          touched.add(peer);
          peer.classList.add("contrast-peer");
        }
      }
    }
    if (e.matches(".asu-code-copy")) mark(e.closest(".asu-code-split")?.querySelector(".asu-code-frame pre"));
    if (e.matches(".asu-code-frame,pre") && e.closest(".asu-code-split")) {
      mark(e.closest(".asu-code-split")?.querySelector(".asu-code-copy"));
    }
    if (e.matches(".asu-code-card")) {
      mark(e.querySelector(".asu-code-card-pre"));
      mark(e.querySelector(".asu-case-idx"));
    }
    if (e.matches(".cluster")) {
      mark(e.querySelector("header"));
      mark(e.closest(".asu-cluster-wrap")?.querySelector(".asu-cluster-note"));
    }
    if (e.matches(".asu-kpi")) {
      mark(e.querySelector(".asu-kpi-val"));
      mark(e.querySelector(".asu-kpi-unit"));
    }
    if (e.matches(".asu-callout")) mark(e.querySelector(".asu-callout-title svg"));
    if (e.matches(".asu-callout-anchor")) mark(e.closest(".asu-callout-layout")?.querySelector(".asu-callout-main"));
    if (e.matches(".asu-ledger-row")) mark(e.querySelector(".asu-ledger-term"));

    const pane=node.closest<HTMLElement>('.r6[data-r6-sync]');
    if(pane){
      const part=node.closest<HTMLElement>('[data-prose-part]');
      const same=part?.closest<HTMLElement>('.r6-record,.r6-exchange,.r6-sides,.r6-bound,.r6-address,.r6-change,.r6-reprise,.r6-queries,.r6-together,.r6-quantity,.r6-governed');
      if(part&&same){
        for(const q of Array.from(same.querySelectorAll<HTMLElement>('[data-prose-part]'))){
          if(q===part)continue;
          if(same.matches('.r6-bound')&&part.matches('.modifier')&&q.matches('.modifier'))continue;
          mark(q);
        }
        if(pane.matches('.r6-amounts,.r6-actions'))mark(pane.querySelector('.closing'));
        if(pane.matches('.r6-continuity'))mark(pane.querySelector('.context-source'));
        if(pane.matches('.r6-examples'))mark(pane.querySelector('[data-prose-part=lead]'));
        if(pane.matches('.r6-limits,.r6-range,.r6-between'))mark(pane.querySelector('[data-prose-part=tail]'));
      }
    }
    if(e.matches("[data-prose-part=step],[data-prose-part=member]"))
      mark(e.closest(".asu-prose-view")?.querySelector("[data-prose-part=actor],[data-prose-part=parent]"));
    if(e.matches(".asu-linked-list li"))mark(e.closest(".asu-linked-list")?.querySelector("p"));
    if(e.matches(".asu-measure .bar"))mark(e.closest(".asu-measure")?.querySelector("p"));
    if(e.matches(".asu-expression"))mark(e.closest(".asu-coda")?.querySelector(".asu-emphasis"));
    if(e.matches(".asu-introduction>p"))mark(e.closest(".asu-voice-layout")?.querySelector(".asu-utterance"));
    if (!e.matches(".diagram")) return;
    if (e.querySelector("svg[data-network]")) return;
    const g = node.closest(
      ".pele-node,.pele-branch,.pele-legend-item,.pele-slice,.pele-edge",
    );
    if (!g) return;
    mark(g);
    mark(g.closest(".pele-period"));
    mark(g.closest(".pele-branch"));
    const id = g.getAttribute("data-id");
    if (!id) return;
    for (const peer of Array.from(e.querySelectorAll("[data-id]"))) {
      const key = peer.getAttribute("data-id")!;
      if (key === id) mark(peer);
    }
  }
  function at(node: Element, x?: number, y?: number) {
    const e = node.closest<HTMLElement>(query);
    if (!e || !canMove() || !stage.contains(e) || node.closest(editing)) {
      clear();
      return;
    }
    const sub = node.closest(
      ".pele-node,.pele-edge,.pele-slice,.pele-legend-item",
    );
    if (
      e !== last ||
      (sub && !touched.has(sub)) ||
      (!sub && e.matches(".diagram") && touched.size)
    ) {
      reset();
      doc
        .querySelectorAll(".linked")
        .forEach((item) => item.classList.remove("linked"));
      last = e;
      // A published placement can already contain several transforms. Keep
      // the authored properties intact so selection always reads the real pose.
      if (e.matches(lift) && e.style.transform && e.style.transform !== "none") {
        set(e, "--asu-rest-pose", e.style.transform);
        if (e.style.getPropertyPriority("transform")) e.classList.add("motion-fixed-pose");
      }
      if (e.style.boxShadow && e.style.boxShadow !== "none") {
        set(e, "--asu-rest-shadow", ", " + e.style.boxShadow);
        if (e.style.getPropertyPriority("box-shadow")) e.classList.add("motion-fixed-shadow");
      }
      illuminate(node, e);
    }
    const b = e.getBoundingClientRect(),
      xf =
        x === undefined ? 0.5 : Math.max(0, Math.min(1, (x - b.x) / b.width)),
      yf =
        y === undefined ? 0.5 : Math.max(0, Math.min(1, (y - b.y) / b.height));
    e.dataset.point = pressed ? "press" : "over";
    set(e, "--mx", xf * 100 + "%");
    set(e, "--my", yf * 100 + "%");
    if (e.matches(".area img,.hero")) {
      const scene = e.matches(".hero")
        ? e.closest(".sheet")?.querySelector<HTMLElement>(".scene")
        : e;
      if (scene) {
        set(scene, "--zoom-x", (0.5 - xf) * 2 + "%");
        set(scene, "--zoom-y", (0.5 - yf) * 2 + "%");
      }
    }
    if (e.matches("pre")) {
      const style = win.getComputedStyle(e);
      const gap =
        parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.35;
      const pad = parseFloat(style.paddingTop);
      const offset =
        pad + Math.max(0, Math.floor((yf * e.offsetHeight - pad) / gap)) * gap;
      set(e, "--row-y", offset + "px");
    }
    if (e.matches(".folio"))
      mark(doc.querySelector("#sections [aria-current=true]"));
  }
  stage.addEventListener("pointermove", (ev) => {
    if (!canMove() || ev.pointerType === "touch") return;
    if (
      ev.buttons &&
      Math.abs(ev.clientX - untilX) + Math.abs(ev.clientY - untilY) > 5
    ) {
      clear();
      return;
    }
    if (!ev.buttons) pressed = false;
    pending = ev;
    if (!tick)
      tick = win.requestAnimationFrame(() => {
        tick = 0;
        const event = pending;
        if (event) at(event.target as Element, event.clientX, event.clientY);
      });
  });
  stage.addEventListener(
    "pointerdown",
    () => {
      stop();
      clear();
    },
    true,
  );
  // Let direct editing capture a clean baseline and select the element before
  // adding transient feedback. A selected item must not move under its handle.
  stage.addEventListener("pointerdown", (ev) => {
    pressed = true;
    untilX = ev.clientX;
    untilY = ev.clientY;
    at(ev.target as Element, untilX, untilY);
  });
  stage.addEventListener("pointerup", (ev) => {
    pressed = false;
    if (last && canMove()) last.dataset.point = "over";
    if (ev.pointerType === "touch") timer = win.setTimeout(clear, 540);
  });
  stage.addEventListener("pointercancel", clear);
  stage.addEventListener("pointerleave", (ev) => {
    // A tap synthesizes leave immediately after up. Keep the timed feedback
    // long enough to paint. A drag leaving the stage still cancels promptly.
    if (ev.pointerType !== "touch" || pressed) clear();
  });
  stage.addEventListener("focusin", (e) => {
    if (
      (e.target as Element).matches(":focus-visible") &&
      (e.target as Element).closest(query)
    ) {
      stop();
      at(e.target as Element);
    }
  });
  stage.addEventListener("focusout", (ev) => {
    // A tap may move focus after pointerup. The previous card must not
    // clear feedback that already belongs to its neighbour.
    if (!timer || last?.contains(ev.target as Node)) clear();
  });
  doc.addEventListener("pagechange", clear);
  win.addEventListener("blur", clear);
  win.addEventListener("beforeprint", () => {
    stop();
    clear();
  });
  return clear;
}

export const reactionStyle = `
@property --done{syntax:"<percentage>";inherits:true;initial-value:0%}
body.reactive #sections button{transition:--done .27s ease-out}
body.reactive #sections button:is(:hover,:focus-visible,.motion-peer):before{height:10px}
body.reactive .sheet{--pulse:var(--accent);--soft:color-mix(in srgb,var(--pulse) 14%,transparent);--lit:color-mix(in srgb,var(--pulse) 43%,transparent)}
body.reactive .sheet.hallym{--pulse:#00b5ad}
body.reactive .sheet.energy{--pulse:var(--wave)}
body.reactive .sheet.energy.dark{--pulse:var(--shine)}
.reactive .sheet :is(.hero,.headline,.asu-topic,.item,.cluster,.branch-list>div,.prose>div,blockquote,td,th,img,mark,.bar,.track i,pre,.table-note,.running,.folio,.lead,.evidence){transition:filter .16s ease,box-shadow .16s ease-out,border-radius 165ms cubic-bezier(0,0,.2,1),transform 165ms cubic-bezier(0,0,.2,1),transform-origin .18s,background-color .16s}
.reactive .sheet :is(.headline,.asu-topic,.hero,.running,.folio,.item)::before{transition:transform 185ms cubic-bezier(0,0,.2,1),filter 165ms;transform-origin:left}
.reactive .sheet :is(.headline,.asu-topic,.hero,.running,.folio)[data-point]::before{transform:scaleX(1.55) scaleY(1.18);filter:drop-shadow(0 0 9px var(--lit))}
.reactive .sheet :is(.headline,.asu-topic)[data-point]{background:radial-gradient(ellipse 22% 4px at var(--mx) 100%,var(--pulse),transparent)}
.reactive .sheet .hero[data-point]{text-shadow:0 4px 34px var(--lit)}
.reactive .sheet .scene{transition:transform 250ms cubic-bezier(.18,.82,.21,1),filter 180ms}
.reactive .slide .sheet:is(.cover,.divider) .scene.motion-peer{transform:translate(var(--zoom-x,0%),var(--zoom-y,0%)) scale(1.045);filter:saturate(1.15)}
.reactive .sheet :is(.item,.prose.facts>div,.prose.resolve>div:last-child,.prose.ask>div:first-child)[data-point]{box-shadow:inset 0 0 0 3px var(--pulse),0 12px 35px var(--soft) var(--asu-rest-shadow,)!important;background-image:radial-gradient(ellipse 56% 83% at var(--mx) var(--my),var(--soft),transparent)}
.reactive .sheet.energy .item[data-point]{border-radius:18px 54px 18px 54px}
.reactive .sheet.bloom .item[data-point]{border-radius:64px 32px 72px 32px}
.reactive .sheet.hallym .item[data-point]{box-shadow:inset 0 7px 0 var(--pulse),inset 0 -3px 0 #0066b3 var(--asu-rest-shadow,)!important}
.reactive .sheet .item[data-point]:not(.chosen)::before{width:max-content;max-width:86%;transform:scale(1.14);filter:drop-shadow(0 0 10px var(--lit))}
.reactive .sheet :is(blockquote,.table-note,.prose.solo,.prose.thesis>div+div,.prose.afterword>div+div,.prose.contrast>div+div)[data-point]{background-image:radial-gradient(ellipse 175px 92px at left var(--my),var(--lit),transparent),linear-gradient(to bottom,transparent calc(var(--my) - 52px),var(--pulse) var(--my),transparent calc(var(--my) + 52px));background-size:100% 100%,6px 100%;background-repeat:no-repeat}
.reactive .sheet :is(.lead,.evidence,.v4-sub,.v4-caption,[data-section-label],.prose>div,.area>p,.area>h3,.preface>h3,li)[data-point]{text-decoration-color:var(--pulse);box-shadow:inset 0 -4px var(--lit)}
.reactive .sheet :is(.tiles,.prose,table).motion-peer{filter:drop-shadow(0 6px 10px var(--soft))}
.reactive .sheet tbody tr:is(.motion-peer,.linked)>td{box-shadow:inset 0 -3px var(--pulse);background-color:var(--soft)}
.reactive .sheet td.motion-peer{background-color:var(--soft)}
.reactive .sheet th.motion-peer{box-shadow:inset 0 -7px 0 var(--pulse)}
.reactive .sheet table tr td[data-point],.reactive .sheet table tr th[data-point]{box-shadow:inset 0 0 0 4px var(--pulse)}
.reactive .sheet :is(.asu-voice-layout .asu-introduction>p,.asu-voice-layout .asu-utterance,.asu-coda .asu-example-intro,.asu-coda .asu-expression,.asu-coda .asu-insight,.asu-prose-view [data-prose-part],.asu-linked-list>p,.asu-measure>div>p,.asu-measure aside,.asu-passages>p,.asu-sequence>div,.asu-passage:not(.asu-sequence)>p,.asu-lead>p,.asu-editorial>p,.schema-map>[role=listitem])[data-point]{box-shadow:inset 0 -5px var(--pulse);background-image:radial-gradient(ellipse 68% 120% at var(--mx) var(--my),var(--soft),transparent)}
.reactive .sheet :is(.asu-emphasis,.asu-utterance,[data-prose-part],.asu-measure p,.asu-linked-list>p).motion-peer{color:var(--accent);text-decoration:underline;text-underline-offset:.12em}
.reactive .sheet .bar:is(.linked,[data-point]) i{filter:drop-shadow(0 0 11px var(--pulse))}
.reactive .sheet .bar:is(.linked,[data-point]) strong{color:var(--accent);text-decoration:underline}
.reactive .sheet .area>.viz[data-point="over"]{filter:drop-shadow(0 4px 10px var(--soft))}
.reactive .sheet .diagram .motion-peer{filter:drop-shadow(0 0 7px var(--pulse))}
.reactive .sheet .diagram .motion-peer :is(path,rect),.reactive .sheet .diagram .motion-peer.pele-slice{stroke:var(--pulse);stroke-width:3}
.reactive .sheet pre[data-point]{background-image:linear-gradient(var(--soft),var(--soft));background-size:100% 1lh;background-repeat:no-repeat;background-position:0 var(--row-y)}
.reactive .sheet :is(mark,a)[data-point]{box-shadow:inset 0 -.38em var(--lit)}
.reactive .sheet .area img{transition:object-position .23s,filter .23s}
.reactive .sheet .area img[data-point]{object-position:calc(50% + var(--zoom-x)) calc(50% + var(--zoom-y));filter:saturate(1.18)}
.reactive .sheet [data-point="press"]{filter:brightness(1.09) saturate(1.25)}
@media print{.sheet [data-motion-part]{opacity:1!important;clip-path:none!important;translate:none!important}}
`;
