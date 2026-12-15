import type {Block} from "../v2/source";
import {phrases} from "../v2/prose";
import {bodyMinimum,keepUnits} from "../v4/typography";
import {tableLayout,type measurementSession} from "../v4/measurement";
import {record} from "../v4/compose";
import {rowsAtFloor,fitEvidence} from "./measure";
import type {Design} from "../v2/presets";

// Resolve non-text ownership before a page planner can consume a prefix.
// Visual runs follow the same Markdown boundaries as collect(). A table
// bridges its explanation and the adjacent visual, regardless of origin.
export function visualOwners(blocks:Block[],isMark:(b:Block)=>boolean,isText:(b:Block)=>boolean){
 const taken=new Set<number>();
 for(const [i,b] of blocks.entries()){
  if(!isMark(b)&&!(b.kind==="code"&&/^(?:mermaid|pele)$/.test(b.lang))&&
   !(b.kind==="table"&&b.node?.observation?.axis))continue;
  taken.add(i);
  let table=b.kind==="table";
  for(let j=i-1;j>=Math.max(0,i-11);j--){
   const v=blocks[j];
   if(!table&&v.kind==="table")table=true;
   else if(!isText(v)||v.media?.length)break;
   taken.add(j);
  }
 }
 return taken;
}

type Grid=Extract<Block,{kind:"table"}>;
type Content={
 from:number;to:number;heading:string;
 role:"quote"|"claim"|"conclusion"|"question"|"list"|"note";
 html:string;lines:string[];
}|{from:number;to:number;role:"table";block:Grid;note:string};
type Window={
 blocks:Block[];start:number;design:Design;measures:ReturnType<typeof measurementSession>;
 project?:boolean;
 available:number;mayCompose:(index:number)=>boolean;id:(index:number)=>string;
 advance:(html:string)=>number;tableNote:(block?:Block)=>string;
 tableHandle?:{index:number;tag:string};
};
type Cell={columns:number;height:number;px:number;table?:number[];minWidth?:number};
type Band={cells:Cell[];height:number};
type Bound={bands:Band[];height:number;loss:number};
type Plan=Bound&{size:number;end:number;score:number};
const gap=14;
const partitions=[[12],[5,7],[7,5],[6,6],[4,4,4],[4,8],[8,4],[3,5,4],[4,5,3]];

// The source is the owner. Headings travel with their first child and lists
// retain their ordinal. A visual edit or an explicit figure is a boundary.
function readingUnits(c:Window) {
 const items:Content[]=[];
 let heading="",from=c.start;
 const floor=bodyMinimum(c.design.base);
 const capacity=3*Math.ceil(c.available/(floor*2.55));
 for(let i=c.start;i<c.blocks.length&&items.length<capacity;i++){
  const b=c.blocks[i];
  if(!c.mayCompose(i)||b.media?.length||b.kind==="code")break;
  if(b.kind==="table"){
   if(heading||!b.rows.length||b.rows.length>rowsAtFloor(c.available)||b.head.length>16||
    b.rows.some(row=>row.length!==b.head.length)||items.some(t=>t.role==="table"))break;
   const note=c.tableNote(c.blocks[i+1]);
   if(note){
    if(!c.mayCompose(i+1)||c.blocks[i+1].media?.length)break;
    i++;
   }
   items.push({from,to:i,role:"table",block:b,note});
  }else if(b.kind==="list"){
   if(b.branches||!b.items.length||b.items.length*floor>c.available||
    b.items.some(x=>/<(?:img|table|pre|ol|ul|blockquote|math|input|svg)\b/i.test(x)))break;
   const tag=b.start===null?"ul":"ol";
   const html="<"+tag+(b.start===null?"":' start="'+b.start+'"')+">"+
    b.items.map(x=>"<li>"+keepUnits(x)+"</li>").join("")+"</"+tag+">";
   items.push({from,to:i,heading,role:"list",html,lines:b.items});
  }else{
   if(/^<h[1-6]\b/u.test(b.html)){
    if(heading)break;
    heading=b.html;continue;
   }
   if(!/^<(?:p|blockquote)\b/u.test(b.html)||/<(?:img|math|audio|video|pre|svg|ol|ul|table|input|br)\b|role="list"/iu.test(b.html)||b.semantics?.graph?.callout)break;
   const role=b.node?.role;
   items.push({from,to:i,heading,role:role==="conclusion"||role==="question"||role==="quote"?role:items.length?"note":"claim",html:keepUnits(b.html),lines:[b.html]});
  }
  heading="";from=i+1;
 }
 // A full paragraph can be a complete screen. Keep its source id atomic
 // while exploring balanced breaks at naturally occurring sentence ends.
 const single=items[0];
 if(single&&single.role!=="table"&&single.role!=="quote"&&single.role!=="list"&&
   c.advance(single.html)>c.design.width*2.7){
  const block=c.blocks[single.to];
  if(block.kind==="flow"){
   const units=phrases(block.html,0,c.advance,c.design.width*2.75);
   if(units.length>=3&&units.length<=capacity){
    const groups:typeof units[]=[];
    let mass=0;
    for(const u of units){
     if(!groups.length||u.transition||u.conclusion||mass+u.width>c.design.width*1.28){
      groups.push([]);mass=0;
     }
     groups[groups.length-1].push(u);mass+=u.width;
    }
    if(groups.length>=3){
     items.splice(0,1,...groups.map((a,j):Content=>{
      const html="<p>"+a.map(u=>u.html).join("")+"</p>";
      return {...single,heading:j?"":single.heading,html:keepUnits(html),lines:[html],
       role:a[0].conclusion?"conclusion":a.at(-1)?.question?"question":j?"note":"claim"};
     }));
    }
   }
  }
 }
 return items;
}

