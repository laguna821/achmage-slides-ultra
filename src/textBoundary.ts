/** Keep UTF-16 source offsets on mobile engines without regexp lookbehind.
 * All callers use non-empty tokens and a bounded left context. A failed
 * boundary can still contain the start of another valid token. */
export function* boundaryMatches(
  text: string, pattern: RegExp,
  accept: (left: string, hit: RegExpExecArray) => boolean,
) {
  const rx = new RegExp(pattern.source, pattern.global ? pattern.flags : pattern.flags + "g");
  for (let hit = rx.exec(text); hit; hit = rx.exec(text)) {
    if (!hit[0]) throw Error("Empty token");
    if (accept(text.slice(Math.max(0, hit.index - 24), hit.index), hit)) {
      yield hit;
      continue;
    }
    rx.lastIndex = hit.index + (rx.unicode && text.codePointAt(hit.index)! > 65535 ? 2 : 1);
  }
}

/** Capture the word before a divider, leaving it at the end of its clause.
 * When several branches are present only one left capture is populated. */
export function splitKeepingLeft(text: string, pattern: RegExp) {
  const rx = new RegExp(pattern.source, pattern.global ? pattern.flags : pattern.flags + "g");
  const out: string[] = [];
  let start = 0;
  for (const match of text.matchAll(rx)) {
    const left = match.slice(1).find(v => v !== undefined) ?? "";
    out.push(text.slice(start, match.index + left.length));
    start = match.index + match[0].length;
  }
  out.push(text.slice(start));
  return out;
}

export function splitCells(text: string) {
  const result: string[] = [];
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === "|" && text[i-1] !== "\\") {
      result.push(text.slice(start, i));
      start = i + 1;
    }
  }
  result.push(text.slice(start));
  return result;
}
