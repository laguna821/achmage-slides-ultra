/** Grammar over literal clauses, never generated paraphrases. Text pairs
 * stay textual even when they include spelled-out numbers. */
export function spokenBounds(text: string) {
  const t = text.trim();
  const pair = /^(?:“[^“”\n]+”|「[^「」\n]+」|"[^"\n]+")$/u.test(t);
  if (!pair) return;
  const start = text.indexOf(t);
  return { start, end: start + t.length };
}

// Separate assertion-level uncertainty from nouns in an affirmative report.
// Do not change the stored span, the labels, or any cited numbers.
export function assertion(raw: string) {
  const text = raw.trim().replace(/[”」"]$/u, "");
  if (
    !(
      completed(text.replace(/[.!。]$/u, "")) ||
      /(?:하는 것이다|한다|합니다|된다)[.。!]?$/u.test(text)
    ) ||
    /→|⇒|->|➜|⟶/u.test(text)
  )
    return text;
  return text
    .replace(/제안(?=[을이]\s*(?:받|접수|제출|도착|모|검토|채택|승인))/gu, "")
    .replace(
      /임시(?=\s+[가-힣]{2,}(?:\s+[가-힣]{2,}){0,2}[을를]\s+\S+(?:고|다|요|며))/gu,
      "",
    )
    .replace(/중복(?=(?:된)?\s+[가-힣]{1,10}[을를]\s+\S+)/gu, "")
    .replace(
      /수\s*있는(?=\s+[가-힣]{1,12}[을를]\s+(?:먼저\s+)?\S+(?:고|한|은|다))/gu,
      "",
    );
}

function completed(s: string) {
  // Hangul final consonant ㅆ (jongseong 20) marks past tense, including
  // contractions such as 줬다, 셌다 and 올렸다.
  const past = /([가-힣])(?:다|어요|습니다|죠)$/u.exec(s);
  return (
    !!(past && (past[1].charCodeAt(0) - 0xac00) % 28 === 20) ||
    /(?:해요|워요|아요|어요)$/u.test(s)
  );
}
const bridge =
  /^(?:그러고(?:는)?|그런\s*다음|그\s*다음(?:에|에는|으로)?|그\s*뒤(?:에|에는)?|그\s*후(?:에|에는)?|이어서|뒤이어)[,，]?\s+/u;
// Two observed acts and a temporal connective allow a sequence without a
// "first" marker. Do not interpret "그 다음 달" as an action marker.
export function narratedSteps(left: string, right: string) {
  if (
    !completed(left) ||
    !completed(right) ||
    !bridge.test(right) ||
    !/[을를]\s+/u.test(left) ||
    !/[을를]\s+/u.test(right)
  )
    return;
  const next = right.replace(bridge, "");
  if (/^(?:주|달|해|날|날짜|분기|시기|년|차례)(?=[은는에이가\s])/u.test(next))
    return;
  const clauses = next.split(
    /(?<=고)[,，]\s*|(?<=(?:뒤|후|다음|다음에|나서))[,，]?\s+(?=.{1,24}?[을를]\s)/u,
  );
  // Retain connectors that change the sense of the preceding verb.
  const labels = [left, ...clauses];
  return labels.every((label) => label.length >= 2 && label.length <= 48)
    ? labels
    : undefined;
}

const subject = /^.{1,28}?(?:은|는)\s+/u;
const rank =
  /\S+[이가]\s+가장\s+(?:많|적|높|낮|길|짧|컸|작|빨랐|늦)[가-힣]*(?:다|요)$/u;
const money = /(?:[일이삼사오육칠팔구십백천만억]+\s*)(원|엔|달러|유로)[을를]/gu;
const degree =
  /(?:크|컸|작|높|낮|짧|길|넓|좁|많|적|빠|빨|느|늦)[가-힣]*(?:고|다|요)$/u;
export function literalContrast(s: string, following?: string) {
  // Two literal labels (48 characters each) and a separator cannot
  // represent a longer sentence. Avoid a quadratic search on OCR lines.
  if (s.length > 2 * 48 + 4) return;
  // Numbers, ratios and changes are reserved for the numerical grammar.
  if (/[\d%→⇒]|(?:^|\s)(?:추정|가능|의견|아마)|단정|어렵|수\s*있/u.test(s))
    return;
  const top = s.match(rank)?.[0];
  if (
    top &&
    following &&
    following.endsWith(top) &&
    subject.test(s) &&
    subject.test(following) &&
    !/[\d%→⇒]/u.test(following) &&
    s.split(/\s/u)[0] !== following.split(/\s/u)[0]
  )
    return { labels: [s, following], consumesNext: true };
  if (!subject.test(s)) return;
  const joins = s.matchAll(/고[,，]?\s+(?=.{1,28}?(?:은|는)\s)/gu);
  for (const m of joins) {
    const a = s.slice(0, m.index + 1),
      b = s.slice(m.index + m[0].length);
    if (a.split(/\s/u)[0] === b.split(/\s/u)[0] || !subject.test(b)) continue;
    if (/보다\s/u.test(a) && degree.test(a) && degree.test(b))
      return { labels: [a, b] };
    const values = [...a.matchAll(money), ...b.matchAll(money)];
    if (
      values.length === 2 &&
      values[0][1] === values[1][1] &&
      [...a.matchAll(money)].length === 1 &&
      /(?:드리|받|내|지급하|지불하|청구하|였|이)고$/u.test(a) &&
      /(?:드려|받|내|지급|지불|청구|였|이)[가-힣]*(?:다|요)$/u.test(b)
    )
      return { labels: [a, b] };
  }
}
