import type {Page} from "../../src/v2/layout";
import type {Block,Group} from "../../src/v2/source";
import type {EventTrace} from "./model";
type Observation={pages:number;source:string;ids:string;marks:string[];shapes:string[];slack:number;unsafe?:boolean};
type State={cost:number;shape:string;lane:number;prev?:State};
type Projection={reading:EventTrace};
type Source=Block&{lightReadings?:Projection[]};
type Price=Map<string,number>;
type Summarize=(groups:Group[],pages:Page[],host:Document)=>Observation[];
type Mode="joint"|"source"|"projection";

const mark=({reading:t}:Projection)=>t.rows.map(r=>r.value.start+"-"+r.value.end).join("_");
function feasible(base:Observation,row:Observation,price:Price){
  return !row.unsafe&&row.pages>0&&row.source===base.source&&row.ids===base.ids&&
    row.marks.length>0&&new Set(row.marks).size===row.marks.length&&row.marks.every(m=>price.has(m));
}
// Source safety is absolute. Page additions, reading continuity and
// unused space are costs, measured benefits accrue only to visible marks.
export function choose(tracks:Observation[][],prices:Price[]){
  let states:State[]=[{cost:0,shape:"",lane:-1}];
  for(let i=0;i<tracks[0].length;i++){
    const next:State[]=[];
    for(const [lane,track] of tracks.entries()){
      const row=track[i],price=prices[i];
      if(lane&&!feasible(tracks[0][i],row,price))continue;
      const local=row.pages*115+row.slack-row.marks.reduce((n,m)=>n+(price.get(m)??0),0);
      let best:State|undefined;
      for(const prev of states){
        const cost=local+prev.cost+(prev.shape&&prev.shape===row.shapes[0]?12:0);
        if(!best||cost<best.cost)best={cost,shape:row.shapes.at(-1)??"",lane,prev};
      }
      next.push(best!);
    }
    states=next;
  }
  let last:State|undefined=states.reduce((a,b)=>b.cost<a.cost?b:a);
  const picks:number[]=[];
  while(last?.prev){picks.push(last.lane);last=last.prev}
  return picks.reverse();
}
function inventory(g:Group):Price{
  const price:Price=new Map();
  for(const b of g.blocks as Source[])for(const item of b.lightReadings??[]){
    const t=item.reading;
    price.set(mark(item),t.event?.utility??(t.kind==="table"?38:73));
  }
  return price;
}
function alternatives(price:Price){
  const keys=[...price.keys()].sort((a,b)=>price.get(b)!-price.get(a)!);
  const plans=[new Set<string>()];
  if(!keys.length)return plans;
  const add=(ids:string[])=>{
    if(!plans.some(s=>s.size===ids.length&&ids.every(x=>s.has(x))))plans.push(new Set(ids));
  };
  add(keys);
  add(keys.slice(0,1));
  if(keys.length>2)add(keys.slice(0,2));
  if(keys.length>1)add(keys.slice(1));
  if(keys.length>2)add(keys.slice(1,2));
  return plans;
}
function select(g:Group,ids:Set<string>){
  for(const block of g.blocks as Source[]){
    const kept=block.lightReadings?.filter(item=>ids.has(mark(item)));
    if(kept?.length)block.lightReadings=kept;
    else delete block.lightReadings;
  }
}
export async function composeSections(groups:Group[],host:Document,settings:object,measure:(groups:Group[])=>Promise<Page[]>,
  ownRendering:(groups:Group[])=>void,summarize:Summarize){
  ownRendering(groups);
  const variant=(settings as {__variant48?:Mode}).__variant48??"joint";
  if(variant==="projection")return;
  const prices=groups.map(inventory);
  if(!prices.some(p=>p.size))return;
  if(variant==="source"){groups.forEach(g=>select(g,new Set()));return}
  const plans=prices.map(alternatives);
  const at=(i:number,lane:number)=>plans[i][lane]??plans[i][0];
  const tracks:Observation[][]=[];
  const budget=plans.reduce((n,p)=>Math.max(n,p.length),1);
  for(let lane=0;lane<budget;lane++){
    const copy=structuredClone(groups);
    copy.forEach((g,i)=>select(g,at(i,lane)));
    const pages=await measure(copy);
    const rows=summarize(copy,pages,host);
    for(const [i,row] of rows.entries())if(row.marks.some(m=>!at(i,lane).has(m)))row.unsafe=true;
    tracks.push(rows);
  }
  const picks=choose(tracks,prices);
  const projected=structuredClone(groups);
  projected.forEach((g,i)=>select(g,at(i,picks[i])));
  const actual=new Set(picks).size>1?summarize(projected,await measure(projected),host):tracks[picks[0]];
  const seen=new Set<string>();
  const verified=actual.every((row,i)=>{
    const plan=tracks[picks[i]][i];
    for(const m of row.marks){if(seen.has(m))return false;seen.add(m)}
    return !row.unsafe&&(!picks[i]||feasible(tracks[0][i],row,prices[i]))&&row.source===plan.source&&
      row.ids===plan.ids&&row.pages===plan.pages&&JSON.stringify(row.marks)===JSON.stringify(plan.marks);
  });
  groups.forEach((g,i)=>select(g,at(i,verified?picks[i]:0)));
}
