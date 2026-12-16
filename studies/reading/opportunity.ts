import {track} from "./spread";
import type {Choice} from "../document/planner";

export type Extent={width:number;columns:number;family:string;em:number;floor:number;preferred:number};
type Candidate=Choice & {extent?:Extent};
type Mark=NonNullable<Choice["figure"]>;

// Input is ranked once by semantic eligibility and cost. No markup parsing,
// document ordinals, language or text. The floor is never applied as a style.
// We can only nominate a generated candidate with its original rights.
export function opportunities(ranked:Candidate[]){
  const first=ranked[0];
  if(!first)return [];
  const small=new Map<Mark,Candidate>(),families=new Map<string,Candidate[]>();
  for(const p of ranked){
    for(const m of p.claims??(p.figure?[p.figure]:[])){
      const current=small.get(m);
      if(!current||p.end<current.end)small.set(m,p);
    }
    if(!p.extent||p.end!==first.end||!!p.figure!==!!first.figure)continue;
    const key=p.extent.family;
    const set=families.get(key)??[];
    set.push(p);families.set(key,set);
  }
  const result=[...new Set(small.values()),first];
  // Preserve a different width or cut before another near-identical size.
  // Do not assume that height is monotonic: every option must pass geometry.
  const directions=new Set<string>();
  // Structural siblings may merely be different cuts of the same widths.
  // Give distinct width profiles priority. A measurement is never inferred.
  for(const set of families.values()){
    if(directions.size===3)break;
    const a=set[0].extent!;
    const profile=a.columns===2?track([a.width,100-a.width]):a.columns===1?"stream":a.family;
    if(directions.has(profile))continue;
    directions.add(profile);
    const smallest=set.reduce((q,p)=>q.extent!.em<=p.extent!.em?q:p);
    if(smallest.extent!.em>=smallest.extent!.floor)result.push(smallest);
  }
  return Array.from(new Set(result));
}

// A failure on an approved short interval gets one alternative treatment
// of the same occurrence before any optional larger interval. The option
// remains inside the same 64-element set. No previous run or global state.
export function* feedback(probes:Candidate[],bounded:Candidate[],accepted:()=>number){
  const next=probes.slice(),seen=new Set<Candidate>();
  const protectedMarks=new Set<Mark>();
  for(const p of probes)if(p.figure)protectedMarks.add(p.figure);
  while(next.length&&seen.size<8){
    const c=next.shift()!;
    if(seen.has(c))continue;
    seen.add(c);
    const before=accepted();
    yield c;
    if(!c.figure||!protectedMarks.delete(c.figure)||accepted()!==before)continue;
    const signature=(e:Candidate)=>e.claims??(e.figure?[e.figure]:[]);
    const license=signature(c);
    const other=bounded.find(x=>!seen.has(x)&&x.start===c.start&&x.end===c.end&&
      x.shape!==c.shape&&x.figure===c.figure&&signature(x).length===license.length&&
      signature(x).every((claim,i)=>claim===license[i]));
    if(!other)continue;
    const planned=next.indexOf(other);
    if(planned>=0)next.splice(planned,1);
    else if(seen.size+next.length>=8){
      // Trade a repeated treatment, never the last slot for a cut or license.
      let donor=-1;
      for(let j=next.length-1;j>=0;j--){
        const p=next[j],list=signature(p);
        if(!next.some((q,k)=>k!==j&&p.start===q.start&&p.end===q.end&&p.shape===q.shape&&
          signature(q).length===list.length&&list.every((v,n)=>signature(q)[n]===v)))continue;
        donor=j;
        if(!p.extent||p.extent.em>p.extent.floor)break;
      }
      if(donor<0)continue;
      next.splice(donor,1);
    }
    next.unshift(other);
  }
}
