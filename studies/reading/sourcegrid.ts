import {escape} from "../../src/v2/source";
import type {Block} from "../../src/v2/source";
import type {MaterialReport} from "../../src/v6/materials/model";
import {owners} from "../../src/v6/materials/source";
import {bodyMinimum as gridMinimum} from "../../src/v4/typography";
import {tables} from "../joint/grid";
import type {DocumentGroup} from "../document/ownership";
import type {Choice,Edge} from "../document/planner";
import type {Indexed} from "../section/ownership";

type Matrix=ReturnType<typeof tables>[number];
export type SourceGrid={start:number;end:number;table:string;compact:boolean};
const gridShape="s52-source-grid";
const cleanBlock=(b:Block)=>b.node?.source.tokenLevel===0&&!b.restricted&&!b.superseded&&
  !b.media?.length&&!b.clips?.length&&!b.semantics?.graph?.callout;

// A rectangular shape does not supply axis roles. A paragraph can explicitly
// leave a corner blank above its row labels. Without that structure, including
// when the supposed corner is code indentation, use only ordinary cells.
function crossing(m:Matrix){
  const [head,...rows]=m.cells;
  const n=head.findIndex(c=>c.text);
  if(n<1||!m.caption.length||!head.slice(n).every(c=>c.text))return 0;
  return rows.every(row=>row.slice(0,n).every(c=>/^\p{L}/u.test(c.text)))?n:0;
}

// The first indentation tab was consumed by Markdown-it. The placeholder
// accounts for that column without adding text to the code token. Preserve
// every remaining delimiter, including the final newline, inside <code>.
function codeBand(text:string,widths:string[]){
  const cells=["",...text.slice(0,-1).split("\t")];
  const line=cells.map((s,i)=>(i>1?"\t":"")+'<span data-cell="'+i+'">'+escape(s)+'</span>').join("");
  return '<pre class="s52-grid-code"><code style="grid-template-columns:'+widths.join(" ")+'">'+line+"\n</code></pre>";
}

function sourceTableHtml(m:Matrix,code?:string){
  const labels=code?0:crossing(m);
  const [first]=m.cells;
  const rows=labels||code?m.cells.slice(1):m.cells;
  const caption=m.caption.length?"<caption>"+m.caption.map(r=>"<span>"+escape(r.text)+"</span>").join("")+"</caption>":"";
  const header=labels?"<thead><tr>"+first.map(r=>r.text?'<th scope="col">'+escape(r.text)+"</th>":"<td></td>").join("")+"</tr></thead>":"";
  // Text alignment is a presentation choice and confers no header rights.
  const text=first.map((_,j)=>rows.every(row=>!row[j].text||/^\p{L}/u.test(row[j].text)));
  const body=rows.map(row=>"<tr>"+row.map((r,j)=>j<labels?
    '<th scope="row">'+escape(r.text)+"</th>":(text[j]?'<td class="s52-grid-text">':"<td>")+escape(r.text)+"</td>").join("")+"</tr>").join("");
  const weights=first.map((_,j)=>Math.sqrt(Math.max(3,...m.cells.map(row=>Array.from(row[j].text).length))));
  const sum=weights.reduce((a,b)=>a+b,0);
  const widths=weights.map(w=>(100*w/sum).toFixed(4)+"%");
  const columns=widths.map(w=>'<col style="width:'+w+'">').join("");
  const table="<table>"+caption+"<colgroup>"+columns+"</colgroup>"+header+"<tbody>"+body+"</tbody></table>";
  if(!code)return table;
  const minWidth=Math.ceil(7*sum/Math.min(...weights));
  return '<div class="s52-grid-lines" style="--s52-grid-min:'+minWidth+'em">'+codeBand(code,widths)+table+"</div>";
}

// Markdown-it discards leading tabs at soft breaks. The escaped paragraph
// must match every physical input line after trimming only its outside space.
function literalParagraph(b:Block,raw:string,start:number,end:number){
  const n=b.node?.source;
  if(!n||n.start!==start||n.end!==end||n.token!=="paragraph_open"||!cleanBlock(b)||
     b.kind!=="flow"||!b.html.startsWith("<p>")||!b.html.endsWith("</p>"))return false;
  const lines=raw.slice(start,end).replace(/\r?\n$/u,"").split(/\r?\n/u);
  const html=b.html.slice(3,-4).split("<br>\n");
  return lines.length===html.length&&lines.every((line,i)=>html[i].trim()===escape(line.trim()));
}

