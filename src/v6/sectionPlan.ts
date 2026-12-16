import type { LayoutPlan } from "../v3/planner";

/** One alternative covers a half-open interval in the original section.
 * Projected edges may price a suffix. Only a measured edge can be committed. */
export interface SectionEdge {
  key: string;
  from: number;
  end: number;
  shape: string;
  size: number;
  cost: number;
}
type Previous = Pick<SectionEdge, "shape" | "size">;
type Route = { cost: number; path: SectionEdge[] };

/** Use exactly the same predecessor in section costing and cache reuse,
 * even when the preceding page came from a different renderer. */
export function precedingLayout(
  plan: LayoutPlan | undefined, design: { base: number; width: number },
): Previous | undefined {
  if (!plan) return;
  const previous = plan.resolved?.frontier?.selected;
  if (previous) return { shape: previous.shape, size: previous.size };
  return {
    shape: plan.resolved?.components?.map(t => Math.round(6 * t.box[2] / design.width)).join("-")
      || plan.decision.grammar,
    size: plan.resolved?.typography.fontSize ?? design.base,
  };
}

function transition(a: Previous | undefined, b: Previous) {
  if (!a) return 0;
  // Avoid a run of identical tracks without buying variety at any price.
  const repeat = a.shape === b.shape ? 54 : 0;
  const jump = Math.abs(Math.log2(Math.max(1, a.size) / Math.max(1, b.size)));
  return repeat + Math.round(23 * Math.max(0, jump - .48));
}

/** A bounded DAG, not one best suffix per cursor. Keeping each successor
 * until its predecessor is known is essential: the cheapest continuation can
 * depend on the shape and typography of the page that leads into it. */
export function optimizeSection(
  options: SectionEdge[],
  start: number,
  terminal: (at: number) => number,
  previous?: Previous,
) {
  if (options.length > 64) throw Error("Section alternative limit exceeded");
  const groups = new Map<number, SectionEdge[]>();
  for (const edge of options) {
    if (edge.from < start || edge.end <= edge.from || !Number.isFinite(edge.cost)) continue;
    const list = groups.get(edge.from) ?? [];
    list.push(edge);
    groups.set(edge.from, list);
  }
  const suffix = new Map<number, Route[]>();
  for (const at of [...groups.keys()].sort((a, b) => b - a)) {
    const routes: Route[] = [];
    for (const edge of groups.get(at)!) {
      const rest = suffix.get(edge.end);
      let best: Route | undefined;
      let tail = rest ? Infinity : terminal(edge.end);
      for (const next of rest ?? []) {
        const cost = next.cost + transition(edge, next.path[0]);
        if (cost < tail) {
          best = next;
          tail = cost;
        }
      }
      if (Number.isFinite(tail)) routes.push({
        cost: edge.cost + tail + (at === start ? transition(previous, edge) : 0),
        path: [edge, ...(best?.path ?? [])],
      });
    }
    // A cursor whose complete family was rejected can only be a terminal
    // when explicitly allowed by the calling paginator.
    routes.sort((a, b) => a.cost - b.cost ||
      (a.path[0].key < b.path[0].key ? -1 : a.path[0].key === b.path[0].key ? 0 : 1));
    suffix.set(at, routes);
  }
  return new Map((suffix.get(start) ?? []).map(route => [route.path[0].key, route]));
}
