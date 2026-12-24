
import {evidenceLens,lensCss} from "../v5/lens";
import {reactiveCss} from "../v5/reactive";
import { makeElement } from "./dom";
import { installTone, toneCss, type DeckTone, type ToneSpec } from "./tone";
import { installAtlas, atlasSkin } from "../v3/explorer";
import { motionEngine, stageMotion, hiddenRails } from "./motion";
import { installRoutes, routeStyle } from "../v3/routes";
import { installInteractions, reactionStyle } from "./interaction";
import {
  directStyle,
  directScript,
  directMarkup,
  type Adjustments,
} from "./direct";
import type { EditorEntry } from "./edits";
import type { Page } from "./layout";
import { escape } from "./source";

export interface PlayerState {
  tone?: ToneSpec;
  pages: Page[];
  css: string;
  faceLength?: number;
  background?: string;
  energy: boolean;
  reduce: boolean;
  entries?: EditorEntry[];
  actions: Adjustments;
  bases: Record<string, string>;
  hideControls: boolean;
  live: boolean;
  controls?: {
    prefs: Record<string, import("../v3/semantic").Preference>;
    held: string[];
  };
}
interface Patch {
  pages: Page[];
  slots: number[];
  current: number;
  entries: string;
  decisions: string;
  actions: string;
  bases: string;
}
export interface PreviewWindow extends Window {
  achmageGroupIndex?: number;
  achmageFrameIndex?: number;
  achmagePatch?: (patch: Patch) => boolean;
  achmageShowPage?: (index:number)=>void;
}

// Track the reader's page, even if an insertion changes all subsequent ordinals.
export function locatePage(
  previous: PlayerState | undefined,
  next: PlayerState,
  group: number,
  frame: number,
) {
  const old = previous?.pages.filter((p) => p.group === group)[frame];
  const pages = next.pages;
  if (old?.key && !old.plan?.locked) {
    const exact = pages.findIndex((p) => p.key === old.key && !p.plan?.locked);
    if (exact >= 0) return exact;
  }
  if (old?.plan && !old.plan.locked) {
    const anchor = old.plan;
    const source = new Set(anchor.sourceIds);
    let section = pages.filter(
      (p) => p.plan?.groupId === anchor.groupId && !p.plan.locked,
    );
    if (!section.length) {
      // A renamed heading changes the group hash. A unique surviving source
      // block can still identify the reader's section without rebinding edits.
      const groups = new Set(
        pages
          .filter(
            (p) =>
              !p.plan?.locked && p.plan?.sourceIds.some((id) => source.has(id)),
          )
          .map((p) => p.group),
      );
      if (groups.size === 1) section = pages.filter((p) => groups.has(p.group));
    }
    if (section.length) {
      group = section[0].group;
      // One source block can span many pages. Prefer the same table row,
      // then the same source block nearest the previous frame.
      const matches = section.filter((p) =>
        p.plan?.sourceIds.some((id) => source.has(id)),
      );
      if (matches.length) {
        const row = anchor.rowRange?.[0];
        const table =
          row === undefined
            ? undefined
            : matches.find(
                (p) =>
                  p.plan?.rowRange &&
                  p.plan.rowRange[0] <= row &&
                  p.plan.rowRange[1] >= row,
              );
        const distance = (p: Page) => Math.abs(section.indexOf(p) - frame);
        return pages.indexOf(
          table ??
            matches.reduce((a, b) => (distance(a) <= distance(b) ? a : b)),
        );
      }
    }
  }
  const section = pages.filter((p) => p.group === group);
  return section.length
    ? pages.indexOf(section[Math.min(frame, section.length - 1)])
    : pages.length - 1;
}

function decisions(state: PlayerState) {
  return JSON.stringify(
    { ...state.controls, plans: state.pages.map((p) => p.plan) },
    state.live ? undefined : (key, value: unknown) =>
      key === "proposals" || key === "approved" ? undefined : value,
  );
}

// Compare immutable renderer output, never transient DOM containing animations,
// text inputs or focus marks. Ignore only the ordinals the player updates.
function content(html: string) {
  return html
    .replace(/^<section data-key="[^"]+" /, "<section ")
    .replace(/data-section="\d+"/, "")
    .replace(/(<div class="folio">)\d+(?=<\/div>)/, "$1");
}
export function patchPlayer(
  win: PreviewWindow,
  old: PlayerState,
  next: PlayerState,
  current: number,
) {
  if (
    !win.achmagePatch ||
    old.tone?.mode !== next.tone?.mode ||
    old.css !== next.css ||
    old.energy !== next.energy ||
    old.reduce !== next.reduce ||
    !!old.controls !== !!next.controls
  )
    return false;
  const byKey = new Map(old.pages.map((p, i) => [p.key, i]));
  const slots = next.pages.map((p, i) => {
    const slot = byKey.get(p.key) ?? (!old.pages[i]?.key ? i : -1);
    const prior = old.pages[slot];
    return prior &&
      (prior.html === p.html || content(prior.html) === content(p.html))
      ? slot
      : -1;
  });
  return win.achmagePatch({
    slots,
    current,
    pages: next.pages,
    entries: JSON.stringify(next.entries ?? []),
    decisions: next.controls ? decisions(next) : "",
    actions: JSON.stringify(next.actions),
    bases: JSON.stringify(next.bases),
  });
}

// Serialized only into editable previews. Keep this UI outside the measured
// sheets so it cannot enter a slide identity, printed page or captured frame.
function installChoices(doc: Document, createNode: typeof makeElement) {
  type Plan = import("../v3/planner").LayoutPlan;
  const el = (id: string) => doc.getElementById(id)!;
  const trigger = el("proposal-count");
  const items = el("figure-choices");
  const hide = el("hide-auto") as HTMLInputElement;
  trigger.onclick = () => {
    el("compose-layout").click();
    if (el("layout-panel").hasAttribute("open"))
      items.querySelector<HTMLInputElement>("input")?.focus();
  };
  hide.onchange = () => {
    for (const group of Array.from(items.querySelectorAll("fieldset")))
      group.disabled = hide.checked;
  };
  return {
    update(plan?: Plan) {
      const count = plan?.proposals?.length ?? 0;
      trigger.hidden = !count;
      trigger.textContent = "도식 제안 " + count + "개";
    },
    open(plan: Plan, approved: string[] = []) {
      const options = plan.proposals ?? [];
      el("figure-options").hidden = !options.length;
      items.replaceChildren();
      for (const source of new Set(options.map((p) => p.source))) {
        const choices = options.filter((p) => p.source === source);
        const selected = choices.filter((p) => approved.includes(p.key));
        const group = createNode(doc, "fieldset");
        group.disabled = hide.checked;
        const heading = createNode(doc, "legend");
        heading.textContent = "원문 " + (items.childElementCount + 1);
        group.append(heading);
        const add = (key: string, title: string, detail?: string) => {
          const label = createNode(doc, "label");
          const input = createNode(doc, "input");
          input.type = "radio";
          input.name = source;
          input.value = key;
          input.checked = selected.length === 1 ? key === selected[0].key : !key;
          const text = createNode(doc, "span");
          text.textContent = title;
          if (detail) {
            const reason = createNode(doc, "small");
            reason.textContent = detail;
            text.append(reason);
          }
          label.append(input, text);
          group.append(label);
        };
        for (const choice of choices)
          add(choice.key, choice.description, "“" + choice.excerpt + "” · " + choice.reason);
        add("", "선택 해제 · 원문 유지");
        items.append(group);
      }
    },
    changes(plan: Plan, approved: string[] = []) {
      if (!plan.proposals?.length) return {};
      const keys = new Set(plan.proposals.map((p) => p.key));
      return { approved: [
        ...approved.filter((key) => !keys.has(key)),
        ...Array.from(items.querySelectorAll<HTMLInputElement>("input:checked"),
          (input) => input.value).filter((key) => keys.has(key)),
      ] };
    },
  };
}

