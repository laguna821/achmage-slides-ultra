import { incompleteMarkdown } from "../v4/exportSource";
import { observe, type Observation } from "./composition";
import type MarkdownIt from "markdown-it";
import type { Block, Group } from "../v2/source";
import { digest } from "../v2/cache";

type Token = ReturnType<MarkdownIt["parse"]>[number];
export type Density = "adaptive" | "dense" | "sparse";
export interface Preference {
  density?: Density;
  alternate?: boolean;
  pinned?: boolean;
  hideAuto?: boolean;
  approved?: string[];
}
export interface SourceNode {
  start: number;
  end: number;
  token: string;
  hash: string;
  children: SourceNode[];
}
export interface SemanticEvidence {
  rule: string;
  start: number;
  end: number;
}
export interface SemanticNode {
  id: string;
  role:
    | "comparison"
    | "steps"
    | "definition"
    | "claim"
    | "question"
    | "evidence"
    | "quote"
    | "conclusion"
    | "programs"
    | "figure"
    | "heading";
  source: SourceNode;
  evidence: SemanticEvidence;
  fields: string[];
  observation?: Observation;
}
export interface SemanticRelation {
  type: "member" | "sequence" | "compare" | "supports" | "co-view";
  from: string;
  to: string;
}
export interface SemanticGroup {
  id: string;
  duplicate: boolean;
  nodes: SemanticNode[];
  relations: SemanticRelation[];
  provisional: boolean;
}
export interface Branch {
  title: string;
  children: string[];
}

// Cheap fingerprints identify source ranges only. Persistent adjustments and
// group identities use SHA-256 and ambiguous matches are never auto-attached.
function fingerprint(value: string) {
  let h = 2166136261;
  for (let i = 0; i < value.length; i++)
    h = Math.imul(h ^ value.charCodeAt(i), 16777619);
  return (h >>> 0).toString(16);
}
export function sourceMap(source: string, body: string, tokens: Token[]) {
  const offset = source.length - body.length;
  const lines = [offset];
  for (const match of body.matchAll(/\r\n?|\n/g))
    lines.push(offset + match.index + match[0].length);
  const spans = new Map<number, SourceNode>();
  const stack: { level: number; node: SourceNode }[] = [];
  tokens.forEach((t, i) => {
    if (t.nesting === -1) return;
    while (stack.length && stack[stack.length - 1].level >= t.level)
      stack.pop();
    const parent = stack[stack.length - 1]?.node;
    const start = t.map ? lines[t.map[0]] : parent?.start;
    const end = t.map ? (lines[t.map[1]] ?? source.length) : parent?.end;
    if (start === undefined || end === undefined) return;
    const node: SourceNode = {
      start,
      end,
      token: t.type,
      hash: fingerprint(t.map ? source.slice(start, end) : t.content),
      children: [],
    };
    if (t.type === "td_open" || t.type === "th_open")
      node.hash = fingerprint(tokens[i + 1]?.content ?? "");
    spans.set(i, node);
    parent?.children.push(node);
    if (t.nesting === 1) stack.push({ level: t.level, node });
  });
  return spans;
}

// Markdown-it intentionally discards body fields beyond header width. Restore
// the surplus before its inline pass, keeping escaping, math and link rules.
export function preserveCells(md: MarkdownIt) {
  md.core.ruler.before("inline", "asu-surplus", (state) => {
    if (!state.tokens.some((t) => t.type === "table_open")) return;
    const lines = state.src.split("\n");
    const out: Token[] = [];
    let row = -1,
      count = 0;
    for (const t of state.tokens) {
      if (t.type === "tr_open") {
        row = t.map?.[0] ?? -1;
        count = 0;
      }
      if (t.type === "td_open") count++;
      if (t.type === "tr_close" && count > 0 && row >= 0) {
        const raw = lines[row]
          .replace(/^(?:\s*>\s*)+/, "")
          .trim()
          .replace(/^\|/, "")
          .replace(/(?<!\\)\|$/, "");
        const extras = raw.split(/(?<!\\)\|/).slice(count);
        for (const cell of extras) {
          const a = new state.Token("td_open", "td", 1),
            b = new state.Token("inline", "", 0),
            c = new state.Token("td_close", "td", -1);
          a.level = c.level = t.level + 1;
          b.level = t.level + 2;
          b.content = cell.trim().replace(/\\\|/g, "|");
          b.children = [];
          out.push(a, b, c);
        }
      }
      out.push(t);
    }
    state.tokens = out;
  });
}
export const isLabeled = (v: string) =>
  /^(?:<p>\s*)?<strong>|^(?:<p>)?[^:<>\n]{1,32}[:：]\s*\S/.test(v.trim());
