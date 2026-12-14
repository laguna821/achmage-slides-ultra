import type { Block } from "../v2/source";
import { diagramFrom, validLabel, type DiagramSpec } from "../v2/atlas";
import type { RelationEvidence } from "./evidence";

/** Only this description crosses the boundary into the preview UI. */
export interface Proposal {
  key: string;
  source: string;
  description: string;
  reason: string;
  excerpt: string;
}
export interface BoundProposal {
  view: Proposal;
  fact: RelationEvidence;
}

// Project the same evidence in another form without guessing an extra
// relationship. In particular an uncertain list is never turned into a chain.
function alternate(spec: DiagramSpec): DiagramSpec | undefined {
  if (spec.family === "flowchart")
    return { ...spec, direction: spec.direction === "TD" ? "LR" : "TD" };
  const { values, labels, family } = spec;
  // The renderer uses an empty series for text-only panels. A heading may
  // introduce examples without asserting a parent/child relationship.
  if (family === "mindmap" && !spec.parents && labels.length <= 6)
    return { family: "bar", labels: labels.slice(1), values: [] };
  if (!values?.length || values.length !== labels.length) return;
  if (family === "pie")
    return { family: "bar", labels, values: values.map((v) => v + "%") };
  if (family === "bar") {
    const pairs = labels.map((label, i) => label + " " + values[i]);
    if (pairs.every(validLabel))
      return { family: "bar", labels: pairs, values: [] };
  }
  if (family === "timeline") {
    const events = labels.map((label, i) => values[i] + " " + label);
    if (events.every(validLabel))
      return { family: "flowchart", direction: "LR", labels: events };
  }
}

function purpose(spec: DiagramSpec) {
  switch (spec.family) {
    case "flowchart":
      return spec.direction === "TD"
        ? "위에서 아래로 한 단계씩 확인합니다."
        : "왼쪽에서 오른쪽으로 전체 순서를 훑어봅니다.";
    case "mindmap":
      return "표제에 속한 하위 항목으로 묶습니다.";
    case "timeline":
      return "시점마다 어떤 일이 있었는지 짚어 봅니다.";
    case "pie":
      return "전체에서 각 항목이 차지하는 비중을 보여 줍니다.";
    default:
      return spec.values?.length
        ? "같은 기준으로 수치의 크기를 비교합니다."
        : "항목을 나란히 놓고 하나씩 읽습니다.";
  }
}

function describe(spec: DiagramSpec) {
  const { family, labels, values } = spec;
  const name =
    family === "flowchart"
      ? spec.direction === "TD" ? "세로 흐름도" : "가로 흐름도"
      : family === "timeline" ? "연표"
      : family === "mindmap" ? "소속도"
      : family === "pie" ? "구성비"
      : values?.length ? "수치 비교" : "항목 대조";
  const items = labels.map((s, i) =>
    values?.[i] ? s + " " + values[i] + (family === "pie" ? "%" : "") : s,
  );
  return name + " · " + items.join(family === "flowchart" ? " → " : " / ");
}

export function simpleList(b: Block) {
  return b.kind === "list" && !b.branches && !b.media?.length &&
    b.items.every(item => !/<(?:p|ul|ol|table|pre|blockquote|img|math)\b/.test(
      item.replace(/^<p>(.*)<\/p>$/s, "$1"),
    ));
}

