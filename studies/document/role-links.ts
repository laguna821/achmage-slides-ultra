import {alignRoleSolutions,matchDistinct} from "../../src/v6/binding/constraints";
import {assign,frame,key,observationRoles,occurrence,sharedRoles,witness,type ObservationFrame,type Role,
  type RoleCandidate,type SearchEvidence,type SharedRole,type SourceRef} from "../../src/v6/binding/model";
import {literalUnit} from "../event/units";
import type {Clause} from "../event/model";
import type {SyntaxForest} from "./grammar";

export type Observations=ReadonlyMap<number,ObservationFrame>;
type LinkOptions={budget?:number;ordered?:boolean;paired?:boolean;links?:readonly SharedRole[];barriers?:readonly string[];observed?:Observations};
const compare=(x:SourceRef,y:SourceRef)=>x.start-y.start||x.end-y.end||x.owner-y.owner;
const unique=(xs:SourceRef[])=>[...new Map(xs.map(x=>[occurrence(x),x])).values()].sort(compare);
const local=(row:ObservationFrame,role:Role)=>row.candidates.filter(c=>c.role===role&&!c.against?.length);
const orderedCore=(r:ObservationFrame,paired?:boolean)=>(["axis","value","unit"] as const)
  .filter(k=>r[k]&&!(k==="axis"&&paired)&&r.candidates.some(c=>c.role===k&&c.via!=="parallel"&&c.via!=="context"))
  .sort((x,y)=>compare(r[x]!,r[y]!));

// A link is a proposal about a particular source and recipient set. It is
// never a request to fill every empty cell in a column. Local witnesses
// remain intact even on failed proposals.
export function resolveRoleLinks(input:readonly ObservationFrame[],opts:LinkOptions={}){
  const budget=Math.max(0,Math.min(opts.budget??4096,4096)),reasons=new Set(opts.barriers);
  const indexed=input.map((row,i)=>({row,i})).sort((a,b)=>compare(a.row.value,b.row.value));
  const index=new Map(indexed.map((item,i)=>[item.i,i]));
  const links=(opts.links??[]).map(edge=>({...edge,receivers:edge.receivers.map(i=>index.get(i)??-1)}));
  const rows:ObservationFrame[]=indexed.map(({row:r})=>({...r,domain:r.domain.slice(),candidates:r.candidates.slice(),missing:{...r.missing}}));
  let states=0,multiple=false,limited=false,witnessed=0;
  const charge=(n:number)=>{states+=n;if(states>budget)limited=true;return !limited};
  const fail=(code:string)=>{reasons.add(code)};
  if(rows.length<2)fail("incomplete-set");
  if(rows.some((r,i)=>i&&rows[i-1].value.end>r.value.start))fail("duplicate-value");
  if(rows.length>64||!charge(rows.length))limited=true;
  for(const link of links){
    if(!charge(1))break;
    const {role,donor,receivers}=link;
    if(role==="axis"||role==="value"||!receivers.length||receivers.length!==new Set(receivers).size){
      fail("invalid-sharing");continue;
    }
    for(const index of receivers){
      const row=rows[index];
      if(!charge(1))break;
      if(!row||!Number.isInteger(index)){fail("invalid-sharing");continue}
      const existing=row[role],conflict=existing&&occurrence(existing)!==occurrence(donor);
      if(conflict){
        row.candidates.push({role,ref:donor,via:"parallel",against:["local-"+role]});
        fail("local-"+role);continue;
      }
      if(!existing)row.candidates.push({role,ref:donor,via:"parallel"});
    }
  }
  if(opts.observed&&!limited)mergeObservations(rows,opts.observed,reasons);
  const domains:SourceRef[][]=[];
  const ambiguous=new Set<string>();
  for(const row of rows){
    if(!charge(row.candidates.length+row.domain.length))break;
    const denied=new Set(row.candidates.filter(c=>c.role==="axis"&&c.against?.length).map(c=>occurrence(c.ref)));
    const axes=unique([...row.domain,...local(row,"axis").map(c=>c.ref),...(row.axis?[row.axis]:[])]).filter(r=>!denied.has(occurrence(r)));
    if(row.axis&&denied.has(occurrence(row.axis)))delete row.axis;
    domains.push(axes);row.domain=axes;
    for(const role of observationRoles){
      if(role==="value"||role==="axis")continue;
      const refs=unique([...local(row,role).map(c=>c.ref),...(row[role]?[row[role]!]:[])]);
      if(refs.length>1){multiple=true;ambiguous.add("competing-"+role);continue}
      if(refs.length===1)row[role]=refs[0];
    }
  }
  if(!limited){
    const pool=unique(domains.flat()),indices=new Map(pool.map((x,i)=>[occurrence(x),i]));
    const matching=matchDistinct(domains.map(d=>d.map(r=>indices.get(occurrence(r))!)),budget-states,opts.ordered,
      (n,solutions)=>{charge(n);witnessed=solutions});
    if(matching.state==="unique")rows.forEach((r,i)=>{r.axis=pool[matching.mapping[i]]});
    else if(matching.state==="limit")limited=true;
    else if(matching.state==="multiple"){multiple=true;ambiguous.add("competing-axis")}
    else fail("missing-axis");
  }
  for(const row of rows){
    if(!row.field&&!local(row,"field").length)fail("missing-field");
    if(!row.unit&&!row.count&&!local(row,"unit").length&&!local(row,"count").length)fail("missing-measure");
    for(const role of observationRoles){
      if(row[role])delete row.missing![role];
      else row.missing![role]??=role==="unit"&&row.count?"not-applicable":
        role==="axis"||role==="field"?"unparsed":role==="unit"?"ellipsis":"absent";
    }
  }
  // Validate the order of common local arguments only. Preposed lists
  // with an overt distributive are checked by the ordered bijection above.
  if(!limited&&!opts.ordered)for(const link of links){
    const full=rows.find(r=>r[link.role]&&occurrence(r[link.role]!)===occurrence(link.donor)&&
      r.candidates.some(c=>c.role===link.role&&c.via!=="parallel"&&c.via!=="context"));
    if(!full)continue;
    for(const i of link.receivers){
      const row=rows[i];if(!row||row===full)continue;
      const a=orderedCore(full,opts.paired),b=orderedCore(row,opts.paired).filter(k=>a.includes(k));
      if(!charge(a.length*b.length))break;
      const alignment=alignRoleSolutions(a,b);
      if(alignment.state!=="unique")fail("role-order");
    }
  }
  // A matching alone is insufficient if alignment checks are still owed.
  const solutions=reasons.size||limited&&links.length&&!opts.ordered?0:multiple&&witnessed?2:witnessed;
  if(limited)fail("search-limit");
  const search:SearchEvidence={state:limited?"limit":reasons.size?"none":multiple?"multiple":"unique",
    complete:!limited,states:Math.min(budget,states),solutions};
  for(const why of ambiguous)fail(why);
  return {rows,shared:sharedRoles(rows),search,reasons:[...reasons].sort()};
}

