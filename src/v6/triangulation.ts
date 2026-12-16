import type {Block,Group} from "../v2/source";
import {reject,suggest,type RelationEvidence as Fact} from "../v4/evidence";
import type {Passage} from "../v4/binding";
import {observe} from "./clauses";
import {attribute} from "./arguments";
import {ground,type SourceSpan} from "./spans";
import {collectRecords} from "./records";
import {measuredFields} from "./resolve";
import {crossReference,type SourceIndex} from "./readings";
import {assignment,compare,copyAtom,identity,intersect,pos,propagate,trace,type Reader,type ReadingCandidate} from "./evidenceGraph";
import type {Arm} from "./experiment";
import {listArguments,enforceCoverage,footprint} from "./coverage";
import {nominalRoles,sharedSteps} from "./roleProjection";

type Signals=Map<Block,Fact[]>;
export interface Join {from:number;at:number;to:number;other:number}
export interface Observations { surface:Signals; grounded:Signals; index:SourceIndex; joins:Join[]; captions:Set<Passage> }
const contains=(outer:SourceSpan,s:SourceSpan)=>outer.start<=s.start&&outer.end>=s.end;
const valueKey=(f:Fact)=>JSON.stringify(assignment(f));
function unitsFor(g:Group,index:number,through=0){
  const origin=g.blocks[index].node!.source.start;
  const result:Passage[]=[];
  for(const b of g.blocks.slice(index,index+through+1)){
    const delta=(b.node?.source.start??origin)-origin;
    for(const u of b.semantics?.graph?.units??[]){
      result.push(delta?{...u,start:u.start+delta,end:u.end+delta,roots:u.roots.map(r=>r+delta)}:u);
    }
  }
  return result;
}

// Project the admissible owners of every argument onto the original source.
// A label spanning a second actor, a number outside the attributed assertion
// or a subordinate claim cannot be kept by deleting just its competing text.
function supports(f:Fact,parts:Passage[],offset:number,source:string){
  const proof=f.proof;
  if(!proof)return false;
  const labels=f.kind==="hierarchy"?f.labels.slice(1):f.labels;
  const rows=proof.labels.map((s,i)=>({s,text:labels[i]}));
  rows.push(...proof.values.map((s,i)=>({s,text:f.observations?.[i]??""})));
  if(proof.subject)rows.push({s:proof.subject,text:f.kind==="hierarchy"?f.labels[0]:f.subject??""});
  if(!rows.length||labels.length!==proof.labels.length||proof.values.length!==(f.observations?.length??0)||
    rows.some(({s,text})=>!text||!contains(proof.span,s)||source.slice(s.start,s.end)!==text))return false;
  const eligible=parts.filter(p=>intersect(p,f)).map(p=>({start:p.start+offset,end:p.end+offset}));
  const owner=eligible.map(pos);
  const domains=rows.map(({s})=>eligible.filter(part=>contains(part,s)).map(pos));
  // The direction of each edge encodes the order in the source, never the
  // order in which a reader finished. Values and labels have independent axes.
  const edges=rows.flatMap((_,i)=>{
    if(i===0||i===labels.length||i>=labels.length+proof.values.length)return [];
    const allowed:[string,string][]=[];
    for(const a of domains[i-1])for(const b of domains[i])
      if(owner.indexOf(a)<=owner.indexOf(b)&&rows[i-1].s.end<=rows[i].s.start)allowed.push([a,b]);
    return [{left:i-1,right:i,allowed}];
  });
  return propagate(domains,edges).every(d=>d.length===1);
}

function project(g:Group,at:number,source:string,f:Fact,reader:Reader,arm:Arm):ReadingCandidate{
  const b=g.blocks[at],origin=b.node!.source;
  const units=unitsFor(g,at,f.through);
  const parts=units.filter(p=>intersect(f,p));
  const span={start:f.start+origin.start,end:f.end+origin.start};
  const atom=copyAtom(span,reader,origin.hash,f.kind);
  const out:ReadingCandidate={fact:f,atoms:[atom]};
  const protectedUnit=parts.some(p=>p.fenced||p.task===false||p.guard&&!(p.guard==="qualified"&&f.condition!==undefined));
  if(protectedUnit||b.restricted&&!b.semantics?.graph?.callout||f.status==="rejected"){
    reject(f);out.blocked="scope";return out;
  }
  if(b.semantics?.graph?.callout||parts.some(p=>p.voice))suggest(f,"인용·콜아웃 확인");
  f.proof??=ground(f,units,origin.start);
  if(!f.proof)suggest(f,"원문 좌표 확인");
  if(f.proof&&arm!=="B"){
    f.binding=attribute(f,units,origin.start,source);
    if(f.binding?.state!=="bound"||b.kind!=="table"&&!supports(f,parts,origin.start,source))
      suggest(f,"논항과 원문 범위의 일치 확인");
  }
  if(f.proof)f.support??=[{start:f.start,end:f.end}];
  return out;
}

