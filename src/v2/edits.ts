import { program, validLabel, type DiagramSpec } from "./atlas";
import { diagrams } from "./figures";

export interface FigurePatch {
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
  private occurrences = new Map<string, number>();
  constructor(private readonly saved: Record<string, FigurePatch>) {}
  async add(
    original: DiagramSpec,
    context: string,
    source: string,
    page: number,
  ) {
    const content = JSON.stringify([
      this.group,
      original.family,
      context,
      source,
    ]);
    const ordinal = this.occurrences.get(content) ?? 0;
    this.occurrences.set(content, ordinal + 1);
    const data = new TextEncoder().encode(content + "#" + ordinal);
    const hash = await crypto.subtle.digest("SHA-256", data);
    const key = Array.from(new Uint8Array(hash), (v) =>
      v.toString(16).padStart(2, "0"),
    ).join("");
    const entry = {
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
  if (entry.original.family === "bar") return patch;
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