// Retain the partial forest before any complete grammar can win. Syntax,
// lexical quantity and calendar analyses contribute different witnesses.
// A parse failure never fabricates a heading or authorizes a measurement.
export function observeClause(p:Clause,forest:SyntaxForest,observed:readonly RoleCandidate[][]){
  return p.amounts.map((m,i)=>{
    const clause={start:p.start,end:p.end},row=frame({...m.value,clause});
    if(m.unit)assign(row,"unit",{...m.unit,clause},"measure");
    const lo=p.amounts[i-1]?.right??p.start,hi=p.amounts[i+1]?.left??p.end;
    const seen=new Set<string>();
    function add(role:Role,ref:SourceRef,via:RoleCandidate["via"],against?:string[],basis?:string){
      const key=role+":"+occurrence(ref)+":"+via+":"+basis;
      if(seen.has(key)||!ref.text)return;
      seen.add(key);row.candidates.push({role,ref,via,against,basis});
    }
    for(const c of observed[i]??[])add(c.role,c.ref,c.via,c.against,c.basis);
    for(const node of forest.nodes){
      if(node.start<lo||node.end>hi||node.start<m.right&&node.end>m.left)continue;
      if(node.role==="predicate")add("predicate",node,"syntax",undefined,"finite-head");
      else if(["topic","subject","object","oblique","agent"].includes(node.role)){
        add("axis",node,"syntax");
        if(node.role==="topic"||node.role==="object")add("field",node,"syntax");
      }
    }
    // Local argument observations are independent of a successful chart
    // grammar. Preserve the argument span, not the case suffix or determiner.
    const addSpan=(role:Role,start:number,end:number,basis:string)=>{
      if(start<lo||end>hi||end<=start)return;
      add(role,witness(p.raw,p.owner,start,end),"syntax",undefined,basis);
    };
    if(forest.predicate&&forest.actor&&forest.actor.end<=m.value.start&&
        forest.predicate.start>=lo&&forest.predicate.end<=hi)
      addSpan("actor",forest.actor.start,forest.actor.end,"agent");
    const left=p.raw.slice(lo,m.value.start),right=p.raw.slice(m.value.end,hi);
    // A counter is a measure, not the population it counts. The latter
    // is supplied by an adjacent nominal or the head of a cardinal NP.
    if(m.unit&&/^(?:개|건|명|대|회|장|곳|통|마리|권|개소|팀|가구|상자|자루|병)$/u.test(m.unit.text)){
      const n=p.words.filter(w=>w.end<=m.value.start&&w.start>=lo).at(-1);
      if(n&&/^(?:NNG|NNP|SL)$/u.test(n.tag)&&!p.raw.slice(n.end,m.value.start).trim())
        addSpan("count",n.start,n.end,"counted-head");
    }
    const noun=p.words.find(w=>w.start>=m.value.end&&w.end<=hi);
    if(noun?.language==="en"&&noun.tag==="NOUN"&&!p.raw.slice(m.value.end,noun.start).trim()&&
        noun.lemma&&!literalUnit(noun.text)&&!literalUnit(noun.lemma)&&/s$/iu.test(noun.text)&&noun.lemma!==noun.text.toLowerCase())
      addSpan("count",noun.start,noun.end,"counted-head");
    const scope=/(?:^|[.;]\s*)(?:of|among|out of)\s+(?:the\s+)?([^,;]+?),\s*$/diu.exec(left)??
      /(?:^|[\s,])([\p{L}\p{N}]+)\s+(?:중|가운데)\s*$/du.exec(left);
    if(scope?.indices?.[1]&&m.unit?.text==="%")
      addSpan("denominator",lo+scope.indices[1][0],lo+scope.indices[1][1],"population");
    const per=/\bper\s+(?:[a-z-]+\s+)?[a-z-]+(?=\s*(?:[,.;]|$)|\s+(?:for|on|in|at|and|or|over|with|by)\b)/iu.exec(right);
    if(per){
      const start=m.value.end+per.index;
      addSpan("denominator",start,start+per[0].length,"rate-base");
    }
    for(const a of left.matchAll(/(?:^|\s)([\p{L}\p{N}]+당)(?=\s)/dgu)){
      const loc=a.indices![1];
      addSpan("denominator",lo+loc[0],lo+loc[1],"rate-base");
    }
    for(const node of forest.nodes){
      if(node.start<lo||node.end>hi||node.start<m.right&&node.end>m.left)continue;
      if(node.role==="oblique"&&/^(?:에서|에는|에선|에서는|at|in)$/iu.test(node.mark))
        addSpan("place",node.start,node.end,"local-adjunct");
      if(node.role==="subject"&&/^[이가]$/u.test(node.mark)){
        if(forest.nodes.some(v=>v.role==="predicate"&&v.start>=m.right))
          addSpan("actor",node.start,node.end,"case-subject");
      }
      if(node.role==="subject"&&node.end<=m.value.start&&/^\s+(?:is|are|was|were)\s*$/iu.test(p.raw.slice(node.end,m.value.start)))
        addSpan("field",node.start,node.end,"copular-subject");
      if(node.role==="oblique"&&node.mark==="of"&&node.end<=m.value.start&&
          forest.nodes.some(x=>x.role==="subject"&&x.end<node.start))
        addSpan("entity",node.start,node.end,"nominal-complement");
    }
    for(const ref of p.dates)add("time",ref,"calendar",undefined,"date");
    const front=p.raw.slice(p.start,p.amounts[0].left);
    const intro=/^(?:on|at|during|in|over|throughout|within|before|after|by|for|from|under)\s+[^,.\n]+(?=,)/iu.exec(front);
    const time=/^(?:(?:지난|이번|다음|금|작|올|지난해|올해)\s*(?:달|해|주|월|년|학기|분기|주말|계절|상반기|하반기)|오늘|어제|내일|지난달|지난해|올해|작년|금년|그제)(?:에|의)?(?=\s|,)/u.exec(front);
    if(time)add("time",witness(p.raw,p.owner,p.start,p.start+time[0].length),"calendar",undefined,"scope");
    if(intro){
      const ref=witness(p.raw,p.owner,p.start,p.start+intro[0].length);
      const dates=p.dates.filter(x=>x.start>=ref.start&&x.end<=ref.end);
      if(dates.length===1)add("time",dates[0],"calendar",undefined,"scope");
      else if(/\b(?:before|after|during|yesterday|today|morning|evening|week|month|hour|period|night|day|quarter|season|year|annual|start|beginning|end|close)\b/iu.test(ref.text))
        add("time",ref,"calendar",undefined,"scope");
      else if(/^(?:at|in|on)\s/iu.test(ref.text))add("place",ref,"context",undefined,"scope");
    }
    for(const ref of p.conditions??[])add("condition",ref,"syntax");
    row.domain=unique(local(row,"axis").map(c=>c.ref));
    row.missing={};
    for(const role of observationRoles)if(!row[role])row.missing[role]=local(row,role).length?"unparsed":
      role==="unit"||role==="field"?"ellipsis":"absent";
    return row;
  });
}

