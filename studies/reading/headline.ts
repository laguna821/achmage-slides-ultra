import type {TypographyPlan} from "../../src/v4/typography";

// overflow-wrap:anywhere can put an intact-looking box around a broken
// word. Inspect the styled text on the same trial, without changing its DOM
// or disabling emergency wrapping in the narrow reading view.
export function titleLines(display:HTMLElement,plan:TypographyPlan,lineStarts?:number[]){
  const title=display.firstElementChild??display;
  const frame=display.getBoundingClientRect(),box=title.getBoundingClientRect();
  const left=Math.max(frame.left,box.left),right=Math.min(frame.right,box.right);
  const step=plan.fontSize*plan.lineHeight,lines=Math.round(box.height/step);
  if(right<=left||lines<1||lines>4||title.scrollWidth>title.clientWidth+1)return 0;

  const doc=title.ownerDocument,range=doc.createRange();
  const nodes=doc.createTreeWalker(title,NodeFilter.SHOW_ELEMENT|NodeFilter.SHOW_TEXT);
  let node:Node|null,center:number|undefined,visible=false;
  let offset=0,row:number|undefined;
  const area=lineStarts?display.closest(".area")?.getBoundingClientRect():undefined;
  while((node=nodes.nextNode())){
    if(node.nodeName==="BR"||node.nodeName==="WBR")center=undefined;
    if(node.nodeType!==3)continue;
    const text=node.nodeValue??"";
    // Keep the row across adjacent inline tags (including links). Spaces,
    // explicit break opportunities and ordinary hyphens can start a new row.
    let end=0;
    for(const word of text.matchAll(/[^\t\n\f\r \u200b\u00ad\u2010/-]+/gu)){
      if(word.index!==0)center=undefined;
      end=word.index+word[0].length;
      range.setStart(node,word.index);
      range.setEnd(node,end);
      for(const r of Array.from(range.getClientRects())){
        if(r.width<=0||r.height<=0)continue;
        const y=(r.top+r.bottom)/2;
        // Different fonts and bidi runs can have several rects on one row.
        if(r.left<left-1||r.right>right+1||
           (center!==undefined&&Math.abs(center-y)>step/2))return 0;
        if(area&&(r.top<area.top-1||r.bottom>area.bottom+1))return 0;
        if(lineStarts&&(row===undefined||Math.abs(row-y)>step/2)){
          lineStarts.push(offset+word.index);
          row=y;
        }
        center=y;
        visible=true;
      }
    }
    if(end<text.length)center=undefined;
    offset+=text.length;
  }
  return visible?lines:0;
}
