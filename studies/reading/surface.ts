import {compareFocus} from "./physical";
import type {Choice, Edge} from "../document/planner";
import type {DocumentGroup} from "../document/ownership";
import {trialSize} from "./prose/view";
import {sourceFlags} from "./task-tree";

type Anchor={block:number;whole:string;from:number;to:number};
export type Optics={block:number;from:number;to:number;size:number;weight:number;rest:number;restWeight:number;prominent:boolean};
const compact=(x:string)=>x.replace(/\s+/gu,"");

// Keep a source-side index only for the lifetime of this group. Neither
// the chosen template nor its role labels supply the words to be measured.
export function sourceAnchors(g:DocumentGroup):Anchor[]{
  const targets:Anchor[]=[];
  for(const [block,b] of g.blocks.entries()){
    if(b.kind!=="flow"||b.media?.length||b.clips?.length||b.superseded||sourceFlags(b).fixed||
      b.node?.source?.token!=="paragraph_open"||b.node.source.tokenLevel!==0)continue;
    const u=b.semantics?.graph?.units;
    if(!u?.length||u.length<2||u.some(x=>x.item!==undefined||x.parent!==undefined||x.owner!==undefined))continue;
    const whole=compact(u.map(x=>x.value).join(""));
    if(!whole||whole.length>1200||!/[가-힣]/u.test(whole))continue;
    const emphasis=b.semantics?.spans.flatMap(s=>s.inline.filter(x=>x.kind==="emphasis"))??[];
    // Occurrence in the ordered source, never a fuzzy substring in another block.
    const close=u.at(-1)!;
    const mark=emphasis.length===1?emphasis[0]:undefined;
    const from=mark?u.reduce((n,x)=>n+compact(x.value.split("").filter((_,i)=>x.roots[i]<mark.start).join("")).length,0):
      whole.length-compact(close.value).length;
    const to=mark?from+compact(mark.value).length:whole.length;
    if(to<=from||to>whole.length||mark&&whole.slice(from,to)!==compact(mark.value))continue;
    targets.push({block,whole,from,to});
  }
  return targets;
}
export function measureFocusAt(area:HTMLElement,targets:readonly Anchor[],start:number,end:number):Optics[]{
  const requested=targets.filter(x=>x.block>=start&&x.block<end);
  if(!requested.length)return [];
  const doc=area.ownerDocument,walker=doc.createTreeWalker(area,4);
  const runs:{p:HTMLElement;lo:number;hi:number;node:Text}[]=[];
  let hay="";
  for(let x=walker.nextNode();x;x=walker.nextNode()){
    const p=x.parentElement;
    if(!p||p.closest("script,style,svg,template,[hidden]"))continue;
    const v=compact(x.nodeValue??"");if(!v)continue;
    runs.push({p,lo:hay.length,hi:hay.length+v.length,node:x as Text});hay+=v;
  }
  const result:Optics[]=[];
  const range=doc.createRange();
  for(const {whole,block,from,to} of requested){
    const offset=hay.indexOf(whole);
    if(offset<0||hay.lastIndexOf(whole)!==offset)continue;
    let size=Infinity,weight=Infinity,rest=0,restWeight=0,visible=true;
    for(const {p,lo,hi,node} of runs){
      if(hi<=offset||lo>=offset+whole.length)continue;
      const css=doc.defaultView!.getComputedStyle(p);
      range.selectNodeContents(node);
      const r=range.getBoundingClientRect();
      if(!r.width||!r.height||css.visibility!=="visible"||css.opacity==="0"){visible=false;break}
      const px=parseFloat(css.fontSize),w=parseFloat(css.fontWeight)||400;
      if(hi>offset+from&&lo<offset+to){size=Math.min(size,px);weight=Math.min(weight,w)}
      if(lo<offset+from||hi>offset+to){rest=Math.max(rest,px);restWeight=Math.max(restWeight,w)}
    }
    if(visible&&Number.isFinite(size)&&rest)result.push({block,from,to,size,weight,rest,restWeight,
      prominent:size>=rest*1.1||size>=rest*.96&&weight>=restWeight+100});
  }
  return result;
}
export function preservesFocus(prior:readonly Optics[],now:readonly Optics[]){
  return compareFocus([{optics:prior}],[{optics:now}]).every(d=>d.state==="preserved");
}
// A heading, link or neighbouring emphasis cannot grant a promotion. Only
// a physically verified closing treatment with a source proof is a reference.
export function references(rows:readonly (readonly Edge[])[]){
  const refs=new Map<number,Optics[]>();
  for(const row of rows)for(const e of row){
    if(e.end!==e.start+1||e.verdict?.status==="protected"||e.verdict?.status==="violation"||
      !e.links?.length||e.composition?.option||!["coda","examples","parallels","pivot"].includes(e.composition?.kind??""))continue;
    const strong=e.optics?.filter(x=>x.prominent);
    if(strong?.length&&!refs.has(e.start))refs.set(e.start,strong);
  }
  return refs;
}
export function focusDebt(e:Edge,refs:ReadonlyMap<number,Optics[]>,tied:(n:number)=>boolean){
  let lost=0;
  for(let j=e.start;j<e.end;j++){
    const ref=refs.get(j);
    if(!ref||j>e.start&&tied(j)||j+1<e.end&&tied(j+1))continue;
    const now=e.optics??e.sheets?.flatMap(x=>x.optics??[])??[];
    if(!preservesFocus(ref,now))lost++;
  }
  return lost;
}

export type MeasureContext={
  probe:(html:string,start:number)=>number|undefined; area:HTMLElement; count:()=>void;
  refine?:(c:Choice,trial:(html:string)=>boolean)=>string|undefined;
  observe?:(start:number,end:number,node:HTMLElement)=>Optics[];
};
export function measureSurface(candidate:Choice,ctx:MeasureContext){
  // Never mutate the proposal. A failed fit restores the previous live
  // markup before either costing it or using it as a source reference.
  const c={...candidate,composition:candidate.composition&&{...candidate.composition}};
  const trial=(html:string,start:number)=>{ctx.count();return ctx.probe(html,start)};
  let fill=trialSize(c,trial,c.start,undefined,ctx.area);
  if(fill===undefined||!Number.isFinite(fill))return;
  if(!c.composition&&ctx.refine&&!c.retained&&!c.figure&&!c.claims?.length){
    const initial=fill;
    let current=c.html;
    const fit=(html:string)=>{
      const f=trial(html,c.start);current=html;
      if(f===undefined||!Number.isFinite(f))return false;
      fill=f;return true;
    };
    const changed=ctx.refine(c,fit);
    if(changed)c.html=changed;
    if(current!==c.html&&!fit(c.html))return;
    if(!changed)fill=initial;
  }
  return {choice:c,fill,optics:ctx.observe?.(c.start,c.end,ctx.area)};
}
