import type { Candidate, Passage, Term } from "./binding";
import { ordinal } from "./binding";
import { dateFields } from "./chronology";
import { parallelSlots } from "./coordination";
import { partitionMembers } from "./ownership";
import { validLabel } from "../v2/atlas";
import { compatible } from "./parallelMeasures";

type Reading = Omit<Candidate, "parts" | "ranges">;
type Conflict = { invalid: Reading["kind"] };
type DateField = ReturnType<typeof dateFields>[number];
const protectedArgument = (p: Passage) =>
  p.clauses.some((c) => c.guard === "scope");
const key = (s: string) =>
  s.normalize("NFC").toLowerCase().replace(/\s+/gu, "");
const clean = (s: string) =>
  s.replace(/^[\s:：,，;；]+|[\s.!。！:：,，;；]+$/gu, "");
const valid = (items: string[]) =>
  items.length >= 2 &&
  items.length <= 7 &&
  items.every((s) => validLabel(s) && /\p{L}/u.test(s)) &&
  new Set(items.map(key)).size === items.length;

// Exact Korean case positions distinguish the object of a light verb from
// an independent activity. Preserve the entire action for lexical verbs.
const aspect = new Set([
  "마치",
  "완료",
  "거치",
  "진행",
  "실시",
  "수행",
  "시작",
  "끝내",
  "종료",
  "개시",
  "시행",
]);
function eventName(s: string, terms: Term[]) {
  const mark = terms.find((t) => t.tag === "JKO");
  if (
    !mark ||
    terms.some((t) => t.end <= mark.start && /^(?:JX|JKS|JKO|EC)$/u.test(t.tag))
  )
    return;
  const after = terms.find((t) => t.start >= mark.end);
  if (
    after &&
    aspect.has(after.lemma) &&
    terms.some((t) => t.start >= mark.end && /^(?:XSV|VV)$/u.test(t.tag))
  )
    return s.slice(0, mark.start).trim();
}
const shift = (t: Term, delta: number) => ({
  ...t,
  start: t.start + delta,
  end: t.end + delta,
});
function slice(p: Passage, a: number, b: number) {
  const raw = p.value.slice(a, b);
  const text = clean(raw);
  const start = a + raw.indexOf(text);
  return {
    text,
    words: p.terms
      .filter((t) => t.start >= start && t.end <= start + text.length)
      .map((t) => shift(t, -start)),
  };
}
function nominal(s: string, terms: Term[], first: boolean) {
  let lhs = s
    .replace(/\s+(?:on|at|in|during)$/iu, "")
    .replace(/(?:은|는|이|가)$/u, "")
    .trim();
  const head = terms.find((t) => t.tag === "VERB");
  if (first) {
    // A shared verb/locative introduces the first member only. Require
    // a non-empty complement and do not consume its own event.
    const boundary =
      terms.find((t) => t.tag === "JKB" && t.text === "에서") ?? head;
    if (
      boundary &&
      boundary.start > 0 &&
      boundary.end < lhs.length - 1 &&
      /\s/u.test(lhs[boundary.end])
    )
      lhs = lhs.slice(boundary.end).trim();
  }
  return lhs;
}
// Dropping a shared predicate is safe only when it actually introduces the
// observations. Other verbs can deny, question or merely quote the calendar.
const dateIntroducers = new Set(["be","list","show","record","mark","give","include","schedule","note","specify","set"]);
function temporal(p: Passage, dates: DateField[]) {
  const positions = [0];
  for (let i = 1; i < dates.length; i++) {
    const a = dates[i - 1].end,
      b = dates[i].start;
    const gap = p.value.slice(a, b);
    // Only separators outside atomic calendar operands are eligible.
    const sep = [
      ...gap.matchAll(/[,，;；]\s*(?:and\s+)?|\s+(?:and|그리고|및)\s+/giu),
    ].at(-1);
    const ec = p.terms.find(
      (t) =>
        t.tag === "EC" &&
        t.start >= a &&
        t.end < b &&
        /^(?:고|으며|며)$/u.test(t.lemma),
    );
    if (!sep && !ec) return;
    positions.push(sep ? a + sep.index + sep[0].length : ec!.end);
  }
  const out = [];
  for (const [i, date] of dates.entries()) {
    const before = slice(p, positions[i], date.start);
    const start = positions[i + 1] ?? p.value.length;
    const gap = p.value.slice(date.end, start);
    const rest = gap.replace(
      /(?:[,，;；]\s*(?:and\s+)?|\s+(?:and|그리고|및)\s+)$/iu,
      "",
    );
    const after = slice(p, date.end, date.end + rest.length);
    let right = after.text.replace(/^(?:에(?:는)?|엔|은|는)\s*/u, "").trim();
    const tail = right.match(/^(?:for|on|at|to)\s+/iu);
    const wrapped = /^\([^()]+\)$/u.test(right);
    let left = nominal(before.text, before.words, i === 0);
    const when = before.text.match(/\s+(on|at|in|during)$/iu);
    if (when && date.axis === "month") {
      const v = before.words.find(
        (t) => t.tag === "VERB" && t.start > 0 && t.end === left.length,
      );
      if (v) left = left.slice(0, v.start).trim();
    }
    let label = "",
      side = "";
    let review = false;
    const predicate = after.words.some((t) => /^(?:VV|XSV|VCP)$/u.test(t.tag));
    if (
      left &&
      (!right ||
        when ||
        (predicate &&
          /[은는]$/u.test(before.text) &&
          !after.words.some((t) => t.tag === "JKO")))
    ) {
      if (when && right) return;
      label = left;
      side = "before";
    } else {
      if (
        before.text &&
        !/^(?:on|in|at|during)$/iu.test(before.text) &&
        !tail &&
        !(
          i === 0 &&
          (before.words.some((t) => /^(?:VERB|AUX|JX)$/u.test(t.tag)) ||
            /[:：]\s*$/u.test(p.value.slice(0, date.start)))
        )
      )
        return;
      if (tail) right = right.slice(tail[0].length);
      review = before.words.some(t=> /^(?:VERB|AUX)$/u.test(t.tag) &&
        !dateIntroducers.has(t.lemma.toLowerCase()));
      if (wrapped) right = right.slice(1, -1).trim();
      right = right
        .replace(/\s+순(?:서)?(?:이다|입니다|이었다|였다)$/u, "")
        .trim();
      const offset = after.text.indexOf(right);
      const words = after.words
        .filter((t) => t.start >= offset)
        .map((t) => shift(t, -offset));
      label = eventName(right, words) ?? right;
      side = "after";
    }
    if (
      !label ||
      /\d/u.test(label) ||
      /^(?:before|after|about|until|since|around|through)\b/iu.test(label)
    )
      return;
    out.push({ date, label, side, review });
  }
  return out;
}
type Event = NonNullable<ReturnType<typeof temporal>>[number];
function dated(events: Event[]): Reading | Conflict | undefined {
  const labels = events.map((e) => e.label);
  if (events.length < 2 || !events.every((e) => e.side === events[0].side))
    return;
  if (
    !events.every(
      ({ date: d }, i) =>
        d.valid &&
        d.axis === events[0].date.axis &&
        (!i || d.order > events[i - 1].date.order),
    )
  )
    return { invalid: "time" };
  if (valid(labels))
    return {
      kind: "time",
      labels,
      observations: events.map((e) => e.date.raw),
      ...(events.some(e=>e.review)?{review:"시점을 소개하는 서술어의 의미 확인 필요"}:{}),
      rule: "시점별 사건의 문법적 대응",
    };
}

