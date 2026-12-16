import type { Block } from "../v2/source";
import { isParagraph } from "../v2/prose";
import type { Design } from "../v2/presets";
import type { Density } from "../v3/semantic";
import type { Representation } from "../v3/representation";
import type { AchmageSettings } from "../settings";
import type { Track, measurementSession } from "../v4/measurement";
import { bodyMinimum, focalMarkup, focalPlans, focalRole, keepUnits } from "../v4/typography";
import { breakPenalty } from "../v4/pagination";
import type { measureSurface } from "./surface";
import type { Arm } from "./experiment";

export type ReadingIntent = {
  from: number;
  to: number;
  goals: string[];
  density: Density;
  keepNext: number;
  protected: boolean;
};
export type RepresentationOption = {
  key: string;
  family: string;
  shape: string;
  grammar: string;
  end: number;
  priority: number;
  size: number;
  floor: boolean;
  cellSize?: number;
  repeated?: boolean;
  tracks?: SpatialConstraint[];
  build(): string;
};
export type SourceOption = RepresentationOption & { kind: "source"; units: number; rows: number };
export type TypographyEnvelope = {
  body: number;
  evidence: number;
  target: number;
};
export type SpatialConstraint = Track & { row?: number };
export type FrontierArm = Exclude<Arm, "A">;
type Surface = ReturnType<typeof measureSurface>;
export type TrialGeometry = NonNullable<Surface["sources"]>;

export function readingIntent(
  blocks: Block[], choices: Map<Block, Representation>, density: Density, from: number, to: number,
): ReadingIntent {
  const goals = new Set<string>();
  let locked = false;
  for (const block of blocks.slice(from, to)) {
    const units = choices.get(block)?.reading?.units;
    if (units?.length) {
      for (const unit of units) {
        goals.add(unit.goal);
        locked ||= unit.approved;
      }
    } else goals.add(block.node?.role ?? block.kind);
    locked ||= block.kind === "code";
  }
  return { from, to, goals: [...goals], density, keepNext: blocks[to - 1].readWithNext ?? 0, protected: locked };
}

export function typographyEnvelope(base: number, density: Density): TypographyEnvelope {
  return {
    body: bodyMinimum(base),
    evidence: 10,
    target: Math.round(base * (density === "sparse" ? 1.85 : density === "dense" ? 1.18 : 1.42)),
  };
}

type ParagraphContext = {
  arm: FrontierArm;
  blocks: Block[];
  start: number;
  design: Design;
  density: Density;
  settings: AchmageSettings;
  available: number;
  measures: ReturnType<typeof measurementSession>;
  mayCompose(index: number): boolean;
  width(html: string): number;
};

/** Prose is evaluated even for a single question or a sparse section. The
 * only content of each track is the ordered, intact source paragraph. */
