import {id,key,witness,type ResolutionTrace} from "../../src/v6/binding/model";
import {trial,type Ref,type UnitRow,type Region,type Option} from "../joint/contracts";
import type {Scope,Block} from "../../src/v6/materials/model";
import type {Lexeme} from "../../src/v4/language";
export {id,key,witness};
export type {Ref,Block,Lexeme,Option,UnitRow,Region};
export type Span={start:number;end:number};
export type Amount={value:Ref;unit?:Ref;left:number;right:number};
export type Clause=Span&{raw:string;owner:number;words:Lexeme[];scope:Scope;amounts:Amount[];dates:Ref[];guards:string[];conditions?:Ref[]};
export type Frame={field:Ref;entity?:Ref;condition?:Ref;actor?:Ref;predicate?:Ref};
export type Member={amount:Amount;axis:Ref;own?:Frame};
export type Draft=Span&{shared:Frame;members:Member[];scope:Scope;source:string;barriers:string[];kind?:ResolutionTrace["kind"];support?:Ref[]};
export type EventTrace=Option&{event:{basis:string;proof:Ref[];borrowed:{role:string;from:Ref;to:Ref}[];utility:number}};
export const inside=(a:number,b:number)=>(r:Span)=>r.start>=a&&r.end<=b;
export const intersects=(a:Span,b:Span)=>a.start<b.end&&a.end>b.start;
export const scopeOf=(p:Clause,a=p.start,z=p.end)=>p.words.filter(inside(a,z));
export const part=(p:Clause,a:number,z:number)=>witness(p.raw,p.owner,a,z);
export const label=(a:Ref|undefined)=>a?key(a):"";
export const range=(p:Clause,ws:Lexeme[])=>ws.length?part(p,ws[0].start,ws.at(-1)!.end):undefined;
export function sameUnit(x:Ref,y:Ref){
  // SI case matters (mW and MW). Do not infer dimensions by spelling similarity.
  return x.text.normalize("NFC")===y.text.normalize("NFC");
}
export function mark(t:ResolutionTrace){return t.rows.map(r=>id(r.value)).join("_")}
export function settle(raw:string,d:Draft):EventTrace{
  const region:Region={source:d.kind==="table"?"grid":"operands",start:d.start,end:d.end,paths:[],why:[...d.barriers]};
  const why=region.why;
  const units=d.members.flatMap(m=>m.amount.unit?[m.amount.unit]:[]);
  const explicit=units[0];
  if(explicit&&units.some(u=>!sameUnit(explicit,u)))why.push("unit-change");
  const suffix=explicit&&units.length===1&&explicit.start>=d.members.at(-1)!.amount.value.end;
  if(units.length&&units.length!==d.members.length&&!suffix)why.push("unit-scope");
  const borrowed:EventTrace["event"]["borrowed"]=[];
  const data=d.members.map(({amount,axis,own})=>{
    const row:UnitRow={value:amount.value,axis,unit:amount.unit??(suffix?explicit:undefined)};
    for(const role of ["field","entity","condition","actor","predicate"] as const){
      const local=own?.[role],common=d.shared[role];
      if(local&&common&&label(local)!==label(common)&&role!=="predicate")why.push("changed-"+role);
      const source=local??common;
      if(!source)continue;
      row[role]=source;
      if(!local)borrowed.push({role,from:source,to:amount.value});
    }
    if(!amount.unit&&row.unit)borrowed.push({role:"unit",from:row.unit,to:amount.value});
    const unique=[axis,row.field,row.condition,row.entity,amount.value,row.unit].filter((r):r is Ref=>!!r);
    if(unique.some((x,i)=>unique.slice(i+1).some(y=>intersects(x,y))))why.push("role-collision");
    return row;
  });
  // Do not give an upstream confirmed reading permission to bypass a hard conflict.
  const proof=[...new Map([...data.flatMap(r=>Object.values(r) as Ref[]),...(d.support??[])].filter(Boolean).map(r=>[id(r),r])).values()];
  if(proof.some(r=>r.start<0||r.end>raw.length||!r.text||r.text!==raw.slice(r.start,r.end)))why.push("bad-ref");
  trial(region,d.source,d.scope,data,[]);
  const t=region.paths[0];
  const utility=(d.kind==="table"?38:98)+Math.min(45,12*(data.length-2))+
    (d.shared.condition?12:0)+(d.shared.entity?8:0)+(new Set(data.map(r=>r.value.text)).size===1?-45:0);
  return {...t,kind:d.kind??t.kind,event:{basis:d.source,proof,borrowed,utility}};
}
