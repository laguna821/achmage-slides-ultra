import { splitKeepingLeft } from "../textBoundary";
import {
  compatible,
  comparableLabels,
  parallelMeasures,
} from "./parallelMeasures";
import type { DiagramSpec } from "../v2/atlas";
import { quantities, type Quantity } from "./quantity";

interface Observation {
  owner: string;
  metric: string;
  value: Quantity;
  predicate: string;
  axis: string;
}
export interface Claim {
  spec: DiagramSpec;
  rule: string;
  used: number;
  /** A witnessed comparison retains both full conditional clauses. */
  observedBranches?: boolean;
}
const summary =
  /(?:합계|소계|총계|모두|총액|증가|증감|차이|변화량|나머지|대비|이상|이하|최소|최대|미만|초과)/u;
const topic = /^(.{1,36}?)(?:에서는|에는|에서|은|는|이|가)$/u;
const copula =
  /^(?:이었다|였다|이다|다|이었습니다|였습니다|입니다|이었고|였고|이고|였으며|이었으며|이며)$/u;
const period =
  /^(?:\d{4}년|\d{1,2}월|[1-4]분기|(?:상|하)반기|지난해|작년|올해|전년|금년)$/u;
const normalize = (v: string) => v.trim().replace(/\s+/gu, " ").toLowerCase();
const head = (s: string) => s.trim().split(/\s+/u).at(-1) ?? "";

function point(s: string, kind?: Observation): Observation | undefined {
  const [q, extra] = quantities(s);
  if (!q || extra || summary.test(s)) return;
  const prefix = s.slice(0, q.at).trim();
  const suffix = s.slice(q.end).trim();
  if (!prefix || !suffix || /[-+−~:：\uFFFC→、]/u.test(prefix)) return;
  let owner = "",
    metric = "",
    axis = "";
  // Dependent nouns carry no common metric on their own.
  if (/\s(?:것|경우|부분|항목)[은는이가]$/u.test(prefix)) return;
  const particle = topic.exec(prefix);
  const dual =
    /^(.{1,28}?)(?:은|는)\s+(.{1,28}?)(?:이|가|에서는|에서|에는)$/u.exec(
      prefix,
    );
  const dated = /^(.{1,24}?)(?:은|는)\s+(.{1,16})$/u.exec(prefix);
  const stat =
    /^(.{1,30}?)(?:의)?\s+((?:평균|중앙|최저|최고|누적)\s+\S+)[이가은는]$/u.exec(
      prefix,
    );
  if (stat) {
    owner = stat[1];
    metric = stat[2];
    axis = "owner";
  } else if (particle && particle[1].includes("의 ")) {
    const split = particle[1].lastIndexOf("의 ");
    owner = particle[1].slice(0, split);
    metric = particle[1].slice(split + 2);
    axis = "owner";
  } else if (dual) {
    const [, a, b] = dual;
    const initialPeriod = period.test(a);
    // The subject can precede or follow the measurement. Use overt case
    // marking and observable parallel syntax, never a list of organisation names.
    const metricFirst =
      !initialPeriod &&
      (/(?:에서는|에는|에서)$/u.test(prefix) ||
        /(?:율|률|량|수|간|액|비|도|이|격|게)$/u.test(a));
    owner = metricFirst ? b : a;
    metric = metricFirst ? a : b;
    axis = period.test(owner) ? "date" : "owner";
  } else if (dated && period.test(dated[2])) {
    owner = dated[2];
    metric = dated[1];
    axis = "date";
  } else if (particle) {
    owner = particle[1];
    if (/[이가은는]\s|\d+(?![월년])/u.test(owner) && !period.test(owner))
      return;
    axis = period.test(owner) ? "date" : "owner";
    if (
      kind?.metric &&
      kind.axis === axis &&
      (axis === "date" || sameClass(kind.owner, owner))
    )
      metric = kind.metric;
  } else return;
  if (
    !owner ||
    owner.length > 32 ||
    /[,:，]|(?:그리고|또는|및)\s/u.test(owner + metric) ||
    /^(?:나|그|이|저|그것|이것|누구|어느|결과|합|전체)$/u.test(owner)
  )
    return;
  const predicate = copula.test(suffix)
    ? "="
    : suffix.replace(/^(?:이|가|을|를)\s+/u, "");
  if (
    predicate !== "=" &&
    !/^[가-힣]{2,14}(?:했다|됐다|었다|았다|였다|혔다|졌다|왔다|갔다|냈다|했습니다|었습니다)$/u.test(
      predicate,
    )
  )
    return;
  return { owner, metric, value: q, predicate, axis };
}
function sameClass(a: string, b: string) {
  if (period.test(a) || period.test(b)) {
    const key = (s: string) =>
      s
        .replace(/^(?:전년|작년|지난해|금년|올해)$/u, "년")
        .replace(/^[상하](?=반기)/u, "")
        .replace(/^\d+/u, "");
    return key(a) === key(b);
  }
  const x = head(a),
    y = head(b);
  return (
    x === y ||
    (!/\s/u.test(a + b) &&
      x.length >= 2 &&
      y.length >= 2 &&
      x.at(-1) === y.at(-1))
  );
}

