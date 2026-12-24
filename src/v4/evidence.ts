import { boundaryMatches, splitKeepingLeft } from "../textBoundary";
import {resolveEvidence} from "../v5/resolve";
import { namedTerms, parallelFrame } from "./frames";
import { quantities } from "./quantity";
import { hierarchy, list, type Branch } from "./ownership";
import { observations } from "./context";
import { sharedObservations } from "./relations";
import { alignedColumn, type TableWitness } from "./tableEvidence";
import {
  assertion,
  instructions,
  calendarModifier,
  literalContrast,
  narratedSteps,
  spokenBounds,
} from "./discourse";
import { dated, dateFields, followingDate, timeline } from "./chronology";
import { parallelMeasures } from "./parallelMeasures";
import {
  projectFact,
  inferDiagram,
  validLabel,
  type DiagramSpec,
} from "../v2/atlas";

interface Range {
  /** UTF-16, end exclusive. Offsets always refer to the original input. */
  start: number;
  end: number;
  text: string;
}
interface InlineSpan extends Range {
  kind: "text" | "emphasis" | "link" | "literal";
  value: string;
}
export interface SemanticSpan extends Range {
  kind: "sentence" | "caption" | "cell";
  /** Zero-based source line and column for a table cell. */
  row?: number;
  column?: number;
  inline: InlineSpan[];
}
import {proposeCut} from "../../studies/reading/excerpt";
export interface RelationEvidence {
  excerpt?:boolean; direct?:boolean; copyParts?:string[]; cutProof?:[number,number,string][]; cutEligible?:boolean;
  /** Document coordinates, separated from the block-local edit key. */
  proof?:import("../v6/spans").Proof;
  binding?:import("../v6/arguments").Attribution;
  operandStart?:number;
  subject?:string;
  conditions?:string[];
  slots?: import("../v5/semantic").Binding[];
  /** A failed token partition may be superseded only by a complete
   * independently aligned reading of exactly the same source. */
  segmentation?: "incomplete-quantity" | "incomplete-date";
  through?: number;
  support?: Pick<Range, "start" | "end">[];
  witness?: TableWitness;
  kind: "sequence" | "comparison" | "time" | "hierarchy";
  start: number;
  end: number;
  labels: string[];
  rule: string;
  status: "confirmed" | "suggested" | "rejected";
  observations?: string[];
  measure?: string;
  partition?: boolean;
  condition?: number;
  /** Never an automatic spec. Requires a unique source and explicit selection. */
  option?: { spec: DiagramSpec; branches?: Branch[]; key?: string };
  /** Explicit subdivisions of an existing node, never flattened into siblings. */
  branches?: Branch[];
}

/** Retain the validated interpretation for an explicit choice only. */
export function suggest(fact: RelationEvidence, reason: string) {
  if (fact.status !== "confirmed") return;
  const spec = projectFact(fact);
  if (!spec) {
    fact.status = "rejected";
    return;
  }
  fact.status = "suggested";
  fact.rule += " · " + reason;
  fact.option = { spec, branches: fact.branches };
}

export function reject(fact: RelationEvidence) {
  fact.status = "rejected";
  delete fact.segmentation;
  delete fact.option;
}

// Only lift display text from simple inline markup. Code, math, embedded media,
// HTML and destinations are never sources for arrows, numbers or labels.
const inlinePattern =
  /\x60+[^\x60\n]*\x60+|<[^<>\n]+>|\$[^$\n]+\$|!\[\[[^\]\n[]+\]\]|!\[[^\]\n[]*\]\([^\n)]*\)|\[([^\]\n[]+)\]\([^\n)]*\)|\[\[([^\]\n[]+)\]\]|(\*\*?|__?|==)([^\n*_]+?)\3|\\\|/gu;
const caption =
  /^(?:(?:그림|도식|표|도표|fig(?:ure)?\.?|table)\s*\d+(?:[-.]\d+)*|캡션|caption)(?:[.：:\s—–-]+|$)/iu;
const splitAt =
  /[。?？!！;；]+|\.(?=\s|$)|[,，](?=\s*(?:하지만|그러나|반면에?|실제\s|but\b|however\b))|([,，])(?=\s*[^,，:：]{0,16}(?:절차|순서|단계)\s*(?:는|은|[:：]))/giu;

function project(span: SemanticSpan) {
  return span.inline
    .map((t) => t.value)
    .join("")
    .trim();
}

export function spans(text: string, nested=false): SemanticSpan[] {
  const result: SemanticSpan[] = [];
  let fence = "",
    row = -1;
  for (const line of text.matchAll(/[^\r\n]*(?:\r\n?|\n|$)/g)) {
    row++;
    const base = line.index,
      source = line[0].trimEnd();
    if (!source) continue;
    const block = /^\s*(\x60{3,}|~{3,})/.exec(source)?.[1];
    if (fence) {
      if (block?.startsWith(fence) && source.trim() === block) fence = "";
      continue;
    }
    if (block) {
      fence = block;
      continue;
    }
    if (/^\s*>/.test(source)||!nested&&/^(?: {4}|\t)/.test(source)) continue;
    const tokens: InlineSpan[] = [];
    for (const m of source.matchAll(inlinePattern)) {
      const start = base + m.index;
      const value = m[1] ?? m[2]?.split("|").pop() ?? m[4];
      tokens.push({
        start,
        end: start + m[0].length,
        text: m[0],
        kind: m[4] ? "emphasis" : value ? "link" : "literal",
        value: value ?? "\uFFFC",
      });
    }
    // Mask markup without shifting UTF-16 indices. Preserve terminal stops
    // in formatted questions so that adjacent plain text stays independent.
    let tokenIndex = 0;
    const visible = tokens.length
      ? source.replace(inlinePattern, (raw) => {
          const { value } = tokens[tokenIndex++];
          const stop = caption.test(value)
            ? ""
            : (/[.。?？!！]$/u.exec(value)?.[0] ?? "");
          return " ".repeat(raw.length - stop.length) + stop;
        })
      : source;
    let cursor = 0;
    function emit(from: number, to: number, column?: number) {
      const raw = source.slice(from, to);
      const value = raw.trim();
      if (!value) return;
      const start = base + from + raw.length - raw.trimStart().length;
      const end = start + value.length;
      const inline: InlineSpan[] = [];
      let pos = start;
      function addText(stop: number) {
        if (pos < stop) {
          const t = text.slice(pos, stop);
          inline.push({
            start: pos,
            end: stop,
            text: t,
            value: t,
            kind: "text",
          });
        }
      }
      while (cursor < tokens.length && tokens[cursor].start < end) {
        const token = tokens[cursor++];
        addText(token.start);
        inline.push(token);
        pos = token.end;
      }
      addText(end);
      const span: SemanticSpan = {
        start,
        end,
        text: value,
        kind: "sentence",
        inline,
      };
      if (column !== undefined)
        Object.assign(span, { kind: "cell", row, column });
      else if (caption.test(project(span))) span.kind = "caption";
      result.push(span);
    }
    let start = 0;
    if (visible.includes("|")) {
      if (/^[\s:|-]+$/.test(visible) && source.includes("---")) continue;
      let column = 0;
      for (const m of visible.matchAll(/\|/g)) {
        if (start || source.slice(0, m.index).trim())
          emit(start, m.index, column++);
        start = m.index + 1;
      }
      emit(start, source.length, column);
    } else {
      for (const m of boundaryMatches(visible, splitAt, (left, m) => !m[1] || /[가-힣][고며]$/u.test(left))) {
        const end = m.index + m[0].length;
        if (
          m[0] === "." &&
          /(?:^(?:그림|도식|표|도표|fig(?:ure)?\.?|table)\s*\d+|^(?:\d+)|\b(?:e\.g|i\.e|fig|vs|no))\.$/iu.test(
            source.slice(start, end).trim(),
          )
        )
          continue;
        emit(start, end);
        start = end;
      }
      emit(start, source.length);
    }
  }
  return result;
}

