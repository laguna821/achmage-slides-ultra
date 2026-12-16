import type { Block } from "../v2/source";
import type { Representation } from "../v3/representation";
import type { Density } from "../v3/semantic";

type Segment = {
  /** Required reading area in lines of the full frame, including padding. */
  demand: number;
  graphic: boolean;
  table: boolean;
  keepAfter: boolean;
  readWithNext?: number;
  stop: boolean;
};
type State = { cost: number; end: number };

// The document resolver supplies confirmed local links. Their maximum
// break penalty is below the cost of an extra page.
export const breakPenalty = (weight = 0) => 25 * Math.max(0, Math.min(3, weight));
type Probe = { start: number; end: number; fit: boolean; height: number };

// Test real suffixes only at competing boundaries. A measurement counts
// against the same budget as the leading page and cannot commit a break.
export function measureSuffixes(
  ends: number[], available: number, cost: (end: number) => number,
  probe?: (at: number) => Probe | undefined,
) {
  const probes = new Map<number, Probe>();
  if (probe && ends.length > 1) {
    for (const end of ends) {
      const next = probe(end);
      if (next) probes.set(end, next);
      if (probes.size === 2) break;
    }
  }
  function remaining(end: number) {
    const next = probes.get(end);
    if (!next) return cost(end);
    if (!next.fit) return cost(end) + 125;
    return 125 + Math.round(60 * Math.max(0, .48 - next.height / available)) + cost(next.end);
  }
  return { probes: [...probes.values()], remaining };
}

// Shortest path over consecutive source intervals. A suffix from any break
// can always advance by a single safely split block. The suffix is an estimate,
// never authority to discard source or commit an unmeasured layout.
export function suffixes(parts: Segment[], capacity: number) {
  const n = parts.length;
  const dp = new Array<State>(n + 1);
  dp[n] = { cost: 0, end: n };
  for (let i = n - 1; i >= 0; i--) {
    let table = false,
      graphic = false,
      load = 0;
    let best = { cost: Infinity, end: i };
    for (let j = i; j < Math.min(n, i + 12); j++) {
      const part = parts[j];
      if (
        j > i &&
        (part.stop ||
          parts[i].stop ||
          (table && part.table) ||
          (graphic && part.graphic))
      )
        break;
      table ||= part.table;
      graphic ||= part.graphic;
      load += part.demand;
      if (j > i && load > capacity) break;
      const pages = Math.max(1, Math.ceil(load / capacity));
      const cost =
        pages * 125 +
        dp[j + 1].cost +
        (part.keepAfter ? 75 : breakPenalty(part.readWithNext)) +
        Math.round(60 * Math.max(0, 0.64 - load / (pages * capacity)));
      if (cost <= best.cost) best = { cost, end: j + 1 };
    }
    dp[i] = best;
  }
  return dp;
}

export function sectionCosts(
  blocks: Block[],
  choices: Map<Block, Representation>,
  width: (s: string) => number,
  frame: { width: number; height: number; base: number },
  density?: Density,
) {
  // The existing paginator retains its reference line budget. Experimental
  // terminal costs estimate the reading size, not the smallest permitted font.
  const ratio = density === "sparse" ? 1.85 : density === "adaptive" ? 1.42 : density === "dense" ? 1.18 : 1;
  const cap = frame.height / (frame.base * ratio * 1.48);
  return suffixes(
    blocks.map((b, i) => {
      const graphic = !!choices.get(b)?.spec;
      const table = b.kind === "table";
      const list = b.kind==="list" && !b.branches && b.items.length<=12;
      const stop = !((b.kind === "flow" && /^<p[ >]/.test(b.html)) || table || list);
      const demand = table
        ? (b.rows.length + 1) * 1.36
        : list
          ? b.items.reduce((n,x)=>n+Math.max(1,Math.ceil(width(x)/(frame.width-frame.base*3)))+.22,0)
        : b.kind === "flow"
          ? Math.max(1, Math.ceil(ratio * width(b.html) / frame.width)) +
            0.45 +
            (graphic ? cap * 0.27 : 0)
          : cap;
      const keepAfter =
        (graphic && blocks[i + 1]?.kind === "table") ||
        (table && !!choices.get(blocks[i + 1])?.spec);
      return { demand, graphic, table, keepAfter, stop, readWithNext: b.readWithNext };
    }),
    cap,
  );
}

/** Only the part beyond the explicit search horizon uses a scalar estimate.
 * Charge the same base page cost as the corresponding density policy. */
export function terminalCost(cost: number, density: Density) {
  return Math.round(cost * (density === "dense" ? 169 : density === "sparse" ? 104 : 135) / 125);
}