const overlaps=(a:SourceRef,b:SourceRef)=>a.owner===b.owner&&a.start<b.end&&b.start<a.end;
const contains=(a:SourceRef,b:SourceRef)=>a.owner===b.owner&&a.start<=b.start&&a.end>=b.end;
const selected=(row:ObservationFrame,role:Role)=>row[role]??(role==="axis"&&row.domain.length===1?row.domain[0]:local(row,role)[0]?.ref);

// Reconcile each grammar's proposed links with the untouched observations.
// Negative edges stay attached to the reading: subterms, unrelated slots
// and rejected heads cannot come back through the axis domain.
function mergeObservations(rows:ObservationFrame[],source:Observations,barriers:Set<string>){
  const observed=rows.map(r=>source.get(r.value.start));
  for(const role of ["time","place"] as const){
    const scopes=observed.map((o,i)=>o?.candidates.filter(c=>c.role===role&&c.basis==="scope"&&
      !rows[i].domain.some(a=>overlaps(a,c.ref))).map(c=>c.ref)??[]);
    const first=scopes.find(s=>s.length)?.[0];
    if(!first)continue;
    const field=selected(rows[0],"field");
    const topical=field&&(/[\p{Script=Hangul}]/u.test(field.text)||observed.slice(1).every(o=>o?.candidates.some(c=>c.basis==="continuation")))&&first.end<=field.start&&
      rows.every(row=>selected(row,"field")?.start===field.start);
    const oneClause=new Set(observed.map(r=>r?.value.clause?.start)).size===1;
    for(const [i,row] of rows.entries()){
      const direct=scopes[i][0],prior=selected(row,role);
      if(direct&&key(direct)!==key(first)){barriers.add("changed-"+role);continue}
      const ref=direct??(topical||oneClause?first:undefined);
      if(!ref){barriers.add("unresolved-"+role+"-scope");continue}
      if(prior&&!contains(prior,ref)&&!contains(ref,prior)){barriers.add("competing-"+role);continue}
      if(!prior)assign(row,role,ref,direct?"syntax":"context");
    }
  }
  for(const [i,row] of rows.entries()){
    const localFrame=observed[i];if(!localFrame)continue;
    const proposed=observationRoles.flatMap(role=>{
      const ref=selected(row,role);return ref?[{role,ref}]:[];
    });
    for(const c of localFrame.candidates){
      const same=proposed.find(x=>x.role===c.role&&occurrence(x.ref)===occurrence(c.ref));
      const exactAxis=c.role==="axis"&&row.domain.some(a=>occurrence(a)===occurrence(c.ref));
      if(same||exactAxis){row.candidates.push(c);continue}
      const used=proposed.find(x=>overlaps(x.ref,c.ref));
      const direct=selected(row,c.role);
      if(c.role==="predicate"&&c.basis==="finite-head"&&direct&&key(c.ref)===key(direct)&&
        c.ref.start<row.value.start&&c.ref.start>=(rows[i-1]?.value.end??0)&&!used){
        const replacement=occurrence(direct);
        row.candidates=row.candidates.map(x=>x.role==="predicate"&&occurrence(x.ref)===replacement?
          {...x,against:["local-predicate"]}:x);
        row.predicate=c.ref;row.candidates.push(c);continue;
      }
      const exclusion=used?(used.role!==c.role?"bound-"+used.role:contains(used.ref,c.ref)?"nominal-subspan":"crosses-role"):
        c.via==="context"?"outside-event":c.role==="axis"?"unpaired-argument":"unattached-"+c.role;
      // A second grammatically paired axis at the same slot is a live
      // competitor. Merely being a nearby nominal is not such evidence.
      const competing=c.role==="axis"&&!used&&localFrame.candidates.some(alt=>alt.role==="axis"&&
        alt.basis==="paired-axis"&&!alt.against?.length&&occurrence(alt.ref)===occurrence(c.ref));
      row.candidates.push(competing?c:{...c,against:[...c.against??[],exclusion]});
    }
  }
}
