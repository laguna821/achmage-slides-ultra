import { compositionMode } from "../settingsDefaults";
import type { AchmageSettings } from "../settings";
import type { Block } from "../v2/source";
import { escape } from "../v2/source";
import { containedSize, detailTiles, type Medium } from "./media";

type Illustrated = Extract<Block, { kind: "flow" | "list" }>;
type Trial = (markup: string) => boolean;
type Fit = {
  html: string;
  paired: boolean;
  split: boolean;
  scales: number[];
  media: Medium[];
  sources: string[];
};

// Use the unabridged list items. Branch summaries and card grids may repeat
// a parent title or compress a screenshot into a narrow two-line thumbnail.
function sourceMarkup(b: Illustrated) {
  if (b.kind === "flow") return b.html;
  const ordered = b.start !== null;
  return (ordered ? '<ol start="' + b.start + '">' : "<ul>") +
    b.items.map((item) => "<li>" + item + "</li>").join("") +
    (ordered ? "</ol>" : "</ul>");
}

/** Resolve images against the real indentation, header, line breaks and
 * caption. Keep the zoomable original in its authored place in the DOM. */
export function fitMedia(
  b: Illustrated,
  heading: string,
  caption: string,
  area: HTMLElement,
  trial: Trial,
): Fit | undefined {
  const media = b.media?.filter((m) => !m.unavailable) ?? [];
  if (!media.length || media.some((m) => !m.actualWidth || !m.actualHeight)) return;
  const body = new DOMParser().parseFromString(sourceMarkup(b), "text/html").body;
  const images = Array.from(body.querySelectorAll<HTMLImageElement>("img.asu-media"));
  if (images.length !== media.length) return;
  const sources = images.map((img) => img.getAttribute("src") ?? "");
  const single = b.kind === "flow" && media.length === 1 && /^<p>\s*<img [^>]+>\s*<\/p>$/.test(b.html);
  for (const [i, img] of images.entries()) {
    img.dataset.nativeWidth = String(media[i].actualWidth);
    img.dataset.nativeHeight = String(media[i].actualHeight);
  }
  // Explicit values keep nested counters stable across range continuations.
  for (const ol of Array.from(body.querySelectorAll("ol"))) {
    let value = ol.start;
    for (const li of Array.from(ol.querySelectorAll<HTMLLIElement>(":scope > li"))) li.value = value++;
  }
  function markup(text: string, side: boolean, probe = false) {
    const main = single ? '<figure class="v4-shot">' + body.innerHTML + "</figure>" : body.innerHTML;
    return heading + '<div role="group" class="' +
      (single ? "v4-screen" : "v4-media-text") + (side ? " beside" : "") + (probe ? " v4-media-probe" : "") +
      '" data-grammar="' + (single ? "screen" : "inline media") + (text ? " + caption" : "") +
      '">' + main + (text ? '<div class="v4-caption">' + text + "</div>" : "") + "</div>";
  }
  function contain(i: number, width: number, height: number) {
    const m = media[i];
    return containedSize(
      m.actualWidth!, m.actualHeight!,
      Math.min(m.width ?? Infinity, width),
      Math.min(m.height ?? Infinity, height),
    );
  }
  function size(i: number, width: number, height: number) {
    const fit = contain(i, width, height);
    const style = images[i].style;
    style.setProperty("--fit-w", Math.max(1, fit.width) + "px");
    style.setProperty("--fit-h", Math.max(1, fit.height) + "px");
    return fit;
  }
  const width = area.clientWidth, height = area.clientHeight;
  let widths = images.map(() => width);
  for (const text of single && caption ? [caption, ""] : [""]) {
    let best: Fit | undefined, score = 0;
    for (const side of text ? [false, true] : [false]) {
      // A one-pixel placeholder measures the real text cost before image
      // decode. Metadata from loadResources supplies the intrinsic ratio.
      // Only the trial container overrides dimensions from the previous fit.
      trial(markup(text, side, true));
      const screen = area.lastElementChild!;
      const tracks = Array.from(screen.querySelectorAll<HTMLImageElement>("img.asu-media"));
      const used = screen.getBoundingClientRect().bottom - area.firstElementChild!.getBoundingClientRect().top;
      const free = height - used + (side ? screen.getBoundingClientRect().height : tracks.length) - 1;
      if (tracks.length !== media.length) continue;
      widths = tracks.map((img) => img.getBoundingClientRect().width);
      if (free <= 0) continue;
      const ceilings = widths.map((w, i) => contain(i, w, height).height);
      // Redistribute any unused share of a short panorama or sized icon.
      let available = free, limit = free;
      for (const [i, cap] of [...ceilings].sort((a, b) => a - b).entries()) {
        limit = available / (media.length - i);
        if (cap >= limit) break;
        available -= cap;
      }
      // Continue oversized text on another page if it would force a major
      // reduction. A user-sized icon retains its own, smaller ceiling.
      if (ceilings.some((h) => limit < Math.min(0.32 * height, h * 0.65))) continue;
      const fits = widths.map((w, i) => size(i, w, limit));
      const ink = fits.reduce((sum, f) => sum + f.width * f.height, 0);
      if (ink <= score) continue;
      const html = markup(text, side);
      if (!trial(html)) continue;
      best = { html, paired: !!text, split: false, scales: fits.map((f) => f.scale), media, sources };
      score = ink;
    }
    if (best) return best;
  }
  // Oversized copy or many pictures: split at grapheme / replaced-element
  // boundaries using the normal paginator. Never consume a caption on failure.
  const scales = media.map((_, i) => size(i, widths[i], 0.7 * height).scale);
  return { html: markup("", false), paired: false, split: true, scales, media, sources };
}

export function* mediaDetails(fit: Fit, width: number, height: number, settings: Partial<AchmageSettings>) {
  // The zoomable original is already in the authored position. A low
  // display scale is not a request to advance through additional slides.
  // Keep document-mode detail sheets and explicitly repeated originals.
  if (compositionMode(settings) === "combined") return;
  for (const [i, m] of fit.media.entries()) {
    const tiles = detailTiles(m, width, height, fit.scales[i]);
    if (!tiles.length || (tiles.length === 1 && (m.width || m.height))) continue;
    const src = fit.sources[i];
    if (!/^data:image\/[a-z0-9+]+;base64,[a-z0-9+/=]+$/i.test(src)) continue;
    for (const tile of tiles) {
      yield '<div class="v4-screen-crop" role="img" aria-label="' + escape(m.label || m.src) +
        '" data-grammar="screen detail" style="width:' + tile.w + 'px;height:' + tile.h +
        'px;background-image:url(' + src + ');background-size:' + tile.size +
        ';background-position:' + tile.position + '"></div><small>' + tile.index + '</small>';
    }
  }
}
