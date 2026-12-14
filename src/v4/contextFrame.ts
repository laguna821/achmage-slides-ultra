import type { Block, Group } from "../v2/source";
import type { SourceNode } from "../v3/semantic";
import type { Passage } from "./binding";
import type { RelationEvidence } from "./evidence";
import { namedOwner } from "./ownership";

// A text-only projection cannot express voice, protection or approval state.
// Only unqualified evidence may be used in a second, wider source window.
// A table is a layout neighbour only, never a prose source for this window.
export function canJoinEvidence(b: Block): boolean {
  if (b.kind === "table") return true;
  const context = b.semantics;
  const graph = context?.graph;
  if (b.kind !== "flow" || !context || !graph || graph.unavailable || graph.callout)
    return false;
  return graph.units.length > 0 &&
    graph.units.every((u) => !u.guard && !u.fenced && u.task !== false && !u.voice) &&
    context.relations.every((r) => r.status === "confirmed");
}

// A callout is still rendered as a quotation. Only its direct, author-written
// paragraphs can supply opt-in evidence. Preserve every UTF-16 position,
// including CRLF, so an approval never attaches to a reconstructed string.
export function calloutFrame(raw: string, source: SourceNode) {
  if (source.token !== "blockquote_open") return;
  const title =
    /^ {0,3}>[ \t]*\[!([\w-]+)\][+-]?(?:[ \t]+([^\r\n]*))?(?:\r\n?|\n|$)/u.exec(
      raw,
    );
  if (
    !title ||
    !/^(?:note|info|tip|summary|abstract|tldr|hint|important|example|question|help|faq|todo|success|check|done|warning|caution|attention)$/iu.test(
      title[1],
    )
  )
    return;
  if (source.children.some((c) => c.token !== "paragraph_open")) return;
  const body = raw.slice(title[0].length);
  if (/^ {0,3}>[ \t]*(?:>|\[!)/mu.test(body)) return;
  const text =
    title[0].replace(/[^\r\n]/g, " ") +
    body.replace(/^ {0,3}>[ \t]?/gm, (marker) => " ".repeat(marker.length));
  return { type: title[1].toLowerCase(), title: title[2] ?? "", text };
}

// A quote can continue across adjacent paragraphs of the same owner. Mark
// intervening passages only once the closing delimiter has been observed.
// Projected text already excludes link destinations and literal code.
export function attributeQuotes(group: Group) {
  const pending = new Map<string, number>();
  const passages: Passage[] = [];
  const pairs: Record<string, string> = {
    "“": "”",
    "‘": "’",
    "「": "」",
    "『": "』",
    '"': '"',
  };
  for (const b of group.blocks) {
    const units = b.semantics?.graph?.units;
    const adjacent =
      b.kind === "flow" && b.node?.source.token === "paragraph_open";
    if (!adjacent || !units?.length) pending.clear();
    for (const u of units ?? []) {
      if (u.fenced || u.task === false) {
        pending.clear();
        continue;
      }
      if (
        passages.at(-1)?.owner !== u.owner ||
        passages.at(-1)?.parent !== u.parent
      )
        pending.clear();
      const end = passages.push(u) - 1;
      const local = pending.size ? undefined : namedOwner(u.value);
      for (const mark of u.value.matchAll(/[“”‘’「」『』"]/gu)) {
        if (local && mark.index >= local.start && mark.index < local.end) continue;
        const ch = mark[0],
          left = u.value[mark.index - 1] ?? "";
        const start = pending.get(ch);
        // English apostrophes and inch marks are not quote openers.
        if (
          ch === "’" &&
          /\p{Script=Latin}/u.test(left) &&
          (start === undefined ||
            /\p{Script=Latin}/u.test(u.value[mark.index + 1] ?? ""))
        )
          continue;
        if (ch === '"' && /\d/u.test(left) && start === undefined) continue;
        u.voice = "quotation";
        if (start !== undefined) {
          for (let i = start; i < end; i++) passages[i].voice = "quotation";
          pending.delete(ch);
        } else if (pairs[ch]) pending.set(pairs[ch], end);
      }
    }
    if (!adjacent) pending.clear();
  }
}

// The lexical model sees bounded sections. Only punctuation can start a
// claim. A hard wrap in an unbroken word or a clause has no such authority.
export function splitPassage(p: Passage): Passage[] {
  const limit = 2048;
  const { value, roots } = p;
  if (value.length <= limit) return [p];
  const sections: Passage[] = [];
  let from = 0;
  let partial = false;
  const append = (to: number, hard: boolean) => {
    const slice = value.slice(from, to);
    const start = from + slice.length - slice.trimStart().length;
    const end = from + slice.trimEnd().length;
    if (end > start) {
      sections.push({
        ...p,
        value: value.slice(start, end),
        roots: roots.slice(start, end),
        start: roots[start],
        end: roots[end - 1] + 1,
        clauses: [],
        terms: [],
        guard: p.guard ?? (hard || partial ? "fragment" : undefined),
      });
    }
    from = to;
    partial = hard;
  };
  while (from < value.length) {
    let stop = Math.min(value.length, from + limit);
    const slice = value.slice(from, stop);
    const cuts = Array.from(
      slice.matchAll(/[,，;；:：](?=\s)/gu),
      (m) => m.index + 1,
    );
    // Keep a short coordinated tail together after a long lead-in.
    const boundary = cuts.find((c) => c > limit / 2) ?? cuts.at(-1);
    if (boundary && (stop < value.length || partial || boundary > limit / 2)) {
      append(from + boundary, false);
    } else if (stop === value.length) {
      append(stop, false);
    } else {
      const space = slice.lastIndexOf(" ");
      if (space > limit / 2) stop = from + space;
      if ((value.charCodeAt(stop) & 0xfc00) === 0xdc00) stop--;
      append(stop, true);
    }
  }
  return sections;
}

// Extend only a unique, already established child. If two declarations would
// create a back edge or a second owner, neither partial tree is safe to draw.
export function connectTrees(g: Group) {
  type Entry = { f: RelationEvidence; block: number; from: number; to: number };
  const entries: Entry[] = [];
  for (const [block, b] of g.blocks.entries()) {
    if (b.kind !== "flow" || !b.node || b.node.role === "quote") continue;
    for (const f of b.semantics?.relations ?? []) {
      if (f.kind !== "hierarchy" || f.status !== "confirmed" || f.through)
        continue;
      const units = b.semantics?.graph?.units ?? [];
      const from = units.findIndex((u) => u.end > f.start);
      let to = from;
      while (to >= 0 && units[to + 1]?.start < f.end) to++;
      if (from >= 0) entries.push({ f, block, from, to });
    }
  }
  const key = (s: string) => s.normalize("NFC").trim().toLowerCase();
  for (let i = 0; i < entries.length; i++) {
    const a = entries[i],
      root = a.f;
    const known = new Map(root.labels.map((s) => [key(s), s]));
    const parents = new Set([key(root.labels[0])]);
    for (const branch of root.branches ?? []) {
      parents.add(key(branch.parent));
      for (const child of branch.children) known.set(key(child), child);
    }
    const origin = g.blocks[a.block].node!.source.start;
    let last = a;
    while (i + 1 < entries.length) {
      const b = entries[i + 1],
        child = b.f;
      const parent = known.get(key(child.labels[0]));
      const left = g.blocks[last.block].semantics!.graph!.units;
      const right = g.blocks[b.block].semantics!.graph!.units;
      if (
        !parent ||
        b.block - a.block >= 7 ||
        b.block - last.block > 1 ||
        (last.block === b.block
          ? b.from !== last.to + 1
          : last.to !== left.length - 1 || b.from !== 0) ||
        left[last.to].owner !== right[b.from].owner
      )
        break;
      const branches = [
        { parent, children: child.labels.slice(1) },
        ...(child.branches ?? []),
      ];
      for (const branch of branches) {
        if (
          parents.has(key(branch.parent)) ||
          branch.children.some((s) => known.has(key(s)))
        )
          root.status = "rejected";
        parents.add(key(branch.parent));
        for (const item of branch.children) known.set(key(item), item);
      }
      const offset = g.blocks[b.block].node!.source.start - origin;
      root.branches = [...(root.branches ?? []), ...branches];
      root.support!.push(
        ...child.support!.map((s) => ({
          start: s.start + offset,
          end: s.end + offset,
        })),
      );
      root.end = child.end + offset;
      if (b.block > a.block) root.through = b.block - a.block;
      const siblings = g.blocks[b.block].semantics!.relations;
      siblings.splice(siblings.indexOf(child), 1);
      last = b;
      i++;
    }
  }
}
