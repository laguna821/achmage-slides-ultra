import { escape, plain, type Block } from "../v2/source";

/** Lossless Semantic IR — deterministic structural recognition without generative AI.
 *
 * Every classifier inspects explicit structural cues already present in the
 * author's Markdown (chronology, ordered stages, quantitative figures, binary
 * contrast axes, key-value definitions, pure arrow chains, code+explanation
 * pairs) and NEVER truncates, rewrites, or fabricates a single word.
 */

export interface TimelineStep {
  marker: string;
  label: string;
  bodyHtml: string;
}

export interface KpiItem {
  value: string;
  unit: string;
  numeric: number;
  label: string;
  bodyHtml: string;
  isFocus: boolean;
}

export interface LabeledEntry {
  termHtml: string;
  bodyHtml: string;
  termPlain: string;
}

export interface VersusSide {
  headingHtml: string;
  bodyHtml: string;
  accent?: boolean;
}

export type ListIR =
  | { kind: "timeline"; steps: TimelineStep[]; ordered: boolean; reason: string }
  | { kind: "kpi-strip"; items: KpiItem[]; reason: string }
  | { kind: "versus"; sides: [VersusSide, VersusSide]; reason: string }
  | { kind: "ledger"; entries: LabeledEntry[]; ordered: boolean; reason: string }
  | { kind: "bento"; items: string[]; focalIndex: number; umbrella: boolean; reason: string };

const YEAR_OR_PERIOD =
  /^(?:(?:<strong>|<b>)?\s*)((?:19|20)\d{2}(?:년대|년|[.~–-](?:19|20)?\d{2}년?)?|Q[1-4](?:\s*\d{4})?|\d{1,2}월|\d+\s*단계|Step\s*\d+|Phase\s*\d+|Stage\s*\d+|Part\s*\d+|1세대|2세대|3세대|4세대|초기|중기|후기|현재|미래|과거|기존|전환|확장|정착)(?:\s*(?:<\/strong>|<\/b>)?)?\s*(?:[:：—–\-·|]\s*|\s+)([\s\S]+)$/iu;

const EVOLUTION_MARKERS =
  /^(?:기존|전통|초기|1단계|1세대|이전|과거|생성형?|생성\s*AI|AI\s*에이전트|에이전트\s*AI|자율|차세대|미래|현재|Before|After|Now|Next|Legacy|Modern)/iu;

const CONTRAST_PAIR =
  /(?:vs\.?|대비|차이|반면|기존|신규|이전|이후|장점|단점|한계|강점|문제|해결|원인|결과|과거|현재|Before|After|Pros|Cons|Old|New|As-?Is|To-?Be)/iu;

