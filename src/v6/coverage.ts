import type {Group} from "../v2/source";
import {reject,suggest,type RelationEvidence as Fact} from "../v4/evidence";
import type {Passage} from "../v4/binding";
import {validLabel} from "../v2/atlas";
import {intersect,type ReadingCandidate} from "./evidenceGraph";
import {original,type SourceSpan} from "./spans";
import {membershipHead} from "./roleProjection";

const eligible=(p:Passage)=>!p.guard&&!p.voice&&!p.fenced&&p.task!==false&&!!p.value.trim();
const contained=(a:SourceSpan,b:SourceSpan)=>a.start<=b.start&&a.end>=b.end;
const slot=(r:SourceSpan)=>({start:r.start,end:r.end});

// Order has to be licensed by the author and supported by all items.
// Neither Markdown numbering nor parallel noun phrases imply a process.
function orderedActions(head:Passage,rows:Passage[]){
  const words=new Set(head.terms.map(t=>t.lemma.toLowerCase()));
  if(!((words.has("order")&&words.has("step"))||(words.has("순서")&&words.has("대로"))))return false;
  if(!head.frames?.some(c=>c.args.some(a=>a.role==="predicate")))return false;
  let verbs=0;
  for(const p of rows){
    if(p.frames?.length!==1||p.frames[0].guarded)return false;
    const roles=new Set(p.frames[0].args.map(a=>a.role));
    if(roles.has("subject"))return false;
    if(roles.has("predicate"))verbs++;
    else if(p.terms[1]?.tag!=="DET"||p.terms.length<3)return false;
  }
  return verbs>=Math.ceil(rows.length/2);
}

// The role-bearing phrase is the heading of a typed, open argument slot.
// Only a complete flat list in this same section can supply all its children.
// Each pointer is in the document coordinate space, even across CRLFs.
export function listArguments(g:Group,at:number,source:string):Fact|undefined{
  const head=g.blocks[at],items=g.blocks[at+1];
  if(head.kind!=="flow"||items?.kind!=="list"||items.branches||items.items.length<2||items.items.length>7)return;
  if([head,items].some(b=>b.restricted||b.media?.length||b.clips?.length||!b.node||
    !b.semantics?.graph||b.semantics.graph.unavailable||b.semantics.graph.callout))return;
  const clauses=head.semantics!.graph!.units,rows=items.semantics!.graph!.units;
  const closing=clauses.at(-1);
  if(!closing||!eligible(closing)||rows.length!==items.items.length||!rows.every(eligible))return;
  const h=head.node!.source,body=items.node!.source;
  if(source.slice(h.end,body.start).trim())return;
  const owner=membershipHead(closing,h.start);
  const steps=items.start!==null&&orderedActions(closing,rows);
  if(!!owner===steps)return;
  const children:SourceSpan[]=[];
  for(const p of rows){
    const child=original(p,0,p.value.length,body.start);
    if(!child||!steps&&p.terms.some(t=>t.tag==="EF"||t.tag==="AUX"||t.tag==="JKS"))return;
    children.push(child);
  }
  const labels=(owner?[owner,...children]:children).map(r=>source.slice(r.start,r.end));
  if(!labels.every(validLabel)||new Set(labels.map(t=>t.normalize("NFC").toLowerCase())).size!==labels.length)return;
  const span={start:h.start+closing.start,end:children.at(-1)!.end};
  return {kind:steps?"sequence":"hierarchy",labels,status:"confirmed",start:span.start-h.start,end:span.end-h.start,through:1,
    rule:steps?"명시된 순서와 각 항목의 행동":"소속 술어와 뒤따르는 목록 전체의 원문 범위",
    support:[{start:closing.start,end:closing.end},...children.map(s=>({start:s.start-h.start,end:s.end-h.start}))],
    proof:{span,subject:owner,labels:children,values:[]}};
}