const negative =
  /(?:아니|아닌|아님|아닐|아닙|않[았는은을고다습]|없[었는다음습]|못[했하한할함]|않아|지\s*(?:말(?:[자라아고며지]|[\s.。!]|$)|마(?:세요|십시오|시오|라|요|[\s.。!]|$)|맙시다)|대신(?:에|\s)|(?:폐기|폐지|철회)(?:한|해|했|되|될|함|하)|중단된|중단했|포기했|역순|거꾸로|반대로|역방향|(?:^|\s)안\s*(?:되|해|함|하|한|합|했|할)|제외|금지|금물|거부|반례|취소(?:한|했|되)|무관|불가능|중복|실패|잘못된|틀[렸린]|나열[했한하])|\b(?:not|never|no|neither|nor|isn't|don't|doesn't|without|false|wrong|incorrect|rejected|denied|forbidden|invalid|cancelled|canceled|cannot)\b/iu;
const cause =
  /(?:^|\s)인과(?:관계|성|[:：\s]|$)|원인|유발|초래|때문에|영향을|결과로|\b(?:causes?|caused|causal|because|leads? to|results? in|due to|implies)\b/iu;
const question =
  /[?？]|질문|사실인지|까\s*싶|(?:까(?:요)?|나요|[인는은]가요?|할지|을지|일지|지요|냐고|냐|맞죠|맞나|인가)[.。!！\s]*$|(?:인지|는지|[갈될릴질할일]지)\s*(?:묻|궁금|확인(?!한다)|조사|연구|판단|검토|논의|알|모르)/u;
const hypothesis =
  /예시|예에서|예[:：]|예(?:일|이다|로\s*든)|예를\s*들|가령|가설|예컨대|만약|만일|가정(?:하|할|해|이|한|에|상|[:：]|\s+아래)|전제|조건|경우에|비유|또는|혹은|선택지/u;
const tentative =
  /[~≈]|추측|모르겠|모른다|불명확|계획안|[다라]고\s*들었|예정|예측|추정|예상|전망|제안|고려해|가능[성할하]|미정|미확정|임시|불확실|잠정|보류(?:한다|했다|되었|\s*중|\s*[.。]|$)|아직|검토\s*(?:중|대상)|수(?:는|도)?\s*있|어쩌면|대략|일\s*(?:것|뿐)/u;
const uncertainEnglish =
  /\b(?:hypothetical|hypothesis|if|unless|might|may|maybe|suppose|assuming|would|could|should|perhaps|possibly|proposed|planned|estimated?|uncertain|pending|for instance|examples?|e\.g|or|illustration|in theory)\b/iu;
function doubtful(raw: string) {
  const s = assertion(raw);
  return (
    question.test(s) ||
    hypothesis.test(s) ||
    tentative.test(s) ||
    uncertainEnglish.test(s)
  );
}
const conditional = /(?:하|되|라|다|이|으)면(?=[,，.。!?\s]|$)/u;

export function protectedScope(raw:string) {
 if(/\b(?:exclude[ds]?|excluding|except|neither|nor|cannot)\b|n['’]t\b/iu.test(raw))return "negative";
 if(negative.test(assertion(raw)))return "negative";
 if(cause.test(raw))return "cause";
 // Test scope on the proposition after removing the comparison operator.
 // Its connective ending introduces the axis, not a hypothetical value.
 const proposition=raw.replace(/비교하면/gu,"");
 if(doubtful(proposition)||conditional.test(proposition))return "qualified";
 return undefined;
}
const heading =
  /^[^,，:：→]{0,36}?(?:절차|순서|단계|과정|흐름|공정|프로세스|\b(?:workflows?|steps?|order|sequence|process|stages?))\s*(?:(?:은|는|is\b|are\b)\s*[:：]?|[:：—–-])\s*/iu;
const arrow = /(?:→|⇒|->|➜|⟶)/u;
const first =
  /^(?:[^,，:：]{0,28}\s)?(?:먼저|우선|처음에는|첫\s*번째로|first(?:ly)?)\s*[,，:：]?\s+/iu;
const next =
  /^(?:그런\s*다음|그\s*다음(?:에는|에|으로|은)?|다음(?:으로|에는|에|은)?|이어서|이후(?:에는|에)?|그\s*(?:뒤|후)(?:에)?|두\s*번째로|마지막(?:으로|에는|에|은)?|맨\s*나중에|맨\s*끝에|끝으로|최종적으로|then|next|afterwards|finally|lastly)\s*[,，:：]?\s+/iu;
const transition = new RegExp(
  "(?:\\s*[,，]\\s*|\\s+)(?:and\\s+)?(?=" + next.source.slice(1) + ")",
  "iu",
);
const last =
  /(?:^|\s)(?:마지막|맨\s*(?:나중|끝)|끝으로|최종적으로|finally|lastly)/iu;
const sequenceSuffix =
  /(?:의)?\s+순(?:서)?(?:를\s*(?:따른다|지킨다)|이?다|입니다|(?:으?로|대로)(?:\s+[가-힣]{1,14}(?:다|요))?)?$/u;
const numbered =
  /^(?:(\d+)\s*단계(?:는|\s*[:：])?|step\s+(\d+)\s*[:：])\s+(.+)$/iu;
interface Proposal {
  cut?:[number,number,string][];
  segmentation?: RelationEvidence["segmentation"];
  spec: DiagramSpec;
  rule: string;
  invalid?: string;
  branches?: Branch[];
  consumesNext?: boolean;
  observedBranches?: boolean;
}
function flow(labels: string[], rule: string): Proposal {
  return { spec: { family: "flowchart", direction: "LR", labels }, rule };
}

// A temporal connective (e.g. an attributive verb followed by "뒤") and
// supporting actions are both necessary. A list of verbs ending in 고 alone
// does not specify order. For a conditional final action retain the condition.
function linkedActions(body: string): Proposal | undefined {
  // Korean final consonant ㄴ (Unicode jongseong index 4), e.g. 읽은, 연, 끝낸.
  const links = body.matchAll(
    /(?:([가-힣])\s+(?:뒤|후|다음)(?:에)?|고\s+나서)[,，]?\s+/gu,
  );
  const link = Array.from(links).find(
    (m) => !m[1] || (m[1].charCodeAt(0) - 0xac00) % 28 === 4,
  );
  if (!link) return;
  // An embedded adnominal phrase can mention time without asserting
  // multiple successive actions in the enclosing sentence.
  if (
    /(?:있다|없다|이다|이었다|였다|남는다|보인다)$/u.test(body) &&
    !/^(?:먼저|우선)/u.test(body)
  )
    return;
  const legacy = inferDiagram(body);
  if (legacy?.condition !== undefined)
    return { spec: legacy, rule: "명시된 분기와 후속 행동" };
  const cut = link.index + link[0].length;
  const actions: string[] = [];
  for (const clause of [
    body
      .slice(0, cut)
      .trim()
      .replace(/[,，]$/u, ""),
    body.slice(cut),
  ]) {
    // Nouns may end in 고. Require a comma, a verbal ending or a preceding
    // complement before treating it as the connective between actions.
    let start = 0;
    for (const join of boundaryMatches(clause,
      /고(?!\s+나서)(?:[,，]\s*|\s+)/gu, left => !/[다라냐]$/u.test(left),
    )) {
      const segment = clause.slice(start, join.index + 1);
      if (
        !/[,，]/u.test(join[0]) &&
        !/(?:[을를과와]\s+\S+|하|했|였|었|았)고$/u.test(segment)
      )
        continue;
      actions.push(segment);
      start = join.index + join[0].length;
    }
    actions.push(clause.slice(start));
  }
  if (actions.length === 2) {
    const pause = splitKeepingLeft(actions[1], /(다가)[,，]?\s+/u);
    if (
      pause.length === 2 &&
      /[을를]|때까지/u.test(pause[0]) &&
      !/다고 (?:했|한|말)/u.test(pause[1])
    )
      actions.splice(1, 1, ...pause);
  }
  if (actions.length < 3) return;
  const branch = /^(.{2,32}?(?:하면|되면|나면|으면))\s+(.{1,48}다)$/u.exec(
    actions.at(-1)!,
  );
  const proposal = flow(actions, "선후를 명시한 행동");
  if (branch) {
    proposal.spec.condition = actions.length - 1;
    actions.splice(-1, 1, branch[1], branch[2]);
  }
  return proposal;
}

function steps(s: string): Proposal | undefined {
  if (numbered.test(s)) {
    const parts = list(s).map((v) => numbered.exec(v));
    if (parts.length >= 2) {
      const item = flow(
        parts.map((m) => m?.[3].replace(/(?:이다|입니다)$/u, "") ?? ""),
        "명시된 단계 번호",
      );
      if (parts.some((m, i) => !m || Number(m[1] ?? m[2]) !== i + 1))
        item.invalid = "순서가 연속되지 않음";
      return item;
    }
  }
  const body = s.replace(heading, "");
  const series = body.includes("순") ? body.replace(sequenceSuffix, "") : body;
  if (arrow.test(body)) {
    const labels = series.split(arrow).map((label) => label.trim());
    const item = flow(labels, "방향 화살표");
    // An arrow in a sentence may be discussing a process. Only plain
    // labels and explicit order markers can assert it without review.
    const tail = labels.at(-1)!;
    if (
      /[\s].*(?:다|요|죠|까|나|지|음|함)$/u.test(tail) &&
      !/(?:이다|입니다)$/u.test(tail) &&
      /(?:은|는|이|가|을|를|도|안)\s/u.test(tail)
    ) {
      item.invalid = "순서를 논하는 문장";
    }
    if (labels.length < 3 && series === s) item.invalid = "절차 표지 없음";
    return item;
  }
  const marker = first.exec(body);
  if (marker) {
    // Keep the object when 먼저 occurs between the object and its verb.
    const begin = /(?:을|를)\s+먼저/u.test(marker[0]) ? 0 : marker[0].length;
    const actions = body.slice(begin).split(transition);
    if (
      actions.length >= 2 &&
      (last.test(actions.at(-1)!) ||
        actions
          .slice(1)
          .some((t) => /^(?:이어서|그런\s*다음|then\b)/iu.test(t)))
    ) {
      const labels = actions.map((t, i) => (i ? t.replace(next, "") : t));
      if (labels.every((label) => !/^(?:다음|마지막|끝으로)$/u.test(label)))
        return flow(
          labels.flatMap((label) => splitKeepingLeft(label, /(뒤|후|다음에)[,，]\s+/u)),
          "시작과 후속 행동을 잇는 순서어",
        );
    }
  }
  const linked = linkedActions(body);
  if (linked) return linked;
  if (series !== body || (body !== s && /[,，·、]/u.test(body))) {
    const names = series
      .replace(/(?:이다|입니다)$/u, "")
      .replace(/^([^,，·、]{1,26}?)(?:은|는)\s+/u, "");
    // A heading alone cannot turn a series of measured observations into steps.
    if (series === body && Array.from(boundaryMatches(names, unitValue, left => !/[\d.,]$/.test(left))).length >= 2)
      return;
    const sequence = list(names);
    // A connective belongs to the edge, not the next event's label.
    const item = flow(sequence.map((name,i)=>i ? name.replace(next,"") : name), "명시된 진행 순서");
    if (
      /등(?:의|을|이)?\s|[을를]\s*(?:가리|뜻|의미|포함|비교|선택|설명|열거)|(?:나뉜다|구분된다|열거한다)$/u.test(
        names,
      )
    )
      item.invalid = "항목 설명 또는 나열";
    return item;
  }
}

const shares =
  /^(?:전체(?:의)?\s*)?(?:구성비|점유율|비중|shares?|composition)(?:(?:는|은|이|가)\s*[:：]?|\s*[:：])\s*/iu;
const comparison =
  /^(?:[^,:：]{0,28}?\s+)?(?:비교|comparison|compare)(?:는|은)?\s*[:：]\s*/iu;
const role =
  /(?:기준(?:치|값|점)?|관측(?:치|값)?|실측(?:치|값)?|목표(?:치|값)?|실적|이전|이후|현재|전년|작년|올해|도입\s*[전후]|\b(?:baseline|before|after|actual|observed|target))$/iu;
const quantity =
  /^(.{1,40}?)(?:[ \t]+|[:：]\s*|(?:은|는)\s+|(?:is|was)\s+)([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)(\s*(?:%|원|개|명|건|회|초|분|시간|억|만원|백만원|억원|톤|kg|km|ms|px|GB|MB|점|배|달러))$/u;

function measures(s: string): Proposal | undefined {
  if (!/\d/.test(s)) return;
  const pie = shares.test(s),
    explicit = comparison.test(s);
  const body = s
    .replace(shares, "")
    .replace(comparison, "")
    .replace(/(?:이다|입니다|다)$/u, "");
  const parts = splitKeepingLeft(body,
      /[,，](?!\d{3}(?!\d))|(?:이고|이며|에서)\s*,?|(\s)(?:and|vs\.?|versus)(?=\s)/iu,
    )
    .map((v) => v.trim());
  if (parts.length < 2 || !parts.every((x) => /\d/.test(x))) return;
  const labels: string[] = [],
    values: string[] = [];
  const units = new Set<string>();
  let invalid = "";
  for (const part of parts) {
    const m = quantity.exec(part);
    if (!m) {
      invalid = "수치 또는 단위 누락";
      continue;
    }
    const [, name, number, unit] = m;
    units.add(unit.trim());
    labels.push(name);
    values.push(pie ? number : number + unit);
  }
  if (
    !pie &&
    !explicit &&
    !(
      (labels.length >= 2 && labels.every((label) => role.test(label))) ||
      parts.every((p) => /(?:은|는)\s+[+-]?\d/u.test(p))
    )
  )
    return;
  const incomplete = !pie && units.size<=1 && labels.length<parts.length;
  if (units.size > 1) invalid = "단위 불일치";
  const periods = labels.map((v) => v.match(/\d+(?:년|월|분기)/u)?.[0]);
  if (
    new Set(periods).size > 1 &&
    (!periods.every(Boolean) ||
      new Set(periods.map((p) => samePeriod(p!))).size !== 1 ||
      new Set(labels.map((v, i) => v.replace(periods[i]!, "").trim())).size > 1)
  )
    invalid = "비교 시점 불일치";
  if (
    pie &&
    (!units.has("%") ||
      !values.every(
        (v) => /^\d{1,3}(?:\.\d{1,2})?$/.test(v) && Number(v) > 0,
      ) ||
      values.reduce((a, b) => a + Math.round(Number(b) * 100), 0) !== 10000)
  )
    invalid = "구성비 합계 또는 단위 불일치";
  return {
    spec: { family: pie ? "pie" : "bar", labels, values },
    rule: pie ? "전체 100%의 구성비" : "같은 단위의 명시적 비교",
    invalid,
    segmentation: incomplete && new Set(periods).size<=1 ? "incomplete-quantity" : undefined,
  };
}

// Text comparisons carry the stated clauses. A delta, a count out of a
// total, or a qualitative contrast is not a pair of measured endpoints.
function contrast(labels: string[], rule: string, invalid?: string): Proposal {
  return { spec: { family: "bar", labels, values: [] }, rule, invalid };
}

const unitValue =
  /([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%포인트|%|억원|백만원|만원|천원|원|달러|시간|초|분(?!기)|건|권|회|개|번|대|장|쪽|명|리터|킬로미터|센티미터|미터|점|배|톤|kg|km|ms|GB|MB|px|cm|mm|m)(?![a-zA-Z])/gu;
const chartUnit =
  /^(?:%|원|개|명|건|회|초|분|시간|억|만원|백만원|억원|톤|kg|km|ms|px|GB|MB|점|배|달러)$/u;
const period =
  /(?:\d{4}년(?:\s*(?:\d{1,2}월|[1-4]분기))?|\d{1,2}월|[1-4]분기|상반기|하반기|올해|작년|지난해|전년|현재|기존|종전)$/u;
const samePeriod = (p: string) =>
  p
    .replace(/[\d\s]/gu, "")
    .replace(/^[상하]반기$/u, "반기")
    .replace(/^(?:올해|작년|지난해|전년)$/u, "년");
const decimal = (n: string) => Number(n.replaceAll(",", ""));
const direction =
  /(높[아았다]|많[아았다]|크다|커[졌지]|늘[었어다]|증가|상승|올[랐라]|길[었어])|(낮[았아다]|적[었어다]|작[았아다]|줄[었어다]|하락|감소|내[렸려]|짧[았아]|떨어|감축|단축)/u;
function validDifference(
  x: number,
  y: number,
  unit: string,
  delta: RegExpMatchArray,
) {
  const difference = decimal(delta[1]);
  if (/^[+-]/u.test(delta[1]) && Math.sign(difference) !== Math.sign(y - x))
    return false;
  const magnitude = Math.abs(difference);
  if (delta[2] === "%")
    return x !== 0 && Math.abs(100 * Math.abs((y - x) / x) - magnitude) < 1e-7;
  const comparable = unit === "%" ? delta[2] === "%포인트" : delta[2] === unit;
  return comparable && Math.abs(Math.abs(x - y) - magnitude) < 1e-7;
}

function change(s: string): Proposal | undefined {
  const [a, b, delta, excess] = boundaryMatches(s, unitValue, left => !/[\d.,]$/.test(left));
  if (!a || !b) return;
  const bridge = s.slice(a.index + a[0].length, b.index);
  const before = s.slice(0, a.index).trim();
  const after = s.slice(b.index + b[0].length).trim();
  const english =
    /\b(increased?|rose|grew|decreased?|fell|declined?|dropped)\s+from$/iu.exec(
      before,
    );
  if (english && /^\s*to\s*$/iu.test(bridge)) {
    const from = decimal(a[1]),
      to = decimal(b[1]);
    const grows = /^(?:increase|rose|grew)/iu.test(english[1]);
    const valid =
      a[2] === b[2] &&
      Number.isFinite(to - from) &&
      (grows ? to > from : to < from);
    const start = before.search(/\bfrom$/iu);
    const boundary = a.index + a[0].length;
    return contrast(
      [
        s.slice(start, boundary),
        s.slice(boundary, b.index + b[0].length).trim(),
      ],
      "명시된 수치 변화",
      valid ? "" : "수치와 방향 또는 단위 불일치",
    );
  }
  const gap = /^\s*(?:으?로|이며|이고)\s+.{1,24}보다\s*$/u.test(bridge);
  const op =
    /^\s*(?:에서|에\s*비해|인\s*데\s*비해|인데|인\s*반면에?|보다|대비|vs\.?|versus)\s*/iu.exec(
      bridge,
    );
  if (!gap && !op) return;
  if (op?.[0].trim() === "에서" && !/^으?로/u.test(after)) return;
  const end = a.index + a[0].length;
  const other = end + (op?.[0].length ?? 0);
  const clauses = [s.slice(0, end), s.slice(other).trim()];
  let invalid = "";
  const x = decimal(a[1]),
    y = decimal(b[1]);
  if (a[2] !== b[2] || !Number.isFinite(x - y))
    invalid = "단위 또는 수치 불일치";
  if (gap) {
    clauses[1] = clauses[1].replace(/^(?:으?로|이며|이고)\s+/u, "");
    return {...contrast(clauses, "기준과의 차이 명시", invalid),cut:!delta?marks([a,b]):undefined};
  }
  // "X에 비해 Y 3건 줄었다" states a difference, not Y's total. Retain
  // both clauses literally unless 로, 으로 or an equivalent marker supplies
  // the endpoint. Never subtract an inferred value or chart a delta as a total.
  if (
    !/^으?로/u.test(after) &&
    /^(?:에\s*비해|보다|대비)$/u.test(op?.[0].trim() ?? "")
  )
    return contrast(
      [s.slice(0, other).trim(), s.slice(other).trim()],
      "변화량을 서술한 비교",
      invalid,
    );
  const local = after.split(/(?:[가-힣]지만|[가-힣][고며]\s+|[,，]\s+)/u, 1)[0];
  const movement = direction.exec(local);
  if (
    /(?:한|두|세|네|다섯|여섯|일곱|여덟|아홉|열|몇)\s*배(?:로|가|나|였|다)/u.test(
      local,
    )
  )
    invalid = "배율 검증 불가";
  if (movement && (movement[1] ? y <= x : y >= x))
    invalid = "수치와 변화 방향 불일치";
  // A later measurement in a separate clause belongs to that clause.
  if (
    delta &&
    /^으?로/u.test(local) &&
    delta.index < b.index + b[0].length + local.length &&
    !validDifference(x, y, a[2], delta)
  )
    invalid = "차이 또는 단위 불일치";
  const right = s.slice(other, b.index).trim();
  function marks(items:RegExpExecArray[]):[number,number,string][]{return items.map(m=>[m.index,m.index+m[0].length,m[0]]);}
  const checkedCut = !excess && (!delta || !!movement&&delta.index<b.index+b[0].length+local.length&&
    validDifference(x,y,a[2],delta)) ? marks(delta?[a,b,delta]:[a,b]):undefined;
  const scope =
    /(\d+(?:년|월|분기))(?:와|과)\s*(\d+(?:년|월|분기))을?\s*비교/u.exec(
      before,
    );
  const from = scope?.[1] ?? period.exec(before)?.[0];
  const to = scope?.[2] ?? period.exec(right)?.[0];
  if (from && to && samePeriod(from) !== samePeriod(to))
    invalid = "비교 시점 단위 불일치";
  // If the second clause names a new subject, its number is not a
  // second observation of the first. Retain the two statements verbatim.
  if (from && to && right.replace(period, "").trim())
    return contrast(clauses, "측정 대상이 다른 두 서술", invalid);
  const rule = "단위가 같은 두 관측값의 변화";
  if (from && to && chartUnit.test(a[2])) {
    // Only the grammatical subject immediately before the first observation
    // can name this series. A later clause may describe a different measure.
    const prefix = before.replace(period, "").trim();
    const subject = /(?:^|[\s,，])([\p{L}]{2,20})(?:은|는|이|가)$/u.exec(
      prefix,
    )?.[1];
    return {
      spec: {
        family: "bar",
        labels: [from, to],
        values: [a[0], b[0]],
        ...(subject ? { measure: subject } : {}),
      },
      rule,
      invalid,
    };
  }
  return {...contrast(clauses, rule, invalid),cut:checkedCut};
}

function ratios(s: string): Proposal | undefined {
  if (!/(?:중|가운데)/u.test(s)) return;
  const [a, b, c, d, extra] = quantities(s);
  if (!a || !b || !c || !d || extra) return;
  const part = /^\s*(?:중에서|중|가운데)\s*$/u;
  if (!part.test(s.slice(a.end, b.at)) || !part.test(s.slice(c.end, d.at)))
    return;
  const conjunct = /(?:[가-힣][고며][,，]?|[,，])\s+/u.exec(
    s.slice(b.end, c.at),
  );
  if (!conjunct) return;
  const split = b.end + conjunct.index + conjunct[0].length;
  const valid =
    [b, c, d].every((x) => x.unit === a.unit) &&
    a.rank > 0 &&
    c.rank > 0 &&
    b.rank <= a.rank &&
    d.rank <= c.rank;
  return contrast(
    [
      s
        .slice(0, split)
        .trim()
        .replace(/[,，]$/u, ""),
      s.slice(split),
    ],
    "전체와 부분이 함께 제시된 비교",
    valid ? "" : "전체 수 또는 단위 불일치",
  );
}
// Never treat the first component of a ratio, product or power as the
// entire unit. Neither the bar renderer nor the quantity grammar handles it.
function compoundUnit(text: string) {
  // Two quantities written as one measure must not be split into an
  // arbitrary label and a remainder (large Korean numbers, durations, etc.).
  if (/\d\s*[십백천만억조경]+\s*(?:원|달러|엔|유로)?\s*\d/u.test(text))
    return true;
  for (const measurement of boundaryMatches(text, unitValue, left => !/[\d.,]$/.test(left))) {
    const tail = text.slice(measurement.index + measurement[0].length);
    if (
      /^\s*\d/u.test(tail) ||
      /^\s*(?:[/⁄／·⋅×*^²³⁰¹⁴⁵⁶⁷⁸⁹⁻⁺]|per\b|당)/iu.test(tail) ||
      (measurement[2] === "개" && tail.startsWith("월"))
    )
      return true;
  }
  return false;
}
function compare(s: string): Proposal | undefined {
  const ratio = ratios(s);
  if(ratio)ratio.cut=quantities(s).map(x=>[x.at,x.end,s.slice(x.at,x.end)]);
  const direct = ratio ?? change(s);
  const pair: Proposal | undefined = direct ?? measures(s) ?? parallelMeasures(s);
  if (pair) {
    if (compoundUnit(s)) {
      pair.invalid = "복합 단위 검증 불가";
      delete pair.segmentation;
    }
    return pair;
  }
  // A contrast word must have both operands. Unparsed quantities cannot
  // bypass the numerical consistency checks via the qualitative rule.
  if (/\d/u.test(s)) return;
  const clauses = s.split(
    /[,，]?\s+(?:반면에?|whereas|versus|vs\.?)[,，]?\s+/iu,
  );
  if (clauses.length === 2) return contrast(clauses, "명시적 대조");
}

function candidate(
  s: string,
  separate: boolean,
  following?: string,
): Proposal | undefined {
  const datedEvents = timeline(s, separate);
  // An impossible interval cannot become a plausible sequence just
  // because the same verbs are also separated by a connective.
  const explicit =
    (datedEvents?.orderConflict ? undefined : steps(s)) ?? hierarchy([s]);
  if (explicit) return explicit;
  if (datedEvents && !datedEvents.invalid) return datedEvents;
  const numeric = compare(s);
  if (numeric) return numeric;
  const parallel = literalContrast(s, following);
  if (parallel)
    return {
      ...contrast(parallel.labels, "나란히 서술한 비교"),
      consumesNext: parallel.consumesNext,
    };
  if (datedEvents?.orderConflict) return datedEvents;
  if (following) {
    const labels = narratedSteps(s, following);
    if (labels)
      return { ...flow(labels, "후속 행동이 명시된 서술"), consumesNext: true };
  }
  return datedEvents;
}
function assess(
  proposal: Proposal,
  raw: string,
  start: number,
  end: number,
): RelationEvidence {
  const { rule, invalid } = proposal;
  let spec = proposal.spec;
  // An example marker is a qualifier, not part of the first node's name.
  // The original sentence still decides whether automatic use is safe.
  if (doubtful(raw) && spec.family === "flowchart" && spec.labels.length) {
    const first = spec.labels[0].replace(
      /^(?:예시|예제|사례|example)\s*[:：]\s*/iu,
      "",
    );
    if (first !== spec.labels[0])
      spec = { ...spec, labels: [first, ...spec.labels.slice(1)] };
  }
  const { family, labels } = spec;
  const kind =
    family === "flowchart"
      ? "sequence"
      : family === "timeline"
        ? "time"
        : family === "mindmap"
          ? "hierarchy"
          : "comparison";
  const evidence: RelationEvidence = {
    kind,
    labels,
    rule,
    start,
    end,
    status: "rejected",
  };
  const min = family === "mindmap" ? 3 : 2;
  const max = family === "mindmap" ? 8 : family === "pie" ? 5 : 7;
  if (negative.test(assertion(raw)) || cause.test(raw))
    evidence.rule += " · 부정 또는 인과";
  else if (kind === "comparison" && /[−–—±﹣－＋]\s*\d|[+-]\s+\d/u.test(raw))
    evidence.rule += " · 원문 부호 보존 불가";
  else if (invalid) {
    evidence.rule += " · " + invalid;
    if(!protectedScope(raw)){
      if(proposal.segmentation)evidence.segmentation=proposal.segmentation;
      if(kind==="time"){
        const fields=dateFields(raw);
        const lostAnchor=fields.some((d,i)=>spec.values?.[i]!==d.raw);
        const splitOperand=labels.some(label=>/(?:^|\s)\S+[은는]$/u.test(label));
        if(fields.length>=2&&(lostAnchor||splitOperand)&&fields.every((d,i)=>
          d.valid&&d.axis===fields[0].axis&&(!i||d.order>fields[i-1].order)))
          evidence.segmentation="incomplete-date";
      }
    }
  }
  else if (
    labels.length < min ||
    labels.length > max ||
    new Set(labels.map((s) => s.toLowerCase())).size !== labels.length ||
    labels.some((s) => !validLabel(s) || !/\p{L}/u.test(s))
  )
    evidence.rule += " · 표시 불가 또는 중복 항목";
  else if (
    doubtful(raw) ||
    (family === "flowchart" &&
      spec.condition === undefined &&
      arrow.test(raw) &&
      /[이가을를은는]\s+\S{1,24}면\s/u.test(raw.split(arrow)[0])) ||
    (!proposal.observedBranches &&
      spec.condition === undefined &&
      conditional.test(
        kind === "comparison" ? raw.replace(/비교하면/gu, "") : raw,
      ))
  ) {
    evidence.rule += " · 질문·가정·예시 또는 불확실";
    evidence.status = "suggested";
    evidence.option = { spec, branches: proposal.branches };
  } else {
    evidence.status = "confirmed";
    const copy=proposal.cut&&proposeCut(raw,spec.labels);
    if(copy){evidence.copyParts=copy;evidence.cutProof=proposal.cut;}
    if (spec.values) evidence.observations = spec.values;
    if (spec.measure) evidence.measure = spec.measure;
    if (spec.condition !== undefined) evidence.condition = spec.condition;
    if (spec.family === "pie") evidence.partition = true;
    if (proposal.branches) evidence.branches = proposal.branches;
  }
  return evidence;
}

function content(raw: string) {
  return raw
    .replace(/^(?:#{1,6}|[-+*])\s+/u, "")
    .replace(caption, "")
    .replace(/^(?:연혁|연표|일정|연대기|timeline|chronology)\s*[:：]\s*/iu, "")
    .replace(/^(?:그러나|하지만|반면에?|but|however)[,，]?\s+/iu, "")
    .replace(/[,.，。?!！？;；]+$/u, "")
    .trim();
}

/** Different axes can reference the same source interval. Only consecutive, marked
 * steps, subdivisions and events span sentences, never blank lines or cells. */
// Project the complete fact across a nested Markdown boundary exactly once.
// Bounds are UTF-16 offsets local to the owning source block.
export function shiftFact(f:RelationEvidence,offset:number):RelationEvidence {
 const move=(v:Pick<Range,"start"|"end">)=>({start:v.start+offset,end:v.end+offset});
 return {...f,...move(f), support:f.support?.map(move),
  slots:f.slots?.map(s=>({...s,owner:move(s.owner),field:move(s.field),amount:move(s.amount)}))};
}

export function relations(
  text: string,
  units: SemanticSpan[] = spans(text),
): RelationEvidence[] {
  const results: RelationEvidence[] = [];
  // A standalone quoted answer has the same semantics as the attributed
  // words inside it. Keep the original delimiters in all returned offsets.
  const starts = new Set<number>(),
    ends = new Set<number>();
  if (/[“「"]/u.test(text))
    for (const line of text.matchAll(/[^\r\n]+/gu)) {
      const q = spokenBounds(line[0]);
      if (q) {
        starts.add(line.index + q.start);
        ends.add(line.index + q.end);
      }
    }
  const visible = (unit: SemanticSpan) => {
    let value = project(unit);
    if (starts.has(unit.start)) value = value.slice(1);
    if (ends.has(unit.end)) value = value.slice(0, -1);
    return namedTerms(value);
  };
  // Scope a complete source interval exactly once, irrespective of which
  // parser recognised it or how many sentences it consumed.
  const qualify = (claim: Proposal, first: number, last: number): Proposal => {
    const unit = units[first];
    const before = units[first - 1],
      after = units[last + 1];
    const inScope = (a: SemanticSpan, b: SemanticSpan) =>
      a.kind === "sentence" &&
      b.kind === "sentence" &&
      !starts.has(b.start) &&
      !ends.has(a.end) &&
      /^[ \t]*(?:\r\n?|\n)?[ \t]*$/.test(text.slice(a.end, b.start));
    const lead = before && inScope(before, unit) ? visible(before) : "";
    const tail = after && inScope(units[last], after) ? visible(after) : "";
    // Bare pronouns cannot by themselves override an authored arrow.
    // An explicit referent (such as "this sequence") always scopes it.
    const explicit = arrow.test(text.slice(unit.start, units[last].end));
    const governed =
      /(?:가정하자|가정해\s*보자|예를\s*들어|가령|예컨대|예시|가설)(?:[.。:：,，])?$/u.test(
        lead,
      ) ||
      /^(?:이|그|위|앞|해당|이들)\s*(?:수치|숫자|비교|단계|과정|내용|관계|결과|분류|구분|사례|값|설명|기록|순서|문장|것)[^\n.。]{0,45}(?:가정|가설|예시|예로|추정|아니|틀렸|사실이\s*아)/u.test(
        explicit && /^(?:이|그)것[은이]/u.test(tail) ? "" : tail,
      );

    return governed
      ? { ...claim, invalid: "인접 문장에서 한정한 주장" }
      : claim;
  };
  for (let i = 0; i < units.length; i++) {
    const firstIndex = i;
    const unit = units[i];
    if (
      unit.kind === "cell" &&
      /(?:[?？!！;；。]|\.\s)\s*\S/u.test(unit.text)
    ) {
      // Cells stay addressable as a whole. Resolve sentence-level claims
      // inside each one separately, preserving the enclosing source origin.
      const inner = spans(unit.text);
      if (inner.length > 1 && inner.every((v) => v.kind !== "cell")) {
        for (const r of relations(unit.text, inner))
          results.push(shiftFact(r,unit.start));
        continue;
      }
    }
    let raw = visible(unit),
      qualifier = "";
    // A soft break can wrap the caption, the chain or a trailing disclaimer.
    // Attach qualifiers only when the lines are syntactically connected.
    while (
      i + 1 < units.length &&
      units[i].kind !== "cell" &&
      units[i + 1].kind !== "cell"
    ) {
      const gap = text.slice(units[i].end, units[i + 1].start);
      if (!/^[ \t]*(?:\r\n?|\n)[ \t]*$/.test(gap)) break;
      const following = visible(units[i + 1]);
      const continuation =
        /(?:→|⇒|->|➜|⟶)$/u.test(raw) || /^(?:→|⇒|->|➜|⟶)/u.test(following);
      const title =
        (/[:：]$/.test(raw) ||
          unit.kind === "caption" ||
          /^(?:아래|다음)/u.test(raw)) &&
        !arrow.test(raw);
      if (title && (negative.test(raw) || doubtful(raw) || cause.test(raw))) {
        qualifier = raw + " ";
        raw = following;
        i++;
        continue;
      }
      const refersBack =
        /^(?:순서|절차|단계|예시|가정|조건|아니|아님|아닙|이\s*아니|은\s*아니|는\s*아니|[（(])/u.test(
          following,
        );
      const openClause =
        /(?:은|는|가|이|을|를|지|로)$/u.test(raw) ||
        /^(?:is|are|was|were|has|have|not)\b/iu.test(following);
      const disclaimer =
        arrow.test(raw) &&
        !arrow.test(following) &&
        !/[.。?!！？]$/u.test(raw) &&
        !/[:：]/.test(following) &&
        (refersBack ||
          (openClause && (negative.test(following) || doubtful(following))));
      if (!(continuation || (title && arrow.test(following)) || disclaimer))
        break;
      raw += " " + following;
      i++;
    }
    let s = content(raw);
    // Resolve locally scoped claims before a single sentence can consume
    // their shared predicate. Never cross a quotation, list item or paragraph.
    if (
      unit.kind === "sentence" &&
      units[i] === unit &&
      s.length <= 480 &&
      (units[i + 1] || s.includes("면 ") || s.includes(",")) &&
      !/[\uFFFC“”‘’「」"]|^(?:[-+*#]|\d+[.)])\s/u.test(raw) &&
      !doubtful(raw) &&
      !negative.test(assertion(raw)) &&
      !cause.test(raw)
    ) {
      const group = [s];
      for (let j = i + 1; j < Math.min(units.length, i + 7); j++) {
        const prev = units[j - 1],
          curr = units[j];
        if (
          curr.kind !== "sentence" ||
          curr.text.length > 480 ||
          ends.has(prev.end) ||
          starts.has(curr.start) ||
          !/^[ \t]*(?:\r\n?|\n)?[ \t]*$/.test(text.slice(prev.end, curr.start))
        )
          break;
        const following = visible(curr);
        if (
          /[\uFFFC“”‘’「」"]|^(?:[-+*#]|\d+[.)])\s/u.test(following) ||
          negative.test(assertion(following)) ||
          doubtful(following) ||
          cause.test(following)
        )
          break;
        group.push(content(following));
      }
      const paired = sharedObservations(group);
      const claims = [
        instructions(group),
        observations(group),
        group.length > 1 ? hierarchy(group) : undefined,
        parallelFrame(group),
        paired
          ? {
              used: paired.used,
              rule: "동일한 관측 서술과 단위",
              spec: {
                family: "bar" as const,
                labels: paired.labels,
                values: paired.values,
                measure: paired.measure,
              },
            }
          : undefined,
      ];
      let consumed = 0;
      // Several analyzers can recover the same operation on a prefix of
      // the same run. A longer bound interval subsumes the shorter reading.
      const collected = new Map<string, RelationEvidence>();
      for (const claim of claims) {
        if (!claim || !(claim.used > 1 || claim.spec.family === "bar"))
          continue;
        const last = i + claim.used - 1;
        const asserted = units.slice(i, last + 1);
        const evidence = assess(
          qualify(claim, firstIndex, last),
          asserted.map(visible).join(" "),
          unit.start,
          units[last].end,
        );
        evidence.support = asserted.map(({ start, end }) => ({ start, end }));
        const other = collected.get(evidence.kind);
        if (
          !other ||
          evidence.end > other.end ||
          (evidence.end === other.end &&
            (evidence.observations?.length ?? 0) >
              (other.observations?.length ?? 0))
        )
          collected.set(evidence.kind, evidence);
        consumed = Math.max(consumed, claim.used);
      }
      if (consumed) {
        results.push(...collected.values());
        i += consumed - 1;
        continue;
      }
    }
    const order = first.test(s.replace(heading, ""));
    const time = dated.test(s);
    const number = numbered.test(s);
    if (
      (order || time || number) &&
      unit.kind !== "cell" &&
      !(time && (negative.test(assertion(raw)) || doubtful(raw)))
    ) {
      while (
        i + 1 < units.length &&
        units[i + 1].kind === "sentence" &&
        !(order && last.test(s))
      ) {
        const gap = text.slice(units[i].end, units[i + 1].start);
        if (!/^[ \t]*(?:\r\n?|\n)?[ \t]*$/.test(gap)) break;
        const other = visible(units[i + 1]);
        const clause = content(other);
        if (order && calendarModifier.test(clause)) break;
        const following =
          order || number
            ? (order ? next : numbered).test(clause)
              ? clause
              : undefined
            : followingDate(clause);
        if (!following) break;
        if (ends.has(units[i].end) || starts.has(units[i + 1].start)) break;
        if (time && (doubtful(other) || negative.test(assertion(other)))) break;
        s += ", " + following;
        raw += " " + other;
        i++;
        if (order && last.test(following)) break;
      }
    }
    const adjacent = units[i + 1];
    const after =
      unit.kind !== "cell" &&
      adjacent?.kind === "sentence" &&
      !ends.has(units[i].end) &&
      !starts.has(adjacent.start) &&
      /^[ \t]*(?:\r\n?|\n)?[ \t]*$/.test(
        text.slice(units[i].end, adjacent.start),
      )
        ? visible(adjacent)
        : "";
    const proposal = candidate(
      s,
      unit !== units[i],
      after && !negative.test(after) && !doubtful(after)
        ? content(after)
        : undefined,
    );
    if (proposal?.consumesNext) {
      raw += " " + after;
      i++;
    }
    if (proposal)
      results.push(
        assess(
          qualify(proposal, firstIndex, i),
          qualifier + raw,
          unit.start,
          units[i].end,
        ),
      );
  }
  return resolveEvidence(units,results,(f,u,i)=>{
    const raw=visible(u);
    const spec=projectFact(f)!;
    const checked=assess(qualify({spec,rule:f.rule},i,i),raw,f.start,f.end);
    const guard=protectedScope(raw);
    if(guard==="negative"||guard==="cause")reject(checked);
    else if(guard==="qualified")suggest(checked,"범위 한정");
    return {...checked,slots:f.slots,support:f.support};
  }).map(inspectable);
}

// Existing console and extension clients can still request .spec. Serialization,
// spreading and structuredClone transmit only the evidence, never the view.
export function inspectable(fact: RelationEvidence) {
  if (fact.status === "confirmed" && !Object.hasOwn(fact, "spec"))
    Object.defineProperty(fact, "spec", {
      get() {
        const projected = projectFact(this as RelationEvidence);
        // The extension-facing getter has always returned bare year keys.
        // Keep units and calendar precision on the serializable observations
        // used by the player, editor and source comparison.
        if (projected?.family === "timeline" && projected.values)
          return { ...projected, values: projected.values.map(v =>
            v.replace(/^(\d{4})년$/u, "$1")) };
        return projected;
      },
    });
  return fact;
}

export function tableRelation(
  span: SemanticSpan,
  head: string[],
  rows: string[][],
  hash: string,
) {
  if (span.kind !== "sentence" || span.inline.some((t) => t.kind === "literal"))
    return;
  const raw = project(span);
  const match = alignedColumn(raw, head, rows, hash);
  if (!match || compoundUnit(raw)) return;
  const proof = assess(
    { spec: match.spec, rule: "이웃 표 한 열의 모든 항목명·수치·단위 일치" },
    raw,
    span.start,
    span.end,
  );
  if (proof.status === "confirmed")
    return inspectable({ ...proof, witness: match.witness });
}
