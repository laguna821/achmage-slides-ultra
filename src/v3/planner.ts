import type { Block, Group } from "../v2/source";
import { plain } from "../v2/source";
import { semanticPretextEngine } from "../measurement/PretextMeasurementEngine";
import type { Design } from "../v2/presets";
import { isLabeled, type Density, type Preference } from "./semantic";

export interface LayoutNode {
  grammar: "grid" | "matrix" | "split" | "flow" | "feature" | "stack";
  spans: number[];
  score: number;
  estimatedHeight: number;
}
export interface LayoutDecision {
  density: Density;
  rule: string;
  grammar: string;
  considered: number;
  rejected: string[];
  measured: number;
  height: number;
  capacity: number;
}
export interface LayoutPlan {
  proposals?: import("../v4/proposals").Proposal[];
  resolved?: import("../v4/typography").ResolvedLayoutPlan;
  sequence?: import("./fit").Sequence;
  representation?: {
    mode: "text" | "visual" | "paired";
    reason: string;
    references: string[];
  };
  groupId: string;
  /** Source blocks composing this run, including continued paragraphs. */
  sourceIds: string[];
  /** Exact inclusive row ordinals within this page's table panel. */
  rowRange?: [number, number];
  decision: LayoutDecision;
  locked: boolean;
  provisional: boolean;
  boxes: number[][];
}
export interface Policy {
  density: Density;
  rule: string;
  pref: Preference;
}
export function sectionPolicy(
  group: Group,
  mode: Density,
  pref: Preference = {},
): Policy {
  const requested = pref.density ?? mode;
  const nodes = group.semantic?.nodes ?? [];
  const repeated = nodes.some((n, i) => {
    const b = group.blocks[i];
    if (b.kind === "table") return b.rows.length > 1;
    return n.role === "programs" || n.fields.length > 0;
  });
  const mixed =
    nodes.some((n) => n.observation?.shape) &&
    nodes.some((n) => n.observation?.axis);
  const structured = group.blocks.some(
    (b) => b.kind === "list" && b.items.length >= 6,
  );
  const focal =
    nodes.length === 1 &&
    (nodes[0].role === "question" ||
      nodes[0].role === "claim" ||
      nodes[0].role === "conclusion");
  const automatic = mixed
    ? "adaptive"
    : repeated || structured
      ? "dense"
      : focal && nodes[0].source.end - nodes[0].source.start < 155
        ? "sparse"
        : "adaptive";
  return {
    density: requested === "adaptive" ? automatic : requested,
    rule:
      requested !== "adaptive"
        ? "직접 설정"
        : mixed
          ? "원표와 도식의 비교 목적"
          : repeated
            ? "공통 필드와 비교 기준"
            : structured
              ? "여섯 항목 이상"
              : focal && automatic === "sparse"
                ? "단일 선언·질문"
                : "문단 길이와 문장 경계",
    pref,
  };
}
export const emptyDecision = (policy: Policy): LayoutDecision => ({
  density: policy.density,
  rule: policy.rule,
  grammar: "stack",
  considered: 0,
  rejected: [],
  measured: 0,
  height: 0,
  capacity: 0,
});

