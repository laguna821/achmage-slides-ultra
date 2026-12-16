import type { LayoutPlan } from "../v3/planner";
import type { Block } from "../v2/source";
import { breakPenalty, measureSuffixes, terminalCost } from "../v4/pagination";
import { bodyMinimum } from "../v4/typography";
import { measureSurface } from "./surface";
import { optimizeSection, precedingLayout, type SectionEdge } from "./sectionPlan";
import {
  pageCost, physicalFailure, readingIntent, trackPressure, typographyEnvelope,
  type FrontierArm, type RepresentationOption, type SourceOption, type TrialGeometry,
} from "./frontier";
import type { Representation } from "../v3/representation";
import type { Policy } from "../v3/planner";

type Candidate = {
  key: string;
  family: string;
  grammar: string;
  shape: string;
  end: number;
  priority: number;
  size: number;
  floor: boolean;
  build(): string;
};
type Context = {
  blocks: Block[];
  area: HTMLElement;
  available: number;
  design: { base: number; width: number };
  auto: boolean;
  previous?: LayoutPlan;
  trial: (html: string) => boolean;
  continuation: (end: number) => number;
  probe?: Parameters<typeof measureSuffixes>[3];
};

function distinct<T>(options: T[], get: (item: T) => string | number) {
  const seen = new Set<string | number>();
  return options.filter(item => {
    const key = get(item);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

// One frontier for projected text, figures, and page ends. Only layouts
// that passed the live DOM test can compete for a committed source interval.
export function chooseComposition<T extends Candidate>(c: Context, options: T[]) {
  if (!options.length) return;
  const endOfGroup = c.blocks.length;
  const ends = [...new Set(options.map(o => o.end))].sort((a, b) => b - a);
  const { probes, remaining } = measureSuffixes(ends, c.available, c.continuation, c.probe);
  const next = remaining(ends[0]);
  const prior = c.previous;
  const previousShape = prior?.resolved?.components?.map(t =>
    Math.round(6 * t.box[2] / c.design.width)).join("-");
  const ranked = options.map(option => {
    const same = option.family === "source"
      ? previousShape === option.shape
      : prior?.decision.grammar === option.grammar;
    const repeated = same && c.auto ? 115 : 0;
    const suffix = remaining(option.end) - next;
    const loss = suffix * 2 + 55 * (ends[0] - option.end) + breakPenalty(c.blocks[option.end - 1].readWithNext);
    const estimate = option.priority - loss - repeated;
    return { option, estimate, loss, repeated };
  }).sort((a, b) =>
    Number(b.option.end === endOfGroup) - Number(a.option.end === endOfGroup) ||
    b.estimate - a.estimate || b.option.end - a.option.end ||
    (a.option.key < b.option.key ? -1 : a.option.key > b.option.key ? 1 : 0));
  const leading = ranked.filter(x => x.option.end === ends[0]);
  const forms = distinct(leading, x => x.option.shape);
  const endsFirst = distinct(ranked, x => x.option.end);
  const families = distinct(ranked, x => x.option.family);
  const safe = leading.find(x => x.option.floor);
  const moderate = leading.find(x => x.option.size <= c.design.base * 1.5 && !x.option.floor);
  // Reserve one trial to restore the winning geometry for the caller.
  const selected = [...new Set([
    leading[0], ...families, ...forms.slice(0, 2),
    ...(moderate ? [moderate] : []), ...(safe ? [safe] : []),
    ...endsFirst.slice(0, 2), ...forms.slice(0, 4), ...ranked,
  ])].slice(0, 7 - probes.length);
  const rejected: string[] = [];
  const sampled = new Set<string>();
  let best: { option: T; markup: string; score: number } | undefined;
  let measured = probes.length;
  let latest = "";
  for (const { option, loss, repeated } of selected) {
    latest = option.build();
    measured++;
    sampled.add(option.family);
    if (!c.trial(latest)) {
      rejected.push(option.grammar + " " + option.size + "px · 공간 또는 최소 글자 크기");
      continue;
    }
    const s = measureSurface(c.area);
    if (c.auto && ((s.bodyMinimum ?? Infinity) < bodyMinimum(c.design.base) - .05 ||
                   (s.evidenceMinimum ?? Infinity) < 9.95)) {
      rejected.push(option.grammar + " · 최소 글자 크기");
      continue;
    }
    const quality = 1350 * s.occupied - 180 * s.blank - 290 * s.imbalance +
      60 * Math.min(1, s.hierarchy - 1);
    const score = Math.round(option.priority * .42 + quality - repeated - loss);
    // Never purchase a nicer composition by splitting a feasible whole.
    if (!best || (best.option.end !== endOfGroup && option.end === endOfGroup) ||
        ((best.option.end === endOfGroup) === (option.end === endOfGroup) && score > best.score))
      best = { option, score, markup: latest };
  }
  if (!best) return { failed: true as const, measured, rejected };
  if (latest !== best.markup) {
    measured++;
    if (!c.trial(best.markup)) return { failed: true as const, measured,
      rejected: [...rejected, best.option.grammar + " · 최종 복원 실패"] };
  }
  return { ...best, measured, rejected, sampled: [...sampled], probes,
    continuation: remaining(best.option.end) };
}

type ExperimentalContext = Context & {
  policy: Policy;
  choices: Map<Block, Representation>;
  start: number;
  trialSuffix?: (html: string) => boolean;
};

type Observation = {
  incumbent?: boolean;
  from: number;
  end: number;
  grammar: string;
  size: number;
  shape: string;
  family: string;
  projected: number;
  measured?: number;
  rejected?: string;
  requestedWidths?: number[];
  occupied?: number;
  blank?: number;
};

export interface FrontierProof {
  arm: FrontierArm;
  from: number;
  to: number;
  intent: ReturnType<typeof readingIntent>;
  envelope: ReturnType<typeof typographyEnvelope>;
  selected: Observation;
  alternatives: Observation[];
  limits: { considered: number; measured: number; suffix: number; restore: number; final: number };
  sources: TrialGeometry;
  paths: Pick<SectionEdge, "from" | "end" | "shape" | "size" | "cost">[];
}

/** Mandatory preservation may need several grapheme, list or row probes.
 * It has no authority to start a second round of optional composition. */
export interface RecoveryProof {
  arm: FrontierArm;
  owner: Block["kind"] | "illustrate";
  optional: { considered: number; measured: number };
  mandatory: { trials: number; rejected: number; final: number };
  split: boolean;
  continuation: boolean;
  total: number;
}

declare module "../v4/typography" {
  interface ResolvedLayoutPlan {
    frontier?: FrontierProof;
    recovery?: RecoveryProof;
  }
}

/** B compares independent representation, geometry, type and break options.
 * C also negotiates tracks and uses DOM feedback to route the next trial.
 * D prices each first edge against distinct alternatives on subsequent pages.
 * All searches are per call. No shared drafts, scores or DOM escape it. */
export function chooseFrontier<T extends RepresentationOption>(
  c: ExperimentalContext,
  arm: FrontierArm,
  options: T[],
  considered: number,
  successors?: (from: number, limit: number) => SourceOption[],
) {
  if (!options.length) return;
  const density = c.policy.density;
  const envelope = typographyEnvelope(c.design.base, density);
  const prior = precedingLayout(c.previous, c.design);
  const limits = { considered, measured: 0, suffix: 0, restore: 0, final: 0 };
  const rejected: string[] = [];
  const sampled = new Set<string>();
  const terminal = (end: number) => terminalCost(c.continuation(end), density);
  const intents = new Map<string, ReturnType<typeof readingIntent>>();
  function project<O extends RepresentationOption>(from: number, option: O) {
    const segment = from + "/" + option.end;
    if (!intents.has(segment))
      intents.set(segment, readingIntent(c.blocks, c.choices, density, from, option.end));
    const intent = intents.get(segment)!;
    const cost = pageCost(arm, option, intent, envelope);
    const key = from + "/" + option.key;
    const edge: SectionEdge = { from, end: option.end, key, size: option.size, shape: option.shape, cost };
    const note: Observation = { from, end: option.end, projected: cost, size: option.size, grammar: option.grammar,
      shape: option.shape, family: option.family };
    if (arm !== "B") note.requestedWidths = trackPressure(option.tracks).requested;
    return { option, edge, intent, note };
  }
  const leading = options.map(o => project(c.start, o));
  const rest: ReturnType<typeof project<SourceOption>>[] = [];
  if (arm === "D" && successors) {
    // Reachable endpoints only. Split the remaining structural slots across
    // competing breaks and a second generation instead of filling the first.
    const seen = new Set<number>([c.start, c.blocks.length]);
    const queue: number[] = [];
    const enqueue = (edges: SectionEdge[]) => {
      const choices = edges.slice().sort((a, b) =>
        a.cost + terminal(a.end) - b.cost - terminal(b.end) || b.end - a.end);
      for (const { end } of choices) {
        if (seen.has(end)) continue;
        if (queue.length >= 4) break;
        seen.add(end);
        queue.push(end);
      }
    };
    enqueue(leading.map(p => p.edge));
    while (queue.length && limits.considered < 64) {
      const from = queue.shift()!;
      const quota = Math.min(8, 64 - limits.considered);
      const generated = successors(from, quota);
      limits.considered += generated.length;
      const entries = generated.map(o => project(from, o));
      rest.push(...entries);
      enqueue(entries.map(p => p.edge));
    }
  }
  if (limits.considered > 64) throw Error("Structural candidate budget exceeded");
  const routes = (current: typeof leading) => optimizeSection(
    [...current, ...rest].filter(p => !p.note.rejected).map(p => p.edge),
    c.start, terminal, prior,
  );
  const priors = routes(leading);
  const score = (p: typeof leading[number]) => priors.get(p.edge.key)?.cost ?? Infinity;
  leading.sort((a, b) => score(a) - score(b) || b.option.priority - a.option.priority ||
    (a.edge.key < b.edge.key ? -1 : 1));
  let latest = "";
  const trials = new Map<string, { markup: string; sources: TrialGeometry }>();
  const attempted = new Set<string>();
  const probes: { start: number; end: number; fit: boolean; height: number }[] = [];
  function sample(p: typeof leading[number] | typeof rest[number], suffix: boolean) {
    const { edge, option, intent, note } = p;
    const markup = option.build();
    latest = suffix ? "" : markup;
    limits.measured++;
    if (suffix) limits.suffix++;
    else sampled.add(option.family);
    attempted.add(edge.key);
    const fits = suffix ? c.trialSuffix!(markup) : c.trial(markup);
    const surface = fits ? measureSurface(c.area, true) : undefined;
    note.rejected = surface ? physicalFailure(intent, envelope, surface) : "안전 영역 초과";
    if (suffix) {
      const node = c.area.lastElementChild!;
      probes.push({ start: edge.from, end: edge.end, fit: !note.rejected,
        height: Math.round(node.getBoundingClientRect().height) });
    }
    if (note.rejected || !surface) {
      rejected.push(option.grammar + " " + option.size + "px · " + note.rejected);
      return;
    }
    note.measured = edge.cost = pageCost(arm, option, intent, envelope, surface);
    note.occupied = surface.occupied;
    note.blank = surface.blank;
    trials.set(edge.key, { markup, sources: surface.sources ?? [] });
  }
  // Reserve a restoration and a final check with the actual sheet classes.
  // One leading and one following geometry both cost one live DOM trial.
  const probe = arm === "D" && c.trialSuffix && rest.length > 0;
  const leadBudget = probe ? 5 : 6;
  // A's strongest attainable source geometry can otherwise disappear when
  // several priors map to the same rounded cost. Reserve an observation, not
  // a win: it must still pass the same final DOM and compete on page cost.
  const incumbentScore = (p: typeof leading[number]) => p.option.priority +
    55 * (p.edge.end - c.start) - breakPenalty(p.intent.keepNext) -
    (prior?.shape === p.edge.shape ? 115 : 0) - 2 * c.continuation(p.edge.end);
  const incumbent = leading.filter(p => p.option.family === "source")
    .sort((a, b) => incumbentScore(b) - incumbentScore(a))[0];
  if (incumbent) incumbent.note.incumbent = true;
  // Type diversity is part of the structural shortlist. Otherwise a series
  // of high-priority display sizes can consume every trial at one break.
  const longest = Math.max(...leading.map(p => p.edge.end));
  const conservative = leading.find(p => p.edge.end === longest && !p.option.floor &&
    p.edge.size <= c.design.base * 1.5);
  const floor = leading.find(p => p.edge.end === longest && p.option.floor);
  const schedule = [...new Set([
    ...(incumbent ? [incumbent] : []), leading[0],
    ...distinct(leading, p => p.option.family).slice(0, 3),
    ...(conservative ? [conservative] : floor ? [floor] : []),
    ...distinct(leading, p => p.option.end).slice(0, 2),
    ...distinct(leading, p => p.option.shape).slice(0, 4),
    ...leading,
  ])];
  let feedback: typeof leading[number] | undefined;
  while (limits.measured < leadBudget && schedule.length) {
    const p: typeof leading[number] = feedback ?? schedule[0];
    schedule.splice(schedule.indexOf(p), 1);
    sample(p, false);
    feedback = undefined;
    if (limits.measured === leadBudget - 1 && floor && schedule.includes(floor) &&
        !leading.some(q => q.edge.end === longest && trials.has(q.edge.key))) {
      feedback = floor;
      continue;
    }
    if (arm === "B" || limits.measured > 3 || !schedule.length) continue;
    if (p.note.rejected) {
      // A child overflow invalidates the estimated room of its parent.
      // Retry at lower pressure with the same owners before moving a break.
      feedback = schedule.find(q => q.edge.end === p.edge.end && q.edge.size < p.edge.size &&
        q.option.family === p.option.family && !q.note.rejected && q.edge.size > c.design.base * 1.5) ??
        schedule.find(q => q.edge.end === p.edge.end && q.edge.size < p.edge.size &&
          q.option.family === p.option.family && !q.note.rejected);
    } else if ((p.note.blank ?? 0) > .68 || (p.note.occupied ?? 1) < .16) {
      feedback = schedule.find(q => q.edge.end === p.edge.end &&
        q.edge.shape !== p.edge.shape && q.edge.size >= p.edge.size && score(q) <= score(p) + 60);
    }
  }
  const feasible = leading.filter(p => trials.has(p.edge.key));
  if (probe && feasible.length) {
    const ranked = routes(feasible);
    const paths = [...ranked.values()].flatMap(route => route.path.slice(1, 2));
    const next = paths.map(edge => rest.find(p => p.edge === edge)).find(p => !!p);
    if (next) sample(next, true);
    else if (schedule.length) {
      const other = schedule.shift()!;
      sample(other, false);
      if (trials.has(other.edge.key)) feasible.push(other);
    }
  }
  const ranked = routes(feasible);
  const [best] = [...ranked.values()];
  const choice = best && feasible.find(p => p.edge === best.path[0]);
  if (!choice || !best) return { failed: true as const, measured: limits.measured, rejected, considered: limits.considered };
  const { markup, sources } = trials.get(choice.edge.key)!;
  if (latest !== markup) {
    limits.restore++;
    limits.measured++;
    if (!c.trial(markup) || physicalFailure(choice.intent, envelope, measureSurface(c.area, true)))
      return { failed: true as const, measured: limits.measured, considered: limits.considered,
        rejected: [...rejected, choice.option.grammar + " · 최종 복원 실패"] };
  }
  limits.final++;
  limits.measured++;
  const frontier: FrontierProof = {
    arm, from: c.start, to: choice.edge.end, limits, sources,
    intent: choice.intent, envelope, selected: choice.note,
    alternatives: [...leading, ...rest].filter(p => attempted.has(p.edge.key)).map(p => p.note),
    paths: best.path.map(({ from, end, shape, size, cost }) => ({ from, end, shape, size, cost })),
  };
  return { option: choice.option, markup, considered: limits.considered,
    frontier, measured: limits.measured, rejected, sampled: [...sampled], probes,
    continuation: best.cost - choice.edge.cost };
}
