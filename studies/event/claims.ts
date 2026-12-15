import {ownedMatrix,rowAxes,consistentRows} from "../reading/axes";
import {interpret as earlier} from "../joint/interpret";
import type {Input} from "../joint/contracts";
import type {Options} from "../../src/v6/parallel/contracts";
import type {MaterialReport} from "../../src/v6/materials/model";
import type {ResolutionTrace} from "../../src/v6/binding/model";
import {idField} from "../../src/v6/document";
import {statusOf} from "../../src/v6/binding/observe";
import {protectedScope} from "../../src/v4/evidence";
import {witness,id,key,settle,intersects,mark,type Ref,type Draft,type Amount,type Member,type Region} from "./model";
import {events} from "./events";
import {literalUnit,cell} from "./units";

const tokens=new Intl.Segmenter("en",{granularity:"word"});
const flagged=(r:Ref)=>protectedScope(r.text)||[...tokens.segment(r.text)].some(t=>t.isWordLike&&statusOf({...r,text:t.segment}));
function parseLabel(raw:string,ref:Ref){
  const r=ref.text,last=r.at(-1),open=r.lastIndexOf(last===")"?"(":last==="]"?"[":"\0");
  if(open<1||open+2>=r.length)return {field:ref};
  const field=witness(raw,ref.owner,ref.start,ref.start+open);
  const extra=witness(raw,ref.owner,ref.start+open+1,ref.end-1);
  return literalUnit(extra.text)?{field,unit:extra}:{field,condition:extra};
}
import {textRange} from "../../src/v6/binding/model";
const dimension=new Set(["measurement","measure","test","result","metric","measurements","property","parameter","지표","측정 항목","측정항목","측정 지표","측정값","측정치","평가 항목","측정 대상"]);
// Headers can form a path (subject → property or condition → property).
// A text column is not proof of a subject. The header must license its role.
const ownerHeaders=new Set(["subject","entity","item","object","device","대상","개체","측정 대상","주체","장치"]);
const contextHeaders=new Set(["condition","conditions","context","setting","조건","환경","측정 조건","상황"]);
function grids({raw,doc}:Input,held:Set<number>,prior:Map<number,Region["paths"]>){
  const output:Draft[]=[];
  for(const [i,b] of doc.blocks.entries()){
    if(b.kind!=="table"||!["body","quote"].includes(b.scope))continue;
    if(b.issues.length){
      if(b.atoms.some(a=>a.kind==="header"&&a.column===2))held.add(i);
      continue;
    }
    const cells:Ref[][]=[];
    for(const x of b.atoms)if((x.kind==="cell"||x.kind==="header")&&x.row!==undefined&&x.column!==undefined)
      (cells[x.row]??=[])[x.column]=textRange(raw,witness(raw,i,x.start,x.end));
    const [head,...rows]=cells;
    if(head?.length>=3&&!ownedMatrix(raw,b,cells)){held.add(i);continue;}
    if(!head||head.length<2||head.length>64||!rows.length||rows.length>64||
      cells.some(r=>!r||r.length!==head.length||r.filter(c=>c?.text).length!==head.length))continue;
    const safety=rows.flat().some(flagged)||head.some(r=>!contextHeaders.has(key(r))&&flagged(r))?["qualified-grid"]:[];
    const values=rows.map(row=>row.map(cell));
    function propose(name:string,subject:Ref,axes:Ref[],numbers:Amount[],condition?:Ref,sharedUnit?:Ref,entity?:Ref,guards:string[]=[],support?:Ref[]){
      const {field,unit:local}=parseLabel(raw,subject);
      const unit=local??sharedUnit;
      const barriers=[...safety,...guards];
      if(local&&sharedUnit&&local.text!==sharedUnit.text)barriers.push("unit-scope");
      if(idField.test(field.text)||axes.some(r=>!r.text))barriers.push("key");
      const members:Member[]=numbers.map((a,k)=>{
        if(a.unit&&unit&&a.unit.text!==unit.text)barriers.push("unit-scope");
        return {axis:axes[k],amount:{...a,unit:a.unit??unit}};
      });
      if(!unit&&numbers.some(n=>n.unit)&&numbers.some(n=>!n.unit))barriers.push("sparse-unit");
      output.push({shared:{field,condition,entity},members,scope:b.scope,start:b.start,end:b.end,source:name,barriers,support,kind:"table"});
    }
    // A typed scalar track and an independent textual key are order-free.
    if(head.length===2&&rows.length>1){
      for(const j of [0,1]){
        if(!values.every(r=>r[j]&&!r[1-j]))continue;
        const label=parseLabel(raw,head[j]);
        if(label.condition||!j&&!label.unit&&!values.every(r=>r[j]?.unit))continue;
        propose("typed-track",head[j],rows.map(r=>r[1-j]),values.map(r=>r[j]!));
      }
    }
    if(head.length>=4&&values.every(r=>!r[0]&&!r[1]&&r.slice(2).every(Boolean))){
      const role=key(head[0]),column=parseLabel(raw,head[1]);
      const context=contextHeaders.has(role);
      const barriers:string[]=[];
      if(!context&&!ownerHeaders.has(role)||!dimension.has(key(column.field))||
         head.slice(2).some(h=>parseLabel(raw,h).unit)||context&&column.condition)
        barriers.push("ambiguous-header-path");
      for(const [k,row] of rows.entries()){
        const extra=barriers.slice();
        if(parseLabel(raw,row[1]).condition)extra.push("ambiguous-header-path");
        propose("header-path",row[1],head.slice(2),values[k].slice(2) as Amount[],
          context?row[0]:column.condition,column.unit,context?undefined:row[0],extra);
      }
      continue;
    }
    if(head.length<3)continue;
    const plan=rowAxes(raw,cells,values,{parseLabel,dimension,ownerHeaders,contextHeaders,caption:b.caption},prior.get(b.start)??[]);
    if(plan.kind==="hold"){held.add(i);continue;}
    if(plan.kind==="column")continue;
    for(const [k,row] of rows.entries())
      propose("typed-dimension",row[0],head.slice(1),values[k].slice(1) as Amount[],
        plan.condition,plan.unit,undefined,[],[head[0]]);
  }
  return output;
}
export type Mode="previous"|"events"|"grid"|"both";
const identity=(t:ResolutionTrace)=>JSON.stringify(t.rows.map(r=>
  [r.value,r.unit,r.entity,r.field,r.axis,r.condition,r.actor,r.predicate].map(v=>v&&id(v))));
