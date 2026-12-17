import {escape,plain,type Block} from "../../src/v2/source";
import {bodyMinimum} from "../../src/v4/typography";
import {record} from "../../src/v4/compose";
import {level} from "../document/ownership";
import type {Choice,Edge} from "../document/planner";
import type {Indexed} from "./ownership";
import {bundle} from "../reading/transaction";
import {reserveWindow} from "../reading/reserve";
import {partitions} from "../reading/spread";
import {keepSourceGrids,ledgerFallback} from "../reading/sourcegrid";
import {alternatives} from "../reading/options";
import {protectedFlow} from "./cues";
import {compositionTrees,type TaskPart} from "../reading/task-tree";
import {groupBody,taskLayouts} from "./task-layout";

type Piece={figure?:Choice["figure"];html:string;weight:number;kind:string;owner:number;i:number};
type SetOfPieces={items:Piece[];weight:number};
type TableSlot={tag:string;graphic:string;custom?:boolean};
// Freeze what may be asserted before evaluating font size, color or page fit.
// Different occurrences with equal labels must not acquire each other's rights.
// A table is still editable if a previous source-only choice omitted its plot.
function projectionKey(f:NonNullable<Edge["figure"]>){
  // Origin identifies the values, while id and data-measure distinguish
  // repeated equal values in different source spans of the same list.
  return f.license?.representationId??JSON.stringify([f.origin,f.id,f.markup]);
}
export function permissions(options:Choice[][],baseline:Edge[]){
  const textOnly=new Set<number>(),rights=new Map<number,Set<string>>();
  for(const e of baseline){
    if(!e.html)continue;
    if(e.figure){
      const seen=rights.get(e.start)??new Set<string>();
      seen.add(projectionKey(e.figure));rights.set(e.start,seen);
    }
    for(let i=e.start;i<e.end;i++)textOnly.add(i);
  }
  const allowed=options.map(row=>row.filter(x=>!x.figure||rights.get(x.start)?.has(projectionKey(x.figure))));
  return {allowed,textOnly};
}
type Policy={id:(index:number)=>string;tables:Map<number,TableSlot>};
export type Lease={kind:"approved"|"competing"|"paired";length:number};
export function smallTable(b:Block){
  return b.kind==="table"&&!b.media?.length&&!b.clips?.length&&!b.restricted&&!b.superseded&&
    b.head.length>0&&b.head.length<=12&&b.rows.length>0&&b.rows.length<=22&&b.rows.every(r=>r.length===b.head.length);
}
const sum=(items:Piece[])=>items.reduce((n,x)=>n+x.weight,0);
const wrap=(items:Piece[]):SetOfPieces=>({items,weight:sum(items)});
const identity=(p:Piece)=>'<div class="s51-part s51-'+p.kind+'" data-owner="'+p.owner+'" data-block="'+p.i+'">'+p.html+'</div>';

// A renderer may claim an exclusive block without disqualifying the enclosing
// section. Special diagrams, crops, locked content and long blocks stay native.
function part(g:Indexed,i:number,c:Policy):Piece|undefined{
  const b=g.blocks[i];
  if(!b?.node||b.superseded||b.clips?.length)return;
  const owner=g.sectionIndex!.owners[i];
  const make=(html:string,kind:string,weight:number)=>({html,weight,kind,owner,i});
  if(b.media?.length){
    if(b.kind!=="flow"||b.media.length!==1||b.restricted)return;
    const m=b.media[0];
    if(m.width||m.height)return;
    if(!m.unavailable&&(!m.actualWidth||!m.actualHeight||m.actualWidth>1250||m.actualHeight>620))return;
    return make(b.html,m.unavailable?"offline":"image",m.unavailable?2:12);
  }
  if(b.kind==="flow"){
    const heading=level(b),callout=b.semantics?.graph?.callout;
    if(b.restricted&&!callout&&!b.html.startsWith("<blockquote"))return;
    const text=plain(b.html);
    if(!text||text.length>1200||b.html.includes("katex-display"))return;
    const kind=heading?"heading":callout?"callout":b.html.startsWith("<blockquote")?"quote":"text";
    return make(protectedFlow(b.html,g.sectionIndex!.cues[i]),kind,heading?3:1+Math.ceil(text.length/27));
  }
  if(b.restricted)return;
  if(b.kind==="table"){
    if(!smallTable(b))return;
    const slot=c.tables.get(i);
    const widths=b.head.map((x,k)=>Math.sqrt(Math.max(3,plain(x).length,...b.rows.map(r=>plain(r[k]).length))));
    const table=record(b,c.id(i),' class="s51-original"'+(slot?.tag??""),widths);
    return make(table+(slot?.graphic??""),"table",Math.ceil((b.rows.length+1)*(1.1+b.head.length/3))+(slot?.graphic?7:0));
  }
  if(b.kind==="list"){
    if(!b.items.length||b.items.length>18)return;
    const ordered=b.start!==null;
    const ol=ordered?'<ol start="'+b.start+'">':"<ul>";
    return make(ol+b.items.map(x=>"<li>"+x+"</li>").join("")+(ordered?"</ol>":"</ul>"),"list",
      1+b.items.reduce((n,item)=>n+Math.max(1,Math.ceil(plain(item).length/27)),0));
  }
  if(b.lang==="pele"||b.lang==="mermaid"||!b.text.trim())return;
  const lines=b.text.split("\n");
  if(lines.length>22||b.text.length>1300)return;
  return make('<pre><code>'+escape(b.text)+'</code></pre>',"code",Math.max(3,lines.length+2));
}

