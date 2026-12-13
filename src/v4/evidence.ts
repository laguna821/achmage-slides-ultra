import { alignedColumn, type TableWitness } from "./tableEvidence";
import {
  assertion,
  literalContrast,
  narratedSteps,
  spokenBounds,
} from "./discourse";
import { dated, startsWithDate, timeline } from "./chronology";
import { parallelMeasures } from "./parallelMeasures";
import { inferDiagram, validLabel, type DiagramSpec } from "../v2/atlas";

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
interface Branch {
  parent: string;
  children: string[];
}
export interface RelationEvidence {
  witness?: TableWitness;
  kind: "sequence" | "comparison" | "time" | "hierarchy";
  start: number;
  end: number;
  labels: string[];
  rule: string;
  status: "confirmed" | "suggested" | "rejected";
  spec?: DiagramSpec;
  /** Never an automatic spec. Requires a unique source and explicit selection. */
  option?: { spec: DiagramSpec; branches?: Branch[]; key?: string };
  /** Explicit subdivisions of an existing node, never flattened into siblings. */
  branches?: Branch[];
}

// Only lift display text from simple inline markup. Code, math, embedded media,
// HTML and destinations are never sources for arrows, numbers or labels.
const inlinePattern =
  /\x60+[^\x60\n]*\x60+|<[^<>\n]+>|\$[^$\n]+\$|!\[\[[^\]\n[]+\]\]|!\[[^\]\n[]*\]\([^\n)]*\)|\[([^\]\n[]+)\]\([^\n)]*\)|\[\[([^\]\n[]+)\]\]|(\*\*?|__?|==)([^\n*_]+?)\3|\\\|/gu;
const caption =
  /^(?:(?:그림|도식|표|도표|fig(?:ure)?\.?|table)\s*\d+(?:[-.]\d+)*|캡션|caption)(?:[.：:\s—–-]+|$)/iu;
const splitAt =
  /[。?？!！;；]+|\.(?=\s|$)|[,，](?=\s*(?:하지만|그러나|반면에?|실제\s|but\b|however\b))|(?<=[가-힣][고며])[,，](?=\s*[^,，:：]{0,16}(?:절차|순서|단계)\s*(?:는|은|[:：]))/giu;

function project(span: SemanticSpan) {
  return span.inline
    .map((t) => t.value)
    .join("")
    .trim();
}

