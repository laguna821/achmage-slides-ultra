import type {Indexed} from "../section/ownership";
import type {Block} from "../../src/v2/source";
import type {Design} from "../../src/v2/presets";
import type {FigureBook} from "../../src/v2/edits";
import {isParagraph} from "../../src/v2/prose";
import {diagrams} from "../../src/v2/figures";

type Window = {
  group:Indexed; first:number; fence:number; limit:number; buffered:string;
  protectedAt:(index:number)=>boolean;
};
// A section index describes headings. It cannot prove that the parser did
// not flatten a list or quote around a heading, paragraph or fence.
const clear=(b:Block)=>b.node?.source.tokenLevel===0&&!b.restricted&&!b.superseded&&!b.media?.length&&!b.clips?.length;

// Admit a whole direct run, or one immediately following complete sibling.
// The native cursor bounds the lookahead. A selected successor owns its turn.
function context({group:g,first,fence,limit,buffered,protectedAt}:Window){
  const tree=g.sectionIndex,blocks=g.blocks,b=blocks[fence];
  if(!tree||!g.structure50||!g.semantic||g.semantic.provisional||g.semantic.duplicate||
     g.cover||g.headingClips?.length||g.headingMedia?.length||g.heading.startsWith("<h1>")||
     (g.heading&&g.headingSource?.tokenLevel!==0)||
     b.kind!=="code"||b.node?.source.token!=="fence"||!clear(b)||blocks[first-1]?.readWithNext)return;
  const owner=tree.owners[fence];
  const section=tree.headings.find(x=>x.index===owner);
  if(owner>=0&&(!section||!clear(blocks[owner])))return;
  const end=section?.directEnd??tree.headings[0]?.index??blocks.length;
  if(first!==fence&&first!==Math.max(0,owner))return;
  const sibling=section&&section.end===end&&fence+1===end?
    tree.headings.find(x=>x.index===end&&x.parent===section.parent&&x.level===section.level&&x.end===x.directEnd):undefined;
  const stop=sibling?.end??end;
  if(stop>limit||blocks[stop-1]?.readWithNext||
     g.structure50.charts.some(p=>p.first<stop&&p.last>=first))return;
  let before="",after="",paragraphs=0;
  for(let j=first;j<stop;j++){
    if(j===fence)continue;
    const x=blocks[j];
    if(tree.owners[j]!==((sibling&&j>=end)?sibling.index:owner)||!clear(x)||protectedAt(j)||x.kind!=="flow")return;
    if(x.node!.source.token==="paragraph_open"&&isParagraph(x.html))paragraphs++;
    else if(x.node!.source.token!=="heading_open"||j!==owner&&j!==sibling?.index)return;
    if(j<fence)before+=x.html;
    else after+=x.html;
  }
  if(!paragraphs||sibling&&sibling.end===sibling.index+1)return;
  const heading=first===0&&g.heading?'<div class="headline">'+g.heading+'</div>':"";
  // Reject partial, transformed and already-captioned runs. Reuse all inline
  // formatting literally, including any links and emphasis in the buffer.
  if(buffered!==heading+before)return;
  return {code:b.text,after,stop};
}

function readable(area:HTMLElement,minimum:number){
  const svg=area.querySelector<SVGSVGElement>("figure.diagram[data-figure]>svg");
  if(!svg)return false;
  const bounds=svg.getBoundingClientRect(),win=area.ownerDocument.defaultView!;
  const labels:DOMRect[]=[];
  for(const t of Array.from(svg.querySelectorAll<SVGTextContentElement>("text,tspan"))){
    if(!t.textContent?.trim()||t.closest("defs,marker,clipPath,mask"))continue;
    const r=t.getBoundingClientRect(),m=t.getScreenCTM();
    if(!m||!r.height||!r.width||r.left<bounds.left-1||r.right>bounds.right+1||
       r.top<bounds.top-1||r.bottom>bounds.bottom+1||
       !(parseFloat(win.getComputedStyle(t).fontSize)*Math.hypot(m.c,m.d)>=minimum))return false;
    if(t.localName==="text"){
      if(labels.some(a=>Math.min(r.right,a.right)-Math.max(r.left,a.left)>1&&
        Math.min(r.bottom,a.bottom)-Math.max(r.top,a.top)>1))return false;
      labels.push(r);
    }
  }
  return labels.length>0;
}

// Price the surrounding source on the same flex surface before asking the
// native renderer for a picture. Nothing is registered on the real book yet.
export async function besideDiagram(w:Window,book:FigureBook,page:number,id:string,d:Design,
  area:HTMLElement,capacity:number,trial:(html:string)=>boolean){
  const span=context(w);
  if(!span||!trial(w.buffered+span.after))return;
  const gap=parseFloat(area.ownerDocument.defaultView!.getComputedStyle(area).rowGap);
  const used=area.lastElementChild!.getBoundingClientRect().bottom-
    area.firstElementChild!.getBoundingClientRect().top+gap;
  if(!(used>0&&used<=capacity*.5))return;
  const staged=book.trial();
  const entry=await staged.add({family:"mermaid",code:span.code,labels:[]},w.group.heading,span.code,page);
  if(entry.hidden)return;
  const height=Math.floor(capacity-used)-4;
  let pictures:ReturnType<typeof diagrams>;
  try{pictures=diagrams(entry.source,id,d.font,d.base,d.width,height)}
  catch{return}
  if(pictures.length!==1||pictures[0].detail)return;
  const pic=pictures[0];
  const target=Math.max(18,d.base*.72);
  // The diagram renderer reports its intrinsic viewBox at a 16px label.
  // Limit magnification of tiny diagrams, never shrink to evade detail pages.
  const h=Math.min(height,Math.ceil(pic.minimum.height*2.25*d.base/16));
  if(16*Math.min(d.width/pic.minimum.width,h/pic.minimum.height)<target)return;
  const figure=new DOMParser().parseFromString(pic.html,"text/html").body.firstElementChild as HTMLElement;
  figure.dataset.figure=entry.key;
  figure.style.height=h+"px";
  const html=w.buffered+figure.outerHTML+span.after;
  if(trial(html)&&readable(area,target))return {html,staged,last:span.stop-1};
}
