import type { Block, Group } from "../v2/source";
import type { RelationEvidence as Fact } from "../v4/evidence";
import { reject, suggest } from "../v4/evidence";
import { framePassage, observe, type Observation } from "./clauses";
import { attribute } from "./arguments";
import { collectRecords } from "./records";
import type { Passage } from "../v4/binding";
import { resolveGrounding } from "../v4/grounding";
import { idField } from "./document";
import { cellRange, ground, type SourceSpan } from "./spans";

const same=(a:SourceSpan,b:SourceSpan)=>a.start<b.end&&b.start<a.end;
export function tableFact(b:Block,source:string):Fact|undefined {
  if(b.kind!=="table"||b.head.length!==2)return;
  return measuredFields(b,source,true)[0];
}

/** A table identifies records once. Its measurement projections have
 * distinct argument slots even when all of the row labels are shared. */
export function measuredFields(b:Block,source:string,legacy=false):Fact[] {
  if(b.kind!=="table"||!b.node||!b.semantics||b.head.length<2||b.head.length>128||
     b.rows.length<2||b.rows.length>512||b.restricted||b.media?.length||
     b.rows.some(r=>r.length!==b.head.length))return [];
  const width=b.head.length, start=b.node.source.start;
  const cells=b.semantics.spans.filter(s=>s.kind==="cell");
  if(cells.length!==width*(1+b.rows.length)||cells.some((c,i)=>c.column!==i%width))return [];
  const input=cells.map(c=>cellRange(c,start));
  const names=input.slice(0,width).map(c=>c?.text.trim().normalize("NFC").toLowerCase());
  const out:Fact[]=[];
  for(let col=1;col<width;col++){
    if(!legacy&&(!names[col]||names.indexOf(names[col])!==names.lastIndexOf(names[col])))continue;
    const f=columnFact(start,b.node.source.end,source,cells,input,width,col);
    if(f)out.push(f);
  }
  return out;
}

// A shared preposition alone cannot establish a common comparison axis.
// Use the grammatical heads of both grounded phrases and the literal
// boundaries of their clauses, independently of candidate provenance.
export function checkAxes(groups:Group[],source:string){
  for(const g of groups)for(const b of g.blocks){
    if((b.kind!=="flow"&&b.kind!=="table")||!b.node||!b.semantics)continue;
    const offset=b.node.source.start;
    for(const f of b.semantics.relations){
      if(f.status!=="confirmed"||!f.proof)continue;
      if(b.kind==="table"){
        // Project the actual cells, never the surrounding Markdown pipes
        // or an unrelated column, into the block-local witness contract.
        const {field,labels,values}=f.proof;
        if(field&&labels.length&&values.length===labels.length){
          const cells=[field,...labels,...values].sort((a,b)=>a.start-b.start);
          const ranges=cells.map(s=>({start:s.start-offset,end:s.end-offset}));
          if(ranges.every((s,i)=>s.start>=(i?ranges[i-1].end:f.start)&&s.start<s.end&&s.end<=f.end))
            f.support=ranges;
        }
        continue;
      }
      const frames=b.semantics.frames?.filter(x=>same(x,f.proof!.span))??[];
      if(f.kind==="sequence"&&!f.through){
        const local=b.semantics.graph?.units.filter(p=>same(p,f))??[];
        if(local.length===1&&frames.length>1){
          if(!orderedRoles(local[0],offset)){
            suggest(f,"절의 순서 또는 행동 주체가 불분명함");
            continue;
          }
          projectEvents(f,local[0],source);
        }
      }
      if(f.kind==="sequence"&&f.proof.subject){
        // In a temporal subordinate clause a topic can be the object of the
        // matrix verb. A topicalizer supplies no nominative evidence. Do not
        // turn it into an inherited actor solely from the order of events.
        const owner=f.proof.subject;
        const topic=b.semantics.graph?.units.some(p=>p.terms.some(t=>
          t.tag==="JX"&&offset+p.roots[t.start]===owner.end));
        if(topic&&frames[0]?.operator==="plain"&&frames.slice(1).some(frame=>
          frame.operator==="temporal"&&!frame.args.some(a=>a.role==="subject"||a.role==="object")))
          suggest(f,"시간 관계의 화제와 행동 주체 구별 필요");
        continue;
      }
      if(f.kind!=="comparison"||f.proof.labels.length!==2)continue;
      if(frames.length!==2||frames[1].operator!=="contrast")continue;
      const heads=f.proof.labels.map((slot,i)=>{
        const frame=frames[i];
        if(slot.start<frame.start||slot.end>frame.end)return;
        for(const p of b.semantics?.graph?.units??[]){
          const head=p.terms.filter(t=>offset+p.roots[t.start]>=slot.start&&offset+p.roots[t.end-1]<slot.end).at(-1);
          if(head)return head.tag;
        }
      });
      if(!heads[0]||!heads[1]||heads[0]!==heads[1]&&heads.every(tag=>tag==="NOUN"||tag==="PROPN"))
        suggest(f,"두 절의 비교 항목과 문법적 역할을 확인해야 함");
    }
  }
}