// A literal projection of a shared actor can subsume a sentence-sized
// unsegmented label only on the same row and only with all operands intact.
function refines(x:Fact,y:Fact){
  if(x.kind!==y.kind||!x.proof||!y.proof||x.proof.labels.length!==y.proof.labels.length||
    x.condition!==y.condition||JSON.stringify(x.conditions)!==JSON.stringify(y.conditions)||
    JSON.stringify(x.observations)!==JSON.stringify(y.observations))return false;
  const coarse=y.proof;
  if(x.proof.subject&&coarse.subject&&pos(x.proof.subject)!==pos(coarse.subject)||
    JSON.stringify(x.proof.conditions?.map(pos))!==JSON.stringify(coarse.conditions?.map(pos)))return false;
  if(x.kind==="sequence"&&x.subject&&(!y.subject||y.subject===x.subject)&&x.binding?.shared?.role==="actor"){
    let improved=!y.subject;
    for(const [i,a] of x.proof.labels.entries()){
      const b=coarse.labels[i];
      if(a.start===b.start&&a.end>=b.end){
        if(a.end>b.end)improved=true;
        continue;
      }
      const actor=x.binding.rows[i]?.actor??x.proof.subject;
      if(!contains(b,a)||!actor||!contains(b,actor))return false;
      improved=true;
    }
    return improved;
  }
  if(x.kind==="comparison"&&x.proof.field&&!coarse.field&&x.measure)
    return x.proof.labels.every((s,i)=>contains(coarse.labels[i],s));
  return false;
}
function competes(a:Fact,b:Fact){
  if(a.kind!==b.kind||!intersect(a,b))return false;
  const x=a.proof,y=b.proof;
  if(a.kind!=="comparison"||!x?.field||!y?.field||intersect(x.field,y.field))return true;
  const sameRows=x.labels.length===y.labels.length&&x.labels.every((s,i)=>pos(s)===pos(y.labels[i]));
  // Distinct fields over the same subjects are independent only when
  // ownership is complete and the two sets of measurements do not overlap.
  if(!sameRows||x.values.length!==x.labels.length||y.values.length!==y.labels.length)return true;
  let j=0;
  for(const s of x.values){
    while(j<y.values.length&&y.values[j].end<=s.start)j++;
    if(j<y.values.length&&intersect(s,y.values[j]))return true;
  }
  return false;
}
export function resolveReadings(input:ReadingCandidate[]){
  const merged=new Map<string,ReadingCandidate>();
  // Canonical order prevents rule registration order, array identity or a
  // duplicate recognizer from acting as an additional vote.
  const rank=(c:ReadingCandidate)=>c.fact.status==="confirmed"?0:c.fact.status==="suggested"?1:2;
  const ordered=input.slice().sort((a,b)=>rank(a)-rank(b)||
    compare(identity(a.fact),identity(b.fact))||compare(a.fact.rule,b.fact.rule));
  for(const c of ordered){
    const key=identity(c.fact)+"|"+c.fact.status;
    const prior=merged.get(key);
    if(prior)prior.atoms.push(...c.atoms);else merged.set(key,c);
  }
  const all=[...merged.values()];
  const active=all.filter(c=>c.fact.status==="confirmed");
  const ambiguous=new Set<ReadingCandidate>();
  const shadow=new Set<ReadingCandidate>();
  for(const [i,a] of active.entries())for(const b of active.slice(i+1)){
    if(!competes(a.fact,b.fact))continue;
    if(valueKey(a.fact)===valueKey(b.fact)){shadow.add(b);continue;}
    // A complete grammatical projection may supply a missing common actor.
    // Do not use producer priority to resolve two incompatible actors.
    const x=a.fact,y=b.fact;
    if(refines(x,y))shadow.add(b);
    if(refines(y,x))shadow.add(a);
  }
  const peers=active.filter(c=>!shadow.has(c));
  for(const [i,a] of peers.entries())for(const b of peers.slice(i+1))
    if(competes(a.fact,b.fact)){ambiguous.add(a);ambiguous.add(b);}
  for(const c of ambiguous)suggest(c.fact,"같은 원문에서 귀속이 충돌함");
  for(const c of shadow){reject(c.fact);c.blocked="subsumed";}
  return all.sort((a,b)=>a.fact.start-b.fact.start||a.fact.end-b.fact.end||compare(identity(a.fact),identity(b.fact)));
}

