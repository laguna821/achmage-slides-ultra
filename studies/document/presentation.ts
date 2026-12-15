import type {TypographyPlan} from "../../src/v4/typography";
export const style50=`
.sheet .registry .cluster header :is(strong,a,em),.sheet .registry aside :is(strong,a,em),.sheet .doc-board th :is(strong,a,em){color:inherit}
.sheet .doc-board{display:grid;gap:clamp(14px,.78em,30px);grid-template-columns:repeat(var(--doc-cols),minmax(0,1fr));font-size:var(--doc-size);line-height:1.42;align-items:stretch}
.sheet .doc-board .doc-pair{display:grid;gap:.8em;grid-template-columns:minmax(0,1fr) minmax(0,1fr)}
.sheet .doc-board .doc-cell{min-width:0;display:flex;flex-direction:column;gap:.62em;padding:.96em 1.12em 1.1em;border:1px solid var(--border);border-top:5px solid var(--accent);background:color-mix(in srgb,var(--paper) 91%,transparent);border-radius:12px;overflow-wrap:anywhere;justify-content:center}
.sheet .doc-cell :is(h1,h2,h3,h4,h5,h6){font-size:1.33em;line-height:1.21;letter-spacing:-.033em;font-weight:780}
.sheet .doc-cell p,.sheet .doc-cell li,.sheet .doc-board li{font-size:1em;line-height:inherit}
.sheet .doc-board.records-feature .doc-cell:first-child{grid-row:span 2;font-size:1.09em;border-color:var(--key)}
.sheet .doc-board .doc-focus,.sheet .doc-board.reading-contrast .doc-cell:first-child{font-weight:710;font-size:1.28em;background:var(--key);color:var(--paper);border:0}
.sheet .doc-board :is(.doc-focus,.doc-cell) :is(strong,a){color:inherit}
.sheet .doc-board :is(.doc-focus,.doc-cell) a{text-decoration:underline}
.sheet .doc-board table{font-size:max(16px,calc(var(--doc-size)*.91))}
.sheet .doc-board :is(th,td){padding-block:var(--doc-pad);overflow-wrap:anywhere}
.sheet .doc-board.record-table th :is(h3,h4,h5,h6){color:inherit;font-size:1.06em}
.sheet .doc-board.record-table th{width:25%}
.sheet .doc-board:is(.scoped-list,.ordered-grid){display:block}
.sheet .doc-board:is(.scoped-list,.ordered-grid)>:is(ul,ol){display:grid;grid-template-columns:repeat(var(--doc-cols),minmax(0,1fr));gap:.74em;margin:0;padding:0}
.sheet .doc-board.scoped-list>:is(ul,ol){grid-template-columns:repeat(2,minmax(0,1fr))}
.sheet .doc-board:is(.scoped-list,.ordered-grid)>:is(ul,ol)>li{padding:1em 1.16em;list-style-position:inside;margin:0;border-radius:12px;border:1px solid var(--border);box-shadow:inset 0 4px var(--accent);background:color-mix(in srgb,var(--paper) 93%,transparent);min-width:0}
.sheet .doc-board.scoped-list>:is(ul,ol)>li.doc-part{grid-row:span var(--doc-rows);background:var(--paper);box-shadow:inset 0 5px var(--accent)}
.sheet .doc-board figure{margin-top:.55em;max-width:100%}
.sheet .doc-board .doc-cell figure{margin:0}
.sheet .doc-board.record-table tr>*{vertical-align:top}
.sheet .doc-board.quotation blockquote figure{margin-top:.8em}
@media(max-width:780px){body.reading .sheet .doc-board.scoped-list>:is(ul,ol)>li.doc-part{grid-row:auto}body.reading .sheet .doc-board .doc-pair,body.reading .sheet .doc-board,body.reading .sheet .doc-board>:is(ul,ol){grid-template-columns:1fr}}
`;
// Keep the highest feasible tested size. An exact final DOM check is
// needed because font hinting and line balancing can be non-monotone.
export function refineTitle(proposals:TypographyPlan[],accept:(candidate:TypographyPlan)=>number){
  const sorted=proposals.slice().sort((a,b)=>a.fontSize-b.fontSize);
  let lo=sorted[0].fontSize,hi=sorted.at(-1)!.fontSize;
  let measured=0,ready=false,best:TypographyPlan|undefined;
  const probe=(fontSize:number)=>{
    const proposal={...sorted[0],fontSize};
    const lines=accept(proposal);measured++;
    ready=lines>0&&lines<=4;
    if(ready){best={...proposal,lines};lo=fontSize+1}
    else hi=fontSize-1;
  };
  probe(hi);
  if(!best&&hi>=lo)probe(lo);
  while(lo<=hi&&measured<7)probe(Math.ceil((lo+hi)/2));
  if(best&&!ready){
    measured++;
    if(accept(best)!==best.lines)best=undefined;
  }
  return {best,measured};
}

export function insideBoard(area:HTMLElement){
  const bounds=area.getBoundingClientRect();
  for(const el of Array.from(area.querySelectorAll<HTMLElement>(".doc-board,.doc-cell,.doc-board :is(figure,p,li,td,th,h1,h2,h3,h4,h5,h6,blockquote)"))){
    const r=el.getBoundingClientRect();
    if(r.width<1||r.height<1||r.left<bounds.left-1||r.top<bounds.top-1||r.bottom>bounds.bottom+1||r.right>bounds.right+1||
      el.scrollWidth>el.clientWidth+1||el.scrollHeight>el.clientHeight+1)return false;
  }
  return true;
}
