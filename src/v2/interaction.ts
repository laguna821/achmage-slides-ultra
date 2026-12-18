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
    ".v4-poster,.v5-anchor,.v4-cell,.v4-story>div,.v4-notes,.v4-copy,.v4-plot,.hero,.headline,.item,.running,.folio,.bar,th,td,tr,blockquote,.table-note,.prose>div,.prose.solo,pre,.area img,mark,.area a,.area>h3,.preface>h3,.diagram,.area>p,li,.lead,.evidence,.asu-voice-layout .asu-introduction>p,.asu-voice-layout .asu-utterance,.asu-coda .asu-example-intro,.asu-coda .asu-expression,.asu-coda .asu-insight,.asu-prose-view [data-prose-part],.asu-linked-list>p,.asu-measure>div>p,.asu-measure aside,.asu-passages>p,.asu-sequence>div,.asu-passage:not(.asu-sequence)>p,.asu-lead>p,.asu-editorial>p,.schema-map>[role=listitem]";
  let last: HTMLElement | undefined,
    timer = 0,
    tick = 0,
    untilX = 0,
    untilY = 0;
  let pending: PointerEvent | undefined,
    pressed = false;
  const touched = new Set<Element>();
  function mark(e: Element | undefined | null) {
    if (!e) return;
    touched.add(e);
    e.classList.add("motion-peer");
  }
  function reset() {
    if (last) {
      for (const prop of ["--mx", "--my", "--row-y", "--zoom-x", "--zoom-y"])
        last.style.removeProperty(prop);
      last.removeAttribute("data-point");
      if (!last.getAttribute("style")) last.removeAttribute("style");
    }
    last = undefined;
    for (const e of touched) {
      e.classList.remove("motion-peer");
      if (e.matches(".scene")) {
        (e as HTMLElement).style.removeProperty("--zoom-x");
        (e as HTMLElement).style.removeProperty("--zoom-y");
      }
    }
    touched.clear();
  }
  function clear() {
    win.cancelAnimationFrame(tick);
    tick = 0;
    pending = undefined;
    win.clearTimeout(timer);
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
    if (e.matches(".hero")) mark(e.closest(".sheet")?.querySelector(".scene"));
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
    if (!e || !stage.contains(e) || node.closest("[contenteditable],.chosen")) {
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
      illuminate(node, e);
    }
    if (!canMove()) return;
    const b = e.getBoundingClientRect(),
      xf =
        x === undefined ? 0.5 : Math.max(0, Math.min(1, (x - b.x) / b.width)),
      yf =
        y === undefined ? 0.5 : Math.max(0, Math.min(1, (y - b.y) / b.height));
    e.dataset.point = pressed ? "press" : "over";
    e.style.setProperty("--mx", xf * 100 + "%");
    e.style.setProperty("--my", yf * 100 + "%");
    if (e.matches(".area img,.hero")) {
      const scene = e.matches(".hero")
        ? e.closest(".sheet")?.querySelector<HTMLElement>(".scene")
        : e;
      scene?.style.setProperty("--zoom-x", (0.5 - xf) * 2 + "%");
      scene?.style.setProperty("--zoom-y", (0.5 - yf) * 2 + "%");
    }
    if (e.matches("pre")) {
      const style = win.getComputedStyle(e);
      const gap =
        parseFloat(style.lineHeight) || parseFloat(style.fontSize) * 1.35;
      const pad = parseFloat(style.paddingTop);
      const offset =
        pad + Math.max(0, Math.floor((yf * e.offsetHeight - pad) / gap)) * gap;
      e.style.setProperty("--row-y", offset + "px");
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
    (ev) => {
      stop();
      clear();
      pressed = true;
      untilX = ev.clientX;
      untilY = ev.clientY;
      at(ev.target as Element, untilX, untilY);
    },
    true,
  );
  stage.addEventListener("pointerup", (ev) => {
    pressed = false;
    if (last && canMove()) last.dataset.point = "over";
    if (ev.pointerType === "touch") timer = win.setTimeout(clear, 540);
  });
  stage.addEventListener("pointercancel", clear);
  stage.addEventListener("pointerleave", clear);
  stage.addEventListener("focusin", (e) => {
    if (
      (e.target as Element).matches(":focus-visible") &&
      (e.target as Element).closest(query)
    ) {
      stop();
      at(e.target as Element);
    }
  });
  stage.addEventListener("focusout", clear);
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
.reactive .sheet :is(.hero,.headline,.item,.prose>div,blockquote,td,th,img,mark,.bar,.track i,pre,.table-note,.running,.folio,.lead,.evidence){transition:filter .19s ease,box-shadow .18s,border-radius .32s cubic-bezier(.22,1.45,.45,1),transform-origin .22s,background-color .16s}
.reactive .sheet :is(.headline,.hero,.running,.folio,.item)::before{transition:transform .25s cubic-bezier(.16,1.44,.32,1),filter .2s;transform-origin:left}
.reactive .sheet :is(.headline,.hero,.running,.folio)[data-point]::before{transform:scaleX(1.55) scaleY(1.18);filter:drop-shadow(0 0 9px var(--lit))}
.reactive .sheet .headline[data-point]{background:radial-gradient(ellipse 20% 4px at var(--mx) 100%,var(--pulse),transparent)}
.reactive .sheet .hero[data-point]{text-shadow:0 4px 34px var(--lit)}
.reactive .sheet .scene{transition:transform .48s cubic-bezier(.18,.82,.21,1),filter .25s}
.reactive .slide .sheet:is(.cover,.divider) .scene.motion-peer{transform:translate(var(--zoom-x,0%),var(--zoom-y,0%)) scale(1.045);filter:saturate(1.15)}
.reactive .sheet :is(.item,.prose.facts>div,.prose.resolve>div:last-child,.prose.ask>div:first-child)[data-point]{box-shadow:inset 0 0 0 3px var(--pulse),0 12px 35px var(--soft);background-image:radial-gradient(ellipse 56% 83% at var(--mx) var(--my),var(--soft),transparent)}
.reactive .sheet.energy .item[data-point]{border-radius:18px 54px 18px 54px}
.reactive .sheet.bloom .item[data-point]{border-radius:64px 32px 72px 32px}
.reactive .sheet.hallym .item[data-point]{box-shadow:inset 0 7px 0 var(--pulse),inset 0 -3px 0 #0066b3}
.reactive .sheet .item[data-point]:not(.chosen)::before{width:max-content;max-width:86%;transform:scale(1.14);filter:drop-shadow(0 0 10px var(--lit))}
.reactive .sheet :is(blockquote,.table-note,.prose.solo,.prose.thesis>div+div,.prose.afterword>div+div,.prose.contrast>div+div)[data-point]{background-image:radial-gradient(ellipse 175px 92px at left var(--my),var(--lit),transparent),linear-gradient(to bottom,transparent calc(var(--my) - 52px),var(--pulse) var(--my),transparent calc(var(--my) + 52px));background-size:100% 100%,6px 100%;background-repeat:no-repeat}
.reactive .sheet :is(.lead,.evidence,.prose>div,.area>p,.area>h3,.preface>h3,li)[data-point]{text-decoration-color:var(--pulse);box-shadow:inset 0 -4px var(--lit)}
.reactive .sheet :is(.tiles,.prose,table).motion-peer{filter:drop-shadow(0 6px 10px var(--soft))}
.reactive .sheet tbody tr:is(.motion-peer,.linked)>td{box-shadow:inset 0 -3px var(--pulse);background-color:var(--soft)}
.reactive .sheet td.motion-peer{background-color:var(--soft)}
.reactive .sheet th.motion-peer{box-shadow:inset 0 -7px 0 var(--pulse)}
.reactive .sheet table tr td[data-point],.reactive .sheet table tr th[data-point]{box-shadow:inset 0 0 0 4px var(--pulse)}
.reactive .sheet :is(.asu-voice-layout .asu-introduction>p,.asu-voice-layout .asu-utterance,.asu-coda .asu-example-intro,.asu-coda .asu-expression,.asu-coda .asu-insight,.asu-prose-view [data-prose-part],.asu-linked-list>p,.asu-measure>div>p,.asu-measure aside,.asu-passages>p,.asu-sequence>div,.asu-passage:not(.asu-sequence)>p,.asu-lead>p,.asu-editorial>p,.schema-map>[role=listitem])[data-point]{box-shadow:inset 0 -5px var(--pulse);background-image:radial-gradient(ellipse 68% 120% at var(--mx) var(--my),var(--soft),transparent)}
.reactive .sheet :is(.asu-emphasis,.asu-utterance,[data-prose-part],.asu-measure p,.asu-linked-list>p).motion-peer{color:var(--accent);text-decoration:underline;text-underline-offset:.12em}
.reactive .sheet .bar:is(.linked,[data-point]) i{filter:drop-shadow(0 0 11px var(--pulse))}
.reactive .sheet .bar:is(.linked,[data-point]) strong{color:var(--accent);text-decoration:underline}
.reactive .sheet .diagram .motion-peer{filter:drop-shadow(0 0 7px var(--pulse))}
.reactive .sheet .diagram .motion-peer :is(path,rect),.reactive .sheet .diagram .motion-peer.pele-slice{stroke:var(--pulse);stroke-width:3}
.reactive .sheet pre[data-point]{background-image:linear-gradient(var(--soft),var(--soft));background-size:100% 1lh;background-repeat:no-repeat;background-position:0 var(--row-y)}
.reactive .sheet :is(mark,a)[data-point]{box-shadow:inset 0 -.38em var(--lit)}
.reactive .sheet .area img{transition:object-position .23s,filter .23s}
.reactive .sheet .area img[data-point]{object-position:calc(50% + var(--zoom-x)) calc(50% + var(--zoom-y));filter:saturate(1.18)}
.reactive .sheet [data-point="press"]{filter:brightness(1.09) saturate(1.25)}
@media print{.sheet [data-motion-part]{opacity:1!important;clip-path:none!important;translate:none!important}}
`;