const KPI_NUM =
  /(?:[₩$€¥]\s*)?([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%p|%|배|×|x|억\s*원|만\s*원|백만\s*원|원|만\s*명|명|건|개|회|편|장|쪽|초|ms|s|분|시간|일|주|개월|년|점|KB|MB|GB|TB|달러|톤|kg|km|kWh)?/u;

const UNCERTAIN_TAIL = /(?:[?？]|까|미정|가능성|가설)[.。\s]*$/u;

const CONCLUDING_CUE =
  /(?:결국|핵심|반드시|중요|필수|목표|원칙|결론|전환|결정적|최종|따라서|therefore|key|critical|core|must)/iu;

/** Extract bold-lead or colon-delimited label/body without losing inline HTML. */
export function splitLabeledHtml(html: string): LabeledEntry | undefined {
  // Case 1: Leading <strong>Label</strong> followed by optional separator and body
  const strongLead =
    /^\s*<strong>([^<]{1,42})<\/strong>\s*(?:[:：—–\-·]\s*|\s+)([\s\S]+)$/u.exec(html);
  if (strongLead) {
    const termPlain = plain(strongLead[1]).replace(/[:：—–-]+$/, "").trim();
    const bodyHtml = strongLead[2].trim();
    if (termPlain.length >= 1 && termPlain.length <= 36 && plain(bodyHtml).length >= 2) {
      return { termHtml: strongLead[1].replace(/[:：—–-]+$/, "").trim(), bodyHtml, termPlain };
    }
  }
  // Case 2: Plain colon or em-dash separator at top level (no unclosed tags before separator)
  const sep = /^\s*([^<>:：—–]{2,32}?)\s*(?:[:：]|—|–|\s-\s)\s*([\s\S]+)$/u.exec(html);
  if (sep) {
    const termPlain = plain(sep[1]).trim();
    const bodyHtml = sep[2].trim();
    if (termPlain.length >= 2 && termPlain.length <= 32 && plain(bodyHtml).length >= 4) {
      return { termHtml: sep[1].trim(), bodyHtml, termPlain };
    }
  }
  return undefined;
}

/** Detect chronological / staged progression across list items. */
export function detectTimelineList(items: string[], ordered: boolean): TimelineStep[] | undefined {
  if (items.length < 2 || items.length > 6) return undefined;
  const plainItems = items.map(plain);
  if (plainItems.some((s) => s.length > 220)) return undefined;

  // Pattern A: Explicit year / period / stage prefix on >= 75% of items
  const matched = items.map((html) => YEAR_OR_PERIOD.exec(html));
  const hitCount = matched.filter(Boolean).length;
  if (hitCount >= Math.max(2, Math.ceil(items.length * 0.75))) {
    return items.map((html, idx) => {
      const m = matched[idx];
      if (m) {
        const marker = plain(m[1]).trim();
        const rest = m[2].trim();
        const split = splitLabeledHtml(rest);
        return {
          marker,
          label: split ? split.termPlain : "",
          bodyHtml: split ? split.bodyHtml : rest,
        };
      }
      return {
        marker: String(idx + 1).padStart(2, "0"),
        label: "",
        bodyHtml: html,
      };
    });
  }

  // Pattern B: Evolution sequence (e.g. 기존 AI → 생성 AI → AI 에이전트 → 에이전트 AI)
  const labeled = items.map(splitLabeledHtml);
  if (
    items.length >= 3 &&
    items.length <= 5 &&
    labeled.every(Boolean) &&
    labeled.filter((l) => EVOLUTION_MARKERS.test(l!.termPlain)).length >= 2
  ) {
    return labeled.map((l, idx) => ({
      marker: String(idx + 1).padStart(2, "0"),
      label: l!.termPlain,
      bodyHtml: l!.bodyHtml,
    }));
  }

  // Pattern C: Ordered list (`1. 2. 3.`) with concise actionable steps (3..5 items)
  if (ordered && items.length >= 3 && items.length <= 5 && plainItems.every((s) => s.length <= 165)) {
    return items.map((html, idx) => {
      const split = splitLabeledHtml(html);
      return {
        marker: String(idx + 1).padStart(2, "0"),
        label: split ? split.termPlain : "",
        bodyHtml: split ? split.bodyHtml : html,
      };
    });
  }

  return undefined;
}

/** Detect a quantitative KPI list (2..4 items where >=75% carry a clear metric). */
export function detectKpiList(items: string[]): KpiItem[] | undefined {
  if (items.length < 2 || items.length > 4) return undefined;
  const plainItems = items.map(plain);
  if (plainItems.some((s) => s.length > 140)) return undefined;

  const parsed = items.map((html, idx) => {
    const text = plainItems[idx];
    // Skip dates/years as KPI values (e.g. "2024년 출시")
    const strippedDate = text.replace(/\b(?:19|20)\d{2}년?/g, "");
    const m = KPI_NUM.exec(strippedDate);
    if (!m) return undefined;
    const rawNum = m[1];
    const num = Number(rawNum.replaceAll(",", ""));
    const unit = (m[2] ?? "").trim();
    // Require a unit OR prominent currency/percent OR substantial integer/decimal to avoid item ordinals ("1", "2")
    const hasCurrency = /^[₩$€¥]/.test(m[0]);
    if (!unit && !hasCurrency && (num <= 10 || Number.isNaN(num))) return undefined;
    const split = splitLabeledHtml(html);
    return {
      value: (hasCurrency ? m[0][0] : "") + rawNum,
      unit,
      numeric: num,
      label: split ? split.termPlain : "",
      bodyHtml: html,
    };
  });

  const validCount = parsed.filter(Boolean).length;
  if (validCount < Math.max(2, Math.ceil(items.length * 0.75))) return undefined;
  // Require all items to have a valid metric for a clean KPI strip (zero awkward blank KPI cells)
  if (validCount !== items.length) return undefined;

  const list = parsed as NonNullable<(typeof parsed)[number]>[];
  // Highlight single highest absolute magnitude metric (ZTD single-highlight rule)
  let focusIdx = 0;
  let maxMag = -Infinity;
  list.forEach((it, i) => {
    const mag = Math.abs(it.numeric);
    if (mag > maxMag) {
      maxMag = mag;
      focusIdx = i;
    }
  });
  return list.map((it, i) => ({ ...it, isFocus: i === focusIdx }));
}

/** Detect binary contrast / versus pairs from 2-item lists. */
export function detectVersusList(items: string[], headingName: string): [VersusSide, VersusSide] | undefined {
  if (items.length !== 2) return undefined;
  const aPlain = plain(items[0]);
  const bPlain = plain(items[1]);
  if (aPlain.length < 10 || bPlain.length < 10 || Math.max(aPlain.length, bPlain.length) > 360) {
    return undefined;
  }
  const splitA = splitLabeledHtml(items[0]);
  const splitB = splitLabeledHtml(items[1]);
  const hasCue =
    CONTRAST_PAIR.test(headingName) ||
    CONTRAST_PAIR.test(aPlain) ||
    CONTRAST_PAIR.test(bPlain) ||
    (!!splitA && !!splitB);
  if (!hasCue) return undefined;

  return [
    {
      headingHtml: splitA ? splitA.termHtml : "01",
      bodyHtml: splitA ? splitA.bodyHtml : items[0],
      accent: false,
    },
    {
      headingHtml: splitB ? splitB.termHtml : "02",
      bodyHtml: splitB ? splitB.bodyHtml : items[1],
      accent: true,
    },
  ];
}

/** Main deterministic list classifier — selects the strongest non-generic archetype. */
export function classifyListIR(
  items: string[],
  ordered: boolean,
  headingName: string,
  avoidArchetypes: readonly string[] = [],
): ListIR | undefined {
  if (items.length < 2 || items.length > 7) return undefined;
  const avoid = new Set(avoidArchetypes);

  // 1. Quantitative KPI strip (highest visual signal for metrics)
  if (!avoid.has("kpi-strip")) {
    const kpis = detectKpiList(items);
    if (kpis) return { kind: "kpi-strip", items: kpis, reason: "수치 지표 스트립 · 단일 강조" };
  }

  // 2. Chronological / Evolution / Ordered Stepper Spine
  if (!avoid.has("timeline")) {
    const steps = detectTimelineList(items, ordered);
    if (steps) {
      return {
        kind: "timeline",
        steps,
        ordered,
        reason: ordered ? "순서 단계 스파인" : "시간·발전 단계 스파인",
      };
    }
  }

  // 3. Binary Contrast / Versus Split (2 items)
  if (items.length === 2 && !avoid.has("versus")) {
    const sides = detectVersusList(items, headingName);
    if (sides) return { kind: "versus", sides, reason: "이항 대비 축" };
  }

  // 4. Labeled Key-Value Editorial Hairline Ledger (3..7 labeled items, or longer explanations)
  const labeled = items.map(splitLabeledHtml);
  const allLabeled = labeled.every(Boolean);
  const avgLen = items.reduce((n, s) => n + plain(s).length, 0) / items.length;
  if (allLabeled && items.length >= 3 && items.length <= 7 && (avgLen > 42 || items.length >= 5 || avoid.has("bento"))) {
    return {
      kind: "ledger",
      entries: labeled as LabeledEntry[],
      ordered,
      reason: "항목-설명 헤어라인 레저",
    };
  }

  // 5. Asymmetric Focal Bento (3..5 concise statements — e.g. Three Principles)
  if (items.length >= 3 && items.length <= 5 && avgLen <= 115 && !avoid.has("bento")) {
    const lengths = items.map((s) => plain(s).length);
    const mean = lengths.reduce((a, b) => a + b, 0) / lengths.length;
    const umbrella = items.length === 3 && lengths[0] > mean * 1.42 && lengths[0] > 48;
    const hasUncertain = items.some((s) => UNCERTAIN_TAIL.test(plain(s)));

    // Choose a meaningful deterministic focal anchor (never arbitrary!)
    let focalIndex = -1;
    if (!hasUncertain && !ordered) {
      const cueIdx = items.findIndex((s) => CONCLUDING_CUE.test(plain(s)));
      if (cueIdx >= 0) focalIndex = cueIdx;
      else if (umbrella) focalIndex = items.length - 1;
      else {
        // Highlight the richest/most substantial statement
        focalIndex = lengths.indexOf(Math.max(...lengths));
      }
    }
    return {
      kind: "bento",
      items,
      focalIndex,
      umbrella,
      reason: umbrella ? "비대칭 1+2 벤토" : "비대칭 포컬 벤토",
    };
  }

  // 6. Fallback labeled ledger for 3..6 items even if avoided bento
  if (allLabeled && items.length >= 3 && items.length <= 6) {
    return {
      kind: "ledger",
      entries: labeled as LabeledEntry[],
      ordered,
      reason: "헤어라인 구조 목록",
    };
  }

  return undefined;
}

/** Detect pure lossless arrow chain (`A → B → C → D`) suitable for Pele SVG flowchart
 *  WITHOUT truncating prose sentences (eliminates the 5.1.0 `첫째 -->` hallucination). */
export function extractPureArrowFlow(rawHtml: string): string[] | undefined {
  if (/<(?:ul|ol|table|pre|blockquote|img|svg)\b/i.test(rawHtml)) return undefined;
  const text = plain(rawHtml).trim();
  if (!text || text.length > 180) return undefined;
  // Must not be multi-sentence prose narrative
  if (/[.。!?？!]\s+\S/u.test(text)) return undefined;
  // Optional short label prefix before colon (e.g. "흐름: A → B → C")
  const body = text.replace(/^[^→⇒➜⟶]{1,20}[:：]\s*/u, "");
  const parts = body
    .split(/\s*(?:→|⇒|->|➜|⟶)\s*/u)
    .map((s) => s.trim().replace(/[.。]$/, ""))
    .filter(Boolean);
  if (parts.length < 3 || parts.length > 7) return undefined;
  // Every node must be concise (<= 26 chars) and free of sentence-ending verbs that imply truncation
  if (parts.some((p) => p.length > 26 || p.length < 1)) return undefined;
  return parts;
}

/** Detect chronological multi-paragraph prose run (3..5 paragraphs opening with years/stages). */
export function detectChronologicalProse(blocks: Block[], start: number): { end: number; steps: TimelineStep[] } | undefined {
  const steps: TimelineStep[] = [];
  let i = start;
  while (i < blocks.length && steps.length < 5) {
    const b = blocks[i];
    if (b.kind !== "flow" || !/^<p\b/i.test(b.html) || /<(?:img|svg|table|pre)\b/i.test(b.html)) break;
    const text = plain(b.html);
    if (text.length > 240) break;
    const inner = b.html.replace(/^<p\b[^>]*>([\s\S]*)<\/p>$/i, "$1").trim();
    const m = YEAR_OR_PERIOD.exec(inner);
    if (!m) break;
    const marker = plain(m[1]).trim();
    const rest = m[2].trim();
    const split = splitLabeledHtml(rest);
    steps.push({
      marker,
      label: split ? split.termPlain : "",
      bodyHtml: split ? split.bodyHtml : rest,
    });
    i++;
  }
  if (steps.length >= 3) return { end: i, steps };
  return undefined;
}

/** Detect 2-column subheading contrast pair (`<h3>A</h3> + body + <h3>B</h3> + body`). */
export function detectSubheadVersus(
  blocks: Block[],
  start: number,
): { end: number; sides: [VersusSide, VersusSide] } | undefined {
  if (start + 3 >= blocks.length) return undefined;
  const h1 = blocks[start],
    b1 = blocks[start + 1],
    h2 = blocks[start + 2],
    b2 = blocks[start + 3];
  if (
    h1.kind !== "flow" ||
    h2.kind !== "flow" ||
    !/^<h[3-6]\b/i.test(h1.html) ||
    !/^<h[3-6]\b/i.test(h2.html)
  ) {
    return undefined;
  }
  // Ensure there isn't a 3rd sibling subhead right after (that belongs to parallelNotes/3-up)
  if (blocks[start + 4]?.kind === "flow" && /^<h[3-6]\b/i.test((blocks[start + 4] as Extract<Block, { kind: "flow" }>).html)) {
    return undefined;
  }
  const renderBody = (b: Block): string | undefined => {
    if (b.kind === "flow" && !/<(?:table|pre|img|svg)\b/i.test(b.html) && plain(b.html).length <= 380) {
      return b.html;
    }
    if (b.kind === "list" && !b.branches && b.items.length <= 5) {
      const tag = b.start !== null ? "ol" : "ul";
      return "<" + tag + ">" + b.items.map((x) => "<li>" + x + "</li>").join("") + "</" + tag + ">";
    }
    return undefined;
  };
  const body1 = renderBody(b1);
  const body2 = renderBody(b2);
  if (!body1 || !body2) return undefined;

  const stripH = (h: string) => h.replace(/^<h[3-6]\b[^>]*>([\s\S]*)<\/h[3-6]>$/i, "$1").trim();
  return {
    end: start + 4,
    sides: [
      { headingHtml: stripH(h1.html), bodyHtml: body1, accent: false },
      { headingHtml: stripH(h2.html), bodyHtml: body2, accent: true },
    ],
  };
}

export interface SubheadCard {
  marker: string;
  titleHtml: string;
  bodyHtml: string;
  end: number;
  chars: number;
}

export interface CodeSnippet {
  lang: string;
  text: string;
}

function isCompactCode(b: Block | undefined): b is Extract<Block, { kind: "code" }> {
  if (!b || b.kind !== "code") return false;
  if (b.lang === "mermaid" || b.lang === "pele") return false;
  const trimmed = b.text.trim();
  if (!trimmed || trimmed.length > 280) return false;
  return trimmed.split(/\r?\n/).length <= 6;
}

function isShortPlainNote(b: Block | undefined, maxChars = 280): b is Extract<Block, { kind: "flow" }> {
  if (!b || b.kind !== "flow") return false;
  if (b.media?.length || b.clips?.length) return false;
  if (/^<h[1-6]\b/i.test(b.html)) return false;
  if (/<(?:table|pre|img|video|svg|blockquote)\b/i.test(b.html)) return false;
  if (/class="[^"]*\basu-callout\b/.test(b.html)) return false;
  const len = plain(b.html).length;
  return len > 0 && len <= maxChars;
}

