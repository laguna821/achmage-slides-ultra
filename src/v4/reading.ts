import type { RelationEvidence as Fact } from "./evidence";
import type { Block } from "../v2/source";
import { plain } from "../v2/source";

type Table = Extract<Block, { kind: "table" }>;
type Goal = "follow" | "locate" | "compare" | "order" | "lookup";
type Unit = {
  id: string;
  goal: Goal;
  fact: Fact;
  source: [number, number];
  repeated: boolean;
  approved: boolean;
  role: "focus" | "peer" | "support";
};
export interface ReadingPlan {
  units: Unit[];
  unresolved: Fact[];
  hierarchy: { parent: string; children: string[] }[];
  coView: string[];
  protectedGroups: [number, number][];
}
const compact = (s: string) => s.normalize("NFC").replace(/\s+/gu, "");
const literal = (s: string) =>
  compact(s).replace(/(?<=\d),(?=\d{3}(?:,|\D|$))/g, "");
const goal = {
  sequence: "follow",
  time: "order",
  hierarchy: "locate",
  comparison: "compare",
} as const;
export const stable = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Compare keyed observations, never an unordered set of numbers. Both the
// measure and the label must resolve unambiguously, including the unit.
function repeated(f: Fact, table?: Table) {
  if (!table || f.kind !== "comparison" || !f.observations?.length)
    return false;
  if (f.witness && table.node?.source.hash === f.witness.hash) return true;
  const values = f.observations;
  if (values.length !== f.labels.length) return false;
  const rows = new Map<string, string[]>();
  for (const row of table.rows) {
    const key = compact(plain(row[0]));
    if (rows.has(key)) return false;
    rows.set(key, row);
  }
  let matches = 0;
  for (let j = 1; j < table.head.length; j++) {
    const heading = compact(plain(table.head[j]));
    if (f.measure && compact(f.measure) !== heading) continue;
    if (
      f.labels.every((s, i) => {
        const cell = rows.get(compact(s))?.[j];
        return (
          cell !== undefined && literal(plain(cell)) === literal(values[i])
        );
      })
    )
      matches++;
  }
  return matches === 1;
}

// Evidence order is an implementation detail. Source order remains explicit.
export function readingPlan(
  facts: Fact[],
  table?: Table,
  allowed: string[] = [],
): ReadingPlan {
  const plan: ReadingPlan = {
    units: [],
    unresolved: [],
    hierarchy: [],
    coView: [],
    protectedGroups: [],
  };
  const index = new Map<string, Unit>();
  // A block owns at most one selected interpretation. If an old or malformed
  // preference names competing readings, require an explicit fresh choice.
  const selected = allowed.length
    ? facts.filter((f) =>
        f.status === "suggested" && f.option?.key && allowed.includes(f.option.key),
      )
    : [];
  for (const f of facts) {
    const approved = selected.length === 1 && f === selected[0];
    if (!approved && f.status !== "confirmed") {
      plan.unresolved.push(f);
      continue;
    }
    const id = JSON.stringify([
      f.start,
      f.end,
      f.kind,
      f.labels,
      f.observations,
      f.measure,
      f.condition,
      f.partition,
      f.branches,
      f.option?.key,
    ]);
    const prior = index.get(id);
    if (prior && stable(prior.fact.rule, f.rule) <= 0) continue;
    index.set(id, {
      id,
      goal: goal[f.kind],
      fact: f,
      source: [f.start, f.end],
      role: "peer",
      repeated: repeated(f, table),
      approved,
    });
  }
  const list = [...index.values()].sort(
    (a, b) =>
      a.fact.start - b.fact.start ||
      a.fact.end - b.fact.end ||
      stable(a.id, b.id),
  );
  plan.unresolved.sort(
    (a, b) => a.start - b.start || a.end - b.end || stable(a.rule, b.rule),
  );
  for (const u of list) {
    // Conflicting attributions of the very same assertion cannot both be
    // used as certain. Disjoint assertions in one paragraph remain independent.
    if (
      !u.approved &&
      list.some(
        (v) =>
          u !== v &&
          u.fact.start === v.fact.start &&
          u.fact.end === v.fact.end &&
          (v.approved ||
            (u.goal === v.goal &&
              JSON.stringify(u.fact.labels) === JSON.stringify(v.fact.labels) &&
              JSON.stringify(u.fact.observations) !==
                JSON.stringify(v.fact.observations))),
      )
    ) {
      plan.unresolved.push(u.fact);
      continue;
    }
    plan.units.push(u);
    plan.protectedGroups.push(u.source);
    if (table && u.repeated) plan.coView.push(u.id);
    if (u.fact.kind === "hierarchy") {
      const [parent, ...children] = u.fact.labels;
      plan.hierarchy.push({ parent, children }, ...(u.fact.branches ?? []));
    }
  }
  const active = plan.units.filter((u) => u.approved || !u.repeated);
  for (const u of plan.units) {
    u.role = u.approved
      ? "focus"
      : u.repeated && active.length
        ? "support"
        : active.length === 1
          ? "focus"
          : "peer";
  }
  return plan;
}