function card(group:SetOfPieces){
  return '<div class="s51-card">'+group.items.map(identity).join("")+'</div>';
}

export function combine(map:Choice[][],g:Indexed,base:number,density:string,id:Policy["id"],locked:(b:Block,i:number)=>Lease|undefined,tables=new Map<number,TableSlot>(),baseline:Edge[]=[],reader?:{
  together:number[];columnTies?:ReadonlySet<number>;intent:(start:number,end:number)=>import("../reading/slide-intent").SlideIntent
}){
  const index=g.sectionIndex;
  if(!index||!g.structure50)return map;
  const dense=density==="dense",sparse=density==="sparse";
  const native=new Set<number>(),captions=new Set<number>(),exclusive=new Set<number>();
  for(const [i,b] of g.blocks.entries()){
    const lease=locked(b,i);
    if(lease)for(let j=i;j<Math.min(i+lease.length,g.blocks.length);j++){
      // Only an already projected, authored-scope figure may displace a
      // competing automatic interpretation. A saved choice always wins.
      native.add(j);
      if(lease.kind!=="competing")exclusive.add(j);
    }
    const next=g.blocks[i+1];
    if(b.media?.some(x=>!x.unavailable)&&next?.kind==="flow"&&!level(next)&&!next.media?.length&&plain(next.html).length<=230)captions.add(i+1);
  }
  // An already measured plot and its source table are one interval. Do not
  // yield a partial alternative at one end and let that strand the other.
  const islands=new Set<number>(),paired:Choice[]=[];
  for(const e of baseline){
    if(!e.figure||!e.html)continue;
    const range=g.blocks.slice(e.start,e.end);
    if(!range.some(b=>b.kind==="table"))continue;
    if(range.some((b,j)=>tables.get(e.start+j)?.custom||locked(b,e.start+j)?.kind==="approved"))continue;
    const found=map[e.start].find(x=>x.html===e.html&&x.end===e.end);
    if(!found)continue;
    paired.push(found);
    for(let j=e.start;j<e.end;j++)islands.add(j);
  }
  // A native diagram needs its adjacent table in scope during lookahead.
  // Reserve the opportunity to compare them. Adjacency grants no new fact.
  for(const [i,b] of g.blocks.entries()){
    if(b.kind!=="flow"||locked(b,i)?.kind!=="paired"||islands.has(i))continue;
    for(const j of [i-1,i+1]){
      if(g.blocks[j]?.kind!=="table"||index.owners[j]!==index.owners[i]||islands.has(j))continue;
      islands.add(j);islands.add(i);
    }
  }
  // A diagram written by the author and its adjoining table must reach
  // native measurement intact. Preserve the caption when it is between them.
  for (const [i,b] of g.blocks.entries()) {
    if (b.kind !== "code" || (b.lang !== "mermaid" && b.lang !== "pele")) continue;
    for (const direction of [-1,1]) {
      const first=i+direction, near=g.blocks[first];
      const j=near?.kind==="flow" && !level(near) ? first+direction : first;
      if (g.blocks[j]?.kind !== "table" || index.owners[j] !== index.owners[i]) continue;
      islands.add(first);islands.add(j);
    }
  }
  const reserved=new Set(native);
  for(const choices of map)for(const edge of choices){
    if(edge.figure)for(let i=edge.start;i<edge.end;i++)reserved.add(i);
  }
  for(const [i,options] of map.entries()){
    map[i]=options.filter(x=>!captions.has(x.start)&&!captions.has(x.end)&&
      g.blocks.slice(x.start,x.end).every((_,k)=>!islands.has(x.start+k)&&!(x.figure||ledgerFallback(x,options)?exclusive:reserved).has(x.start+k)));
  }
  for(const e of paired)map[e.start]=paired.filter(candidate=>candidate.start===e.start);
  const c={id,tables};
  const pieces=g.blocks.map((b,i)=>{
    if(islands.has(i))return;
    if(!reserved.has(i)||tables.has(i))return part(g,i,c);
    // Reuse only one source-local, previously licensed plot. Embedded lists,
    // quoted claims and multi-block scopes stay on their native editing path.
    if(exclusive.has(i)||b.kind!=="flow"||b.restricted||!b.html.startsWith("<p>"))return;
    const choices=map[i].filter(x=>x.shape==="observations"&&x.end===i+1&&x.figure);
    const figure=choices[0]?.figure;
    if(!figure||choices.some(x=>!x.figure||projectionKey(x.figure)!==projectionKey(figure)))return;
    const item=part(g,i,c);if(!item||item.kind!=="text")return;
    return {...item,figure,kind:"evidence",html:item.html+figure.markup,weight:item.weight+8};
  });
  const ceiling=bodyMinimum(base);
  const attached=new Set([...captions,...reader?.columnTies??reader?.together??[]]);
  const windows=dense?pieces.map((_,i)=>reserveWindow(pieces,i,captions)):[];
  function add(rows:SetOfPieces[],shape:string,cols:number,emphasis:number,benefit:number,structured?:string){
    const flat=rows.flatMap(r=>r.items),start=flat[0].i,end=flat.at(-1)!.i+1;
    if(flat.some((x,k)=>x.i!==start+k)||end-start<2||flat.at(-1)?.kind==="heading")return;
    const expressions=flat.filter(x=>x.figure);
    const figure=expressions[0]?.figure;
    const weight=sum(flat);
    const scale=rows.length>=2&&weight/rows.length<=16?1.29:weight<=17?1.29:weight<=42?1.13:1;
    const family=JSON.stringify([shape,emphasis,cols,rows.map(row=>row.items.length)]);
    const sizes=[Math.round(base*scale),base,Math.max(ceiling,Math.round(base*(dense?.93:1))),ceiling];
    if(rows.length>1&&weight/rows.length<=20)sizes.unshift(Math.round(base*1.55));
    const content=structured??rows.map(card).join("");
    const claims=bundle(expressions.map(x=>x.figure!),content,dense?3:sparse?1:2);
    if(!claims)return;
    if(claims.length>1){
      // Every comparison is complete within its card. Do not create a
      // cross-card scale, chronology or aggregate that the source lacks.

      benefit+=24*claims.length;
    }
    for(const size of new Set(sizes)){
      const css="--s51-cols:"+(structured?6:cols)+";--s51-left:"+emphasis+"fr;--s51-right:"+(100-emphasis)+"fr;--s51-size:"+size+"px";
      const html='<article class="s51 '+shape+(structured?" s58-task":"")+(claims.length>1?" s52-ledger":"")+'" data-grammar="'+shape+'" style="'+css+'">'+content+'</article>';
      const cost=Math.round(Math.max(0,base-size)*1.6);
      const scope52=windows[start];
      map[start].push({start,end,shape,benefit,cost,html,figure,extent:{family,width:emphasis,columns:cols,em:size,floor:ceiling,preferred:base},claims,...(scope52?.end===end?{scope52}:{})});
    }
  }
  if(reader){
    const connected=new Set(reader.together);
    for(let start=0;start<pieces.length;start++){
      if(connected.has(start)||!connected.has(start+1))continue;
      let end=start+1;while(connected.has(end))end++;
      const group=pieces.slice(start,end);
      if(!group.every((p):p is Piece=>!!p&&["text","table","heading","evidence"].includes(p.kind)&&!tables.get(p.i)?.custom))continue;
      const intent=reader.intent(start,end);
      if(intent.status!=="resolved")continue;
      const principal=intent.spans.filter(s=>["claim","decision","question","definition"].includes(s.role));
      const lead=principal.length===1&&intent.primary.length===1?principal[0].block:-1;
      const parts=group.map(p=>p.i===lead?{...p,kind:"principal"}:p);
      if(parts.length===3&&parts[0].kind!=="heading"&&parts[1].kind==="table"&&
          parts[2].kind==="text"&&intent.qualifiers.length){
        const slot=tables.get(parts[1].i);
        const next=new Map(tables);
        if(slot)next.set(parts[1].i,{...slot,graphic:""});
        const table=part(g,parts[1].i,{id,tables:next});
        if(table)add([wrap([{...parts[0],kind:"principal"},table,parts[2]])],"s51-message-evidence",1,50,114);
      }
      if(parts.some(p=>p.kind==="table"&&tables.get(p.i)?.graphic)){
        add([wrap(parts)],"s51-message-compare",1,50,109);
      }
      add([wrap(parts)],"s51-message",1,50,89);
      if(parts.some(p=>p.kind==="table"&&tables.get(p.i)?.graphic)){
        const plainTable=new Map([...tables].map(([i,slot])=>[i,{...slot,graphic:""}]));
        const compact=parts.map(p=>p.kind==="table"?part(g,p.i,{id,tables:plainTable})!:p);
        add([wrap(compact)],"s51-message-source",1,50,72);
      }
      start=end-1;
    }
  }
  if(reader)for(const tree of compositionTrees(g)){
    const {start,end}=tree;
    if(tree.status!=="resolved"||captions.has(start)||captions.has(end))continue;
    const range=pieces.slice(start,end);
    if(!range.every((p):p is Piece=>!!p&&!tables.get(p.i)?.custom&&p.kind!=="offline"))continue;
    const intent=reader.intent(start,end);
    if(intent.status!=="resolved"||!intent.hierarchy)continue;
    const at=(i:number)=>range[i-start];
    const render=(parts:TaskPart[])=>parts.map(part=>identity(at(part.block))).join("");
    const band=(parts:TaskPart[],principal:number[])=>parts.length?'<div class="s51-card s58-band">'+parts.map(p=>{
      const item=at(p.block);
      return identity(principal.includes(p.block)&&item.kind==="text"?{...item,kind:"principal"}:item);
    }).join("")+'</div>':"";
    const common=(items:TaskPart[])=>wrap(items.map(x=>at(x.block)));
    const parts=[common(tree.lead),...tree.branches.map(b=>wrap(range.slice(b.start-start,b.end-start))),
      common(tree.tail)].filter(r=>r.items.length);
    for(const layout of taskLayouts(tree,i=>at(i).weight)){
      const body=tree.branches.map((b,i)=>'<div class="s51-card" style="--s58-span:'+layout.widths[i]+'">'+
        groupBody(b,render,layout.nestedColumns)+'</div>').join("");
      const markup=band(tree.lead,layout.principal)+body+band(tree.tail,layout.principal);
      add(parts,"s51-tree-"+layout.kind,layout.columns,50,138,markup);
    }
  }
  // Sibling panels may have heterogeneous leaf kinds. Each panel is a
  // complete authored record, never a transformed list or an inferred axis.
  for(const family of index.families){
    for(let j=0;j<family.length;j++){
      const take:SetOfPieces[]=[];
      for(let k=j;k<family.length&&take.length<(sparse?2:dense?6:4);k++){
        const n=family[k];
        if(n.end!==n.directEnd||n.end<=n.index+1||n.end-n.index>12)break;
        const items=pieces.slice(n.index,n.end);
        if(!items.every((x):x is Piece=>!!x&&x.owner===n.index))break;
        take.push(wrap(items));
        const count=take.length;
        if(count<2)continue;
        const benefit=70+count*24;
        // Keep a common introduction and its child sections together
        // when every owned block fits a single measured surface.
        if (dense && j === 0 && k === family.length - 1 && count <= 3) {
          const first = family[0].index;
          const lead = pieces.slice(0, first);
          if (lead.length && lead.every((p): p is Piece => !!p && p.kind === "text" && !p.figure)
              && lead.every(p => p.owner === lead[0].owner))
            add([wrap(lead), ...take], "s51-preface", count, 50, benefit + 36);
        }
        if(count===2){
          const left=Math.min(64,Math.max(36,Math.round(100*take[0].weight/(take[0].weight+take[1].weight))));
          add(take,"s51-siblings",2,left,benefit);
          if(left!==50)add(take,"s51-even",2,50,benefit-3);
        }else if(count===3){
          add(take,"s51-siblings",3,50,benefit);
          const edge=take[0].weight>=take[2].weight?0:2;
          if(take[edge].weight>take[1].weight*1.15)
            add(take,edge?"s51-last":"s51-first",2,edge?44:56,benefit+9);
        }else if(count%2===0)add(take,"s51-siblings",count===6?3:2,50,benefit);
      }
    }
  }
  // If a complete section cannot fit, keep the longest safe contiguous
  // subrange. No skipped block may be reattached beyond a protected interval.
  for(let i=0;i<pieces.length;i++){
    const first=pieces[i];if(!first)continue;
    const cells:Piece[]=[];
    const stop=windows[i]?.end??i+(sparse?4:8);
    for(let j=i;j<pieces.length&&j<stop;j++){
      const p=pieces[j];if(!p||p.owner!==first.owner)break;
      cells.push(p);
      if(j>=i+8&&j+1<stop)continue;
      if(cells.length<2||p.kind==="heading")continue;
      const heading=first.kind==="heading";
      const kinds=new Set(cells.map(x=>x.kind));
      if(captions.has(i)||captions.has(j+1))continue;
      // Equal-width frames keep each speaker, callout title and inline mark
      // in its own block. Text length does not establish a leading voice.
      if(reader&&cells.every(x=>x.kind==="quote"||x.kind==="callout")){
        if(cells.length<=(sparse?2:dense?6:4)&&cells.length!==5&&
           !cells.slice(1).some(x=>attached.has(x.i)))
          add(cells.map(x=>wrap([x])),"s51-even",cells.length===3||cells.length===6?3:2,50,86+cells.length*12);
        continue;
      }
      // Long, continuous author prose may flow down two columns. Require
      // more than one paragraph on each side, keep the reading order and
      // do not manufacture a pair, a dominant speaker or a comparison.
      if(reader&&!sparse&&kinds.size===1&&kinds.has("text")&&cells.length>=4&&sum(cells)>=16){
        const mass=sum(cells);
        let at=-1,delta=Infinity;
        for(let k=2;k<=cells.length-2;k++){
          if(attached.has(cells[k].i))continue;
          const gap=Math.abs(mass-2*sum(cells.slice(0,k)));
          if(gap<delta){at=k;delta=gap}
        }
        if(at>=0&&delta<=mass*.36){
          const left=wrap(cells.slice(0,at)),right=wrap(cells.slice(at));
          add([left,right],"s51-split",2,50,Math.min(94,42+cells.length*7));
        }
        continue;
      }
      if(kinds.size===1&&!kinds.has('evidence')||!["table","code","list","callout","quote","image","evidence"].some(x=>kinds.has(x))&&!heading)continue;
      const mass=sum(cells);
      const min=heading?2:1;
      let at=-1,score=Infinity;
      for(let k=min;k<cells.length;k++){
        if(attached.has(cells[k].i))continue;
        if(cells[k-1].kind==="heading")continue;
        const difference=Math.abs(mass-2*sum(cells.slice(0,k)));
        if(difference<score){at=k;score=difference}
      }
      // A numbered sequence is source data. A fitting ordered DOM sequence
      // retains the authored ordinal and sublist even when tiles would fit.
      const ordered=cells.some(x=>x.kind==="list"&&x.html.startsWith("<ol"));
      const benefit=34+Math.min(66,8*cells.length)+(heading?12:0)+(ordered?45:0)+(kinds.has("table")&&kinds.has("evidence")?52:0);
      // A direct heading owns its body. Keep all leaves until a conflict
      // is demonstrated by measurement, not merely by differing kinds.
      if(!sparse)for(const p of partitions(cells,attached))
        add(p.groups.map(wrap),p.shape,2,p.ratio,benefit+p.gain);
      for(const proposal of alternatives(cells,attached,sparse))add(proposal.groups.map(wrap),proposal.shape,2,proposal.ratio,benefit+proposal.gain);
      if(at!==-1){
        const left=wrap(cells.slice(0,at)),right=wrap(cells.slice(at));
        const ratio=Math.max(34,Math.min(66,Math.round(left.weight*100/mass)));
        add([left,right],"s51-split",2,ratio,benefit);
      }
      if(heading||cells.length>=3||kinds.has("table"))add([wrap([...cells])],"s51-stack",1,50,benefit-6);
    }
  }
  for(const [i,choices] of map.entries()){
    // Protect all prior editable candidates, then admit at least one size
    // for each boundary before spending the remaining structural budget.
    const old=choices.filter(x=>x.figure);
    const novel=choices.filter(x=>!x.figure).sort((a,b)=>b.end-a.end||b.benefit-a.benefit);
    const boundaries=[...new Map(novel.slice().reverse().map(x=>[x.end,x])).values()].reverse();
    map[i]=[...new Set([...old,...boundaries,...novel])];
  }
  return keepSourceGrids(map,g);
}
