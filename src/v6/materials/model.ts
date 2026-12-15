import type { SourceSpan } from "../spans";

/** All persisted ranges are half-open UTF-16 coordinates into the unchanged input.
 * A candidate references observations in exactly one owner. There is no promotion
 * path to the slide engine from this diagnostic data structure. */
export type BlockKind = "heading" | "paragraph" | "list" | "table" | "code" | "data"
  | "diagram" | "image" | "metadata" | "syntax" | "space" | "math";
export type Scope = "body" | "quote" | "callout" | "task";
export type AtomKind = "title" | "item" | "header" | "cell" | "amount" | "number"
  | "time" | "subject" | "predicate" | "object" | "action" | "condition"
  | "ambiguous" | "term" | "emphasis" | "inline-code" | "link" | "alt" | "image" | "formula"
  | "identifier" | "comment" | "structure" | "diagram" | "callout" | "marker";
export interface Atom extends SourceSpan {
  kind: AtomKind;
  text: string;
  via: "source" | "quantity" | "calendar" | "language" | "code" | "schema";
  unit?: string;
  row?: number;
  column?: number;
}
export interface Candidate {
  kind: "comparison" | "timeline" | "sequence" | "table" | "chart";
  policy: "body" | "quote" | "suggest";
  evidence: number[];
  context?: number[];
  basis: "shared-unit" | "shared-term" | "calendar" | "ordered-actions" | "columns" | "numeric-column";
}
export type Issue = "language-unavailable" | "invalid-data" | "unmatched-schema"
  | "incomplete" | "projection" | "protected" | "unread" | "image-only" | "limit"
  | "no-roles" | "unattributed" | "unsupported" | "guarded" | "unpaired" | "conflict";
export interface Block extends SourceSpan {
  kind: BlockKind;
  scope: Scope;
  line: number;
  last: number;
  path: string[];
  language?: string;
  /** Optional local witnesses for the assignment study, never human metadata. */
  passages?: (Window & {words: import("../../v4/language").Lexeme[]})[];
  caption?: Window & {words: import("../../v4/language").Lexeme[]};
  atoms: Atom[];
  issues: Issue[];
  candidates: Candidate[];
}
export interface MaterialReport { blocks: Block[] }
export type Window = SourceSpan & { value: string; interrupted?: boolean };
export interface Owner {
  block: Block;
  /** Nonoverlapping language windows, already stripped of protected ranges. */
  windows: Window[];
  /** Content rows exclude Markdown fence delimiters and container markers. */
  rows: Window[];
  counted: Map<number,{end:number; term:Atom}>;
  groups: { context?: Atom[]; kind: Candidate["kind"]; basis: Candidate["basis"]; atoms: Atom[] }[];
}
export function add(raw:string, b:Block, kind:AtomKind, via:Atom["via"],
  start:number, end:number, meta:Partial<Pick<Atom,"row"|"column"|"unit">> = {}) {
  if (start < b.start || end > b.end || !(end>start)) throw new RangeError("Material outside owner");
  const atom: Atom = {kind, via, start, end, text:raw.slice(start,end), ...meta};
  b.atoms.push(atom);
  return atom;
}
export function issue(b:Block, reason:Issue) {
  if (!b.issues.includes(reason)) b.issues.push(reason);
}
