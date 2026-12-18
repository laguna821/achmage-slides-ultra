export const editionStyle=`
.sheet .r6 .r6-run:is(.lead,.contextual,.run,.head,.picked,.passed,.modifier,.enumerand,.crest){text-wrap:pretty}
.sheet .r6 .r6-run:is(.lead,.contextual){font-weight:490;line-height:1.41}
.sheet .r6 .r6-run.lead{font-size:1.04em}
.sheet .r6 .r6-run.head{font-size:1.06em;font-weight:660}
.sheet .r6 .r6-run.crest{font-weight:800;letter-spacing:-.035em;font-size:1.28em;line-height:1.32;color:var(--r6-main)}
.sheet .r6 .r6-run.crest :is(strong,mark){font-weight:inherit;color:inherit}
.sheet .r6-coda .r6-run:is(.point,.run) :is(strong,mark){font-weight:inherit;color:inherit}
.sheet .r6-coda .r6-run.run{font-weight:500}
.sheet .r6-coda .r6-run.point{font-weight:705;font-size:1.08em;line-height:1.35;color:var(--r6-main)}
.sheet .r6-coda .r6-run.crest{border-top:3px solid var(--r6-accent);padding-top:.52em;letter-spacing:-.03em;font-size:1.32em;color:var(--r6-accent);text-wrap:balance}
.sheet .r6-coda .r6-example-field{display:grid;grid-template-columns:var(--r6-columns);gap:1.4em;padding:.68em 0 .10em;border-top:2px solid var(--r6-rule)}
.sheet .r6-coda .r6-example-field .r6-run.run{line-height:1.45}
.sheet .r6-coda .r6-example-field .r6-run.run+.r6-run.run::before{content:"";position:absolute;top:0;left:-.70em;width:2px;height:100%;background:var(--r6-rule)}
.sheet .r6 .r6-staves,.sheet .r6 .r6-aside{display:grid;grid-template-columns:minmax(0,var(--r6-l)) minmax(0,var(--r6-r));align-items:start;gap:1.4em}
.sheet .r6 .r6-stave{position:relative;display:grid;gap:.68em;align-content:start}
.sheet .r6 .r6-stave+.r6-stave::before{content:"";position:absolute;left:-.70em;top:0;height:100%;width:2px;background:var(--r6-rule)}
.sheet .r6-coda[data-treatment=voice] .r6-run.run{font-weight:620}
.sheet .r6-coda[data-treatment=voice] .r6-run.crest{font-size:1.39em;padding:.55em 0 0;line-height:1.26}
.sheet .r6-modifiers .r6-bound{display:grid;align-items:stretch;grid-template-columns:minmax(0,var(--r6-l)) 1.9em minmax(0,var(--r6-r));padding:.23em 0 .35em}
.sheet .r6 .r6-bunch{display:grid;align-content:stretch;gap:.34em;padding-right:.3em}
.sheet .r6 .r6-bunch .modifier{display:flex;align-items:center;background:var(--r6-faint);padding:.29em .68em;font-size:1em;font-weight:630;line-height:1.36}
.sheet .r6 .r6-bound .head{align-self:center;color:var(--r6-main);font-size:1.21em;font-weight:790;line-height:1.31;text-wrap:balance}
.sheet .r6 .r6-bridge{position:relative;margin:0 .38em 0 0}
.sheet .r6 .r6-bridge::before{content:"";position:absolute;left:0;top:.67em;bottom:.67em;width:.61em;border:.06em solid var(--r6-accent);border-left:none;border-radius:0 .14em .14em 0}
.sheet .r6 .r6-bridge::after{content:"";position:absolute;left:.63em;top:50%;height:.06em;width:.6em;background:var(--r6-accent)}
.sheet .r6-range .r6-run.head{border-top:2px solid var(--r6-rule);padding-top:.58em;color:inherit}
.sheet .r6-range .r6-change{display:grid;grid-template-columns:minmax(0,1fr) .87fr minmax(0,1fr);align-items:center;gap:.7em;padding:.24em 0}
.sheet .r6-range .r6-run:is(.before,.after){font-size:1.75em;font-weight:830;line-height:1.13;letter-spacing:-.05em;color:var(--r6-main);font-variant-numeric:tabular-nums;text-align:center;text-wrap:balance}
.sheet .r6-range .r6-run.after{color:var(--r6-accent)}
.sheet .r6-range .r6-bond{position:relative;height:3px;background:var(--r6-main)}
.sheet .r6-range .r6-bond::before,.sheet .r6-range .r6-bond::after{display:block;content:"";position:absolute;top:50%;left:0;height:.21em;width:.21em;border-radius:50%;background:var(--r6-main);transform:translateY(-50%)}
.sheet .r6-range .r6-bond::after{left:auto;right:0;background:var(--r6-accent)}
.sheet .r6-relay .r6-run.crest{color:var(--r6-accent);font-size:1.23em;border-left:.1em solid var(--r6-accent);padding:.05em 0 .05em .7em}
.sheet .r6-relay .r6-reprise{display:grid;gap:.38em;border-top:2px solid var(--r6-rule);padding-top:.63em}
.sheet .r6-relay .r6-echo{display:grid;grid-template-columns:minmax(0,var(--r6-l)) 2.28em minmax(0,var(--r6-r));align-items:center}
.sheet .r6-relay .r6-reprise .r6-run{font-size:1em;line-height:1.38}
.sheet .r6-relay .r6-reprise .r6-run.picked{font-weight:630;color:var(--r6-main)}
.sheet .r6-relay .r6-reprise .r6-run.head{font-size:1.1em;text-align:right;font-weight:710}
.sheet .r6-relay .r6-inset{position:relative;height:.9em}
.sheet .r6-relay .r6-inset :is(i,b){display:block;position:absolute;top:50%;left:50%;border:.07em solid var(--r6-main);border-radius:50%;width:.65em;height:.65em;transform:translate(-82%,-50%)}
.sheet .r6-relay .r6-inset b{transform:translate(-22%,-50%);border-color:var(--r6-accent)}
.sheet .r6-pivot .r6-run.crest{border-top:.089em solid var(--r6-accent);padding-top:.5em;text-wrap:balance}
.sheet .r6-pivot[data-treatment=side] .r6-run.crest{font-size:1.16em}
.sheet .r6-pivot .r6-later{display:grid;gap:.54em}
.sheet .r6-pivot[data-treatment=stage] .r6-run.crest{padding:.5em .15em 0 0}
.sheet .r6-listed .r6-set{display:grid;grid-template-columns:repeat(var(--r6-grid),minmax(0,1fr));gap:.68em 1.1em;align-items:start}
.sheet .r6-listed .r6-set .enumerand{font-weight:690;padding:.56em .12em .16em .92em;border-top:.07em solid var(--r6-accent);line-height:1.33;text-indent:-.89em;text-wrap:balance}
.sheet .r6-listed .r6-set .enumerand::first-letter{font-size:.68em;color:var(--r6-accent)}
.sheet .r6-listed .r6-run.head{text-align:right;color:var(--r6-main)}
.sheet .r6.r6-plain .r6-run{border:none;padding:0;font-size:1em;text-align:left;line-height:1.42;font-weight:480;color:inherit}
.sheet .r6.r6-plain .r6-run:is(.stem.short,.value,.after,.crest,.head){color:var(--r6-main);font-weight:670}
@media(max-width:1024px){
 #stage.reading .sheet .r6 :is(.r6-example-field,.r6-staves,.r6-bound,.r6-change,.r6-aside,.r6-set,.r6-echo){display:grid;grid-template-columns:minmax(0,1fr);gap:.6em}
 #stage.reading .sheet .r6 :is(.r6-change,.r6-bound,.r6-echo){border-left:.1em solid var(--r6-accent);padding-left:.7em}
 #stage.reading .sheet .r6 :is(.r6-bond,.r6-inset,.r6-bridge){display:none}
 #stage.reading .sheet .r6 .r6-change .r6-run{font-size:1.4em;text-align:left}
 #stage.reading .sheet .r6 .r6-run.run+.r6-run.run::before,#stage.reading .sheet .r6 .r6-stave::before{display:none}
}
`;
