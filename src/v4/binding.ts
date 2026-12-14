import type { Lexeme } from "./language";
import type { RelationEvidence } from "./evidence";
import { rankRole } from "./roles";

type Span = { start: number; end: number };
type Role = ReturnType<typeof rankRole>;
export interface Term extends Span {
  text: string;
  tag: string;
  lemma: string;
  role: Role;
}
export interface Proposition extends Span {
  head?: Term;
  subject?: Span;
  object?: Span;
  actor?: string;
  predicate?: string;
  field?: string;
  quantity?: string;
  unit?: string;
  stamp?: string;
  event?: string;
  parent?: string;
  children?: string[];
  order?: number;
  rank?: number;
  action?: string;
  guard?: string;
  dependencies: { role: Role; from: number; to: number }[];
}
export type Passage = Span & {
  value: string;
  block: number;
  roots: number[];
  parent?: number;
  /** Start of this list item, distinct from the shared parent of its peers. */
  item?: number;
  /** Absolute start of an enclosing list member split into multiple blocks. */
  owner?: number;
  voice?: "callout" | "quotation";
  task?: boolean;
  fenced?: boolean;
  terms: Term[];
  clauses: Proposition[];
  guard?: string;
};
const clean = (s: string) =>
  s.trim().replace(/^[,，:：\s]+|[,，:：。.!;\s]+$/gu, "");
const fold = (s: string) =>
  s.normalize("NFC").toLowerCase().replace(/\s+/g, " ").trim();
const label = (s: string) =>
  s.length > 0 &&
  s.length <= 48 &&
  /^[\p{L}\p{M}\p{N} ,.!?·%&+/_-]+$/u.test(s) &&
  /\p{L}/u.test(s);
const comparable = (s: string) =>
  label(s) &&
  !/\b(?:each|average|total|both|together|this|that|it|we|them|these|those|they|combined|all)\b|(?:총계|전체|합계|평균|양쪽|각각|합산)/iu.test(
    s,
  );
const extendedTags: Record<string, string> = {
  NNG: "NOUN",
  NNP: "PROPN",
  NNB: "NOUN",
  NP: "PRON",
  NR: "NUM",
  SN: "NUM",
  VV: "VERB",
  XSV: "VERB",
  VX: "AUX",
  VCP: "AUX",
  VA: "ADJ",
  XSA: "ADJ",
  MAG: "ADV",
  MM: "DET",
  SF: "PUNCT",
  SP: "PUNCT",
  SL: "PROPN",
  JC: "CCONJ",
  EC: "SCONJ",
};
export function align(lex: Lexeme[]): Term[] {
  const tags = lex.map(
    (t) => extendedTags[t.tag] ?? (t.tag.startsWith("J") ? "ADP" : t.tag),
  );
  return lex.map((x, i) => ({
    start: x.start,
    end: x.end,
    text: x.text,
    lemma: fold(x.lemma || x.text),
    tag: x.tag,
    role: rankRole(tags, i, x.language),
  }));
}
// These are operators on arguments. They do not classify the subject matter.
const operator =
  /\b(?:includes?|comprises?|consists?\s+of|is\s+(?:divided|split)\s+into|is\s+composed\s+of|contains?|are\s+part\s+of|belong\s+to)\b/iu;
export const ordinal =
  /^(?:first(?:ly)?|then|next|second(?:ly)?|third(?:ly)?|finally|lastly|afterwards|먼저|첫째|우선|그\s*다음(?:에는|으로)?|다음(?:으로|에는)?|이어서|둘째|셋째|마지막으로)(?=[\s,:.，])/iu;
const quantity =
  /(?<![\d.,+-])(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?)\s*(%포인트|%|[A-Za-zµ°]+|[가-힣]+)/gu;
const date =
  /\b(?:19|20|21)\d{2}(?:[-/]\d{1,2}(?:[-/]\d{1,2})?|년(?:\s*\d{1,2}월(?:\s*\d{1,2}일)?)?)?|\b(?:[01]\d|2[0-3]):[0-5]\d\b/gu;
