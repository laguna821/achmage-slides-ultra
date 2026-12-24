import { boundaryMatches } from "../textBoundary";
import { comparableLabels } from "./parallelMeasures";
import type { Passage, Term } from "./binding";
import { suggest, type RelationEvidence } from "./evidence";

// Horizontal dependencies. A group of aligned slots can share an operator and
// a unit. It cannot borrow a subject, a value, or the scope of a neighbour.
type Segment = { start: number; end: number; raw: string; words: Term[] };
type Cell = Segment & {
  value: string;
  unit: string;
  stamp?: number;
  at: number;
};
type Fact = Pick<
  RelationEvidence,
  "kind" | "labels" | "observations" | "rule"
> & {
  review?: string;
};
const strip = (x: string) => x.replace(/^[\s,，.:：—–]+|[\s.,，。]+$/gu, "");
const key = (x: string) =>
  x.normalize("NFC").toLowerCase().replace(/\s+/gu, "");
const uncertain =
  /[?？<>=~≈±\uFFFC]|(?:가정|예시|허구|가상|불확실|가능성|하거나|또는|미확인|초과|이하|미만|이상|추정|가령|제외|아니|않|대신|계획이|예정이)|\b(?:or|nor|if|may|might|would|should|could|whether|perhaps|unless|without|not|no|never|approximately|except|instead|examples?|planned|expected|estimated|proposed|forecast|assuming|hypothetical|about|alleged|uncertain|invalid|disputed)\b/iu;
const cleanLabel = (s: string) =>
  !!s &&
  s.length <= 64 &&
  /[\p{L}]/u.test(s) &&
  !/[?？;|→]/u.test(s) &&
  !/^(?:total|average|sum|subtotal|combined|each|all|both|between|including|per|over|under|from)\b|(?:합계|소계|총계|전체|평균|각각|모두|최대|최소)/iu.test(
    s,
  );
const valid = (labels: string[]) =>
  labels.every(cleanLabel) && new Set(labels.map(key)).size === labels.length;
