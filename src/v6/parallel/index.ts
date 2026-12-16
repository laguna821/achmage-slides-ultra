import type {MaterialReport} from "../materials/model";
import {read} from "./read";
import {compatible,joint} from "./resolve";
import type {Arm,Dependency,Options} from "./contracts";
export function evaluateDomains(raw:string,doc:MaterialReport,arm:Arm,deps:Dependency[]=[],opts:Options={}){
  const result=read(raw,doc,arm==="C"||arm==="D"?deps:[],opts);
  if(arm==="A"||arm==="C")compatible(raw,doc,result);
  else joint(result,opts);
  return result;
}
