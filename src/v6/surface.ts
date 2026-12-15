import { containedSize } from "../v4/media";

type Ink = Pick<DOMRect, "left" | "right" | "top" | "bottom">;

// Sweep the actual rendered lines. Nested markup, annotations and negative
// leading can overlap. Summing their rectangles would count those pixels twice.
function unionArea(rects: Ink[]) {
  const events = rects.flatMap((r) => [
    { y: r.top, add: true, r }, { y: r.bottom, add: false, r },
  ]).sort((a, b) => a.y - b.y);
  const active = new Set<Ink>();
  let area = 0, last = 0;
  for (const { y, add, r } of events) {
    if (y > last && active.size) {
      let edge = -Infinity;
      for (const a of Array.from(active).sort((a, b) => a.left - b.left)) {
        area += Math.max(0, a.right - Math.max(a.left, edge)) * (y - last);
        edge = Math.max(edge, a.right);
      }
    }
    if (add) active.add(r);
    else active.delete(r);
    last = y;
  }
  return area;
}

const round = (n: number) => Math.round(n * 10000) / 10000;

function clip(r: Ink, bounds: Ink) {
  const left = Math.max(bounds.left, r.left), top = Math.max(bounds.top, r.top);
  const right = Math.min(bounds.right, r.right), bottom = Math.min(bounds.bottom, r.bottom);
  return right > left && bottom > top ? { left, top, right, bottom } : undefined;
}

// The longest uninterrupted empty band on each axis is a lower bound on
// avoidable space. A narrow gap between neighbouring lines is cheap.
function blankRun(boxes: Ink[], track: Ink, axis: "left" | "top") {
  const end = axis === "left" ? "right" : "bottom";
  let edge = track[axis], gap = 0;
  boxes.sort((a, b) => a[axis] - b[axis]);
  for (const box of boxes) {
    gap = Math.max(gap, box[axis] - edge);
    edge = Math.max(edge, box[end]);
  }
  return Math.max(gap, track[end] - edge) / (track[end] - track[axis]);
}

/** No strings, image data or glyph positions leave the measurement plane.
 * Backgrounds, empty panels and the padding around images are excluded. */
