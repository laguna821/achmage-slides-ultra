// Shared by the measurement document, viewer, HTML export and video frame.
export const compositionCss=`
.sheet .area .v4-board.sized.v5-hierarchy .v4-copy>div.v5-anchor{font-size:var(--focus-size);line-height:1.16;letter-spacing:-.042em;font-weight:795;color:var(--key);text-wrap:balance}
.sheet .area .v4-board.sized.v5-hierarchy.ledger .v4-copy>div.v5-anchor{color:var(--key-ink)}
.sheet .v5-anchor .v4-quantity,.sheet [data-focal=number] .v4-quantity{font-variant-numeric:tabular-nums;font-weight:850;color:var(--accent)}
.sheet .ledger .v5-anchor .v4-quantity{color:inherit;text-decoration:underline;text-decoration-thickness:.055em;text-underline-offset:.09em}
.sheet :is(.v4-source .v4-cell,.v4-board .v4-media,.v4-copy,.tiles .item,.prose>div){border-radius:var(--radius-outer)}
.sheet :is(.v4-cell,.v4-story,.v4-copy,.item,.prose,.v4-notes) :is(strong,b){font-weight:790}
.sheet .area>.v4-story.columns>div{border-top-color:var(--series-1)}
.sheet .area>.v4-story.columns>div+div{border-top-color:var(--series-2)}
.sheet :is(th,.item.key){color:var(--key-ink)}
.sheet .area .v4-board .v4-data th:first-child{border-top-left-radius:var(--radius-inner)}
.sheet .area .v4-board .v4-data th:last-child{border-top-right-radius:var(--radius-inner)}
.sheet :is(.running,.folio,td,th,.v4-quantity){font-variant-numeric:tabular-nums}
.sheet .v4-poster[data-focal=question]{color:var(--ink)}
.sheet .v4-poster[data-focal=question]:before{background:linear-gradient(90deg,var(--energy-a) 0 67%,transparent 67% 74%,var(--energy-b) 74%)}
.sheet .v4-board .v4-values strong{font-weight:840;font-variant-numeric:tabular-nums;color:var(--accent)}
.sheet.signature .v4-copy{border-radius:0 var(--radius-outer) var(--radius-outer) 0}
.sheet.signature :is(.hero,.headline,.asu-topic):before{background:linear-gradient(to right,var(--accent) 0 74%,transparent 74% 82%,var(--key) 82%)}
.sheet.hallym .hero{position:relative}
.sheet.hallym .hero:after{position:absolute;content:"";top:0;left:-24px;height:112px;width:14px;background:var(--accent)}
.sheet.hallym .area :is(.v4-cell,.v4-copy,.v4-media,.item){border-radius:0}
.sheet.hallym :is(.headline,.asu-topic){box-shadow:inset 0 -3px var(--key)}
.sheet.energy :is(.hero,.v4-poster,.headline,.asu-topic):before{background:linear-gradient(112deg,var(--energy-a),var(--wave),var(--energy-b))}
.sheet.energy .v4-board .v4-media{background:linear-gradient(151deg,var(--card),color-mix(in srgb,var(--card) 89%,var(--energy-a)))}
.sheet.spectrum .v4-copy{border-radius:48px 48px 48px 8px}
.sheet.bloom .v4-copy{border-radius:60px 18px 60px 18px}
.sheet.mono :is(.hero,.headline,.asu-topic,.v4-poster):before{border-radius:0;background:repeating-linear-gradient(90deg,var(--ink) 0 18px,transparent 18px 24px)}
.sheet.mono .hero :is(h1,h2),.sheet.mono .v4-poster p{font-weight:875;letter-spacing:-.058em}
.sheet.mono :is(.v4-media,.v4-cell,.item,.v4-copy,.prose:not(.v4-story)>div){box-shadow:inset 0 0 0 2px var(--ink)}
.sheet.mono .v4-story.opening>div:first-child{border-inline-start:6px solid var(--ink);padding-inline-start:.82em}
.sheet.mono .v4-story.strata>div:first-child{border-bottom:4px solid var(--ink)}
.sheet.mono .v4-story.strata>div:not(:first-child){background:transparent;border-top:2px solid var(--ink);border-radius:0;padding:.72em .1em 0}
.sheet.mono .v4-story.columns>div{padding:.82em .2em 0;border-top:4px solid var(--ink)}
.sheet.mono .v4-story.three>div{background:color-mix(in srgb,var(--card) 75%,transparent);border-top:5px solid var(--ink);border-radius:0;padding:.86em 1em}
.sheet.mono .v4-story.ledger>div{background:transparent;border-bottom:1.5px solid var(--ink);border-radius:0}
.sheet.mono .v4-story.verdict>div:last-child{border-block:4px solid var(--ink);padding:.7em .2em}
.sheet.mono .area :is(.v4-media,.v4-cell,.item,.v4-copy,.prose>div,th,pre,blockquote){border-radius:0}
.sheet.mono :is(.headline,.asu-topic),.sheet.mono table{border-color:var(--ink)}
.sheet.oxide :is(.hero,.headline,.asu-topic,.v4-poster):before{border-radius:0;background:repeating-linear-gradient(112deg,var(--accent) 0 8px,transparent 8px 14px)}
.sheet.oxide :is(.v4-media,.v4-cell,.item,.v4-copy){box-shadow:inset 0 0 0 1.5px var(--border-strong);background-image:linear-gradient(135deg,var(--accent) 0 12px,transparent 12px)}
.sheet.oxide .area th{box-shadow:inset 0 -3px var(--accent)}
.sheet.oxide .folio{color:var(--accent)}
#stage.reading .sheet .area .v4-board.sized.v5-hierarchy .v4-copy>div.v5-anchor{font-size:1.35em}
#stage.reading .sheet .area .v4-board.sized table{font-size:max(16px,var(--reading-cell))}
.sheet .area>.v4-source.v5-dense{grid-template-columns:repeat(12,minmax(0,1fr));gap:14px;line-height:1.37;align-content:stretch;align-items:stretch}
.sheet .area>.v5-dense .v4-cell:not(.v4-tab){display:flex;flex-direction:column;justify-content:center;padding:.64em .8em;line-height:1.37;font-size:var(--unit);border-radius:var(--radius-inner);background-color:color-mix(in srgb,var(--card) 93%,transparent);text-wrap:pretty;letter-spacing:-.016em}
.sheet .area>.v5-dense .v4-cell :is(h2,h3,h4,h5,h6){font-size:1.18em;line-height:1.2;margin:0 0 .29em;color:var(--accent);font-weight:780}
.sheet .area>.v5-dense .v4-cell blockquote{color:inherit;background:none;border:0;padding:0;margin:0;font:inherit}
.sheet .area>.v5-dense .v4-cell.quote{border-left:6px solid var(--accent);font-weight:650}
.sheet .area>.v5-dense .v4-cell.question{border-top:5px solid var(--accent);color:var(--key);font-weight:690}
.sheet .area>.v5-dense .v4-cell:is(.v5-lead,.conclusion){background:var(--key);color:var(--key-ink);font-weight:690;border:0}
.sheet .area>.v5-dense .v4-cell:is(.v5-lead,.conclusion) :is(p,strong,a,h2,h3,h4,h5,h6){color:inherit}
.sheet .area>.v5-dense .v4-cell:is(.v5-lead,.conclusion) mark{background:var(--card);color:var(--ink)}
.sheet .area>.v5-dense .v4-cell.list{border-top:4px solid var(--series-2);background-color:color-mix(in srgb,var(--card) 91%,var(--series-2))}
.sheet .area>.v5-dense .v4-cell.list.v5-lead{color:var(--ink)}
.sheet .area>.v5-brief .v4-cell.v5-lead{letter-spacing:-.046em;line-height:1.24;text-wrap:balance;word-break:keep-all}
.sheet .area>.v5-brief .v4-cell.note{background:none;border:none;border-left:5px solid var(--accent);border-radius:0;box-shadow:none;line-height:1.36;word-break:keep-all}
.sheet .area>.v5-dense .v4-tab:not(.v5-noted) table{height:100%}
.sheet .area>.v5-dense .v5-noted{display:flex;flex-direction:column;justify-content:center}
.sheet .area>.v5-dense .v5-noted table{flex:auto;width:100%;height:auto}
.sheet.energy .area>.v5-dense .v4-cell:not(.v4-tab){border-radius:var(--radius-outer) var(--radius-inner)}
.sheet.oxide .area>.v5-dense .v4-cell:not(.v4-tab){background-image:linear-gradient(135deg,var(--accent) 0 11px,transparent 11px)}
.sheet.mono .area>.v5-dense .v4-cell.note{background:var(--paper)}
.sheet.hallym:where(:not([data-ultra-type])) .area>.v5-dense .v4-cell.note{border-left:4px solid var(--key)}
.sheet.hallym[data-ultra-type] .area>.v5-dense .v4-cell.note{box-shadow:inset 3px 0 var(--key),inset 0 3px var(--accent)}
.sheet .area>.v5-passage.prose,.sheet .area>.v5-passage.lead{font-size:var(--reading-size)}
.sheet .area>.v5-passage.columns{grid-template-columns:var(--flow-tracks);gap:.55em}
.sheet .area>.v5-passage.columns>div{font-size:inherit;padding:.65em .6em;line-height:1.37;background-color:var(--card);justify-content:center;overflow-wrap:anywhere}
.sheet .area>.v5-passage.columns>div:first-child{font-weight:640;color:var(--key)}
.sheet .area>.v5-passage.lead{font-weight:570;line-height:1.38;text-wrap:balance;word-break:keep-all;overflow-wrap:anywhere}
@media screen and (max-width:1024px){#stage.reading .area>.v5-passage{font-size:18px}}
@media screen and (max-width:1024px){#stage.reading .area>.v5-dense .v4-cell:not(.v4-tab){font-size:18px}}

`;
