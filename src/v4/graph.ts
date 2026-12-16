import type {Arm} from "../v6/experiment";
import {indexTables} from "../v6/readings";
import {triangulate,type Observations} from "../v6/triangulation";
import { framePassage } from "../v6/clauses";
import { resolveSection } from "../v6/resolve";
import { liftProposition } from "../v6/spans";
import {inlineOffset} from "../v5/semantic";
import type { Block, Group } from "../v2/source";
import type { SemanticSpan, RelationEvidence } from "./evidence";
import { reject, suggest, relations, shiftFact } from "./evidence";
import { attributeQuotes, connectTrees, splitPassage } from "./contextFrame";
import type { SourceNode } from "../v3/semantic";
import {
  align,
  assemble,
  interpret,
  type Passage,
} from "./binding";
import { tagPassages, LEX_VERSION, type Lexeme } from "./language";
import { coordinate } from "./coordination";
import {
  bindIntroduction,
  resolveGrounding,
  type Resolution,
} from "./grounding";
import { collectiveDates, dateFields } from "./chronology";
import { bindTableWitnesses } from "./tableEvidence";

type Bound = Pick<Passage, "start" | "end">;
export interface DocumentGraph {
  version: string;
  callout?: string;
  units: Passage[];
  links: Array<{
    from: number;
    to: number;
    type:
      | "member"
      | "describes"
      | "precedes"
      | "compares"
      | "illustrates"
      | "supports";
  }>;
  unavailable?: boolean;
}
const cache = new Map<string, Lexeme[]>();
const pendingCapacity = 2400;
let cacheSize = 0;
export function forgetWords() {
  cache.clear();
  cacheSize = 0;
}
async function analyze(passages: Passage[], signal?: AbortSignal) {
  const results = new Map<string, Lexeme[]>();
  const fresh = new Set<string>();
  for (const u of passages) {
    const key = u.value;
    if (!key || u.fenced || u.task === false || !/\p{L}/u.test(key)) continue;
    // Visibility and protection are the input boundary. An earlier detector
    // cannot predict which units carry arguments for a subsequent clause.
    const hit = cache.get(key);
    if (hit) results.set(key, hit);
    else fresh.add(key);
  }
  if (fresh.size) {
    const list = [...fresh],
      words = await tagPassages(list, signal);
    signal?.throwIfAborted();
    if (words.length !== list.length) throw Error("Unaligned language result");
    for (let i = 0; i < list.length; i++) {
      const key = list[i],
        tags = words[i];
      if (
        !tags.every(
          (t) => t.start >= 0 && t.end >= t.start && t.end <= key.length,
        )
      )
        continue;
      results.set(key, tags);
      if (!cache.has(key)) {
        cache.set(key, tags);
        cacheSize += tags.length;
      }
      while (cache.size > pendingCapacity || cacheSize > 46000) {
        const oldest: unknown = cache.keys().next().value;
        if (typeof oldest !== "string") break;
        cacheSize -= cache.get(oldest)!.length;
        cache.delete(oldest);
      }
    }
  }
  for (const p of passages) {
    const lex = p.fenced || p.task === false ? undefined : results.get(p.value);
    // Untagged passages still supply hard separation and scope. Keep
    // one empty proposition so an unrelated sentence breaks a run.
    if (!lex) {
      if (!p.fenced && p.task !== false)
        p.clauses = [
          { start: p.start, end: p.end, guard: p.guard, dependencies: [] },
        ];
      continue;
    }
    p.terms = align(lex);
    if (withdrawsClaim(p)) p.guard="withdrawn";
    if (!p.guard && collectiveDates(p.value, p.terms)) p.guard = "collective";
    interpret(p);
  }
}

// Operators govern an assertion, even when the recognizer only lifted
// the arrow or dates inside its complement. Require a predicate, so
// category labels or an inventory of nouns are not silently censored.
const withdrawal = new Set(["reject","retract","cancel","omit","deny","exclude","withdraw","invalidate","dispute","refute","reverse"]);
const withdrawalStem = new Set(["취소","반려","폐기","철회","거부","폐지","중단","배제","부정","기각","파기"]);
function withdrawsClaim(p: Passage) {
  return p.terms.some((t,i,ts) => {
    if (t.tag==="VERB" && withdrawal.has(t.lemma.toLowerCase()))
      return i>0 && !/^(?:CCONJ|PUNCT|X)$/u.test(ts[i-1].tag);
    const right=ts[i+1];
    return withdrawalStem.has(t.lemma) && right &&
      /^(?:XSV|VV|VCP)$/u.test(right.tag) && right.start-t.end<=1;
  });
}