export function classify(
  b: Block,
  source: SourceNode,
  raw: string,
  plain: (v: string) => string,
): SemanticNode {
  let role: SemanticNode["role"] = "claim";
  let fields: string[] = [];
  if (b.kind === "table") {
    role = "comparison";
    fields = b.head;
  } else if (b.kind === "list") {
    const keys = b.items.map((item) =>
      Array.from(
        item.matchAll(
          /(?:^|<strong>|[·,;]\s*)([^<:：·,;\n]{1,18})(?:<\/strong>)?\s*[:：]/g,
        ),
        (m) => m[1].trim(),
      ),
    );
    fields = [...new Set(keys[0] ?? [])].filter((key) =>
      keys.every((row) => row.includes(key)),
    );
    role = b.branches
      ? "programs"
      : b.start !== null
        ? "steps"
        : fields.length
          ? "comparison"
          : b.items.every(isLabeled)
            ? "definition"
            : "evidence";
  } else if (b.kind === "code") role = "figure";
  else if (/^<h[1-6]/.test(b.html)) role = "heading";
  else if (/^<blockquote/.test(b.html)) role = "quote";
  else if (/(?:[?？]|까|는가|인가|나요|을지)[.。\s]*$/u.test(raw))
    role = "question";
  else if (/^\s*(?:따라서|결론|결국|요컨대|종합하면)/.test(raw))
    role = "conclusion";
  else if (/\d\s*(?:원|%|명|톤|건|개)/.test(raw)) role = "evidence";
  const observation = observe(b, plain);
  return {
    observation,
    id: source.token + "-" + source.hash,
    role,
    source,
    fields,
    evidence: {
      rule: [
        source.token,
        role,
        observation?.axis?.purpose,
        observation?.shape,
        observation?.cue,
      ]
        .filter(Boolean)
        .join("/"),
      start: source.start,
      end: source.end,
    },
  };
}
export async function connect(groups: Group[], source: string) {
  const seen = new Map<string, SemanticGroup>();
  for (const g of groups) {
    const id = await digest(
      JSON.stringify([g.cover ?? false, g.heading || g.name]),
    );
    const nodes = g.blocks.flatMap((b) => (b.node ? [b.node] : []));
    const ordinals = new Map<string, number>();
    for (const n of nodes) {
      const ordinal = ordinals.get(n.id) ?? 0;
      ordinals.set(n.id, ordinal + 1);
      n.id += "-" + ordinal;
    }
    // Opt-in choices belong to a single complete paragraph and its exact
    // relationship. Reordering a unique paragraph is safe. Repeated text,
    // multiple readings, and a changed claim require a new selection.
    const options = g.blocks.flatMap(
      (b) =>
        b.semantics?.relations.flatMap((r) => (r.option ? [r.option] : [])) ??
        [],
    );
    if (options.length)
      await Promise.all(
        g.blocks.map(async (b) => {
          if (
            b.kind !== "flow" ||
            !b.node ||
            !b.semantics ||
            b.semantics.relations.length !== 1
          )
            return;
          const r = b.semantics.relations[0];
          if (!r.option || r.status !== "suggested") return;
          const span = b.node.source;
          r.option.key = await digest(
            JSON.stringify([
              id,
              source.slice(span.start, span.end).trimEnd(),
              r.start,
              r.end,
              r.option.spec,
              r.option.branches,
            ]),
          );
        }),
      );
    if (options.length > 1) {
      const counts = new Map<string, number>();
      for (const { key } of options)
        if (key) counts.set(key, (counts.get(key) ?? 0) + 1);
      for (const option of options)
        if (option.key && counts.get(option.key) !== 1) delete option.key;
    }
    const relations: SemanticRelation[] = [];
    nodes.forEach((n, i) => {
      const b = g.blocks[i];
      relations.push({ type: "member", from: id, to: n.id });
      if (
        i &&
        (n.role === "comparison" ||
          n.role === "figure" ||
          nodes[i - 1].role === "heading" ||
          n.role === "conclusion")
      )
        relations.push({
          type: n.role === "conclusion" ? "supports" : "co-view",
          from: nodes[i - 1].id,
          to: n.id,
        });
      if (b.kind === "list" || b.kind === "table") {
        const count = b.kind === "table" ? b.rows.length : b.items.length;
        for (let k = 0; k < count; k++) {
          const child = n.id + "." + k;
          relations.push({
            type:
              n.role === "steps"
                ? "sequence"
                : n.role === "comparison"
                  ? "compare"
                  : "member",
            from: n.id,
            to: child,
          });
          if (b.kind === "list")
            b.branches?.[k].children.forEach((_, j) =>
              relations.push({
                type: "member",
                from: child,
                to: child + "." + j,
              }),
            );
        }
      }
    });
    const last = nodes[nodes.length - 1]?.source;
    // The source guard shared with preview, HTML and MP4 accepts both
    // legal GFM row endings. A section may own the unfinished tail only.
    const provisional =
      !!last && last.end === source.length && incompleteMarkdown(source);
    const prior = seen.get(id);
    if (prior) prior.duplicate = true;
    const sem: SemanticGroup = {
      id,
      duplicate: !!prior,
      nodes,
      relations,
      provisional,
    };
    g.semantic = sem;
    seen.set(id, sem);
  }
}
