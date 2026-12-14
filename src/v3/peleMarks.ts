import { parse } from "pele";

const effects: Record<string, string> = {
  flowchart: "route",
  sequence: "message",
  class: "members",
  state: "transition",
  er: "cardinality",
  pie: "orbit",
  gantt: "interval",
  gitGraph: "merge",
  mindmap: "branch",
  timeline: "event",
  journey: "score",
  xychart: "cross",
  quadrantChart: "project",
  requirement: "proof",
  c4: "boundary",
  sankey: "ribbon",
  block: "tile",
  packet: "bits",
  kanban: "column",
  architecture: "port",
  radar: "spoke",
  treemap: "parent",
  agentflow: "gate",
  usecase: "actor",
  railroad: "rail",
  treeView: "lineage",
  venn: "intersection",
  cynefin: "domain",
  wardley: "project",
  swimlane: "handoff",
  ishikawa: "bone",
  eventmodeling: "frame",
};
// Allow the numeric, three-field subset of Sankey in Unicode without translating labels.
// The mapping is internal. All exposed text is restored with DOM APIs after rendering.
export function normalizeSankey(source: string) {
  const labels = new Map<string, string>();
  if (
    !/^\s*sankey(?:-beta)?\s*\r?\n/i.test(source) ||
    !/[\u0080-\uffff]/.test(source)
  )
    return { source, labels };
  const lines = source.trim().split(/\r?\n/),
    result = [lines.shift()!];
  const key = (s: string) => {
    for (const [id, v] of labels) if (v === s) return id;
    const id = "V" + String(labels.size).padStart(5, "0") + "Q";
    labels.set(id, s);
    return id;
  };
  for (const row of lines) {
    if (!row.trim()) continue;
    const m = row
      .trim()
      .match(/^("[^"]+"|[^",]+)\s*,\s*("[^"]+"|[^",]+)\s*,\s*(\d+(?:\.\d+)?)$/);
    if (!m) return { source, labels: new Map<string, string>() };
    result.push(
      [
        key(m[1].trim().replace(/^"|"$/g, "")),
        key(m[2].trim().replace(/^"|"$/g, "")),
        m[3],
      ].join(","),
    );
  }
  return { source: result.join("\n"), labels };
}
type ModelField = Record<string, unknown>;
const fields = (t: unknown): ModelField[] =>
  (t instanceof Map
    ? Array.from((t as Map<unknown, unknown>).values())
    : Array.isArray(t)
      ? (t as unknown[])
      : []
  ).filter((q): q is ModelField => typeof q === "object" && q !== null);
const scalar = (x: unknown) =>
  typeof x === "string" || typeof x === "number" || typeof x === "boolean"
    ? String(x)
    : "";
const target = (x: unknown) =>
  typeof x === "object" && x !== null
    ? scalar((x as ModelField).id)
    : scalar(x);