const numeric =
  /(?:(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%포인트|[%‰]|[a-zA-Zµ°]+(?:\/[a-zA-Z]+)?|[가-힣]+)/gu;
const dates =
  /(?:\d{4}(?:-\d{2}-\d{2}|\/\d{2}\/\d{2}|년(?:\s*\d{1,2}월(?:\s*\d{1,2}일)?)?)|(?:[01]\d|2[0-3]):[0-5]\d)(?!\d)/gu;
const marking =
  /^(?:and then|and|then|but|while|whereas)\s+|^(?:그리고|및|또한|반면에?)\s+/iu;
const particles = /(?:에서는|에는|으로는|에서|은|는|이|가|을|를)$/u;

function segment(u: Passage, from: number, to: number): Segment {
  const all = u.value.slice(from, to);
  const raw = strip(all).replace(marking, "");
  const start = from + all.indexOf(raw),
    end = start + raw.length;
  return {
    raw,
    start,
    end,
    words: u.terms.filter((t) => t.start >= start && t.end <= end),
  };
}
function rows(u: Passage) {
  const out: Segment[] = [];
  let from = 0;
  for (const m of u.value.matchAll(
    /[,，](?!\d{3}(?:[,.\s]|$))\s*|[·、]\s*|\s+\band\b\s+|\s+및\s+/giu,
  )) {
    const s = segment(u, from, m.index);
    if (s.raw) out.push(s);
    from = m.index + m[0].length;
  }
  out.push(segment(u, from, u.value.length));
  return out;
}
function cell(s: Segment): Cell | undefined {
  const ds = Array.from(boundaryMatches(s.raw, dates, left => !/\d$/.test(left)));
  if (ds.length) {
    if (ds.length !== 1) return;
    const date = ds[0],
      value = date[0],
      parts = value.match(/\d+/g)!.map(Number);
    let stamp: number;
    if (value.includes(":")) stamp = parts[0] * 60 + parts[1];
    else {
      const [year, m = 1, d = 1] = parts;
      const utc = new Date(Date.UTC(year, m - 1, d));
      if (
        utc.getUTCFullYear() !== year ||
        utc.getUTCMonth() !== m - 1 ||
        utc.getUTCDate() !== d
      )
        return;
      stamp = utc.valueOf();
    }
    return {
      ...s,
      value,
      unit: "date:" + parts.length + (value.includes(":") ? "clock" : ""),
      stamp,
      at: date.index,
    };
  }
  const nums = Array.from(boundaryMatches(s.raw, numeric, left => !/[\p{N}.,+−-]$/u.test(left)));
  if (nums.length !== 1 || s.raw.match(/\d+(?:[.,]\d+)*/gu)?.length !== 1)
    return;
  const m = nums[0];
  let unit = m[1];
  if (/[가-힣]/u.test(unit)) {
    const start = s.start + m.index + m[0].length - unit.length;
    const suffix = s.words.find(
      (t) => t.start > start && /^(?:J|VCP|EC|EF|EP)/.test(t.tag),
    );
    if (suffix && suffix.start < start + unit.length)
      unit = unit.slice(0, suffix.start - start);
    unit = unit.replace(
      /(?:으로|로|이었다|였다|이다|이며|이고|은|는|이|가|을|를|씩)$/u,
      "",
    );
  }
  if (!unit || /^(?:in|of|and|or|to|on|at|from|for|per|by|년|월)$/iu.test(unit))
    return;
  return {
    ...s,
    value: m[0].slice(0, m[0].length - m[1].length) + unit,
    unit,
    at: m.index,
  };
}
// A whole noun can be tagged as one unknown word. Recover a shared topic
// only with two independent case tags and matching allomorphs in every row.
// This does not license removing lexical endings (notably object markers).
function topicSeries(cells:Cell[], leading:string[]){
  const edges=leading.map((x,i)=>{
    const last=x.at(-1),stem=x.charCodeAt(x.length-2);
    if(!(stem>=0xac00 && stem<=0xd7a3) ||
        last!==((stem-0xac00)%28 ? "은":"는")) return -1;
    const edge=cells[i].start+x.length;
    return Number(cells[i].words.some(t=>t.tag==="JX" && t.end===edge));
  });
  return edges.every(x=>x>=0) && edges.filter(x=>x===1).length>=2;
}
function noun(s: string, words: Term[], first: boolean, sharedTopic=false) {
  let r = strip(s);
  if (!r) return "";
  if (first) {
    // Only the leading member may carry a fronted shared topic. Restrict
    // removal to a marked boundary, never a fixed number of words.
    const start = r.lastIndexOf(":");
    if (start >= 0) r = strip(r.slice(start + 1));
    const body = words.filter((t) => t.end - words[0].start <= s.length);
    const boundary = body
      .filter(
        (t) =>
          /^(?:VERB|AUX|JX|JKB|EC)$/u.test(t.tag) &&
          (t.role === "predicate" || /^(?:JX|EC|JKB|VERB)$/u.test(t.tag)) &&
          t.end - words[0].start < s.length - 1,
      )
      .at(-1);
    if (
      start < 0 &&
      boundary &&
      /\s/u.test(
        s.slice(
          boundary.end - words[0].start,
          boundary.end - words[0].start + 1,
        ),
      )
    ) {
      const bare = strip(s.slice(boundary.end - words[0].start));
      if (bare && cleanLabel(bare)) r = bare;
    }
  }
  r = r.replace(/\s+(?:at|on|during|in|was|were|is|are|of|with|by|for)$/iu, "").trim();
  // Final syllables alone do not identify a case suffix. Check both ends
  // against a contiguous run of case/topic tags in the original segment.
  const suffix = r.match(particles)?.[0];
  if(sharedTopic && suffix && /^(?:은|는)$/u.test(suffix))return r.slice(0,-1).trim();
  if (suffix && words.length) {
    const end=words[0].start+s.lastIndexOf(r)+r.length;
    let at=end;
    for(const word of words.slice().reverse()) {
      if(word.end>at) continue;
      if(word.end!==at || !/^J(?:X|K[OSB])$/u.test(word.tag)) break;
      at=word.start;
      if(end-at===suffix.length) return r.slice(0,-suffix.length).trim();
    }
  }
  return r;
}
function series(u: Passage, parts: Segment[]): Fact | undefined {
  const cells = parts.map(cell);
  if (!cells.every((x): x is Cell => !!x)) return;
  const unit = cells[0].unit;
  if (
    !cells.every(
      (c, i) =>
        c.unit === unit &&
        (i === 0 || c.stamp === undefined || c.stamp > cells[i - 1].stamp!),
    )
  )
    return;
  const leading = cells.map((x) => x.raw.slice(0, x.at).trim());
  const sharedTopic=topicSeries(cells,leading);
  const tail = cells.map((c) => strip(c.raw.slice(c.at + c.value.length)));
  const endMark = /^(?:에|은|는|이|가|부터|까지|[입니다였었고며]+)?\s*/u;
  const bridge = /^(?:at|for|in|to|of|on|by|with|from)\s+/iu;
  const prefix = tail[0].match(bridge)?.[0].toLowerCase();
  let labels: string[];
  let review: string | undefined;
  if (
    prefix &&
    tail.every((x) => x.match(bridge)?.[0].toLowerCase() === prefix) &&
    leading.slice(1).every((x) => !x)
  ) {
    labels = tail.map((x) => strip(x.replace(bridge, "")));
  } else if (
    cells[0].stamp !== undefined &&
    leading.slice(1).every((x) => !x) &&
    tail.every(Boolean)
  ) {
    labels = tail.map((x) =>
      x
        .replace(endMark, "")
        .split(/\s+(?=순|이었|이루|진행)/u)[0]
        .trim(),
    );
  } else {
    if (
      leading.some((x) => !x) ||
      tail.slice(0, -1).some((x) => x.replace(endMark, ""))
    )
      return;
    // If the relation word is overt in every row, it must agree. Mixing
    // "bought" and "sold" cannot create a shared measurement.
    const parallelModifier = leading.every((x) => /\s(?:at|with)$/iu.test(x));
    const verbal = cells.map((c) =>
      parallelModifier
        ? undefined
        : c.words
            .filter(
              (t) =>
                t.tag === "VERB" &&
                t.start > c.start &&
                t.end <= c.start + c.at,
            )
            .at(-1),
    );
    // Two full predicates are owned by the clause binder. Do not reinterpret
    // just their quantities as a second reading.
    if (cells.length === 2 && verbal.some(Boolean)) return;
    if (
      verbal.slice(1).some(Boolean) &&
      !verbal.every((t) => t && t.lemma === verbal[0]?.lemma)
    )
      return;
    if (
      cells.length === 2 &&
      !leading.every((x) => /\s(?:at|with|was|were|is|are)$/iu.test(x))
    ) {
      // Unmarked pairs might be separate labels. No automatic comparison.
      if (tail.some(Boolean) || leading.some((x) => /\s/u.test(x))) return;
      review = "공통 측정 기준 확인 필요";
    }
    labels = cells.map((c, i) => {
      const head = verbal[i];
      if (parallelModifier && !i) {
        // "the ... stand at" and "the ... set at" can be tagged as
        // predicates. A repeated determiner governs the entire noun group.
        const others = leading
          .slice(1)
          .map((v) => v.split(/\s+/u)[0].toLowerCase());
        const article = c.words.find(
          (t) =>
            t.tag === "DET" &&
            t.start < c.start + c.at &&
            others.every((name) => name === t.lemma),
        );
        if (
          article &&
          c.words.some((t) => t.tag === "VERB" && t.end <= article.start)
        )
          return noun(
            leading[i].slice(article.start - c.start),
            c.words,
            false,
          );
      }
      return head && verbal.every(Boolean)
        ? strip(c.raw.slice(0, head.start - c.start))
        : noun(leading[i], c.words, i === 0, sharedTopic);
    });
  }
  if (!valid(labels) || labels.some((x) => /\d/u.test(x))) return;
  if (
    labels.some(
      (x) =>
        x.split(/\s+/).length >
        Math.min(...labels.map((l) => l.split(/\s+/).length)) + 3,
    )
  )
    return;
  const temporal = cells[0].stamp !== undefined;
  // Timelines need both a date and an event. Values in prose are parallel
  // only if punctuation and a shared grammatical or numeric axis agree.
  if (
    !temporal &&
    !review &&
    cells.length === 2 &&
    !u.clauses.some((c) => c.dependencies.length) &&
    !/\b(?:and|at|for)\b|[:：은는]/iu.test(u.value)
  )
    return;
  return {
    kind: temporal ? "time" : "comparison",
    labels,
    observations: cells.map((c) => c.value),
    review,
    rule: temporal
      ? "병렬 사건과 시점의 일대일 대응"
      : "병렬 명사구와 같은 단위의 일대일 대응",
  };
}

function phrases(parts: Segment[]): Fact | undefined {
  // A parallel list is unordered until the governing phrase supplies
  // containment, or endpoints and intermediate positions supply direction.
  const first = parts[0].raw,
    last = parts.at(-1)!.raw;
  const mark =
    /\b(?:start|begin|open|continue|proceed|finish|close|end)(?:s|ed)?\s+(?:with|by|at)\s+/iu;
  const markers = parts.map((p) => mark.exec(p.raw));
  if (
    markers.every(Boolean) &&
    /^(?:start|begin|open)/iu.test(markers[0]![0]) &&
    /^(?:end|finish|close)/iu.test(markers.at(-1)![0]) &&
    markers.slice(1, -1).every((m) => /^(?:continue|proceed)/iu.test(m![0]))
  ) {
    const labels = parts.map((p, i) =>
      strip(p.raw.slice(markers[i]!.index + markers[i]![0].length)),
    );
    if (valid(labels))
      return { kind: "sequence", labels, rule: "시작·중간·종료의 동등 목적어" };
  }
  const open =
    /\b(?:contains?|includes?|consists?\s+of|comprises?|is\s+divided\s+into)\s+|(?:은|는|에는)\s+/iu.exec(
      first,
    );
  if (!open) {
    // An unmarked heading can label a group or introduce examples. Require
    // nominal complements and leave the interpretation to the author.
    const title = /^([^：:]{1,32})[:：]\s*(.+)$/u.exec(first);
    if (
      !title ||
      parts.length < 3 ||
      parts.some((p) =>
        p.words.some((t) =>
          /^(?:VERB|AUX|ADP|SCONJ|ADV|J.+|V.+|E.+|XSV)$/u.test(t.tag),
        ),
      )
    )
      return;
    const labels = [
      title[1].trim(),
      title[2].trim(),
      ...parts.slice(1).map((p) => p.raw),
    ];
    if (
      !valid(labels) ||
      labels.some((x) => !/^[\p{L}\p{M} -]{1,48}$/u.test(x))
    )
      return;
    return {
      kind: "hierarchy",
      labels,
      rule: "표제와 병렬 명사구",
      review: "하위 분류 여부 확인 필요",
    };
  }
  const parent = strip(first.slice(0, open.index));
  const nominal = parts.map((p) => p.raw);
  nominal[0] = strip(first.slice(open.index + open[0].length));
  const sequence = last.match(
    /\s+(?:순서|순)(?:으?로|이다|이다[.]?|입니다|에|$)/u,
  );
  const divide = last.match(
    /(?:으?로|으로)\s*(?:구성|나뉘|나눈|분류|구분|이루)/u,
  );
  const closing = sequence ?? divide;
  if (/^[가-힣]/u.test(open[0]) && !closing) return;
  if (closing)
    nominal[nominal.length - 1] = strip(last.slice(0, closing.index));
  const labels = sequence ? nominal : [parent, ...nominal];
  if (!valid(labels) || labels.some((x) => /\d/u.test(x))) return;
  if (
    parts.some((p, i) =>
      p.words.some(
        (t) =>
          /^(?:VERB|ADP|SCONJ)$/u.test(t.tag) &&
          (i !== 0 || t.start >= p.start + open.index + open[0].length),
      ),
    )
  )
    return;
  return {
    kind: sequence ? "sequence" : "hierarchy",
    labels,
    rule: sequence ? "방향이 명시된 병렬 단계" : "하나의 소속 술어와 병렬 논항",
  };
}

// Read an inline record set from the values outwards. A separator is a
// structural boundary only when it recurs *between* complete fields. This
// keeps decimals, digit grouping and units like km/h inside their own cell.
// A trailing condition, missing field, second axis or duplicate entity
// invalidates the whole run. Never promote just its well-formed prefix.
function recordSeries(p: Passage) {
  const source = p.value.replace(/[.。]?\s*$/u, "");
  const tokens = Array.from(boundaryMatches(source, numeric, left => !/[\p{N}.,+−-]$/u.test(left)));
  if (tokens.length < 3 || tokens.length > 7) return;
  const parts: Segment[] = [];
  const labels: string[] = [];
  const observations: string[] = [];
  const unit = tokens[0][1];
  if (/^(?:년|월|일|시|분기|세|days?|months?|years?|am|pm)$/iu.test(unit))
    return;
  let at = 0, boundary = "";
  for (const token of tokens) {
    let gap = source.slice(at, token.index);
    if (at) {
      const edge = /^\s+([\p{Po}\p{So}|｜])\s+/u.exec(gap);
      if (!edge || (boundary && edge[1] !== boundary)) return;
      boundary = edge[1];
      at += edge[0].length;
      gap = gap.slice(edge[0].length);
    }
    if (!/^[\p{L}\p{M}]+\s+$/u.test(gap)) return;
    const label = gap.trim();
    const part = segment(p, at, token.index + token[0].length);
    const field = cell(part);
    if (!field || !part.words.length || field.unit !== unit ||
        field.stamp !== undefined || token[1] !== unit ||
        field.value !== token[0] || part.raw !== gap + token[0] ||
        token[0].replace(/\D/gu, "").length > 15) return;
    labels.push(label);
    observations.push(token[0]);
    parts.push(part);
    at = part.end;
  }
  if (at !== source.length || !valid(labels) || !comparableLabels(labels))
    return;
  const proof: Fact = {
    kind: "comparison",
    labels,
    observations,
    rule: "원문 전체에 반복되는 항목·수치·단위의 대응",
  };
  return { parts, proof };
}

export function parallelSlots(u: Passage) {
  if (
    u.fenced ||
    u.task === false ||
    !u.terms.length ||
    u.value.length > 700 ||
    u.guard ||
    uncertain.test(u.value) ||
    u.value.includes("→")
  )
    return;
  const records = /\d/u.test(u.value) ? recordSeries(u) : undefined;
  if (records) return records;
  const parts = rows(u);
  if (
    parts.length < 2 ||
    parts.length > 7 ||
    parts.some((p) => !p.raw || !p.words.length)
  )
    return;
  const proof = /\d/.test(u.value)
    ? series(u, parts)
    : parts.length >= 3
      ? phrases(parts)
      : undefined;
  if (!proof) return;
  return { proof, parts };
}

export function coordinate(u: Passage, relations: RelationEvidence[]) {
  const slots = parallelSlots(u);
  if (!slots) return;
  const { proof, parts } = slots;
  if (
    proof.kind === "comparison" &&
    proof.observations?.some((value) => value.endsWith("일")) &&
    !/(?:기간|소요|일수)/u.test(u.value)
  )
    return;
  const overlaps = relations.filter((f) => f.start < u.end && u.start < f.end);
  // Prefer exact evidence which is already linked to a table or explicit
  // edit. Broad and nested readings must not erase one another.
  if (
    overlaps.some(
      (f) =>
        f.kind === proof.kind ||
        !((f.status === "confirmed" && f.slots?.length) ||
          (f.status === "rejected" && !f.labels.length)),
    )
  )
    return;
  const { start, end } = u;
  const { review, ...evidence } = proof;
  const fact: RelationEvidence = {
    ...evidence,
    status: "confirmed",
    start,
    end,
    support: parts.map((p) => ({
      start: u.roots[p.start],
      end: u.roots[p.end - 1] + 1,
    })),
  };
  if (review) suggest(fact, review);
  relations.push(fact);
}
