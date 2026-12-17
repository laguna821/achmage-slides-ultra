import {solve,plan,type Choice,type Edge} from "../document/planner";

import {taskCss} from "./task-layout";

export const sectionCss=`
.sheet .s51{display:grid;gap:.68em;grid-template-columns:repeat(var(--s51-cols),minmax(0,1fr));font-size:var(--s51-size);line-height:1.41;width:100%;align-items:stretch;min-width:0}
.sheet .s51[style*="--s51-cols:2;"]{grid-template-columns:minmax(0,var(--s51-left)) minmax(0,var(--s51-right))}
.sheet .s51-card{background:color-mix(in srgb,var(--paper) 94%,transparent);border:1px solid var(--border);border-radius:.54em;box-shadow:inset 0 .15em var(--accent);display:flex;flex-direction:column;justify-content:center;gap:.56em;padding:1em .98em .88em;min-width:0}
.sheet .s51-preface .s51-card:first-child{grid-column:1/-1}
.sheet :is(.s51-preface,.s51-siblings,.s51-even) .s51-card{justify-content:flex-start}
.sheet .s51-first .s51-card:first-child{grid-row:1/span 2}
.sheet .s51-last .s51-card:last-child{grid-row:1/span 2;grid-column:2}
.sheet .s51 .s51-part{min-width:0;overflow-wrap:anywhere}
.sheet :is(.s51-message,.s51-message-compare,.s51-message-evidence,.s51-message-source) .s51-card{border:0;box-shadow:none;background:transparent;padding:.18em;gap:.62em}
.sheet .s51 .s51-principal>p{font-size:1.24em;font-weight:740;line-height:1.29;color:var(--key);word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance}
.sheet .s51 .s51-principal~.s51-text>p{max-width:48em}
.sheet .s51-message-compare .s51-table{display:grid;grid-template-columns:minmax(0,44fr) minmax(0,56fr);gap:1em;align-items:center}
.sheet .s51-message-evidence .s51-card{display:grid;grid-template-columns:minmax(0,46fr) minmax(0,54fr);align-items:center;column-gap:1.3em}
.sheet .s51-message-evidence .s51-principal{grid-column:1;grid-row:1;align-self:end}
.sheet .s51-message-evidence .s51-table{grid-column:2;grid-row:1/3}
.sheet .s51-message-evidence .s51-text{grid-column:1;grid-row:2;align-self:start}
@media(max-width:840px){#stage.reading .sheet .s51-message-evidence .s51-card,#stage.reading .sheet .s51-message-compare .s51-table{display:flex;flex-direction:column;align-items:stretch}#stage.reading .sheet .s51-message-evidence .s51-part{align-self:stretch}}
.sheet .s51 .s51-heading :is(h1,h2,h3,h4,h5,h6){font-size:1.38em;letter-spacing:-.034em;line-height:1.21;font-weight:780;color:var(--key);margin:0}
.sheet .s51 .s51-part :is(p,li){font-size:1em;line-height:inherit}
.sheet .s51 .s51-part>:is(ol,ul,p,pre,blockquote,table){margin:0}
.sheet .s51 .s51-part>:is(ol,ul){padding-inline-start:1.23em}
.sheet .s51 .s51-part li+li{margin-top:.19em}
.sheet .s51 .s51-part table{font-size:max(16px,.85em);table-layout:fixed;width:100%;line-height:1.3;font-variant-numeric:tabular-nums}
.sheet .s51 .s51-part :is(th,td){padding:.43em .54em;white-space:normal;overflow-wrap:anywhere}
.sheet .s51 .s51-part th :is(strong,a,em){color:inherit}
.sheet .s51-evidence figure{max-width:100%;margin:.7em 0 0}
.sheet .s51-table :is(figure,.viz-grid){max-width:100%;margin:.55em 0 0}
.sheet .s51 .s51-table figure.chart{font-size:max(16px,.75em);min-height:0}
.sheet .s51 :is(figure.viz svg,figure.diagram svg){width:100%;height:auto}
.sheet .s51 .s51-heading+.s51-part{border-top:1px solid var(--border);padding-top:.58em}
.sheet .s51 .s51-part.s51-quote blockquote{margin-inline:0}
.sheet.hallym .s51-card{border-radius:.18em}
.sheet.spectrum .s51-card{border-radius:1em .22em}
.sheet.bloom .s51-card{border-radius:1em}
.sheet .s51 .s51-code pre{font-size:max(16px,.82em);padding:.74em .86em;line-height:1.36;white-space:pre-wrap;overflow-wrap:anywhere;tab-size:4;max-height:none;overflow:visible}
.sheet .s51 .s51-code code{font-size:inherit;white-space:inherit;word-break:normal}
.sheet .s51 .s51-quantity{white-space:nowrap;font-variant-numeric:tabular-nums}
.sheet .s51 .s51-image img.asu-media{display:block;width:auto;max-height:350px;max-width:100%;height:auto;object-fit:contain;margin:auto}
.sheet .s51-stack .s51-card{box-shadow:inset .15em 0 var(--accent);border-radius:.12em .54em .54em .12em}
@media(max-width:840px){#stage.reading .sheet .s51[style]{grid-template-columns:1fr}#stage.reading .sheet .s51 .s51-card{grid-area:auto;font-size:clamp(16px,4vw,26px)}#stage.reading .sheet .s51-quantity{white-space:normal}}
${taskCss}
`;
function overlap(a:DOMRect,b:DOMRect){
  return Math.min(a.right,b.right)-Math.max(a.left,b.left)>1.5&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1.5;
}
// Measure live content rather than treating the card's painted background as
// occupied. Only sibling rectangles are compared. Descendant overlap is normal.
export function geometry(area:HTMLElement){
  const board=area.querySelector<HTMLElement>(".s51");
  if(!board)return {cost:0};
  const outer=area.getBoundingClientRect();
  const cards=Array.from(board.querySelectorAll<HTMLElement>(".s51-card"));
  const visible:DOMRect[]=[],groups:DOMRect[]=[];
  let voids=0;
  for(const card of cards){
    const r=card.getBoundingClientRect();
    if(groups.some(x=>overlap(r,x)))return;
    groups.push(r);
    let used=0;
    for(const child of Array.from(card.querySelectorAll<HTMLElement>(".s51-part"))){
      const s=child.getBoundingClientRect();
      if(s.width<1||s.height<1||s.left<r.left-1||s.right>r.right+1||s.top<r.top-1||s.bottom>r.bottom+1||visible.some(x=>overlap(s,x)))return;
      visible.push(s);used+=s.height;
    }
    voids+=Math.max(0,.54-used/r.height);
  }
  for(const el of Array.from(board.querySelectorAll<HTMLElement>(".s51-card,.s51-part,li,pre,p,img,table,td,th,h3,h4,h5,h6,figure,.viz-grid"))){
    const r=el.getBoundingClientRect();
    if(r.width<1||r.height<1||r.left<outer.left-1||r.right>outer.right+1||r.top<outer.top-1||r.bottom>outer.bottom+1||
      el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)return;
    if(el.tagName==="IMG"&&Number(el.dataset.nativeWidth)*.52>r.width+1)return;
  }
  return {cost:Math.round(60*voids/groups.length)};
}
export function allocate(source:Choice[][],prior:string[],probe:(html:string,start:number)=>number|undefined,global:boolean,breaks:number[],together:number[],area:HTMLElement,
  compose:(baseline:Edge[])=>Choice[][],enabled:boolean):Edge[]{
  const baseline=plan(source,prior,probe,global,breaks,together);
  if(!enabled||!global)return baseline;
  const map=compose(baseline);
  if(map.every((list,i)=>list.length===source[i].length&&list.every((x,j)=>source[i][j]===x)))return baseline;
  const edges=map.map((choices,i)=>{
    const available:Edge[]=[];
    const priority=choices.slice().sort((a,b)=>Number(!!b.figure)-Number(!!a.figure)||b.end-a.end||b.benefit-a.benefit);
    const unique=<T>(key:(c:Choice)=>T)=>priority.filter((e,j)=>priority.findIndex(x=>key(e)===key(x))===j);
    const probes=[...new Set([...priority.slice(0,3),...unique(c=>c.end).slice(0,3),...unique(c=>c.shape).slice(0,2),...priority])].slice(0,8);
    for(const option of probes){
      const fill=probe(option.html,i);
      if(fill===undefined)continue;
      const placed=geometry(area);if(!placed)continue;
      const cost=139+option.cost+placed.cost+Math.round(136*Math.max(0,.38-fill))+
        (together.includes(option.end)?72:0)-Math.min(option.benefit,142)-(breaks.includes(option.end)?8:0);
      available.push({...option,cost,measured:probes.length});
    }
    const fallback=available.some(e=>e.figure)?215:available.length?112:0;
    available.push({start:i,end:i+1,shape:"",cost:fallback});
    return available;
  });
  return solve(edges,prior);
}
