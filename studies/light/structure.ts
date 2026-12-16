import {denseOptions} from "../../src/v5/density";
import {bodyMinimum,keepUnits} from "../../src/v4/typography";
import type {SourceOption} from "../../src/v6/frontier";
import {structural} from "./contracts";
type Context=Parameters<typeof denseOptions>[0];
type Piece={from:number;end:number;heads:number;lines:{html:string;index:number;heading:boolean}[]};

// Ownership comes from the original block sequence. This does not compare
// facts, reorder paragraphs or demand a chart to compose a page.
function sections(c:Context){
  const pieces:Piece[]=[];
  for(let i=c.start;i<c.blocks.length&&i<c.start+16;i++){
    const b=c.blocks[i];
    if(!c.mayCompose(i)||b.kind!=="flow"||b.restricted||b.media?.length||b.clips?.length||
      b.semantics?.graph?.callout||"lightReadings" in b||b.html.includes("<img")||b.html.includes("<svg"))break;
    const heading=b.html.startsWith("<h");
    if(!heading&&!b.html.startsWith("<p"))break;
    const last=pieces.at(-1);
    if(heading&&last?.lines.at(-1)?.heading)break;
    if(!last||heading||last.lines.length>=3)pieces.push({from:i,end:i+1,heads:+heading,lines:[]});
    const part=pieces.at(-1)!;
    part.lines.push({html:keepUnits(b.html),index:i,heading});part.end=i+1;
  }
  if(pieces.at(-1)?.lines.at(-1)?.heading)pieces.pop();
  return pieces;
}
export function sectionOptions(c:Context,limit:number,s:object):SourceOption[]{
  if(!structural(s)||limit<=0||c.tableHandle)return [];
  const items=sections(c);
  if(items.length<2)return [];
  const width=c.design.width,base=c.design.base,floor=bodyMinimum(base);
  const plans:SourceOption[]=[];
  // The interest of a section is its heading and all following dependent
  // paragraphs. A two-track row shares its height, never its title.
  for(const n of [4,3,2]){
    if(n>items.length)continue;
    const use=items.slice(0,n),end=use[n-1].end;
    for(const size of [...new Set([Math.round(base*1.4),Math.round(base*1.22),base,floor])]){
      for(const first of n===3?[12,6]:[6]){
        if(plans.length>=limit)return plans;
        const columns=n===3?(first===12?[12,6,6]:[6,6,12]):use.map(()=>6);
        let row=0,used=0;
        const tracks=use.map((piece,i)=>{
          const col=columns[i],w=(width+14)*col/12-14;
          const fits=piece.lines.map(line=>{
            const px=line.heading?Math.round(size*1.24):size;
            const shape=c.measures.shape(c.measures.read(line.html),px,line.heading?780:460,true);
            const fit=shape.fit(w-2*size);
            return {height:Math.ceil(px*fit.lineCount*1.48+.35*size),width:fit.maxLineWidth+2*size};
          });
          const t={row,width:w,requiredWidth:Math.max(...fits.map(f=>f.width)),
            requiredHeight:fits.reduce((a,b)=>a+b.height,1.5*size),height:0};
          used+=col;if(used===12){row++;used=0}
          return t;
        });
        const bands=Array.from({length:row},(_,i)=>Math.max(...tracks.filter(t=>t.row===i).map(t=>t.requiredHeight)));
        const height=bands.reduce((x,y)=>x+y)+14*(row-1);
        if(height>c.available||tracks.some(t=>t.requiredWidth>t.width+1))continue;
        for(const t of tracks)t.height=bands[t.row]+(c.available-height)/row;
        const loss=tracks.reduce((x,t)=>x+t.width*(t.height-t.requiredHeight),0)/(width*c.available);
        plans.push({kind:"source",family:"source",end,units:use.length,rows:row,shape:columns.join("-"),
          grammar:"source-sections",key:"sections/"+end+"/"+size+"/"+first,size,floor:size===floor,tracks,
          priority:Math.round(1090-180*loss+(size-base)*2+use.reduce((a,p)=>a+Math.min(2,p.lines.length-p.heads)*p.heads,0)*12),
          build(){
            const cells=use.map((piece,i)=>{
              const text=piece.lines.map(l=>l.html.replace(/^<([a-z0-9]+)/i,'<$1 data-read-index="'+l.index+'"')).join("");
              return '<div class="v4-cell note" style="grid-column:span '+columns[i]+';--unit:'+size+'px">'+text+'</div>';
            });
            return '<article class="v4-source v5-dense" data-grammar="source-sections" style="--body-size:'+size+'px">'+cells.join("")+'</article>';
          }});
      }
    }
  }
  return plans;
}

// Compute custody from rendered source anchors, independently of candidate
// grammar. Only charge a boundary if siblings have their own visible titles.
// This lets the solver keep a whole heading subtree together when it fits
// without vetoing the ordinary fallback for long sections.
export function ownershipCost(area:Element){
  const marks=Array.from(area.querySelectorAll("[data-read-index]"));
  const heading=marks.filter(x=>x.tagName.length===2&&x.tagName.startsWith("H"));
  if(heading.length<2)return 0;
  const groups=new Map<Element,Set<Element>>();
  let parent:Element|undefined;
  for(const x of marks){
    if(heading.includes(x))parent=x;
    if(!parent)continue;
    const cell=x.closest(".v4-cell");
    if(!cell)continue;
    const owners=groups.get(parent)??new Set<Element>();
    owners.add(cell);groups.set(parent,owners);
  }
  let extra=0;
  for(const cells of groups.values())extra+=Math.max(0,cells.size-1);
  return Math.round(135*extra/heading.length);
}