function joined(sentences: string[]): Claim | undefined {
  const start = point(sentences[0]);
  if (!start) return;
  const parts = [start];
  for (const text of sentences.slice(1)) {
    const next = point(text, start);
    if (
      !next ||
      next.axis !== start.axis ||
      next.value.unit !== start.value.unit ||
      normalize(start.metric) !== normalize(next.metric) ||
      start.predicate !== next.predicate ||
      (!start.metric &&
        start.predicate === "=" &&
        !sameClass(start.owner, next.owner)) ||
      (start.axis === "date" && !sameClass(start.owner, next.owner)) ||
      parts.some((x) => normalize(x.owner) === normalize(next.owner))
    )
      break;
    parts.push(next);
  }
  if (
    parts.length < 2 ||
    !comparableLabels(parts.map((x) => x.owner)) ||
    (start.metric && compatible(start.metric, start.value.unit) === false)
  )
    return;
  // A shared action needs its words in the diagram. Do not turn a count in
  // a predicate into an unqualified quantitative scale.
  if (start.predicate !== "=")
    return literal(
      sentences.slice(0, parts.length),
      "같은 동작과 단위로 기록된 관측",
    );
  return {
    used: parts.length,
    rule: "관측 주체와 공통 지표·단위가 일치한 연속 문장",
    spec: {
      family: "bar",
      labels: parts.map((x) => x.owner),
      values: parts.map((x) => x.value.raw),
      ...(start.metric ? { measure: start.metric } : {}),
    },
  };
}
function literal(labels: string[], rule: string): Claim {
  return {
    used: labels.length,
    rule,
    spec: { family: "bar", labels, values: [] },
  };
}

// A common condition is not a fact. Both consequents must independently
// describe completed, parallel observations of the same unit and verb.
function witnessed(sentences: string[]): Claim | undefined {
  const clauses = splitKeepingLeft(sentences[0],
    /([가-힣]고)[,，]?\s+(?=[^,，]{1,32}면\s)/u,
  );
  const two = clauses.length === 1 && sentences[1]?.includes("면 ");
  if (two) clauses.push(sentences[1]);
  if (clauses.length !== 2) return;
  const observations = clauses.map((s) => {
    const m = /^(.{1,36}?면)\s+(.+)$/u.exec(s);
    if (
      !m ||
      /면\s/u.test(m[2]) ||
      /(?:다면|라면|했으면|았으면|었으면|였으면)$/u.test(m[1])
    )
      return;
    const [q, more] = quantities(m[2]);
    if (!q || more || q.at > 0) return;
    const rest = m[2].slice(q.end).trim();
    // Compare the whole consequent. Matching the last verb alone would
    // ignore an object change or an intervening negator.
    if (/(?:^|\s)(?:안|못)(?=\s|[가-힣])/u.test(rest)) return;
    const verb = /(?:^|\s)([가-힣]+)(?:고|다)$/u.exec(rest)?.[1];
    if (!verb || (verb.charCodeAt(verb.length - 1) - 0xac00) % 28 !== 20)
      return;
    return {
      q,
      verb: rest.slice(0, -1).replace(/^[이가을를]\s+/u, ""),
      condition: m[1],
    };
  });
  const [a, b] = observations;
  if (
    !a ||
    !b ||
    a.condition === b.condition ||
    a.verb !== b.verb ||
    a.q.unit !== b.q.unit
  )
    return;
  return {
    ...literal(clauses, "두 조건에서 같은 동작을 관측한 원문"),
    used: two ? 2 : 1,
    observedBranches: true,
  };
}

// A part-of statement followed by counts can be compared only verbatim.
// Never inherit a denominator from another group or invent a percentage.
function linkedCounts(pair: string[]) {
  const [a, b] = pair;
  if (/(?:중(?:에서)?|가운데)\s/u.test(b)) return;
  const [total, part, other] = quantities(a);
  if (
    !total ||
    !part ||
    other ||
    total.unit !== part.unit ||
    part.rank > total.rank ||
    total.rank === 0 ||
    !/^\s*(?:중(?:에서)?|가운데)\s*$/u.test(a.slice(total.end, part.at))
  )
    return;
  const verb = a
    .slice(part.end)
    .trim()
    .replace(/^[이가을를]\s+/u, "");
  if (!/^[가-힣]{2,14}다$/u.test(verb) || !b.endsWith(" " + verb)) return;
  const values = quantities(b);
  if (!values.length || !values.every((q) => q.unit === part.unit)) return;
  if (!/^같은\s+\S+(?:에서|에서는|의)\s/u.test(b) && !/(?:반면|비교)/u.test(b))
    return;
  return literal([a, b], "같은 조사에서 관측한 부분 수와 별도 건수");
}

