export const compositionCss=`
.sheet .asu-prose-view.r6{
  --r6-rule:color-mix(in srgb,var(--key) 30%,transparent);
  --r6-faint:color-mix(in srgb,var(--accent) 8%,transparent);
  --r6-main:var(--key);
  --r6-accent:var(--accent);
  color:inherit;font-weight:480;display:grid;grid-template-columns:minmax(0,1fr);
  gap:.72em;align-content:center;letter-spacing:-.028em;line-height:1.4;
  word-break:keep-all;overflow-wrap:anywhere;text-wrap:pretty;
}
.sheet .r6 .r6-run{position:relative;min-width:0;max-width:100%;margin:0;line-height:inherit;text-align:left}
.sheet .r6 .r6-run.stem,.sheet .r6 .r6-run.tail{font-size:.94em;font-weight:470;line-height:1.47}
.sheet .r6 .r6-run.stem.short,.sheet .r6 .r6-run.point{font-size:1.12em;font-weight:720;letter-spacing:-.035em;color:var(--r6-main);line-height:1.29}
.sheet .r6 .r6-run.tail{border-top:2px solid var(--r6-rule);padding-top:.6em}
.sheet .r6 .r6-header{display:flex;align-items:baseline;flex-wrap:wrap;column-gap:.7em;row-gap:.24em}
.sheet .r6 .r6-header>.r6-run.stem.short{font-size:1.44em;font-weight:820}
.sheet .r6 .r6-header>.r6-run.point{font-size:.97em;color:inherit}
.sheet .r6 .r6-matrix{display:grid;gap:0}
.sheet .r6 .r6-record,.sheet .r6 .r6-sides{
 display:grid;grid-template-columns:minmax(0,var(--r6-l)) 2.65em minmax(0,var(--r6-r));align-items:center;min-width:0;
}
.sheet .r6 .r6-record{padding:.45em 0;border-top:2px solid var(--r6-rule)}
.sheet .r6 .r6-record:last-child{border-bottom:2px solid var(--r6-rule)}
.sheet .r6 .r6-record .key{font-weight:610;text-wrap:pretty}
.sheet .r6 .r6-record .value{font-weight:720;line-height:1.35;color:var(--r6-main)}
.sheet .r6 .r6-tie{display:block;position:relative;height:2px;margin-inline:.5em .74em;background:var(--r6-accent)}
.sheet .r6 .r6-tie::before,.sheet .r6 .r6-tie::after{content:"";position:absolute;top:50%;transform:translateY(-50%);width:.19em;height:.19em;border-radius:50%;background:var(--r6-accent)}
.sheet .r6 .r6-tie::after{right:0}
.sheet .r6.r6-subjects .r6-record{grid-template-columns:minmax(0,var(--r6-l)) 1.35em minmax(0,var(--r6-r));padding:0;border-color:var(--r6-rule);align-items:stretch}
.sheet .r6.r6-subjects .r6-run.key{border-left:.13em solid var(--r6-accent);padding:.58em;background:var(--r6-faint);color:var(--r6-main);font-weight:790;display:flex;align-items:center}
.sheet .r6.r6-subjects .r6-run.value{font-weight:540;align-self:center;padding:.4em 0;color:inherit}
.sheet .r6.r6-subjects .r6-tie{visibility:hidden}
.sheet .r6.r6-questions[data-lead=yes]:not(.r6-plain){grid-template-columns:minmax(0,var(--r6-l)) minmax(0,var(--r6-r));gap:1.55em;align-items:center}
.sheet .r6 .r6-premise{border-top:.16em solid var(--r6-accent);padding-top:.61em;align-self:stretch;display:flex;align-items:flex-start}
.sheet .r6 .r6-premise .r6-run.stem{font-size:1.19em;line-height:1.33;font-weight:760;color:var(--r6-main);text-wrap:balance;letter-spacing:-.035em}
.sheet .r6 .r6-queries{display:grid;row-gap:0}
.sheet .r6 .r6-queries .r6-run{padding:.53em 0 .58em 1.05em;border-top:2px solid var(--r6-rule);font-weight:540}
.sheet .r6 .r6-queries .r6-run:last-child{border-bottom:2px solid var(--r6-rule)}
.sheet .r6 .r6-queries .r6-run::before{content:"";position:absolute;left:.05em;top:.97em;width:.42em;height:.42em;border:.06em solid var(--r6-accent);border-radius:50%;border-right-color:transparent;transform:rotate(-32deg)}
.sheet .r6 .r6-queries .r6-qend{font-weight:850;color:var(--r6-accent)}
.sheet .r6 .r6-sides{align-items:center;padding:.32em 0}
.sheet .r6 .r6-sides>.r6-run{font-size:1.05em;font-weight:630;line-height:1.36}
.sheet .r6 .r6-sides>.r6-run.after{font-weight:760;color:var(--r6-main)}
.sheet .r6 .r6-mid{position:relative;align-self:stretch}
.sheet .r6 .r6-spine::before{content:"";position:absolute;top:0;bottom:0;width:3px;left:50%;background:var(--r6-rule);transform:skewX(-9deg)}
.sheet .r6 .r6-spine::after{content:"";position:absolute;top:50%;left:50%;transform:translate(-40%,-50%) rotate(45deg);width:.26em;height:.26em;background:var(--r6-accent)}
.sheet .r6:is(.r6-between,.r6-limits) .r6-sides .r6-run{font-size:1.29em;letter-spacing:-.035em;line-height:1.26;font-weight:750;text-wrap:balance}
.sheet .r6:is(.r6-between,.r6-limits) .r6-sides .r6-run.before{color:var(--r6-main)}
.sheet .r6:is(.r6-between,.r6-limits) .r6-sides .r6-run.after{color:var(--r6-accent)}
.sheet .r6 .r6-link::before,.sheet .r6 .r6-axis::before{content:"";position:absolute;top:50%;height:.07em;left:.4em;right:.58em;background:var(--r6-accent)}
.sheet .r6 .r6-link::after{content:"";position:absolute;top:50%;right:.62em;width:.55em;height:.55em;border-right:.08em solid var(--r6-accent);border-top:.08em solid var(--r6-accent);transform:translateY(-44%) rotate(45deg)}
.sheet .r6 .r6-axis::after{content:"";position:absolute;top:50%;left:.4em;right:.58em;transform:translateY(-45%);height:.5em;border-inline:.08em solid var(--r6-accent)}
.sheet .r6.r6-exception .r6-sides .after{background:var(--r6-faint);border-left:.13em solid var(--r6-accent);padding:.65em;font-weight:620}
.sheet .r6.r6-exception .r6-spine{opacity:0}
.sheet .r6 .r6-two{display:grid;grid-template-columns:minmax(0,var(--r6-l)) minmax(0,var(--r6-r));gap:1.32em;align-items:start}
.sheet .r6.r6-columns .r6-two{position:relative;border-top:.1em solid var(--r6-main);padding-top:.7em}
.sheet .r6.r6-columns .r6-two .line+.line::before{content:"";position:absolute;left:-.66em;top:0;height:100%;border-left:2px solid var(--r6-rule)}
.sheet .r6 .r6-two .crest{color:var(--r6-main);font-weight:840;letter-spacing:-.045em;font-size:1.45em;line-height:1.21;white-space:normal;text-wrap:balance;border-top:.11em solid var(--r6-accent);padding-top:.36em}
.sheet .r6 .r6-lines{display:grid}
.sheet .r6 .r6-lines .line{padding:.39em 0;border-top:2px solid var(--r6-rule)}
.sheet .r6 .r6-lines .line:last-child{border-bottom:2px solid var(--r6-rule)}
.sheet .r6.r6-plain{display:grid;grid-template-columns:minmax(0,1fr);row-gap:.32em}
.sheet .r6.r6-plain .r6-natural{display:flex;flex-wrap:wrap;align-items:baseline;column-gap:.32em}
.sheet .r6.r6-plain .r6-run{padding:0;border:none;line-height:1.42;color:inherit;font-size:1em;font-weight:480}
.sheet .r6.r6-plain .r6-natural .r6-run{display:block;flex:auto}
.sheet .r6.r6-plain .r6-run:is(.stem.short,.value,.after,.crest){color:var(--r6-main);font-weight:670}
@media (max-width:1024px){
 #stage.reading .sheet .asu-prose-view.r6{font-size:clamp(18px,4.2vw,26px)!important;grid-template-columns:minmax(0,1fr)!important;gap:.75em!important}
 #stage.reading .sheet .r6 :is(.r6-sides,.r6-two,.r6-record){display:grid;grid-template-columns:minmax(0,1fr);gap:.25em;padding:.6em 0}
 #stage.reading .sheet .r6 :is(.r6-mid,.r6-tie){display:none}
 #stage.reading .sheet .r6 .r6-record .value{padding-inline-start:.85em;border-inline-start:3px solid var(--r6-accent)}
 #stage.reading .sheet .r6 .r6-two .line+.line::before{display:none}
}
@media (prefers-reduced-motion:reduce){.sheet .r6 *,.sheet .r6 *::after,.sheet .r6 *::before{animation:none!important;transition:none!important}}
`;
