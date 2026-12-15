import {id,key,type Role} from "../../src/v6/binding/model";
import {intersects,type EvidenceLink,type InterpretationForest,type MeasurementFrame} from "./contracts";

export const has=(e:EvidenceLink,...names:string[])=>e.via.some(n=>names.includes(n));
const labelled=(axis:EvidenceLink)=>has(axis,"time","identifier","parallel")&&axis.rank>=10;
const local=(e:EvidenceLink)=>has(e,"local","constituent","ownership","subject");
// A frame records every admissible span. Scope-level decisions are deferred.
// Neither the score of a reader nor the number of duplicate readers is a vote.
export function measure(g:InterpretationForest){
  const indexed=new Map(g.domains.map(d=>[id(d.value),d]));
  for(const scope of g.observations.scopes)for(const value of scope.members){
    const domain=indexed.get(id(value));
    if(!domain)continue;
    const f:MeasurementFrame={domain,scope,licensed:{}};
    const all=(role:Role)=>domain.choices[role]??[];
    const accept=(r:Role,p:(e:EvidenceLink)=>boolean)=>{f.licensed[r]=all(r).filter(p)};
    if(scope.kind==="table"||scope.kind==="data"){
      for(const r of ["axis","unit","condition","field","entity"] as Role[])
        accept(r,e=>has(e,scope.lane.startsWith("row/")?"matrix":"schema"));
    }else{
      accept("unit",e=>has(e,"count-link","count-head","section","measure","heading"));
      accept("condition",e=>has(e,"adjunct","state","bound"));
      const reserved=[...f.licensed.unit!,...f.licensed.condition!];
      const clear=(e:EvidenceLink)=>!reserved.some(x=>intersects(e.ref,x.ref))&&
        !scope.members.some(x=>intersects(e.ref,x));
      const amount=all("axis").filter(labelled);
      accept("axis",e=>clear(e)&&(labelled(e)||local(e)));
      const state=f.licensed.condition!.some(e=>has(e,"adjunct"));
      accept("field",e=>clear(e)&&(local(e)||has(e,"section"))&&
        !amount.some(a=>intersects(a.ref,e.ref))&&(!state||!has(e,"ownership")||has(e,"local")));
      accept("entity",e=>clear(e)&&has(e,"ownership","subject")&&!state);
      accept("actor",e=>clear(e)&&has(e,"subject"));
      accept("predicate",e=>clear(e)&&has(e,"action"));
      for(const c of f.licensed.condition!)if(!has(c,"adjunct"))
        g.qualifiers.push({type:"local",ref:c.ref,members:[id(value)]});
    }
    g.frames.push(f);
  }
}
export function axes(f:MeasurementFrame){
  const list=f.licensed.axis??[],schema=list.filter(x=>has(x,"schema","matrix"));
  const direct=list.filter(labelled);
  return schema.length?schema:direct.length?direct:list.filter(x=>local(x)&&!list.some(y=>
    y!==x&&has(y,"constituent")&&y.ref.start<=x.ref.start&&y.ref.end>=x.ref.end&&key(y.ref)!==key(x.ref)));
}