// The group and exact source own a choice. Absolute note offsets, order of
// detector execution and page boundaries must never be part of that identity.
export async function bindProposals(
  blocks: Block[],
  group: string,
  source: string,
  digest: (text: string) => Promise<string>,
) {
  for (const b of blocks) {
    if (b.node) delete b.node.proposals;
    for (const r of b.semantics?.relations ?? []) if (r.option) delete r.option.key;
  }
  if (!blocks.some((b) => b.semantics?.relations.some((r) => r.option))) return;
  // Resolve uniqueness over the *whole* support window. Repeated opening
  // clauses can introduce distinct readings; repeated windows cannot.
  const keys = new Map<number, Map<string, number>>();
  function windowText(i: number, distance: number) {
    const first = blocks[i]?.node, last = blocks[i + distance]?.node;
    if (!first || !last) return "";
    return source.slice(first.source.start, last.source.end).trimEnd();
  }
  function unique(i: number, distance: number) {
    let owners = keys.get(distance);
    if (!owners) {
      keys.set(distance, owners = new Map<string, number>());
      for (let j = 0; j + distance < blocks.length; j++) {
        const raw = windowText(j, distance);
        owners.set(raw, owners.has(raw) ? -1 : j);
      }
    }
    const raw = windowText(i, distance);
    return raw && owners.get(raw) === i ? raw : undefined;
  }
  await Promise.all(blocks.map(async (b, i) => {
    if (!b.node || !b.semantics || b.semantics.graph?.unavailable) return;
    const origin = b.node.source.start;
    const facts = b.semantics.relations.flatMap((r) => {
      if (r.status !== "suggested" || !r.option || !diagramFrom(r.option)) return [];
      const d = r.through ?? 0;
      if (!Number.isInteger(d) || d < 0 || d > 6 || i+d >= blocks.length) return [];
      const raw = unique(i,d);
      if (!raw || r.start < 0 || r.start >= r.end || r.end > raw.length) return [];
      const members = blocks.slice(i,i+d+1);
      const support = r.support?.length ? r.support : [r];
      if (support.some(s=>s.start<r.start || s.end>r.end || s.end<=s.start)) return [];
      const excerpts: string[] = [];
      const voices: string[] = [];
      for (const m of members) {
        if (!m.node || !m.semantics || m.media?.length || m.semantics.graph?.unavailable ||
            !(m.kind === "flow" || simpleList(m))) return [];
        const delta=m.node.source.start-origin;
        const overlaps = (s: {start:number;end:number}) => support.some(a =>
          s.start+delta < a.end && a.start < s.end+delta);
        const units=m.semantics.graph?.units?.filter(overlaps) ?? [];
        for(const unit of units) if(unit.voice) voices.push(unit.voice);
        if (units.some(u=>u.fenced || u.task===false ||
              (u.guard && u.guard!=="qualified"))) return [];
        const excerpt=m.semantics.spans.filter(overlaps)
          .map(s=>s.inline.map(t=>t.value).join("")).join(" ").trim();
        if (!excerpt) return [];
        excerpts.push(excerpt);
      }
      const voice = voices.length ? [voices, windowText(Math.max(0,i-1),
        Math.min(blocks.length-1,i+d+1)-Math.max(0,i-1))] : undefined;
      return [{r,raw,voice,excerpt:excerpts.join(" ")}];
    });
    if (!facts.length) return;
    const owner = await digest(JSON.stringify([group,windowText(i,
      Math.max(...facts.map(({r})=>r.through??0)))]));
    const choices = new Map<string, BoundProposal>();
    for (const {r,raw,voice,excerpt} of facts) {
      const option = r.option!;
      // Prefer distinct readings over variants of a single projection.
      const specs = [option.spec,
        facts.length === 1 && !option.branches?.length && alternate(option.spec)];
      for (const spec of specs) {
        if (!spec) continue;
        // Retain the original single-candidate digest byte for byte.
        const identity: unknown[] = [
          group, raw, r.start, r.end, spec, option.branches,
        ];
        if (r.through || b.kind === "list") identity.push(r.through ?? 0, r.support, r.kind);
        if (voice) identity.push(voice);
        const key = await digest(JSON.stringify(identity));
        if (choices.has(key)) continue;
        if (spec === option.spec) option.key = key;
        // Separate edits to different interpretations of the same family.
        const isolated = spec !== option.spec || b.semantics.relations.length > 1;
        const fact = isolated
          ? { ...r, option: { ...option, key, spec: { ...spec, assertion: key } } }
          : r;
        choices.set(key, {
          fact,
          view: {
            key, source: owner, description: describe(spec),
            reason: r.rule + " · " + purpose(spec), excerpt,
          },
        });
      }
    }
    if (choices.size) b.node.proposals = [...choices.values()];
  }));
}
