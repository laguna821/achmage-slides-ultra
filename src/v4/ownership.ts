import { splitKeepingLeft } from "../textBoundary";
import { validLabel, type DiagramSpec } from "../v2/atlas";
import type { Term } from "./binding";
import { rank } from "./quantity";
export interface Branch {
  parent: string;
  children: string[];
}

export function list(s: string) {
  return splitKeepingLeft(s, /[,，·、]\s*(?:and\s+)?|(\s)(?:and|및)(?=\s)/iu)
    .map((v) => v.trim());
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
// Contracted copula -다 is only licensed after a vowel-final nominal.
function nominal(s: string) {
  const last = s.charCodeAt(s.length - 1);
  return (
    last >= 0xac00 &&
    last <= 0xd7a3 &&
    (last - 0xac00) % 28 === 0 &&
    !/(?:[을를]|[이가])\s|(?:하|되|이|있|없)$/u.test(s)
  );
}
function partition(s: string, parents?: string[]): Branch | undefined {
  const en =
    /^(.{1,32}?)\s+(?:consists? of|(?:is|are) (?:split|divided|grouped) into|(?:is|are) composed of|includes?|contains?|comprises?|encompasses?)\s+(.+)$/iu.exec(
      s,
    );
  if (en) {
    // Attachment and coordination are independent. A predicate is evidence
    // for ownership, but it does not give scope over a second predicate.
    // Without part-of-speech tags only admit a parallel substitution:
    // either atomic items or one varying slot in a shared nominal frame.
    if (
      /\b(?:which|who|that|including|such as|only|is|are|has|have|can|will|may|might|must|to)\b|\d/iu.test(
        en[2],
      )
    )
      return;
    const children = list(en[2]);
    if (children.length < 2) return;
    const words = children.map((c) => c.toLowerCase().split(/\s+/u));
    const n = words[0].length;
    if (
      words.some(
        (w) =>
          w.length !== n || w.some((s) => !/^\p{L}[\p{L}\p{M}-]*$/u.test(s)),
      )
    )
      return;
    const slots = words[0].filter((token, i) =>
      words.some((w) => w[i] !== token),
    );
    if (slots.length === 1) return { parent: en[1], children };
    return;
  }
  // Copular membership can reverse subject and owner. Require a bound
  // parent before transferring the complement back to the tree.
  if (parents) {
    const reverse =
      /^(.{2,76}?)(?:[은는이가]\s+(.{1,32}?)\s+소속|의\s+관할[은는]\s+(.{1,32}?))(?:이다|이었다|였다)$/u.exec(
        s,
      );
    if (reverse) {
      const parent = reverse[2] ?? reverse[3];
      if (parents.includes(parent))
        return { parent, children: members(reverse[1]) };
    }
  }
  const copula =
    /^(.{1,35}?(?:거느린|포함하는|관할하는|맡은|소속)\s+\S+?)[은는]\s+(.+?)(?:이다|였다|이었다)$/u.exec(
      s,
    );
  if (!parents && copula && !/으?로\s+\S+다$/u.test(s))
    return { parent: copula[1], children: members(copula[2]) };
  const possession =
    /^(.{1,32}?)(?:은|는|이|가)\s+(.{1,76}?)(?:을|를)\s+(?:거느린다|거느렸다|아우른다|포함한다|관할한다|포괄한다|총괄한다)$/u.exec(
      s,
    );
  if (possession)
    return { parent: possession[1], children: members(possession[2]) };
  // Recover a named parent's argument under a relative clause only after
  // its identity was established. The scope is not an inferred edge.
  if (parents) {
    const attr =
      /^(.{1,32}?)(?:[이가]\s+(?:품은|거느린|관할하는|맡은|포함하는)|에\s+(?:속하는|딸린|속한))\s+(.{1,22}?)[은는]\s+(.+?)(이다|였다|이었다|다)$/u.exec(
        s,
      );
    if (
      attr &&
      parents.includes(attr[1]) &&
      (attr[4] !== "다" || nominal(attr[3]))
    )
      return { parent: attr[1], children: members(attr[3]) };
  }
  const predicate =
    /으?로\s*(나뉜다|나뉘었다|나눴다|나눈다|나누었다|나누어진다|갈렸다|갈린다|갈랐다|구분된다|구분한다|분류된다|분류한다|분류했다|구별했다|구별한다|구분했다|구성했다|세분한다|구성된다|이뤄진다|이루어진다|나뉩니다|구분됩니다|구성됩니다|나뉘어요|나뉘었어요|구분했어요|나눴어요|나누었어요|분류했어요|나눠요|구분해요|분류해요|나누었습니다|구성했어요)$/u.exec(
      s,
    );
  if (!predicate) return;
  const prefix = s.slice(0, predicate.index);
  const passive = /되|됩|나뉘|나뉜|나뉩|이뤄진|갈렸|갈린|어진/u.test(
    predicate[1],
  );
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
    // Keep the object of an embedded relative clause with the head it modifies.
    // Only an independent topic preceding the object can be detached.
    const parent = object
      ? before.replace(/^([^\s]{1,24})[은는]\s+/u, (part, stem: string) =>
          /(?:하|되|있|없|받|지키|위한)$/u.test(stem) ? part : "",
        )
      : before;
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
    /^(.{1,32}?)(?:\s+(?:아래|밑|산하|하위|안))?에(?:는)?\s+(.+?)(?:이|가|을|를)\s*(?:있고|있다|실려\s*있다|있었다|있어요|있습니다|속한다|속했다|속해\s*있다|들어갔다|들어간다|들어가고|속하고|포함되고|포함된다|두고|두었다|뒀다|넣었다|넣는다|잡았다|배정했다|묶었다|둔다|(?:각각\s+)?딸려\s*있다)?$/u.exec(
      s,
    );
  if (entry) return { parent: entry[1], children: members(entry[2]) };
}

interface Tree {
  spec: DiagramSpec;
  rule: string;
  branches?: Branch[];
  invalid?: string;
  used: number;
}
const membership =
  /(?:속한다|속했다|속해\s*있다|포함된다|딸려\s*있다|소속(?:이다|이었다)|거느린다|거느렸다|아우른다|포함한다|관할한다|포괄한다|총괄한다)$/u;
function entries(s: string, known: string[]) {
  if (
    /(?:^|\s)(?:매일|매주|매월|매년|오늘|어제|내일|항상|가끔|종종|자주|때때로|\d+시|[월화수목금토일]요일)[은는에]?\s/u.test(
      s,
    ) &&
    /있(?:다|었다|어요|습니다)$/u.test(s)
  )
    return [];
  const direct = partition(s, known);
  if (direct) return [direct];
  if (
    !membership.test(s) &&
    !/(?:있다|있었다|있어요|있습니다|들어간다|들어갔다|두었다|뒀다|넣었다|넣는다|잡았다|배정했다|묶었다|둔다)$/u.test(
      s,
    )
  )
    return [];
  return splitKeepingLeft(s,
      /(들어가고|속하고|있고|포함되고|두고)[,，]?\s+|[,，]\s*(?=[^,，]{1,24}?에(?:는)?\s+)(?![^,，]{1,24}?(?:들어가고|속하고|있고|포함되고|두고)\s)/u,
    )
    .map(included);
}

/** Only explicit edges out of a unique node already encountered are licensed.
 * Commit each sentence atomically. A duplicate child or back edge invalidates
 * the connected claim, never re-root that edge as a new diagram. */
export function hierarchy(sentences: string[]): Tree | undefined {
  const s = sentences[0];
  const [first, ...rest] = splitKeepingLeft(s, /(있고)\s+(?=.{1,32}?에(?:는)?\s+)/u);
  const primary = partition(first);
  const root = primary ?? included(first);
  if (!root || root.children.length < 2) return;
  const labels = [root.parent, ...root.children],
    known = new Map(labels.map((label) => [label.toLowerCase(), label]));
  const expanded = new Set([root.parent]);
  const tree: Tree = {
    spec: { family: "mindmap", labels },
    rule: "대상과 하위 분류",
    used: 1,
  };
  const branches: Branch[] = [];
  for (const [i, phrase] of [
    ...(rest.length ? [rest.join(" ")] : []),
    ...sentences.slice(1),
  ].entries()) {
    const more = entries(phrase, [...known.values()]);
    if (
      !more.length ||
      more.some(
        (m) =>
          !m ||
          !known.has(m.parent.toLowerCase()) ||
          !m.children.length ||
          (m.children.length === 1 && !membership.test(phrase)) ||
          m.children.length > 7 ||
          !m.children.every(validLabel),
      )
    )
      break;
    tree.used = i + 2 - (rest.length ? 1 : 0);
    for (const m of more) {
      if (!m) return;
      const parent = known.get(m.parent.toLowerCase())!;
      if (expanded.has(parent)) return { ...tree, invalid: "중복된 부모 선언" };
      expanded.add(parent);
      for (const child of m.children) {
        const key = child.toLowerCase();
        if (known.has(key))
          return { ...tree, invalid: "중복되거나 순환하는 소속" };
        known.set(key, child);
      }
      branches.push({ parent, children: m.children });
    }
  }
  if (branches.length)
    return { ...tree, rule: "상위 항목과 명시된 세부 분류", branches };
  if (primary || membership.test(s) || /\s(?:산하|하위)에/u.test(s))
    return tree;
}

// Separate the owner, optional cardinality and coordinated members. A count
// describes the set. It is never a child. Lexical entries describe grammatical
// operators and type words, independent of a document's topic or names.
const groupNouns = new Set([
  "group",
  "division",
  "category",
  "class",
  "section",
  "type",
  "kind",
  "unit",
  "item",
  "part",
  "component",
  "branch",
  "team",
  "department",
  "level",
  "element",
  "family",
  "분류",
  "범주",
  "부류",
  "갈래",
  "종류",
  "구분",
  "항목",
  "부서",
  "조직",
  "단위",
  "그룹",
  "묶음",
  "부분",
  "영역",
  "요소",
  "가지",
]);
function classHead(name: string) {
  const key = name
    .toLowerCase()
    .replace(/^sub-?/u, "")
    .replace(/ies$/u, "y")
    .replace(/s$/u, "");
  return groupNouns.has(key);
}
const numberNames = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
];
function countWord(s: string) {
  const n = numberNames.indexOf(s.toLowerCase());
  return n >= 0 ? n : rank(s);
}
function descriptor(s: string) {
  const parts = s.trim().split(/\s+/u);
  if (!classHead(parts.at(-1)!)) return;
  const n = countWord(parts[0]);
  if (
    n === undefined ||
    parts.length < 2 ||
    !parts
      .slice(1, -1)
      .every((w) =>
        /^(?:하위|개|가지|개의|가지의|main|distinct|separate)$/iu.test(w),
      )
  )
    return;
  return n;
}
const division = new Set([
  "divide",
  "categorize",
  "classify",
  "split",
  "separate",
  "organize",
  "group",
  "partition",
  "subdivide",
]);
const inclusion = new Set([
  "contain",
  "include",
  "comprise",
  "encompass",
  "consist",
]);
const koDivision = new Set([
  "나뉘",
  "나누",
  "구성",
  "구분",
  "구별",
  "분류",
  "세분",
  "이루",
  "이뤄",
  "갈리",
]);
const koContain = new Set([
  "두",
  "포함",
  "거느리",
  "아우르",
  "총괄",
  "관할",
  "포괄",
]);
const below = new Set(["아래", "밑", "산하", "하위"]);
const quoteName = /[“‘「『"]([\p{L}\p{M}\p{N} _-]{1,48})[”’」』"]/u;
const unquote = (raw: string) => {
  const mark = quoteName.exec(raw);
  if (!mark || raw.slice(mark.index + mark[0].length).trim()) return raw;
  const before = raw.slice(0, mark.index).trim().split(/\s+/u).at(-1);
  return !before ||
    classHead(before) ||
    /^(?:heading|title|name|분류명)$/iu.test(before)
    ? mark[1]
    : raw;
};
// A bounded quoted nominal following a classifier names a constituent. It
// does not open reported speech. All other quotes retain their full scope.
export function namedOwner(text: string) {
  const mark = quoteName.exec(text);
  if (!mark || !mark.index) return;
  const prefix = text.slice(0, mark.index).trim();
  if (unquote(prefix + " " + mark[0]) !== mark[1]) return;
  return { start: mark.index, end: mark.index + mark[0].length };
}
interface MemberScope {
  owner: string;
  members: string;
  count?: number;
  explicit?: boolean;
}
function englishScope(text: string, words: Term[]): MemberScope | undefined {
  const named = namedOwner(text);
  if (named)
    words = words.filter((t) => t.end <= named.start || t.start >= named.end);
  const has = (set: Set<string>) =>
    words.find((t) => set.has(t.lemma) && t.tag === "VERB");
  const verb = has(inclusion) ?? has(division);
  const firstComma = text.search(/[,，:;；]/u);
  if (verb && (firstComma < 0 || verb.start < firstComma)) {
    let owner = text.slice(0, verb.start).trim();
    if (
      words.some(
        (t) => t.end <= verb.start && /^(?:SCONJ|VERB|CCONJ)$/u.test(t.tag),
      )
    )
      return;
    let start = verb.end;
    if (division.has(verb.lemma)) {
      const prep = words.find((t) => t.start > verb.end && t.lemma === "into");
      if (!prep) return;
      const object = text.slice(verb.end, prep.start).trim();
      const passive = words.find((t) => t.tag === "AUX" && t.end <= verb.start);
      if (passive && !object) owner = text.slice(0, passive.start).trim();
      else if (!passive && object) owner = object;
      else return;
      start = prep.end;
    }
    if (verb.lemma === "consist") {
      const of = words.find((t) => t.start > verb.end);
      if (of?.lemma !== "of") return;
      start = of.end;
    }
    return { owner: unquote(owner), members: text.slice(start).trim() };
  }
  // A fronted owner and a typed subject can flank the copula.
  const prep = words[0],
    copula = words.find((t) => t.tag === "AUX" && t.lemma === "be");
  if (
    prep &&
    copula &&
    /^(?:in|within|under|beneath|inside)$/u.test(prep.lemma)
  ) {
    const head = words.filter((t) => t.end <= copula.start).at(-1);
    if (!head || !classHead(head.text)) return;
    const n = words.find(
      (t) => t.start > prep.end && t.end <= head.start && t.tag === "NUM",
    );
    const end = n?.start ?? head.start;
    const owner = unquote(
      text
        .slice(prep.end, end)
        .replace(/(?:,?\s+the)?\s*$/iu, "")
        .trim(),
    );
    return {
      owner,
      members: text.slice(copula.end).trim(),
      count: n ? countWord(n.text) : undefined,
      explicit: true,
    };
  }
}
function koreanScope(text: string, words: Term[]): MemberScope | undefined {
  const head = words.find(
    (t) => t.tag === "JX" || t.tag === "JKS" || t.tag === "JKO",
  );
  const locative = words.find((t) => t.tag === "JKB" && t.text === "에");
  const before =
    locative &&
    words.find((t) => t.end === locative.start && below.has(t.text));
  const end = [...words].reverse().find((t) => /^(?:VV|XSV|VCP)$/u.test(t.tag));
  if (!end) return;
  if (
    locative &&
    head &&
    locative.end < head.start &&
    words.some(
      (t) =>
        t.lemma === "속하" && t.start >= locative.end && t.end < head.start,
    ) &&
    words.some(
      (t) => classHead(t.text) && t.start > locative.end && t.end <= head.start,
    ) &&
    (end.tag === "VCP" || text.endsWith("이다"))
  ) {
    // A type apposition can precede a named owner in an attributive clause.
    const type = words.find(
      (t) =>
        t.tag === "VCP" &&
        t.end < locative.start &&
        words.some((w) => w.end === t.start && classHead(w.text)),
    );
    return {
      owner: text.slice(type?.end ?? 0, locative.start).trim(),
      members: text
        .slice(head.end, text.endsWith("이다") ? -2 : end.start)
        .trim(),
      explicit: true,
    };
  }
  const stem =
    end.tag === "XSV"
      ? words.find((t) => t.end === end.start)?.lemma
      : end.lemma;
  if (!stem || (!koDivision.has(stem) && !koContain.has(stem))) return;
  const boundary = [...words]
    .reverse()
    .find(
      (t) =>
        t.end <= end.start &&
        (koDivision.has(stem)
          ? t.tag === "JKB" && /^(?:으로|로)$/u.test(t.text)
          : t.tag === "JKO"),
    );
  if (!boundary) return;
  if (before && locative && locative.end < boundary.start) {
    const start =
      words.find((t) => t.start === locative.end && t.tag === "JX")?.end ??
      locative.end;
    return {
      owner: text.slice(0, before.start).trim(),
      members: text.slice(start, boundary.start).trim(),
      explicit: true,
    };
  }
  if (!head || head.start >= boundary.start || stem === "두") return;
  return {
    owner: text.slice(0, head.start).trim(),
    members: text.slice(head.end, boundary.start).trim(),
    // A passive division with a subject and a resultative complement
    // licenses the partition without a classifier or an explicit count.
    // Relative endings inside child names cannot own the parent.
    explicit: head.tag!=="JKO" && boundary.tag==="JKB" &&
      /^(?:나뉘|갈리)$/u.test(stem) &&
      !words.some(t=>t.start<head.start && /^(?:VV|XSV|ETM|EC)$/u.test(t.tag)),
  };
}
export function partitionMembers(text: string, words: Term[]) {
  const scope = /[가-힣]/u.test(text)
    ? koreanScope(text, words)
    : englishScope(text, words);
  if (!scope || !scope.owner) return;
  let count = scope.count;
  let body = scope.members.replace(/^[\s:：]+/u, "");
  // A cardinal noun phrase directly before a colon, dash or naming verb
  // identifies the size of the following enumeration, even for open nouns.
  const delimiter = /\s*(?:[:：—–]|\b(?:called|named)\b)\s*/iu.exec(body);
  if (delimiter) {
    const qualifier = body.slice(0, delimiter.index).trim();
    const n = countWord(qualifier.split(/\s+/u)[0]);
    if (n !== undefined && /^[\p{L}\p{N} ]{1,48}$/u.test(qualifier)) {
      count = n;
      body = body.slice(delimiter.index + delimiter[0].length);
    }
  }
  const parts = body.split(
    /\s*(?:[,，·、;；:：]\s*(?:and\s+)?|\s+(?:and|및)\s+)\s*/iu,
  );
  const declared = descriptor(parts[0]);
  if (declared !== undefined) {
    count = declared;
    parts.shift();
  }
  if (parts.length < 2) return;
  const last = parts.at(-1)!;
  for (const gap of last.matchAll(/\s+/gu)) {
    const n = descriptor(last.slice(gap.index));
    if (n !== undefined) {
      count = n;
      parts[parts.length - 1] = last.slice(0, gap.index);
      break;
    }
  }
  if (!scope.explicit && count === undefined && !/[:：]/u.test(text)) return;
  const labels = [scope.owner, ...parts];
  const distinct = new Set(
    labels.map((s) => s.normalize("NFC").toLowerCase().replace(/\s+/gu, "")),
  );
  if (
    parts.length > 7 ||
    distinct.size !== labels.length ||
    labels.some(
      (s) =>
        !validLabel(s) ||
        !/\p{L}/u.test(s) ||
        /\b(?:as|that|who|which|including|to|such|is|are|will|can|must)\b|[;,，]/iu.test(
          s,
        ),
    )
  )
    return;
  if (count !== undefined && count !== parts.length)
    return { invalid: true as const };
  return { labels };
}