// A solitary indented line remains code. Only the original top-level token
// immediately adjoining a full paragraph can share column widths with it.
function literalCode(b:Block,raw:string,m:Matrix,end:number){
  const n=b.node?.source;
  if(!n||n.start!==m.start||n.end!==end||n.token!=="code_block"||!cleanBlock(b)||
     b.kind!=="code"||b.lang||m.caption.length)return;
  const line=raw.slice(n.start,n.end).replaceAll("\r\n","\n");
  if(!line.startsWith("\t")||!line.endsWith("\n")||line.indexOf("\n")!==line.length-1||
     b.text!==line.slice(1)||line.split("\t").length!==m.cells[0].length)return;
  return b.text;
}

export function attachSourceGrids(groups:DocumentGroup[],raw:string,material?:MaterialReport){
  if(!raw.includes("\t"))return;
  // Chart opt-out needs only structural ownership. Do not invoke the language
  // worker or reinterpret measurements to obtain a plain table.
  const doc=material??{blocks:owners(raw).map(o=>o.block)};
  const locations=new Map<number,{g:DocumentGroup;index:number}|undefined>();
  for(const g of groups)for(const [index,b] of g.blocks.entries()){
    if(!b.node)continue;
    const start=b.node.source.start;
    locations.set(start,locations.has(start)?undefined:{g,index});
  }
  for(const m of tables({raw,doc})){
    if(m.source!=="tab"||m.scope!=="body"||m.header!==1||m.faults.length)continue;
    const [head,...body]=m.cells;
    if(!head||head.length<2||head.length>16||body.length<2||body.length>22||
       body.some(r=>r.length!==head.length))continue;
    if(head.filter(r=>r.text).length<2||body.some(row=>row.filter(r=>r.text).length<2))continue;
    const owner=body[0][0].owner,part=doc.blocks[owner],top=head[0].owner;
    if(!part||part.kind!=="paragraph"||part.scope!=="body"||part.issues.includes("projection")||
       !/^(?:\r?\n)?$/u.test(raw.slice(m.end,part.end))||m.end>part.end||
       body.some(row=>row.some(r=>r.owner!==owner))||m.caption.some(r=>r.owner!==owner)||
       head.some(r=>r.owner!==top))continue;
    const begin=m.caption[0]?.start??m.start,bridge=top!==owner;
    const found=locations.get(begin);
    if(!found||!found.g.structure50)continue;
    const {g,index:start}=found,end=start+1+Number(bridge);
    const paragraph=g.blocks[end-1];
    if(!paragraph||locations.get(part.start)?.g!==g||!literalParagraph(paragraph,raw,part.start,part.end))continue;
    let codeText:string|undefined;
    if(bridge){
      const code=doc.blocks[top];
      if(!code||code.kind!=="code"||code.scope!=="body"||code.start!==begin||code.end!==part.start)continue;
      codeText=literalCode(g.blocks[start],raw,m,part.start);
      if(!codeText)continue;
    }else if(part.start!==begin)continue;
    // Quoted TSV fields may contain tabs or newlines. A physical split does
    // not prove their boundaries. Keep literal tags and quoted input native.
    if(/["“”]|<\/?[a-z][^>]*>/iu.test(raw.slice(part.start,m.end)))continue;
    const compact=head.length<=6&&body.length<=7;
    (g.structure50!.sourceGrids??=[]).push({start,end,table:sourceTableHtml(m,codeText),compact});
  }
}

export function sourceGridChoices(g:Indexed,map:Choice[][],base:number,blocked:(b:Block)=>boolean){
  const grids=g.structure50?.sourceGrids;
  if(!grids?.length)return;
  const occupied=new Set<number>();
  for(const grid of grids)for(let j=grid.start;j<grid.end;j++)occupied.add(j);
  for(const {start,end,table,compact} of grids){
    if(g.blocks.slice(start,end).some(b=>blocked(b)||!cleanBlock(b)))continue;
    if(g.sectionIndex&&g.sectionIndex.owners[start]!==g.sectionIndex.owners[end-1])continue;
    const ledger=map[start].some(x=>x.shape==="s52-matrix"&&x.end===end);
    const offer=(at:number,until:number,prefix="",suffix="")=>{
      const preferred=Math.round(base*(compact?1.34:1.12));
      for(const size of new Set([preferred,Math.round(base*1.12),base,gridMinimum(base)])){
        const style="--doc-cols:1;--doc-size:"+size+"px;--doc-pad:"+(size<base?".28em":size>base?".57em":".42em");
        const html='<article class="doc-board '+gridShape+'" data-grammar="'+gridShape+'" style="'+style+'">'+
          '<section class="doc-cell">'+prefix+table+suffix+"</section></article>";
        map[at].push({start:at,end:until,html,shape:gridShape,benefit:prefix||suffix?138:ledger?112:126,cost:preferred-size});
      }
    };
    offer(start,end);
    if(ledger||!g.sectionIndex)continue;
    // Try one more composition, keeping nearby copy verbatim. Do not claim
    // ambiguous text between two grids or move copy across a section owner.
    const owner=g.sectionIndex.owners[start];
    const nearby=(i:number)=>{
      const b=g.blocks[i];
      if(!b||b.kind!=="flow"||g.sectionIndex?.owners[i]!==owner||!cleanBlock(b)||blocked(b)||
        occupied.has(i)||g.structure50?.charts.some(p=>p.first<=i&&i<=p.last))return;
      return b;
    };
    const paragraph=(i:number)=>{
      const b=nearby(i);
      if(!b||b.node?.source.token!=="paragraph_open"||b.semantics?.relations.length||
        !/^<p>[^<>\n]{1,200}<\/p>$/u.test(b.html))return "";
      return b.html;
    };
    const preceding=occupied.has(start-2)?"":paragraph(start-1);
    const following=occupied.has(end+1)?"":paragraph(end);
    const prior=start-Number(!!preceding);
    const title=nearby(prior-1);
    const heading=title?.node?.source.token==="heading_open"?title.html:"";
    if(heading||preceding||following)
      offer(prior-Number(!!heading),end+Number(!!following),heading+preceding,following);
  }
}

// Pair only alternatives for exactly the same ledger. Approval and media
// leases are still exclusive. The fallback owns no figure or edit slot.
export function ledgerFallback(x:Choice,options:Choice[]){
  return x.shape===gridShape&&options.some(c=>c.shape==="s52-matrix"&&c.start===x.start&&c.end===x.end&&!!c.figure);
}
export function preferLedger<T extends Edge>(measured:T[]){
  if(!measured.some(c=>c.shape==="s52-matrix"))return measured;
  return measured.filter(x=>x.shape!==gridShape||!measured.some(c=>c.shape==="s52-matrix"&&c.start===x.start&&c.end===x.end));
}

// The section composer can pack the original code and prose as separate
// cards. Reserve only complete, still authorized grids after the lease pass.
export function keepSourceGrids(map:Choice[][],g:DocumentGroup){
  const cells=new Set<number>();
  for(const {start,end} of g.structure50?.sourceGrids??[]){
    if(map[start].some(c=>c.shape===gridShape&&c.end===end))
      for(let i=start;i<end;i++)cells.add(i);
  }
  if(!cells.size)return map;
  return map.map(row=>row.filter(c=>{
    if(c.figure||c.shape===gridShape)return true;
    for(let i=c.start;i<c.end;i++)if(cells.has(i))return false;
    return true;
  }));
}

export const sourceGridCss=`
.sheet .s52-source-grid .doc-cell{padding:.78em 1em;min-width:0}
.sheet .s52-source-grid table{width:100%;table-layout:fixed;line-height:1.27;margin:0;font-variant-numeric:tabular-nums}
.sheet .s52-source-grid caption{text-align:start;caption-side:top;color:var(--key);line-height:1.24;font-weight:730;padding-bottom:.62em}
.sheet .s52-source-grid caption span{display:block}
.sheet .s52-source-grid caption span+span{margin-top:.32em;font-weight:510}
.sheet .s52-source-grid :is(td,th){text-align:end;overflow-wrap:anywhere;white-space:normal}
.sheet .doc-board.s52-source-grid table thead :is(th,td){background:var(--key);color:var(--key-ink)}
.sheet .s52-source-grid thead tr>:first-child,.sheet .s52-source-grid tbody th,.sheet .s52-source-grid td.s52-grid-text{text-align:start}
.sheet .doc-board.s52-source-grid table tbody th[scope=row]{background:color-mix(in srgb,var(--key) 8%,var(--paper));color:var(--ink);font-weight:670}
.sheet .s52-grid-lines{min-width:0}
.sheet .s52-grid-lines pre.s52-grid-code{padding:.48em 0;border-inline:0;margin:0 0 .22em;width:100%}
.sheet .s52-grid-lines pre.s52-grid-code code{display:grid;align-items:stretch;white-space:normal}
.sheet .s52-grid-code code [data-cell]{min-width:0;white-space:break-spaces;overflow-wrap:anywhere;padding-inline:.59em;text-align:end}
#stage.reading .sheet .s52-grid-lines{overflow-x:auto;overscroll-behavior-inline:contain}
#stage.reading .sheet .s52-grid-lines :is(pre,table){font-size:16px;min-width:var(--s52-grid-min);overflow:visible}
#stage.reading .sheet .s52-grid-lines table{display:table;table-layout:fixed}
#stage.reading .sheet .s52-grid-lines :is(td,th){min-width:0}
@media(max-width:840px){#stage.reading .sheet .s52-source-grid .doc-cell{padding:.6em;font-size:clamp(16px,4vw,24px)}}
`;
