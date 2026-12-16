import type {Block, MaterialReport} from "../materials/model";
import {alignRoles,matchDistinct} from "./constraints";
import {heading,observe,statusOf,tableGraphs} from "./observe";
import {assign,distinct,id,key,type BindingGraph,type ObservationFrame,type ResolutionTrace,type Role,type SourceRef,type TrialLevel} from "./model";
export {matchDistinct,alignRoles};
type Context=ReturnType<typeof heading>;
const roles:Role[]=["axis","entity","field","unit","condition","actor","predicate"];
function witnesses(rows:ObservationFrame[],role:Role){
  return distinct(rows.flatMap(r=>r[role]?[r[role]]:[]));
}
function compatible(g:BindingGraph,other:BindingGraph){
  const a=g.rows.at(-1)!,b=other.rows[0];
  if(!a.axis||!b.axis||g.scope!==other.scope||g.kind!==other.kind)return false;
  if(other.problems.length||g.problems.length)return false;
  if(a.field&&b.field&&key(a.field)!==key(b.field))return false;
  if(a.unit&&b.unit&&key(a.unit)!==key(b.unit))return false;
  if(a.condition||b.condition)return false;
  const donor=g.rows.find(r=>r.field);
  const sameAxisType=!!a.candidates.find(c=>c.via==="calendar")&&!!b.candidates.find(c=>c.via==="calendar");
  if(a.candidates.some(c=>c.via==="calendar")!==b.candidates.some(c=>c.via==="calendar"))return false;
  return !!g.header||!!donor&&!!b.field||!!a.unit&&!!b.unit&&!!donor||
    sameAxisType&&!!donor&&!b.field&&(!b.predicate||!!a.predicate&&key(a.predicate)===key(b.predicate));
}
// Sentence boundaries, headings, quote paths and the parent list define the
// scope of a missing role. Whitespace cannot provide or erase an antecedent.
export function groups(raw:string,doc:MaterialReport,t:TrialLevel){
  const result:BindingGraph[]=[];
  let active:BindingGraph|undefined,anchor:Context,intro:Context,scope:string|undefined;
  const flush=()=>{if(active)result.push(active);active=undefined};
  for(const [i,b] of doc.blocks.entries()){
    if(b.kind==="space")continue;
    if(b.kind==="heading"){flush();anchor=heading(raw,b,i);intro=undefined;continue}
    if(b.kind==="table"||b.kind==="data"){
      flush();anchor=intro=undefined;result.push(...tableGraphs(raw,b,i));continue;
    }
    if(!["list","paragraph"].includes(b.kind)||!b.passages?.length){flush();anchor=intro=undefined;continue}
    const group=ownership(b);
    if(group!==scope){flush();scope=group}
    const passages=b.passages;
    for(const p of passages){
      const part=observe(raw,b,i,p);
      if(!part.rows.length){
        flush();intro=undefined;
        if(!p.interrupted&&b.kind==="paragraph"&&b.scope==="body"&&passages.length===1&&p.value.trim().length<=60&&
            !b.atoms.some(a=>["predicate","time","condition","action"].includes(a.kind))&&!b.issues.includes("guarded")){
          const last=p.value.trimEnd().replace(/[:：]$/u,"").trimEnd();
          const h={...b,atoms:[{kind:"title" as const,via:"source" as const,start:p.start,end:p.start+last.length,text:last}]};
          intro=heading(raw,h,i);
        }
        anchor=undefined;
        continue;
      }
      if((b.scope==="body"&&part.scope==="body")&&(t>=3||b.kind==="list"&&t>=2)){
        const context=intro??anchor;
        if(context){part.header=context.field;part.unit=context.unit}
      }
      if(part.rows.length>1){
        flush();result.push(part);intro=undefined;
        if(b.kind!=="list")anchor=undefined;
        continue;
      }
      const join=part.scope===b.scope&&t>=2&&(b.kind==="list"||t===3);
      if(active&&active.scope===b.scope&&join&&compatible(active,part)){
        active.rows.push(...part.rows);
        active.contextual=b.kind!=="list";
      }else{
        flush();active=part;
        if(b.kind!=="list")intro=undefined;
      }
    }
  }
  flush();
  return result;
}
function ownership(b:Block){
  const group=b.path.filter(x=>x.startsWith("blockquote@")||x.startsWith("bullet_list@")||x.startsWith("ordered_list@"));
  return [b.scope,b.kind,...group].join("/");
}