export function measureSurface(area: HTMLElement, readSources = false) {
  const doc = area.ownerDocument, root = area.getBoundingClientRect();
  const total = Math.max(1, root.width * root.height);
  const text: Ink[] = [], media: Ink[] = [];
  const sources = new Map<number, Ink[]>();
  function include(out: Ink[], r: Ink, owner?: Element) {
    const box = clip(r, root);
    if (!box) return;
    out.push(box);
    if (!readSources) return;
    const index = owner?.closest<HTMLElement>("[data-read-index]")?.dataset.readIndex;
    if (index === undefined) return;
    const key = Number(index);
    const lines = sources.get(key) ?? [];
    lines.push(box);
    sources.set(key, lines);
  }
  let smallest = Infinity, largest = 0, lightest = Infinity, heaviest = 0, evidence = Infinity;
  const win = doc.defaultView!;
  const visibleElements = new Map<Element, boolean>([[area, true]]);
  function visible(el: Element): boolean {
    const cached = visibleElements.get(el);
    if (cached !== undefined) return cached;
    const style = win.getComputedStyle(el);
    const value = style.display !== "none" && style.visibility !== "hidden" && style.opacity !== "0" &&
      (!el.parentElement || visible(el.parentElement));
    visibleElements.set(el, value);
    return value;
  }
  const walk = doc.createTreeWalker(area, NodeFilter.SHOW_TEXT);
  const range = doc.createRange();
  for (let n = walk.nextNode(); n; n = walk.nextNode()) {
    const parent = n.parentElement;
    if (!parent || !n.nodeValue?.trim() || parent.closest("style,script,defs,.katex-mathml,[hidden]")) continue;
    if (!visible(parent)) continue;
    range.selectNodeContents(n);
    const rects = range.getClientRects();
    if (!rects.length) continue;
    for (const rect of Array.from(rects)) include(text, rect, parent);
    const cell = parent.closest("th,td");
    if (cell) evidence = Math.min(evidence, parseFloat(win.getComputedStyle(cell).fontSize));
    else if (!parent.closest(".headline,figure,svg")) {
      const block = parent.closest("p,li,blockquote");
      if (!block) continue;
      const body = win.getComputedStyle(block);
      const px = parseFloat(body.fontSize), weight = Number(body.fontWeight);
      smallest = Math.min(smallest, px);
      largest = Math.max(largest, px);
      lightest = Math.min(lightest, weight);
      heaviest = Math.max(heaviest, weight);
    }
  }
  const images = Array.from(area.querySelectorAll<HTMLImageElement>("img.asu-media")).filter(visible);
  for (const img of images) {
    const box = img.getBoundingClientRect();
    const style = win.getComputedStyle(img);
    const scaleX = box.width / Math.max(1, img.offsetWidth);
    const scaleY = box.height / Math.max(1, img.offsetHeight);
    const insetX = (parseFloat(style.paddingLeft) + parseFloat(style.borderLeftWidth)) * scaleX;
    const insetY = (parseFloat(style.paddingTop) + parseFloat(style.borderTopWidth)) * scaleY;
    const innerW = box.width - insetX - (parseFloat(style.paddingRight) + parseFloat(style.borderRightWidth)) * scaleX;
    const innerH = box.height - insetY - (parseFloat(style.paddingBottom) + parseFloat(style.borderBottomWidth)) * scaleY;
    if (innerW <= 0 || innerH <= 0) continue;
    const { width, height } = containedSize(
      Number(img.dataset.nativeWidth) || img.naturalWidth,
      Number(img.dataset.nativeHeight) || img.naturalHeight,
      innerW, innerH,
    );
    const left = box.left + insetX + (innerW - width) / 2, top = box.top + insetY + (innerH - height) / 2;
    include(media, { left, top, right: left + width, bottom: top + height });
  }
  for (const tile of Array.from(area.querySelectorAll(".v4-screen-crop")))
    if (visible(tile)) include(media, tile.getBoundingClientRect());
  // An SVG viewport can be almost empty. Measure the bounded marks, never
  // the viewport, definitions, connector boxes or full-bleed background.
  // Report graphic footprint separately so the image-area metric stays stable.
  const graphics: Ink[] = [];
  for (const mark of Array.from(area.querySelectorAll("figure .bar .track>i")))
    if (visible(mark)) include(graphics, mark.getBoundingClientRect());
  for(const svg of Array.from(area.querySelectorAll<SVGSVGElement>(
    "figure svg,.diagram svg,.viz svg,.chart svg"
  ))) {
    const frame=svg.getBoundingClientRect();
    for(const mark of Array.from(svg.querySelectorAll<SVGGraphicsElement>(
      "rect,circle,ellipse,polygon,path"
    ))) {
      if(mark.closest("defs,clipPath,mask,marker,pattern,symbol,[hidden]") ||
        mark.ownerSVGElement!==svg || mark.getAttribute("fill")==="none") continue;
      const box=mark.getBoundingClientRect();
      if (box.width<1 || box.height<1 ||
        (box.width>=frame.width*.96 && box.height>=frame.height*.96)) continue;
      const style=doc.defaultView!.getComputedStyle(mark);
      if(!visible(mark) || style.fill==="none" || style.fillOpacity==="0" ||
         style.fill==="rgba(0, 0, 0, 0)") continue;
      include(graphics,box,mark);
    }
  }
  const ink = [...text, ...media, ...graphics];
  const fraction = (boxes: Ink[]) => round(unionArea(boxes) / total);
  const lines = fraction(text);
  const tracks = Array.from(area.querySelectorAll(
    ".v4-source>.v4-cell,.v4-board>*,.prose.columns>*,.atlas-board>*" +
      (readSources ? ",.v4-story>*,.v4-poster>p" : ""),
  )).flatMap(el => {
    const track = clip(el.getBoundingClientRect(), root);
    if (!track) return [];
    const boxes: Ink[] = [];
    for (const r of ink) {
      const piece = clip(r, track);
      if (piece) boxes.push(piece);
    }
    const size = (track.right - track.left) * (track.bottom - track.top);
    return [{ area: round(size / total), occupied: round(unionArea(boxes) / size),
      horizontal: round(blankRun(boxes, track, "left")), vertical: round(blankRun(boxes, track, "top")) }];
  });
  const mass = tracks.reduce((n, t) => n + t.area, 0) || 1;
  const average = tracks.reduce((n, t) => n + t.area * t.occupied, 0) / mass;
  const imbalance = tracks.reduce((n, t) => n + t.area * Math.abs(t.occupied - average), 0) / mass;
  const blank = tracks.reduce((n, t) => n + t.area * Math.max(t.horizontal, t.vertical), 0) +
    (ink.length && root.height ? blankRun(ink, root, "top") : 0);
  const hierarchy = largest ? largest / smallest + (heaviest - lightest) / 1000 : 1;
  // A source can span several cells or lines. Preserve its measured ink
  // union independently of the area that a stretched track was assigned.
  const sourceBoxes = readSources ? [...sources].sort(([a], [b]) => a - b).map(([index, boxes]) => {
    const left = Math.min(...boxes.map(r => r.left)), top = Math.min(...boxes.map(r => r.top));
    return { index, occupied: fraction(boxes), box: [
      left - root.left, top - root.top,
      Math.max(...boxes.map(r => r.right)) - left, Math.max(...boxes.map(r => r.bottom)) - top,
    ].map(Math.round) };
  }) : undefined;
  return {
    ...(sourceBoxes ? { sources: sourceBoxes } : {}),
    text: lines, media: fraction(media), graphics: fraction(graphics), images: images.length,
    occupied: media.length || graphics.length ? fraction(ink) : lines,
    tracks, imbalance: round(imbalance), blank: round(blank), hierarchy: round(hierarchy),
    bodyMinimum: largest ? smallest : undefined, evidenceMinimum: Number.isFinite(evidence) ? evidence : undefined,
  };
}
