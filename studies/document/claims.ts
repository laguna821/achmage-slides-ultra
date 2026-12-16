import {comparisonsIn,extendsAnaphor,relationGuard} from "../reading/comparisons";
import {numeralLedger} from "../reading/quantity";
import {retainObservations} from "../reading/intent";
import {syntax} from "./grammar";
import {read} from "../../src/v6/parallel/read";
import {interpret as events} from "../event/claims";
import {clauses} from "../event/units";
import {settle,id,key,intersects,mark,witness,type Ref,type Clause,type Draft} from "../event/model";
import type {Options} from "../../src/v6/parallel/contracts";
import type {MaterialReport} from "../../src/v6/materials/model";
import type {ResolutionTrace} from "../../src/v6/binding/model";

const groupKey=(rows:Ref[])=>rows.map(id).join(",");
const signature=(t:ResolutionTrace)=>JSON.stringify([t.scope,t.shared.map(x=>[x.role,id(x.donor),x.receivers]),t.rows.map(r=>[r.value,r.axis,r.field,r.unit,r.entity,r.condition,r.actor,r.predicate].map(a=>a&&id(a)))]);
// Dominance requires identical measured pairs and containment of every
// supplied role and sharing edge. Do not erase conflicting actors or predicates.
function subsumes(a:ResolutionTrace,b:ResolutionTrace){
  if(a.kind!==b.kind||a.scope!==b.scope||a.rows.length!==b.rows.length)return false;
  const slots=["value","axis","field","unit","entity","condition","actor","predicate"] as const;
  return b.rows.every((row,j)=>slots.every(k=>!row[k]||a.rows[j][k]&&id(row[k])===id(a.rows[j][k]!)))&&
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
  const scopes=read(raw,doc,[],opts).scopes;
  const parts=clauses({raw,doc},scopes).map(p=>candidates(raw,p));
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
  const all=pool.filter((t,i)=>t.status!=="confirmed"||!pool.some((u,j)=>i!==j&&u.status==="confirmed"&&subsumes(u,t)&&(!subsumes(t,u)||j<i)));
  const complete=all.filter(t=>t.status==="confirmed");
  for(const t of complete){
    if(t.kind==="table")continue;
    const why=t.rows.map(r=>blocked.get(r.value.start)).find(Boolean)??
      (held.some(h=>cross(t,h))?"protected-reading":
        complete.some(x=>x!==t&&cross(x,t))?"competing-bindings":undefined);
    if(why){t.status="suggested";t.reasons=[...t.reasons,why]}
  }
  // Recover a complete construction only when no competing accepted
  // reading or bounded search owns any of its values. Retain weaker parses
  // in the ledger as alternatives without letting a subset claim the set.
  const {result:recovered,heldOwners}=comparisonsIn(raw,doc,parts.map(a=>a.p),limit);
  for(const t of recovered){
    const overlaps=all.filter(p=>cross(t,p));
    if(overlaps.some(p=>p.status==="confirmed"&&!extendsAnaphor(t,p)||p.reasons.includes("search-limit")))continue;
    if(t.rows.some(r=>blocked.get(r.value.start)==="search-limit"))continue;
    for(const p of overlaps)if(p.status==="confirmed"){
      p.status="suggested";p.reasons=[...p.reasons,"continued-comparison"];
    }
    all.push(t);
  }
  for(const t of all)if(t.status==="confirmed"){
    const guard=relationGuard(raw,doc,t,heldOwners);
    if(guard){t.status="suggested";t.reasons=[...t.reasons,guard]}
  }
  const certificates=parts.map(({p,tree,options})=>({start:p.start,end:p.end,forest:tree,
    bindings:options.map(o=>({field:o.field,axes:o.axis})),held:p.amounts.map(m=>blocked.get(m.value.start)).filter(Boolean),
    confirmed:all.filter(t=>t.status==="confirmed"&&intersects(t,p)).map(mark)}));
  return {traces:retainObservations(raw,doc,all,parts.map(x=>x.p)),certificates};
}
