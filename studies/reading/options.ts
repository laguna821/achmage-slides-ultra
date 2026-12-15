type Part={owner:number;i:number;weight:number;kind:string};
const weight=(pieces:Part[])=>pieces.reduce((mass,x)=>mass+x.weight,0);
const fullWidth=new Set(["table","code"]);
const maySeparate=(a:Part,b:Part,attached:Set<number>)=>a.kind!=="heading"&&!attached.has(b.i);
// Decide which source material spans both columns while all identities and
// affiliations are still available. Source markup is emitted after partition.
export function alternatives<T extends Part>(parts:T[],attached:Set<number>,sparse:boolean) {
  const lists:{groups:T[][];shape:string;ratio:number;gain:number}[]=[];
  if(sparse||parts.length<3||parts.some((x,i)=>x.owner!==parts[0].owner||x.i!==parts[0].i+i))return lists;
  const last=parts.at(-1)!;
  const tail=fullWidth.has(last.kind);
  const head=!tail&&fullWidth.has(parts[0].kind);
  if(!head&&!tail)return lists;
  const pair=head?parts.slice(1):parts.slice(0,-1);
  if(pair.some(p=>fullWidth.has(p.kind))||!maySeparate(head?parts[0]:pair.at(-1)!,head?pair[0]:last,attached))return lists;
  const mass=weight(pair);
  const stop=pair.map((p,i)=>({p,i})).slice(1).filter(({p,i})=>maySeparate(pair[i-1],p,attached))
    .sort((a,b)=>Math.abs(weight(pair.slice(0,a.i))*2-mass)-Math.abs(weight(pair.slice(0,b.i))*2-mass))[0];
  if(!stop)return lists;
  const left=pair.slice(0,stop.i),right=pair.slice(stop.i);
  lists.push({groups:head?[[parts[0]],left,right]:[left,right,[last]],shape:head?"s51-cap":"s51-basis",
    ratio:Math.min(64,Math.max(36,Math.round(100*weight(left)/mass))),gain:12});
  return lists;
}
export const css=`
.sheet .s51-basis .s51-card:last-child,.sheet .s51-cap .s51-card:first-child{grid-column:1 / -1}
.sheet .s51-basis .s51-card:first-child{box-shadow:inset .19em 0 var(--accent)}
.sheet .s51-basis .s51-card:last-child table{font-variant-numeric:tabular-nums}
.sheet .s51 :is(.s51-evidence,.s51-table) .v4-values>figcaption,.sheet .doc-board .v4-values>figcaption{font-size:1em;font-weight:700;color:var(--key);margin-block-end:.45em}

.sheet .doc-board.s52-matrix{grid-template-columns:minmax(0,46fr) minmax(0,54fr)}
.sheet .s52-matrix .doc-cell{justify-content:center;padding:1.05em;gap:.36em}
.sheet .s52-matrix table{width:100%;line-height:1.25;table-layout:fixed;font-variant-numeric:tabular-nums;margin:0}
.sheet .s52-matrix caption{caption-side:top;text-align:start;color:var(--key);padding:0 0 .75em;line-height:1.2;letter-spacing:-.025em;font-weight:760;font-size:1.5em}
.sheet .s52-matrix caption span{display:block}
.sheet .s52-matrix caption span+span{margin-top:.62em;font-weight:540;font-size:.56em;letter-spacing:0}
.sheet .s52-matrix :is(td,th){padding:.62em .52em;text-align:end;overflow-wrap:anywhere}
.sheet .s52-matrix tr>:first-child{text-align:start;width:40%}
.sheet .doc-board.s52-matrix table thead th{background:var(--key);color:var(--key-ink)}
.sheet .doc-board.s52-matrix table tbody th[scope=row]{font-weight:680;background:color-mix(in srgb,var(--key) 9%,var(--paper));color:var(--ink)}
.sheet .s52-facets{border-top-color:var(--key)}
.sheet .s52-facets figure.chart{width:100%;margin:0;font-size:max(.85em,18px);padding:.26em .42em;min-height:0}
.sheet .s52-facets figure+figure{border-top:1px solid var(--border)}
.sheet .s52-facets figcaption{font-size:1em;font-weight:720;line-height:1.22;margin:0 0 .27em}
.sheet .s52-facets .chart .bar{font-size:max(.89em,16px);line-height:1.23;grid-template-columns:28% 1fr 22%;padding:.14em 0;gap:.55em}
.sheet .s52-facets .bar strong{font-variant-numeric:tabular-nums}
.sheet .s52-facets .track{height:.42em}
.sheet .s52-facets .bar:nth-of-type(odd) .track i{background:var(--key)}
@media(max-width:840px){#stage.reading .sheet .doc-board.s52-matrix{grid-template-columns:minmax(0,1fr);font-size:clamp(16px,4vw,24px)}}
`;
