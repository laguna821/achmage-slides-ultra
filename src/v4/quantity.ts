import { boundaryMatches } from "../textBoundary";
/** A quantity is evidence, not display text to be normalised. Use the rank to
 * check a comparison but always send the original numeral and unit to the UI. */
const ones = [
  "",
  "한",
  "두",
  "세",
  "네",
  "다섯",
  "여섯",
  "일곱",
  "여덟",
  "아홉",
];
const tens = [
  "",
  "열",
  "스물",
  "서른",
  "마흔",
  "쉰",
  "예순",
  "일흔",
  "여든",
  "아흔",
];
const native = new Map<string, number>([
  ["스무", 20],
  ["석", 3],
  ["넉", 4],
  ["하나", 1],
  ["둘", 2],
  ["셋", 3],
  ["넷", 4],
]);
for (const [i, t] of tens.entries())
  for (const [j, u] of ones.entries()) {
    if (i + j) native.set(t + u, 10 * i + j);
  }

export function rank(word: string) {
  if (/^\d/u.test(word)) {
    const n = Number(word.replaceAll(",", ""));
    return Number.isFinite(n) && word.replace(/\D/gu, "").length <= 15
      ? n
      : undefined;
  }
  const plain = word.replace(/\s+/gu, "");
  if (native.has(plain)) return native.get(plain);
  if (plain === "영" || plain === "공") return 0;
  const scale: Record<string, number> = {
    십: 10,
    백: 100,
    천: 1000,
    만: 10000,
    억: 100000000,
  };
  let sum = 0,
    group = 0,
    digit = 0,
    small = 10000,
    big = 1e9;
  for (const char of plain) {
    const unit = scale[char];
    if (!unit) {
      if (digit) return;
      digit = "영일이삼사오육칠팔구".indexOf(char);
      if (digit <= 0) return;
    } else if (unit < 10000) {
      if (unit >= small) return;
      group += (digit || 1) * unit;
      small = unit;
      digit = 0;
    } else {
      if (unit >= big || (sum && !group && !digit)) return;
      sum += (group + digit || 1) * unit;
      big = unit;
      group = 0;
      digit = 0;
      small = 10000;
    }
  }
  return sum + group + digit;
}
const amount =
  /(\d{1,3}(?:,\d{3})+(?:\.\d+)?|\d+(?:\.\d+)?|[영공일이삼사오육칠팔구십백천만억]{1,14}|[가-힣]{1,6})\s*(%포인트|퍼센트|%|사람|팀|날|달|자|차례|시간|초|분(?!기)|권|명|개|건|회|번|대|곳|칸|장|쪽|줄|통|점|척|마리|원|달러|톤|리터|미터|밀리미터|센티미터|킬로미터|kg|km|ms|GB|MB|px|cm|mm|m|g|L)(?=$|[\s,.，。]|이|가|은|는|을|를|으|로|만|씩|였|다|와|과|중|에|보|인|의|도|입)/gu;

export interface Quantity {
  raw: string;
  rank: number;
  unit: string;
  at: number;
  end: number;
}
export function quantities(text: string): Quantity[] {
  if (text.length > 480) return [];
  const result: Quantity[] = [];
  for (const m of boundaryMatches(text, amount, left => !/\S$/.test(left))) {
    const value = rank(m[1]);
    if (value === undefined) continue;
    const end = m.index + m[0].length;
    const half =
      /^\s+반(?=$|[이가였을를은는\s,.])/u.exec(text.slice(end))?.[0] ?? "";
    result.push({
      raw: m[0] + half,
      rank: value + (half ? 0.5 : 0),
      unit: m[2],
      at: m.index,
      end: end + half.length,
    });
  }
  return result;
}
