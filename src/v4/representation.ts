import { diagramFrom, type DiagramSpec } from "../v2/atlas";
import { stable, type ReadingPlan } from "./reading";

export type Expression = ReadingPlan["units"][number] & {
  spec: DiagramSpec;
  benefit: number;
  reason: string;
};

// Visualizing a relation has a cost. A keyed column already gives the reader
// individual values. A distinct sequence, chronology or hierarchy adds an
// independent reading operation. The source itself always remains available.
export function expressions(plan: ReadingPlan, charts: boolean) {
  const options: Expression[] = [];
  for (const unit of plan.units) {
    const f = unit.fact;
    if(f.excerpt&&!unit.approved)continue;
    const spec = diagramFrom(unit.approved ? f.option : f);
    if (!spec || (!charts && (spec.family === "bar" || spec.family === "pie")))
      continue;
    const coverage = spec.labels.length;
    const benefit = unit.approved
      ? 1000
      : (unit.role === "focus" ? 32 : unit.repeated ? 0 : 24) +
        Math.min(coverage, 6);
    const reason =
      (unit.approved ? "직접 선택한 제안 · " : "") +
      f.rule +
      (unit.repeated
        ? " · 원표와 같은 값 대조"
        : plan.coView.length
          ? " · 원표에 없는 관계"
          : "");
    options.push({ ...unit, spec, benefit, reason });
  }
  // Competing projections in separate trial books have the same ordinal.
  // Only ambiguous keys need the extra dimension. Keep singleton keys intact.
  const families = new Set<string>();
  const shared = new Set<string>();
  for (const { spec } of options) {
    if (families.has(spec.family)) shared.add(spec.family);
    families.add(spec.family);
  }
  for (const option of options) {
    if (shared.has(option.spec.family))
      option.spec = { ...option.spec, assertion: option.id };
  }
  return options.sort(
    (a, b) =>
      b.benefit - a.benefit ||
      a.fact.start - b.fact.start ||
      stable(a.id, b.id),
  );
}