function candidates(c:Window,items:Content[],size:number,limit:number) {
 const d=c.design,m=c.measures;
 const open=items.length<4&&items.every(b=>b.role!=="table"&&b.role!=="list");
 const measure=items.map((unit,i)=>{
  const memo=new Map<number,Cell>();
  if(unit.role==="table"){
   const b=unit.block,layouts=new Map<number,ReturnType<typeof tableLayout>>();
   return (columns:number):Cell=>{
    if(!memo.has(columns)){
     const width=(d.width+gap)*columns/12-gap;
     const preferred=Math.max(16,Math.round(d.base*.82));
     const reserve=unit.note?(m.shape(m.read(unit.note),size,460,true).fit(width-size*2).lineCount*1.52+1)*size:0;
     const target=(c.available-reserve)*Math.min(.87,Math.max(.42,(b.rows.length+1)*2.12*preferred/c.available));
     const fit=fitEvidence(width,target,preferred,pt=>{
      if(!layouts.has(pt))layouts.set(pt,tableLayout({width:d.width,height:c.available,base:d.base,auto:true,
       hero:[],notes:[],sizes:[],graphic:{width:0,height:0},columns:[],rows:b.rows.length,bonus:false,required:false,
       content:{font:d.font,hero:[],notes:[],table:b,figure:""}},m.shape,pt));
      return layouts.get(pt)!.at(width);
     });
     const t=fit.probe;
     memo.set(columns,{columns,height:t.requiredWidth>width+1?Infinity:t.requiredHeight+reserve,px:fit.px,table:t.columns,minWidth:t.requiredWidth});
    }
    return memo.get(columns)!;
   };
  }
  const strong=unit.role==="question"||unit.role==="conclusion";
  const px=Math.round(size*(open&&!i?1.4:strong?1.22:!i||unit.role==="quote"?1.1:1));
  const runs=unit.lines.map(t=>m.shape(m.read(t),px,strong||!i?690:460,true));
  const heading=unit.heading?m.shape(m.read(unit.heading),1.18*px,780,true):undefined;
  return (columns:number):Cell=>{
   if(!memo.has(columns)){
    const w=(d.width+gap)*columns/12-gap;
    const inner=w-(unit.role==="list"?3.5:1.65)*px-6;
    const lines=runs.reduce((n,r)=>n+r.fit(inner).lineCount,0);
    const extra=heading?heading.fit(inner).lineCount*1.42+.34:0;
    const minWidth=c.project?w-inner+Math.max(0,...runs.map(r=>r.fit(inner).maxLineWidth)):undefined;
    memo.set(columns,{columns,px,height:(lines*1.37+1.28+(runs.length-1)*.26+extra)*px+3,minWidth});
   }
   return memo.get(columns)!;
  };
 });
 const paths:Bound[][]=[[{height:0,loss:0,bands:[]}]];
 const results:Plan[]=[];
 for(let end=1;end<=items.length;end++){
  const variants:Bound[]=[];
  for(const spans of partitions){
   const start=end-spans.length;
   if(start<0||!paths[start].length)continue;
   const cells=spans.map((span,j)=>measure[start+j](span));
   const height=Math.max(...cells.map(x=>x.height));
   if(height>c.available*1.08)continue;
   const slack=cells.reduce((n,x)=>n+(height-x.height)*x.columns/12,0);
   // A long single line and an empty half of a short card both hurt reading.
   const empty=(open&&spans.length>1?115:0)+cells.reduce((n,x)=>n+Math.max(0,x.columns-7)*(x.table?0:height/x.px<3.5?4:9),0);
   const small=cells.reduce((n,x)=>n+(x.table?Math.max(0,16-x.px)*10:0),0);
   for(const p of paths[start]){
    const used=p.height+(start?gap:0)+height;
    if(used>c.available*1.08)continue;
    variants.push({height:used,loss:p.loss+slack*1.55+empty+small,bands:[...p.bands,{cells,height}]});
   }
  }
  const cost=(v:Bound)=>v.loss+Math.abs(c.available*.94-v.height)*.65;
  const compact=variants.slice().sort((a,b)=>a.height-b.height||a.loss-b.loss)[0];
  const balanced=variants.slice().sort((a,b)=>a.loss-b.loss||a.height-b.height)[0];
  const full=variants.sort((a,b)=>cost(a)-cost(b))[0];
  // A single wide row, paired tracks and a mosaic can all have similar
  // predicted heights. Retain distinct partitions for actual line wrapping.
  const patterns=new Set<string>();
  const distinct=variants.filter(v=>{
   const pattern=v.bands.map(b=>b.cells.length).join("");
   if(patterns.has(pattern))return false;
   patterns.add(pattern);return true;
  }).slice(0,4);
  paths.push([...new Set([compact,balanced,full,...distinct].filter(Boolean))]);
 }
 for(let end=items.length;end>=2&&results.length<limit;end--){
  // Never commit part of a source paragraph. If it needs several pages the
  // existing sentence paginator owns the complete range.
  if(end<2||items[end]?.from===items[end-1].from)continue;
  const tail=items.length-end;
  const widow=tail===1?60:0;
  const cost=(v:Bound)=>v.loss+Math.abs(c.available*.94-v.height)*.65;
  for(const v of paths[end].sort((a,b)=>cost(a)-cost(b))){
   if(results.length===limit)break;
   const score=Math.round(900+size*6-cost(v)*.55-widow-Math.max(0,v.height-c.available)*3);
   results.push({...v,end,size,score});
  }
 }
 return results;
}

