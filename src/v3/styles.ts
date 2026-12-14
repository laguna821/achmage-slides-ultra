import { compositionCss } from "./compositionStyles";
// Use the four themes' existing paper, key, accent, ink and border tokens.
export const semanticCss =
  compositionCss +
  `
.sheet .study{display:grid;grid-template-columns:minmax(0,7fr) minmax(0,5fr);gap:1.6em;align-items:center;line-height:1.5}
.sheet .study>div p+p{margin-top:.56em}
.sheet .study>div p:first-child{font-weight:640;font-size:1.18em;letter-spacing:-.025em}
.sheet .study aside{background:var(--card);font-size:1.08em;border-top:6px solid var(--accent);padding:1em 1.12em;border-radius:0 0 18px 18px}
.sheet .study.focus{grid-template-columns:minmax(0,4fr) minmax(0,7fr)}
.sheet .study.focus aside{font-size:1em}
.sheet.hallym .study aside{border-radius:0}
.sheet .flow-set{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:28px 40px}
.sheet .flow-set article{border:1px solid var(--border);background:var(--card);padding:12px 22px;border-radius:22px}
.sheet.hallym .flow-set article{border-radius:4px}
.sheet .flow-set .evidence{padding:3px 0 3px 16px;font-size:1em;line-height:1.3}
.sheet .flow-set .diagram{margin:0}
.sheet :is(.clusters,.schema-map,.branch-list){display:grid;gap:20px;align-items:stretch}
.sheet .cluster,.sheet .schema-map>div,.sheet .branch-list>div{min-width:0;background:var(--card);border-radius:20px;padding:.64em 1em;border:1px solid var(--border)}
.sheet.hallym :is(.cluster,.schema-map>div,.branch-list>div){border-radius:4px}
.sheet .cluster :is(p,li,ul){margin:0}
.sheet .cluster header,.sheet .cluster-title{font-weight:750;font-size:1.12em;line-height:1.22;letter-spacing:-.02em;border-bottom:.16em solid var(--accent);padding-bottom:.44em}
.sheet .cluster ul{font-size:max(16px,.93em);line-height:1.36;padding:.44em 0 0 1.15em}
.sheet .cluster li{padding-block:.09em}
.sheet .cluster li::marker{color:var(--accent)}
.sheet .branch-list,.sheet .schema-map{grid-template-columns:repeat(auto-fit,minmax(28%,1fr));line-height:1.35}
.sheet .schema-map>div{border-top:5px solid var(--accent);font-size:1.08em;font-weight:680}
.sheet .schema-map>div:first-child,.sheet .cluster:first-child header{color:var(--key)}
.sheet .tiles[data-grammar=feature]>.item:first-child{border-inline-start:.25em solid var(--accent)}
.sheet .tiles[data-grammar=matrix] .item{font-variant-numeric:tabular-nums;justify-content:flex-start}
.sheet .area :is(p,li,.item-copy,td,th){line-break:strict;text-wrap:pretty}
`;
export const readingCss = `
@media screen and (max-width:1024px){
#stage.reading{display:block;overflow-x:hidden;scroll-padding-block:12px 80px;padding-bottom:85px}
#stage.reading .slide,#stage.reading .slide>.sheet{transform:none!important;margin:0 0 12px;width:100%;height:auto;min-height:0}
#stage.reading .sheet{padding:26px clamp(16px,5vw,46px);box-sizing:border-box;font-size:18px;line-height:1.55}
#stage.reading .sheet .area{position:static;width:auto;height:auto;gap:18px;display:flex;max-width:100%;justify-content:flex-start}
#stage.reading .area :is(.tiles,.pair,.prose,.study,.flow-set,.clusters,.branch-list,.schema-map,.illustrated){display:flex;flex-direction:column;align-items:stretch;gap:14px;font-size:1em}
#stage.reading .area :is(.item,.lead,.hero,.preface,.cluster,.branch-list>div,.prose>div,.prose p,blockquote){min-height:0;min-width:0;width:auto;max-width:100%;font-size:1em;line-height:1.5}
#stage.reading .area .item{padding-block:16px}
#stage.reading .area :is(h1,h2,h3,h4,h5,h6){font-size:clamp(23px,6vw,39px);line-height:1.18;letter-spacing:-.02em;max-width:100%}
#stage.reading .area :is(.hero,.lead){font-size:1.35em;padding:18px 0}
#stage.reading .area :is(.hero,.lead) h1{font-size:clamp(30px,9vw,64px)}
#stage.reading .sheet :is(.running,.folio){position:relative;inset:auto;margin-block:10px;width:auto;max-width:100%;font-size:13px}
#stage.reading .area [style*="translate("]:not(svg *){transform:none!important}
#stage.reading .area table{display:block;overflow:auto;max-width:100%;width:100%;font-size:16px;table-layout:auto;overscroll-behavior-inline:contain}
#stage.reading .area :is(th,td){min-width:7em;font-size:1em;white-space:normal}
#stage.reading .area tr>:first-child{position:sticky;left:0;z-index:1;background:var(--paper);color:var(--ink);border-right:1px solid var(--border)}
#stage.reading .area :is(pre,figure,.record,.chart){max-width:100%;min-width:0;width:100%;height:auto;overflow:auto;font-size:16px;box-sizing:border-box;margin:0}
#stage.reading .area .diagram svg{width:100%;height:auto;max-height:80vh}
#stage.reading .area img{height:auto;max-height:66vh}
#stage.reading .area .bar{grid-template-columns:minmax(0,1fr) minmax(0,1fr) minmax(0,1fr)}
#tray{max-width:calc(100vw - 12px);overflow-x:auto;justify-content:safe center}
#tray>*{flex-shrink:0}
}
`;
