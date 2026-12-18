import { escape } from "../v2/source";
import type { CodeSnippet, KpiItem, LabeledEntry, ListIR, SubheadCard, TimelineStep, VersusSide } from "./semanticIR";

/** Unified Design Lab v3 + ATS v2 + Google Design ("Energy") Archetypes.
 *
 * Every component emits unified `data-archetype` and `data-role` attributes so
 * ALL 6 themes (`signature`, `hallym`, `spectrum`, `bloom`, `mono`, `oxide`),
 * Energy reactive hover/morph physics, Canvas entrance choreography (`motion.ts`),
 * and mobile `@media`/`#stage.reading` reflow work seamlessly with zero dead boxes.
 */

export function renderTimeline(steps: TimelineStep[], ordered: boolean): string {
  const vertical = steps.length >= 5;
  const cols = vertical ? 1 : steps.length;
  return (
    '<div class="asu-arch asu-timeline' +
    (vertical ? " is-vertical" : "") +
    '" data-archetype="timeline" style="--cols:' +
    cols +
    '" role="list">' +
    steps
      .map(
        (step, i) =>
          '<article class="asu-step" role="listitem" tabindex="0" data-role="step" data-index="' +
          escape(step.marker) +
          '">' +
          '<div class="asu-step-head">' +
          '<span class="asu-step-badge' +
          (i === steps.length - 1 ? " is-final" : "") +
          '">' +
          escape(step.marker) +
          "</span>" +
          '<span class="asu-step-rail" aria-hidden="true"></span>' +
          "</div>" +
          '<div class="asu-step-copy">' +
          (step.label ? '<h3 class="asu-step-title">' + escape(step.label) + "</h3>" : "") +
          '<div class="asu-step-body">' +
          step.bodyHtml +
          "</div>" +
          "</div>" +
          "</article>",
      )
      .join("") +
    "</div>"
  );
}

export function renderKpiStrip(items: KpiItem[]): string {
  return (
    '<div class="asu-arch asu-kpi-strip" data-archetype="kpi-strip" style="--cols:' +
    items.length +
    '" role="list">' +
    items
      .map(
        (it, i) =>
          '<article class="asu-kpi' +
          (it.isFocus ? " is-focus" : "") +
          '" role="listitem" tabindex="0" data-role="metric" data-index="' +
          String(i + 1).padStart(2, "0") +
          '">' +
          '<div class="asu-kpi-num"><span class="asu-kpi-val">' +
          escape(it.value) +
          "</span>" +
          (it.unit ? '<span class="asu-kpi-unit">' + escape(it.unit) + "</span>" : "") +
          "</div>" +
          '<div class="asu-kpi-copy">' +
          it.bodyHtml +
          "</div>" +
          "</article>",
      )
      .join("") +
    "</div>"
  );
}

export function renderVersus(sides: [VersusSide, VersusSide]): string {
  return (
    '<div class="asu-arch asu-versus" data-archetype="versus" role="list">' +
    sides
      .map(
        (side, i) =>
          '<article class="asu-versus-col' +
          (side.accent ? " is-accent" : "") +
          '" role="listitem" tabindex="0" data-role="panel" data-index="' +
          String(i + 1).padStart(2, "0") +
          '">' +
          '<header class="asu-versus-head">' +
          '<span class="asu-versus-idx">' +
          String(i + 1).padStart(2, "0") +
          "</span>" +
          '<span class="asu-versus-title">' +
          side.headingHtml +
          "</span>" +
          "</header>" +
          '<div class="asu-versus-body">' +
          side.bodyHtml +
          "</div>" +
          "</article>",
      )
      .join("") +
    "</div>"
  );
}

export function renderLedger(entries: LabeledEntry[], ordered: boolean): string {
  return (
    '<div class="asu-arch asu-ledger" data-archetype="ledger" role="list">' +
    entries
      .map(
        (e, i) =>
          '<div class="asu-ledger-row" role="listitem" tabindex="0" data-role="row" data-index="' +
          String(i + 1).padStart(2, "0") +
          '">' +
          '<span class="asu-ledger-idx">' +
          (ordered ? String(i + 1).padStart(2, "0") : String(i + 1).padStart(2, "0")) +
          "</span>" +
          '<div class="asu-ledger-term">' +
          e.termHtml +
          "</div>" +
          '<div class="asu-ledger-desc">' +
          e.bodyHtml +
          "</div>" +
          "</div>",
      )
      .join("") +
    "</div>"
  );
}