export function denseOptions(c: Window, limit: number) {
 const items=readingUnits(c), d=c.design;
 // A pure register is a valid projected reading surface. Without projection
 // the original structure planner still owns its list and table handles.
 if(items.length<2||(!c.project&&items.every(t=>t.role==="list"||t.role==="table")))return [];
 const floor=bodyMinimum(d.base);
 const sizes=[...new Set([floor,d.base,...[1.18,1.4,1.66,1.9,2.15,2.5].map(v=>Math.min(78,Math.round(d.base*v)))])];
 // Share the structural budget across type sizes. Keeping a floor-size
 // route matters when a single extra line would otherwise orphan a note.
 const plans=sizes.flatMap((size,i)=>{
  const quota=Math.floor(limit/sizes.length)+(i<limit%sizes.length?1:0);
  return candidates(c,items,size,quota);
 });
 return plans.map(plan=>{
  const end=items[plan.end-1].to+1;
  const columns=plan.bands.flatMap(b=>b.cells.map(cell=>cell.columns));
  const grammar=plan.bands.every(b=>b.cells.length===1)?"source-stack":
   plan.bands.every(b=>b.cells.length===2)?"source-columns":"source-mosaic";
  const shape=columns.map(n=>Math.round(6*Math.round((d.width+gap)*n/12-gap)/d.width)).join("-");
  const table=plan.bands.flatMap(b=>b.cells).find(cell=>cell.table);
  const reserve=(c.available-plan.height)/plan.bands.length;
  const tracks=c.project?plan.bands.flatMap((band,row)=>band.cells.map(cell=>({
   row,width:(d.width+gap)*cell.columns/12-gap,height:Math.max(1,band.height+reserve),
   requiredWidth:cell.minWidth??0,requiredHeight:cell.height,
  }))):undefined;
  return {
   kind:"source" as const, family:"source",end,shape,grammar,
   key:[end,plan.size,columns.join("-")].join("/"), size:plan.size,
   floor:plan.size===floor, priority:plan.score,
   units:plan.end,rows:plan.bands.length,cellSize:table?.px,tracks,
   build(){
    let index=0;
    const cells=plan.bands.flatMap(band=>band.cells.map(cell=>{
     const unit=items[index++];
     const tab=unit.role==="table";
     const css="grid-column:span "+cell.columns+";"+(tab?"--cell-size:":"--unit:")+cell.px+"px";
     const tag=c.tableHandle?.index===unit.from?c.tableHandle.tag:"";
     const indexed=(html:string,index:number)=>c.project
      ?html.replace(/^<([a-z0-9]+)/i,'<$1 data-read-index="'+index+'"'):html;
     const content=tab
      ?indexed(record(unit.block,c.id(unit.from),tag,cell.table!),unit.from)+indexed(unit.note,unit.to)
      :indexed(unit.heading,unit.from)+indexed(unit.html,unit.to);
     return '<div class="v4-cell '+(tab?(unit.note?"v4-tab v5-noted":"v4-tab"):unit.role)+(index===1&&!tab?" v5-lead":"")+'" style="'+css+'">'+content+"</div>";
    })).join("");
    return '<article class="v4-source v5-dense'+(plan.end<4?' v5-brief':'')+'" data-grammar="'+grammar+'" style="--body-size:'+plan.size+'px">'+cells+"</article>";
   },
  };
 });
}

