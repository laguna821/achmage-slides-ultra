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

// This function is serialized into standalone HTML. Keep it closed over no module state.
function installPlayer(
  doc: Document,
  group: number,
  frame: number,
  energy: boolean,
  reduce: boolean,
  hideControls: boolean,
  engine: ReturnType<typeof motionEngine>,
  mount: typeof stageMotion,
  reactions: typeof installInteractions,
  routes: typeof installRoutes,
  atlas: typeof installAtlas,
) {
  const el = (id: string) => doc.getElementById(id)!;
  const slides = Array.from(doc.querySelectorAll<HTMLElement>(".sheet"));
  const cards = slides.map((s) => s.parentElement!);
  doc.body.dataset.brand =
    ["hallym", "spectrum", "bloom"].find((key) =>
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
    if (e.pointerType !== "touch") controls(true);
  });
  dock.addEventListener("pointerleave", fold);
  dock.addEventListener("focusin", () => controls(true));
  dock.addEventListener("focusout", fold);
  dock.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType !== "touch") return;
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
  const names = cards.map((c) => c.dataset.title ?? "");
  const searchText = () =>
    slides.map((s, i) =>
      (names[i] + " " + s.querySelector(".area")!.textContent)
        .normalize()
        .toLowerCase(),
    );
  const sections = slides
    .map((s, i) => ({ i, g: Number(s.dataset.section) }))
    .filter(({ g, i }) => !i || g !== Number(slides[i - 1].dataset.section));
  const start = sections.find((it) => it.g === group)?.i ?? 0;
  let current = Math.min(
    start + frame,
    (sections.find((it) => it.i > start)?.i ?? slides.length) - 1,
  );
  let reading = false,
    fullWidth = false;
  const sectionButtons = sections.map(({ i }) => {
    const btn = doc.createElement("button");
    btn.title = names[i] || String(i + 1);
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
  Object.defineProperties(window, {
    achmageGroupIndex: { get: () => Number(slides[current].dataset.section) },
    achmageFrameIndex: {
      get: () =>
        current -
        slides.findIndex(
          (s) => s.dataset.section === slides[current].dataset.section,
        ),
    },
  });
  function size() {
    const w = stage.clientWidth,
      h = stage.clientHeight;
    const scale =
      reading || fullWidth ? w / 1920 : Math.min(w / 1920, h / 1080);
    stage.style.setProperty("--scale", String(scale));
    stage.style.setProperty("--w", 1920 * scale + "px");
    stage.style.setProperty("--h", 1080 * scale + "px");
  }
  function status() {
    if (entries.length) {
      const live = slides[current].querySelector<HTMLElement>("[data-figure]");
      el("edit").textContent = live ? "도식 편집" : "도식 목록";
    }
    el("count").textContent = current + 1 + " / " + slides.length;
    (el("prev") as HTMLButtonElement).disabled = !current;
    (el("next") as HTMLButtonElement).disabled = current === slides.length - 1;
    sectionButtons.forEach((b, i) => {
      const length = (sections[i + 1]?.i ?? slides.length) - sections[i].i;
      b.style.flexGrow = String(length);
      b.style.setProperty(
        "--done",
        Math.max(
          0,
          Math.min(100, ((current + 1 - sections[i].i) * 100) / length),
        ) + "%",
      );
      b.classList.toggle("past", sections[i].i <= current);
      b.setAttribute(
        "aria-current",
        String(
          sections[i].i <= current &&
            (sections[i + 1]?.i ?? slides.length) > current,
        ),
      );
    });
  }
  const canAnimate = () => !reduce && !prefersReduced && !doc.hidden;
  const entrance = mount(doc, engine, () => canAnimate() && !reading);
  const stopEntry = entrance.stop;
  atlas(doc, stopEntry, entries);
  const graph = routes(doc, stopEntry);
  const resetParts = reactions(doc, canAnimate, stopEntry);
  const resetReactions = () => {
    graph.clear();
    resetParts();
  };
  el("replay").onclick = () => {
    resetReactions();
    entrance.start(slides[current]);
  };
  function go(to: number, play = true) {
    stopEntry();
    doc.dispatchEvent(new Event("pagechange"));
    current = Math.max(0, Math.min(slides.length - 1, to));
    cards.forEach((c, i) => {
      c.hidden = !reading && i !== current;
      c.inert = c.hidden;
    });
    size();
    status();
    if (reading) stage.scrollTop = cards[current].offsetTop;
    else stage.scrollTop = 0;
    (el("replay") as HTMLButtonElement).disabled =
      reading || reduce || prefersReduced;
    if (play) entrance.start(slides[current]);
  }
  el("prev").onclick = () => go(current - 1);
  el("next").onclick = () => go(current + 1);
  el("read").onclick = () => {
    reading = !reading;
    stage.classList.toggle("reading", reading);
    el("read").textContent = reading ? "Present" : "Read";
    go(current, false);
  };
  el("fit").onclick = () => {
    fullWidth = !fullWidth;
    reading = false;
    stage.classList.remove("reading");
    el("fit").textContent = fullWidth ? "Fit" : "Width";
    el("read").textContent = "Read";
    go(current, false);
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
      const btn = doc.createElement("button");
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
    const density = el("density") as HTMLSelectElement;
    const alternate = el("alternative") as HTMLInputElement;
    const pin = el("lock-group") as HTMLInputElement;
    const hideAuto = el("hide-auto") as HTMLInputElement;
    const meta = JSON.parse(el("decisions").textContent || "{}") as {
      plans: (import("../v3/planner").LayoutPlan | undefined)[];
      prefs: Record<string, import("../v3/semantic").Preference>;
      held: string[];
    };
    el("compose-layout").onclick = () => {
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
      reason.textContent = [
        d.rule + " · " + label[d.density],
        d.grammar + " · 실측 " + d.height + " / " + d.capacity + " px",
        d.considered
          ? "목록 후보 " + d.considered + "개 중 " + d.measured + "개 실측"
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
      const plan = meta.plans[current];
      if (!plan || plan.locked || plan.provisional) return;
      parent.postMessage(
        {
          __achmage: "layout",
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
              },
        },
        "*",
      );
      dialog.close();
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
  if (entries.length) {
    const editor = el("editbox") as HTMLDialogElement;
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
            const o = doc.createElement("option");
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
          const field = doc.createElement("label");
          field.textContent = h + " ";
          const input = doc.createElement("select");
          set(input, Object.entries(vis.roleNames), vis.defaults[j]);
          field.append(input);
          root.append(field);
        }
      }
      labels.replaceChildren();
      for (const [i, value] of entry.current.labels.entries()) {
        const field = doc.createElement("input");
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
    entries.forEach((entry, i) => {
      const option = doc.createElement("option");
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
    function edit(key?: string) {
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
      parent.postMessage(
        { __achmage: "figure", key: entries[Number(select.value)].key, patch },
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
  stage.onclick = (e) => {
    const pic = (e.target as Element).closest(".diagram");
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
    if (k === "Escape" && hideControls) {
      if (dock.contains(doc.activeElement))
        (doc.activeElement as HTMLElement).blur();
      controls(false);
    }
    const mod = e.ctrlKey || e.metaKey || e.altKey;
    if ((e.ctrlKey || e.metaKey) && k === "f") {
      e.preventDefault();
      el("find").click();
      return;
    }
    if (t.closest?.(".diagram") && (k === " " || k === "Enter")) {
      e.preventDefault();
      enlarge(t.closest(".diagram")!);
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
            keyCode: e.keyCode,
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
    downY = 0;
  stage.addEventListener("pointerdown", (e) => {
    downX = e.clientX;
    downY = e.clientY;
  });
  stage.addEventListener("pointerup", (e) => {
    if (
      !reading &&
      e.pointerType === "touch" &&
      Math.abs(e.clientX - downX) > 64 &&
      Math.abs(e.clientY - downY) < 48
    )
      go(current + (e.clientX < downX ? 1 : -1));
  });
  const fx = el("fx");
  let timer = 0;
  function clear() {
    stopEntry();
    fx.style.removeProperty("opacity");
    resetReactions();
    for (const a of fx.getAnimations({ subtree: true })) a.cancel();
  }
  function setMotion() {
    doc.body.classList.toggle("active", moving());
    doc.body.classList.toggle("reactive", canAnimate());
    (el("replay") as HTMLButtonElement).disabled =
      reading || reduce || prefersReduced;
    if (!canAnimate()) clear();
  }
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
    if (!moving() || reading || !(e.target as Element).closest?.(".sheet"))
      return;
    fx.style.transform =
      "translate3d(" + (e.clientX - 190) + "px," + (e.clientY - 190) + "px,0)";
    fx.style.opacity = e.buttons ? ".47" : ".22";
    window.clearTimeout(timer);
    timer = window.setTimeout(() => {
      fx.style.removeProperty("opacity");
    }, 220);
    if (
      e.type === "pointerdown" &&
      (e.target as Element).closest(".hero,.scene,.veil")
    ) {
      for (let i = 0; i < 9; i++) {
        const ray = doc.createElement("i");
        fx.appendChild(ray);
        const a = ray.animate(
          [
            {
              transform: "rotate(" + 40 * i + "deg) translateX(20px)",
              opacity: 1,
            },
            {
              transform: "rotate(" + 40 * i + "deg) translateX(155px)",
              opacity: 0,
            },
          ],
          { duration: 450, easing: "ease-out" },
        );
        a.onfinish = a.oncancel = () => ray.remove();
      }
    }
  }
  doc.addEventListener("pointermove", pulse);
  doc.addEventListener("pointerdown", pulse);
  new ResizeObserver(size).observe(stage);
  go(current);
}
export function player(
  pages: Page[],
  css: string,
  group: number,
  frame: number,
  energy: boolean,
  reduce: boolean,
  entries?: EditorEntry[],
  actions: Adjustments = {},
  bases: Record<string, string> = {},
  hideControls = true,
  controls?: {
    prefs: Record<string, import("../v3/semantic").Preference>;
    held: string[];
  },
): string {
  const composition = controls
    ? `<div id="decisions" hidden>${escape(JSON.stringify({ ...controls, plans: pages.map((p) => p.plan) }))}</div>
  <dialog id="layout-panel" aria-label="슬라이드 구성"><button id="close-layout" aria-label="닫기">×</button>
  <h2>슬라이드 구성</h2>
  <p id="why-layout" style="white-space:pre-line"></p>
  <label>이 섹션의 정보량 <select id="density"><option value="">전체 설정 따르기</option><option value="adaptive">혼합형</option><option value="dense">고밀도형</option><option value="sparse">저밀도형</option></select></label>
  <label><input type="checkbox" id="alternative"> 대체 배치 사용</label>
  <label><input type="checkbox" id="lock-group"> 지금 선택한 구성 고정</label>
  <label><input type="checkbox" id="hide-auto"> 자동 도식과 차트 숨기기</label>
  <details><summary>편집 복구</summary><p id="held-info"></p></details>
  <p><button id="apply-layout">적용</button> <button id="clear-layout">섹션 초기화</button></p></dialog>`
    : "";
  const editor = entries?.length
    ? `<div hidden id="editor-data">${escape(JSON.stringify(entries))}</div><dialog id="editbox" aria-label="도식 편집">
<button id="close-editor" aria-label="닫기">×</button><h2>도식 편집</h2>
<p>이 노트의 그림에만 적용됩니다. 마크다운 원문은 그대로 둡니다.</p>
<select id="which" aria-label="그림 선택"></select><label id="orient">방향 <select id="direction"><option value="LR">가로</option><option value="TD">세로</option></select></label>
<div id="visual-editor" hidden><label>차트 <select id="vkind"></select></label><label>강조 <select id="vfocus"></select></label><details><summary>열 역할</summary><div id="vfields"></div></details><label><input type="checkbox" id="unlink"> 저장된 연결 해제</label></div><div id="labels"></div>
<label><input type="checkbox" id="hide-chart"> 이 도식 숨기기</label>
<div id="custom-code"><label><input type="checkbox" id="manual"> Mermaid 코드로 직접 편집</label>
<textarea id="source" rows="8" aria-label="Mermaid" spellcheck="false"></textarea></div>
<p role="alert" id="error"></p><button id="apply">적용</button> <button id="reset">이 도식 초기화</button></dialog>`
    : "";
  const settings = [group, frame, energy, reduce, hideControls]
    .map((v) => JSON.stringify(v))
    .join(",");
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; img-src data:; font-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'">
<title>${escape(pages[0]?.title || "Slides")}</title><style>${css}
body{margin:0;background:#0c1220;color:#f4f7ff;display:grid;height:100dvh;grid-template-rows:minmax(0,1fr) auto;overflow:hidden;font:15px 'Pretendard Variable',sans-serif}
#stage{position:relative;overflow:auto;outline:none}
.slide{position:relative;margin:auto;width:var(--w);height:var(--h);overflow:hidden}
.entry-fx{position:absolute;inset:0;pointer-events:none;z-index:2;width:100%;height:100%}
body[data-brand="bloom"] #fx{background:radial-gradient(circle,transparent 7%,#ffbf5770 20%,#ff579a59 34%,#a35bff2b 50%,transparent 69%)}
body[data-brand="bloom"] #fx i{background:linear-gradient(90deg,#ffbf56,#ff3581)}
@media print{.entry-fx,#fx{display:none!important}}
@media(prefers-reduced-motion:reduce){.entry-fx,#fx{display:none!important}}
.slide>.sheet{transform-origin:0 0;transform:scale(var(--scale))}
#stage:not(.reading){display:flex;align-items:safe center}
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
#tray{position:absolute;bottom:19px;display:flex;align-items:center;justify-content:center;flex-wrap:wrap;gap:5px;max-width:calc(100% - 28px);padding:6px;background:#0e182bf5;box-shadow:0 8px 25px #00142f42;border-radius:20px;border:1px solid #97b5e144;opacity:0;transform:translateY(12px);pointer-events:none;transition:opacity .18s,transform .22s ease-out}
#dock:is(.open,.pinned,:has(:focus-visible)) #tray{opacity:1;transform:translateY(0);pointer-events:auto}
#tray button{font-size:14px;padding:9px 12px;background:transparent}
#tray button:hover,#tray button[aria-pressed=true]{background:#324562}
#tray #pin{color:#8ef3e4;border-left:1px solid #94c6ec40}
#count{min-width:68px;text-align:center;font-variant-numeric:tabular-nums}
dialog{width:min(620px,85vw);max-height:76vh;color:inherit;background:#141e32;border:1px solid #394663;padding:20px;border-radius:20px}
dialog::backdrop{background:#05091ec4}dialog>button:first-child{float:right}
#query{width:72%;margin-bottom:16px}#results{max-height:55vh;overflow:auto;display:grid;gap:4px}
#layout-panel label{display:block;margin-block:16px}#layout-panel input{vertical-align:middle}#layout-panel select{background:var(--rail,#202b40);color:inherit;padding:8px 12px;border-radius:8px;border:1px solid #8190a8}#layout-panel summary{cursor:pointer}#layout-panel p{line-height:1.6}#results button{text-align:left;overflow-wrap:anywhere}#zoom{width:93vw;height:90vh;max-height:90vh}#pan{margin-top:12px;overflow:auto;height:calc(100% - 55px)}
#picture .diagram{cursor:default;height:100%}
#picture{position:relative;isolation:isolate}.sheet .linked{outline:3px solid var(--accent);outline-offset:-3px}
.active button:active{transform:scale(.94)}
#fx{position:fixed;top:0;left:0;width:380px;height:380px;border-radius:50%;background:radial-gradient(circle,transparent 8%,#32d4ff62 20%,#995dff55 32%,#ff638a30 46%,transparent 68%);pointer-events:none;opacity:0;transition:opacity .36s;z-index:10}
#fx i{position:absolute;top:50%;left:50%;height:5px;width:28px;background:linear-gradient(90deg,#64eeff,#d83cff);border-radius:8px}
#editbox select,#editbox textarea{font:inherit;border:1px solid #60758f;background:#0d1426;color:#f4f7ff;padding:10px;border-radius:10px}
#editbox label,#editbox select,#labels input,#source{margin:6px 0;max-width:100%;box-sizing:border-box}
#labels{display:grid;grid-template-columns:1fr 1fr;gap:8px}
#labels input,#which,#source{width:100%}#source{font-family:monospace}#apply{background:#075fd5}#error{color:#ffb6b6}
body[data-brand="signature"]{--ui:#64e3d7;--rail:#112640;--hot:#21415b}
body[data-brand="hallym"]{--ui:#63e0da;--rail:#002755;--hot:#064682}
body[data-brand="spectrum"]{--ui:#7fe2ff;--rail:#171a3c;--hot:#333571;--sweep:linear-gradient(105deg,#1499ff,#9161ff,#59f1ee)}
body[data-brand="bloom"]{--ui:#ffcca9;--rail:#34152e;--hot:#67324b;--sweep:linear-gradient(105deg,#ff7865,#ff4798,#ffc253)}
body[data-brand] #dock{--fill:var(--ui)}
body[data-brand] :is(#tray,#jump-hint,dialog){background-color:var(--rail)}
body[data-brand] #tray #pin{color:var(--ui)}
body[data-brand] :is(#tray,#results) button:is(:hover,:focus-visible,[aria-pressed=true]){background-color:var(--hot)}
body[data-brand="hallym"] :is(#tray,#tray button,dialog,#results button,#query){border-radius:5px}
body[data-brand="hallym"] #tray{border-bottom:2px solid var(--ui)}
body:is([data-brand="bloom"],[data-brand="spectrum"]) :is(#tray,dialog){border-radius:30px}
body.active #tray button:is(:hover,:focus-visible),body.active #results button:is(:hover,:focus-visible){border-radius:13px 23px 9px 20px;box-shadow:inset 0 -3px var(--ui),0 2px 18px color-mix(in srgb,var(--ui) 32%,transparent)}
body.active #tray button,body.active #results button{transition:box-shadow .19s,border-radius .23s,background-color .16s}
body.active #sections button[aria-current=true]:before{background:var(--sweep) left/var(--done,100%) 100% no-repeat,var(--track)}
body.active .bar:is(:hover,.linked) i{background:var(--sweep)}
body.active #index[open]{animation:asu-menu .28s ease-out}
@keyframes asu-menu{from{opacity:.35;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}
@media(max-width:760px){#dock #jump-hint{display:none}}
@media(prefers-reduced-motion:reduce){#tray,#sections button:before{transition:none}}
@media(max-width:600px){#tray{gap:1px;border-radius:15px}#tray button{padding:9px;font-size:13px}button{font-size:13px;padding:9px}#keys{display:none}}
${hiddenRails}${reactionStyle}${routeStyle}${atlasSkin}
${entries ? directStyle : ""}</style></head><body>${entries ? directMarkup(actions, bases) : ""}
<main id="stage" tabindex="-1">${pages.map((p, i) => `<div class="slide" data-title="${escape(p.title)}" ${i ? "hidden" : ""}>${p.html}</div>`).join("")}</main>
<nav id="dock" aria-label="Presentation"><div id="sections" aria-label="Sections"></div><div id="jump-hint" aria-hidden="true"></div><div id="tray"><button id="prev" aria-label="Previous">←</button><span id="count" aria-live="polite"></span><button id="next" aria-label="Next">→</button><button id="find">Search</button><button id="read" title="읽기 / 발표">Read</button>${composition ? '<button id="compose-layout" title="이렇게 배치한 이유">구성</button>' : ""}<button id="fit" title="너비 / 화면 맞춤">Width</button>${editor ? '<button id="edit">도식 편집</button>' : ""}<button id="fs" aria-label="Fullscreen">⛶</button><button id="replay" title="이 장의 동작 다시 재생" aria-label="동작 다시 재생">↻</button><button id="keys" aria-label="Keyboard shortcuts">?</button><button id="pin" aria-pressed="false">고정</button></div></nav>
${editor}${composition}<dialog id="index" aria-label="Search"><button aria-label="Close">×</button><input id="query" aria-label="Search slides" autocomplete="off" placeholder="제목, 본문, 페이지 번호"><div id="results"></div></dialog>
<dialog id="zoom" aria-label="Zoom"><button aria-label="Close">×</button><button id="minus">−</button> <button id="plus">+</button><div id="pan"><div id="picture"></div></div></dialog>
<dialog id="help" aria-label="Keyboard shortcuts"><button aria-label="Close">×</button><h2>키보드</h2><p>흐름도에 초점을 두고 ↑ ↓ 노드 탐색 · Enter 확대 · 확대 후 노드를 누르면 고정</p><p>다음 장&emsp;→ ↓ N PageDown Space</p><p>이전 장&emsp;← ↑ P PageUp Shift + Space</p><p>처음과 끝&emsp;Home / End</p><p>검색&emsp;/&emsp;&emsp;전체 화면&emsp;F&emsp;&emsp;닫기&emsp;Esc</p></dialog><div aria-hidden="true" id="fx"></div>
<script>(${installPlayer.toString()})(document,${settings},(${motionEngine.toString()})(),(${stageMotion.toString()}),(${installInteractions.toString()}),(${installRoutes.toString()}),(${installAtlas.toString()}));${entries ? directScript() : ""}</script></body></html>`;
}
