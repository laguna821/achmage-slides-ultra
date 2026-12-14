import type { Block } from "../v2/source";
import type { Design } from "../v2/presets";
import type { Representation } from "../v3/representation";
import { keepUnits, bodyMinimum } from "./typography";
import { type measurementSession, tableLayout } from "./measurement";
import { record } from "./compose";

type Measures = ReturnType<typeof measurementSession>;
type Cell = { html: string; size: number; width: number; height: number };
type Row = Cell[];
type Option = { rows: Row[]; end: number; size: number; cellSize: number; cost: number; key: string };
const gap = 16;

// This is a reading task, not a new inference. Each row is an interval
// of original blocks. A list is indivisible here; oversized groups retain
// their paginating renderers, nested ownership and editable ordinals.
export function structurePlan(
  blocks: Block[], start: number, choices: Map<Block,Representation>,
  d: Design, m: Measures, available: number, auto: boolean,
  id: (n:number)=>string, trial:(html:string)=>boolean,
  continuation:(n:number)=>number,
) {
  const source: Block[] = [];
  let table = -1;
  for(let i=start;i<Math.min(start+7,blocks.length);i++) {
    const b=blocks[i], choice=choices.get(b);
    if (b.media?.length || choice?.spec || b.kind==="code") break;
    if (b.kind==="flow" && (!/^<p[ >]/.test(b.html) ||
        /<(?:img|math|audio|video)\b|role="list"/.test(b.html))) break;
    if (b.kind==="list" && (b.items.length>12 || b.branches ||
        b.items.some(x=>/<(?:img|table|pre|ol|ul|blockquote|math)\b/.test(x)))) break;
    if (b.kind==="table") {
      // Leave registered visual axes and editable charts to their own path.
      if (table!==-1 || !b.rows.length || b.rows.length>16 || b.head.length>12 ||
          choice?.mode==="paired" || choices.get(blocks[i+1])?.spec ||
          (blocks[i+1]?.kind==="flow" && choices.get(blocks[i+2])?.spec) ||
          b.rows.some(r=>r.length!==b.head.length)) break;
      table=source.length;
    }
    source.push(b);
  }
  if (source.length<2 || !source.some(b=>b.kind==="table" || b.kind==="list")) return;
  // A leading table and its single trailing annotation already have a
  // two-part owner. The table renderer keeps that note with the last panel.
  if (table===0 && source.length===2 && source[1].kind==="flow") return;
  const sizes=auto?[...new Set([d.base,Math.round(d.base*1.2),bodyMinimum(d.base),Math.round(d.base*1.43)])]:[d.base];
  const proposals: Option[]=[];
  const bySize = sizes.map(size=>{
    const cellSize=auto?Math.max(16,Math.round(size*.91)):Math.max(16,Math.round(d.base*.89));
    const items=source.map((b,i)=>{
      if (b.kind==="table") {
        const shaped=tableLayout({width:d.width,height:available,base:d.base,auto,
          hero:[],notes:[],sizes:[],graphic:{width:0,height:0},columns:[],
          rows:b.rows.length,bonus:false,required:false,
          content:{font:d.font,hero:[],notes:[],table:b,figure:""}},m.shape,cellSize);
        return (width:number):Cell=>{
          const t=shaped.at(width);
          return {width,size:cellSize,height:t.requiredWidth>width+1?Infinity:t.requiredHeight,
            html:record(b,id(start+i),"",t.columns)};
        };
      }
      if (b.kind==="code") throw Error("Non-reading fragment");
      const list=b.kind==="list";
      const content=list?b.items:[b.html];
      const tag=list && b.start!==null?"ol":"ul";
      const html=list?"<"+tag+(b.start===null?"":' start="'+b.start+'"')+">"+
        b.items.map(x=>"<li>"+keepUnits(x)+"</li>").join("")+"</"+tag+">":keepUnits(b.html);
      const runs=content.map(x=>m.shape(m.read(x),size,i?460:620,true));
      return (width:number):Cell=>{
        const inner=Math.max(1,width-size*(list?3.65:2.05)-4);
        const lines=runs.reduce((sum,r)=>sum+r.fit(inner).lineCount,0);
        return {width,size,html,height:(lines*1.43+1.62+(runs.length-1)*.26)*size+2};
      };
    }).map(f=>[f(d.width),f((d.width-gap)/2)]);
    return {items,size,cellSize};
  });
  // Generate row partitions in order. Non-dominated prefix states retain
  // space for an alternative font and a competing page boundary.
  const floor=Math.max(2,source.findIndex(b=>b.kind!=="flow")+1);
  const remaining=continuation(start+source.length);
  for(let end=source.length;end>=floor && proposals.length<64;end--){
    const next=blocks[start+end];
    if(next?.kind==="table" && (source[end-1].kind==="list" ||
      choices.get(next)?.mode==="paired")) continue;
    const pressure=continuation(start+end)-remaining;
    for(const {items,size,cellSize} of bySize){
      type State={height:number;slack:number;rows:Row[];key:string};
      const dp:State[][]=[[{height:0,slack:0,rows:[],key:""}]];
      for(let j=1;j<=end;j++){
        const states: State[]=[];
        for(const count of [1,2]) {
          if(count>j) continue;
          const row=items.slice(j-count,j).map(x=>x[count-1]);
          const h=Math.max(...row.map(x=>x.height));
          if(!Number.isFinite(h)) continue;
          const loss=h-Math.min(...row.map(x=>x.height));
          for(const prev of dp[j-count]){
            const height=prev.height+h+(j>count?gap:0);
            if(height<=available*1.15)
              states.push({height,slack:prev.slack+loss,rows:[...prev.rows,row],key:prev.key+count});
          }
        }
        const shortest=states.slice().sort((a,b)=>a.height-b.height)[0];
        const balanced=states.sort((a,b)=>a.height+a.slack-b.height-b.slack)[0];
        const occupied=states.sort((a,b)=>
          Math.abs(a.height-.9*available)+a.slack-Math.abs(b.height-.9*available)-b.slack)[0];
        dp.push([...new Set([shortest,balanced,occupied].filter(Boolean))]);
      }
      for(const state of dp[end]){
        if (proposals.length===64) break;
        const ratio=state.height/available;
        const cost=Math.round(pressure + 60*(source.length-end) +
          290*Math.max(0,.9-ratio,ratio-1) + 175*state.slack/available -
          35*(size/d.base) + (table>=0 && end<=table ? 60:0));
        proposals.push({rows:state.rows,end,size,cellSize,cost,key:state.key});
      }
    }
  }
  proposals.sort((a,b)=>a.cost-b.cost || b.end-a.end || b.size-a.size ||
    (a.key<b.key?-1:a.key>b.key?1:0));
  const rejected:string[]=[];
  for(const p of proposals.slice(0,8)){
    let i=0;
    const cells=p.rows.map(row=>row.map(cell=>'<div class="v4-cell'+
      (i++===table?" v4-tab":"")+(row.length===1?" wide":"")+'">'+cell.html+"</div>").join("")).join("");
    const grammar=table>=0 && p.end>table?"source-register":"source-columns";
    const html='<article class="v4-source" data-grammar="'+grammar+'" style="--body-size:'+p.size+
      'px;--cell-size:'+p.cellSize+'px">'+cells+'</article>';
    if(trial(html)) return {html,through:start+p.end-1,size:p.size,cellSize:p.cellSize,
      measured:rejected.length+1,considered:proposals.length,rejected,rows:p.rows.length};
    rejected.push(p.key+" · "+p.size+"px · 실측 범위 초과");
  }
}