export function renderBento(items: string[], focalIndex: number, umbrella: boolean): string {
  const n = items.length;
  // For 3 balanced items (e.g. Three Principles), use a crisp 5fr:7fr asymmetric
  // editorial bento (left tall inverted focal pillar + right 2 stacked cards)
  // so there is ZERO half-empty full-width box and instant focal hierarchy!
  const layout =
    n === 3
      ? umbrella
        ? "bento-umbrella"
        : focalIndex === 2
          ? "bento-pillar focus-right"
          : "bento-pillar"
      : n === 4
        ? "bento-quad"
        : "bento-five";

  return (
    '<div class="asu-arch asu-bento ' +
    layout +
    '" data-archetype="bento" role="list">' +
    items
      .map((item, i) => {
        const isKey = i === focalIndex;
        const idx = String(i + 1).padStart(2, "0");
        return (
          '<article class="asu-bento-card' +
          (isKey ? " is-key" : "") +
          (i === 0 ? " is-first" : "") +
          '" role="listitem" tabindex="0" data-role="card" data-index="' +
          idx +
          '">' +
          '<span class="asu-bento-idx">' +
          idx +
          "</span>" +
          '<div class="asu-bento-copy">' +
          item +
          "</div>" +
          "</article>"
        );
      })
      .join("") +
    "</div>"
  );
}

export function renderListArchetype(ir: ListIR): string {
  switch (ir.kind) {
    case "timeline":
      return renderTimeline(ir.steps, ir.ordered);
    case "kpi-strip":
      return renderKpiStrip(ir.items);
    case "versus":
      return renderVersus(ir.sides);
    case "ledger":
      return renderLedger(ir.entries, ir.ordered);
    case "bento":
      return renderBento(ir.items, ir.focalIndex, ir.umbrella);
  }
}

export function renderCalloutSplit(calloutHtml: string, bodyHtml: string, ribbon = false): string {
  return (
    '<div class="asu-arch asu-callout-layout' +
    (ribbon ? " is-ribbon" : " is-split") +
    '" data-archetype="callout-split">' +
    '<aside class="asu-callout-anchor" tabindex="0" data-role="quote">' +
    calloutHtml +
    "</aside>" +
    '<div class="asu-callout-main" data-role="panel">' +
    bodyHtml +
    "</div>" +
    "</div>"
  );
}

export function renderCaseGrid(cards: SubheadCard[], sequential: boolean, introHtml?: string): string {
  const cols = cards.length === 4 ? 2 : cards.length >= 5 ? 2 : cards.length;
  const dense = cards.length >= 5;
  return (
    '<div class="asu-arch asu-case-wrap" data-archetype="case-grid">' +
    (introHtml ? '<div class="asu-case-intro" data-role="quote">' + introHtml + "</div>" : "") +
    '<div class="asu-case-grid' +
    (cards.length === 4 ? " is-quad" : "") +
    (dense ? " is-dense" : "") +
    '" style="--cols:' +
    cols +
    '" role="list">' +
    cards
      .map(
        (c, i) =>
          '<article class="asu-case-card' +
          (sequential && i === cards.length - 1 ? " is-final" : "") +
          '" role="listitem" tabindex="0" data-role="card" data-index="' +
          escape(c.marker) +
          '">' +
          '<header class="asu-case-head">' +
          '<span class="asu-case-idx">' +
          escape(c.marker) +
          "</span>" +
          '<h3 class="asu-case-title">' +
          c.titleHtml +
          "</h3>" +
          "</header>" +
          '<div class="asu-case-body">' +
          c.bodyHtml +
          "</div>" +
          "</article>",
      )
      .join("") +
    "</div>" +
    "</div>"
  );
}

export function renderCodeSplit(explainHtml: string, codeText: string, lang: string, noteHtml?: string): string {
  const badge = lang ? '<span class="gd-chip is-cat">' + escape(lang.toUpperCase()) + "</span>" : "";
  return (
    '<div class="asu-arch asu-code-split" data-archetype="code-split">' +
    '<div class="asu-code-copy" tabindex="0" data-role="panel">' +
    badge +
    '<div class="asu-code-prose">' +
    explainHtml +
    "</div>" +
    (noteHtml ? '<div class="asu-code-note">' + noteHtml + "</div>" : "") +
    "</div>" +
    '<div class="asu-code-frame" data-role="code">' +
    "<pre><code>" +
    escape(codeText) +
    "</code></pre>" +
    "</div>" +
    "</div>"
  );
}

