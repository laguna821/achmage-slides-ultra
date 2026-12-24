import { normalizeSankey, bindPele } from "../v3/peleMarks";
import { parse, render } from "pele";
import { bindRoutes } from "../v3/routes";
export interface Picture {
  html: string;
  /** Can this figure share a smaller surface without undersizing its labels? */
  readable: boolean;
  /** View box scaled to a readable 16px at the least legible label. */
  minimum: {width:number; height:number};
}
export function diagrams(
  source: string,
  id: string,
  font: string,
  size: number,
  width: number,
  height: number,
): Picture[] {
  // Set time explicitly. A diagram with relative dates must not shift at midnight.
  const px = Math.max(18, Math.round(size * 0.85));
  const normalized = normalizeSankey(source);
  const model = parse(normalized.source, { limit: 100000, maxEdges: 900 });
  const result = render(model, {
    idPrefix: id + "-",
    fontFamily: font,
    fontSize: px,
    padding: 20,
    now: 0,
    links: false,
    images: false,
    autoDirection: false,
    responsive: false,
    limit: 100000,
    maxEdges: 900,
    outputLimit: 3000000,
  });
  const root = new DOMParser().parseFromString(
    result.svg,
    "image/svg+xml",
  ).documentElement;
  if (
    root.localName !== "svg" ||
    root.querySelector(
      "script,style,foreignObject,iframe,image,a,animate,animateTransform,set",
    )
  )
    return [];
  for (const el of [root, ...Array.from(root.querySelectorAll("*"))]) {
    for (const attr of Array.from(el.attributes)) {
      if (
        /^on/i.test(attr.name) ||
        (/href/i.test(attr.name) && !attr.value.startsWith("#")) ||
        /@import|url\((?!#)|javascript:/i.test(attr.value)
      )
        return [];
    }
  }
  bindRoutes(root, model);
  bindPele(root, model, normalized.labels);
  const [x, y, w, h] = (root.getAttribute("viewBox") ?? "")
    .split(/[ ,]+/)
    .map(Number);
  if (![x, y, w, h].every(Number.isFinite) || w <= 0 || h <= 0) return [];
  root.removeAttribute("width");
  root.removeAttribute("height");
  const target = Math.max(18, size * 0.72);
  const scale = Math.min(width / w, height / h);
  const sizes = Array.from(root.querySelectorAll("text"))
    .map((t) => Number.parseFloat(t.getAttribute("font-size") ?? ""))
    .filter((n) => n > 0);
  const minSize = Math.min(px, ...sizes);
  // Small labels can disqualify a compact placement, never add pages.
  // data-detail="0" identifies the intact figure for routes and animation.
  return [{
    html:
      '<figure class="diagram" tabindex="0" role="button" aria-label="Zoom diagram" data-detail="0" style="height:' +
      height + 'px">' + new XMLSerializer().serializeToString(root) + "</figure>",
    readable: scale * minSize >= target,
    minimum: { width: 16 * w / minSize, height: 16 * h / minSize },
  }];
}