// This function is serialized into standalone HTML. Keep it closed over no module state.
function installPlayer(
  doc: Document,
  group: number,
  frame: number,
  energy: boolean,
  reduce: boolean,
  hideControls: boolean,
  live: boolean,
  engine: ReturnType<typeof motionEngine>,
  mount: typeof stageMotion,
  reactions: typeof installInteractions,
  routes: typeof installRoutes,
  atlas: typeof installAtlas,
  createNode: typeof makeElement,
  setupTone: typeof installTone,
  initialTone: DeckTone,
  choices?: ReturnType<typeof installChoices>,
) {
  const el = (id: string) => doc.getElementById(id)!;
  const stamp = () => ({
    path: doc.body.dataset.path,
    generation: doc.body.dataset.generation,
  });
  function monitorSave(
    kind: "layout" | "figure",
    dialog: HTMLDialogElement,
    apply: string,
    reset: string,
    error: string,
  ) {
    const lock = (busy: boolean) => {
      (el(apply) as HTMLButtonElement).disabled = busy;
      (el(reset) as HTMLButtonElement).disabled = busy;
    };
    window.addEventListener("message", (event) => {
      const reply = event.data as {
        __achmage?: string;
        path?: string;
        generation?: string;
        ok?: boolean;
        message?: string;
      } | null;
      if (
        event.source !== parent ||
        !reply ||
        reply.__achmage !== kind + "-result" ||
        reply.path !== stamp().path ||
        reply.generation !== stamp().generation
      )
        return;
      lock(false);
      if (reply.ok) dialog.close();
      else el(error).textContent = reply.message ?? "저장 실패";
    });
    return () => {
      if (live) lock(true);
    };
  }
  let slides = Array.from(
    doc.querySelectorAll<HTMLElement>("#stage > .slide > .sheet"),
  );
  let cards = slides.map((s) => s.parentElement!);
  doc.body.dataset.brand =
    ["hallym", "spectrum", "bloom", "mono", "oxide"].find((key) =>
      slides[0]?.classList.contains(key),
    ) ?? "signature";
  const entries: EditorEntry[] = JSON.parse(
    el("editor-data")?.textContent || "[]",
  ) as EditorEntry[];
  const stage = el("stage");
  const dock = el("dock"),
    pin = el("pin");
  let timerId = 0;
  const controls = (open: boolean) => {
    window.clearTimeout(timerId);
    dock.classList.toggle("open", open);
  };
  const fold = () => {
    window.clearTimeout(timerId);
    timerId = window.setTimeout(() => controls(false), 640);
  };
  function setAuto(auto: boolean) {
    hideControls = auto;
    dock.classList.toggle("pinned", !auto);
    pin.setAttribute("aria-pressed", String(!auto));
    pin.textContent = auto ? "고정" : "자동 숨김";
    pin.title = auto ? "상단·하단 도구 항상 표시" : "진행선만 표시";
    if (auto) fold();
  }
  setAuto(hideControls);
  pin.onclick = () => {
    setAuto(!hideControls);
    if (parent !== window)
      parent.postMessage({ __achmage: "controls", auto: hideControls }, "*");
  };
  // Keep the rail stationary. Revealing the controls must not resize the stage.
  dock.addEventListener("pointerenter", (e) => {
    if (e.pointerType !== "touch" && !(e.pointerType === "mouse" &&
      window.matchMedia("(pointer:coarse)").matches)) controls(true);
  });
  dock.addEventListener("pointerleave", fold);
  dock.addEventListener("focusin", (e) => {
    if (!(e.target as Element).closest("#tone,#tone-auto")) controls(true);
  });
  dock.addEventListener("focusout", fold);
  dock.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType !== "touch") return;
      if ((e.target as Element).closest("#tone,#tone-auto")) {
        // Keep the hit target stationary through compatibility mouse events.
        e.preventDefault();
        delete dock.dataset.openTap;
        return;
      }
      if (hideControls && !dock.classList.contains("open")) {
        e.preventDefault();
        dock.dataset.openTap = "true";
      }
      controls(true);
    },
    true,
  );
  dock.addEventListener(
    "click",
    (e) => {
      if (dock.dataset.openTap === "true") {
        delete dock.dataset.openTap;
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    },
    true,
  );
  doc.addEventListener(
    "pointerdown",
    (e) => {
      if (!dock.contains(e.target as Node)) {
        controls(false);
        delete dock.dataset.openTap;
      }
    },
    true,
  );
  doc.addEventListener("pointermove", (e) => {
    if (e.pointerType === "mouse" && window.innerHeight - e.clientY < 27)
      controls(true);
  });
  window.addEventListener("message", (e) => {
    const m = e.data as {
      __achmage?: string;
      auto?: boolean;
      scene?: number;
      wash?: number;
      bodyWash?: number;
    } | null;
    if (parent === window || parent !== e.source || m?.__achmage !== "controls")
      return;
    if (typeof m.auto === "boolean") setAuto(m.auto);
    if (typeof m.scene === "number" && m.scene >= 0 && m.scene <= 1)
      doc.documentElement.style.setProperty(
        "--scene-strength",
        String(m.scene),
      );
    if (typeof m.bodyWash === "number" && m.bodyWash >= 0 && m.bodyWash <= 1)
      doc.documentElement.style.setProperty(
        "--body-wash",
        Math.round(m.bodyWash * 100) + "%",
      );
    if (typeof m.wash === "number" && m.wash >= 0 && m.wash <= 1)
      doc.documentElement.style.setProperty(
        "--scene-wash",
        Math.round(m.wash * 100) + "%",
      );
  });
  const index = el("index") as HTMLDialogElement;
  const input = el("query") as HTMLInputElement;
  const zoom = el("zoom") as HTMLDialogElement;
  const help = el("help") as HTMLDialogElement;
  const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  // Keep one snapshot for the whole player. Sampling the subscribed query in
  // a frame can see the new value before Chromium dispatches its change event.
  let prefersReduced = motion.matches;
  const moving = () => energy && !reduce && !prefersReduced && !doc.hidden;
  let names = cards.map((c) => c.dataset.title ?? "");
  const searchText = () =>
    slides.map((s, i) =>
      (names[i] + " " + s.querySelector(".area")!.textContent)
        .normalize()
        .toLowerCase(),
    );
  const boundaries = () =>
    slides
      .map((s, i) => ({ i, g: Number(s.dataset.section) }))
      .filter(({ g, i }) => !i || g !== Number(slides[i - 1].dataset.section) || !!slides[i].dataset.topic);
  let sections = boundaries();
  const start = sections.find((it) => it.g === group)?.i ?? 0;
  let current = Math.min(
    start + frame,
    (sections.find((it) => it.i > start && it.g !== group)?.i ?? slides.length) - 1,
  );
  let reading = false,
    fullWidth = false;
  const makeButtons = () =>
    sections.map(({ i }) => {
      const btn = createNode(doc, "button");
      btn.title = slides[i].dataset.topic || names[i] || String(i + 1);
      btn.setAttribute("aria-label", btn.title);
      const hint = () => {
        el("jump-hint").textContent = i + 1 + "   " + names[i];
      };
      const clearHint = () => {
        el("jump-hint").textContent = "";
      };
      btn.onpointerenter = hint;
      btn.onfocus = hint;
      btn.onblur = clearHint;
      btn.onpointerleave = clearHint;
      btn.onclick = () => go(i);
      el("sections").appendChild(btn);
      return btn;
    });
  let sectionButtons = makeButtons();
  let activeSection = -1;
  Object.defineProperties(window, {
    achmageSlideNumber: { get: () => current + 1 },
    achmageGroupIndex: { get: () => Number(slides[current].dataset.section) },
    achmageFrameIndex: {
      get: () =>
        current -
        slides.findIndex(
          (s) => s.dataset.section === slides[current].dataset.section,
        ),
    },
  });
  // Reading uses the original graphic, not a second rendering. Give the
  // diagram itself a horizontal scroll area if its labels cannot stay legible
  // at the width of the viewport. Do not touch the source or slide identity.
  const readSizes = new WeakSet<SVGSVGElement>();
  function size() {
    if (reading && doc.documentElement.clientWidth <= 1024) {
      const widths = new Map<SVGSVGElement, number>();
      for (const svg of Array.from(
        stage.querySelectorAll<SVGSVGElement>("figure > svg"),
      )) {
        if (readSizes.has(svg)) continue;
        const fonts = Array.from(svg.querySelectorAll("text"), (t) =>
          parseFloat(doc.defaultView!.getComputedStyle(t).fontSize),
        ).filter((n) => n > 0);
        const minimum = fonts.reduce((a, b) => Math.min(a, b), Infinity);
        const width = Math.ceil((svg.viewBox.baseVal.width * 17) / minimum);
        if (width > 0) widths.set(svg, Math.min(4096, width));
        readSizes.add(svg);
      }
      for (const [svg, width] of widths)
        svg.style.setProperty("--read-plot", width + "px");
    }
    const w = stage.clientWidth,
      h = stage.clientHeight;
    const scale =
      reading || fullWidth ? w / 1920 : Math.min(w / 1920, h / 1080);
    dock.classList.toggle("side-tone", !reading && w - 1920 * scale >= 196);
    stage.style.setProperty("--scale", String(scale));
    stage.style.setProperty("--w", 1920 * scale + "px");
    stage.style.setProperty("--h", 1080 * scale + "px");
  }
  let updateChoices: (() => void) | undefined;
  const linksButton=el("evidence-links");
  const linkDialog=el("evidence-dialog") as HTMLDialogElement;
  const targets=()=> (slides[current].dataset.evidenceLinks??"").split(",").filter(Boolean);
  el("evidence-close").onclick=()=>linkDialog.close();
  linksButton.onclick=()=>{
    const namesByKind:Record<string,string>={identity:"같은 식별자",correction:"정정",withdrawal:"철회",exception:"예외",evidence:"근거",definition:"정의",contrast:"대조",example:"예시",condition:"조건",response:"대응",action:"실행",conclusion:"결론"};
    const list=el("evidence-list");
    list.replaceChildren();
    for(const key of targets()){
      const [dest,kind,reverse]=key.split(":");
      const to=Number(dest);
      if(!Number.isInteger(to)||!slides[to]||!Object.hasOwn(namesByKind,kind))continue;
      const b=createNode(doc,"button");
      b.textContent=(reverse==="1"||kind==="identity"?namesByKind[kind]:namesByKind[kind]+" 원문")+" · "+(to+1)+" / "+slides.length+"   "+names[to];
      b.onclick=()=>{linkDialog.close();go(to);};list.appendChild(b);
    }
    if(list.childElementCount)linkDialog.showModal();
  };
  function status() {
    const count=targets().length;
    linksButton.hidden=count===0;
    linksButton.textContent="근거 "+count;
    updateChoices?.();
    if (el("edit")) el("edit").hidden = !entries.length;
    if (entries.length) {
      const live = slides[current].querySelector<HTMLElement>("[data-figure]");
      el("edit").textContent = live ? "도식 편집" : "도식 목록";
    }
    el("count").textContent = current + 1 + " / " + slides.length;
    (el("prev") as HTMLButtonElement).disabled = !current;
    (el("next") as HTMLButtonElement).disabled = current === slides.length - 1;
    // Section boundaries stay fixed until a preview patch. Walk only the
    // intervening sections, including both ends for reverse jumps.
    const before = activeSection;
    let next = Math.max(0, before);
    while (next > 0 && sections[next].i > current) next--;
    while (next + 1 < sections.length && sections[next + 1].i <= current) next++;
    activeSection = next;
    const first = before < 0 ? 0 : Math.min(before, next);
    const last = before < 0 ? sections.length - 1 : Math.max(before, next);
    for (let i = first; i <= last; i++) {
      const b = sectionButtons[i];
      const length = (sections[i + 1]?.i ?? slides.length) - sections[i].i;
      if (before < 0) b.style.flexGrow = String(length);
      b.style.setProperty(
        "--done",
        Math.max(
          0,
          Math.min(100, ((current + 1 - sections[i].i) * 100) / length),
        ) + "%",
      );
      b.classList.toggle("past", sections[i].i <= current);
      b.setAttribute("aria-current", String(i === next));
    }
  }
  let editing = false;
  const canAnimate = () => !editing && !reduce && !prefersReduced && !doc.hidden;
  const tone = setupTone(doc, initialTone, () => slides[current], () => slides, () => reading, canAnimate);
  const entrance = mount(doc, engine, () => canAnimate() && !reading, createNode);
  const stopEntry = entrance.stop;
  atlas(doc, stopEntry, entries, createNode);
  const graph = routes(doc, stopEntry, createNode);
  const resetParts = reactions(doc, canAnimate, stopEntry);
  const resetReactions = () => {
    graph.clear();
    resetParts();
  };
  el("replay").onclick = () => {
    resetReactions();
    entrance.start(slides[current]);
  };
  function go(to: number, play = true, reset = false) {
    if (editing) return;
    stopEntry();
    doc.dispatchEvent(new Event("pagechange"));
    const previous = current;
    current = Math.max(0, Math.min(slides.length - 1, to));
    tone.sync();
    if (reset) {
      cards.forEach((c, i) => {
        const hidden = !reading && i !== current;
        if (c.hidden !== hidden) c.hidden = hidden;
        if (c.inert !== hidden) c.inert = hidden;
      });
      size();
    } else if (!reading && previous !== current) {
      // A normal turn does not resize the stage. ResizeObserver handles
      // viewport changes without a forced layout on every keystroke.
      cards[previous].hidden = cards[previous].inert = true;
      cards[current].hidden = cards[current].inert = false;
    }
    status();
    if (reading) stage.scrollTop = cards[current].offsetTop;
    else if (fullWidth || reset) stage.scrollTop = 0;
    (el("replay") as HTMLButtonElement).disabled =
      reading || editing || reduce || prefersReduced;
    if (play) entrance.start(slides[current]);
  }
  el("prev").onclick = () => go(current - 1);
  el("next").onclick = () => go(current + 1);
  el("read").onclick = () => {
    if (editing) return;
    reading = !reading;
    stage.classList.toggle("reading", reading);
    el("read").textContent = reading ? "Present" : "Read";
    go(current, false, true);
  };
  el("fit").onclick = () => {
    if (editing) return;
    fullWidth = !fullWidth;
    reading = false;
    stage.classList.remove("reading");
    el("fit").textContent = fullWidth ? "Fit" : "Width";
    el("read").textContent = "Read";
    go(current, false, true);
  };
  stage.onscroll = () => {
    if (reading) {
      const y =
        stage.scrollTop +
        Math.min(stage.clientHeight / 2, cards[0].clientHeight / 2);
      const n = cards.findIndex((c) => c.offsetTop + c.clientHeight > y);
      if (n >= 0 && n !== current) {
        stopEntry();
        current = n;
        tone.label();
        status();
      }
    }
  };
  el("fs").onclick = () => {
    if (doc.fullscreenElement) void doc.exitFullscreen();
    else
      void doc.documentElement.requestFullscreen().catch(() => {
        el("fs").title = "Fullscreen is unavailable in this view";
      });
  };
  function results() {
    const q = input.value.trim().normalize().toLowerCase();
    el("results").replaceChildren();
    searchText().forEach((v, i) => {
      if (q && String(i + 1) !== q && !v.includes(q)) return;
      const btn = createNode(doc, "button");
      btn.textContent = i + 1 + "   " + (names[i] || "·");
      btn.onclick = () => {
        index.close();
        go(i);
        stage.focus();
      };
      el("results").appendChild(btn);
    });
  }
  el("find").onclick = () => {
    input.value = "";
    results();
    index.showModal();
    input.focus();
  };
  input.oninput = results;
  input.onkeydown = (e) => {
    if (!e.isComposing && e.key === "Enter") {
      e.preventDefault();
      const i = Number(input.value) - 1;
      if (Number.isInteger(i) && i >= 0 && i < slides.length) {
        index.close();
        go(i);
      } else el("results").querySelector("button")?.click();
    }
  };
  if (el("compose-layout")) {
    const dialog = el("layout-panel") as HTMLDialogElement;
    const saving = monitorSave(
      "layout",
      dialog,
      "apply-layout",
      "clear-layout",
      "why-layout",
    );
    const density = el("density") as HTMLSelectElement;
    const alternate = el("alternative") as HTMLInputElement;
    const pin = el("lock-group") as HTMLInputElement;
    const hideAuto = el("hide-auto") as HTMLInputElement;
    const parseMeta = () =>
      JSON.parse(el("decisions").textContent || "{}") as {
        plans: (import("../v3/planner").LayoutPlan | undefined)[];
        prefs: Record<string, import("../v3/semantic").Preference>;
        held: string[];
      };
    let latest: ReturnType<typeof parseMeta> | undefined;
    const readMeta = () => latest ??= parseMeta();
    doc.addEventListener("previewpatch", () => { latest = undefined; });
    if (choices) updateChoices = () => choices.update(readMeta().plans[current]);
    el("compose-layout").onclick = () => {
      if (doc.documentElement.dataset.preview) return;
      const meta = readMeta();
      const plan = meta.plans[current];
      if (!plan) return;
      const d = plan.decision,
        pref = meta.prefs[plan.groupId] ?? {};
      const label = {
        adaptive: "혼합형",
        dense: "고밀도형",
        sparse: "저밀도형",
      };
      const reason = el("why-layout");
      const type = plan.resolved?.typography;
      reason.textContent = [
        d.rule + " · " + label[d.density],
        d.grammar + " · 실측 " + d.height + " / " + d.capacity + " px",
        type
          ? "글자 크기 " +
            Math.round(type.fontSize * 10) / 10 +
            " px · " +
            Math.round(type.width) +
            " px 폭"
          : "",
        plan.representation?.reason !== d.rule
          ? plan.representation?.reason
          : "",
        d.considered
          ? "구성 후보 " + d.considered + "개 중 " + d.measured + "개 실측"
          : "",
        ...d.rejected,
        plan.locked
          ? "같은 원문 또는 중복 제목이 있어 자동 연결을 보류했습니다."
          : "",
        plan.provisional ? "아직 입력 중인 표 또는 코드 블록입니다." : "",
      ]
        .filter(Boolean)
        .join("\n");
      density.value = pref.density ?? "";
      alternate.checked = !!pref.alternate;
      pin.checked = !!pref.pinned;
      hideAuto.checked = !!pref.hideAuto;
      const disabled = plan.locked || plan.provisional;
      choices?.open(plan, pref.approved);
      for (const control of [
        density,
        alternate,
        pin,
        hideAuto,
        el("apply-layout") as HTMLButtonElement,
        el("clear-layout") as HTMLButtonElement,
      ])
        control.disabled = disabled;
      el("held-info").textContent = meta.held.length
        ? "편집 " +
          meta.held.length +
          "개 보류 · 원문과 일치하는 배치로 돌아가면 다시 확인합니다.\n" +
          meta.held.map((k) => k.slice(0, 10)).join(" · ")
        : "보류한 편집이 없습니다.";
      dialog.showModal();
    };
    const sendLayout = (reset: boolean) => {
      const meta = readMeta();
      const plan = meta.plans[current];
      if (!plan || plan.locked || plan.provisional || doc.documentElement.dataset.preview) return;
      saving();
      parent.postMessage(
        {
          __achmage: "layout",
          ...stamp(),
          key: plan.groupId,
          patch: reset
            ? null
            : {
                density:
                  density.value ||
                  (pin.checked ? plan.decision.density : undefined),
                pinned: pin.checked,
                alternate: alternate.checked,
                hideAuto: hideAuto.checked,
                ...choices?.changes(plan, meta.prefs[plan.groupId]?.approved),
              },
        },
        "*",
      );
      if (!live) dialog.close();
    };
    el("apply-layout").onclick = () => sendLayout(false);
    el("clear-layout").onclick = () => sendLayout(true);
    el("close-layout").onclick = () => dialog.close();
  }
  el("keys").onclick = () => help.showModal();
  for (const dlg of [index, zoom, help])
    dlg.querySelector("button")!.onclick = () => dlg.close();
  let magnification = 1;
  function zoomBy(step: number) {
    magnification = Math.max(1, Math.min(12, magnification * step));
    el("picture").style.width = magnification * 100 + "%";
    el("picture").style.height = magnification * 100 + "%";
  }
  el("plus").onclick = () => zoomBy(1.5);
  el("minus").onclick = () => zoomBy(1 / 1.5);
  if (el("editbox")) {
    const editor = el("editbox") as HTMLDialogElement;
    const saving = monitorSave("figure", editor, "apply", "reset", "error");
    const select = el("which") as HTMLSelectElement;
    const labels = el("labels");
    const direction = el("direction") as HTMLSelectElement;
    const hidden = el("hide-chart") as HTMLInputElement;
    const advanced = el("source") as HTMLTextAreaElement;
    const manual = el("manual") as HTMLInputElement;
    function fields() {
      const entry = entries[Number(select.value)];
      el("error").textContent = "";
      hidden.checked = entry.hidden;
      direction.value = entry.current.direction ?? "LR";
      el("orient").hidden = !entry.original.direction;
      const vis = entry.visual;
      el("visual-editor").hidden = !vis;
      if (vis) {
        const set = (
          e: HTMLSelectElement,
          values: string[][],
          current: string,
        ) => {
          e.replaceChildren();
          for (const [value, label] of values) {
            const o = createNode(doc, "option");
            o.value = value;
            o.textContent = label;
            e.append(o);
          }
          e.value = current;
        };
        set(
          el("vkind") as HTMLSelectElement,
          [
            ["", "자동 선택"],
            ...Object.entries(vis.names).map(([k, title]) => [
              k,
              (vis.options.includes(k) ? "✓ " : "") + title + " · " + k,
            ]),
          ],
          vis.patch.kind ?? "",
        );
        set(
          el("vfocus") as HTMLSelectElement,
          [
            ["", "자동 강조"],
            ...entry.current.labels.map((s, i) => [
              String(i),
              s + " · " + (i + 1),
            ]),
          ],
          String(vis.patch.focus ?? ""),
        );
        const root = el("vfields");
        root.replaceChildren();
        (el("unlink") as HTMLInputElement).checked = false;
        for (const [j, h] of vis.head.entries()) {
          const field = createNode(doc, "label");
          field.textContent = h + " ";
          const input = createNode(doc, "select");
          set(input, Object.entries(vis.roleNames), vis.defaults[j]);
          field.append(input);
          root.append(field);
        }
      }
      labels.replaceChildren();
      for (const [i, value] of entry.current.labels.entries()) {
        const field = createNode(doc, "input");
        field.value = value;
        field.maxLength = Math.max(48, value.length);
        field.setAttribute("aria-label", "표시 이름 " + (i + 1));
        labels.appendChild(field);
      }
      advanced.value = entry.source;
      manual.checked = entry.custom || entry.original.family === "mermaid";
      manual.disabled = entry.original.family === "mermaid";
      el("custom-code").hidden = entry.original.family === "bar";
      toggle();
    }
    function toggle() {
      advanced.hidden = !manual.checked;
      direction.disabled = manual.checked;
      labels.querySelectorAll("input").forEach((e) => {
        e.disabled = manual.checked;
      });
    }
    manual.onchange = toggle;
    const populate = () =>
      entries.forEach((entry, i) => {
        const option = createNode(doc, "option");
        option.value = String(i);
        option.textContent =
          entry.page +
          1 +
          " · " +
          entry.original.family +
          " · " +
          (entry.original.labels[0] ??
            entry.original.code?.split("\n")[0] ??
            "") +
          (entry.hidden ? " (숨김)" : "");
        select.appendChild(option);
      });
    populate();
    doc.addEventListener("previewpatch", () => {
      select.replaceChildren();
      populate();
    });
    function edit(key?: string) {
      if (!entries.length || doc.documentElement.dataset.preview) return;
      let i = entries.findIndex((e) => e.key === key);
      if (i < 0) i = entries.findIndex((e) => e.page === current);
      select.value = String(Math.max(0, i));
      fields();
      editor.showModal();
    }
    select.onchange = fields;
    el("edit").onclick = () =>
      edit(
        slides[current].querySelector<HTMLElement>("[data-figure]")?.dataset
          .figure,
      );
    stage.ondblclick = (e) => {
      const key = (e.target as Element).closest<HTMLElement>(
        ".chart[data-figure]",
      )?.dataset.figure;
      if (key) edit(key);
    };
    el("close-editor").onclick = () => editor.close();
    function send(reset: boolean) {
      if (doc.documentElement.dataset.preview) return;
      const vis = entries[Number(select.value)].visual;
      const channels = Array.from(
        el("vfields").querySelectorAll("select"),
        (e) => e.value,
      );
      const focus = (el("vfocus") as HTMLSelectElement).value;
      const patch = reset
        ? null
        : {
            ...(vis
              ? {
                  kind: (el("vkind") as HTMLSelectElement).value || undefined,
                  focus: focus === "" ? undefined : Number(focus),
                  channels:
                    vis.patch.channels ||
                    channels.some((v, j) => v !== vis.defaults[j])
                      ? channels
                      : undefined,
                  links: (el("unlink") as HTMLInputElement).checked
                    ? []
                    : vis.patch.links,
                }
              : {}),
            hidden: hidden.checked,
            direction: direction.value,
            labels: Array.from(labels.querySelectorAll("input"), (field) =>
              field.value.trim(),
            ),
            code: manual.checked ? advanced.value : undefined,
          };
      saving();
      parent.postMessage(
        {
          __achmage: "figure",
          ...stamp(),
          key: entries[Number(select.value)].key,
          patch,
        },
        "*",
      );
    }
    el("apply").onclick = () => send(false);
    el("reset").onclick = () => send(true);
    window.addEventListener("message", (e) => {
      const reply = e.data as { __achmage?: string; message?: string } | null;
      if (e.source === parent && reply?.__achmage === "figure-error")
        el("error").textContent = String(reply.message);
    });
  }
  function enlarge(pic: Element, nodeKey?: string | null) {
    stopEntry();
    resetReactions();
    const copy = pic.cloneNode(true) as HTMLElement;
    copy.style.removeProperty("height");
    if(copy.matches("img.asu-media")){
      copy.removeAttribute("width");
      copy.removeAttribute("height");
      copy.removeAttribute("role");
    }
    copy.removeAttribute("tabindex");
    const sheet = pic.closest(".sheet")!;
    el("picture").className = sheet.className;
    el("picture").replaceChildren(copy);
    magnification = 1;
    zoomBy(1);
    zoom.showModal();
    if (
      copy.querySelector("svg[data-network]") &&
      copy.dataset.detail === "0"
    ) {
      copy.tabIndex = 0;
      copy.focus({ preventScroll: true });
      if (nodeKey) graph.select(copy, nodeKey);
    }
  }
  zoom.onclose = () => el("picture").replaceChildren();
  // A player is transient, never part of a saved sheet or cached HTML.
  let cinema:HTMLDialogElement|undefined;
  const closeVideo=()=>{
    const view=cinema;
    cinema=undefined;
    if(view?.open)view.close();
    view?.remove();
  };
  doc.addEventListener("pagechange",closeVideo);
  doc.addEventListener("previewpending",closeVideo);
  window.addEventListener("beforeprint",closeVideo);
  function playVideo(panel:HTMLElement,button:HTMLElement){
    const {video,start}=panel.dataset;
    if(!video||!/^[\w-]{11}$/.test(video))return;
    closeVideo();
    const view=createNode(doc,"dialog");
    view.className="asu-watch";
    view.setAttribute("aria-label","YouTube");
    view.addEventListener("cancel",e=>{e.preventDefault();closeVideo();});
    const frame=createNode(doc,"iframe");
    frame.title="YouTube";
    frame.allowFullscreen=true;
    frame.referrerPolicy="strict-origin-when-cross-origin";
    frame.allow="autoplay; encrypted-media; picture-in-picture; fullscreen";
    frame.src="https://www.youtube-nocookie.com/embed/"+video+"?playsinline=1&autoplay=1"+
      (start&&/^\d+$/.test(start)&&start!=="0"?"&start="+start:"");
    const tools=createNode(doc,"div");
    const back=createNode(doc,"button");
    back.textContent="← 슬라이드 · Back";
    back.onclick=()=>{closeVideo();button.focus({preventScroll:true});};
    const link=panel.querySelector("a");
    tools.appendChild(back);
    if(link)tools.appendChild(link.cloneNode(true));
    view.appendChild(frame);view.appendChild(tools);
    doc.body.appendChild(view);
    cinema=view;
    view.showModal();
    back.focus({preventScroll:true});
  }
  stage.onclick = (e) => {
    const button=(e.target as Element).closest<HTMLElement>(".asu-play");
    const panel=button?.closest<HTMLElement>(".asu-video");
    if(button&&panel){
      e.preventDefault();
      playVideo(panel,button);
      return;
    }
    const pic = (e.target as Element).closest(".diagram,img.asu-media");
    if (pic)
      enlarge(
        pic,
        (e.target as Element).closest(".pele-node")?.getAttribute("data-id"),
      );
  };
  doc.onkeydown = (e) => {
    if (
      e.isComposing ||
      e.defaultPrevented ||
      doc.querySelector("dialog[open]")
    )
      return;
    const t = e.target as Element;
    const k = e.key.length === 1 ? e.key.toLowerCase() : e.key;
    if(cinema&&k==="Escape"){closeVideo();e.preventDefault();return;}
    if (k === "Escape" && hideControls) {
      if (dock.contains(doc.activeElement))
        (doc.activeElement as HTMLElement).blur();
      controls(false);
    }
    const mod = e.ctrlKey || e.metaKey || e.altKey;
    if (!mod && !e.shiftKey && (e.code === "KeyD" || k === "d")) {
      if (cinema || e.repeat || e.key === "Process" ||
          t.closest?.("input,textarea,select,[contenteditable],#tweak,.typing") ||
          doc.querySelector(".typing")) return;
      e.preventDefault();
      tone.flip();
      return;
    }
    if ((e.ctrlKey || e.metaKey) && k === "f") {
      e.preventDefault();
      el("find").click();
      return;
    }
    if (t.closest?.(".diagram,img.asu-media") && (k === " " || k === "Enter")) {
      e.preventDefault();
      enlarge(t.closest(".diagram,img.asu-media")!);
      return;
    }
    if (
      t.closest?.("button,a,input,textarea,select,[contenteditable]") &&
      (k === " " || k === "Enter")
    )
      return;
    if (mod) {
      if (parent !== window)
        parent.postMessage(
          {
            __achmage: "hotkey",
            key: e.key,
            code: e.code,
            ctrlKey: e.ctrlKey,
            altKey: e.altKey,
            metaKey: e.metaKey,
            shiftKey: e.shiftKey,
            repeat: e.repeat,
          },
          "*",
        );
      return;
    }
    if (
      ["ArrowRight", "ArrowDown", "PageDown", "n"].includes(k) ||
      (k === " " && !e.shiftKey)
    )
      go(current + 1);
    else if (
      ["ArrowLeft", "ArrowUp", "PageUp", "p"].includes(k) ||
      (k === " " && e.shiftKey)
    )
      go(current - 1);
    else if (k === "Home") go(0);
    else if (k === "End") go(slides.length - 1);
    else if (k === "f") el("fs").click();
    else if (k === "/") el("find").click();
    else if (k === "?") help.showModal();
    else return;
    e.preventDefault();
  };
  let downX = 0,
    downY = 0, swipeId = -1;
  stage.addEventListener("pointerdown", (e) => {
    swipeId = editing || !e.isPrimary || (e.target as Element).closest("[contenteditable],.atlas-control,input,button,select,textarea")
      ? -1 : e.pointerId;
    downX = e.clientX;
    downY = e.clientY;
  });
  stage.addEventListener("pointerup", (e) => {
    if (
      !reading && !editing && swipeId === e.pointerId &&
      e.pointerType === "touch" &&
      stage.dataset.lensPointer !== String(e.pointerId) &&
      Math.abs(e.clientX - downX) > 64 &&
      Math.abs(e.clientY - downY) < 48
    )
      go(current + (e.clientX < downX ? 1 : -1));
  });
  const fx = el("fx");
  let timer = 0;
  function clear() {
    tone.cancel();
    stopEntry();
    fx.style.removeProperty("opacity");
    resetReactions();
    for (const a of fx.getAnimations({ subtree: true })) a.cancel();
  }
  function setMotion() {
    doc.body.classList.toggle("active", canAnimate());
    doc.body.classList.toggle("reactive", canAnimate());
    (el("replay") as HTMLButtonElement).disabled =
      reading || editing || reduce || prefersReduced;
    if (!canAnimate()) clear();
  }
  doc.addEventListener("asu-edit-state", (event) => {
    editing = (event as CustomEvent<boolean>).detail === true;
    setMotion();
  });
  motion.addEventListener("change", (event) => {
    prefersReduced = event.matches;
    setMotion();
  });
  doc.addEventListener("visibilitychange", () => {
    prefersReduced = motion.matches;
    setMotion();
  });
  setMotion();
  function pulse(e: PointerEvent) {
    if (!canAnimate() || reading || !(e.target as Element).closest?.(".sheet") ||
        (e.target as Element).closest(".chosen,[contenteditable]"))
      return;
    fx.style.transform =
      "translate3d(" + (e.clientX - 190) + "px," + (e.clientY - 190) + "px,0)";
    const vivid = moving();
    fx.style.opacity = e.buttons ? (vivid ? ".47" : ".32") : (vivid ? ".23" : ".14");
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      fx.style.removeProperty("opacity");
    }, 180);
    if (
      e.type === "pointerdown" &&
      (e.target as Element).closest(".hero,.scene,.veil,.v4-poster")
    ) {
      for (let i = 0; i < 9; i++) {
        const ray = createNode(doc, "i");
        fx.appendChild(ray);
        const a = ray.animate(
          [
            {
              transform: "rotate(" + 40 * i + "deg) translateX(18px)",
              opacity: vivid ? 1 : 0.78,
            },
            {
              transform: "rotate(" + 40 * i + "deg) translateX(148px)",
              opacity: 0,
            },
          ],
          { duration: 360, easing: "cubic-bezier(0,0,.2,1)" },
        );
        a.onfinish = a.oncancel = () => ray.remove();
      }
    }
  }
  doc.addEventListener("pointermove", pulse);
  doc.addEventListener("pointerdown", pulse);
  if (live) {
    (window as PreviewWindow).achmageShowPage = (index) => {
      if(Number.isInteger(index)&&index>=0&&index<slides.length)go(index,true,true);
    };
    (window as PreviewWindow).achmagePatch = (patch) => {
      if (
        !patch.pages.length ||
        doc.getElementById("stage") !== stage ||
        patch.pages.length !== patch.slots.length ||
        stage.children.length !== cards.length ||
        cards.some(
          (card, i) =>
            card !== stage.children[i] || card.firstElementChild !== slides[i],
        )
      )
        return false;
      // Prepare and validate detached replacements before touching the stage.
      const next: HTMLElement[] = [];
      const used = new Set<HTMLElement>();
      const updated = JSON.parse(patch.entries) as EditorEntry[];
      for (const [i, p] of patch.pages.entries()) {
        const slot = patch.slots[i];
        let card = cards[slot];
        if (!card || slides[slot].hasAttribute("data-direct-dirty")) {
          const body = new DOMParser().parseFromString(
            p.html,
            "text/html",
          ).body;
          const sheet = body.firstElementChild;
          if (
            body.childElementCount !== 1 ||
            !sheet?.matches("section.sheet") ||
            !sheet.querySelector(".area") ||
            sheet.querySelector("script,iframe,object,embed")
          )
            return false;
          card = createNode(doc, "div");
          card.className = "slide";
          card.hidden = true;
          card.appendChild(doc.importNode(sheet, true));
        }
        if (used.has(card)) return false;
        used.add(card);
        next.push(card);
      }
      const before = slides[current];
      const offset = reading ? stage.scrollTop - cards[current].offsetTop : 0;
      clear();
      for (const id of ["editbox", "layout-panel", "zoom", "evidence-dialog"]) {
        const dialog = el(id) as HTMLDialogElement | null;
        if (dialog?.open) dialog.close();
      }
      for (const card of cards) if (!used.has(card)) card.remove();
      const newSlides = next.map((card, i) => {
        const page = patch.pages[i];
        const sheet = card.firstElementChild as HTMLElement;
        if (stage.children[i] !== card)
          stage.insertBefore(card, stage.children[i] ?? null);
        if (card.dataset.title !== page.title) card.dataset.title = page.title;
        if (sheet.dataset.key !== page.key) sheet.dataset.key = page.key;
        if (sheet.dataset.section !== String(page.group))
          sheet.dataset.section = String(page.group);
        const folio = sheet.querySelector(".folio");
        const ordinal = String(i + 1).padStart(2, "0");
        if (folio && folio.textContent !== ordinal) folio.textContent = ordinal;
        return sheet;
      });
      slides = newSlides;
      cards = next;
      names = cards.map((c) => c.dataset.title ?? "");
      doc.title = names[0] || "Slides";
      sections = boundaries();
      el("jump-hint").textContent = "";
      el("sections").replaceChildren();
      sectionButtons = makeButtons();
      activeSection = -1;
      entries.length = 0;
      for (const entry of updated) entries.push(entry);
      el("editor-data").textContent = patch.entries;
      el("adjustments").textContent = patch.actions;
      el("original-runs").textContent = patch.bases;
      if (el("decisions")) el("decisions").textContent = patch.decisions;
      if (index.open) results();
      else el("results").replaceChildren();
      doc.dispatchEvent(new Event("previewpatch"));
      go(patch.current, before !== slides[patch.current], true);
      if (reading) stage.scrollTop += offset;
      return true;
    };
  }
  new ResizeObserver(size).observe(stage);
  go(current, true, true);
}
export function player(
  state: PlayerState,
  group = 0,
  frame = 0,
  generation = 0,
): string {
  const {
    pages,
    css,
    energy,
    reduce,
    entries,
    actions,
    bases,
    hideControls,
    controls,
    live,
  } = state;
  const offer = live && controls;
  const composition = controls
    ? `<div id="decisions" hidden>${escape(decisions(state))}</div>
  <dialog id="layout-panel" aria-label="슬라이드 구성"><button id="close-layout" aria-label="닫기">×</button>
  <h2>슬라이드 구성</h2>
  ${offer ? `<section id="figure-options" hidden><h3>도식 제안</h3>
    <p>원문마다 도식을 하나 고를 수 있습니다. 적용하면 원문과 함께 표시합니다.</p>
    <div id="figure-choices"></div></section>` : ""}
  <p id="why-layout" style="white-space:pre-line"></p>
  <label>이 섹션의 정보량 <select id="density"><option value="">전체 설정 따르기</option><option value="adaptive">혼합형</option><option value="dense">고밀도형</option><option value="sparse">저밀도형</option></select></label>
  <label><input type="checkbox" id="alternative"> 대체 배치 사용</label>
  <label><input type="checkbox" id="lock-group"> 지금 선택한 구성 고정</label>
  <label><input type="checkbox" id="hide-auto"> 자동 도식과 차트 숨기기</label>
  <details><summary>편집 복구</summary><p id="held-info"></p></details>
  <p><button id="apply-layout">적용</button> <button id="clear-layout">섹션 초기화</button></p></dialog>`
    : "";
  const editor =
    entries?.length || live
      ? `<div hidden id="editor-data">${escape(JSON.stringify(entries ?? []))}</div><dialog id="editbox" aria-label="도식 편집">
<button id="close-editor" aria-label="닫기">×</button><h2>도식 편집</h2>
<p>이 노트의 그림에만 적용됩니다. 마크다운 원문은 그대로 둡니다.</p>
<select id="which" aria-label="그림 선택"></select><label id="orient">방향 <select id="direction"><option value="LR">가로</option><option value="TD">세로</option></select></label>
<div id="visual-editor" hidden><label>차트 <select id="vkind"></select></label><label>강조 <select id="vfocus"></select></label><details><summary>열 역할</summary><div id="vfields"></div></details><label><input type="checkbox" id="unlink"> 저장된 연결 해제</label></div><div id="labels"></div>
<label><input type="checkbox" id="hide-chart"> 이 도식 숨기기</label>
<div id="custom-code"><label><input type="checkbox" id="manual"> Mermaid 코드로 직접 편집</label>
<textarea id="source" rows="8" aria-label="Mermaid" spellcheck="false"></textarea></div>
<p role="alert" id="error"></p><button id="apply">적용</button> <button id="reset">이 도식 초기화</button></dialog>`
      : "";
  const settings = [group, frame, energy, reduce, hideControls, live]
    .map((v) => JSON.stringify(v))
    .join(",");
  const imgSrc = pages.some((p) => /<img\b[^>]*\bsrc="https?:\/\//i.test(p.html))
    ? "data: https:"
    : "data:";
  // Recover editable DOM before Atlas attaches controls and the player measures
  // its first frame. This also registers recovery first for later patches.
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src https://www.youtube-nocookie.com; img-src ${imgSrc}; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escape(pages[0]?.title || "Slides")}</title><style>${css}
body{margin:0;background:#0c1220;color:#f4f7ff;display:grid;height:100dvh;grid-template-rows:minmax(0,1fr) auto;overflow:hidden;font:15px 'Pretendard Variable',sans-serif}
#stage{position:relative;overflow:auto;outline:none}
.slide{position:relative;margin:auto;width:var(--w);height:var(--h);overflow:hidden}
.entry-fx{position:absolute;inset:0;pointer-events:none;z-index:2;width:100%;height:100%}
body[data-brand="bloom"] #fx{background:radial-gradient(circle,transparent 7%,#ffbf5770 20%,#ff579a59 34%,#a35bff2b 50%,transparent 69%)}
body[data-brand="bloom"] #fx i{background:linear-gradient(90deg,#ffbf56,#ff3581)}
body[data-brand="signature"] #fx{background:radial-gradient(circle,transparent 8%,#4ee2d452 22%,#1864a840 38%,transparent 68%)}
body[data-brand="signature"] #fx i{background:linear-gradient(90deg,#4ee2d4,#8fcaff)}
body[data-brand="hallym"] #fx{background:radial-gradient(circle,transparent 8%,#00b5ad52 22%,#0066b340 38%,transparent 68%)}
body[data-brand="hallym"] #fx i{background:linear-gradient(90deg,#00b5ad,#7bc0ff)}
body[data-brand="mono"] #fx{background:radial-gradient(circle,transparent 8%,#ffffff38 24%,#c9c6bd22 44%,transparent 68%)}
body[data-brand="mono"] #fx i{background:linear-gradient(90deg,#ffffff,#a9a59d)}
body[data-brand="oxide"] #fx{background:radial-gradient(circle,transparent 8%,#ff85644c 22%,#5ed4c62a 44%,transparent 68%)}
body[data-brand="oxide"] #fx i{background:linear-gradient(90deg,#ff8564,#5ed4c6)}
@media print{.entry-fx,#fx{display:none!important}}
@media(prefers-reduced-motion:reduce){.entry-fx,#fx{display:none!important}}
.slide>.sheet{transform-origin:0 0;transform:scale(var(--scale))}
#stage:not(.reading){display:flex;align-items:safe center;touch-action:pan-y pinch-zoom}
/* The scaled sheet still has a 1920px layout box. Keep focus and scrollIntoView
   from panning a presentation frame while an entry effect reveals its target. */
#stage:not(.reading)>.slide{overflow:clip}
.reading .slide{margin-bottom:14px}
button,input{font:inherit;color:inherit;border:0;background:#202b40;border-radius:12px;padding:10px 14px;cursor:pointer}
button:disabled{opacity:.45}button:hover:not(:disabled){background:#3a4e70}
:focus-visible{outline:3px solid #278ece;outline-offset:2px}
#dock{position:fixed;inset:auto 0 0;z-index:4;height:24px;display:flex;align-items:end;justify-content:center;--fill:#21bcb6;--track:#65708780}
#sections{display:flex;gap:3px;align-items:end;width:100%;overflow-x:auto;scrollbar-width:none}
#sections button{position:relative;flex:1 0 6px;border-radius:0;padding:0;height:24px;background:transparent;touch-action:manipulation}
#sections button:before{content:"";position:absolute;inset:auto 0 0;height:4px;background:linear-gradient(to right,var(--fill) 0 var(--done),var(--track) var(--done) 100%);border-radius:2px;transition:height .16s}
#sections button:focus-visible{outline-offset:-3px}
#sections button:hover:before,#dock.open #sections button[aria-current=true]:before,#dock:has(:focus-visible) #sections button[aria-current=true]:before{height:8px}
#jump-hint{display:none;position:absolute;bottom:80px;max-width:min(80%,520px);padding:7px 12px;border-radius:12px;color:#fff;background:#0e182bef;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;pointer-events:none}
#dock:is(.open,:has(:focus-visible)) #jump-hint:not(:empty){display:block}
#tray{position:absolute;bottom:19px;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:6px;max-width:calc(100% - 28px);padding:6px;background:#0e182bf5;box-shadow:0 8px 25px #00142f42;border-radius:24px;border:1px solid #97b5e144;opacity:0;transform:translateY(12px);pointer-events:none;transition:transform .19s ease-out}
#dock:is(.open,.pinned,:has(:focus-visible)) #tray{opacity:1;transform:translateY(0);pointer-events:auto}
#tray button{font-size:14px;min-height:40px;min-width:40px;padding:8px 14px;border-radius:18px;background:transparent}
#tray button:hover,#tray button[aria-pressed=true]{background:#324562}
#tray #pin{color:#8ef3e4;border-left:1px solid #94c6ec40}
#count{min-width:68px;text-align:center;font-variant-numeric:tabular-nums}
dialog{width:min(620px,85vw);max-height:76vh;color:inherit;background:#141e32;border:1px solid #394663;padding:20px;border-radius:20px}
#evidence-list{display:grid;gap:.55rem}#evidence-list button{text-align:left;white-space:normal;padding:.85em}#evidence-links[hidden]{display:none}dialog::backdrop{background:#05091ec4}dialog>button:first-child{float:right}
#query{width:72%;margin-bottom:16px}#results{max-height:55vh;overflow:auto;display:grid;gap:4px}
#layout-panel label{display:block;margin-block:16px}#layout-panel input{vertical-align:middle}#layout-panel select{background:var(--rail,#202b40);color:inherit;padding:8px 12px;border-radius:8px;border:1px solid #8190a8}#layout-panel summary{cursor:pointer}#layout-panel p{line-height:1.6}#results button{text-align:left;overflow-wrap:anywhere}#zoom{width:93vw;height:90vh;max-height:90vh}#pan{margin-top:12px;overflow:auto;height:calc(100% - 55px)}
#picture .diagram{cursor:default;height:100%}
#picture img.asu-media{display:block;width:100%;height:100%;object-fit:contain;max-width:none;max-height:none}
#picture{position:relative;isolation:isolate}.sheet .linked{outline:3px solid var(--accent);outline-offset:-3px}
.active button:active{transform:scale(.97)}
#fx{position:fixed;top:0;left:0;width:380px;height:380px;border-radius:50%;background:radial-gradient(circle,transparent 8%,#32d4ff62 20%,#995dff55 32%,#ff638a30 46%,transparent 68%);pointer-events:none;opacity:0;transition:opacity 210ms ease-out;z-index:10}
#fx i{position:absolute;top:50%;left:50%;height:5px;width:28px;background:linear-gradient(90deg,#64eeff,#d83cff);border-radius:8px}
#editbox select,#editbox textarea{font:inherit;border:1px solid #60758f;background:#0d1426;color:#f4f7ff;padding:10px;border-radius:10px}
#editbox label,#editbox select,#labels input,#source{margin:6px 0;max-width:100%;box-sizing:border-box}
#labels{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#labels input,#which,#source{width:100%}#source{font-family:monospace}#apply{background:#075fd5}#error{color:#ffb6b6}
body[data-brand]{--rail:#152636;--ui:#f1f6ff;--hot:#344861;--sweep:linear-gradient(90deg,var(--ui),var(--ui))}
body[data-brand="mono"]{--ui:#fff;--rail:#191917;--hot:#45443e}
body[data-brand="mono"] :is(#tray,#tray button,dialog,#results button,#query){border-radius:0}
body[data-brand="oxide"]{--ui:#ffa181;--rail:#192c31;--hot:#55403b}
body[data-brand="oxide"] :is(#tray,#tray button,dialog,#results button,#query){border-radius:4px}
body[data-brand="oxide"] #tray{border-bottom:2px solid var(--ui)}
body[data-brand="signature"]{--ui:#64e3d7;--rail:#112640;--hot:#21415b}
body[data-brand="hallym"]{--ui:#63e0da;--rail:#002755;--hot:#064682}
body[data-brand="spectrum"]{--ui:#7fe2ff;--rail:#171a3c;--hot:#333571;--sweep:linear-gradient(105deg,#1499ff,#9161ff,#59f1ee)}
body[data-brand="bloom"]{--ui:#ffcca9;--rail:#34152e;--hot:#67324b;--sweep:linear-gradient(105deg,#ff7865,#ff4798,#ffc253)}
body[data-brand] #dock{--fill:var(--ui);--track:color-mix(in srgb,var(--rail) 80%,white)}
body[data-brand] #sections button:before{box-shadow:0 0 0 1px var(--rail),0 0 0 2px #ffffff48}
body[data-brand] #tray,body[data-brand] #tray button,body[data-brand] #count,body[data-brand] #jump-hint,body[data-brand] :is(dialog,#query,#results button){color:#fff}
body[data-brand] #tray,body[data-brand] #tray button{font-size:15px;font-weight:600;line-height:1.3}
body[data-brand] #tray{box-shadow:0 5px 18px #0004,0 0 0 1px #ffffff36}
body[data-brand] #tray button:disabled{opacity:1;color:#c6ced8;cursor:default;background:transparent}
body[data-brand] #query::placeholder{color:#c6ced8;opacity:1}
body[data-brand] #count{font-weight:700}
body[data-brand] #sections button:before{bottom:1px}
body[data-brand] #sections button[aria-current=true]:after{content:"";position:absolute;bottom:1px;left:clamp(0px,calc(var(--done) - 5px),100% - 7px);width:7px;height:7px;border-radius:50%;background:var(--ui);box-shadow:0 0 0 1px var(--rail)}
body[data-brand] :is(#tray,#jump-hint,dialog){background-color:var(--rail)}
body[data-brand] #tray #pin{color:var(--ui)}
body[data-brand] :is(#tray,#results) button:is(:hover,:focus-visible,[aria-pressed=true]){background-color:var(--hot)}
body[data-brand="hallym"] :is(#tray,#tray button,dialog,#results button,#query){border-radius:2px}
body[data-brand="hallym"] #tray{border-bottom:2px solid var(--ui)}
body:is([data-brand="bloom"],[data-brand="spectrum"]) :is(#tray,dialog){border-radius:28px}
body.active #tray button:is(:hover,:focus-visible),body.active #results button:is(:hover,:focus-visible){border-radius:18px;box-shadow:inset 0 -3px var(--ui),0 2px 18px color-mix(in srgb,var(--ui) 32%,transparent)}
body.active #tray button,body.active #results button{transition:box-shadow .19s,border-radius .23s,background-color .16s}
body.active #sections button[aria-current=true]:before{background:var(--sweep) left/var(--done,100%) 100% no-repeat,var(--track)}
body.active .bar:is(:hover,.linked) i{background:var(--sweep)}
body.active #index[open]{animation:asu-menu .28s ease-out}
@keyframes asu-menu{from{opacity:.35;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
@media(max-width:760px){#dock #jump-hint{display:none}}
@media(prefers-reduced-motion:reduce){#tray,#sections button:before{transition:none}}
@media(max-width:600px){#tray{gap:1px;border-radius:15px}#tray button{padding:9px;font-size:13px}button{font-size:13px;padding:9px}#keys{display:none}}
${hiddenRails}${reactionStyle}${routeStyle}${atlasSkin}
${offer ? `#proposal-count{position:fixed;z-index:4;top:14px;right:16px;opacity:0;pointer-events:none;background:var(--rail,#14243b);color:var(--ui,#8ef3e4);border:1px solid currentColor;font-size:14px}
#proposal-count:focus-visible{opacity:1;pointer-events:auto}
@media(hover:hover){#stage:hover+#proposal-count,#proposal-count:hover{opacity:1;pointer-events:auto}}
html[data-preview] #proposal-count,body:has(dialog[open]) #proposal-count{display:none}
@media print{#proposal-count,#layout-panel{display:none!important}}
#figure-choices fieldset{margin:0 0 14px;min-inline-size:0;border:1px solid #7191bb80;border-radius:12px}
#figure-choices legend{padding:0 6px;color:var(--ui,#8ef3e4)}
#figure-choices fieldset label{display:flex;align-items:baseline;gap:8px;line-height:1.45;margin:4px 0;padding:8px;cursor:pointer;border-radius:9px;overflow-wrap:anywhere}
#figure-choices label:has(:checked){background:var(--hot,#233b60)}
#figure-choices input{accent-color:var(--ui,#8ef3e4);flex-shrink:0}
#figure-choices small{display:block;margin-top:4px;color:#c3d1e5}
#layout-panel:has(#figure-options:not([hidden]))>p:last-child{position:sticky;bottom:-20px;background:inherit;margin-bottom:0;padding-block:12px}
#apply-layout{background:#075fd5}` : ""}
${entries ? directStyle : ""}${lensCss}${reactiveCss}${toneCss}</style>${state.tone?.other ? '<style id="tone-plate">' + state.tone.other() + "</style>" : ""}</head><body${live ? ' data-generation="' + generation + '"' : ""}>${entries ? directMarkup(actions, bases) : ""}
<main id="stage" tabindex="-1"${reduce ? ' data-reduce-motion="true"' : ""}>${pages.map((p, i) => `<div class="slide" data-title="${escape(p.title)}" ${i ? "hidden" : ""}>${p.html}</div>`).join("")}</main>
${offer ? '<button id="proposal-count" aria-haspopup="dialog" aria-controls="layout-panel" hidden></button>' : ""}
<nav id="dock" aria-label="Presentation"><div id="sections" aria-label="Sections"></div><div id="jump-hint" aria-hidden="true"></div><div id="tray"><button id="prev" aria-label="Previous">←</button><span id="count" aria-live="polite"></span><button id="next" aria-label="Next">→</button><button id="tone" aria-keyshortcuts="D" type="button">명암</button><button id="tone-auto" type="button" title="테마의 자동 명암으로 복원">자동</button><button id="find">Search</button><button id="evidence-links" aria-haspopup="dialog" hidden></button><button id="read" title="읽기 / 발표">Read</button>${composition ? '<button id="compose-layout" title="이렇게 배치한 이유">구성</button>' : ""}<button id="fit" title="너비 / 화면 맞춤">Width</button>${editor ? '<button id="edit">도식 편집</button>' : ""}<button id="fs" aria-label="Fullscreen">⛶</button><button id="replay" title="이 장의 동작 다시 재생" aria-label="동작 다시 재생">↻</button><button id="keys" aria-label="Keyboard shortcuts">?</button><button id="pin" aria-pressed="false">고정</button></div></nav>
${editor}${composition}<dialog id="evidence-dialog" aria-label="원문과 연결된 장"><button id="evidence-close" aria-label="닫기">×</button><h2>원문과 연결된 장</h2><div id="evidence-list"></div></dialog><dialog id="index" aria-label="Search"><button aria-label="Close">×</button><input id="query" aria-label="Search slides" autocomplete="off" placeholder="제목, 본문, 페이지 번호"><div id="results"></div></dialog>
<dialog id="zoom" aria-label="Zoom"><button aria-label="Close">×</button><button id="minus">−</button> <button id="plus">+</button><div id="pan"><div id="picture"></div></div></dialog>
<dialog id="help" aria-label="Keyboard shortcuts"><button aria-label="Close">×</button><h2>키보드</h2><p>라이트 / 다크 전환&emsp;D&emsp;·&emsp;자동 버튼으로 초기화</p><p>원표·근거 확대 · 잠시 가리키거나 길게 누르기 · Tab 후 Enter · 방향키 이동 · Esc 닫기</p><p>흐름도에 초점을 두고 ↑ ↓ 노드 탐색 · Enter 확대 · 확대 후 노드를 누르면 고정</p><p>다음 장&emsp;→ ↓ N PageDown Space</p><p>이전 장&emsp;← ↑ P PageUp Shift + Space</p><p>처음과 끝&emsp;Home / End</p><p>검색&emsp;/&emsp;&emsp;전체 화면&emsp;F&emsp;&emsp;닫기&emsp;Esc</p></dialog><div aria-hidden="true" id="fx"></div>
<script>${live ? 'window.frameElement?.dispatchEvent(new Event("achmage-prepare-stage"));' : ""}${entries ? directScript() : ""}(${installPlayer.toString()})(document,${settings},(${motionEngine.toString()})(),(${stageMotion.toString()}),(${installInteractions.toString()}),(${installRoutes.toString()}),(${installAtlas.toString()}),(${makeElement.toString()}),(${installTone.toString()}),${JSON.stringify(state.tone?.mode ?? "auto")}${offer ? ",(" + installChoices.toString() + ")(document," + makeElement.toString() + ")" : ""});(${evidenceLens.toString()})(document,(${makeElement.toString()}));</script></body></html>`;
}
