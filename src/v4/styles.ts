import type { AchmageSettings } from "../settings";
import { automatic, bodyMinimum } from "./typography";

export function typeCss(s: AchmageSettings) {
  if (s.layoutEngine === "v2") return "";
  const minimum = bodyMinimum(s.baseFontSize);
  const guards = `
.sheet .area>.v4-source{display:grid;gap:16px;align-content:start;font-size:var(--body-size);line-height:1.43;min-width:0;grid-template-columns:repeat(2,minmax(0,1fr))}
.sheet .area .v4-cell{background:var(--card);border:1px solid var(--border);border-radius:18px;padding:.79em 1em;min-width:0;overflow-wrap:anywhere;letter-spacing:-.014em}
.sheet .area .v4-cell p,.sheet .area .v4-cell :is(ol,ul,li){font-size:inherit;line-height:inherit;margin:0}
.sheet .area .v4-cell :is(ol,ul){padding-inline-start:1.6em;list-style:revert}
.sheet .area .v4-cell li+li{margin-top:.26em}
.sheet .area .v4-cell li::marker{font-weight:740;color:var(--accent)}
.sheet .area .v4-cell:first-child:not(.v4-tab){border-inline-start:6px solid var(--accent);font-weight:600;color:var(--key)}
.sheet .area .v4-cell.wide{grid-column:1/-1}
.sheet .area .v4-cell.v4-tab{padding:0;border:none;background:transparent}
.sheet .area .v4-tab table{font-size:var(--cell-size);width:100%;table-layout:fixed;line-height:1.26}
.sheet .area .v4-tab :is(th,td){padding:.41em .65em;overflow-wrap:anywhere}
.sheet .area .v4-tab .num{white-space:nowrap;text-align:right}
.sheet.energy .area .v4-cell:not(.v4-tab){border-radius:40px 40px 40px 12px;background:linear-gradient(126deg,var(--card),color-mix(in srgb,var(--wave) 8%,var(--paper)))}
.sheet.hallym:where(:not([data-ultra-type])) .area .v4-cell{border-radius:0;border-top:4px solid var(--accent)}
.sheet.hallym[data-ultra-type] .area .v4-cell:not(.v4-tab){box-shadow:inset 0 3px var(--accent)}
@media screen and (max-width:1024px){
#stage.reading .sheet .area>.v4-source{display:flex;flex-direction:column;font-size:18px;gap:12px}
#stage.reading .sheet .area .v4-cell{overflow-x:auto;flex:none}
#stage.reading .sheet .area .v4-tab table{font-size:17px;min-width:max-content}
}
.sheet .v4-evidence-list>[role=listitem]{display:block;padding-inline-start:1.6em;position:relative}
.sheet .v4-evidence-list>[role=listitem]::before{content:"•";position:absolute;inset-inline-start:0}
.sheet .v4-evidence-list>[role=listitem][data-index]::before{content:attr(data-index) "."}
.sheet .area img.asu-media{cursor:zoom-in}
.sheet .area img.asu-media[width]{width:min(var(--embed-width,100%),100%)}
.sheet .area .v4-screen{display:flex;flex-direction:column;align-items:stretch;justify-content:center;gap:18px;margin:0;min-width:0;max-width:100%}
.sheet .area .v4-screen.beside{flex-direction:row;align-items:center;gap:32px}
.sheet .area .v4-screen>.v4-shot{margin:0;min-width:0;max-width:100%;padding:0;background:none}
.sheet .area .v4-screen.beside>.v4-shot{flex:1}
.sheet .area .v4-shot>p{margin:0}
.sheet .area :is(.v4-screen,.v4-media-text) img.asu-media{width:min(var(--fit-w),100%);height:var(--fit-h);object-fit:contain}
.sheet .area :is(.v4-screen,.v4-media-text).v4-media-probe img.asu-media{width:100%;height:1px}
.sheet .area .v4-media-text img.asu-media{margin:12px auto}
.sheet .area .v4-screen>.v4-caption{padding:10px 24px;align-self:center;border-inline-start:5px solid var(--accent);line-height:1.44}
.sheet .area .v4-screen.beside>.v4-caption{flex:0 0 32%;min-width:0}
@media screen and (max-width:1024px){
#stage.reading .sheet .area .v4-screen{flex-direction:column;gap:14px}
#stage.reading .sheet .area .v4-screen>*{width:100%;flex:none}
}
.sheet{--body-min:${minimum}px;text-rendering:geometricPrecision}
.sheet .area :is(code,pre){font-size:max(16px,.9em)}
.sheet .area pre code{font-size:1em;white-space:break-spaces}
.sheet .area .katex{display:inline-block;max-width:100%;padding-block:.45em}
.sheet .area .katex:has(>math[display=block]){display:block}
.sheet .v4-quantity{white-space:nowrap;word-break:keep-all;font-variant-numeric:tabular-nums}
.sheet .area table{color:var(--ink)}
.sheet .area table:not(.comfortable,.spacious){font-size:max(16px,.93em)}
.sheet .area .bar{font-size:max(16px,.92em)}
.sheet .area .item:not(.steps .item):before{font-size:max(16px,.79em)}
.sheet .area .time-ref{font-size:max(16px,.73em)}
`;
  const board = `.sheet .area:has(>.v4-board){gap:20px}
.sheet .area:has(>.v4-board) .headline{padding-bottom:12px}
.sheet .area:has(>.v4-board) .headline:before{margin-bottom:10px}
.sheet .area:has(>.v4-board) .headline :is(h1,h2,h3){font-size:clamp(33px,1.74em,68px)}
.sheet .area>.v4-board{display:grid;flex:1 1 0;min-height:0;gap:18px;font-size:var(--copy);grid-template-columns:minmax(0,1fr) minmax(0,1fr);grid-template-rows:minmax(0,1fr) minmax(0,1fr);grid-template-areas:"copy media" "data media";line-height:1.4;letter-spacing:-.018em}
.sheet .area>.v4-board.strip{grid-template-columns:minmax(0,5fr) minmax(0,7fr);grid-template-rows:minmax(0,1fr) auto;grid-template-areas:"copy media" "data data"}
.sheet .area>.v4-board.side{grid-template-areas:"copy data" "media data";grid-template-columns:minmax(0,6fr) minmax(0,5fr)}
.sheet .area>.v4-board.offset{grid-template-areas:"copy data" "copy media";grid-template-columns:minmax(0,4fr) minmax(0,6fr)}
.sheet .area>.v4-board.offset:not(.with-chart){grid-template-columns:minmax(0,var(--story-track)) minmax(0,var(--table-track));grid-template-rows:auto minmax(0,1fr)}
.sheet .area>.v4-board.shelf{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"copy" "media" "data"}
.sheet .area>.v4-board.parallel,.sheet .area>.v4-board.portrait{grid-template-columns:minmax(0,5fr) minmax(0,7fr);grid-template-rows:minmax(0,1fr);grid-template-areas:"copy media"}
.sheet .area>.v4-board.portrait{grid-template-columns:minmax(0,7fr) minmax(0,5fr)}
.sheet .area>.v4-board.band{grid-template-columns:1fr;grid-template-rows:auto minmax(0,1fr);grid-template-areas:"copy" "media"}
.sheet .area>.v4-board.side.with-chart{grid-template-areas:"copy aux" "media data"}
.sheet .area>.v4-board.offset.with-chart{grid-template-areas:"copy data" "aux media"}
.sheet .v4-board>*{min-width:0;min-height:0;position:relative}
.sheet .v4-copy{grid-area:copy;display:flex;flex-direction:column;gap:.62em;justify-content:center;padding:1em 1.3em;background:color-mix(in srgb,var(--card) 86%,transparent);border-left:6px solid var(--key);border-radius:0 24px 24px 0}
.sheet .v4-copy>div:first-child{font-size:1.22em;color:var(--key);font-weight:720;line-height:1.31;letter-spacing:-.032em}
.sheet .v4-copy>div:only-child{font-size:1.37em;text-wrap:balance}
.sheet .v4-copy>div.summary:only-child{font-size:1.78em;line-height:1.24;letter-spacing:-.04em}
.sheet .v4-copy>div.detail:first-child{font-size:1.06em;line-height:1.45;font-weight:600}
.sheet .v4-copy>div.detail:only-child{font-size:1.1em}
.sheet .area>.v4-board.under{grid-template-columns:minmax(0,5fr) minmax(0,7fr);grid-template-rows:minmax(0,1fr) auto auto;grid-template-areas:"copy media" "data data" "notes notes"}
.sheet .area>.v4-board.rail{grid-template-columns:minmax(0,29fr) minmax(0,37fr) minmax(0,34fr);grid-template-rows:minmax(0,36fr) minmax(0,64fr);grid-template-areas:"copy media media" "copy data notes"}
.sheet .area>.v4-board.axis{grid-template-columns:minmax(0,var(--table-track)) minmax(0,var(--story-track));grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"copy copy" "data media" "notes notes"}
.sheet .area>.v4-board.wing{grid-template-columns:minmax(0,var(--story-track)) minmax(0,var(--table-track));grid-template-rows:auto minmax(0,1fr) auto;grid-template-areas:"copy data" "media data" "notes notes"}
.sheet .area>.v4-board.ledger{grid-template-areas:"copy data" "media notes"}
.sheet .v4-board:is(.ledger,.rail)>.v4-notes{grid-area:notes;display:flex;flex-direction:column;justify-content:center;gap:.6em;font-weight:460;line-height:1.39;text-wrap:pretty;word-break:keep-all;color:var(--ink);border-top:4px solid var(--accent);padding:.45em .3em}
.sheet .v4-board.rail>.v4-copy{border-left:0;border-top:7px solid var(--key);padding:1em;justify-content:flex-start}
.sheet .v4-board.ledger .v4-copy{background:var(--key);border:none;color:var(--paper)}
.sheet .v4-board.ledger .v4-copy>div:first-child,.sheet .v4-board.ledger .v4-copy :is(a,strong){color:inherit}
.sheet .v4-board:is(.under,.wing,.axis)>.v4-notes{grid-area:notes;display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);gap:1.1em;align-items:start;font-size:1em;line-height:1.4;padding-top:.56em;border-top:2px solid var(--border);color:var(--ink);font-weight:490;word-break:keep-all}
.sheet .v4-copy p,.sheet .v4-notes p{word-break:keep-all;text-wrap:pretty}
.sheet.energy:where(:not([data-ultra-type])) .v4-copy{border:none}
.sheet.energy .v4-copy{border-color:transparent;border-radius:46px 46px 46px 14px;background:linear-gradient(140deg,var(--card),color-mix(in srgb,var(--wave) 9%,var(--paper)))}
.sheet.hallym .v4-copy{border-radius:0;border-color:var(--accent)}
.sheet .v4-board:is(.band,.shelf,.axis) .v4-copy{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(0,1fr);align-items:start;gap:1.3em;padding:.64em 1em}
.sheet .v4-board.axis .v4-copy{padding:.36em 0 .6em;border-inline-start:0;border-radius:0;border-bottom:4px solid var(--accent);background:none}
.sheet .v4-data{grid-area:data;display:flex;align-items:center;justify-content:center;flex-direction:column}
.sheet .area .v4-board table{font-size:max(16px,.89em);line-height:1.26}
.sheet .v4-board :is(th,td){padding:.41em .65em;overflow-wrap:anywhere}
.sheet .v4-board th.num{text-align:right}
.sheet .v4-board td.num{white-space:nowrap}
.sheet .v4-board th:first-child{border-top-left-radius:12px}
.sheet .v4-board th:last-child{border-top-right-radius:12px}
.sheet .v4-media{grid-area:media;display:flex;flex-direction:column;justify-content:center;align-items:stretch;padding:18px 24px;gap:.48em;background:color-mix(in srgb,var(--key) 6%,var(--card));border:1px solid var(--border);border-radius:24px}
.sheet .v4-plot{position:relative;flex:1 1 auto;min-height:164px;min-width:0;display:grid;align-items:center;grid-template-columns:minmax(0,1fr);grid-template-rows:minmax(0,1fr)}
.sheet .v4-media .v4-plot>.diagram{width:100%;height:100%!important;min-height:156px;background:none}
.sheet .v4-plot.v4-bars{container-type:size}
.sheet .v4-bars>.chart{font-size:clamp(1em,min(4.5cqw,calc(100cqh / (2.5 + 2.25 * var(--bars)))),1.4em)}
.sheet .v4-notes{font-weight:570;line-height:1.39;color:var(--key);text-wrap:balance}
.sheet .v4-aux{grid-area:aux;display:flex;align-items:stretch;justify-content:center;flex-direction:column}
.sheet .v4-aux>.viz{height:100%}
.sheet .v4-values{display:grid;line-height:1.33;gap:.56em;color:var(--key)}
.sheet .v4-values>div{display:flex;justify-content:space-between;align-items:baseline;padding:.42em 0;border-bottom:2px solid var(--border)}
.sheet .v4-values strong{font-size:1.19em}
@media screen and (max-width:1024px){
#stage.reading .sheet .area .v4-board{display:flex;flex:none;height:auto;min-height:max-content;flex-direction:column;font-size:18px;gap:16px}
#stage.reading .sheet .area .v4-board>*{display:block;flex:none;min-height:0;width:100%;height:auto;overflow-x:auto}
#stage.reading .sheet .area .v4-plot{display:block;overflow-x:auto;flex:none;height:auto;min-height:0;container-type:normal}
#stage.reading .sheet .area .v4-bars>.chart{font-size:1em}
#stage.reading .sheet .area .diagram{overflow-x:auto;max-width:100%;height:auto!important;overscroll-behavior-inline:contain}
#stage.reading .sheet .area .v4-plot>.diagram{min-height:140px}
#stage.reading .sheet .area :is(.diagram,.viz)>svg{display:block;width:max(100%,var(--read-plot,100%));height:auto!important;max-width:none;max-height:none}
#stage.reading .sheet .area .v4-board .v4-copy>div{font-size:1.08em}
#stage.reading .sheet .area .v4-board .v4-copy>div+div{margin-top:.7em}
#stage.reading .sheet .area .v4-notes{grid-auto-flow:row}
}
`;
  if (!automatic(s)) return guards + board;
  // Blink cannot share ordinary shaped runs after custom tracking is
  // applied. Keep display tracking for headings and posters, use the
  // typeface's native spacing on text that is often measured repeatedly.
  return (
    guards +
    board +
    `
.sheet .area :is(p,th,td,li,svg text,figcaption){letter-spacing:normal}
.sheet .area .v4-poster p{letter-spacing:inherit}
.sheet .area .v4-board.sized :is(.v4-copy>div.detail,.v4-notes){font-weight:430;font-size:var(--reading-body)}
.sheet .area .v4-board.sized table{font-size:var(--reading-cell)}
.sheet .area .v4-sub{font-size:clamp(30px,1.48em,54px);line-height:1.38;font-weight:520;max-width:67%;letter-spacing:-.023em;word-break:keep-all;color:var(--ink)}
.sheet .area>.v4-story{display:grid;gap:clamp(26px,1em,45px);font-size:var(--copy);line-height:1.46;align-items:stretch;word-break:keep-all;text-wrap:pretty;letter-spacing:-.023em;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.sheet .v4-story>div{min-width:0;display:flex;flex-direction:column;justify-content:center}
.sheet .v4-story p+p{margin-top:.55em}
.sheet .v4-story.columns>div{padding:.76em .36em;border-top:5px solid var(--key);justify-content:flex-start}
.sheet .v4-story.columns>div+div{border-color:var(--accent)}
.sheet .v4-story:is(.opening,.inquiry){grid-template-columns:minmax(0,4fr) minmax(0,6fr);gap:1.54em}
.sheet .v4-story:is(.opening,.inquiry)>div:first-child,.sheet .v4-story.verdict>div:last-child{font-weight:760;letter-spacing:-.042em;line-height:1.24;color:var(--key);font-size:1.62em;text-wrap:balance}
.sheet .v4-story.inquiry>div:first-child{padding:.86em;background:var(--key);color:var(--paper);border-radius:32px 84px 32px 32px}
.sheet .v4-story:is(.verdict,.inquiry) :is(a,strong){color:inherit}
.sheet .v4-story.verdict{grid-template-columns:minmax(0,6fr) minmax(0,4fr)}
.sheet .v4-story.verdict>div:last-child{border-block:5px solid var(--accent);padding-block:.56em}
.sheet .v4-story.pivot>div:last-child{background:var(--key);color:var(--paper);padding:1em 1.14em;border-radius:28px;font-weight:570}
.sheet .v4-story.pivot>div:last-child :is(strong,a){color:inherit}
.sheet .v4-story.three{grid-template-columns:repeat(3,minmax(0,1fr));gap:.7em}
.sheet .v4-story.three>div{padding:.9em 1.1em;justify-content:flex-start;background:color-mix(in srgb,var(--card) 89%,transparent);border-top:7px solid var(--border);border-radius:5px 5px 22px 22px}
.sheet .v4-story.three>div:first-child{border-color:var(--key)}
.sheet .v4-story.three>div:last-child{border-color:var(--accent)}
.sheet .v4-story.strata{grid-template-columns:repeat(2,minmax(0,1fr));gap:1em 1.25em}
.sheet .v4-story.strata>div:first-child{grid-column:1/-1;color:var(--key);font-weight:780;line-height:1.28;letter-spacing:-.032em;font-size:1.34em;padding-bottom:.62em;border-bottom:4px solid var(--accent);text-wrap:balance}
.sheet .v4-story.strata>div:not(:first-child){padding:.75em .95em;background:color-mix(in srgb,var(--card) 82%,transparent);border-top:3px solid var(--border-strong);border-radius:0 0 var(--radius-inner,14px) var(--radius-inner,14px);justify-content:flex-start}
.sheet .v4-story.ledger{grid-template-columns:minmax(0,1fr);gap:.44em;font-variant-numeric:tabular-nums}
.sheet .v4-story.ledger>div{padding:.64em 1.1em .64em 1.28em;background:color-mix(in srgb,var(--card) 86%,transparent);border-inline-start:7px solid var(--key);border-radius:0 var(--radius-inner,12px) var(--radius-inner,12px) 0}
.sheet .v4-story.ledger>div:last-child{border-color:var(--accent)}
.sheet .v4-story.focus{grid-template-columns:minmax(0,1fr);width:90%;align-self:center}
.sheet .v4-story.focus>div{border-inline-start:8px solid var(--accent);padding:.32em 0 .32em 1.25em;font-size:1.12em;line-height:1.44;letter-spacing:-.026em}
.sheet.hallym .v4-story>div{border-radius:0}
.sheet.energy .v4-story.pivot>div:last-child,.sheet.energy .v4-story.inquiry>div:first-child{background:linear-gradient(124deg,var(--key),color-mix(in srgb,var(--key) 72%,var(--accent)));border-radius:56px 12px 56px 56px}
@media screen and (max-width:1024px){
#stage.reading .sheet .area :is(.v4-story,.v4-sub){display:block;max-width:100%;width:100%;font-size:18px;letter-spacing:normal}
#stage.reading .v4-story>div{margin-block-end:1em}
}

.sheet .area [data-focal]{width:var(--display-width);font-size:var(--display-size);font-weight:var(--display-weight);line-height:var(--display-leading);letter-spacing:-.042em;word-break:keep-all;text-wrap:balance;color:var(--key)}
.sheet .area .hero[data-focal] :is(h1,h2,h3,h4,h5,h6){font:inherit;letter-spacing:inherit;color:inherit}
.sheet .area .hero[data-focal]:before{width:clamp(84px,1em,218px);height:clamp(6px,.06em,15px)}
.sheet.energy .area [data-focal]:before{background:linear-gradient(90deg,var(--key),var(--wave),var(--shine))}
.sheet .area .v4-poster{position:relative;align-self:flex-start;padding:.14em 0 .16em;letter-spacing:-.04em}
.sheet .v4-poster p{font:inherit;text-wrap:balance}
.sheet .v4-poster:before{content:"";display:block;width:1.25em;height:9px;margin-bottom:.38em;background:var(--accent);border-radius:12px;transform-origin:left}
.sheet .area .v4-poster[data-focal=body]{color:var(--ink);letter-spacing:-.02em}
.sheet .area .v4-poster[data-focal=body]:before{width:2em;height:6px;margin-bottom:.53em}
.sheet .area .v4-poster[data-focal=conclusion]{align-self:flex-end;padding-inline-start:.52em;border-left:solid 9px var(--accent)}
.sheet .area .v4-poster[data-focal=number]{font-variant-numeric:tabular-nums;color:var(--accent)}
.sheet .area .v4-poster[data-focal=question] {width:min(96%,var(--display-width))}
.sheet .area:has(.v4-poster) .headline{position:relative;border:none;padding:0;color:var(--muted)}
.sheet .area:has(.v4-poster) .headline:before{display:none}
.sheet .area:has(.v4-poster) .headline :is(h1,h2,h3){color:var(--muted);font-size:1.12em;font-weight:590;letter-spacing:-.01em}
@media screen and (max-width:1024px){#stage.reading .sheet .area [data-focal]{font-size:clamp(32px,8vw,88px);width:100%}}
`
  );
}