export function renderCodeGallery(snippets: CodeSnippet[], introHtml?: string, noteHtml?: string): string {
  const cols = snippets.length >= 4 ? 2 : snippets.length === 3 ? 1 : 2;
  return (
    '<div class="asu-arch asu-code-gallery" data-archetype="code-gallery">' +
    (introHtml ? '<div class="asu-gallery-intro" data-role="panel">' + introHtml + "</div>" : "") +
    '<div class="asu-code-grid" style="--cols:' +
    cols +
    '" role="list">' +
    snippets
      .map((s, i) => {
        const idx = String(i + 1).padStart(2, "0");
        const chip = s.lang && s.lang !== "text" ? '<span class="gd-chip is-tag">' + escape(s.lang.toUpperCase()) + "</span>" : "";
        return (
          '<article class="asu-code-card" role="listitem" tabindex="0" data-role="card" data-index="' +
          idx +
          '">' +
          '<header class="asu-code-card-head"><span class="asu-case-idx">' +
          idx +
          "</span>" +
          chip +
          "</header>" +
          '<pre class="asu-code-card-pre"><code>' +
          escape(s.text) +
          "</code></pre>" +
          "</article>"
        );
      })
      .join("") +
    "</div>" +
    (noteHtml ? '<aside class="asu-gallery-note" data-role="quote">' + noteHtml + "</aside>" : "") +
    "</div>"
  );
}

