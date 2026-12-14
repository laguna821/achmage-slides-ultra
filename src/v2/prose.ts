import { makeElement } from "./dom";
import { plain } from "./source";

export interface Unit {
  para: number;
  html: string;
  text: string;
  width: number;
  end: boolean;
  transition: boolean;
  conclusion: boolean;
  question: boolean;
}
const shift =
  /^(?:그러나|하지만|반면(?:에)?|그런데|다만|오히려|그럼에도|예를 들어|한편|반대로|however\b|in contrast\b|yet\b)/i;
const finish =
  /^(?:따라서|결국|그래서|중요한 (?:건|것은)|정리하면|요컨대|결론적으로|즉[ ,]|therefore\b|in short\b)/i;
const tail = /[?？][”’"')」』]*$/u;
// A transcript reference belongs to its sentence, even if the preceding
// punctuation would normally be a good page boundary.
const timeReference =
  /[（(][^()\n（）]{0,90}\b\d{1,2}:\d{2}:\d{2}\b[^()\n（）]{0,170}[)）]/gu;
const sentenceEnd = /[.!?…。！？]+[”’"')」』\]]*(?:\s+|$)/gu;

/** Use UTF-16 offsets for DOM ranges, graphemes only for the final emergency split.
 * Never cut a link, inline formula or code span at punctuation inside the token. */
export function phrases(
  html: string,
  para: number,
  measure: (s: string) => number,
  target: number,
): Unit[] {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const p = doc.body.firstElementChild!;
  const text = p.textContent ?? "";
  const references = Array.from(text.matchAll(timeReference), (m) => [
    m.index,
    m.index + m[0].length,
  ]);
  for (const m of text.matchAll(
    /\b\d{1,2}:\d{2}:\d{2}(?:[~,–\-\s]+\d{1,2}:\d{2}:\d{2})+/gu,
  )) {
    references.push([m.index, m.index + m[0].length]);
  }
  const inReference = (k: number) =>
    references.some(([a, b]) => k >= a && k < b);
  const ends = new Map<number, [Node, number]>();
  const walker = doc.createTreeWalker(p, NodeFilter.SHOW_TEXT);
  let n: Node | null,
    offset = 0;
  const hard = new Set<number>();
  const soft = new Set<number>();
  while ((n = walker.nextNode())) {
    const part = n.nodeValue ?? "";
    if (!n.parentElement?.closest("a,code,math")) {
      for (const match of part.matchAll(
        /(?:\s+|[.!?。！？…][”’"')」』\]]*(?=$))/gu,
      )) {
        const end = match.index + match[0].length;
        const k = offset + end;
        if (inReference(k)) continue;
        ends.set(k, [n, end]);
        soft.add(k);
      }
    }
    offset += part.length;
  }
  for (const match of text.matchAll(sentenceEnd)) {
    const k = match.index + match[0].length;
    if (
      !ends.has(k) ||
      /(?:\b(?:e\.g|i\.e|dr|mr|ms|prof|vs|fig|no)|(?:^|\s)\d{1,2})\.\s*$/i.test(
        text.slice(Math.max(0, k - 12), k),
      )
    )
      continue;
    hard.add(k);
  }
  hard.add(text.length);
  const cuts = [0];
  const units: Unit[] = [];
  for (const to of hard) {
    const from = cuts[cuts.length - 1];
    const size = measure(text.slice(from, to));
    if (size > target * 1.45) {
      const points = Array.from(soft).filter((k) => k > from && k < to);
      let at = from;
      // Prefer a clause or whitespace near the intended reading width.
      const chunks = Math.ceil(size / target);
      for (let i = 1; i < chunks; i++) {
        const goal = from + ((to - from) * i) / chunks;
        const radius = ((to - from) / chunks) * 0.28;
        let best = Infinity,
          chosen = 0;
        for (const k of points) {
          if (k <= at || Math.abs(k - goal) > radius) continue;
          const loss =
            Math.abs(k - goal) -
            (/[,，;:]\s*$/.test(text.slice(k - 4, k)) ? radius * 0.75 : 0);
          if (loss < best) {
            chosen = k;
            best = loss;
          }
        }
        if (chosen) {
          cuts.push(chosen);
          at = chosen;
        }
      }
    }
    if (to > cuts[cuts.length - 1]) cuts.push(to);
  }
  for (let i = 1; i < cuts.length; i++) {
    const a = cuts[i - 1],
      b = cuts[i];
    const range = doc.createRange();
    range.selectNodeContents(p);
    if (a) range.setStart(...ends.get(a)!);
    if (b < text.length) range.setEnd(...ends.get(b)!);
    let node: Node = range.cloneContents();
    let parent = range.commonAncestorContainer;
    if (parent.nodeType === 3) parent = parent.parentNode!;
    while (parent && parent !== p) {
      const copy = parent.cloneNode(false);
      copy.appendChild(node);
      node = copy;
      parent = parent.parentNode!;
    }
    const piece = p.cloneNode(false) as HTMLElement;
    piece.appendChild(node);
    if (references.length) {
      // Mark only text nodes. Never rewrite the HTML of a link or an attribute.
      for (const t of Array.from(piece.childNodes)) {
        if (t.nodeType !== Node.TEXT_NODE) continue;
        const value = t.nodeValue ?? "";
        let at = 0;
        for (const m of value.matchAll(timeReference)) {
          const span = makeElement(doc, "span");
          span.className = "time-ref";
          span.textContent = m[0];
          t.before(doc.createTextNode(value.slice(at, m.index)), span);
          at = m.index + m[0].length;
        }
        if (at) t.nodeValue = value.slice(at);
      }
    }
    const content = text.slice(a, b).trim();
    units.push({
      para,
      html: piece.innerHTML,
      text: content,
      width: measure(content),
      end: b === text.length,
      transition: shift.test(content),
      conclusion: finish.test(content),
      question: tail.test(content),
    });
  }
  return units;
}

export function isParagraph(html: string) {
  return (
    /^<p>[\s\S]+<\/p>$/.test(html) &&
    !/<(?:img|math|svg|pre|br)\b/i.test(html) &&
    plain(html).length > 0
  );
}

export function prosePages(
  paragraphs: string[],
  measure: (html: string) => number,
  base: number,
  width: number,
  density = 1,
) {
  // Aim for roughly four to six spoken lines. Reducing type must not turn a slide
  // into a page of dense text. Larger sizes reduce the number of words per slide.
  const target = Math.min(base * 106, width * 2.15) * density;
  const units = paragraphs.flatMap((html, i) =>
    phrases(html, i, measure, target),
  );
  const n = units.length;
  const next = new Array<number>(n),
    cost = new Array<number>(n + 1).fill(Infinity);
  cost[n] = 0;
  for (let start = n - 1; start >= 0; start--) {
    let weight = 0;
    for (let end = start; end < Math.min(start + 10, n); end++) {
      const u = units[end],
        v = units[end + 1];
      weight += u.width;
      if (
        end > start &&
        (weight > target * 1.34 || u.para - units[start].para > 4)
      )
        break;
      const ratio = weight / target;
      let loss = 0.33 + Math.pow(ratio - 0.94, 2) * 1.5;
      if (!u.end) loss += 0.23;
      if (u.question) loss -= 0.12;
      if (v?.transition || v?.conclusion) loss -= 0.24;
      if (
        v &&
        v.end &&
        v.para === u.para &&
        v.width < target * 0.25 &&
        !v.conclusion
      )
        loss += 0.55;
      if (
        end === n - 1 &&
        ratio < 0.34 &&
        start > 0 &&
        !units[start].conclusion
      )
        loss += 0.6;
      if (loss + cost[end + 1] < cost[start]) {
        cost[start] = loss + cost[end + 1];
        next[start] = end + 1;
      }
    }
  }
  const out: string[][] = [];
  function join(part: Unit[]) {
    return part
      .map(
        (u, i) =>
          (!i || part[i - 1].para !== u.para ? "<p>" : "") +
          u.html +
          (part[i + 1]?.para !== u.para ? "</p>" : ""),
      )
      .join("");
  }
  for (let at = 0; at < n; at = next[at]) {
    const part = units.slice(at, next[at]),
      first = part[0],
      last = part[part.length - 1];
    const raw = join(part);
    const choices: string[] = [];
    const paired = part.findIndex(
      (u) => u.para !== first.para || u.transition || u.conclusion,
    );
    const question = first.question,
      closing = last.conclusion && last.width < target * 0.52;
    let cut = paired > 0 ? paired : closing ? part.length - 1 : 1;
    if (last.para - first.para > 1 && !question && !closing) {
      const total = part.reduce((sum, u) => sum + u.width, 0);
      let before = 0,
        best = Infinity;
      for (let j = 1; j < part.length; j++) {
        before += part[j - 1].width;
        if (part[j - 1].para === part[j].para) continue;
        const distance = Math.abs(total - 2 * before);
        if (distance < best) {
          best = distance;
          cut = j;
        }
      }
    }
    if (part.length > 1) {
      const a = join(part.slice(0, cut)),
        b = join(part.slice(cut));
      const contrast = part[cut].transition || paired > 0;
      const left = measure(a);
      const right = measure(b);
      const continued = at > 0 && units[at - 1].para === first.para;
      const pairedMode = /\d{1,2}:\d\d:\d\d/.test(a)
        ? "reference"
        : continued && left < right * 0.66
          ? "continuation"
          : left < right * 0.66
            ? "thesis"
            : left > right * 1.45 || /class="time-ref"/.test(a)
              ? "afterword"
              : continued
                ? "continuation"
                : "opening";
      const mode = closing
        ? "resolve"
        : question
          ? "ask"
          : contrast
            ? "contrast"
            : pairedMode;
      choices.push(
        '<article class="prose ' +
          mode +
          '"><div>' +
          a +
          "</div><div>" +
          b +
          "</div></article>",
      );
    }
    const single = first.question
      ? "ask"
      : first.conclusion
        ? "resolve"
        : first.transition
          ? "contrast"
          : "focus";
    choices.push(
      '<article class="prose solo ' +
        single +
        '"><div>' +
        raw +
        "</div></article>",
    );
    choices.push('<article class="prose basic">' + raw + "</article>");
    out.push(choices);
  }
  return out;
}