export function triangulate(g:Group,section:number,source:string,arm:Arm,pool:Observations){
  // Repeated-field extraction gets an independent ownership view. It cannot
  // lose a record just because another reader claimed its first line.
  const records={...g,blocks:g.blocks.map(b=>({...b,semantics:b.semantics&&{...b.semantics,relations:[] as Fact[]}}))};
  collectRecords(records);
  for(const [at,b] of g.blocks.entries()){
    const sem=b.semantics;
    if(!sem||!b.node||sem.graph?.unavailable)continue;
    const units=sem.graph?.units??[];
    const observations:ReadingCandidate[]=[];
    const add=(f:Fact,reader:Reader)=>observations.push(project(g,at,source,structuredClone(f),reader,arm));
    for(const f of sem.relations)add(f,"structure");
    for(const f of records.blocks[at].semantics?.relations??[])add(f,"structure");
    for(const f of pool.grounded.get(b)??[])add(f,"predicate");
    for(const f of pool.surface.get(b)??[]){
      if(sem.relations.some(other=>other.status==="rejected"&&other.kind===f.kind&&intersect(other,f)))continue;
      add(f,"surface");
    }
    sem.frames=units.flatMap(p=>p.frames??[]);
    for(const f of sharedSteps(units,b.node.source.start,source))add(f,"predicate");
    if(b.kind==="table"){
      for(const f of measuredFields(b,source))add(f,"quantity");
    }
    for(const p of units){
      const nominal=nominalRoles(p,b.node.source.start,source);
      if(nominal)add(nominal,"predicate");
      for(const o of observe(p,p.frames??[],source,[],b.node.source.start))add(o.fact,o.basis==="parallel"?"quantity":"predicate");
      if(arm==="D"){
        const hit=crossReference(pool.captions.has(p)?{...p,fenced:false}:p,b,pool.index,source);
        if(hit){
          observations.push(hit.candidate);
          pool.joins.push({from:section,at,to:hit.group,other:hit.block});
        }
      }
    }
    if(arm==="D"){
      const link=listArguments(g,at,source);
      if(link){
        const c=project(g,at,source,link,"predicate",arm);
        const target=g.blocks[at+1].node!.source;
        c.atoms.push(copyAtom(target,"structure",target.hash,"members"));
        observations.push(c);
      }
      // The evidence horizon belongs to a reading. A one-block reading
      // must not acquire the next list merely because a competitor did.
      const scopes=new Map<number,ReadingCandidate[]>();
      for(const c of observations){
        const distance=c.fact.through??0;
        const scope=scopes.get(distance)??[];
        scope.push(c);
        scopes.set(distance,scope);
      }
      for(const [distance,scope] of scopes)
        enforceCoverage(scope,distance?unitsFor(g,at,distance):units,b.node.source.start);
    }
    const readings=resolveReadings(observations);
    sem.triangulation=readings.map(c=>{
      const evidence=trace(c,c.blocked??c.fact.rule);
      return evidence;
    });
    sem.relations=readings.map(c=>c.fact);
  }
}

// connect() assigns occurrence ordinals to duplicate nodes. No proof
// may hold a temporary ID once a resolved document becomes observable.
export function bindFootprints(groups:Group[]){
  const locations=groups.flatMap(g=>g.blocks.flatMap(b=>b.node?[b.node]:[]))
    .sort((a,b)=>a.source.start-b.source.start||b.source.end-a.source.end);
  for(const g of groups)for(const b of g.blocks){
    const sem=b.semantics;
    if(!sem?.triangulation||!b.node)continue;
    for(const [i,r] of sem.triangulation.entries())
      r.footprint=footprint(sem.relations[i],b.node.source.start,locations);
  }
}

export function reconcileDocument(groups:Group[],joins:Join[]){
  for(const {from,at,to,other} of joins){
    const attach=(a:number,i:number,b:number,j:number,reverse:boolean)=>{
      const d=groups[a].document;
      if(!d)return;
      d.dependencies.push(["table",i,j,groups[b].headingSource?.hash,groups[b].blocks[j].node?.source.hash].join("/"));
      const ok=groups[from].blocks[at].semantics?.relations.some(f=>f.status==="confirmed"&&f.proof?.labels.some(l=>contains(groups[to].blocks[other].node!.source,l)));
      if(ok&&!d.links.some(l=>l.block===i&&l.target===b&&l.other===j))
        d.links.push({block:i,target:b,other:j,kind:"evidence",status:"confirmed",basis:"reference",reverse});
    };
    attach(from,at,to,other,false);
    attach(to,other,from,at,true);
  }
  for(const g of groups)for(const b of g.blocks){
    const sem=b.semantics;
    if(!sem?.triangulation)continue;
    for(const [i,r] of sem.triangulation.entries()){
      const f=sem.relations[i];
      if(r.status!==f.status){r.status=f.status;r.reason=f.rule;}
    }
  }
}