interface RangeInfo extends Bound {
  parent?: number;
  protected: boolean;
  task?: boolean;
}
function ownership(root: SourceNode, raw: string, callout?: string) {
  const regions: RangeInfo[] = [];
  function visit(
    node: SourceNode,
    parent?: number,
    restricted = false,
    blocked = false,
  ) {
    const offset = node.start - root.start;
    if (node.token === "list_item_open") {
      const marker = /^\s*(?:[-+*]|\d+[.)])\s+(?:\[([ xX])\]\s+)?/.exec(
        raw.slice(offset, node.end - root.start),
      );
      const start = offset + (marker?.[0].length ?? 0);
      blocked ||= marker?.[1] === " ";
      regions.push({
        start,
        end: node.end - root.start,
        parent,
        protected: restricted,
        task: blocked ? false : marker?.[1] === undefined ? undefined : true,
      });
      parent = start;
    }
    const skip =
      restricted ||
      (node.token === "blockquote_open" && !(node === root && callout)) ||
      node.token === "code_block" ||
      node.token === "fence";
    if (skip)
      regions.push({
        start: offset,
        end: node.end - root.start,
        parent,
        protected: true,
      });
    else for (const child of node.children) visit(child, parent, skip, blocked);
  }
  visit(root);
  return regions;
}
function lift(unit: SemanticSpan, clip: number) {
  const roots: number[] = [];
  let value = "";
  for (const piece of unit.inline) {
    const label = piece.value;
    const d=inlineOffset(piece);
    const base = piece.start + Math.max(0, d);
    const shift = Math.max(0, clip - base);
    for (let i = shift; i < label.length; i++) {
      value += label[i];
      roots.push(base + i);
    }
  }
  const left = value.length - value.trimStart().length;
  const text = value.trim();
  return { value: text, roots: roots.slice(left, left + text.length) };
}
type Narrow = (s: string) => string | undefined;
type Input = {
  block: Block;
  raw: string;
  units: SemanticSpan[];
  blocked?: boolean;
  owner?: number;
  callout?: string;
};
const captionOnly = new WeakSet<Passage>();
export function structure(
  input: Input,
  block: number,
  guard: Narrow,
): DocumentGraph {
  const { units, raw, block: b } = input;
  const regions = ownership(b.node!.source, raw, input.callout);
  const result: DocumentGraph = { version: LEX_VERSION, units: [], links: [] };
  if (input.callout) result.callout = input.callout;
  for (const u of units) {
    const region = [...regions]
      .reverse()
      .find(
        (r) =>
          (u.start >= r.start && u.start < r.end) ||
          (u.start <= r.start && u.end > r.start),
      );
    const clip = Math.max(u.start, region?.start ?? 0);
    const x = lift(u, clip);
    if (!x.value) continue;
    const opaque = region?.protected || u.kind === "cell" ||
      (b.node?.role === "quote" && !input.callout);
    const fenced = opaque || u.kind === "caption";
    let scope = guard(x.value);
    if (scope === "qualified" && /\bmay\b/iu.test(x.value)) {
      let raw = x.value;
      for (const date of dateFields(x.value).reverse())
        if (date.valid)
          raw = raw.slice(0, date.start) + " " + raw.slice(date.end);
      scope = guard(raw);
    }
    const unit: Passage = {
      ...x,
      start: clip,
      end: u.end,
      block,
      terms: [],
      clauses: [],
      guard: scope,
      task: input.blocked ? false : region?.task,
      parent: region?.parent,
      item: region?.start,
      owner: input.owner,
      voice: input.callout ? "callout" : undefined,
      fenced,
    };
    if (region?.parent !== undefined)
      result.links.push({ from: region.parent, to: clip, type: "member" });
    const split=splitPassage(unit);
    if(!opaque&&u.kind==="caption")for(const part of split)captionOnly.add(part);
    result.units.push(...split);
  }
  if (b.kind === "list" && b.semantics) {
    // A list marker is structural metadata. Feed the original Markdown
    // between markers to the same recognizer as a paragraph. Group only
    // adjacent sentences of one item and never cross an intervening child.
    for (let i = 0; i < result.units.length; i++) {
      const first = result.units[i];
      if (first.fenced || first.task === false || first.item === undefined)
        continue;
      let last = first;
      while (
        result.units[i + 1]?.item === first.item &&
        !result.units[i + 1].fenced
      )
        last = result.units[++i];
      const offset = first.start;
      for (const f of relations(raw.slice(offset, last.end))) {
        b.semantics.relations.push(shiftFact(f,offset));
      }
    }
  }
  return result;
}