export function passageOptions(c: ParagraphContext, limit: number): SourceOption[] {
  if (limit < 1) return [];
  const d = c.design;
  const density = c.density;
  const envelope = typographyEnvelope(d.base, density);
  const max = density === "dense" ? 12 : density === "sparse" ? 4 : 7;
  const aim = d.width * (density === "dense" ? 8 : density === "sparse" ? 1.7 : 3.5);
  const parts: { html: string; role?: string; width: number }[] = [];
  let width = 0;
  for (let i = c.start; i < c.blocks.length && parts.length < max; i++) {
    const b = c.blocks[i];
    if (b.kind !== "flow" || !c.mayCompose(i) || !isParagraph(b.html) || b.media?.length ||
        b.clips?.length || b.semantics?.graph?.callout || b.restricted || b.superseded) break;
    const w = c.width(b.html);
    if (parts.length && width + w > 1.55 * aim) break;
    parts.push({ html: b.html, role: b.node?.role, width: w });
    width += w;
  }
  if (!parts.length) return [];
  const options: SourceOption[] = [];
  const indexed = (html: string, i: number) =>
    html.replace(/^<p>/, '<p data-read-index="' + (c.start + i) + '">');
  if (parts.length === 1 && c.blocks.length === c.start + 1) {
    const raw = parts[0].html;
    const role = focalRole(c.measures.read(raw));
    if (role && !/<code\b/.test(raw)) {
      for (const t of focalPlans(raw, role, d, c.settings).slice(0, Math.min(3, limit - 1))) {
        options.push({
          kind: "source", family: "poster", shape: "poster", grammar: "poster",
          key: "poster/" + t.fontSize, size: t.fontSize, floor: false,
          end: c.start + 1, units: 1, rows: 1, priority: 1160,
          tracks: [{ width: t.width, height: c.available, requiredWidth: t.width,
            requiredHeight: (t.lines * t.lineHeight + .72) * t.fontSize }],
          build: () => focalMarkup(indexed(raw, 0), t),
        });
      }
    }
  }
  // Vary the break independently of the type scale and of the number of
  // tracks. A short final paragraph must get a chance to move with its peer.
  const n = parts.length;
  const ends = [...new Set([n, Math.ceil(n / 2), n - 1, Math.ceil(n * .7), 1])].filter(t => t > 0);
  const forms = ends.flatMap(count => {
    const slice = parts.slice(0, count);
    const mass = slice.reduce((a, b) => a + b.width, 0);
    const ideal = Math.sqrt(Math.max(1, c.available) * d.width * d.base * .44 / Math.max(1, mass));
    const upper = Math.min(86, d.base * (density === "sparse" ? 3.2 : 2.6));
    const variants: { form: string; cuts: number[]; shares: number[]; display: number }[] = [];
    if (count >= 2) {
      let acc = 0, at = 1, min = Infinity;
      for (let i = 0; i < count - 1; i++) {
        acc += slice[i].width;
        if (Math.abs(mass - 2 * acc) < min) { min = Math.abs(mass - 2 * acc); at = i + 1; }
      }
      variants.push({ form: "columns", cuts: [at], shares: [.5, .5], display: -1 });
      if (slice[0].width <= mass * .42)
        variants.push({ form: slice[0].role === "question" ? "inquiry" : "opening",
          cuts: [1], shares: [.4, .6], display: 0 });
      if (slice.at(-1)?.role === "conclusion" || slice.at(-1)?.role === "question")
        variants.push({ form: "verdict", cuts: [count - 1], shares: [.6, .4], display: 1 });
      if (count >= 3 && density !== "sparse")
        variants.push({ form: "three", cuts: [Math.round(count / 3), Math.round(count * 2 / 3)],
          shares: [1 / 3, 1 / 3, 1 / 3], display: -1 });
    }
    variants.push({ form: "focus", cuts: [], shares: [.86], display: -1 });
    return variants.map(v => ({ ...v, count, ideal: Math.min(upper, ideal / (v.display >= 0 ? 1.16 : 1)) }));
  });
  const keys = new Set<string>();
  const requests = new Map<number, number>();
  for (const ratio of [1, .84, 0, 1.08]) {
    for (const v of forms) {
      if (options.length >= limit) return options;
      const size = Math.max(envelope.body, Math.round(v.ideal * ratio));
      const end = c.start + v.count;
      const split = v.form === "columns" && ratio !== 1 ? requests.get(end) : undefined;
      const shares = split ? [split / 100, 1 - split / 100] : v.shares;
      const key = ["story", end, v.form, size, split ?? 0].join("/");
      if (keys.has(key)) continue;
      keys.add(key);
      const offsets = [0, ...v.cuts, v.count];
      const gap = v.form === "opening" || v.form === "inquiry" ? 1.54 * size :
        v.form === "three" ? .7 * size : Math.min(45, Math.max(26, size));
      const tracks = shares.map((share, col) => {
        const width = (d.width - gap * (shares.length - 1)) * share;
        const display = col === v.display;
        const px = display ? 1.62 * size : size;
        const inset = v.form === "columns" ? .72 : v.form === "three" ? 2.2 :
          v.form === "focus" ? 1.2 : v.form === "inquiry" && display ? 1.72 : 0;
        const pad = inset * px + 8;
        const slice = parts.slice(offsets[col], offsets[col + 1]);
        const lines = slice.map(p => c.measures.shape(c.measures.read(p.html), px, display ? 760 : 430, true)
          .fit(Math.max(1, width - pad)));
        const requiredWidth = pad + Math.max(...lines.map(r => r.maxLineWidth));
        const height = lines.reduce((a, line) => a + line.lineCount, 0) * (display ? 1.24 : 1.46);
        const padding = v.form === "columns" ? 1.52 : v.form === "focus" ? .36 : inset;
        const requiredHeight = px * (height + padding + .55 * (slice.length - 1)) + 6;
        return { row: 0, width, height: c.available, requiredHeight, requiredWidth };
      });
      if (c.arm !== "B" && ratio === 1 && v.form === "columns") {
        const [left, right] = trackPressure(tracks).requested;
        const wanted = Math.min(63, Math.max(37, Math.round(100 * left / Math.max(1, left + right))));
        if (wanted !== 50) requests.set(end, wanted);
      }
      const load = Math.max(...tracks.map(t => t.requiredHeight / Math.max(1, t.height)));
      const grammar = "story-" + v.form;
      options.push({
        kind: "source", family: "passage", grammar, shape: split ? grammar + "/" + split : grammar, key, end, size,
        units: v.count, rows: 1, floor: size === envelope.body, tracks,
        priority: Math.round(1110 - Math.abs(load - .87) * 230 - Math.max(0, load - 1) * 720),
        build() {
          const panels = offsets.slice(1).map((to, k) =>
            "<div>" + parts.slice(offsets[k], to).map((p, j) =>
              keepUnits(indexed(p.html, offsets[k] + j))).join("") + "</div>");
          const columns = split ? ";grid-template-columns:minmax(0," + split + "fr) minmax(0," + (100 - split) + "fr)" : "";
          return '<article class="v4-story ' + v.form + ' prose" data-grammar="' + grammar +
            '" style="--copy:' + size + "px" + columns + '">' + panels.join("") + "</article>";
        },
      });
    }
  }
  return options;
}