// A legal sentence split can still be a poor optical fit. Close the loop
// between the region and its typesetter after source ownership is fixed.
// The accepted layout remains a feasible solution. Never shrink a passage
// or take room from a visual, a table, or the following page.
export function fitPassage(area:HTMLElement,html:string,base:number,budget:number,trial:(v:string)=>boolean){
 if(budget<1||!area.lastElementChild)return;
 const panel=area.lastElementChild as HTMLElement;
 if(!panel.matches(".prose:not(.v4-poster),.lead")||
    panel.querySelector("table,math,figure,svg,pre,video,img,button,input,[data-figure]"))return;
 // The preceding region is already measured. Its contents (a caption, a
 // callout or inline math) do not describe the final reading panel. Reserve
 // its real dimensions and reject a candidate if it steals any of them.
 const anchors=Array.from(area.children).slice(0,-1);
 const fixed=anchors.map(e=>e.getBoundingClientRect().height);
 const capacity=area.clientHeight;
 const before=panel.getBoundingClientRect().top-area.firstElementChild!.getBoundingClientRect().top;
 const room=capacity-before;
 const height=panel.getBoundingClientRect().height;
 if(!height||room<=0||height/room>=.81)return;
 const start=Math.round(parseFloat(area.ownerDocument.defaultView!.getComputedStyle(panel).fontSize));
 const limit=Math.min(86,Math.round(base*3));
 if(start>=limit||!Number.isFinite(start))return;
 const copy=panel.cloneNode(true) as HTMLElement;
 const pair=panel.matches(".columns")&&panel.children.length===2;
 if(pair){
  // Measure line fragments, not stretched column boxes. Use the ratio to
  // equalize line counts while retaining the source's left-to-right order.
  const mass=Array.from(panel.children,node=>{
   const range=area.ownerDocument.createRange();
   const walk=area.ownerDocument.createTreeWalker(node,NodeFilter.SHOW_TEXT);
   let total=0;
   for(let text=walk.nextNode();text;text=walk.nextNode()){
    range.selectNodeContents(text);
    for(const line of Array.from(range.getClientRects()))total+=line.width;
   }
   return total;
  });
  const share=Math.round(Math.min(.61,Math.max(.39,mass[0]/Math.max(1,mass[0]+mass[1])))*100);
  copy.style.setProperty("--flow-tracks","minmax(0,"+share+"fr) minmax(0,"+(100-share)+"fr)");
 }
 copy.classList.add("v5-passage");
 const prefix=anchors.map(e=>e.outerHTML).join("");
 let low=start,high=limit,measured=0;
 let best=html,bestHeight=height,bestPx=start;
 let target=Math.min(limit,Math.round(start*Math.sqrt(.93*room/height)));
 const ceiling=Math.min(5,budget);
 while(low<high&&measured<ceiling){
  const px=Math.max(low+1,Math.min(high,target));
  copy.style.setProperty("--reading-size",px+"px");
  const proposal=prefix+copy.outerHTML;
  measured++;
  if(!trial(proposal)||fixed.some((h,i)=>{
   const anchor=area.children[i];
   return !anchor||Math.abs(anchor.getBoundingClientRect().height-h)>.5;
  })){
   high=px-1;
  }else{
   low=px;
   const extent=area.lastElementChild.getBoundingClientRect().height;
   if(extent>bestHeight){
    best=proposal;bestHeight=extent;bestPx=px;
   }
   if(extent>=room*.90)break;
  }
  target=Math.ceil((low+high)/2);
 }
 if(!trial(best))throw Error("Unable to restore a measured passage");
 return {html:best,measured,size:bestPx,changed:best!==html};
}