// Optimize page boundaries across the complete sequence. Costs are integer
// penalties for broken comparisons, short tails and uneven occupancy.
export function partition(
  weights: number[],
  target: number,
  limit: number,
  ordered: boolean,
) {
  const size = weights.length;
  const next = new Array<number>(size);
  const cost = new Array<number>(size + 1).fill(Infinity);
  cost[size] = 0;
  for (let at = size - 1; at >= 0; at--) {
    let sum = 0;
    for (let end = at; end < Math.min(at + limit, size); end++) {
      sum += weights[end];
      const n = end - at + 1;
      const fill = Math.max(n / limit, sum / target);
      const score =
        cost[end + 1] +
        Math.round(100 * (fill - 1) ** 2) +
        (fill > 1.35 ? 180 : 0) +
        (size > 1 && n === 1 ? 190 : 0) +
        (ordered ? 34 : 24);
      if (score <= cost[at]) {
        cost[at] = score;
        next[at] = n;
      }
    }
  }
  return next;
}
export function rankLayouts(
  items: string[],
  basic: number[],
  ordered: boolean,
  policy: Policy,
  d: Design,
  available: number,
) {
  const n = items.length,
    dense = policy.density === "dense",
    sparse = policy.density === "sparse";
  const labeled = items.every(isLabeled);
  const selected = new Map<string, LayoutNode>();
  const text = items.map(plain);
  const metrics = new Map<string, number>();
  const candidates: LayoutNode[] = [];
  const measure = (index: number, span: number, compact: boolean) => {
    const key = index + "." + span + "." + Number(compact);
    const cached = metrics.get(key);
    if (cached !== undefined) return cached;
    const size = d.base * (compact ? 1 : n <= 5 ? 1.3 : 1);
    const lines = semanticPretextEngine.measureText({
      text: text[index],
      font:
        (/<strong>/.test(items[index]) ? "700 " : "430 ") +
        size +
        "px " +
        d.font,
      maxWidth: Math.max(
        1,
        ((d.width + 22) * span) / 12 - 22 - (compact ? 54 : 76),
      ),
      lineHeight: size * 1.38,
      language: "mixed",
      wordBreak: "normal",
    }).lineCount;
    const height = Math.max(
      compact ? 70 : n <= 5 ? 294 : 154,
      Math.ceil(lines * size * 1.38) + (compact ? 44 : 112),
    );
    metrics.set(key, height);
    return height;
  };
  const add = (spans: number[], grammar: LayoutNode["grammar"]) => {
    const key = grammar + "/" + spans.join(",");
    if (selected.has(key) || selected.size >= 64 || spans.length !== n) return;
    const compact = grammar === "matrix" || grammar === "stack";
    let row = 0,
      h = 0,
      used = 0,
      slack = 0,
      columns = 0;
    const heights: number[] = [];
    spans.forEach((span, i) => {
      row += span;
      const block = measure(i, span, compact);
      h = Math.max(h, block);
      heights.push(block);
      if (row === 12) {
        columns = Math.max(columns, heights.length);
        used += h + (used ? 22 : 0);
        slack += heights.reduce((sum, v) => sum + h - v, 0);
        row = h = heights.length = 0;
      }
    });
    if (row) return;
    const space = used / Math.max(1, available);
    const penalty =
      Math.abs(space - (sparse ? 0.63 : dense ? 0.87 : 0.76)) * 175 +
      Math.max(0, space - 1) * 280 +
      slack / 30 +
      (labeled && !compact && dense ? 48 : 0) +
      (ordered && grammar !== "flow" ? 26 : 0) +
      (compact && !dense && !labeled ? 44 : 0) +
      (columns === 1 && n >= 4 ? 29 : 0);
    const option = {
      grammar,
      spans,
      score: Math.round(penalty * 100),
      estimatedHeight: used,
    };
    selected.set(key, option);
    if (used <= available * 1.32) candidates.push(option);
  };
  const classic = ordered ? "flow" : "grid";
  add(basic, classic);
  for (const cols of [1, 2, 3, 4]) {
    if (cols > n) break;
    const spans = items.map(
      (_, i) => 12 / Math.min(cols, n - Math.floor(i / cols) * cols),
    );
    if (cols <= 3) add(spans, cols === 1 ? "stack" : "matrix");
    if (cols > 1) add(spans, classic);
    if (cols === 2 && n % 2 === 0) {
      for (const ratio of [4, 5, 7, 8])
        add(
          items.map((_, i) => (i % 2 ? 12 - ratio : ratio)),
          "split",
        );
    }
    if (cols > 1 && (n - 1) % cols === 0)
      add([12, ...items.slice(1).map(() => 12 / cols)], "feature");
  }
  const id = (n: LayoutNode) => n.grammar + "-" + n.spans.join(".");
  candidates.sort((a, b) => a.score - b.score || (id(a) < id(b) ? -1 : 1));
  if (policy.pref.alternate && candidates.length > 1)
    candidates.push(candidates.shift()!);
  return {
    considered: selected.size,
    filtered: selected.size - candidates.length,
    options: candidates.slice(0, 8),
  };
}

export function preferenceFor(group: Group, prefs: Record<string, Preference>) {
  return group.semantic && !group.semantic.duplicate
    ? prefs[group.semantic.id]
    : undefined;
}
export function budgetFor(b: Extract<Block, { kind: "list" }>, policy: Policy) {
  return policy.density === "sparse"
    ? 4
    : policy.density === "dense"
      ? b.start === null
        ? 16
        : 12
      : 8;
}