const markers = new RegExp(
  "(?:^|[\\s,，])(" + ordinal.source.slice(1) + ")",
  "giu",
);
function steps(p: Passage): Reading | undefined {
  const hits = Array.from(p.value.matchAll(markers)).map((m) => ({
    end: m.index + m[0].length,
    name: m[1],
    start: m.index,
  }));
  if (
    hits.length < 2 ||
    !/^(?:first|먼저|우선|첫째)/iu.test(hits[0].name) ||
    hits
      .slice(1)
      .some(
        (m, i) =>
          /^(?:first|먼저|우선|첫째)/iu.test(m.name) ||
          (i + 2 < hits.length &&
            /^(?:finally|lastly|마지막)/iu.test(m.name)) ||
          (i !== 0 && /^(?:second|둘째)/iu.test(m.name)) ||
          (i !== 1 && /^(?:third|셋째)/iu.test(m.name)),
      )
  )
    return;
  const labels: string[] = [];
  const first = slice(p, 0, hits[0].start);
  const suffix = first.text && /^first$/iu.test(hits[0].name);
  for (const [i, hit] of hits.entries()) {
    const part = slice(p, hit.end, hits[i + 1]?.start ?? p.value.length);
    if (suffix) {
      if (!i) {
        if (part.text) return;
        const verb = first.words.find((t) => t.tag === "VERB");
        if (!verb) return;
        const particle = first.words.find((t) => t.start >= verb.end);
        const offset =
          particle && /^(?:out|through)$/u.test(particle.lemma)
            ? particle.end
            : verb.end;
        labels.push(clean(first.text.slice(offset)));
      } else labels.push(clean(part.text.replace(/\band$/iu, "")));
    } else {
      const event = eventName(part.text, part.words);
      if (!event) return;
      labels.push(event);
    }
  }
  if (valid(labels))
    return { kind: "sequence", labels, rule: "명시한 순번에 연결된 동작" };
}

