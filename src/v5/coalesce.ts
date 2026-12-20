import type { AchmageSettings } from "../settings";
import { escape, plain, type Block, type Group } from "../v2/source";
import { extractPureArrowFlow } from "./semanticIR";

/** Deterministic, lossless pre-pagination group coalescing.
 *
 * H1/H2 headings remain structural boundaries, while explicit `---` (`hardBreak`)
 * stays a strict slide break. Empty boilerplate H2+ wrappers and ultra-short
 * orphan callout/lead sections (e.g. `## Key Trigger`) coalesce cleanly into
 * their following section so slides begin with purposeful hierarchy rather than
 * 80%-empty orphan canvases. Never drops a single word of source text.
 */

function blockChars(b: Block): number {
  if (b.kind === "flow") return plain(b.html).length;
  if (b.kind === "list") return b.items.reduce((n, s) => n + plain(s).length, 0);
  if (b.kind === "table")
    return b.head.reduce((n, s) => n + plain(s).length, 0) +
      b.rows.reduce((n, r) => n + r.reduce((m, c) => m + plain(c).length, 0), 0);
  return b.text.length;
}

function isSimpleProseOrCallout(b: Block): b is Extract<Block, { kind: "flow" }> {
  if (b.kind !== "flow") return false;
  if (b.media?.length || b.clips?.length) return false;
  if (/<(?:img|video|table|pre|math)\b/i.test(b.html)) return false;
  // Obsidian callouts embed an inline <svg> icon inside .asu-callout-title; allow that!
  if (/<svg\b/i.test(b.html) && !isCalloutHtml(b.html)) return false;
  return true;
}

function isCalloutHtml(html: string): boolean {
  return /class="[^"]*\basu-callout\b/.test(html) || /^<blockquote\b/.test(html);
}

function isStandaloneQuestionOrThesis(g: Group): boolean {
  if (g.blocks.length !== 1) return false;
  const b = g.blocks[0];
  if (!isSimpleProseOrCallout(b) || isCalloutHtml(b.html)) return false;
  const text = plain(b.html);
  // Short standalone rhetorical question or dramatic closing statement without heading
  // should remain eligible for monumental v4-poster rendering.
  return !g.heading && text.length <= 90 && /[?？!！]$/.test(text);
}

function wrapLeadBlock(g: Group, b: Extract<Block, { kind: "flow" }>): Extract<Block, { kind: "flow" }> {
  const title = g.name.trim();
  const kicker = title ? '<span class="asu-lead-kicker">' + escape(title) + "</span>" : "";
  if (isCalloutHtml(b.html)) {
    // Preserve callout cleanly; attach source section heading if it isn't already the callout title
    const hasTitle = title && plain(b.html).toLowerCase().includes(title.toLowerCase());
    if (!hasTitle && kicker) {
      return {
        ...b,
        html: '<div class="asu-coalesced-lead" data-coalesced="callout">' + kicker + b.html + "</div>",
      };
    }
    return {
      ...b,
      html: '<div class="asu-coalesced-lead" data-coalesced="callout">' + b.html + "</div>",
    };
  }
  return {
    ...b,
    html: '<div class="asu-coalesced-lead" data-coalesced="note">' + kicker + b.html + "</div>",
  };
}

export function coalesceGroups(groups: Group[], s: AchmageSettings): Group[] {
  if (s.layoutEngine !== "semantic" || s.semanticSelection !== "combined" || groups.length < 2) {
    return groups;
  }

  // Pass 1: Fold empty boilerplate H2+ headings into the following group's kicker,
  // and coalesce ultra-short 1-block orphan callout/lead H2+ sections into the next group.
  const pass1: Group[] = [];
  for (let i = 0; i < groups.length; i++) {
    const g = groups[i];
    const next = groups[i + 1];
    const level = g.headingLevel ?? (g.cover ? 1 : 2);
    const nextLevel = next?.headingLevel ?? 2;

    // 1A. Empty H2+ boilerplate/metadata wrapper (no blocks, no media, not cover, no hardBreak after)
    // Also folds an empty H2 metadata kicker immediately preceding an H1 (e.g. `## 3일차 ...` -> `# 제목`).
    if (
      !g.cover &&
      level >= 2 &&
      g.blocks.length === 0 &&
      !g.headingMedia?.length &&
      !g.headingClips?.length &&
      next &&
      !next.cover &&
      !next.hardBreak &&
      nextLevel >= 1
    ) {
      const kicker = g.kicker ? g.kicker + " · " + g.name : g.name;
      next.kicker = next.kicker ? kicker + " · " + next.kicker : kicker;
      continue;
    }

    // 1B. Ultra-short 1-block orphan lead/callout H2+ section (e.g. `## Key Trigger`)
    if (
      !g.cover &&
      level >= 2 &&
      g.blocks.length === 1 &&
      !g.headingMedia?.length &&
      !g.headingClips?.length &&
      !isStandaloneQuestionOrThesis(g) &&
      isSimpleProseOrCallout(g.blocks[0]) &&
      !extractPureArrowFlow(g.blocks[0].html) &&
      blockChars(g.blocks[0]) <= 260 &&
      next &&
      !next.cover &&
      !next.hardBreak &&
      nextLevel >= level &&
      next.blocks.length >= 1 &&
      next.blocks[0].kind !== "code"
    ) {
      const isLeadTrigger =
        isCalloutHtml(g.blocks[0].html) ||
        /^(?:key\s*trigger|summary|tl;?dr|핵심|요약|질문|도입|개요|trigger|hook|메모|포인트)/i.test(
          g.name.replace(/^[^\p{L}\p{N}]+/gu, "").trim(),
        );

      if (isLeadTrigger) {
        const wrapped = wrapLeadBlock(g, g.blocks[0]);
        const merged: Group = {
          ...next,
          kicker: g.kicker ?? next.kicker,
          blocks: [wrapped, ...next.blocks],
        };
        // structure() recorded positions before the lead was prepended.
        // Keep source spans untouched and remap only the merged group's units.
        for (const [index, block] of merged.blocks.entries()) {
          for (const unit of block.semantics?.graph?.units ?? []) unit.block = index;
        }
        groups[i + 1] = merged;
        continue;
      }
    }

    pass1.push(g);
  }

  return pass1;
}