// A complete ordered chain imposes an obligation on *every* segmentation,
// including earlier surface readers. Never let two labels swallow three
// actions, nor let an accepted prefix hide a later step in the same chain.
export function enforceCoverage(pool:ReadingCandidate[],units:Passage[],offset:number){
  const chains:SourceSpan[][]=[];
  let chain:SourceSpan[]=[];
  let previous:Passage|undefined;
  for(const p of units){
    if(!eligible(p)||!previous||previous.owner!==p.owner||previous.item!==p.item||previous.parent!==p.parent)chain=[];
    previous=p;
    if(!eligible(p))continue;
    for(const f of p.frames??[]){
      if(f.guarded||f.operator==="contrast"||f.operator==="plain"){chain=[];continue;}
      if(f.operator==="initial"||!chain.length){chain=[];chains.push(chain);}
      chain.push(slot(f.args.find(a=>a.role==="action")??f));
      if(f.operator==="terminal")chain=[];
    }
  }
  for(const c of pool){
    const f=c.fact;
    if(!f.proof||f.status!=="confirmed")continue;
    const proof=f.proof;
    if(f.kind==="hierarchy"&&!f.branches){
      // A projected child must never consume a second member of a
      // coordinated list. A conjunction within a compound name is
      // ambiguous, so for that reading allow inspection only.
      const joined=units.some(u=>u.terms.some(t=>{
        if(!["CCONJ","JC"].includes(t.tag)&&![",","，","、","·"].includes(t.text))return false;
        const mark=original(u,t.start,t.end,offset);
        return mark&&proof.labels.some(s=>s.start<mark.start&&s.end>mark.end);
      }));
      if(joined)suggest(f,"목록의 병렬 항목과 복합 명칭 구분 필요");
    }
    if(f.kind==="sequence"){
      for(const required of chains){
        if(required.length<2||!required.some(r=>intersect(r,proof.span)))continue;
        const labels=proof.labels.filter(a=>required.some(r=>intersect(a,r)));
        if(labels.length===required.length&&required.every((s,i)=>{
          const label=labels[i];
          if(contained(label,s))return true;
          // A repeated literal actor may have been accounted for separately
          // from an action that originally included it. Require the same
          // two endpoints and the same shared actor for this projection.
          const row=f.binding?.rows[proof.labels.indexOf(label)];
          return f.binding?.shared?.role==="actor"&&row?.actor?.start===s.start&&
            row.actor.end<=label.start&&label.end>=s.end&&row.action?.start===label.start;
        }))continue;
        reject(f);c.blocked="incomplete-action-coverage";break;
      }
    }
  }
}

/** The passage boundary, grounded operands and the supporting blocks
 * participate in different checks. A new paragraph cannot be made part of
 * the supporting evidence merely by extending the outer start/end pair. */
export interface Footprint {
  envelope:SourceSpan;
  operands:SourceSpan[];
  cues:SourceSpan[];
  supports:SourceSpan[];
  owners:string[];
}
type Origin={source:SourceSpan;id:string};
export function footprint(f:Fact,origin:number,locations:Origin[]):Footprint|undefined{
  const proof=f.proof;
  if(!proof)return;
  const fragments=[proof.subject,proof.field,...proof.labels,...proof.values,...(proof.conditions??[])];
  const operands=fragments.filter((p):p is SourceSpan=>!!p).map(slot);
  const owners:string[]=[],supports:SourceSpan[]=[];
  const cues=f.support?.map(x=>({start:x.start+origin,end:x.end+origin}))??[slot(proof.span)];
  const touched=new Set<Origin>();
  // Resolve non-local references against the *same* table of final IDs
  // as the page planner. Neither the envelope nor a neighboring block
  // can stand in for the missing location of a grounded operand.
  for(const r of [...cues,...operands]){
    let lo=0,hi=locations.length;
    while(lo<hi){
      const mid=(lo+hi)>>>1;
      if(locations[mid].source.start<=r.start)lo=mid+1;
      else hi=mid;
    }
    const target=locations[lo-1];
    if(target&&contained(target.source,r))touched.add(target);
  }
  for(const node of [...touched].sort((a,b)=>a.source.start-b.source.start)){
    owners.push(node.id);
    supports.push(slot(node.source));
  }
  return {envelope:slot(proof.span),operands,cues,supports,owners};
}
