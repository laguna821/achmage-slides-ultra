import { editedReview } from "../../studies/reading/review";
import { makeElement, measurementDocument } from "./dom";
import { measureOccupancy } from "../v4/measurement";
import type { Page } from "./layout";
import { safeAdjustment, surface, type Adjustment, type Adjustments } from "./directRuntime";
export * from "./directRuntime";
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
    const doc = measurementDocument(frame);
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
      if (!state.accepts(patch, !p.plan || p.key === p.legacyKey)) {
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
      state.finalize();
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