const intersect = (a: Bound, b: Bound) => a.start < b.end && b.start < a.end;
const hash = (f: RelationEvidence) =>
  JSON.stringify([f.kind, f.labels,
    // The pie codec stores the percent unit on the chart; bars carry it
    // with each value. Compare their semantic quantities, not codec bytes.
    f.partition ? f.observations?.map(x=>x.endsWith("%")?x:x+"%") : f.observations,
    f.measure]);

// Multiple bindings of the very same observations are alternatives. A
// shorter prefix, a table witness or an already rejected assertion must
// never be promoted as the other reading.
function reconcile(prior: RelationEvidence, fact: RelationEvidence) {
  if (prior.start !== fact.start || prior.end !== fact.end) return false;
  if (hash(prior) === hash(fact)) {
    prior.support = fact.support;
    return false;
  }
  if (
    prior.status !== "confirmed" ||
    fact.status !== "confirmed" ||
    prior.witness ||
    prior.through ||
    fact.through ||
    prior.kind !== "comparison" ||
    !fact.observations?.length ||
    fact.observations.length !== prior.observations?.length ||
    (JSON.stringify(prior.labels) === JSON.stringify(fact.labels) &&
      JSON.stringify(prior.observations) === JSON.stringify(fact.observations))
  )
    return false;
  suggest(prior, "수치와 대상의 대응 확인 필요");
  suggest(fact, "수치와 대상의 대응 확인 필요");
  return true;
}
const embeddedQuestion =
  /\b(?:whether|if|why|how|which|whose|where|when|what)\b|(?:인지|는지|ㄴ지)\s*(?:묻|물|검토|확인|의문)/iu;
const refutation =
  /\b(?:hypothetical|fabricated|not true|incorrect|invalid|false|only an example|rejected|inaccurate|untrue)\b|(?:틀렸|틀린|사실이 아니|사실과 다르|거짓|반례|가정이다)/iu;
function whole(p: Passage, source: SourceNode) {
  const offset = source.start;
  const cv = (v: number) => v + offset;
  return {
    ...p,
    start: cv(p.start),
    end: cv(p.end),
    item: p.item === undefined ? undefined : cv(p.item),
    parent: p.parent === undefined ? undefined : cv(p.parent),
    roots: p.roots.map(cv),
    clauses: p.clauses.map((c) => liftProposition(c,offset)),
  };
}

// A nominal modifier describes its own noun. It cannot on its own retract
// the preceding sentence. Introductions ending with a colon keep their
// independent scope over the following group.
function predicateDenial(u: Passage) {
  const hit = refutation.exec(u.value);
  if (!hit) return false;
  const end = hit.index + hit[0].length;
  const tags = u.terms.filter((t) => t.start < end && t.end > hit.index);
  const right = u.terms.find((t) => t.start >= end);
  const modifier =
    tags.some((t) => t.tag === "ETM" || t.tag === "ADJ") &&
    right &&
    /^(?:NNG|NNP|NOUN|PROPN)$/.test(right.tag);
  return !modifier;
}
const introduction =
  /[:：]$|^(?:for example|for instance|suppose|assume|가정하자|예를 들어|예컨대|가령)[.。!]?$/iu;