export function interpret(raw:string,doc:MaterialReport,mode:Mode,opts:Options={}){
  const base=earlier(raw,doc,"both",opts);
  if(mode==="previous")return base;
  const input={raw,doc},held=new Set<number>();
  const prior=new Map(base.regions.filter(g=>g.source==="grid").map(g=>[g.start,g.paths]));
  const parallel=[()=>mode==="grid"?[]:events(input,opts),()=>mode==="events"?[]:grids(input,held,prior)];
  if((opts.rotate??0)%2)parallel.reverse();
  const drafts=parallel.flatMap(f=>f());
  if(opts.duplicate)drafts.push(...drafts);
  const seen=new Set<string>();
  const owned=base.regions.filter(r=>r.source==="grid");
  const paths=drafts.filter(d=>d.kind==="table"||!owned.some(g=>intersects(g,d))).map(d=>settle(raw,d))
    .sort((a,b)=>a.start-b.start||a.end-b.end||(a.event.basis<b.event.basis?-1:a.event.basis>b.event.basis?1:0))
    .filter(t=>{
      const k=JSON.stringify([identity(t),t.status,t.reasons]);
      if(seen.has(k))return false;
      seen.add(k);return true;
    });
  const groups=new Map<number,ResolutionTrace[]>();
  for(const p of paths)if(p.event.basis==="typed-dimension"){
    const owner=p.rows[0].value.owner,group=groups.get(owner)??[];
    group.push(p);groups.set(owner,group);
  }
  for(const [owner,group] of groups)if(!consistentRows(group,prior.get(group[0].start)??[]))held.add(owner);
  const regions:Region[]=paths.map(t=>({source:t.kind==="table"?"grid":"operands",start:t.start,end:t.end,paths:[t],why:t.reasons}));
  const protectedPaths=paths.filter(p=>p.status!=="confirmed"&&p.reasons.some(r=>[
    "unit-change","unit-scope","sparse-unit","qualified-grid","ambiguous-header-path","unconsumed-argument","protected-syntax","qualified","role-collision"
  ].includes(r)));
  const clash=(p:ResolutionTrace,q:ResolutionTrace)=>p.rows.some(x=>q.rows.some(y=>intersects(x.value,y.value)));
  // A complete, certified event supersedes the older decomposition of
  // the same numeric bundle. Partial overlap is a competing claim.
  const traces:ResolutionTrace[]=base.traces.filter(t=>!paths.some(p=>p.status==="confirmed"&&mark(t)===mark(p)));
  traces.push(...paths);
  // Markdown cancellation and code have different assertion status from
  // emphasis. Unknown contents are still rendered, never used as evidence.
  for(const t of traces){
    if(t.status!=="confirmed"||t.kind==="table"&&mode==="events"||t.kind!=="table"&&mode==="grid")continue;
    if(t.kind==="table"&&held.has(t.rows[0]?.value.owner)){
      t.status="suggested";t.reasons.push("ambiguous-header-path");continue;
    }
    const span=raw.slice(t.start,t.end);
    const suspect=t.rows.some(r=>{
      const b=doc.blocks[r.value.owner];if(!b)return true;
      const text=raw.slice(b.start,b.end);
      return text.includes("~~")||text.includes("<del>")||b.kind==="table"&&text.includes("`")||
        b.atoms.some(a=>a.kind==="inline-code"&&intersects(a,r.value));
    });
    if(suspect||span.includes("~~")){t.status="suggested";t.reasons.push("unasserted-source")}
  }
  const complete=traces.filter(t=>t.status==="confirmed");
  for(const t of complete){
    const competing=complete.some(p=>p!==t&&clash(p,t));
    if(competing||protectedPaths.some(p=>clash(p,t))){
      t.status="suggested";t.reasons.push(competing?"competing-events":"local-conflict");
    }
  }
  // All paths, including older fallbacks, must account for an adjacent
  // count noun. A bare digit after a noun is not parallel to "N objects".
  const attachments=new Map<number,Ref>();
  for(const [i,b] of doc.blocks.entries())for(const p of b.passages??[]){
    for(let k=0;k+1<p.words.length;k++){
      const v=p.words[k],n=p.words[k+1];
      if(v.tag!=="NUM"||n.tag!=="NOUN"||n.language!=="en"||v.end>=n.start||
        raw.slice(v.end,n.start).trim()||!/[0-9]/u.test(v.text))continue;
      attachments.set(v.end,witness(raw,i,n.start,n.end));
    }
  }
  if(mode!=="grid")for(const t of traces){
    if(t.kind!=="prose"||t.status!=="confirmed")continue;
    const units=t.rows.map(r=>attachments.get(r.value.end));
    if(units.some((n,i)=>n&&!t.rows[i].unit)&&new Set(units.map(n=>n?key(n):"")).size>1){
      t.status="suggested";t.reasons.push("unresolved-noun");
    }
  }
  traces.sort((a,b)=>a.start-b.start||a.end-b.end||(mark(a)<mark(b)?-1:mark(a)>mark(b)?1:0));
  return {traces,regions:[...base.regions,...regions]};
}
