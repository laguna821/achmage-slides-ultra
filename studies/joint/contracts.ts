import {frame,assign,id,key,type ResolutionTrace,type SourceRef,type Role,type ObservationFrame} from "../../src/v6/binding/model";
import {nominalField} from "../reading/level";
import type {NumericKind} from "../../src/v6/parallel/contracts";
import type {Scope} from "../../src/v6/materials/model";
export type Ref=SourceRef;
export type UnitRow={value:Ref;field?:Ref;axis?:Ref;unit?:Ref;condition?:Ref;entity?:Ref;predicate?:Ref;actor?:Ref};
export type Remainder={ref:Ref;kind:"change"|"separate"|"unknown";proof:Ref[]};
export type Option=ResolutionTrace & {residual:Remainder[];basis:string;rights:string[]};
export type Region={start:number;end:number;source:"operands"|"grid";paths:Option[];why:string[]};
export type Input={raw:string;doc:import("../../src/v6/materials/model").MaterialReport};
export const overlap=(a:{start:number;end:number},b:{start:number;end:number})=>a.start<b.end&&b.start<a.end;
// A column of digits can still be ordinal, temporal or a key. Share
// the document's key classifier and preserve the role even when held.
function numericKind(r:UnitRow):NumericKind{
  const field=r.field&&key(r.field);
  if(field&&nominalField(field))return "identifier";
  if(field&&["rank","ranking","순위","등수"].includes(field))return "rank";
  if(field&&["year","date","month","연도","년도","날짜"].includes(field))return "date";
  if(!r.unit&&r.value.text.startsWith("0")&&r.value.text.length>1&&r.value.text[1]!==".")return "identifier";
  return r.unit&&key(r.unit)==="%"?"ratio":"measure";
}
export function trial(group:Region,basis:string,scope:Scope,data:UnitRow[],residual:Remainder[],hold:string[]=[]){
  const why=new Set([...group.why,...hold]);
  if(scope==="task"||scope==="callout")why.add("protected");
  if(data.length<2||data.length>64)why.add("cardinality");
  const roles:Role[]=["axis","field","unit","entity","condition","actor","predicate"];
  const rows:ObservationFrame[]=data.map((input,i)=>{
    const f=frame(input.value);
    const kind=numericKind(input);
    if(kind!=="measure"&&kind!=="ratio")why.add("non-scalar-"+kind);
    if(i&&data[i-1].value.end>input.value.start)why.add("order");
    for(const k of roles){
      const r=input[k];
      if(!r)continue;
      if(!r.text||overlap(r,input.value))why.add("unlicensed");
      assign(f,k,r,group.source==="grid"?"schema":"syntax");
    }
    if(input.axis)f.domain=[input.axis];
    if(!input.axis||!input.field||overlap(input.axis,input.field))why.add("role");
    return f;
  });
  if(new Set(rows.flatMap(r=>r.axis?[key(r.axis)]:[])).size!==rows.length)why.add("axis");
  for(const k of ["field","unit","entity","condition"] as const){
    if(new Set(rows.map(r=>r[k]?key(r[k]!):"")).size>1)why.add("mixed-"+k);
  }
  if(residual.some(a=>a.kind==="unknown"||!a.proof.length))why.add("unbound-number");
  const rights=rows.map(r=>id(r.value)),reasons=[...why].sort();
  const t:Option={start:group.start,end:group.end,kind:group.source==="grid"?"table":"prose",basis,scope,
    status:reasons.length?"suggested":"confirmed",rows,shared:[],residual,rights,reasons};
  for(const role of ["entity","unit","field","condition","predicate","actor"] as const){
    const ref=rows[0]?.[role];
    if(ref&&rows.length>1&&rows.every(r=>r[role]&&id(r[role]!)===id(ref)))
      t.shared.push({role,donor:ref,receivers:rows.map((_,i)=>i)});
  }
  group.paths.push(t);
}