export const archetypeCss = `
/* ========== Unified Design Lab v3 + ATS v2 + Energy Archetypes ========== */
.sheet .asu-arch{width:100%;min-width:0;word-break:keep-all;overflow-wrap:break-word;font-variant-numeric:tabular-nums}
.sheet .asu-arch *{min-width:0}

/* Coalesced lead kicker inside merged sections */
.sheet .asu-coalesced-lead{display:flex;flex-direction:column;gap:8px;min-width:0}
.sheet .asu-lead-kicker{display:inline-flex;align-items:center;gap:8px;font-size:.72em;font-weight:780;letter-spacing:.04em;text-transform:uppercase;color:var(--accent)}
.sheet .asu-lead-kicker:before{content:"";width:18px;height:3px;background:var(--accent);border-radius:2px}

/* Live design.google dual-shape chip */
.sheet .gd-chip{display:inline-flex;align-items:center;gap:6px;width:fit-content;padding:5px 14px;font-size:.62em;font-weight:780;letter-spacing:.04em;color:var(--key);border:2px solid var(--border-strong);border-radius:var(--radius-chip-cat,8px);background:transparent;transition:background-color 250ms cubic-bezier(0,.4,.2,1),color 250ms cubic-bezier(0,.4,.2,1),border-color 250ms cubic-bezier(0,.4,.2,1)}
.sheet .gd-chip.is-tag{border-radius:var(--radius-chip-tag,999px)}

/* 1. Timeline / Process Spine */
.sheet .asu-timeline{display:grid;grid-template-columns:repeat(var(--cols,3),minmax(0,1fr));gap:26px;align-items:stretch}
.sheet .asu-timeline.is-vertical{grid-template-columns:1fr;gap:14px}
.sheet .asu-step{position:relative;display:flex;flex-direction:column;gap:16px;padding:24px 26px 26px;background:color-mix(in srgb,var(--card) 92%,transparent);border:1px solid var(--border);border-top:4px solid var(--key);border-radius:var(--radius-outer,16px);transition:transform 220ms cubic-bezier(0,0,.2,1),box-shadow 220ms ease,border-color 200ms ease,border-radius 165ms cubic-bezier(0,0,.2,1)}
.sheet .asu-step:last-child{border-top-color:var(--accent)}
.sheet .asu-timeline.is-vertical .asu-step{flex-direction:row;align-items:center;gap:22px;padding:16px 24px;border-top:1px solid var(--border);border-left:5px solid var(--accent)}
.sheet .asu-step-head{display:flex;align-items:center;gap:14px}
.sheet .asu-timeline.is-vertical .asu-step-head{flex:none}
.sheet .asu-step-badge{display:inline-flex;align-items:center;justify-content:center;min-width:52px;height:42px;padding:0 14px;font-size:.82em;font-weight:820;letter-spacing:-.02em;color:var(--key-ink,var(--paper));background:var(--key);border-radius:var(--radius-inner,8px);transition:border-radius 165ms cubic-bezier(0,0,.2,1),transform 165ms cubic-bezier(0,0,.2,1),background-color 165ms ease}
.sheet .asu-step-badge.is-final{background:var(--accent);color:var(--accent-ink,var(--paper))}
.sheet .asu-step-rail{flex:1;height:3px;background:linear-gradient(90deg,var(--accent),var(--border));border-radius:2px}
.sheet .asu-timeline.is-vertical .asu-step-rail,.sheet .asu-step:last-child .asu-step-rail{opacity:.35}
.sheet .asu-step-copy{display:flex;flex-direction:column;gap:8px;flex:1}
.sheet .asu-step-title{margin:0;font-size:1.18em;font-weight:800;line-height:1.24;letter-spacing:-.028em;color:var(--key)}
.sheet .asu-step-body{font-size:1.02em;line-height:1.48;color:var(--ink)}

/* 2. Rule-Joined KPI Strip (ATS v2 zero floating boxes, ZTD single-highlight) */
.sheet .asu-kpi-strip{display:grid;grid-template-columns:repeat(var(--cols,3),minmax(0,1fr));min-height:340px;border:1.5px solid var(--border-strong);border-top:5px solid var(--key);border-radius:var(--radius-outer,16px);overflow:hidden;background:color-mix(in srgb,var(--card) 94%,transparent)}
.sheet .asu-kpi{position:relative;display:flex;flex-direction:column;justify-content:center;gap:22px;padding:40px 36px;border-right:1px solid var(--border);transition:background-color 200ms ease,box-shadow 200ms ease}
.sheet .asu-kpi:last-child{border-right:0}
.sheet .asu-kpi.is-focus{background:var(--key);color:var(--key-ink,var(--paper))}
.sheet .asu-kpi-num{display:flex;align-items:baseline;gap:6px;line-height:1;letter-spacing:-.045em}
.sheet .asu-kpi-val{font-size:2.35em;font-weight:860;color:var(--key)}
.sheet .asu-kpi-unit{font-size:1.08em;font-weight:740;color:var(--accent)}
.sheet .asu-kpi.is-focus .asu-kpi-val{color:var(--key-ink,var(--paper))}
.sheet .asu-kpi.is-focus .asu-kpi-unit{color:var(--flare,var(--accent))}
.sheet .asu-kpi-copy{font-size:1.04em;line-height:1.44;color:var(--ink)}
.sheet .asu-kpi.is-focus .asu-kpi-copy,.sheet .asu-kpi.is-focus .asu-kpi-copy :is(strong,b,a){color:var(--key-ink,var(--paper))}

/* 3. Binary Contrast / Versus Split */
.sheet .asu-versus{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:32px;align-items:stretch}
.sheet .asu-versus-col{position:relative;display:flex;flex-direction:column;gap:20px;padding:34px 36px;background:color-mix(in srgb,var(--card) 92%,transparent);border:1px solid var(--border);border-top:6px solid var(--key);border-radius:var(--radius-outer,16px);transition:box-shadow 200ms ease,border-radius 165ms cubic-bezier(0,0,.2,1)}
.sheet .asu-versus-col.is-accent{border-top-color:var(--accent);background:color-mix(in srgb,var(--accent) 7%,var(--card))}
.sheet .asu-versus-head{display:flex;align-items:center;gap:14px;padding-bottom:14px;border-bottom:1px solid var(--border)}
.sheet .asu-versus-idx{display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;font-size:.78em;font-weight:820;background:var(--key);color:var(--key-ink,var(--paper));border-radius:var(--radius-inner,8px);flex:none;transition:border-radius 165ms cubic-bezier(0,0,.2,1)}
.sheet .asu-versus-col.is-accent .asu-versus-idx{background:var(--accent);color:var(--accent-ink,var(--paper))}
.sheet .asu-versus-title{font-size:1.28em;font-weight:820;line-height:1.24;letter-spacing:-.03em;color:var(--key)}
.sheet .asu-versus-body{font-size:1.08em;line-height:1.5;color:var(--ink)}
.sheet .asu-versus-body ul,.sheet .asu-versus-body ol{padding-left:1.3em;margin:0;display:flex;flex-direction:column;gap:.45em}

/* 4. Hairline Editorial Ledger (Zero floating cards) */
.sheet .asu-ledger{display:flex;flex-direction:column;border-top:3px solid var(--key);border-bottom:2px solid var(--border-strong)}
.sheet .asu-ledger-row{display:grid;grid-template-columns:56px minmax(0,3.2fr) minmax(0,7.5fr);gap:22px;align-items:baseline;padding:18px 18px;border-bottom:1px solid var(--border);transition:background-color 180ms ease,box-shadow 180ms ease}
.sheet .asu-ledger-row:last-child{border-bottom:0}
.sheet .asu-ledger-row:nth-child(even){background:color-mix(in srgb,var(--card) 58%,transparent)}
.sheet .asu-ledger-idx{font-size:.82em;font-weight:820;color:var(--accent);letter-spacing:.02em}
.sheet .asu-ledger-term{font-size:1.12em;font-weight:800;line-height:1.3;letter-spacing:-.025em;color:var(--key)}
.sheet .asu-ledger-desc{font-size:1.04em;line-height:1.46;color:var(--ink)}

/* 5. Design-Lab Asymmetric Focal Bento */
.sheet .asu-bento{display:grid;gap:22px;align-items:stretch;min-height:460px}
.sheet .asu-bento.bento-pillar{grid-template-columns:minmax(0,5.2fr) minmax(0,6.8fr);grid-template-rows:repeat(2,minmax(220px,auto))}
.sheet .asu-bento.bento-pillar .asu-bento-card.is-key{grid-column:1;grid-row:1 / 3}
.sheet .asu-bento.bento-pillar:not(:has(.is-key)) .asu-bento-card:first-child{grid-column:1;grid-row:1 / 3}
.sheet .asu-bento.bento-pillar.focus-right{grid-template-columns:minmax(0,6.8fr) minmax(0,5.2fr)}
.sheet .asu-bento.bento-pillar.focus-right .asu-bento-card.is-key{grid-column:2;grid-row:1 / 3}
.sheet .asu-bento.bento-umbrella{grid-template-columns:repeat(2,minmax(0,1fr))}
.sheet .asu-bento.bento-umbrella .asu-bento-card:first-child{grid-column:1 / -1}
.sheet .asu-bento.bento-quad{grid-template-columns:repeat(12,minmax(0,1fr))}
.sheet .asu-bento.bento-quad .asu-bento-card:nth-child(1){grid-column:span 7}
.sheet .asu-bento.bento-quad .asu-bento-card:nth-child(2){grid-column:span 5}
.sheet .asu-bento.bento-quad .asu-bento-card:nth-child(3){grid-column:span 5}
.sheet .asu-bento.bento-quad .asu-bento-card:nth-child(4){grid-column:span 7}
.sheet .asu-bento.bento-five{grid-template-columns:repeat(6,minmax(0,1fr))}
.sheet .asu-bento.bento-five .asu-bento-card:nth-child(1){grid-column:span 3}
.sheet .asu-bento.bento-five .asu-bento-card:nth-child(2){grid-column:span 3}
.sheet .asu-bento.bento-five .asu-bento-card:nth-child(n+3){grid-column:span 2}
.sheet .asu-bento-card{position:relative;display:flex;flex-direction:column;justify-content:center;gap:14px;padding:30px 34px;min-height:190px;background:color-mix(in srgb,var(--card) 93%,transparent);border:1.5px solid var(--border);border-radius:var(--radius-outer,18px);transition:box-shadow 180ms ease,border-radius 165ms cubic-bezier(0,0,.2,1),background-color 180ms ease}
.sheet .asu-bento-card.is-first:not(.is-key){border-inline-start:6px solid var(--accent)}
.sheet .asu-bento-card.is-key{background:var(--key);color:var(--key-ink,var(--paper));border-color:transparent;padding:38px 40px}
.sheet .asu-bento-idx{display:inline-flex;align-items:center;justify-content:center;width:44px;height:34px;font-size:.78em;font-weight:840;letter-spacing:.01em;color:var(--accent);background:color-mix(in srgb,var(--accent) 13%,transparent);border-radius:var(--radius-inner,8px);transition:border-radius 165ms cubic-bezier(0,0,.2,1),transform 165ms cubic-bezier(0,0,.2,1)}
.sheet .asu-bento-card.is-key .asu-bento-idx{color:var(--key);background:var(--key-ink,var(--paper))}
.sheet .asu-bento-copy{font-size:1.24em;font-weight:600;line-height:1.42;letter-spacing:-.022em;color:var(--ink)}
.sheet .asu-bento-card.is-key .asu-bento-copy{font-size:1.38em;font-weight:760;line-height:1.34;letter-spacing:-.032em;color:var(--key-ink,var(--paper))}
.sheet .asu-bento-card.is-key .asu-bento-copy :is(strong,b,a){color:var(--flare,var(--key-ink,var(--paper)))}

/* 6. Callout Anchor + Body Split / Ribbon */
.sheet .asu-callout-layout.is-split{display:grid;grid-template-columns:minmax(0,4.2fr) minmax(0,7.8fr);gap:34px;align-items:stretch}
.sheet .asu-callout-layout.is-ribbon{display:flex;flex-direction:column;gap:22px}
.sheet .asu-callout-anchor{display:flex;flex-direction:column;justify-content:center;min-width:0}
.sheet .asu-callout-anchor .asu-callout,.sheet .asu-callout-anchor blockquote{margin:0;height:100%;display:flex;flex-direction:column;justify-content:center;font-size:1.06em;line-height:1.48}
.sheet .asu-callout-anchor .asu-coalesced-lead[data-coalesced="note"]{padding:26px 28px;background:color-mix(in srgb,var(--accent) 9%,var(--card));border-left:6px solid var(--accent);border-radius:0 var(--radius-outer,16px) var(--radius-outer,16px) 0;font-size:1.12em;font-weight:620;line-height:1.45;color:var(--key)}
.sheet .asu-callout-main{display:flex;flex-direction:column;justify-content:center;gap:18px;min-width:0}

/* 7. Code + Explanation Split */
.sheet .asu-code-split{display:grid;grid-template-columns:minmax(0,4.6fr) minmax(0,7.4fr);gap:34px;align-items:stretch}
.sheet .asu-code-copy{display:flex;flex-direction:column;justify-content:center;gap:16px;padding:28px 32px;border-inline-start:6px solid var(--accent);background:color-mix(in srgb,var(--card) 88%,transparent);border-radius:0 var(--radius-outer,16px) var(--radius-outer,16px) 0}
.sheet .asu-code-prose{font-size:1.08em;line-height:1.5;color:var(--ink)}
.sheet .asu-code-note{margin-top:6px;padding-top:14px;border-top:1px solid var(--border);font-size:.88em;line-height:1.45;color:var(--muted)}
.sheet .asu-code-frame{display:flex;align-items:stretch}
.sheet .asu-code-frame pre{margin:0;width:100%;display:flex;align-items:center;max-height:760px;overflow:hidden;font-size:.88em;line-height:1.46;padding:28px 34px;border:1.5px solid var(--border-strong);border-radius:var(--radius-outer,16px)}

/* 7b. High-Density Prompt / Code Gallery (2..6 compact snippets + optional note) */
.sheet .asu-code-gallery{display:flex;flex-direction:column;gap:20px}
.sheet .asu-gallery-intro{padding:14px 20px;border-inline-start:5px solid var(--key);background:color-mix(in srgb,var(--card) 82%,transparent);font-size:.98em;line-height:1.44;color:var(--ink)}
.sheet .asu-code-grid{display:grid;grid-template-columns:repeat(var(--cols,2),minmax(0,1fr));gap:18px;align-items:stretch}
.sheet .asu-code-card{display:flex;flex-direction:column;gap:12px;padding:20px 24px;background:color-mix(in srgb,var(--card) 93%,transparent);border:1.5px solid var(--border);border-top:4px solid var(--key);border-radius:var(--radius-outer,16px);transition:box-shadow 180ms ease,border-radius 165ms cubic-bezier(0,0,.2,1)}
.sheet .asu-code-card:last-child{border-top-color:var(--accent)}
.sheet .asu-code-card-head{display:flex;align-items:center;gap:10px}
.sheet .asu-code-card-pre{margin:0;padding:14px 18px;background:color-mix(in srgb,var(--paper) 65%,var(--card));border:1px solid var(--border);border-radius:var(--radius-inner,10px);font-size:.84em;line-height:1.46;white-space:pre-wrap;word-break:keep-all;overflow-wrap:break-word;flex:1;display:flex;align-items:center}
.sheet .asu-arch :is(.asu-code-card-pre,.asu-case-code) code{word-break:keep-all;overflow-wrap:break-word}
.sheet .asu-gallery-note{padding:16px 24px;border-inline-start:5px solid var(--accent);background:color-mix(in srgb,var(--accent) 8%,var(--card));border-radius:0 var(--radius-inner,10px) var(--radius-inner,10px) 0;font-size:.92em;line-height:1.45;color:var(--ink)}

/* 8. Multi-Subhead Editorial Case Grid (2..6 cards per slide + optional intro) */
.sheet .asu-case-wrap{display:flex;flex-direction:column;gap:16px}
.sheet .asu-case-intro{padding:12px 20px;border-inline-start:5px solid var(--accent);background:color-mix(in srgb,var(--card) 82%,transparent);border-radius:0 var(--radius-inner,10px) var(--radius-inner,10px) 0;font-size:.9em;line-height:1.4;color:var(--ink)}
.sheet .asu-case-grid{display:grid;grid-template-columns:repeat(var(--cols,3),minmax(0,1fr));gap:18px;align-items:stretch}
.sheet .asu-case-grid.is-dense{gap:14px}
.sheet .asu-case-card{position:relative;display:flex;flex-direction:column;gap:10px;padding:20px 22px;background:color-mix(in srgb,var(--card) 93%,transparent);border:1px solid var(--border);border-top:4px solid var(--key);border-radius:var(--radius-outer,16px);transition:box-shadow 180ms ease,border-radius 165ms cubic-bezier(0,0,.2,1)}
.sheet .asu-case-grid.is-dense .asu-case-card{padding:14px 18px;gap:8px}
.sheet .asu-case-card.is-final{border-top-color:var(--accent)}
.sheet .asu-case-head{display:flex;align-items:center;gap:10px;padding-bottom:8px;border-bottom:1px solid var(--border)}
.sheet .asu-case-idx{display:inline-flex;align-items:center;justify-content:center;min-width:34px;height:28px;padding:0 8px;font-size:.7em;font-weight:820;background:var(--key);color:var(--key-ink,var(--paper));border-radius:var(--radius-inner,6px);flex:none;transition:border-radius 165ms cubic-bezier(0,0,.2,1)}
.sheet .asu-case-card.is-final .asu-case-idx{background:var(--accent);color:var(--accent-ink,var(--paper))}
.sheet .asu-case-title{margin:0;font-size:1.02em;font-weight:800;line-height:1.22;letter-spacing:-.025em;color:var(--key)}
.sheet .asu-case-grid.is-dense .asu-case-title{font-size:.92em}
.sheet .asu-case-body{font-size:.9em;line-height:1.42;color:var(--ink);display:flex;flex-direction:column;gap:8px}
.sheet .asu-case-grid.is-dense .asu-case-body{font-size:.82em;line-height:1.36;gap:6px}
.sheet .asu-case-body pre.asu-case-code{margin:0;padding:10px 14px;background:color-mix(in srgb,var(--paper) 64%,var(--card));border:1px solid var(--border);border-radius:var(--radius-inner,8px);font-size:.9em;line-height:1.38;white-space:pre-wrap;word-break:keep-all;overflow-wrap:anywhere}
.sheet .asu-case-body blockquote{margin:0;padding:.42em .8em;font-size:.96em;border-left:4px solid var(--accent);border-radius:0 12px 12px 0}
.sheet .asu-case-body ul,.sheet .asu-case-body ol{padding-left:1.2em;margin:0;display:flex;flex-direction:column;gap:4px}

/* ========== 6-Theme Native Personality Overrides for Unified Archetypes ========== */
/* Energy Spectrum & Bloom: organic corners + gradient accent bars */
.sheet.energy .asu-step,.sheet.energy .asu-versus-col,.sheet.energy .asu-bento-card{border-radius:var(--radius-outer,28px)}
.sheet.spectrum .asu-bento-card.is-key,.sheet.spectrum .asu-kpi.is-focus{background:linear-gradient(135deg,var(--key),color-mix(in srgb,var(--key) 72%,var(--wave)))}
.sheet.bloom .asu-bento-card.is-key,.sheet.bloom .asu-kpi.is-focus{background:linear-gradient(135deg,var(--key),color-mix(in srgb,var(--key) 74%,var(--shine)))}
.sheet.energy .asu-step-rail{background:linear-gradient(90deg,var(--energy-a),var(--energy-b))}

/* Hallym: architectural 0px-2px crisp precision */
.sheet.hallym :is(.asu-step,.asu-kpi-strip,.asu-versus-col,.asu-bento-card,.asu-case-card,.asu-code-card,.asu-code-card-pre,.asu-case-code,.asu-code-copy,.asu-code-frame pre,.asu-step-badge,.asu-versus-idx,.asu-bento-idx,.asu-case-idx,.gd-chip){border-radius:2px}
.sheet.hallym .asu-step,.sheet.hallym .asu-versus-col{border-top-width:5px}

/* Mono: Swiss brutalist 0px + bold ink frames */
.sheet.mono :is(.asu-step,.asu-kpi-strip,.asu-versus-col,.asu-bento-card,.asu-case-card,.asu-code-card,.asu-code-card-pre,.asu-case-code,.asu-code-copy,.asu-code-frame pre,.asu-step-badge,.asu-versus-idx,.asu-bento-idx,.asu-case-idx,.gd-chip){border-radius:0}
.sheet.mono :is(.asu-step,.asu-versus-col,.asu-bento-card,.asu-kpi-strip,.asu-case-card,.asu-code-card){border-color:var(--ink);border-width:2px}
.sheet.mono .asu-step-rail{background:repeating-linear-gradient(90deg,var(--ink) 0 10px,transparent 10px 16px)}

/* Oxide: industrial mineral notch corner + coral signal */
.sheet.oxide :is(.asu-step,.asu-versus-col,.asu-bento-card:not(.is-key),.asu-case-card,.asu-code-card){border-color:var(--border-strong);background-image:linear-gradient(135deg,var(--accent) 0 11px,transparent 11px)}
.sheet.oxide :is(.asu-step-badge,.asu-versus-idx,.asu-bento-idx,.asu-case-idx,.gd-chip){border-radius:4px}

/* Nested cluster wrapper + paired takeaway/caveat note */
.sheet .asu-cluster-wrap{display:flex;flex-direction:column;gap:24px;width:100%}
.sheet .asu-cluster-note{padding:20px 26px;border-inline-start:5px solid var(--accent);background:color-mix(in srgb,var(--card) 86%,transparent);border-radius:0 var(--radius-outer,16px) var(--radius-outer,16px) 0;font-size:.96em;line-height:1.48;color:var(--ink)}
.sheet .asu-cluster-note blockquote{margin:0;padding:0;border:0;background:none;font:inherit;color:inherit}
.sheet .clusters{gap:26px}
.sheet .clusters .cluster{display:flex;flex-direction:column;gap:14px;padding:28px 32px;border-top:4px solid var(--accent);border-radius:var(--radius-outer,18px);background:color-mix(in srgb,var(--card) 93%,transparent);transition:box-shadow 180ms ease,border-radius 165ms cubic-bezier(0,0,.2,1)}
.sheet.hallym .clusters .cluster,.sheet.hallym .asu-cluster-note{border-radius:2px}
.sheet.mono .clusters .cluster{border-radius:0;border:2px solid var(--ink)}
.sheet.mono .asu-cluster-note{border-radius:0;border:1.5px solid var(--ink);border-inline-start:6px solid var(--ink)}
.sheet.oxide .clusters .cluster{border-color:var(--border-strong);background-image:linear-gradient(135deg,var(--accent) 0 11px,transparent 11px)}

/* Compact canvas uplift helper (clean, non-destructive modular boost for under-filled slides) */
.sheet .area[data-scale-boost="1"] :is(.asu-arch,.asu-cluster-wrap,.clusters,.branch-list){font-size:1.09em}
.sheet .area[data-scale-boost="2"] :is(.asu-arch,.asu-cluster-wrap,.clusters,.branch-list){font-size:1.18em}
.sheet .area[data-scale-boost="3"] :is(.asu-arch,.asu-cluster-wrap,.clusters,.branch-list){font-size:1.28em}
.sheet .area[data-scale-boost] .clusters .cluster{padding:34px 38px}

/* Responsive Reading Reflow (<= 1024px / mobile / Obsidian narrow pane) */
@media screen and (max-width:1024px){
#stage.reading .sheet .area :is(.asu-timeline,.asu-kpi-strip,.asu-versus,.asu-bento,.asu-callout-layout.is-split,.asu-code-split,.asu-case-grid,.asu-code-grid){display:flex;flex-direction:column;gap:14px}
#stage.reading .sheet .area .asu-kpi{border-right:0;border-bottom:1px solid var(--border);padding:20px}
#stage.reading .sheet .area .asu-kpi:last-child{border-bottom:0}
#stage.reading .sheet .area .asu-ledger-row{grid-template-columns:1fr;gap:6px;padding:14px 12px}
#stage.reading .sheet .area .asu-bento-card{min-height:0;padding:18px 20px}
#stage.reading .sheet .area .asu-bento-copy,#stage.reading .sheet .area .asu-bento-card.is-key .asu-bento-copy{font-size:1.05em}
#stage.reading .sheet .area .asu-kpi-val{font-size:1.85em}
}
`;