export function spans(text: string): SemanticSpan[] {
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
    if (/^\s*>|^(?: {4}|\t)/.test(source)) continue;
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
      for (const m of visible.matchAll(splitAt)) {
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
  /[?？]|질문|사실인지|까\s*싶|(?:까(?:요)?|나요|[인는은]가요?|할지|을지|일지|지요|냐고|냐|맞죠|맞나|인가)[.。!！\s]*$|(?:인지|는지|[갈될릴질할일]지)\s*(?:묻|궁금|확인|조사|연구|판단|검토|논의|알|모르)/u;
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
const conditional = /(?:하|되|라|다|이|으)면/u;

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
  /(?:의)?\s+순(?:서)?(?:이?다|입니다|(?:으?로|대로)(?:\s+[가-힣]{1,14}(?:다|요))?)?$/u;
const numbered =
  /^(?:(\d+)\s*단계(?:는|\s*[:：])?|step\s+(\d+)\s*[:：])\s+(.+)$/iu;
interface Proposal {
  spec: DiagramSpec;
  rule: string;
  invalid?: string;
  branches?: Branch[];
  consumesNext?: boolean;
}
function list(s: string) {
  return s
    .split(/[,，·、]\s*(?:and\s+)?|(?<=\s)(?:and|및)(?=\s)/iu)
    .map((v) => v.trim());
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
    for (const join of clause.matchAll(
      /(?<![다라냐])고(?!\s+나서)(?:[,，]\s*|\s+)/gu,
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
    const pause = actions[1].split(/(?<=다가)[,，]?\s+/u);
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
          labels.flatMap((label) => label.split(/(?<=뒤|후|다음에)[,，]\s+/u)),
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
    if (series === body && Array.from(names.matchAll(unitValue)).length >= 2)
      return;
    const item = flow(list(names), "명시된 진행 순서");
    if (
      /등(?:의|을|이)?\s|[을를]\s*(?:가리|뜻|의미|포함|비교|선택|설명|열거)|(?:나뉜다|구분된다|열거한다)$/u.test(
        names,
      )
    )
      item.invalid = "항목 설명 또는 나열";
    return item;
  }
}

function members(s: string) {
  const items = list(s);
  // With commas already present, 과 at the end of a word may be part of
  // a noun. Only treat 와/과 as a binary conjunction in an undelimited pair.
  if (items.length !== 1) return items;
  // The same syllable occurs inside 성과, 결과, 학과, etc. Compare
  // every grammatically possible boundary. Only the common head of parallel
  // noun phrases may resolve more than one plausible conjunction.
  const pairs: string[][] = [];
  for (const m of s.matchAll(/[와과]\s+/gu)) {
    if (!m.index || !particle(s[m.index - 1], m[0][0])) continue;
    const children = [s.slice(0, m.index), s.slice(m.index + m[0].length)];
    if (children.every(Boolean)) pairs.push(children);
  }
  if (pairs.length === 1) return pairs[0];
  const parallel = pairs.filter(
    ([a, b]) => a.split(/\s+/u).at(-1) === b.split(/\s+/u).at(-1),
  );
  return parallel.length === 1 ? parallel[0] : items;
}
function particle(tail: string, marker: string) {
  if (!/[가-힣]/u.test(tail)) return true;
  const final = (tail.charCodeAt(0) - 0xac00) % 28 !== 0;
  return final === /^[을은과]$/u.test(marker);
}
function partition(s: string, parents?: string[]): Branch | undefined {
  const en =
    /^(.{1,32}?)\s+(?:consists? of|(?:is|are) (?:split|divided|grouped) into|(?:is|are) composed of)\s+(.+)$/iu.exec(
      s,
    );
  if (en) return { parent: en[1], children: list(en[2]) };
  const predicate =
    /으?로\s*(나뉜다|나뉘었다|나눴다|나눈다|나누었다|나누어진다|갈랐다|구분된다|구분한다|분류된다|분류한다|분류했다|구분했다|구성했다|세분한다|구성된다|이루어진다|나뉩니다|구분됩니다|구성됩니다|나뉘어요|나뉘었어요|구분했어요|나눴어요|나누었어요|분류했어요|나눠요|구분해요|분류해요|나누었습니다|구성했어요)$/u.exec(
      s,
    );
  if (!predicate) return;
  const prefix = s.slice(0, predicate.index);
  const passive = /되|됩|나뉘|나뉜|나뉩|어진/u.test(predicate[1]);
  // Test case markers before the first coordinated phrase. An object
  // inside a relative clause is a child modifier, not the group name.
  const options: Array<Branch & { score: number }> = [];
  for (const mark of prefix.matchAll(/[을를은는]\s+/gu)) {
    const i = mark.index;
    if (!i || i > 48 || !particle(prefix[i - 1], mark[0][0])) continue;
    const object = /[을를]/u.test(mark[0]);
    if (object && passive) continue;
    const before = prefix.slice(0, i);
    if (/[,，·]|[와과]\s/u.test(before)) break;
    const parent = object ? before.replace(/^.{1,25}?[은는]\s+/u, "") : before;
    const body = prefix.slice(i + mark[0].length).replace(/^다시\s+/u, "");
    const children = members(body);
    if (
      children.length < 2 ||
      !validLabel(parent) ||
      (parents && !parents.includes(parent))
    )
      continue;
    const complement = /[을를]\s/u;
    const parallel = children.every((c) => complement.test(c));
    // An active verb with a genuine object licenses "직원은 자료를 …".
    // Prefer balanced operands over taking an object from one child.
    let score = object ? 2 : 1;
    if (parallel) score += 5;
    if (children.some((c) => complement.test(c)) && !parallel) score -= 2;
    if (
      children.every(
        (c) => c.split(/\s+/u).length === children[0].split(/\s+/u).length,
      )
    )
      score += 2;
    if (
      children.every(
        (c) => c.split(/\s+/u).at(-1) === children[0].split(/\s+/u).at(-1),
      )
    )
      score += 2;
    if (/[은는]\s/u.test(children[0]) && !/[은는]\s/u.test(children[1]))
      score -= 1;
    options.push({ parent, children, score });
  }
  options.sort((a, b) => b.score - a.score);
  if (options[0] && options[0].score !== options[1]?.score) {
    const { parent, children } = options[0];
    return { parent, children };
  }
}
function included(s: string): Branch | undefined {
  const entry =
    /^(.{1,32}?)(?:\s+(?:아래|산하|하위|안))?에(?:는)?\s+(.+?)(?:이|가|을|를)\s*(?:있고|있다|있어요|있습니다|속한다|들어간다|들어가고|속하고|포함되고|포함된다|둔다|(?:각각\s+)?딸려\s*있다)?$/u.exec(
      s,
    );
  if (entry) return { parent: entry[1], children: members(entry[2]) };
}

function subdivisions(root: Branch, s: string): Branch[] | undefined {
  const direct = partition(s, root.children);
  const groups = direct
    ? [direct]
    : /(?:있다|있어요|있습니다|속한다|들어간다|포함된다|둔다)$/u.test(s)
      ? s
          .split(
            /(?<=들어가고|속하고|있고|포함되고)\s+|[,，]\s*(?=[^,，]{1,24}?에(?:는)?\s+)(?![^,，]{1,24}?(?:들어가고|속하고|있고|포함되고)\s)/u,
          )
          .map(included)
      : [];
  const result: Branch[] = [];
  for (const group of groups) {
    if (!group || group.children.length < 2 || group.children.length > 7)
      return;
    const parent = root.children.find(
      (c) => c.toLowerCase() === group.parent.toLowerCase(),
    );
    if (!parent || result.some((r) => r.parent === parent)) return;
    const names = new Set([root.parent, ...root.children]);
    for (const child of group.children) {
      if (!validLabel(child) || names.has(child)) return;
      names.add(child);
    }
    result.push({ parent, children: group.children });
  }
  if (result.length) return result;
}
function hierarchy(s: string, following?: string): Proposal | undefined {
  const halves = s.split(/(?<=있고)\s+(?=.{1,32}?에(?:는)?\s+)/u);
  const root = partition(halves[0]) ?? included(halves[0]);
  if (!root || root.children.length < 2) return;
  const detail = halves[1] ?? following;
  const branches = detail ? subdivisions(root, detail) : undefined;
  // Mere co-location (e.g. objects in a room) has no membership semantics.
  if (
    !branches &&
    !partition(s) &&
    !/\s(?:산하|하위)에|(?:속한다|포함된다)$/u.test(s)
  )
    return;
  const labels = [root.parent, ...root.children];
  return {
    spec: { family: "mindmap", labels },
    rule: branches ? "상위 항목과 명시된 세부 분류" : "대상과 하위 분류",
    branches,
    consumesNext: !!branches && halves.length === 1,
  };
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
  const parts = body
    .split(
      /[,，](?!\d{3}(?!\d))|(?:이고|이며|에서)\s*,?|(?<=\s)(?:and|vs\.?|versus)(?=\s)/iu,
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
  if (units.size !== 1) invalid = "단위 불일치";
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
  };
}

// Text comparisons carry the stated clauses. A delta, a count out of a
// total, or a qualitative contrast is not a pair of measured endpoints.
function contrast(labels: string[], rule: string, invalid?: string): Proposal {
  return { spec: { family: "bar", labels, values: [] }, rule, invalid };
}

const unitValue =
  /(?<![\d.,])([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%포인트|%|억원|백만원|만원|천원|원|달러|시간|초|분(?!기)|건|권|회|개|번|대|장|쪽|명|리터|킬로미터|센티미터|미터|점|배|톤|kg|km|ms|GB|MB|px|cm|mm|m)(?![a-zA-Z])/gu;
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
  const [a, b, delta] = s.matchAll(unitValue);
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
    return contrast(clauses, "기준과의 차이 명시", invalid);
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
  return contrast(clauses, rule, invalid);
}

const countWords = [
  "영",
  "한",
  "두",
  "세",
  "네",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
  "아홉",
  "열",
];
const count = (raw: string) =>
  /^\d/.test(raw) ? decimal(raw) : countWords.indexOf(raw);
const partOf =
  "(\\d+(?:,\\d{3})*|" +
  countWords.join("|") +
  ")\\s*(번|명|건|개|대|회|권|장|차례|곳)";
const fraction = new RegExp(
  "(?<!\\d)" + partOf + "\\s*(?:중에서|중|가운데)\\s*" + partOf,
  "gu",
);
function ratios(s: string): Proposal | undefined {
  const [a, b, more] = s.matchAll(fraction);
  if (!a || !b || more) return;
  const start = a.index + a[0].length;
  const conjunct = /(?:[가-힣][고며][,，]?|[,，])\s+/u.exec(
    s.slice(start, b.index),
  );
  if (!conjunct) return;
  const split = start + conjunct.index + conjunct[0].length;
  const valid = [a, b].every(
    (m) =>
      m[2] === a[2] &&
      m[4] === a[2] &&
      count(m[1]) > 0 &&
      count(m[3]) <= count(m[1]),
  );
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
  for (const measurement of text.matchAll(unitValue)) {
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
  const pair: Proposal | undefined =
    ratios(s) ?? change(s) ?? measures(s) ?? parallelMeasures(s);
  if (pair) {
    if (compoundUnit(s)) pair.invalid = "복합 단위 검증 불가";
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
    (datedEvents?.orderConflict ? undefined : steps(s)) ??
    hierarchy(s, following);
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
  else if (invalid) evidence.rule += " · " + invalid;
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
    (spec.condition === undefined &&
      conditional.test(
        kind === "comparison" ? raw.replace(/비교하면/gu, "") : raw,
      ))
  ) {
    evidence.rule += " · 질문·가정·예시 또는 불확실";
    evidence.status = "suggested";
    evidence.option = { spec, branches: proposal.branches };
  } else {
    evidence.status = "confirmed";
    evidence.spec = spec;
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

/** Relations own non-overlapping source intervals. Only consecutive, marked
 * steps, subdivisions and events span sentences, never blank lines or cells. */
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
    return value;
  };
  for (let i = 0; i < units.length; i++) {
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
          results.push({
            ...r,
            start: r.start + unit.start,
            end: r.end + unit.start,
          });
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
    const order = first.test(s.replace(heading, ""));
    const time = dated.test(s);
    const number = numbered.test(s);
    if (
      (order || time || number) &&
      unit.kind !== "cell" &&
      !(time && (negative.test(raw) || doubtful(raw)))
    ) {
      while (
        i + 1 < units.length &&
        units[i + 1].kind === "sentence" &&
        !(order && last.test(s))
      ) {
        const gap = text.slice(units[i].end, units[i + 1].start);
        if (!/^[ \t]*(?:\r\n?|\n)?[ \t]*$/.test(gap)) break;
        const other = visible(units[i + 1]);
        const following = content(other);
        if (
          !(order ? next : number ? numbered : startsWithDate).test(following)
        )
          break;
        if (ends.has(units[i].end) || starts.has(units[i + 1].start)) break;
        if (time && (doubtful(other) || negative.test(other))) break;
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
      results.push(assess(proposal, qualifier + raw, unit.start, units[i].end));
  }
  return results;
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
  if (proof.status === "confirmed") return { ...proof, witness: match.witness };
}