/** Detect 2..6 consecutive compact non-diagram code/prompt blocks (with optional
 *  leading intro and/or single closing note) so prompt/command examples pack into
 *  ONE high-density structured gallery slide instead of N nearly-empty code slides. */
export function detectCodeSeries(
  blocks: Block[],
  start: number,
): { end: number; introHtml?: string; snippets: CodeSnippet[]; noteHtml?: string } | undefined {
  let i = start;
  let introHtml: string | undefined;

  if (isShortPlainNote(blocks[i], 240) && isCompactCode(blocks[i + 1]) && isCompactCode(blocks[i + 2])) {
    introHtml = (blocks[i] as Extract<Block, { kind: "flow" }>).html;
    i++;
  }

  const snippets: CodeSnippet[] = [];
  while (i < blocks.length && snippets.length < 6) {
    const b = blocks[i];
    if (!isCompactCode(b)) break;
    snippets.push({ lang: b.lang, text: b.text.trim() });
    i++;
  }
  if (snippets.length < 2) return undefined;

  let noteHtml: string | undefined;
  const tail = blocks[i];
  const afterTail = blocks[i + 1];
  if (
    isShortPlainNote(tail, 280) &&
    (!afterTail ||
      afterTail.kind !== "flow" ||
      /^<h[1-6]\b/i.test(afterTail.html))
  ) {
    noteHtml = tail.html;
    i++;
  }

  return { end: i, introHtml, snippets, noteHtml };
}