// Attach explicit introductions and retractions to their immediately
// adjoining assertions. A paragraph boundary alone cannot cancel scope.
function qualify(g: Group) {
  let previous: Passage | undefined;
  for (const b of g.blocks) {
    const units = b.semantics?.graph?.units;
    if (
      !units?.length ||
      previous?.owner !== units[0].owner ||
      previous?.voice !== units[0].voice
    )
      previous = undefined;
    // A qualifier introducing a block scopes all of its parallel children.
    const scoped = previous?.guard && introduction.test(previous.value);
    for (const u of units ?? []) {
      if (previous?.voice !== u.voice || previous?.parent !== u.parent)
        previous = undefined;
      if (scoped) u.guard = "introduced";
      if (u.fenced || u.task === false) {
        previous = undefined;
        continue;
      }
      if (refutation.test(u.value)) {
        u.guard = "refutation";
        if (previous && !/[:：]$/u.test(u.value) && predicateDenial(u))
          previous.guard = "withdrawn";
      }
      if (previous?.guard && introduction.test(previous.value))
        u.guard = "introduced";
      previous = u;
    }
  }
}
export async function analyzeGroups(groups: Group[], signal?: AbortSignal, source?: string, arm:Arm="A") {
  for (const g of groups) attributeQuotes(g);
  const pool:Observations|undefined=arm==="A"||source===undefined?undefined:
    {surface:new Map(),grounded:new Map(),index:new Map(),joins:[],captions:new Set()};
  const all = groups.flatMap((g) =>
    g.blocks.flatMap((b) => b.semantics?.graph?.units ?? []),
  );
  try {
    // While the language worker tags passages, collect evidence with no lexical dependency.
    const tagged=analyze(all,signal);
    if(pool){
      if(arm==="D"){
        pool.index=indexTables(groups,source!);
        for(const u of all)if(captionOnly.has(u))pool.captions.add(u);
      }
      for(const g of groups)for(const b of g.blocks)
        if(b.semantics?.relations.length)pool.surface.set(b,structuredClone(b.semantics.relations));
    }
    await tagged;
  } catch (e) {
    signal?.throwIfAborted();
    if (e instanceof Error && e.name === "AbortError") throw e;
    for (const g of groups)
      for (const b of g.blocks)
        if (b.semantics?.graph) {
          b.semantics.graph.unavailable = true;
          for (const f of b.semantics.relations) reject(f);
        }
    return;
  }
  for (const g of groups) {
    qualify(g);
    // Scope applies to *all* producers, including the original rule engines.
    // A dependent question is not an assertion of its embedded proposition.
    for (const b of g.blocks) {
      const sem = b.semantics;
      if (!sem?.graph) continue;
      for (const u of sem.graph.units) {
        const dependent =
          embeddedQuestion.test(u.value) &&
          u.terms.some((t) => /^(SCONJ|VERB|VV|EC|AUX)$/u.test(t.tag));
        if (dependent) u.guard = "dependent";
        if (source!==undefined && b.node) u.frames=framePassage(u,b.node.source.start);
        if (!u.guard && !u.fenced && u.task !== false && u.terms.length)
          coordinate(u, sem.relations);
        if (!u.guard && !u.fenced && u.task !== false) continue;
        for (const f of sem.relations)
          if (
            f.status !== "rejected" &&
            intersect(f, u) &&
            // A confirmed conditional diagram already displays its branch.
            // A separate denial, lead-in or withdrawal still overrides it.
            !(
              u.guard === "qualified" &&
              (f.condition !== undefined || f.status === "suggested") &&
              !u.fenced &&
              u.task !== false
            )
          )
            reject(f);
      }
    }
    const windows: Passage[][] = [];
    const lists = new Map<Passage, Resolution>();
    let segment: Passage[] = [];
    function flush() {
      if (segment.length) windows.push(segment);
      segment = [];
    }
    for (const [i, b] of g.blocks.entries()) {
      const graph = b.semantics?.graph;
      if (!graph || !b.node || b.kind === "table") {
        flush();
        continue;
      }
      if (b.node.role === "quote" || b.kind === "list") flush();
      const lifted = graph.units.map((p) => whole(p, b.node!.source));
      for (const [index, next] of lifted.entries()) {
        const p = graph.units[index];
        if (p.fenced || p.task === false || !p.clauses.length) {
          flush();
          continue;
        }
        // Read the full list, including unavailable and unchecked entries,
        // before splitting it into windows. A safe prefix cannot certify
        // a set whose remaining members are protected.
        if (/[:：]\s*$/u.test(next.value)) {
          let rest: Passage[] = [];
          if (b.kind === "flow" && index === lifted.length - 1) {
            const list = g.blocks[i + 1];
            const units = list?.semantics?.graph?.units;
            if (
              list?.kind === "list" &&
              list.node &&
              units &&
              units.length === list.items.length &&
              units.length <= 7
            )
              rest = units.map((q) => whole(q, list.node!.source));
          } else if (b.kind === "list" && next.item !== undefined) {
            for (const q of lifted.slice(index + 1, index + 9)) {
              if (q.parent !== next.item) {
                // Encountering a grandchild makes the apparent prefix
                // incomplete. Only a return to this item's own level ends it.
                if (q.parent !== next.parent) rest = [];
                break;
              }
              rest.push(q);
            }
          }
          const request = bindIntroduction(next, rest);
          if (request) lists.set(next, request);
        }
        const prev = segment.at(-1);
        if (
          prev &&
          (prev.voice !== next.voice ||
            prev.parent !== next.parent ||
            prev.owner !== next.owner ||
            prev.task !== next.task)
        )
          flush();
        segment.push(next);
      }
      if (
        b.kind !== "flow" ||
        !graph.units.length ||
        !g.blocks[i + 1]?.semantics?.graph
      )
        flush();
    }
    flush();
    for (const batch of windows) {
      const claims = resolveGrounding(batch);
      for (const p of batch) {
        const intro = lists.get(p);
        if (intro) claims.push(intro);
      }
      // Invalid complete series still own their arguments. A shorter
      // interpretation must not evade a cardinality or chronology conflict.
      const invalid = claims.flatMap(({ parts, reading }) => {
        if (!("invalid" in reading)) return [];
        const kind = reading.invalid;
        for (const p of parts)
          for (const f of g.blocks[p.block].semantics!.relations) {
            const origin = g.blocks[p.block].node!.source.start;
            if (
              f.kind === kind &&
              intersect(p, { start: f.start + origin, end: f.end + origin })
            )
              reject(f);
          }
        return [{ parts, kind }];
      });
      const candidates = [
        ...claims.flatMap(({ parts, reading }) =>
          "invalid" in reading
            ? []
            : [
                {
                  ...reading,
                  parts,
                  ranges: parts,
                  aligned: true,
                },
              ],
        ),
        ...assemble(batch).map((x) => ({ ...x, aligned: false })),
      ];
      for (const candidate of candidates) {
        const { parts, ranges, aligned, review, ...proof } = candidate;
        const lo = parts[0],
          hi = parts.at(-1)!;
        const b = g.blocks[lo.block],
          sem = b.semantics!,
          graph = sem.graph!;
        const origin = b.node!.source.start;
        if (hi.block - lo.block >= 7) continue;
        if (
          invalid.some(
            (x) =>
              x.kind === proof.kind && parts.some((p) => x.parts.includes(p)),
          )
        )
          continue;
        const scope = parts.some((p) => p.guard);
        const support = ranges.map((p) => ({
          start: p.start - origin,
          end: p.end - origin,
        }));
        const fact: RelationEvidence = {
          ...proof,
          start: support[0].start,
          end: support[support.length - 1].end,
          support,
          status: scope ? "rejected" : "confirmed",
          ...(hi.block > lo.block ? { through: hi.block - lo.block } : {}),
        };
        if (review) suggest(fact, review);
        if(pool){
          const items=pool.grounded.get(b)??[];
          items.push(structuredClone(fact));
          pool.grounded.set(b,items);
        }
        // Compare on the document axis. A later block can own an earlier
        // local match, a protected assertion or an incompatible witness.
        const occupied = g.blocks
          .slice(lo.block, hi.block + 1)
          .flatMap((block) => {
            const offset = block.node!.source.start - origin;
            const list = block.semantics!.relations;
            return list.flatMap((r) => {
              const span = { start: r.start + offset, end: r.end + offset };
              return intersect(fact, span) ? [{ r, list, span }] : [];
            });
          });
        if (scope)
          for (const { r } of occupied) if (r.kind === fact.kind) reject(r);
        const conflicts = occupied.filter(
          ({ r }) =>
            r.kind === fact.kind ||
            (aligned && fact.kind === "time" && r.kind === "sequence"),
        );
        const extendsOperands = (prior: RelationEvidence) => {
          if (
            prior.status !== "confirmed" ||
            prior.labels.length >= fact.labels.length
          )
            return false;
          const at = fact.labels.indexOf(prior.labels[0]);
          return (
            at >= 0 &&
            prior.labels.every(
              (x, i) =>
                fact.labels[i + at] === x &&
                fact.observations?.[i + at] === prior.observations?.[i],
            )
          );
        };
        const recoversMissingFields = (r: RelationEvidence, span: Bound) =>
          aligned &&
          r.status === "rejected" &&
          fact.kind === r.kind &&
          span.start === fact.start &&
          span.end === fact.end &&
          fact.labels.length === fact.observations?.length &&
          ((r.segmentation === "incomplete-date" && fact.kind === "time") ||
            (r.segmentation === "incomplete-quantity" &&
              fact.kind === "comparison" &&
              r.labels.length < fact.labels.length));
        if (
          fact.status === "confirmed" &&
          occupied.some(
            ({ r, span }) =>
              r.status !== "confirmed" && (r.kind===fact.kind || !fact.support?.length || !r.labels.length) && !recoversMissingFields(r, span),
          )
        )
          continue;
        if (
          conflicts.length &&
          fact.status === "confirmed" &&
          conflicts.every(
            ({ r, span }) =>
              !r.witness &&
              !r.branches &&
              !r.partition &&
              r.condition === undefined &&
              fact.start <= span.start &&
              fact.end >= span.end &&
              (extendsOperands(r) ||
                recoversMissingFields(r, span) ||
                (aligned &&
                  r.status === "confirmed" &&
                  r.kind !== "comparison")),
          )
        ) {
          for (const { list, r } of conflicts) list.splice(list.indexOf(r), 1);
          conflicts.length = 0;
        }
        if (conflicts.length) {
          // Independent producers agreeing on a relation share exact supports.
          // A second segmentation over the same operands is not a second
          // assertion. A disjoint clause of this kind remains eligible.
          if (
            conflicts.length === 1 &&
            conflicts[0].list === sem.relations &&
            reconcile(conflicts[0].r, fact)
          )
            sem.relations.push(fact);
          continue;
        }
        if (
          occupied.some(
            ({ r, list }) => list.includes(r) && r.status === "confirmed",
          )
        )
          continue;
        sem.relations.push(fact);
        graph.links.push({
          from: fact.start,
          to: fact.end,
          type:
            fact.kind === "hierarchy"
              ? "member"
              : fact.kind === "comparison"
                ? "compares"
                : "precedes",
        });
      }
    }
    for (const b of g.blocks) {
      const sem = b.semantics;
      if (!sem) continue;
      for (const f of sem.relations) {
        f.support ??= [{ start: f.start, end: f.end }];
        if (sem.graph?.callout) suggest(f, "콜아웃 본문");
        // Ordinals alone can enumerate names or colours. In the absence
        // of an explicit arrow or governing predicate they need review.
        if (f.kind === "sequence" && f.status === "confirmed" && sem.graph) {
          const parts = sem.graph.units.filter((u) => intersect(f, u));
          if (
            parts.length &&
            parts.every(
              (u) =>
                /^(?:first|second|next|then|finally|lastly|third)\b/iu.test(
                  u.value,
                ) &&
                !/[→⇒]/u.test(u.value) &&
                !u.clauses.some((c) => c.action),
            )
          )
            suggest(f, "동작이 확인되지 않은 순번");
        }
        if (
          sem.graph?.units.some(
            (u) => u.voice === "quotation" && intersect(f, u),
          )
        )
          suggest(f, "인용문");
      }
      sem.relations.sort(
        (a, b) =>
          a.start - b.start ||
          a.end - b.end ||
          (a.kind < b.kind ? -1 : a.kind > b.kind ? 1 : 0),
      );
    }
    connectTrees(g);
    bindTableWitnesses(g);
    if(pool)triangulate(g,groups.indexOf(g),source!,arm,pool);
    else if(source!==undefined)resolveSection(g,source);
  }
  return pool?.joins;
}
