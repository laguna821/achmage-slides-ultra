import type {MaterialReport} from "../../src/v6/materials/model";
import type {Options,EvidenceAtom} from "../../src/v6/parallel/contracts";
import {compatible} from "../../src/v6/parallel/resolve";
import {id} from "../../src/v6/binding/model";
import type {Arm} from "./contracts";
import {collectGraph} from "./graph";
import {measure} from "./frames";
import {decide} from "./resolve";

export function interpret(raw:string,doc:MaterialReport,mode:Exclude<Arm,"base"|"D">,opts:Options={}){
  const g=collectGraph(raw,doc,opts);
  measure(g);
  if(mode==="A"){
    for(const d of g.observations.domains){
      for(const e of g.links.filter(x=>id(x.value)===id(d.value))){
        const slot=d.slots[e.role]??=[];
        if(!slot.some(x=>id(x.ref)===id(e.ref))){
          const entry:EvidenceAtom={role:e.role,value:e.value,ref:e.ref,via:"nominal",strength:e.rank,basis:e.basis,family:e.via[0]};
          slot.push(entry);slot.sort((a,b)=>b.strength-a.strength||a.ref.start-b.ref.start);
        }
      }
    }
    compatible(raw,doc,g.observations);g.traces=g.observations.traces;
  }else decide(g,mode!=="B",opts.limit);
  return g;
}