/** Compare only like-for-like populations. Preserve the whole observation,
 * including its denominator, never extrapolate a rate. */
function fractions([a, b]: string[]): Claim | undefined {
  if (
    !b ||
    ![a, b].every((v) => v.length <= 48 && /(?:중|가운데)/u.test(v)) ||
    !b.includes("같은 ")
  )
    return;
  const parts = [a, b].map((s) => {
    const [base, count, extra] = quantities(s);
    if (
      !base ||
      !count ||
      extra ||
      !base.rank ||
      base.rank < count.rank ||
      base.unit !== count.unit ||
      !/^\s*(?:중(?:에서)?|가운데)(?:\s+[^,，.]{1,18})?\s*$/u.test(
        s.slice(base.end, count.at),
      )
    )
      return;
    if (!/(?:었다|였다|았다|됐다|했다|왔다|갔다|이다)$/u.test(s)) return;
    return {
      ...base,
      subject: s.slice(0, base.at).endsWith("같은 "),
      predicate: s
        .slice(count.end)
        .trim()
        .replace(/^[이가을를]\s+/u, ""),
    };
  });
  if (
    parts[0] &&
    parts[1] &&
    parts[0].unit === parts[1].unit &&
    parts[0].rank === parts[1].rank &&
    (parts[1].subject || parts[0].predicate === parts[1].predicate)
  )
    return literal([a, b], "명시한 공통 모집단과 부분 관측");
}

// Shared predicate at the end of a parallel series. Bind only a common
// particle and metric, require every operand to end at its clause boundary.
function series(sentences: string[]): Claim | undefined {
  const body = sentences[0];
  if (!/[,，]/u.test(body) || summary.test(body)) return;
  const operands = body.split(/[,，]\s+/u);
  if (operands.length < 2 || operands.length > 7) return;
  const labels: string[] = [],
    values: string[] = [];
  let measure = "",
    ending = "",
    unit = "",
    used = 1;
  for (const [i, clause] of operands.entries()) {
    const [q, extra] = quantities(clause);
    if (!q || extra || (i && unit !== q.unit)) return;
    const tail = clause.slice(q.end).trim();
    if (i === operands.length - 1 ? !copula.test(tail) : !!tail) return;
    let prefix = clause.slice(0, q.at).trim();
    if (!i) {
      const topic = /^(.{1,46})[은는]\s+(.+)$/u.exec(prefix);
      if (!topic || /^(?:목표|실적|기준|전년|올해)$/u.test(topic[1])) return;
      measure = topic[1];
      prefix = topic[2];
    }
    const head = /^(.{1,32}?)(에서는|에서|에는|이|가)$/u.exec(prefix);
    if (!head) return;
    const mark = /^[이가]$/u.test(head[2]) ? "subject" : head[2];
    if (i && ending !== mark) return;
    ending = mark;
    unit = q.unit;
    labels.push(head[1]);
    values.push(q.raw);
  }
  // Numeric declarations share the rank, alias and dimension checks of
  // the base grammar. For counted objects require a parallel classifier
  // plus an explicit counted noun when the head is not a named measure.
  const numeric = values.some((v) => /^\d/u.test(v));
  const classified = compatible(measure, unit);
  if (numeric) {
    const parsed = parallelMeasures(body)?.spec;
    if (
      !parsed ||
      parsed.measure !== measure ||
      parsed.labels.some((v, i) => v !== labels[i])
    )
      return;
  } else if (
    !comparableLabels(labels) ||
    classified === false ||
    (!classified &&
      (!/^(?:사람|팀|권|명|개|건|회|대|곳|칸|장|쪽|줄|통|척|마리)$/u.test(
        unit,
      ) ||
        !/\s+\S+$/u.test(measure)))
  )
    return;
  const tail = sentences[1];
  if (tail && /^같은\s/u.test(tail) && !summary.test(tail)) {
    const [q, another] = quantities(tail);
    if (q && !another && q.unit === unit) {
      const ref = /^(같은\s+\S+[을를]\s+\S+\s+(\S+?))[은는]\s*$/u.exec(
        tail.slice(0, q.at),
      );
      const suffix = tail.slice(q.end);
      if (
        ref &&
        labels.every((v) => sameClass(v, ref[2])) &&
        comparableLabels([...labels, ref[2]]) &&
        (copula.test(suffix) ||
          (/^[이가]\s+걸렸다$/u.test(suffix) && /시간|기간/u.test(measure)))
      ) {
        labels.push(ref[1]);
        values.push(q.raw);
        used++;
      }
    }
  }
  return {
    used,
    rule: "공통 의미역과 문장 끝의 서술어를 공유한 관측열",
    spec: { family: "bar", measure, labels, values },
  };
}