// An ordering edge connects independently interpretable clauses. A suffix
// attached to the previous clause cannot own the next action. A subject
// which absorbs its own subordinate predicate needs a deeper attachment
// decision before it can be shared across actions.
function orderedRoles(p:Passage,offset:number){
  let started=false,closed=false;
  let ownerSeen=false;
  for(const frame of p.frames??[]){
    if(closed||frame.operator==="initial"&&started)return false;
    if(frame.operator!=="plain")started=true;
    closed=frame.operator==="terminal";
    const subject=frame.args.find(a=>a.role==="subject");
    const transfer=ownerSeen&&frame.operator==="temporal";
    if(subject)ownerSeen=true;
    for(const t of p.terms){
      const at=offset+p.roots[t.start];
      if(at===frame.start&&frame.operator==="temporal"&&t.tag.startsWith("J"))return false;
      if(transfer&&subject&&subject.start<=at&&at<subject.end&&
         (t.tag==="ETM"||t.tag==="JKO"||t.tag==="EC"))return false;
    }
  }
  return true;
}

// The event reader supplies the name, the action reader supplies the
// predicate and its case-marked argument. Only project a whole bijection.
// Keep row.action and the outer proof intact for audit and source edits.
function projectEvents(f:Fact,p:Passage,source:string){
  const rows=f.binding?.rows;
  if(!f.proof||!rows?.length||f.subject||rows.length!==f.labels.length||
    rows.some(r=>!r.action||!r.object||r.actor||r.action.start!==r.object.start||r.action.end<r.object.end))return;
  const [claim,...more]=resolveGrounding([p]);
  if(!claim||more.length||!("kind" in claim.reading)||claim.reading.kind!=="sequence"||claim.reading.review)return;
  const names=claim.reading.labels;
  if(names.length!==rows.length||rows.some(({object:s},i)=>source.slice(s!.start,s!.end)!==names[i]))return;
  f.labels=names.slice();
  const slots=rows.map(r=>({start:r.object!.start,end:r.object!.end}));
  f.proof.labels.splice(0,f.proof.labels.length,...slots);
  for(const [i,row] of rows.entries())row.label=slots[i];
}
function columnFact(start:number,end:number,source:string,cells:import("../v4/evidence").SemanticSpan[],
  input:ReturnType<typeof cellRange>[],width:number,col:number):Fact|undefined {
  const field=input[col];
  if(!field||!input[0]||idField.test(field.text.trim())||/[?？]|예시|미확정|추정|가정|\b(?:expected|assumptions?|estimate[ds]?|example)\b/iu.test(input[0].text+" "+field.text))return;
  const labels:string[]=[],observations:string[]=[],owners:SourceSpan[]=[],values:SourceSpan[]=[];
  const unique=new Set<string>();
  let unit:string|undefined;
  for(let i=width;i<input.length;i+=width){
    const name=input[i],amount=input[i+col];
    if(!name||!amount||cells[i].row!==cells[i+col].row||cells[i].column!==0||cells[i+col].column!==col)return;
    const key=name.text.trim().normalize("NFC").toLowerCase();
    if(!key||unique.has(key))return;
    const measured=/^[-+−]?(?:[$€£₩]\s*)?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?(?:\s*[%‰\p{L}°²³/·]+)?$/u.test(amount.text);
    const suffix=amount.text.replace(/[-+−\d,.\s]/gu,"");
    if(!measured||(unit!==undefined&&unit!==suffix))return;
    unit=suffix;unique.add(key);
    labels.push(name.text);observations.push(amount.text);
    owners.push({start:name.start,end:name.end});values.push({start:amount.start,end:amount.end});
  }
  const length=source.slice(start,end).trimEnd().length;
  return {kind:"comparison",status:"confirmed",start:0,end:length,labels,observations,measure:field.text,
    rule:"원표의 고유 행 키와 공통 수치 열",proof:{span:{start,end:start+length},labels:owners,values,field:{start:field.start,end:field.end}}};
}
const order=(a:Fact,b:Fact)=>a.start-b.start||a.end-b.end||(a.kind<b.kind?-1:a.kind>b.kind?1:0);
const identity=(f:Fact)=>JSON.stringify([f.kind,f.labels,f.observations,f.subject,f.measure]);
// Structural evidence may refine the boundaries of a recognised relation.
// A scope veto, a user decision or a cross-block witness is not a weaker
// label candidate. It constrains all readings on its axis.
function arbitrate(input:Observation[]) {
  const output:Fact[]=[];
  for(const o of input){
    const f=o.fact;
    const rivals=output.filter(r=>r.kind===f.kind&&same(f,r));
    if(o.basis==="legacy"){output.push(f);continue;}
    if(rivals.some(r=>r.status!=="confirmed"||r.witness||r.through||r.slots?.length||r.condition!==undefined))continue;
    if(rivals.some(r=>r.start<f.start||r.end>f.end))continue;
    const distinct=rivals.filter(r=>identity(f)!==identity(r));
    if(distinct.length>1){
      for(const r of distinct)suggest(r,"여러 귀속이 가능함");
      suggest(f,"여러 귀속이 가능함");
    }else for(const rival of rivals)output.splice(output.indexOf(rival),1);
    output.push(f);
  }
  return output.sort(order);
}
export function resolveSection(group:Group,source:string) {
  collectRecords(group);
  for(const [i,b] of group.blocks.entries()){
    const sem=b.semantics,origin=b.node?.source.start;
    if(!sem||origin===undefined||sem.graph?.unavailable)continue;
    if(b.kind==="table"){
      const table=tableFact(b,source);
      if(table&&!sem.relations.length){table.binding=attribute(table,[],origin,source);sem.relations.push(table);}
      continue;
    }
    const units=sem.graph?.units??[],observations:Observation[]=sem.relations.map(fact=>({fact,basis:"legacy"}));
    sem.frames=[];
    for(const p of units){
      const frames=p.frames??framePassage(p,origin);
      sem.frames.push(...frames);
      if(p.guard||b.restricted||p.voice||sem.graph?.callout||p.task===false)continue;
      const prior=sem.relations.filter(f=>same(f,p));
      const candidates=observe(p,frames,source,prior,origin);
      if(frames.some(c=>c.operator==="contrast")&&!candidates.some(c=>c.basis==="parallel")&&
        /\bcompared\s+(?:to|with)\b/iu.test(p.value)){
        for(const f of prior)if(f.kind==="comparison"&&!f.slots&&!f.witness&&
            f.labels.some(l=>/\bcompared\b/iu.test(l)))reject(f);
      }
      for(const candidate of candidates){
        const f=candidate.fact;
        f.proof??=ground(f,[p],origin);
        if(f.proof)observations.push(candidate);
      }
    }
    sem.relations=arbitrate(observations);
    for(const f of sem.relations){
      if(f.status==="rejected")continue;
      if(b.restricted&&!sem.graph?.callout){reject(f);continue;}
      if(sem.graph?.callout)suggest(f,"콜아웃 본문");
      if(f.status!=="confirmed")continue;
      if(!f.proof){
        const support=f.through?group.blocks.slice(i,i+f.through+1).flatMap(block=>{
          const offset=(block.node?.source.start??origin)-origin;
          return (block.semantics?.graph?.units??[]).map(u=>({...u,start:u.start+offset,end:u.end+offset,roots:u.roots.map(r=>r+offset)}));
        }):units;
        f.proof=ground(f,support,origin);
      }
      if(!f.proof&&!f.witness&&!f.branches&&!f.partition)suggest(f,"연속된 원문 근거 확인 필요");
      if(f.proof){
        f.binding=attribute(f,units,origin,source);
        if(f.status==="confirmed"&&f.copyParts&&f.binding?.state==="incomplete")f.cutEligible=true;
        if(f.binding&&f.binding.state!=="bound")suggest(f,"전체 항목의 역할과 귀속을 확인해야 함");
      }
      f.support??=[{start:f.start,end:f.end}];
    }
    // Only contradicting assignments on one axis compete. A time axis
    // and a membership relation may legitimately use the same sentence.
    const byAxis=new Map<string,Fact[]>();
    for(const f of sem.relations)if(f.status==="confirmed"){
      const key=JSON.stringify([f.kind,f.start,f.end,f.labels,f.measure]);
      const peers=byAxis.get(key)??[];
      peers.push(f);byAxis.set(key,peers);
    }
    for(const peers of byAxis.values())if(new Set(peers.map(identity)).size>1)
      for(const f of peers)suggest(f,"같은 근거의 귀속 충돌");
  }
}
