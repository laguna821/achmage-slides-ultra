import {covers,member} from "./band";
import {escape} from "../../src/v2/source";
import type {ResolutionTrace,SourceRef} from "../../src/v6/binding/model";
import {tables,scalar} from "../joint/grid";
import {license,type License} from "./claim";
import type {DocumentGroup,Projection} from "../document/ownership";
import type {Choice} from "../document/planner";
import {bundle} from "./transaction";

type Matrix=ReturnType<typeof tables>[number];
type Graphic=NonNullable<Choice["figure"]>;
export type Card={table:string;range:[number,number];count:number};
const normalized=(s:string)=>s.replaceAll("\r\n","\n").trim();
const exact=(a:SourceRef|undefined,b:SourceRef|undefined)=>!!a&&!!b&&a.start===b.start&&a.end===b.end&&a.owner===b.owner;
const inside=(a:SourceRef,b:SourceRef)=>a.owner===b.owner&&b.start<=a.start&&a.end<=b.end;
const contained=(a:SourceRef|undefined,refs:SourceRef[])=>!!a&&refs.some(r=>inside(a,r));

// A copied grid is still owned by the Markdown paragraph. Only a complete
// rectangular island may project that paragraph as a table. A partial grid,
// markup, or text before / after the island retains native pagination.
function source(m:Matrix) {
  const [head,...body]=m.cells;
  const caption=m.caption.map(r=>'<span>'+escape(r.text)+'</span>').join("");
  const header=head.map(r=>'<th scope="col">'+escape(r.text)+'</th>').join("");
  const rows=body.map(([name,...data])=>'<tr><th scope="row">'+escape(name.text)+'</th>'+
    data.map(r=>'<td>'+escape(r.text)+'</td>').join("")+'</tr>').join("");
  return '<table><caption>'+caption+'</caption><thead><tr>'+header+'</tr></thead><tbody>'+rows+'</tbody></table>';
}

function match(m:Matrix,traces:ResolutionTrace[],raw:string,doc:Parameters<typeof license>[2]) {
  const [head,...body]=m.cells;
  if(!head||head.length<3||head.length>15||body.length<2||body.length>14||m.header!==1||
     body.some(r=>r.length!==head.length)||!m.caption.length||m.faults.length)return;
  const rows=traces.filter(t=>t.kind==="table"&&t.start===m.start&&t.end===m.end);
  if(rows.length!==body.length||rows.some(t=>t.status!=="confirmed"||t.scope!=="body"))return;
  const points:number[]=[];
  const ordered:{reading:ResolutionTrace;license:License}[]=[];
  const base=rows[0].rows[0];
  if(!base?.field||!contained(base.field,m.caption)||!covers(m.caption,head,base))return;
  const entities=new Set<string>();
  for(const [name,...data] of body) {
    const matching=rows.filter(t=>exact(t.rows[0]?.entity,name));
    if(matching.length!==1||!member(name)||entities.has(name.text.normalize("NFC")))return;
    entities.add(name.text.normalize("NFC"));
    const reading=matching[0];
    if(reading.rows.length!==data.length)return;
    for(const [i,r] of reading.rows.entries()){
      const q=scalar(data[i]);
      if(!q||!exact(q.value,r.value)||!exact(name,r.entity)||!exact(head[i+1],r.axis)||
         !exact(base.field,r.field)||r.actor||r.predicate)return;
      if((r.condition||base.condition)&&(!exact(r.condition,base.condition)||!contained(r.condition,m.caption)))return;
      if(q.unit?!exact(q.unit,r.unit):r.unit&&!contained(r.unit,m.caption))return;
      if(base.unit?.text!==r.unit?.text)return;
      const n=Number(r.value.text.replace("−","-").replaceAll(",",""));
      if(!Number.isFinite(n))return;
      points.push(n);
    }
    // The structural parser has accounted for the whole of every value
    // cell. A qualifier cannot cross a verified column or row boundary.
    const proof=license(raw,reading,doc,[],data);
    if(!proof.ok)return;
    ordered.push({reading,license:proof});
  }
  const range:[number,number]=[Math.min(0,...points),Math.max(0,...points)];
  if(!Number.isFinite(range[1]-range[0])||range[0]===range[1])return;
  const card:Card={range,table:source(m),count:ordered.length};
  return ordered.map(p=>({...p,card}));
}