/** Parent allocations constrain children. Return the minimum dimensions
 * requested back by those children, conserving each row's total width.
 * A projected miss is a ranking signal. The DOM is the feasibility oracle. */
export function trackPressure(tracks: SpatialConstraint[] = []) {
  let deficit = 0, imbalance = 0;
  const rows = new Map<number, SpatialConstraint[]>();
  for (const [i, t] of tracks.entries()) {
    if (!t.requiredWidth && !t.requiredHeight) continue;
    const row = t.row ?? -(i + 1);
    const cells = rows.get(row) ?? [];
    cells.push(t);
    rows.set(row, cells);
  }
  const requested: number[] = [];
  for (const cells of rows.values()) {
    const supply = cells.reduce((n, t) => n + t.width, 0);
    const demand = cells.map(t => Math.max(t.requiredWidth,
      t.width * Math.min(2, t.requiredHeight / Math.max(1, t.height))));
    const total = demand.reduce((a, b) => a + b, 0) || 1;
    const spare = cells.map(t => Math.max(0, 1 - t.requiredHeight / Math.max(1, t.height)));
    imbalance = Math.max(imbalance, Math.max(...spare) - Math.min(...spare));
    for (const [i, t] of cells.entries()) {
      const assigned = supply * demand[i] / total;
      requested.push(Math.round(assigned));
      const pressure = Math.max(t.requiredWidth / Math.max(1, t.width),
        t.requiredHeight / Math.max(1, t.height), demand[i] / Math.max(1, assigned));
      deficit = Math.max(deficit, pressure - 1);
    }
  }
  return { deficit, imbalance, requested };
}

/** Hard constraints have no exchange rate with aesthetics. */
export function physicalFailure(
  intent: ReadingIntent, envelope: TypographyEnvelope, surface: Surface,
) {
  if ((surface.bodyMinimum ?? Infinity) < envelope.body - .05 ||
      (surface.evidenceMinimum ?? Infinity) < envelope.evidence - .05) return "활자 하한";
  const seen = new Set(surface.sources?.filter(s => s.box[2] && s.box[3]).map(s => s.index));
  for (let i = intent.from; i < intent.to; i++) if (!seen.has(i)) return "원문 영역 누락";
  return "";
}

export function pageCost(
  arm: FrontierArm, option: RepresentationOption, intent: ReadingIntent,
  envelope: TypographyEnvelope, surface?: Surface,
) {
  const dense = intent.density === "dense", sparse = intent.density === "sparse";
  const count = intent.to - intent.from;
  const track = trackPressure(option.tracks);
  const floor = Math.max(0, 1 - option.size / envelope.target);
  const evidence = Math.max(0, 16 - (option.cellSize ?? 16));
  const fidelity = option.repeated ? 80 : 0;
  const pacing = sparse ? Math.max(0, count - 2) * 47 : !dense ? Math.max(0, count - 5) * 24 : 0;
  const distinctFocus = intent.goals.includes("question") || intent.goals.includes("conclusion");
  // An unbroken text column obscures a change of reading role. Keep the
  // language-derived hierarchy available without inventing a new assertion.
  const flattening = count > 1 && distinctFocus && option.grammar === "story-focus";
  const reading = breakPenalty(intent.keepNext) + fidelity + pacing + (flattening ? 30 : 0) +
    floor * (dense ? 110 : 190) + evidence * 5;
  const page = dense ? 169 : sparse ? 104 : 135;
  const prior = Math.max(-15, Math.min(80, (1030 - option.priority) / 6));
  if (!surface) return Math.round(page + reading + prior +
    (arm !== "B" ? Math.min(400, track.deficit * 420) + 70 * track.imbalance : 0));
  // A sparse poster has intentional whitespace. Penalize avoidable gaps
  // in a packed comparison, not the margins of a single question.
  const scale = sparse || count === 1 ? .32 : dense ? 1 : .71;
  const occupied = Math.max(0, (dense ? .34 : .26) - surface.occupied);
  const gap = scale * (occupied * 375 + surface.blank * 99 + surface.imbalance * 250);
  const hierarchy = 30 * Math.min(1, Math.max(0, surface.hierarchy - 1));
  const poster = option.family === "poster" ? 32 : 0;
  return Math.round(page + reading + prior * .24 + gap - hierarchy - poster);
}
