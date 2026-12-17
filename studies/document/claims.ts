import {comparisonsIn,discourseVetoes,extendsAnaphor,localFragments,relationGuard} from "../reading/comparisons";
import {numeralLedger} from "../reading/quantity";
import {retainObservations} from "../reading/intent";
import {syntax} from "./grammar";
import {read} from "../../src/v6/parallel/read";
import {interpret as events} from "../event/claims";
import {clauses} from "../event/units";
import {settle,id,key,intersects,mark,witness,type Ref,type Clause,type Draft} from "../event/model";
import type {Options} from "../../src/v6/parallel/contracts";
import type {MaterialReport} from "../../src/v6/materials/model";
import {observationRoles,occurrence,sharedRoles,type RoleCandidate,type ResolutionTrace} from "../../src/v6/binding/model";
import {observeClause,resolveRoleLinks} from "./role-links";
import {crossesArgument,sourceReading} from "../reading/claim";

const groupKey=(rows:Ref[])=>rows.map(id).join(",");
const signature=sourceReading;
// Dominance requires identical measured pairs and containment of every
// supplied role and sharing edge. Do not erase conflicting actors or predicates.
function subsumes(a:ResolutionTrace,b:ResolutionTrace){
  if(a.kind!==b.kind||a.scope!==b.scope||a.rows.length!==b.rows.length)return false;
  return b.rows.every((row,j)=>observationRoles.every(k=>!row[k]||a.rows[j][k]&&occurrence(row[k])===occurrence(a.rows[j][k]!))&&
    (!row.fieldParts||JSON.stringify(row.fieldParts.map(occurrence))===JSON.stringify(a.rows[j].fieldParts?.map(occurrence))))&&
    b.shared.every(x=>a.shared.some(y=>x.role===y.role&&id(x.donor)===id(y.donor)&&x.receivers.join(",")===y.receivers.join(",")));
}
const distinct=(refs:Ref[])=>[...new Map(refs.map(r=>[id(r),r])).values()].sort((a,b)=>a.start-b.start);
const cross=(t:ResolutionTrace,u:ResolutionTrace)=>t.rows.some(a=>u.rows.some(b=>intersects(a.value,b.value)));
const protectedReason=new Set(["qualified","protected-syntax","voice","unresolved-suffix","partial-unit","unconsumed-argument","unit-change","unit-scope","unasserted-source","role-collision","condition-scope","guarded"]);
const distributive=new Set(["각각","respectively","각기"]);
function candidates(raw:string,p:Clause){
  const tree=syntax(raw,p.words,p.owner), n=p.amounts.length;
  const overt=p.words.some(w=>distributive.has(w.text.toLowerCase()));
  const refers=p.words.some(w=>w.tag==="PRON");
  const measures=p.amounts.flatMap(a=>a.unit?[a.value,a.unit]:[a.value]);
  const nodes=tree.nodes.filter(r=>!measures.some(m=>intersects(r,m)));
  const subjects=nodes.filter(x=>x.role==="topic"||x.role==="subject"||x.role==="object")
    .filter(r=>!p.words.some(t=>intersects(t,r)&&t.tag==="PRON"));
  const heads=distinct(subjects.filter(r=>!p.dates.some(t=>intersects(t,r))));
  const axes=new Map<string,Ref[]>();
  function add(xs:Ref[]){
    const list=distinct(xs);if(n&&list.length===n)axes.set(groupKey(list),list);
  }
  add(p.dates);
  // Prepositional or case-bearing constituents form sibling tracks.
  const links=new Map<string,Ref[]>();
  for(const a of nodes.filter(x=>x.role==="oblique")){
    const list=links.get(a.mark)??[];list.push(a);links.set(a.mark,list);
  }
  for(const list of links.values())add(list);
  const distributed=nodes.filter(x=>x.role==="nominal"||x.role==="modifier");
  if(overt&&heads.length===1)add(distributed.filter(x=>!intersects(x,heads[0])));
  const options:{axis:Ref[];field?:Ref;agent?:Ref;predicate?:Ref;guard:string[]}[]=[];
  let collective=false;
  for(const axis of axes.values()){
    const positions=axis.map(a=>p.amounts.filter(m=>m.right<=a.start).length);
    const aligned=positions.every((v,i)=>v===i)||positions.every((v,i)=>v===i+1);
    if(!aligned&&!overt){collective=true;continue}
    // POS homographs can be enclosed by an explicitly determined NP.
    // Reconcile the lexical barrier only when every potential verb is
    // structurally accounted for and the finite head is unambiguous.
    const finites=p.words.filter(w=>w.tag==="AUX");
    const verbal=p.words.filter(w=>["VERB","VV","XSV"].includes(w.tag));
    const nominalized=finites.length===1&&verbal.length>0&&verbal.every(w=>w.tag==="VERB"&&
      nodes.some(node=>node.role==="nominal"&&node.start<w.start&&w.end<=node.end&&
         p.words[p.words.findIndex(t=>t.start===node.start)-1]?.tag==="DET"));
    const guard=p.guards.filter(k=>!(overt&&k==="cardinality")&&!(k==="competing-predicates"&&nominalized));
    const free=heads.filter(h=>!axis.some(a=>intersects(h,a)));
    const field=tree.patient&&free.some(f=>id(f)===id(tree.patient!))?tree.patient:
      new Set(free.map(key)).size===1?free[0]:undefined;
    if(free.length>1&&!tree.patient&&new Set(free.map(key)).size>1)guard.push("ambiguous-field");
    if(!field&&!refers)continue;
    if(tree.actor&&field&&intersects(tree.actor,field)&&tree.predicate)guard.push("agent-is-field");
    if(tree.nodes.filter(x=>x.role==="predicate").length>1)guard.push("predicate-scope");
    options.push({axis,field,agent:tree.predicate?tree.actor:undefined,predicate:tree.predicate,guard});
  }
  return {p,tree,options,collective,refers};
}
// Intersect licensed domains before filling any slots. Local and shared
// constituents keep their original coordinates even across sentence boundaries.
export function interpret(raw:string,doc:MaterialReport,opts:Options={}){
  const base=events(raw,doc,"both",opts);
  const {scopes,evidence}=read(raw,doc,[],opts);
  const parts=clauses({raw,doc},scopes).map(p=>candidates(raw,p));
  const inputs=new Map<number,RoleCandidate[]>();
  for(const e of evidence){
    const bucket=inputs.get(e.value.start)??[];
    bucket.push({role:e.role,ref:e.ref,via:e.via==="numeric"?"measure":e.via==="document"?"context":"syntax",basis:e.family});
    inputs.set(e.value.start,bucket);
  }
  const observed=parts.map(({p,tree})=>{
    const local=localFragments(p);
    return observeClause(p,tree,p.amounts.map((m,i)=>{
      const partial=local[i],evidence:RoleCandidate[]=[...inputs.get(m.value.start)??[]];
      for(const ref of partial?.axes??[])evidence.push({role:"axis",ref,via:"syntax",basis:"paired-axis"});
      if(partial?.predicate)evidence.push({role:"predicate",ref:partial.predicate,via:"syntax",basis:"finite-head"});
      if(partial?.event)evidence.push({role:"field",ref:partial.event,via:"syntax",basis:"event-head"});
      if(local[0]?.continuation)evidence.push({role:"field",ref:local[0].continuation,via:"context",basis:"continuation"});
      return evidence;
    }));
  });
  const source=new Map(observed.flat().map(r=>[r.value.start,r]));
  const certificates=parts.map(({p,tree,options},i)=>({start:p.start,end:p.end,forest:tree,
    bindings:options.map(o=>({field:o.field,axes:o.axis})),quantities:p.amounts.map(m=>m.value),observed:observed[i],
    held:[] as string[],confirmed:[] as string[],readings:[] as string[]}));
  const proposed:Draft[]=[], blocked=new Map<number,string>();
  const limit=Math.min(opts.limit??4096,4096);
  for(const [i,a] of parts.entries()){
    const p=a.p;
    const hold=(why:string)=>p.amounts.forEach(x=>blocked.set(x.value.start,why));
    if(a.tree.limited||a.tree.nodes.length*Math.max(1,p.amounts.length,a.options.length)>limit){hold("search-limit");continue}
    if(a.tree.nodes.filter(x=>x.role==="predicate").length>1&&p.words.some(w=>distributive.has(w.text.toLowerCase())))hold("predicate-scope");
    if(a.collective)hold("collective-scope");
    if(p.guards.some(x=>protectedReason.has(x)))hold("guarded");
    for(const o of a.options){
      let prev:typeof a|undefined, field=o.field,axis=o.axis,amounts=p.amounts,barriers=o.guard;
      if(amounts.length===1&&i&&a.refers&&!field){
        const before=parts[i-1],prior=before.options[0];
        if(before.options.length!==1||!prior.field||prior.axis.length!==1||before.p.scope!==p.scope||
          before.p.owner!==p.owner&&p.scope!=="body"||before.p.end>p.start||
          raw.slice(before.p.end,p.start).trim()||prior.guard.length||before.tree.predicate||o.predicate)continue;
        prev=before;field=prior.field;axis=[...prior.axis,...axis];amounts=[...before.p.amounts,...amounts];
      }
      if(!field||amounts.length<2)continue;
      const begin=prev?.p.start??p.start;
      if(raw.slice(begin,p.end).includes("~~")||raw.slice(begin,p.end).includes("`"))barriers=barriers.concat("unasserted-source");
      const shared={field,actor:o.agent,predicate:o.predicate};
      proposed.push({shared,scope:p.scope,start:begin,end:p.end,source:prev?"shared-subject":"phrase-alignment",
        barriers,members:amounts.map((amount,j)=>({amount,axis:axis[j]}))});
    }
  }
  if(opts.rotate&&opts.rotate%2)proposed.reverse();
  if(opts.duplicate)proposed.push(...proposed);
  const compare=(a:ResolutionTrace,b:ResolutionTrace)=>a.start-b.start||a.end-b.end||(signature(a)<signature(b)?-1:signature(a)>signature(b)?1:0);
  const paths=[...new Map(proposed.map(x=>settle(raw,x)).sort(compare).map(t=>[JSON.stringify([signature(t),t.reasons]),t])).values()];
  const held=base.traces.filter(t=>t.status!=="confirmed"&&t.reasons.some(r=>protectedReason.has(r)));
  const reconcile=numeralLedger(raw,parts.map(a=>a.p),parts.map(a=>a.tree));
  const pool=[...base.traces,...paths].map(reconcile).sort(compare);
  const {result:recovered,heldOwners,limited}=comparisonsIn(raw,doc,parts.map(a=>a.p),limit,source);
  function hold(t:ResolutionTrace,why:string){
    t.status="suggested";t.reasons=[...new Set([...t.reasons,why])];
    if(!t.search)return;
    if(why==="competing-bindings")Object.assign(t.search,{state:"multiple",solutions:2});
    else if(why==="search-limit")Object.assign(t.search,{state:"limit",complete:false});
    else if(!["covered-binding","continued-comparison"].includes(why))Object.assign(t.search,{state:"none",solutions:0});
  }
  for(const t of pool){
    if(t.kind!=="prose")continue;
    t.shared=sharedRoles(t.rows);
    if(t.status!=="confirmed")continue;
    if(t.rows.some(r=>r.field&&/^(?:경우|때|상황|조건)$/u.test(r.field.text)&&r.predicate)){
      hold(t,"conditional-nominal");continue;
    }
    const linked=resolveRoleLinks(t.rows,{observed:source,budget:limit,paired:true});
    t.rows=linked.rows;t.shared=linked.shared;t.search=linked.search;
    if(linked.reasons.length){
      t.status="suggested";t.reasons=[...new Set([...t.reasons,...linked.reasons])];
      continue;
    }
    const reason=t.rows.map(r=>blocked.get(r.value.start)).find(Boolean)??(held.some(h=>cross(t,h))?"protected-reading":undefined);
    if(reason)hold(t,reason);
  }
  const all=[...pool,...recovered].sort(compare);
  const veto=discourseVetoes(raw,doc,all);
  for(const t of all)if(t.status==="confirmed"){
    if(t.rows.some(r=>limited.has(r.value.start)||blocked.get(r.value.start)==="search-limit")){hold(t,"search-limit");continue}
    const guard=relationGuard(raw,doc,t,heldOwners,veto)??(t.kind==="prose"?crossesArgument(raw,t,doc,certificates):undefined);
    if(guard)hold(t,guard);
  }

  // Freeze the admissible relation before adjudicating any individual
  // path. Equivalent witnesses form one class, not an extra vote. A fully
  // witnessed extension dominates a strict subset. Distinct maximal
  // readings that consume a common value defeat each other simultaneously.
  const viable=all.filter(t=>t.status==="confirmed"&&t.kind!=="table");
  const decisions=new Map<ResolutionTrace,string>();
  const leaders:ResolutionTrace[]=[];
  for(const t of viable){
    const equivalent=leaders.find(u=>subsumes(t,u)&&subsumes(u,t));
    if(equivalent)decisions.set(t,"covered-binding");
    else leaders.push(t);
  }
  for(const t of leaders){
    if(leaders.some(u=>u!==t&&subsumes(u,t)))decisions.set(t,"covered-binding");
    else if(leaders.some(u=>u!==t&&extendsAnaphor(u,t)))decisions.set(t,"continued-comparison");
  }
  const maximal=leaders.filter(t=>!decisions.has(t));
  const unresolved=all.filter(t=>t.search?.state==="multiple"&&t.search?.solutions===2);
  for(const t of maximal){
    if(maximal.some(u=>u!==t&&cross(t,u))||unresolved.some(u=>cross(t,u)))decisions.set(t,"competing-bindings");
  }
  for(const [t,why] of decisions)hold(t,why);
  const byValue=new Map<number,ResolutionTrace[]>();
  for(const t of all)for(const row of t.rows){
    const bucket=byValue.get(row.value.start)??[];bucket.push(t);byValue.set(row.value.start,bucket);
  }
  for(const [i,{p}] of parts.entries()){
    const cert=certificates[i];
    const paths=[...new Set(p.amounts.flatMap(m=>byValue.get(m.value.start)??[]))];
    const accepted=paths.filter(t=>t.status==="confirmed");
    cert.held=p.amounts.flatMap(m=>blocked.get(m.value.start)??[]);
    cert.confirmed=accepted.map(mark);cert.readings=accepted.map(sourceReading);
    if(!p.amounts.length)continue;
    const exhausted=p.amounts.some(m=>limited.has(m.value.start)||blocked.get(m.value.start)==="search-limit");
    const why=[...new Set([...p.guards,...cert.held,exhausted?"search-limit":"partial-observation"])];
    all.push({start:p.start,end:p.end,scope:p.scope,kind:"prose",status:"incomplete",reasons:why,
      rows:observed[i],shared:[],search:{state:exhausted?"limit":"none",complete:!exhausted,states:exhausted?limit:0,solutions:0}});
  }
  return {traces:retainObservations(raw,doc,all,parts.map(x=>x.p)),certificates};
}
