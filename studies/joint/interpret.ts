import type {MaterialReport} from "../../src/v6/materials/model";
import {type ResolutionTrace} from "../../src/v6/binding/model";
import type {Options} from "../../src/v6/parallel/contracts";
import {interpret as baseline} from "../light/index";
import {operandRegions} from "./operands";
import {gridRegions} from "./grid";
import {overlap,type Region,type Option} from "./contracts";

export type Mode="previous"|"operands"|"grid"|"both";
const competing=(a:Option,b:Option)=>a!==b&&a.rights.some(v=>b.rights.includes(v));
export function interpret(raw:string,doc:MaterialReport,mode:Mode,opts:Options={}){
  const base=baseline(raw,doc,"E",opts),input={raw,doc};
  const collect=[
    ()=>mode==="both"||mode==="grid"?gridRegions(input):[],
    ()=>mode==="both"||mode==="operands"?operandRegions(input,base.observations.scopes):[]
  ];
  if((opts.rotate??0)%2)collect.reverse();
  const regions:Region[]=collect.flatMap(fn=>fn()).sort((a,b)=>a.start-b.start||a.end-b.end||
    Number(a.source==="operands")-Number(b.source==="operands"));
  // A physical grid owns its interior, including lines Markdown interpreted
  // as prose. A competing reading cannot silently fall through to the old path.
  const grids=regions.filter(x=>x.source==="grid");
  const active=regions.filter(r=>r.source==="grid"||!grids.some(g=>overlap(g,r)));
  const traces:ResolutionTrace[]=base.traces.filter(t=>!active.some(g=>t.rows.some(r=>overlap(g,r.value))));
  const paths=active.flatMap(g=>g.paths);
  const confirmed=paths.filter(p=>p.status==="confirmed");
  for(const path of paths){
    if(confirmed.some(q=>competing(path,q))){
      path.status="suggested";path.reasons.push("competing-binding");
    }
    traces.push(path);
  }
  traces.sort((a,b)=>a.start-b.start||(a.rows[0]?.value.start??a.end)-(b.rows[0]?.value.start??b.end));
  return {traces,regions};
}