function fill(g:BindingGraph,t:TrialLevel,role:Role,external?:SourceRef){
  const rows=g.rows,donors=witnesses(rows,role);
  const normals=new Set(donors.map(key));
  if(normals.size>1){
    if(role==="field"||role==="unit"||role==="entity")g.problems.push(role);
    return;
  }
  if(!rows.some(f=>!f[role]))return;
  // One donor expression must be identifiable even when two mentions
  // happen to spell the same name. No nearest-mention tie breaking.
  const donor=donors.length===1?donors[0]:donors.length===0?external:undefined;
  if(!donor||t===1){
    if(donors.length&&(role==="unit"||role==="field"||role==="entity"))g.problems.push("missing-"+role);
    return;
  }
  if(role==="unit"&&donor!==external&&g.contextual){g.problems.push("unit");return}
  // A row with fewer arguments must embed in the same role sequence.
  const template=rows.find(f=>f[role]===donor);
  const slots:Role[]=["axis","entity","field","value","unit","predicate"];
  for(const row of rows){
    if(row[role])continue;
    const local=(f:ObservationFrame,k:Role)=>f.candidates.some(c=>c.role===k&&c.via!=="context"&&c.via!=="parallel"&&c.via!=="heading");
    const shared=slots.filter(k=>template&&local(template,k)&&local(row,k));
    const order=(f:ObservationFrame,keys:Role[])=>keys.filter(k=>f[k]).sort((x,y)=>f[x]!.start-f[y]!.start);
    const full=template?order(template,[...shared,role]):[];
    if(template&&!alignRoles(full,order(row,shared))){
      if(role!=="predicate")g.problems.push("alignment");continue;
    }
    assign(row,role,donor,external===donor?"heading":g.contextual?"context":"parallel");
  }
}
export function solve(g:BindingGraph,t:TrialLevel,preverified=false):ResolutionTrace{
  const {rows}=g;
  if(g.kind==="data"||g.scope==="callout"||g.scope==="task")g.problems.push("protected");
  const explicit=rows.filter(r=>r.domain.length);
  if(new Set(witnesses(rows,"predicate").map(key)).size>1)g.problems.push("predicate");
  if(rows.length<2)g.problems.push("single");
  if(explicit.length!==rows.length)g.problems.push("missing-axis");
  const origins=distinct(rows.flatMap(f=>f.domain)).sort((a,b)=>a.start-b.start);
  const index=new Map(origins.map((a,i)=>[id(a),i]));
  const bijection=preverified&&rows.every(r=>r.axis&&r.domain.length===1&&id(r.axis)===id(r.domain[0]))&&
    new Set(rows.map(r=>key(r.axis!))).size===rows.length;
  if(!bijection&&rows.length>1&&explicit.length===rows.length){
    if(new Set(origins.map(key)).size!==origins.length)g.problems.push("duplicate-axis");
    const matching=matchDistinct(rows.map(r=>r.domain.map(a=>index.get(id(a))!)),4096,g.aligned);
    if(matching.state!=="unique")g.problems.push(matching.state);
    else for(const [j,f] of rows.entries()){
      const chosen=origins[matching.mapping[j]];
      if(!f.axis||f.axis!==chosen)assign(f,"axis",chosen,"parallel");
    }
  }
  const states=rows.map(f=>f.condition&&statusOf(f.condition));
  if(states.some(Boolean)){
    if(states.some(s=>!s||s==="part"||s==="estimate"))g.problems.push("scope");
    if(new Set(states).size>1&&(!g.direct||states.some(s=>s!=="actual"&&s!=="target")))g.problems.push("status");
  }
  fill(g,t,"entity");
  // A free-standing title cannot overwrite a dimensioned measurement.
  // An explicit unit in the title itself provides a schema witness.
  fill(g,t,"field",g.unit||rows.every(f=>!f.unit)?g.header:undefined);
  fill(g,t,"unit",g.unit);
  fill(g,t,"predicate");
  if(rows.some(f=>!f.field&&!f.unit))g.problems.push("missing-field");
  if(rows.some(f=>f.field&&f.axis&&key(f.field)===key(f.axis)))g.problems.push("identity");
  if(rows.some(f=>f.actor&&f.actor===f.entity))fill(g,t,"actor");
  if(rows.some(f=>f.actor&&f.actor===f.axis)&&rows.some(f=>!f.actor)&&rows.every(f=>f.axis&&f.field)){
    for(const f of rows)if(!f.actor&&f.axis&&f.predicate)assign(f,"actor",f.axis,"parallel");
  }
  const shared=roles.flatMap(role=>witnesses(rows,role).flatMap(donor=>{
    const receivers=rows.flatMap((f,i)=>f[role]&&id(f[role])===id(donor)?[i]:[]);
    return receivers.length>1?[{role,donor,receivers}]:[];
  }));
  const refs=rows.flatMap(f=>f.candidates.map(p=>p.ref));
  const status=rows.length<2||rows.some(r=>!r.axis)?"incomplete":g.problems.length?"suggested":"confirmed";
  return {start:Math.min(...refs.map(x=>x.start)),end:Math.max(...refs.map(x=>x.end)),
    scope:g.scope,kind:g.kind,status,rows,shared,reasons:[...new Set(g.problems)].sort()};
}

export function resolveBindings(raw:string,report:MaterialReport,t:TrialLevel=3):ResolutionTrace[]{
  return groups(raw,report,t).map(g=>solve(g,t));
}
