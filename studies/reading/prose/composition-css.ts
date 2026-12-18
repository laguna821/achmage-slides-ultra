/** Every small display is original text, in source order and in flow.
 * Equal area does not represent a measured magnitude. */
export const compositionStyle=`
.sheet .r6 .r6-values{min-width:0;display:grid;gap:0;align-items:stretch;grid-template-columns:repeat(var(--r6-columns),minmax(0,1fr))}
.sheet .r6 .r6-quantity{display:grid;min-width:0;position:relative;align-items:baseline}
.sheet .r6 .r6-observations{display:grid;align-items:center;grid-template-columns:minmax(0,1fr);gap:.76em}
.sheet .r6.r6-amounts[data-treatment=inline] .r6-observations{grid-template-columns:minmax(0,var(--r6-l)) minmax(0,var(--r6-r));gap:1.3em}
.sheet .r6-amounts .r6-values{border-block:.06em solid var(--r6-accent)}
.sheet .r6-amounts .r6-quantity{padding:.4em 0;grid-template-columns:minmax(0,1fr) minmax(0,1.18fr);gap:.58em}
.sheet .r6-amounts .r6-quantity+.r6-quantity{border-top:2px solid var(--r6-rule)}
.sheet .r6-amounts .r6-quantity .r6-run.entity{font-size:1em;font-weight:620}
.sheet .r6-amounts .r6-quantity .r6-run.detail{font-size:1.16em;line-height:1.23;font-weight:760;color:var(--r6-accent);text-align:right;letter-spacing:-.036em;font-variant-numeric:tabular-nums}
.sheet .r6-amounts .r6-run.closing{font-size:1em;line-height:1.49;letter-spacing:-.027em}
.sheet .r6-amounts .r6-run.contextual{font-size:1.04em;line-height:1.38;font-weight:630;letter-spacing:-.031em}
.sheet .r6-actions .r6-values{gap:.85em;border-top:2px solid var(--r6-rule)}
.sheet .r6-actions .r6-quantity{align-content:start;row-gap:.16em;padding-top:.61em;border-top:.088em solid var(--r6-accent)}
.sheet .r6-actions .r6-run.entity{font-size:1.17em;line-height:1.29;font-weight:735;letter-spacing:-.041em;color:var(--r6-main)}
.sheet .r6-actions .r6-run.detail{font-size:.99em;line-height:1.37;font-weight:490}
.sheet .r6-actions .r6-run.closing{padding:.6em .78em;border-left:.115em solid var(--r6-accent);font-size:1.03em;font-weight:650;line-height:1.4;background:var(--r6-faint)}
.sheet .r6-actions .r6-run.contextual{font-size:1em}
.sheet .r6.r6-words .r6-entity,.sheet .r6.r6-words .r6-run:is(.entity,.detail){word-break:keep-all;overflow-wrap:anywhere;text-wrap:pretty}
.sheet .r6.r6-words .r6-run.entity:lang(ko){text-wrap:balance}
.sheet .r6.r6-words[data-r6-wrapping=wide] .r6-ledger{grid-template-columns:minmax(0,1fr);gap:.55em}
.sheet .r6.r6-words[data-r6-wrapping=wide] .r6-companion{border-left:none;padding:0}
.sheet .r6 .r6-run.overture{font-size:1.09em;color:var(--r6-main);line-height:1.33;font-weight:675;border-bottom:2px solid var(--r6-rule);padding-bottom:.45em;letter-spacing:-.03em}
.sheet .r6[data-r6-companion=true]{gap:.46em}
.sheet .r6[data-r6-companion=true]>.r6-run.contextual{font-size:1em;font-weight:530}
.sheet .r6-amounts.r6-measured .r6-values{grid-template-columns:minmax(0,1fr) max-content;column-gap:.48em}
.sheet .r6-amounts.r6-measured .r6-quantity{grid-template-columns:subgrid;grid-column:1/-1;align-items:center;gap:.48em;min-width:0}
.sheet .r6-amounts.r6-measured .r6-quantity .r6-run.detail{font-size:1.09em;white-space:nowrap}
.sheet .r6-amounts.r6-measured .r6-quantity .r6-run.entity{letter-spacing:-.03em;line-height:1.32;word-break:keep-all}
.sheet .r6-amounts.r6-measured .r6-observations{gap:.93em}
.sheet .r6-activities .r6-paragraph{display:grid;align-items:center;gap:.6em}
.sheet .r6-activities[data-treatment=side] .r6-paragraph{grid-template-columns:minmax(0,var(--r6-l)) minmax(0,var(--r6-r));gap:1.13em}
.sheet .r6 .r6-governed{display:grid;gap:.5em;min-width:0}
.sheet .r6-activities[data-treatment=side] .r6-governed{padding-left:.91em;border-left:2px solid var(--r6-rule)}
.sheet .r6-activities .r6-items{display:grid;grid-template-columns:repeat(var(--r6-groups),minmax(0,1fr));column-gap:.84em;row-gap:.34em}
.sheet .r6-activities .r6-items .r6-run.enumerand{padding:.34em 0 .03em;font-size:1.08em;line-height:1.34;border-top:.065em solid var(--r6-rule);font-weight:650;letter-spacing:-.034em}
.sheet .r6-activities .r6-governed .r6-run.lead{color:var(--r6-accent);font-size:1.12em;line-height:1.32;font-weight:705}
.sheet .r6-activities .r6-governed .r6-run.point{font-weight:565;color:var(--r6-main);font-size:1em;line-height:1.39;border-top:2px solid var(--r6-accent);padding-top:.43em}
.sheet .r6-activities .r6-run.closing{padding-top:.49em;border-top:2px solid var(--r6-rule);font-size:1.02em;font-weight:570;line-height:1.38}
.sheet .r6-activities[data-treatment=side] .r6-run.contextual{line-height:1.43}
.sheet .r6-activities[data-lines="1"] .r6-items{row-gap:0}
.sheet .r6-activities[data-lines="1"] .r6-items .r6-run.enumerand{border-top:0;padding:.08em 0 .08em .72em;border-left:.104em solid var(--r6-rule)}
@media(max-width:1024px){
 #stage.reading .sheet .r6-activities[data-treatment=side] .r6-paragraph,#stage.reading .sheet .r6-activities .r6-items{grid-template-columns:minmax(0,1fr);gap:.48em}
 #stage.reading .sheet .r6-activities[data-treatment=side] .r6-governed{padding:0;border-left:0}
 #stage.reading .sheet .r6.r6-amounts.r6-measured .r6-values,#stage.reading .sheet .r6.r6-amounts.r6-measured .r6-quantity{grid-template-columns:minmax(0,1fr)}
 #stage.reading .sheet .r6.r6-amounts.r6-measured .r6-quantity .r6-run.detail{white-space:normal;overflow-wrap:anywhere}
 #stage.reading .sheet .r6 .r6-quantity{padding:.55em 0;grid-template-columns:minmax(0,1fr);gap:.25em}
 #stage.reading .sheet .r6 .r6-values{grid-template-columns:minmax(0,1fr);gap:0}
 #stage.reading .sheet .r6.r6-amounts .r6-observations{grid-template-columns:minmax(0,1fr);gap:.7em}
 #stage.reading .sheet .r6 .r6-quantity .r6-run.detail{text-align:left;font-size:1.09em}
 #stage.reading .sheet .r6 .r6-quantity .r6-run.entity{font-size:1.06em}
 #stage.reading .sheet .r6.r6-actions .r6-run.closing{font-size:1em;line-height:1.46}
}
`;
