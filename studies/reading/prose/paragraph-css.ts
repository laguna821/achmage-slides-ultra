export const paragraphStyle=`
.sheet .r6 .r6-series{display:grid;min-width:0;border-block:.065em solid var(--r6-rule)}
.sheet .r6 .r6-exchange{display:grid;grid-template-columns:minmax(0,var(--r6-l)) 1.48em minmax(0,var(--r6-r));align-items:center;padding:.46em 0;min-width:0}
.sheet .r6 .r6-exchange+.r6-exchange{border-top:1.5px solid var(--r6-rule)}
.sheet .r6 .r6-exchange .r6-run{line-height:1.36}
.sheet .r6 .r6-exchange .r6-hinge{justify-self:center;position:relative;min-height:.65em;width:.13em;height:73%;background:var(--r6-accent);border-radius:.06em}
.sheet .r6 .r6-exchange .r6-run.return{font-weight:675;color:var(--r6-main)}
.sheet .r6 .r6-exchange .r6-run.entity{font-weight:740;color:var(--r6-accent);letter-spacing:-.03em}
.sheet .r6-examples .r6-entity{word-break:keep-all}
.sheet .r6-examples .r6-exchange .r6-hinge{background:var(--r6-rule);height:100%;width:2px}
.sheet .r6 .r6-run.closing{letter-spacing:-.025em;line-height:1.38;font-weight:610;text-wrap:pretty}
.sheet .r6-parallels .r6-run.crest{font-size:1.25em;color:var(--r6-accent);line-height:1.25}
.sheet .r6-parallels .r6-run.point{font-size:1.07em;font-weight:600;color:var(--r6-main);line-height:1.34}
.sheet .r6-parallels .r6-run.point :is(strong,mark){font-weight:inherit;color:inherit}
.sheet .r6:is(.r6-parallels,.r6-examples)[data-complex=yes]{gap:.46em;line-height:1.36;letter-spacing:-.029em}
.sheet .r6[data-complex=yes] .r6-run{line-height:1.35}
.sheet .r6[data-complex=yes] .r6-exchange{padding:.32em 0}
.sheet .r6 .r6-ledger{display:grid;grid-template-columns:minmax(0,var(--r6-pre)) minmax(0,var(--r6-post));align-items:center;gap:1.25em}
.sheet .r6 .r6-companion{display:grid;gap:.65em;padding-left:1.05em;border-left:2px solid var(--r6-rule)}
.sheet .r6 .r6-companion>.lead{font-size:1.16em;font-weight:730;color:var(--r6-main)}
.sheet .r6 .r6-ledger .r6-run.contextual{font-size:1.04em;line-height:1.45}
.sheet .r6 .r6-ledger .r6-run.contextual strong{font-size:1.03em}
.sheet .r6-reported .r6-address{display:grid;gap:.98em;align-items:center;min-width:0}
.sheet .r6-reported .r6-verbatim{padding:.56em 0 .6em 1.08em;border-left:.105em solid var(--r6-accent);min-width:0;position:relative}
.sheet .r6-reported .r6-run.speech{font-size:1.24em;letter-spacing:-.03em;line-height:1.38;font-weight:705;color:var(--r6-main);text-wrap:pretty}
.sheet .r6-reported .r6-run.situation{font-size:1em;letter-spacing:-.02em;line-height:1.49}
.sheet .r6-reported[data-treatment=aside] .r6-address{grid-template-columns:minmax(0,var(--r6-l)) minmax(0,var(--r6-r));gap:1.48em}
.sheet .r6-reported[data-treatment=aside] .r6-run.speech{font-size:1.12em}
.sheet .r6-reported[data-treatment=voice] .r6-run.speech.short{font-size:1.39em}
@media screen and (max-width:1024px){
 #stage.reading .sheet .area [data-r6-measured=headline]{font-size:clamp(23px,6vw,38px)!important;line-height:1.28!important}
 #stage.reading .sheet .area [data-r6-measured=body],#stage.reading .sheet .area [data-r6-measured=caption]{font-size:clamp(18px,4.3vw,25px)!important;line-height:1.48!important}
 #stage.reading .sheet .r6 .r6-run.lead{font-size:1.08em!important;padding:0;line-height:1.4}
 #stage.reading .sheet .r6 .r6-run{overflow-wrap:anywhere;max-width:100%;min-width:0}
 #stage.reading .sheet .r6 .r6-companion{padding-left:0;border-left:0}
 #stage.reading .sheet .r6 .r6-example-field>.r6-run+.r6-run{border-top:1px solid var(--r6-rule);padding-top:.6em}
 #stage.reading .sheet .r6 :is(.r6-bound,.r6-sides,.r6-echo,.r6-change)>:last-child{padding-bottom:.6em}
}
@media(max-width:1024px){
 #stage.reading .sheet .r6 :is(.r6-exchange,.r6-ledger,.r6-address){display:grid;gap:.4em;grid-template-columns:minmax(0,1fr)}
 #stage.reading .sheet .r6 .r6-hinge{display:none}
 #stage.reading .sheet .r6 .r6-exchange>.r6-run:last-child{border-left:2px solid var(--r6-accent);padding-left:.65em}
}
`;