export function attachLedgers(groups:DocumentGroup[],raw:string,doc:Parameters<typeof license>[2],traces:ResolutionTrace[]){
  if(!raw.includes("\t"))return;
  for(const m of tables({raw,doc})){
    if(m.source!=="tab"||m.scope!=="body"||!m.caption.length)continue;
    const owner=m.caption[0].owner,part=doc.blocks[owner];
    if(!part||part.kind!=="paragraph"||m.caption[0].start!==part.start||m.end>part.end||raw.slice(m.end,part.end).trim())continue;
    if([...m.cells.flat(),...m.caption].some(r=>r.owner!==owner))continue;
    for(const g of groups){
      const first=g.blocks.findIndex(b=>b.node?.source.start===part.start);
      if(first<0||!g.structure50)continue;
      const b=g.blocks[first],node=b.node?.source;
      if(!node||node.end< m.end||raw.slice(m.end,node.end).trim()||b.kind!=="flow"||b.restricted||b.superseded||b.media?.length||b.clips?.length)continue;
      if(!b.html.startsWith("<p>")||!b.html.endsWith("</p>"))continue;
      const rendered=normalized(b.html.slice(3,-4)).split("<br>\n");
      const original=normalized(raw.slice(part.start,m.end)).split("\n");
      if(rendered.length!==original.length||rendered.some((line,i)=>line.trim()!==escape(original[i].trim())))continue;
      const accepted=match(m,traces,raw,doc);
      if(accepted)for(const p of accepted)g.structure50.charts.push({...p,first,last:first});
    }
  }
}

// Only one measure with one axis scale is displayed. The graphic consists
// of linked row facets, all staged and checked together in source order.
export function ledgerChoices(charts:Projection[],map:Choice[][],size:number,id:(i:number)=>string,
  draw:(t:ResolutionTrace,id:string,l:License,domain?:[number,number])=>Graphic,blocked:(i:number)=>boolean){
  const seen=new Set<Card>();
  for(const {card,first} of charts){
    if(!card||seen.has(card)||blocked(first))continue;
    seen.add(card);
    const rows=charts.filter(p=>p.card===card);
    if(rows.length!==card.count||charts.some(p=>p.first<=first&&p.last>=first&&p.card!==card))continue;
    if(rows.some(p=>!p.license||!p.assertion||p.first!==first||p.last!==first))continue;
    const objects=rows.map((p,i)=>{
      const f=draw(p.reading,id(first)+"-facet-"+i,p.license!,card.range);
      f.spec.assertion=p.assertion;
      f.spec.points=p.reading.rows.map(r=>Number(r.value.text.replace("−","-").replaceAll(",","")));
      return f;
    });
    if(objects.some(f=>!f.markup.includes('class="chart"')))continue;
    const html='<section class="doc-cell">'+card.table+'</section><section class="doc-cell s52-facets">'+
      objects.map(f=>f.markup).join("")+'</section>';
    const claims=bundle(objects,html,card.count);
    if(!claims)continue;
    const shape="s52-matrix";
    for(const ratio of [1,1.12,.92]){
      const font=Math.max(16,Math.round(size*ratio));
      const frame='<article class="doc-board s52-matrix" data-grammar="'+shape+'" style="--doc-cols:2;--doc-size:'+font+'px">'+html+'</article>';
      map[first].push({figure:claims[0],claims,start:first,end:first+1,shape,html:frame,benefit:120,cost:Math.abs(size-font)});
    }
  }
}