// Explicit boundaries can order nominal actions without ordinals. Each
// Korean aspect predicate must have its own case-marked complement. An
// English imperative chain requires a verb in every coordinated clause.
function directed(p: Passage): Reading | undefined {
  const terms = p.terms;
  const result = (labels: string[]): Reading | undefined =>
    valid(labels)
      ? { kind: "sequence", labels, rule: "방향과 함께 명시된 동작의 논항" }
      : undefined;
  const suffix = terms.find((t) => /^(?:순|순서)$/u.test(t.lemma));
  const topic = terms.find((t) => t.tag === "JX" && /^[은는]$/u.test(t.text));
  if (suffix && topic && topic.end < suffix.start) {
    const body = p.value.slice(topic.end, suffix.start).trim();
    const next = terms.find((t) => t.start === suffix.end);
    if (
      next &&
      (/^(?:으로|로)$/u.test(next.text) ||
        next.tag === "VCP" ||
        (next.tag === "JKO" &&
          terms.some(
            (t) => t.start > next.end && /^(?:지키|따르)$/u.test(t.lemma),
          )))
    ) {
      const items = body.split(/\s*(?:→|⇒|->|[,，])\s*/u);
      if (items.length > 1 && items.every((x) => !/[;:!?\d]/u.test(x)))
        return result(items);
    }
  }
  const start = terms.find((t) => t.lemma === "시작");
  if (start) {
    const finish = terms.find(
      (t) =>
        t.start > start.end && /^(?:마무리|끝내|끝나|종료)$/u.test(t.lemma),
    );
    const middle = terms.filter(
      (t) => t.start > start.end && t.lemma === "거치",
    );
    if (!finish || !middle.length || middle.at(-1)!.end >= finish.start) return;
    const labels: string[] = [];
    let at = topic && topic.end < start.start ? topic.end : 0;
    for (const marker of [start, ...middle, finish]) {
      const mark = terms.find(
        (t) =>
          t.start >= at &&
          t.end <= marker.start &&
          (marker === start || marker === finish
            ? /^(?:부터|로|으로)$/u.test(t.text)
            : t.tag === "JKO"),
      );
      if (!mark || p.value.slice(mark.end, marker.start).trim()) return;
      labels.push(clean(p.value.slice(at, mark.start)));
      if (marker === finish) break;
      const link = terms.find((t) => t.start >= marker.start && t.tag === "EC");
      if (!link) return;
      at = link.end;
    }
    return result(labels);
  }
  if (!/\bthen\b/iu.test(p.value)) return;
  const clauses = p.value.split(/\s*,?\s+(?:and\s+)?then\s+/iu);
  if (clauses.length < 3) return;
  const items = clauses.map(clean);
  if (/^to\s/iu.test(items[0]))
    items[0] = clean(items[0].slice(items[0].lastIndexOf(",") + 1));
  let at = 0;
  for (const item of items) {
    const i = p.value.indexOf(item, at);
    const verb = terms.find((t) => t.start === i && t.tag === "VERB");
    if (!verb || item.length <= verb.end - i || item.includes(",")) return;
    at = i + item.length;
  }
  return result(items);
}