export function bindPele(
  svg: Element,
  model: ReturnType<typeof parse>,
  labels: Map<string, string>,
) {
  const kind = svg.classList.contains("pele-swimlane")
    ? "swimlane"
    : model.type;
  if (!Object.hasOwn(effects, kind)) return;
  const m = model as unknown as ModelField;
  svg.setAttribute("data-viz", "pele:" + kind);
  const restore = (s: string) =>
    labels.size ? s.replace(/V\d{5}Q/g, (x) => labels.get(x) ?? x) : s;
  const find = (q: string) => Array.from(svg.querySelectorAll(q));
  if (labels.size)
    for (const el of find("text,tspan,[data-id],title,desc")) {
      for (const node of Array.from(el.childNodes))
        if (node.nodeType === 3) node.nodeValue = restore(node.nodeValue ?? "");
      if (el.hasAttribute("data-id"))
        el.setAttribute("data-id", restore(el.getAttribute("data-id")!));
    }
  const id = (el: Element) => el.getAttribute("data-id") || "";
  const infos = new Map<string, string>(),
    peers = new Map<string, Set<string>>();
  function pair(one: string, two: string) {
    if (!one || !two || one === two) return;
    for (const [x, y] of [
      [one, two],
      [two, one],
    ]) {
      if (!peers.has(x)) peers.set(x, new Set());
      peers.get(x)!.add(y);
    }
  }
  const put = (key: unknown, ...extra: unknown[]) => {
    const k = restore(scalar(key).trim());
    if (!k) return;
    infos.set(
      k,
      [k, ...extra.map((v) => (v == null ? "" : restore(scalar(v)).trim()))]
        .filter((v, i, z) => v && z.indexOf(v) === i)
        .join(" · "),
    );
  };
  let serial = 0;
  function bind(
    el: Element,
    k: string,
    label: string,
    fx = effects[kind],
    group?: string,
  ) {
    el.setAttribute("data-vm", String(serial++));
    el.setAttribute("data-vk", k);
    el.setAttribute("data-vl", label);
    el.setAttribute("data-ve", fx);
    if (group) el.setAttribute("data-vg", group);
    el.setAttribute("role", "img");
    el.setAttribute("aria-label", label);
  }
  if (kind === "xychart") {
    const series = find(".pele-plot>.pele-series");
    const plots = fields(m.plots);
    if (plots.length !== series.length) return;
    for (const [j, p] of plots.entries()) {
      const data = p.data as [string | number, number][];
      const points = Array.from(
        series[j].querySelectorAll(p.type === "bar" ? "rect" : "circle"),
      );
      if (
        !Array.isArray(data) ||
        data.length !== points.length ||
        !data.every(([x, y]) => x != null && Number.isFinite(y))
      )
        continue;
      const horizontal = m.orientation === "horizontal";
      const pos = points.map((e) =>
        Number(
          e.getAttribute(
            horizontal
              ? p.type === "bar"
                ? "y"
                : "cy"
              : p.type === "bar"
                ? "x"
                : "cx",
          ),
        ),
      );
      if (pos.some((x, i) => !Number.isFinite(x) || (i && x <= pos[i - 1])))
        continue;
      for (const [i, e] of points.entries()) {
        const [axis, value] = data[i];
        bind(
          e,
          j + "/" + i,
          [p.title || p.type, axis, value].join(" · "),
          "cross",
          String(axis),
        );
      }
    }
    return;
  }
  const es = find(".pele-edge[data-id],.pele-sankey-link[data-id]");
  const relations = fields(
    m.relations ??
      m.relationships ??
      m.rels ??
      m.edges ??
      m.messages ??
      m.links,
  );
  const entities = new Map(
    fields(m.entities).map((q) => [
      String(q.id),
      String(q.name ?? q.label ?? q.id),
    ]),
  );
  for (const [i, r] of relations.entries()) {
    let x = restore(
      target(
        r.id1 ?? r.start ?? r.from ?? r.entityA ?? r.lhsId ?? r.src ?? r.source,
      ),
    );
    let y = restore(
      target(
        r.id2 ?? r.end ?? r.to ?? r.entityB ?? r.rhsId ?? r.dst ?? r.target,
      ),
    );
    if (!x || !y) continue;
    if (kind === "er") {
      x = entities.get(x) ?? x;
      y = entities.get(y) ?? y;
    }
    pair(x, y);
    const k =
      kind === "sequence"
        ? "i" + scalar(r.id)
        : r.id
          ? scalar(r.id)
          : es.length === relations.length
            ? id(es[i])
            : "";
    if (k && es.some((e) => id(e) === k)) {
      pair(k, x);
      pair(k, y);
      const card = r.relSpec as ModelField | undefined;
      put(
        k,
        x + " · " + y,
        r.message ?? r.relationTitle ?? r.label ?? r.roleA ?? r.text,
        typeof r.type === "string" ? r.type : "",
        card?.cardA,
        card?.cardB,
        r.value,
      );
    }
  }
  const tree = (r: ModelField, parent = "", path: string[] = []): void => {
    const key = target(r.nodeId ?? r.name ?? r.text);
    if (!key) return;
    pair(parent, key);
    put(key, [...path, key].join(" › "), r.value);
    for (const child of fields(r.children)) tree(child, key, [...path, key]);
  };
  if (
    kind === "mindmap" ||
    kind === "treeView" ||
    kind === "ishikawa" ||
    kind === "treemap"
  ) {
    const roots =
      kind === "mindmap"
        ? fields(m.nodes).filter((n) => !n.level)
        : kind === "treemap"
          ? fields(m.roots)
          : [m.root as ModelField];
    for (const r of roots) if (r) tree(r);
    if (kind === "ishikawa")
      for (const e of find(".pele-ishikawa-causes text")) {
        const k = e.textContent?.trim() ?? "";
        if (infos.has(k)) bind(e, k, infos.get(k)!, "bone");
      }
  }
  if (kind === "pie" && m.sections instanceof Map) {
    const sections = m.sections as Map<unknown, number>;
    const sum = Array.from(sections.values()).reduce(
      (s, x) => s + Number(x),
      0,
    );
    for (const [k, v] of sections) put(k, v + " / " + sum);
  }
  if (kind === "sequence")
    for (const q of fields(m.actors)) put(q.name ?? q.id, q.description);
  for (const q of fields(m.periods))
    put(q.text, (q.events as string[]).join(" · "));
  for (const q of fields(m.tasks)) {
    const k = target(q.id ?? q.task);
    pair(k, target(q.section));
    put(k, q.task, q.section, q.score, q.people, q.rawStartTime, q.rawEndTime);
    if (Array.isArray(q.people))
      for (const who of q.people) pair(k, String(who));
  }
  for (const q of fields(m.commits)) {
    const k = target(q.id);
    pair(k, target(q.branch));
    for (const u of q.parents as string[]) pair(k, u);
    put(k, q.branch, q.message);
  }
  if (kind === "quadrantChart")
    for (const q of fields(m.points))
      put((q.text as ModelField)?.text, q.x, q.y);
  for (const q of fields(m.sections))
    if (q && q.items)
      for (const z of fields(q.items)) {
        pair(target(z.id), target(q.id));
        put(z.id, z.label, q.label);
      }
  for (const q of fields(m.curves)) {
    put(q.name, q.label, q.entries);
    for (const e of fields(m.axes)) pair(target(q.name), target(e.name));
  }
  for (const q of fields(m.subsets)) {
    const z = q.sets as string[];
    put(z.join("|"), q.label);
    for (const s of z) pair(z.join("|"), s);
  }
  for (const q of fields(m.domains))
    for (const l of fields(q.items)) pair(target(q.name), target(l.label));
  for (const e of find("[data-id]")) {
    const k = id(e),
      text = e.textContent?.trim();
    if (!k) continue;
    const cluster = e.parentElement?.closest(".pele-cluster[data-id]");
    if (cluster) pair(k, id(cluster));
    const label = infos.get(k) ?? (text && text !== k ? text + " · " + k : k);
    bind(
      e,
      k,
      label,
      e.classList.contains("pele-edge") ? "edge" : effects[kind],
    );
  }
  for (const e of find("[data-vk]")) {
    const near = peers.get(e.getAttribute("data-vk")!);
    if (near) e.setAttribute("data-vn", JSON.stringify(Array.from(near)));
  }
}
