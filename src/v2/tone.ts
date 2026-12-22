export type DeckTone = "auto" | "light" | "dark";
export const toneCss = `
.sheet:is(.mono,.oxide).light .folio{color:var(--ink)}
.sheet[data-backdrop] .folio{background:color-mix(in srgb,var(--paper) 87%,transparent);box-shadow:0 0 0 4px color-mix(in srgb,var(--paper) 87%,transparent)}
#tray #tone,#tray #tone-auto{white-space:nowrap;touch-action:manipulation}
#tray #tone{min-width:6.3em}
#tray #tone-auto[aria-pressed=true]{box-shadow:inset 0 0 0 1px currentColor}
@media(max-width:600px),(pointer:coarse){
 #dock #tray #tone,#dock #tray #tone-auto{min-height:44px}
 #dock #tray{gap:2px;max-width:calc(100vw - 12px);padding:4px}
 #dock #tray button{padding:9px 10px;font-size:14px}
 #dock #tray #tone{min-width:5.6em}
}
@media(max-width:600px),(pointer:coarse){
 #dock:not(.open):not(.pinned):not(:has(:focus-visible)) #tray{opacity:1;pointer-events:none;transform:none;bottom:18px;padding:0}
 #dock:not(.open):not(.pinned):not(:has(:focus-visible)) #tray>:not(#tone){display:none}
 #dock:not(.open):not(.pinned):not(:has(:focus-visible)) #tray #tone{pointer-events:auto}
 #dock.side-tone:not(.open):not(.pinned):not(:has(:focus-visible)) #tray{right:max(8px,env(safe-area-inset-right))}
}
`;
export interface ToneSpec {
  mode: DeckTone;
  // Defer the other image until a player or a video actually needs it.
  other?: () => string;
}

// This function runs in both the preview frame and the self-contained export.
export function installTone(
  doc: Document,
  start: DeckTone,
  current: () => HTMLElement,
  pages: () => HTMLElement[],
  reading: () => boolean,
  motion: () => boolean,
) {
  const toggle = doc.getElementById("tone")!;
  const reset = doc.getElementById("tone-auto")!;
  const original = new WeakMap<HTMLElement, boolean>();
  let mode = start;
  let effects: Animation[] = [];
  let override = false;
  let prepared: HTMLImageElement | undefined;
  const cancel = () => {
    for (const a of effects) a.cancel();
    effects = [];
  };
  const update = (sheet: HTMLElement) => {
    let natural = original.get(sheet);
    if (natural === undefined) {
      natural = sheet.dataset.natural
        ? sheet.dataset.natural === "dark"
        : sheet.classList.contains("dark");
      original.set(sheet, natural);
    }
    const dark = mode === "auto" ? natural : mode === "dark";
    if (sheet.classList.contains("dark") === dark) return;
    sheet.classList.toggle("dark", dark);
    sheet.classList.toggle("light", !dark);
  };
  function label() {
    const dark = current().classList.contains("dark");
    const name = dark ? "다크" : "라이트";
    const next = dark ? "라이트" : "다크";
    const text = (dark ? "☾ " : "☀ ") + name;
    if (toggle.textContent !== text) {
      toggle.textContent = text;
      toggle.title = next + " 모드로 전환 (D)";
      toggle.setAttribute("aria-label", name + " 모드 · " + toggle.title);
      toggle.setAttribute("aria-pressed", String(dark));
    }
  }
  function sync(all = false) {
    if (override) {
      if (all || reading()) pages().forEach(update);
      else update(current());
    }
    label();
  }
  function select(next: DeckTone) {
    cancel();
    override = true;
    mode = next;
    const sheet = current();
    const wasDark = sheet.classList.contains("dark");
    doc.body.dataset.tone = mode;
    reset.setAttribute("aria-pressed", String(mode === "auto"));
    sync();
    if (wasDark === sheet.classList.contains("dark") || !motion()) return;
    const parts = sheet.querySelectorAll<HTMLElement>(
      ".scene-clip,.headline,.hero,.v4-sub,.v4-shot img,.v4-caption,.asu-bento-card,.tiles>.item,.pair>*,.chart,.diagram,.asu-callout,.lead,table,pre",
    );
    for (const part of Array.from(parts)) {
      // Never replace an in-flight entrance or move the editor's hit targets.
      if (part.closest("[data-motion-part],[hidden],[inert],.chosen,[contenteditable]") ||
          part.getAnimations().some((a) => a.playState === "running")) continue;
      const style = doc.defaultView!.getComputedStyle(part);
      const opacity = Number(style.opacity);
      if (!opacity || style.display === "none" || style.visibility !== "visible") continue;
      const scene = part.classList.contains("scene-clip");
      effects.push(part.animate(
        [{ opacity: opacity * (scene ? 0.32 : 0.87) }, { opacity }],
        { duration: 180, delay: Math.min(effects.length, 4) * 14, easing: "ease-out" },
      ));
      if (effects.length === 12) break;
    }
  }
  const flip = () => select(current().classList.contains("dark") ? "light" : "dark");
  toggle.onclick = flip;
  reset.onclick = () => select("auto");
  doc.body.dataset.tone = mode;
  reset.setAttribute("aria-pressed", String(mode === "auto"));
  doc.addEventListener("pagechange", cancel);
  window.addEventListener("beforeprint", () => sync(true));
  // Decode only this deck's companion plate after the first drawing opportunity.
  function prepare() {
    const rule = (doc.getElementById("tone-plate") as HTMLStyleElement | null)?.sheet?.cssRules[0] as CSSStyleRule | undefined;
    const url = rule?.style.getPropertyValue("--plate").trim().match(/^url\("?(data:image\/webp;base64,[A-Za-z0-9+/=]+|https:\/\/[^"()\s]+\/assets\/player\/v6-[a-f0-9]{64}\.webp)"?\)$/)?.[1];
    if (!url || doc.hidden) return;
    if (url.startsWith("https:") && new URL(url).origin!==doc.location?.origin) return;
    prepared = new Image();
    prepared.decoding = "async";
    prepared.src = url;
    void prepared.decode().catch(() => { prepared = undefined; });
  }
  function warm() {
    if (doc.hidden) return;
    doc.removeEventListener("visibilitychange", warm);
    if (typeof window.requestIdleCallback === "function")
      window.requestIdleCallback(prepare, { timeout: 1200 });
    else window.setTimeout(prepare, 100);
  }
  if (doc.hidden) doc.addEventListener("visibilitychange", warm);
  else window.requestAnimationFrame(warm);
  return { flip, sync, label, cancel };
}
