import { roles, profile, chartNames, type VisualPatch } from "../v3/profile";
import { place } from "../v3/geography";
import { program, validLabel, type DiagramSpec } from "./atlas";
import { diagrams } from "./figures";

export interface FigurePatch extends VisualPatch {
  hidden?: boolean;
  direction?: "LR" | "TD";
  labels?: string[];
  code?: string;
}
export interface EditorEntry {
  group: number;
  revision: string;
  key: string;
  original: DiagramSpec;
  current: DiagramSpec;
  page: number;
  source: string;
  hidden: boolean;
  custom: boolean;
  visual?: {
    head: string[];
    rows: string[][];
    options: string[];
    roleNames: typeof roles;
    names: typeof chartNames;
    patch: VisualPatch;
    sourceMeasurement?:boolean;
    defaults: string[];
  };
}
export type PatchStore = Record<string, Record<string, FigurePatch>>;
export function applyPatch(spec: DiagramSpec, patch?: FigurePatch) {
  const current = { ...spec };
  if (patch?.direction && spec.direction) current.direction = patch.direction;
  if (patch?.labels?.length === spec.labels.length)
    current.labels = patch.labels;
  const source = patch?.code || program(current);
  return { current, source, hidden: !!patch?.hidden, custom: !!patch?.code };
}
export class FigureBook {
  readonly entries: EditorEntry[] = [];
  group = 0;
  anchor?: string;
  private occurrences = new Map<string, number>();
  // Trial books share only preassigned source addresses. An unselected
  // duplicate must still occupy its original ordinal when restoring edits.
  private reservations = new WeakMap<DiagramSpec,{content:string;ordinal:number}>();
  constructor(private readonly saved: Record<string, FigurePatch>) {}
  get hasSavedEdits() { return Object.keys(this.saved).length>0; }
  options(key: string) {
    return this.saved[key] ?? {};
  }
  // Match visibility/edit identity before deciding whether a new chart is
  // allowed. A structured source still needs its previous visibility key.
  async savedClaims(
    charts: readonly import("../../studies/document/ownership").Projection[],
    heading: string,
    page: number,
  ) {
    const sources = new Set<string>();
    const assertions = new Map<string, string>();
    if (this.hasSavedEdits) for (const p of charts) {
      const l = p.license;
      if (!l?.ok || !p.assertion) continue;
      for (const assertion of [p.assertion, p.previousAssertion]) {
        if (!assertion) continue;
        const slot = await this.trial().add(
          { family: "bar", labels: l.labels, values: l.values, assertion },
          heading, JSON.stringify([l.metric, l.labels, l.values]), page,
        );
        if (Object.keys(this.options(slot.key)).length) {
          sources.add(l.sourceOccurrenceId);
          assertions.set(p.assertion, assertion);
          break;
        }
      }
    }
    return { sources, assertions };
  }
  trial() {
    const copy = new FigureBook(this.saved);
    copy.anchor = this.anchor;
    copy.group = this.group;
    copy.occurrences = new Map(this.occurrences);
    copy.reservations = this.reservations;
    return copy;
  }
  accept(copy: FigureBook) {
    this.entries.push(...copy.entries);
    this.occurrences = copy.occurrences;
  }
  async add(
    original: DiagramSpec,
    context: string,
    source: string,
    page: number,
    reserve = false,
  ) {
    const content = JSON.stringify([
      this.anchor ?? this.group,
      original.family,
      context,
      source,
      ...(original.assertion ? [original.assertion] : []),
    ]);
    const next = this.occurrences.get(content) ?? 0;
    const pinned = this.reservations.get(original);
    const ordinal = !reserve && pinned?.content === content ? pinned.ordinal : next;
    if (reserve) this.reservations.set(original,{content,ordinal});
    this.occurrences.set(content, Math.max(next,ordinal + 1));
    const data = new TextEncoder().encode(content + "#" + ordinal);
    const hash = await crypto.subtle.digest("SHA-256", data);
    let key = Array.from(new Uint8Array(hash), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    // Old ambiguous edits belong in recovery, never on a different assertion.
    if (this.anchor && !original.assertion && !this.saved[key] && Object.keys(this.saved).length) {
      const old =
        JSON.stringify([this.group, original.family, context, source]) +
        "#" +
        ordinal;
      const legacy = Array.from(
        new Uint8Array(
          await crypto.subtle.digest("SHA-256", new TextEncoder().encode(old)),
        ),
        (v) => v.toString(16).padStart(2, "0"),
      ).join("");
      if (this.saved[legacy]) key = legacy;
    }
    const entry: EditorEntry = {
      key,
      group: this.group,
      revision: JSON.stringify(this.saved[key] ?? null),
      original,
      page,
      ...applyPatch(original, this.saved[key]),
    };
    this.entries.push(entry);
    return entry;
  }
}
export function validateEdit(entry: EditorEntry, raw: unknown): FigurePatch {
  if (!raw || typeof raw !== "object") throw Error("수정할 내용을 확인하세요.");
  const input = raw as FigurePatch;
  const patch: FigurePatch = { hidden: input.hidden === true };
  if (
    entry.original.direction &&
    (input.direction === "LR" || input.direction === "TD")
  )
    patch.direction = input.direction;
  if (input.labels !== undefined) {
    if (
      !Array.isArray(input.labels) ||
      input.labels.length !== entry.original.labels.length ||
      input.labels.some(
        (v, i) =>
          typeof v !== "string" ||
          (!validLabel(v) && v !== entry.original.labels[i]),
      )
    )
      throw Error(
        "표시 이름은 1~48자로 작성하세요. 따옴표와 도식 예약 문자는 사용할 수 없습니다.",
      );
    patch.labels = input.labels.slice();
  }
  if (entry.original.family === "bar") {
    if (entry.visual) {
      const { head, rows } = entry.visual;
      if (input.channels !== undefined) {
        if (
          !Array.isArray(input.channels) ||
          input.channels.length !== head.length ||
          input.channels.some((z) => !Object.hasOwn(roles, z))
        )
          throw Error("열 역할을 확인하세요.");
        patch.channels = input.channels.slice();
      }
      const p = profile(head, rows, patch.channels, place,entry.visual.sourceMeasurement);
      if (input.kind) {
        if (!p?.candidates.some((c) => c.kind === input.kind))
          throw Error("선택한 차트와 열의 역할 또는 단위를 확인하세요.");
        patch.kind = input.kind;
      }
      if (patch.channels && !p)
        throw Error("유효한 차트를 만들 수 없는 열 조합입니다.");
      if (
        input.focus != null &&
        Number.isInteger(input.focus) &&
        input.focus >= 0 &&
        input.focus < rows.length
      )
        patch.focus = input.focus;
      if (input.links != null) {
        if (
          !Array.isArray(input.links) ||
          input.links.length > 150 ||
          input.links.some(
            (pair) =>
              !Array.isArray(pair) ||
              pair.length !== 3 ||
              pair.some((q) => typeof q !== "string" || q.length > 200) ||
              !/^\d+$/.test(pair[0]) ||
              +pair[0] >= rows.length ||
              !/^[a-f0-9]{64}$/.test(pair[1]),
          )
        )
          throw Error("연결할 표와 도식을 확인하세요.");
        patch.links = input.links;
      }
    }
    return patch;
  }
  if (typeof input.code === "string" && input.code.trim()) {
    if (input.code.length > 50000)
      throw Error("도식 수정은 50,000자까지 지원합니다.");
    patch.code = input.code;
  }
  if (!patch.hidden) {
    const source = applyPatch(entry.original, patch).source;
    if (!diagrams(source, "check", "sans-serif", 28, 1728, 820).length)
      throw Error("지원하는 도식 문법을 확인하세요.");
  }
  return patch;
}
