import {
  prepareWithSegments,
  measureNaturalWidth,
  measureLineStats,
} from "../vendor/pretext/layout";
import { TYPOGRAPHIC_SCALES, type AchmageSettings } from "../settings";
import type { Design } from "../v2/presets";
import { plain, type Group } from "../v2/source";

export type TypographyPlan = {
  role:
    | "title"
    | "question"
    | "conclusion"
    | "number"
    | "statement"
    | "body"
    | "comparison"
    | "note";
  fontSize: number;
  weight: number;
  lineHeight: number;
  width: number;
  lines: number;
};
export type RepresentationPlan = {
  mode: "text" | "visual" | "paired";
  reason: string;
  references: string[];
};
export interface ResolvedLayoutPlan {
  stages?: import("./diagnostics").EvidenceStages;
  /** Fractions of the safe area covered by line boxes and fitted media. */
  occupancy?: { text: number; media: number; graphics?: number; occupied: number; images: number };
  composition?: {
    from: number;
    to: number;
    figure: number;
    ends: number[];
    alternatives: string[];
    chosen: string;
    repeated: boolean;
    measured: string[];
    continuation: number;
    probes?: { start: number; end: number; fit: boolean; height: number }[];
  };
  components?: { role: string; box: number[]; size: number }[];
  origin: number;
  spans: { id: string; start: number; end: number }[];
  typography: TypographyPlan;
  structure: string;
  boxes: number[][];
  representation: RepresentationPlan;
}
export const automatic = (s: AchmageSettings) =>
  s.layoutEngine !== "v2" && s.typographyMode !== "fixed";
export const bodyMinimum = (base: number) =>
  Math.max(16, Math.ceil(base * 0.85));

/** Body and numeric grids have reading sizes independent of the emphasis
 * scale. This is the preferred size before parent-track negotiation. */
export function gridRoles(base: number, size: number) {
  return {
    body: Math.min(base, Math.max(size, bodyMinimum(base))),
    cell: Math.max(16, Math.round(base * 0.8)),
  };
}

/** All coordinates are UTF-16 source offsets. IDs survive a section insertion. */
export function sourceSpans(
  g: Group,
  from: number,
  to: number,
  includeHeading: boolean,
) {
  const out = (g.semantic?.nodes.slice(from, to + 1) ?? []).map((n) => ({
    id: n.id,
    start: n.source.start,
    end: n.source.end,
  }));
  if (includeHeading && g.headingSource)
    out.unshift({
      id: "heading-" + g.headingSource.hash,
      start: g.headingSource.start,
      end: g.headingSource.end,
    });
  return out;
}

export function focalRole(text: string): TypographyPlan["role"] | undefined {
  if (!text || text.length > 116 || /[\r\n]/.test(text)) return;
  if (/[?？]$/.test(text)) return "question";
  if (
    /^(?:결론|결국|핵심은|요컨대|따라서|결론적으로|In conclusion\b)/i.test(text)
  )
    return "conclusion";
  if (
    text.length <= 55 &&
    /\d[\d.,]*\s*(?:%|배|건|개|명|분|시간|[만억]?원|점|㎞|kg|ms|GB)/i.test(text)
  )
    return "number";
  if (text.length <= 70) return "statement";
}

/** Scale is an optical prior. Only the host document can verify the exact
 * rich text, so make a small ordered set of width/size alternatives. */
export function focalPlans(
  html: string,
  role: TypographyPlan["role"],
  d: Design,
  s: AchmageSettings,
): TypographyPlan[] {
  const title = role === "title",
    text = plain(html);
  const ratio = TYPOGRAPHIC_SCALES[s.typographicScale]?.ratio ?? 1.2;
  const weight = title
    ? 790
    : role === "number"
      ? 860
      : role === "body"
        ? 550
        : 730;
  const limit = title
    ? 300
    : role === "number"
      ? 242
      : role === "body"
        ? 76
        : 178;
  // Poster runs can mix tabular numerals and Korean. Keep the line box
  // tall enough for the largest ascent and descent in both font stacks.
  const leading = title ? 1.09 : role === "body" ? 1.34 : 1.26;
  const target = Math.min(
    limit,
    Math.round(d.base * (title ? 9.6 : 6.2) * Math.sqrt(ratio / 1.2)),
  );
  // Shape this run once. Widths are expressed at a shared 100px em for
  // ranking only. measureFocus checks the final, styled DOM for overflow
  // and replaces the estimate with its actual line count before commit.
  const sample = prepareWithSegments(text, weight + " 100px " + d.font, {
    whiteSpace: "normal",
    wordBreak: "keep-all",
  });
  const natural = measureNaturalWidth(sample) / 100;
  const width = Math.round(
    d.width *
      (title ? (natural < 7 ? 0.63 : natural < 24 ? 0.69 : 0.78) : 0.89),
  );
  const maxLines = title ? 4 : 5,
    floor = Math.round(d.base * (title ? 1.55 : 1.28));
  const candidates: (TypographyPlan & { score: number })[] = [];
  for (let n = 1; n <= maxLines; n++) {
    const size = Math.min(
      target,
      Math.floor(((width * n) / Math.max(natural, 1)) * 0.98),
      Math.floor((d.height - 100) / leading / n),
    );
    if (size < floor || candidates.some((c) => c.fontSize === size)) continue;
    const lines = measureLineStats(sample, (width * 100) / size).lineCount;
    const fill = Math.min(1, (natural * size) / width / Math.max(1, lines));
    // Short titles stay on one line. Avoid the last-word orphan for longer copy.
    const score = Math.round(
      ((size / target) * 132 -
        (lines - 1) * 23 -
        Math.max(0, lines - maxLines) * 140 +
        fill * 28 -
        (lines > 1 && fill < 0.64 ? 40 : 0)) *
        100,
    );
    candidates.push({
      role,
      width,
      weight,
      fontSize: size,
      lines,
      lineHeight: leading,
      score,
    });
  }
  candidates.sort(
    (a, b) => b.score - a.score || a.lines - b.lines || b.fontSize - a.fontSize,
  );
  if (!candidates.length || candidates[candidates.length - 1].fontSize > floor)
    candidates.push({
      role,
      width,
      weight,
      fontSize: floor,
      lines: maxLines,
      lineHeight: leading,
      score: -1,
    });
  return candidates;
}
/** Protect the measured value as a single typographic unit. Markup and
 * destinations remain intact and nothing is inserted into the source text. */
export function keepUnits(html: string) {
  if (!/\d/.test(html) || /<(?:math|code|img)\b/.test(html)) return html;
  return html.replace(/<[^>]+>|[^<]+/g, (part) =>
    part.startsWith("<")
      ? part
      : part.replace(
          /[+\-−]?\d(?:[\d,.]{0,13}\d)?[ \u00a0]?(?:%포인트|%p|%|℃|°C|(?:천만|백만|억|만|천|조)\s*원|원|시간|분기|개월|회|명|톤|개|건|ms|kWh|mm|km\/h|km|kg|GB|MB)/giu,
          (m) => '<span class="v4-quantity">' + m + "</span>",
        ),
  );
}
export function focalMarkup(html: string, t: TypographyPlan) {
  const title = t.role === "title";
  const css =
    "--display-size:" +
    t.fontSize +
    "px;--display-width:" +
    t.width +
    "px;--display-weight:" +
    t.weight +
    ";--display-leading:" +
    t.lineHeight;
  return (
    '<div class="' +
    (title ? "hero" : "v4-poster prose") +
    '" data-focal="' +
    t.role +
    '" style="' +
    css +
    '">' +
    keepUnits(html) +
    "</div>"
  );
}
