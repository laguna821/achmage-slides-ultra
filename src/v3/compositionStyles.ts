// All geometry sits inside the measured safe area. The same CSS feeds the
// proof frame, the player, the self-contained export and the video renderer.
export const compositionCss = `
.sheet :is(.composition,.discourse,.field-matrix){display:grid;gap:1em 1.38em;align-items:center;min-width:0;line-height:1.4}
.sheet :is(.composition,.discourse,.field-matrix) *{min-width:0}
.sheet :is(.composition,.discourse) p+p{margin-top:.5em}
.sheet .composition .narrative{display:grid;gap:.68em}
.sheet .composition .opening{font-size:1.16em;font-weight:680;letter-spacing:-.027em;line-height:1.35;text-wrap:pretty}
.sheet .composition .support{font-size:max(16px,1em);line-height:1.44}
.sheet .composition .measure-note{border-left:.21em solid var(--accent);padding:.25em 0 .25em .86em;font-weight:560;line-height:1.39}
.sheet .composition .measure-note strong{color:var(--key);font-weight:820}
.sheet .composition .source-band{grid-column:1/-1;align-self:center;line-height:1.23;font-size:max(16px,.92em)}
.sheet .composition .source-band th{font-size:max(16px,.94em);background:color-mix(in srgb,var(--key) 11%,var(--paper));color:var(--key);border-top:2px solid var(--key);padding:.4em .55em}
.sheet .composition .source-band th.actual{background:var(--key);color:var(--paper)}
.sheet .composition .source-band td{padding:.52em .54em}
.sheet .composition .observed{font-size:1.19em;font-weight:660;letter-spacing:-.028em}
.sheet .composition td.actual{background:color-mix(in srgb,var(--key) 8%,transparent);color:var(--key);font-weight:810}
.sheet .composition .extent{display:block;position:relative;margin:.44em .16em .12em;background:var(--border);height:3px}
.sheet .composition .extent:before{content:"";position:absolute;top:50%;left:var(--point);width:.33em;height:.33em;transform:translate(-50%,-50%);background:currentColor;border-radius:50%}
.sheet .composition .actual .extent:before{width:.42em;height:.42em;box-shadow:0 0 0 .15em color-mix(in srgb,var(--key) 16%,transparent)}
.sheet .composition .graphic{text-align:center;align-self:center;border-block:1px solid var(--border);padding-block:.4em}
.sheet .composition .diagram{margin:0}
.sheet .composition .path-label{color:var(--key);font-size:1.05em;font-weight:710;letter-spacing:.012em;padding:.14em 0}
.sheet .composition.strip{grid-template-columns:3.5fr 4.7fr 3.8fr;align-items:start}
.sheet .composition.strip.short,.sheet .composition.checkpoint.short{grid-template-columns:1fr 1fr}
.sheet .strip .graphic{grid-column:1/-1;display:grid;grid-template-columns:3fr 7fr;align-items:center;background:var(--card);border:0;padding:.24em 1em}
.sheet .strip .path-label{text-align:left;font-size:1.29em;line-height:1.26}
.sheet .composition.parallel{grid-template-columns:1.08fr .92fr;gap:.78em 1.28em}
.sheet .parallel .graphic{grid-column:2;grid-row:1;background:var(--card);border:1px solid var(--border);border-radius:22px;padding:.5em}
.sheet .parallel .narrative{grid-column:1;grid-row:1}
.sheet .parallel .source-band{grid-row:2}
.sheet .composition.rail{grid-template-columns:minmax(0,1.9fr) minmax(0,1fr);column-gap:1.24em}
.sheet .rail .graphic{grid-column:2;grid-row:1/3;border:0;border-left:2px solid var(--border);padding-inline-start:.82em}
.sheet .rail .source-band{grid-column:1;grid-row:2}
.sheet .rail .narrative{grid-row:1;grid-column:1;align-self:end}
.sheet .rail .source-band{align-self:start}
.sheet .composition.exchange{grid-template-columns:1fr 1fr}
.sheet .exchange .graphic{grid-column:2;grid-row:1;border-top:5px solid var(--key)}
.sheet .exchange .source-band{grid-row:2}
.sheet .exchange .narrative{padding-inline-start:1em;border-inline-start:2px solid var(--accent)}
.sheet .composition.checkpoint{grid-template-columns:3.2fr 5fr 3.8fr;align-items:stretch}
.sheet .checkpoint .opening,.sheet .checkpoint .measure-note{padding:1em;background:var(--card);border-top:.19em solid var(--key);border-inline-start:0}
.sheet .checkpoint .measure-note{border-top-color:var(--accent);font-size:1.08em}
.sheet .checkpoint .support{align-self:center}
.sheet .composition:is(.ledger,.focus){grid-template-columns:4fr 7fr;gap:1.5em}
.sheet .composition:is(.ledger,.focus) .opening{font-size:1.46em;font-weight:770;color:var(--key);letter-spacing:-.038em;line-height:1.27}
.sheet .composition.ledger .narrative{padding-left:1.3em;border-left:1px solid var(--border)}
.sheet .composition.ledger .measure-note{border:0;border-top:3px solid var(--accent);padding-left:0;padding-top:.65em}
.sheet .composition:is(.benchmark,.period){grid-template-columns:1.7fr 1fr;gap:1.3em}
.sheet .composition.benchmark .measure-note{background:var(--card);border:1px solid var(--border);border-left:8px solid var(--accent);padding:1.15em;font-size:1.17em}
.sheet .composition.period .measure-note{font-size:1.27em}
.sheet .composition.period .source-band th{background:none;color:var(--key);border-top:0;border-bottom:3px solid var(--accent)}
.sheet .composition:not(:is(.rail,.parallel,.strip,.exchange)) .observed{font-size:1.6em;padding-block:.56em}
.sheet .hallym .composition .graphic,.sheet.hallym .composition .graphic{border-radius:0}
.sheet .discourse{grid-template-columns:1fr 1fr;align-items:stretch;gap:1.75em}
.sheet .discourse>div{font-size:1.14em;align-self:center}
.sheet .discourse.inquiry{grid-template-columns:5fr 6fr}
.sheet .discourse.inquiry>div:first-child{color:var(--key);font-size:1.9em;line-height:1.24;font-weight:780;letter-spacing:-.035em}
.sheet .discourse.versus>div{border-top:6px solid var(--key);padding:1em 0;align-self:stretch;font-size:1.33em}
.sheet .discourse.versus>div+div{border-color:var(--accent)}
.sheet .discourse:is(.verdict,.exception){grid-template-columns:1fr;gap:1.25em}
.sheet .discourse.verdict>div+div{padding:.65em 0 0;border-top:5px solid var(--accent);font-weight:780;font-size:1.65em;line-height:1.27;letter-spacing:-.03em;color:var(--key)}
.sheet .discourse.exception>div+div{background:var(--card);padding:.8em 1.15em;border-left:.2em solid var(--key)}
.sheet .discourse.years{grid-template-columns:repeat(auto-fit,minmax(21%,1fr));border-top:3px solid var(--border);gap:1.2em}
.sheet .discourse.years>div{position:relative;padding-top:1.25em;align-self:start}
.sheet .discourse.years>div:before{content:"";width:.52em;height:.52em;position:absolute;top:-.29em;background:var(--key);border-radius:50%}
.sheet .field-matrix{gap:0;border-top:4px solid var(--key)}
.sheet .field-matrix>div{display:grid;align-items:center;grid-template-columns:minmax(0,1.15fr) repeat(var(--fields),minmax(0,1fr));border-bottom:1px solid var(--border);padding:.71em .58em;gap:.5em}
.sheet .field-matrix>div:nth-child(odd){background:var(--card)}
.sheet .field-matrix b{color:var(--key);font-size:1.1em}
.sheet .field-matrix span{font-variant-numeric:tabular-nums}
@media screen and (max-width:1024px){
#stage.reading .area :is(.composition,.discourse,.field-matrix>div,.composition .graphic){display:flex;flex-direction:column;align-items:stretch;gap:.78em;border-left:0;padding-inline:0}
#stage.reading .area .composition :is(.source-band,.graphic,.narrative,.opening,.measure-note){max-width:100%;min-width:0;box-sizing:border-box}
#stage.reading .area .composition .source-band :is(td,th){min-width:7em}
#stage.reading .area :is(.discourse>div,.composition .opening,.composition .measure-note){font-size:1.08em}
#stage.reading .area .composition .diagram{height:auto!important}
#stage.reading .area .discourse.years{border:0}
#stage.reading .area .discourse.years>div{padding-top:.45em}
}
.sheet .comparison-notes{display:grid;grid-template-columns:repeat(var(--peers),minmax(0,1fr));gap:1.2em;align-items:stretch}
.sheet .comparison-notes .note-unit{min-width:0;border-top:.17em solid var(--key);padding-top:.68em;line-height:1.38}
.sheet .comparison-notes .note-unit :is(h3,h4,h5,h6){font-size:1.14em;line-height:1.22;letter-spacing:-.02em;color:var(--key);margin:0 0 .74em}
.sheet .comparison-notes .prompt{font-size:1.05em;font-weight:720;padding:.75em;background:var(--card);border-left:.2em solid var(--accent);line-height:1.37}
.sheet .comparison-notes ul{list-style:none;padding:0;margin:0}
.sheet .comparison-notes li{margin:0;font-size:max(16px,.94em);padding:.54em .35em;border-bottom:1px solid var(--border);line-height:1.4}
.sheet .comparison-notes li p{margin:0}
.sheet .summary-table tbody tr:last-child td{font-size:1.18em;font-weight:780;background:color-mix(in srgb,var(--key) 10%,var(--paper));color:var(--key);border-top:.1em solid var(--accent);font-variant-numeric:tabular-nums}
.sheet .area>.chart-context{display:grid;gap:1em}
.sheet .area .chart-context>.pair{padding-top:.8em;border-top:2px solid var(--border)}
.sheet .area .chart-context .chart-copy{font-size:1.18em;font-weight:570;line-height:1.42;max-width:48em}
.sheet .area .chart-context .chart-copy .headline{margin:0 0 .65em}
@media screen and (max-width:1024px){
#stage.reading .area :is(.comparison-notes,.chart-context){display:flex;flex-direction:column;align-items:stretch;gap:1em}
}
.sheet .atlas-guide{display:grid;grid-template-columns:minmax(0,3fr) minmax(0,8fr);gap:1.5em;align-items:center;line-height:1.25}
.sheet .guide-keys{display:flex;flex-wrap:wrap;gap:.52em .62em;align-content:center;padding-right:1em;border-right:2px solid var(--border)}
.sheet .guide-keys span{font-weight:610;background:var(--card);border-bottom:2px solid var(--border);padding:.35em .53em}
.sheet .guide-keys span:first-child{background:var(--key);color:var(--paper)}
.sheet .guide-items{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));column-gap:1em}
.sheet .guide-items span{padding:.44em 0;border-bottom:1px solid var(--border);font-weight:580}
.sheet .coverage{display:grid;grid-template-columns:minmax(0,1.4fr) repeat(var(--periods),minmax(0,1fr));font-size:max(16px,.94em)}
.sheet .coverage>*{display:flex;gap:.2em;justify-content:center;align-items:center;border-bottom:1px solid var(--border);padding-block:.23em}
.sheet .coverage b{font-weight:700;color:var(--key)}
.sheet .coverage .markers i{width:.39em;height:.39em;background:var(--key);border-radius:100%}
.sheet .coverage .markers i+i{background:var(--accent)}
.sheet .coverage-wrap small{display:block;font-size:max(16px,.72em);margin-top:.45em;text-align:right}
@media screen and (max-width:1024px){
#stage.reading .area .atlas-guide{display:flex;flex-direction:column;align-items:stretch}
#stage.reading .area .guide-keys{border:0}
#stage.reading .area .guide-items{grid-template-columns:repeat(2,minmax(0,1fr))}
#stage.reading .area .coverage-wrap{max-width:100%;overflow-x:auto}
#stage.reading .area .coverage{min-width:30em}
}
`;