/** Choose balanced high-density grid slice sizes that avoid 1-card orphan tails. */
export function chooseGridCounts(totalRemaining: number, compact: boolean): number[] {
  const maxPerSlide = compact ? 6 : 4;
  if (totalRemaining <= maxPerSlide) {
    if (totalRemaining === 5) return [5, 3, 2];
    return [totalRemaining, 4, 3, 2].filter((n, idx, arr) => n <= totalRemaining && n >= 2 && arr.indexOf(n) === idx);
  }
  const preferred = compact ? [6, 4, 3, 2] : [4, 3, 2];
  // Avoid leaving a 1-card orphan remainder whenever a balanced divisor exists
  const balanced = preferred.filter((n) => n < totalRemaining && totalRemaining - n !== 1);
  const rest = preferred.filter((n) => n <= totalRemaining && !balanced.includes(n));
  return [...balanced, ...rest];
}

/** Detect consecutive H3..H6 sibling sub-sections (each owning 1..3 short blocks,
 *  including compact non-diagram code/prompt snippets) with an optional opening
 *  intro paragraph, so multi-case logs & structured sets pack into high-density
 *  balanced grids (2..6 cards per slide) instead of 1-per-slide empty stack dumps. */
export function detectSubheadSeries(
  blocks: Block[],
  start: number,
): { introHtml?: string; cards: SubheadCard[]; sequential: boolean } | undefined {
  let i = start;
  let introHtml: string | undefined;

  if (
    isShortPlainNote(blocks[i], 260) &&
    blocks[i + 1]?.kind === "flow" &&
    /^<h[3-6]\b/i.test((blocks[i + 1] as Extract<Block, { kind: "flow" }>).html)
  ) {
    introHtml = (blocks[i] as Extract<Block, { kind: "flow" }>).html;
    i++;
  }

  const cards: SubheadCard[] = [];
  let numberedHits = 0;

  while (i < blocks.length && cards.length < 24) {
    const h = blocks[i];
    if (h.kind !== "flow" || !/^<h[3-6]\b/i.test(h.html)) break;
    const rawHead = h.html.replace(/^<h[3-6]\b[^>]*>([\s\S]*)<\/h[3-6]>$/i, "$1").trim();
    const headPlain = plain(rawHead);

    // Collect 1..3 body blocks until next subheading or boundary
    let j = i + 1;
    const parts: string[] = [];
    let bodyChars = 0;
    let valid = true;
    while (j < blocks.length && parts.length < 3) {
      const nb = blocks[j];
      if (nb.kind === "flow" && /^<h[1-6]\b/i.test(nb.html)) break;
      if (nb.kind === "table") { valid = false; break; }
      if (nb.kind === "code") {
        if (!isCompactCode(nb) || nb.text.trim().length > 220) { valid = false; break; }
        const len = nb.text.trim().length;
        if (bodyChars + len > 340) { valid = false; break; }
        parts.push('<pre class="asu-case-code"><code>' + escape(nb.text.trim()) + "</code></pre>");
        bodyChars += len;
      } else if (nb.kind === "flow") {
        if (/<(?:img|video|table|pre)\b/i.test(nb.html)) { valid = false; break; }
        const len = plain(nb.html).length;
        if (bodyChars + len > 340) { valid = false; break; }
        parts.push(nb.html);
        bodyChars += len;
      } else if (nb.kind === "list") {
        if (nb.branches || nb.items.length > 5) { valid = false; break; }
        const len = nb.items.reduce((n, x) => n + plain(x).length, 0);
        if (bodyChars + len > 340) { valid = false; break; }
        const tag = nb.start !== null ? "ol" : "ul";
        parts.push("<" + tag + ">" + nb.items.map((x) => "<li>" + x + "</li>").join("") + "</" + tag + ">");
        bodyChars += len;
      }
      j++;
    }
    if (!valid || !parts.length) break;
    // If more blocks remain under this subheading beyond 3, don't truncate it!
    if (j < blocks.length && !(blocks[j].kind === "flow" && /^<h[1-6]\b/i.test((blocks[j] as Extract<Block, { kind: "flow" }>).html))) {
      break;
    }

    const numMatch = /^(\d{1,2})\s*[.)]\s*([\s\S]+)$/.exec(headPlain);
    if (numMatch) numberedHits++;
    cards.push({
      marker: numMatch ? numMatch[1].padStart(2, "0") : String(cards.length + 1).padStart(2, "0"),
      titleHtml: numMatch ? rawHead.replace(/^\d{1,2}\s*[.)]\s*/, "") : rawHead,
      bodyHtml: parts.join(""),
      end: j,
      chars: headPlain.length + bodyChars,
    });
    i = j;
  }

  if (cards.length < 2) return undefined;
  return { introHtml, cards, sequential: numberedHits >= Math.ceil(cards.length * 0.75) };
}