// Where one measurement has two speech forms, compare literal statements.
// Never reuse the first value's metric for an unrelated second observation.
function commonBasis([a, b]: string[]): Claim | undefined {
  if (!b || a.length > 48 || b.length > 48 || summary.test(a + b)) return;
  const [x, more] = quantities(a),
    [y, extra] = quantities(b);
  if (
    x &&
    y &&
    !more &&
    !extra &&
    x.unit === y.unit &&
    copula.test(a.slice(x.end)) &&
    /(?:율|률|량|수|간|액|비|도|격|게)[은는]\s+\S+[이가]\s*$/u.test(
      a.slice(0, x.at),
    ) &&
    /^.{1,20}?[은는]\s+같은\s+\S+(?:에|에서|동안|의)\s*$/u.test(
      b.slice(0, y.at),
    ) &&
    /^(?:[을를]\s+기록했다|이었다|였다|로\s+나타났다)$/u.test(b.slice(y.end))
  )
    return literal([a, b], "같은 범위를 명시한 측정 기록");
  // Accept local currency or scientific count units only when both means
  // state exactly the same non-empty dimension in a measurement predicate.
  const means = [a, b].map((v) =>
    /평균[은는이가]?\s+(\d+(?:[.]\d+)?)\s*([가-힣a-zA-Z]{1,8}?)(?:으?로\s+(?:집계됐다|측정됐다|나타났다)|이었다|였다|이다)$/u.exec(
      v,
    ),
  );
  const basis = (v: string) =>
    v.match(/(?:^|\s)(?:한|1)\s*(\S+?)에(?=\s)/u)?.[1] ??
    v.match(/(?:^|\s)(?:(?:한|1)\s*)?(\S+?)당\s*평균/u)?.[1];
  if (
    means[0] &&
    means[1] &&
    means[0][2] === means[1][2] &&
    !/^(?:호|번|년|월|일)$/u.test(means[0][2]) &&
    basis(a) &&
    basis(a) === basis(b) &&
    /당\s*평균/u.test(a + " " + b)
  )
    return literal([a, b], "동일 단위로 명시한 건당 평균");
}

function sampleCounts([lead, left, right]: string[]): Claim | undefined {
  if (
    !right ||
    !/^(?:똑같은|같은|동일한)\s/u.test(lead) ||
    !/(?:셌다|세었다|집계했다|조사했다|확인했다)$/u.test(lead)
  )
    return;
  const [base, extra] = quantities(lead);
  if (
    !base ||
    extra ||
    base.rank <= 0 ||
    !/^(?:개|건|장|권|명|곳|번|회|줄|통|대|점|마리)$/u.test(base.unit)
  )
    return;
  const readings = [left, right].map((line) => {
    const [n, more] = quantities(line);
    if (
      !n ||
      more ||
      n.unit !== base.unit ||
      n.rank > base.rank ||
      !copula.test(line.slice(n.end)) ||
      summary.test(line) ||
      line.length > 48
    )
      return;
    return /^(.{1,20}?)(?:에서|에서는|에|에는)\s+(.+?\s+것)[은이]$/u.exec(
      line.slice(0, n.at).trim(),
    );
  });
  const [a, b] = readings;
  if (a && b && a[1] !== b[1] && a[2] === b[2])
    return {
      ...literal(
        [left, right],
        "같은 표본 안에서 동일한 서술어와 단위로 센 관측",
      ),
      used: 3,
    };
}

export function observations(sentences: string[]): Claim | undefined {
  const first = sentences[0];
  if (!first || first.length > 240 || /[“”「」"‘’\uFFFC]/u.test(first)) return;
  if (first.includes("면 ")) {
    const found = witnessed(sentences);
    if (found) return found;
  }
  const parallel = sampleCounts(sentences) ?? series(sentences);
  if (parallel) return parallel;
  if (sentences.length < 2 || first.includes("면 ")) return;
  if (/(?:중|가운데)/u.test(first)) {
    const pair = linkedCounts(sentences);
    if (pair) return pair;
  }
  return fractions(sentences) ?? commonBasis(sentences) ?? joined(sentences);
}