const forbidden =
  /\b(?:no|never|not|if|either|unless|without|except|exclude\w*|instead|rather|cannot|possibly|approximately|hypothetical|assume\w*|estimated?|expected|planned|could|might|would|should|proposed|false|example|rejected|rumou?r|uncertain|incorrect|invalid|alternative|denied|total|forecast|maximum|minimum)\b|n['’]t\b|[?？≈~<>→⇒]|(?:않|아니|제외|예상|예시|추정|가정|금지|반례|무관|만약|의문|경우|이상|이하|미만|초과|반대|취소|할까|불확실|거짓)/iu;
// All currently supported bindings need a number, a membership operator
// or an explicit ordinal. The cheaper eligibility pass is a superset of
// those lexical conditions. It never assigns roles or joins across gaps.
export function hasArguments(text: string) {
  return (
    /\p{N}/u.test(text) ||
    /시작|거쳐|\b(?:from|through|into|under|within|inside)\b/iu.test(text) ||
    operator.test(text) ||
    ordinal.test(text) ||
    /[,，].*[,，]|\b(?:and|then)\b/iu.test(text) ||
    /\b(?:whether|if|why|how|which|whose|where|when|what)\b|(?:인지|는지|소속|속한|속해|속했|포함된|포함됐)/iu.test(
      text,
    )
  );
}
const notClaim = /[“”"「」\uFFFC]/u;
function shift(a: Term, n: number): Term {
  return { ...a, start: a.start + n, end: a.end + n };
}
function span(words: Term[]): Span | undefined {
  return words.length
    ? { start: words[0].start, end: words.at(-1)!.end }
    : undefined;
}
function splitTerms(text: string, terms: Term[]) {
  const cuts = new Set([0, text.length]);
  for (const t of terms) {
    if (
      t.tag === "EC" &&
      /^(고|며|지만|는데)$/u.test(t.lemma) &&
      /\d/.test(text.slice(0, t.end)) &&
      /\d/.test(text.slice(t.end))
    )
      cuts.add(t.end);
    if (
      (t.tag === "CCONJ" || t.tag === "SCONJ") &&
      /\d/.test(text.slice(0, t.start)) &&
      /\d/.test(text.slice(t.end))
    )
      cuts.add(t.start);
  }
  for (const m of text.matchAll(/[,，;；]\s*|\b(?:while|whereas)\b\s*/giu)) {
    if (
      /\d$/.test(text.slice(0, m.index)) &&
      /^\d{3}\b/.test(text.slice(m.index + 1))
    )
      continue;
    const tail = text.slice(m.index + m[0].length);
    if (
      ordinal.test(tail) ||
      (/\d/.test(text.slice(0, m.index)) && /\d/.test(tail))
    )
      cuts.add(m.index + m[0].length);
  }
  return [...cuts].sort((a, b) => a - b);
}
function clause(p: Passage, from: number, to: number): Proposition | undefined {
  const segment = p.value.slice(from, to);
  const s = clean(
    segment.replace(
      /^\s*(?:(?:and|whereas|while|but|then\s+and)\s+|(?:그리고|반면에?)\s+)/iu,
      "",
    ),
  );
  if (!s) return;
  const begin = from + segment.indexOf(s),
    end = begin + s.length;
  const unit: Proposition = {
    start: p.roots[begin] ?? p.start,
    end: (p.roots[end - 1] ?? p.end - 1) + 1,
    dependencies: [],
  };
  if (p.guard || forbidden.test(s) || notClaim.test(s)) {
    unit.guard =
      p.guard ?? (forbidden.test(s.replace(/[→⇒]/gu, "")) ? "scope" : "markup");
    return unit;
  }
  const tokens = p.terms
    .filter((t) => t.start >= begin && t.end <= end)
    .map((t) => shift(t, -begin));
  const ko =
    tokens.some((t) => /^(?:J|V[VAX]|EC|EF|XSV)/.test(t.tag)) &&
    /[가-힣]/u.test(s);
  const verbs = tokens.filter((t) =>
    /^(?:VERB|VV|VA|XSV|VCP|AUX)$/.test(t.tag),
  );
  const head = ko
    ? verbs.at(-1)
    : (verbs.find((t) => t.tag === "VERB" && t.role === "predicate") ??
      verbs.find((t) => t.tag === "VERB") ??
      verbs[0]);
  const anchor = (x: number) => p.roots[begin + x] ?? unit.start;
  const source = (range?: Span) =>
    range
      ? { start: anchor(range.start), end: anchor(range.end - 1) + 1 }
      : undefined;
  const particle = tokens.find((t) => t.tag === "JKS" || t.tag === "JX");
  const prefix = tokens.filter(
    (t) => t.end <= ((particle ?? head)?.start ?? 0),
  );
  const obj = tokens.filter(
    (t) =>
      t.start >= (ko ? (particle?.end ?? 0) : (head?.end ?? end)) &&
      t.end <=
        (ko
          ? ((tokens.find((t) => t.tag === "JKO") ?? head)?.start ?? 0)
          : s.length),
  );
  unit.subject = source(span(prefix));
  unit.object = source(span(obj));
  if (head) {
    unit.head = { ...head, ...source(head)! };
    for (const [role, part] of [
      ["subject", unit.subject],
      ["object", unit.object],
    ] as const)
      if (part)
        unit.dependencies.push({ role, from: unit.head.start, to: part.start });
    unit.predicate = head.lemma;
  }
  const ord = s.match(ordinal)?.[0];
  if (ord) {
    if (/^(?:first|첫째)/iu.test(ord)) unit.rank = 1;
    else if (/^(?:second|둘째)/iu.test(ord)) unit.rank = 2;
    else if (/^(?:third|셋째)/iu.test(ord)) unit.rank = 3;
    unit.order = /^(?:first|먼저|첫째|우선)/iu.test(ord)
      ? 0
      : /^(?:final|last|마지막)/iu.test(ord)
        ? 2
        : 1;
    const a = clean(s.slice(ord.length));
    const args = tokens.filter(
      (v) => v.start >= ord.length && v.tag !== "PUNCT",
    );
    // Imperatives like "open the case" can receive ADJ/NOUN on an
    // isolated line. A determiner and its nominal complement supply the
    // argument position. A bare noun or colour supplies neither.
    const imperative =
      args.length >= 3 &&
      /^(VERB|ADJ|NOUN)$/u.test(args[0].tag) &&
      args[1].tag === "DET" &&
      args.slice(2).some((v) => /^(NOUN|PROPN)$/u.test(v.tag));
    if (
      label(a) &&
      (imperative ||
        verbs.some(
          (v) => v.start >= ord.length && /^(?:VERB|VV|XSV)$/u.test(v.tag),
        ))
    )
      unit.action = a;
  }
  // An explicit reverse membership supplies the case of the owner and of
  // the coordinated members. A loose list of nouns supplies neither.
  const membership =
    /^(.{1,100}?)(?:은|는|이|가)\s+(.{1,48}?)(?:에\s+(?:속한다|속했다|속해\s*있다|포함된다|포함됐다)|\s+소속(?:이다|입니다|이었다))$/u.exec(
      s,
    );
  if (
    membership &&
    !tokens.some(
      (t) =>
        t.start < membership[1].length &&
        /^(?:V.+|E.+|JKS|JKO|JX)$/u.test(t.tag),
    )
  ) {
    const parent = membership[2];
    // A noun ending with 과 is not a coordinator. Split only where the
    // Korean analyzer licenses a conjunction at the exact source offset.
    const joins = new Set(
      tokens.filter((t) => t.tag === "JC").map((t) => t.start),
    );
    const children: string[] = [];
    let previous = 0;
    for (const mark of membership[1].matchAll(
      /[,，·、]\s*|\s+및\s+|[와과]\s+/gu,
    )) {
      if (/^[와과]/u.test(mark[0]) && !joins.has(mark.index)) continue;
      children.push(membership[1].slice(previous, mark.index).trim());
      previous = mark.index + mark[0].length;
    }
    children.push(membership[1].slice(previous).trim());
    if (
      children.length >= 2 &&
      children.length <= 7 &&
      [parent, ...children].every((v) => comparable(v) && !/\d/u.test(v)) &&
      new Set([parent, ...children].map(fold)).size === children.length + 1
    ) {
      unit.parent = parent;
      unit.children = children;
    }
  }
  const own = operator.exec(s);
  if (own) {
    const left = clean(s.slice(0, own.index)),
      right = clean(s.slice(own.index + own[0].length));
    const reverse = /\b(?:belong|part)\b/i.test(own[0]);
    const children = (reverse ? left : right).split(
      /\s*(?:,\s*(?:and\s+)?|\s+and\s+)\s*/iu,
    );
    const parent = reverse ? right : left;
    const split = reverse ? own.index : own.index + own[0].length;
    const ambiguous =
      verbs.some((v) => (reverse ? v.end <= split : v.start >= split)) ||
      tokens.some(
        (v) => v.tag === "ADP" && (reverse ? v.end <= split : v.start >= split),
      );
    const distinct =
      new Set([parent, ...children].map(fold)).size === children.length + 1;
    const embedded = tokens.some(
      (v) =>
        v.end <= own.index &&
        /^(VERB|SCONJ|AUX|CCONJ)$/u.test(v.tag) &&
        !(reverse && v.tag === "CCONJ"),
    );
    if (
      distinct &&
      !embedded &&
      !ambiguous &&
      comparable(parent) &&
      children.length > 1 &&
      children.length <= 7 &&
      children.every(comparable) &&
      !children.some((x) => /\d/u.test(x))
    ) {
      unit.parent = parent;
      unit.children = children;
    }
  }
  const stamps = [...s.matchAll(date)];
  if (
    stamps.length === 1 &&
    (!/^\d{4}$/u.test(stamps[0][0]) ||
      /\b(?:in|on|during|by)\s+\d{4}\b/iu.test(s) ||
      /^\d{4}\s*[:–—]/u.test(s) ||
      (!!head && !/\d{4}\s+\p{L}+/u.test(s)))
  ) {
    const stamp = stamps[0],
      at = stamp.index;
    const left = clean(
      s.slice(0, at).replace(/\b(?:in|on|at|during|by)\s*$/iu, ""),
    );
    const right = clean(
      s
        .slice(at + stamp[0].length)
        .replace(/^(?:에는|부터|까지|에|엔|은|는|에선|의)\s+/u, ""),
    );
    const event = left || right;
    if (
      !(left && right) &&
      !/\d/.test(event) &&
      label(event) &&
      !/^[가-힣]*(?:원|건|명|개|회|점|년)$|^(?:years|minutes|boxes|items|cases)$/iu.test(
        event,
      ) &&
      (/[년:\-/]/u.test(stamp[0]) ||
        /\b(?:in|on|during)\b/i.test(s) ||
        at === 0) &&
      (head || at === 0)
    ) {
      unit.stamp = stamp[0];
      unit.event = event;
    }
    if (unit.stamp) return unit;
  }
  const nums = [...s.matchAll(quantity)];
  if (
    nums.length !== 1 ||
    !s.match(/\d/) ||
    s.match(/\d+(?:[.,]\d+)*/g)?.length !== 1
  )
    return unit;
  const q = nums[0],
    at = q.index;
  const before = clean(s.slice(0, at)),
    after = s.slice(at + q[0].length).trim();
  const core = ko
    ? q[2].replace(
        /(?:이었(?:다|고|으며)?|였(?:다|고|으며)?|이다|입니다|이고|이며|으로|에서|를|을|에|로|씩|은|는|이|가)$/u,
        "",
      )
    : q[2];
  if (
    !core ||
    !before ||
    /^(?:and|to|in|of|per|or|from|한|월|일|년|시|분기|월에)$/iu.test(core)
  )
    return unit;
  if (!ko && after) return unit;
  if (ko && after && !head) return unit;
  const pieces = before.split(ko ? /의\s+/u : /['’]s\s+/u);
  let actor = "",
    field = "";
  if (ko) {
    if (pieces.length === 2) {
      actor = pieces[0];
      field = pieces[1].replace(/(?:에서는|에는|은|는|이|가)$/u, "");
    } else if (particle) {
      actor = clean(s.slice(0, particle.start));
      field = clean(s.slice(particle.end, at));
      if (head?.tag === "XSV") {
        const noun = tokens.find((t) => t.end === head.start);
        if (noun) unit.predicate = noun.text + head.lemma;
      }
    }
  } else if (head && head.end <= at && clean(s.slice(head.end, at)) === "") {
    actor = clean(s.slice(0, head.start));
    if (pieces.length === 2) {
      field = clean(actor.slice(pieces[0].length + 2));
      actor = pieces[0];
    }
    if (head.tag === "AUX" && !field) return unit;
  }
  if (
    !actor ||
    !comparable(actor) ||
    /\d/.test(actor) ||
    (!unit.predicate && !field)
  )
    return unit;
  if (
    /[,;:，/]|(?:^|\s)(?:and|or|for|by|in|on|of|at|from|to|the same)(?:$|\s)/iu.test(
      actor,
    )
  )
    return unit;
  unit.actor = actor;
  unit.field = field;
  unit.unit = core;
  unit.quantity = q[0].slice(0, q[0].length - q[2].length + core.length);
  unit.dependencies.push({
    role: "modifier",
    from: unit.head?.start ?? unit.start,
    to: anchor(at),
  });
  return unit;
}
export function interpret(p: Passage) {
  p.clauses.length = 0;
  if (!p.value || p.fenced || p.task === false) return;
  const points = splitTerms(p.value, p.terms);
  for (let i = 1; i < points.length; i++) {
    const c = clause(p, points[i - 1], points[i]);
    if (c) p.clauses.push(c);
  }
}

export type Candidate = Pick<
  RelationEvidence,
  "kind" | "labels" | "observations" | "measure" | "rule"
> & { parts: Passage[]; ranges: Span[]; review?: string };
function stampAxis(raw: string) {
  return raw.includes(":")
    ? "clock"
    : raw.includes("년")
      ? "calendar"
      : raw.includes("-") || raw.includes("/")
        ? "iso"
        : "year";
}
function dateOrder(raw: string) {
  if (raw.includes(":")) return Number(raw.replace(":", ""));
  const parts = raw.match(/\d+/g)?.map(Number) ?? [];
  const [year, m = 1, d = 1] = parts;
  const date = new Date(Date.UTC(year, m - 1, d));
  if (date.getUTCMonth() !== m - 1 || date.getUTCDate() !== d) return NaN;
  return date.valueOf();
}
function measureIdentity(a: Proposition, b: Proposition) {
  return (
    a.field === b.field &&
    a.unit === b.unit &&
    ((!!a.field &&
      (!a.predicate || !b.predicate || a.predicate === b.predicate)) ||
      (!!a.predicate && a.predicate === b.predicate))
  );
}
// Directed joins across adjacent syntactically compatible segments. Each
// operator reads its own projection of the same graph, never a shared cursor.
export function assemble(units: Passage[]): Candidate[] {
  const facts: Candidate[] = [];
  const stream = units.flatMap<{ u: Passage; c: Proposition | undefined }>(
    (u) =>
      u.clauses.length
        ? u.clauses.map((c) => ({ u, c }))
        : [{ u, c: undefined }],
  );
  for (const { u, c } of stream) {
    if (c?.parent && c.children)
      facts.push({
        parts: [u],
        ranges: [{ start: c.start, end: c.end }],
        kind: "hierarchy",
        rule: "소속 서술 · 동격 명사구",
        labels: [c.parent, ...c.children],
      });
  }
  function collect(
    kind: "time" | "sequence" | "comparison",
    valid: (x: Proposition) => boolean,
    match: (a: Proposition, b: Proposition) => boolean,
  ) {
    let run: { u: Passage; c: Proposition }[] = [];
    function flush() {
      if (run.length >= 2 && run.length <= 7) {
        const parts = [...new Set(run.map((r) => r.u))];
        const labels = run.map(({ c }) =>
          kind === "time"
            ? c.event!
            : kind === "sequence"
              ? c.action!
              : c.actor!,
        );
        const distinct = new Set(labels.map(fold));
        if (
          labels.every(label) &&
          distinct.size === labels.length &&
          (kind !== "sequence" ||
            (run[0].c.order === 0 &&
              run.every(
                ({ c }, i) => c.rank === undefined || c.rank === i + 1,
              ))) &&
          (kind !== "time" ||
            run.every(
              ({ c }, i) =>
                !i || dateOrder(run[i - 1].c.stamp!) < dateOrder(c.stamp!),
            ))
        ) {
          const observations =
            kind === "sequence"
              ? undefined
              : run.map(({ c }) =>
                  kind === "comparison" ? c.quantity! : c.stamp!,
                );
          facts.push({
            parts,
            // A complete proposition owns its terminal punctuation and its
            // original inline delimiters. Preserve partial spans when other
            // claims share the sentence.
            ranges: run.map(({ c, u }) => {
              const { start, end } = u.clauses.length === 1 ? u : c;
              return { start, end };
            }),
            kind,
            labels,
            observations,
            measure:
              kind === "comparison" ? run[0].c.field || undefined : undefined,
            rule:
              kind === "time"
                ? "시점과 사건의 대응"
                : kind === "comparison"
                  ? "주체별 공통 서술과 수량"
                  : "명시적 순서와 동작",
          });
        }
      }
      run = [];
    }
    for (const { u, c } of stream) {
      if (!c || c.guard || !valid(c)) {
        flush();
        continue;
      }
      const prev = run.at(-1);
      if (
        prev &&
        (!match(prev.c, c) ||
          u.parent !== prev.u.parent ||
          u.owner !== prev.u.owner ||
          u.voice !== prev.u.voice ||
          u.block - prev.u.block > 1 ||
          u.task !== prev.u.task)
      )
        flush();
      run.push({ u, c });
    }
    flush();
  }
  collect("comparison", (x) => !!x.actor && !!x.quantity, measureIdentity);
  collect(
    "sequence",
    (x) => !!x.action,
    (a, b) => a.order !== 2 && b.order !== 0,
  );
  collect(
    "time",
    (x) => !!x.event && !!x.stamp,
    (a, b) => stampAxis(a.stamp!) === stampAxis(b.stamp!),
  );
  return facts;
}
