import {read} from "../../src/v6/parallel/read";
import type {Options} from "../../src/v6/parallel/contracts";
import type {Input} from "../joint/contracts";
import {partition,options,join} from "./frames";
import {clauses} from "./units";
import type {Draft} from "./model";

// Arity comes from all observations of a segment. A pair of adjacent
// unary clauses competes with both of its neighbours, never greedily.
export function events(input:Input,opts:Options):Draft[]{
  const {raw,doc}=input;
  const parts=clauses(input,read(raw,doc,[],opts).scopes).map(clause=>({clause,...partition(clause)}));
  const readings:Draft[]=[];
  for(const [i,part] of parts.entries()){
    readings.push(...options(part,parts[i-1]));
    if(i){
      const paired=join(parts[i-1],part);
      if(paired)readings.push(paired);
    }
  }
  return readings;
}