function single(p: Passage): Reading | Conflict | undefined {
  const text = clean(p.value);
  if (
    p.guard ||
    p.voice ||
    !p.terms.length ||
    p.value.length > 720 ||
    /[\uFFFC?？≈~±<>]/u.test(text)
  )
    return;
  const scope = partitionMembers(text, p.terms);
  if (scope)
    return scope.invalid
      ? { invalid: "hierarchy" }
      : {
          kind: "hierarchy",
          labels: scope.labels,
          rule: "소속 논항과 명시된 하위 집합",
        };
  const flow = steps(p) ?? directed(p);
  if (flow) return flow;
  if (!/\d/u.test(text)) return;
  const slots = parallelSlots(p);
  if (!slots || slots.proof.kind !== "comparison" || slots.proof.review) return;
  const { proof } = slots;
  if (proof.labels.length < 3 || !valid(proof.labels)) return;
  // Compare a complete, repeated measurement under a shared topic or verb.
  // Unmarked numbers and independent full predicates stay with the clause binder.
  const header = p.terms.filter(
    (t) => t.end <= p.value.indexOf(proof.labels[0]),
  );
  if (!header.some((t) => /^(?:EC|JKB|JX|VERB|AUX)$/u.test(t.tag))) return;
  if (
    proof.observations?.some((x) => x.endsWith("일")) &&
    !/(?:기간|소요|일수)/u.test(text)
  )
    return;
  const object = header.find((t) => t.tag === "JKO");
  if (object && header.some((t) => t.lemma === "비교")) {
    const measure = text.slice(0, object.start).trim();
    const unit = proof.observations![0].replace(/^[\d.,\s]+/u, "");
    if (compatible(measure, unit) === false) return { invalid: "comparison" };
    return { ...proof, measure };
  }
  return proof;
}

// A source run can only borrow the head of an adjacent, explicit introduction.
// Terms are shifted onto one projection, while proof spans remain the original
// item/sentence ranges. A subordinate list starts a new owner.
function introduced(parts: Passage[]): Passage {
  let value = "";
  const terms: Term[] = [];
  for (const [i, p] of parts.entries()) {
    const text = clean(p.value);
    if (i) value += i === 1 ? ": " : ", ";
    for (const t of p.terms)
      terms.push(shift(t, value.length - p.value.indexOf(text)));
    value += text;
  }
  return { ...parts[0], value, terms };
}
export type Resolution = { parts: Passage[]; reading: Reading | Conflict };
export function bindIntroduction(
  p: Passage,
  rest: Passage[],
): Resolution | undefined {
  if (!/[:：]\s*$/u.test(p.value) || rest.length < 2 || rest.length > 7) return;
  const parts = [p, ...rest];
  if (
    parts.some(
      (q) =>
        q.guard ||
        protectedArgument(q) ||
        q.voice ||
        q.fenced ||
        q.task !== p.task ||
        q.task === false ||
        q.owner !== p.owner,
    ) ||
    rest.some(
      (q) => q.item === undefined || q.parent !== p.item || q.value.length > 96,
    ) ||
    new Set(rest.map((q) => q.item)).size !== rest.length
  )
    return;
  const frame = introduced(parts);
  const reading = single(frame);
  if (reading) {
    if ("invalid" in reading) return { parts, reading };
    if (
      reading.labels.length ===
      rest.length + Number(reading.kind === "hierarchy")
    )
      return { parts, reading };
    return;
  }
  const labels = parts.map((q) => clean(q.value));
  if (
    !valid(labels) ||
    labels.some((x) => /\d/u.test(x)) ||
    parts.some((q) =>
      q.terms.some((t) =>
        /^(?:VERB|AUX|VV|EC|EF|XSV|SCONJ|CCONJ)$/u.test(t.tag),
      ),
    )
  )
    return;
  return {
    parts,
    reading: {
      kind: "hierarchy",
      labels,
      rule: "표제와 인접한 목록",
      review: "하위 분류 여부 확인 필요",
    },
  };
}
export function resolveGrounding(units: Passage[]): Resolution[] {
  const out: Resolution[] = [];
  const queue: { p: Passage; events: Event[] }[] = [];
  const flush = () => {
    const reading = dated(queue.flatMap((x) => x.events));
    if (reading) out.push({ parts: queue.map((x) => x.p), reading });
    queue.length = 0;
  };
  for (const p of units) {
    if (
      p.guard ||
      protectedArgument(p) ||
      p.voice ||
      p.fenced ||
      p.task === false ||
      p.value.length > 720
    ) {
      flush();
      continue;
    }
    const dates = /\d/u.test(p.value) ? dateFields(p.value) : [];
    if (dates.length) {
      const events = temporal(p, dates);
      if (!events) {
        flush();
        continue;
      }
      if (events.length > 1) flush();
      queue.push({ p, events });
      if (events.length > 1) flush();
      continue;
    }
    flush();
    const reading = single(p);
    if (reading) out.push({ parts: [p], reading });
  }
  flush();
  return out;
}
