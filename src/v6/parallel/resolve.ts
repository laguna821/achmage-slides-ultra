import {assign,frame,graph,id,key,type Role,type SourceRef,type ResolutionTrace} from "../binding/model";
import {groups,solve} from "../binding";
import type {MaterialReport} from "../materials/model";
import type {Analysis,BindingHypothesis,EvidenceAtom,Options,ResolutionCertificate,RoleDomain,ScopeCandidate} from "./contracts";
const overlap=(a:SourceRef,b:SourceRef)=>a.start<b.end&&b.start<a.end;
const roles:Role[]=["field","entity","unit","condition","predicate","actor"];
function options(domain:RoleDomain,role:Role,min:number){
  const seen=new Set<string>();
  return (domain.slots[role]??[]).filter(e=>{
    if(e.strength<min||seen.has(e.basis))return false;
    seen.add(e.basis);return true;
  });
}
// Only the compatibility arms cross the old early boundary. A missing or
// ambiguous slot may use a uniquely supported new witness before legacy solve.
export function compatible(raw:string,doc:MaterialReport,result:Analysis){
  const byValue=new Map(result.domains.map(d=>[id(d.value),d]));
  const owners=new Map(result.scopes.flatMap(s=>s.members.map(v=>[id(v),s] as const)));
  for(const g of groups(raw,doc,3)){
    const head=g.rows[0]&&byValue.get(id(g.rows[0].value));
    if(g.header&&doc.blocks[g.header.owner]?.kind==="heading"&&!head?.slots.field?.some(x=>x.family==="heading"&&id(x.ref)===id(g.header!))){
      g.header=undefined;g.unit=undefined;
    }
    const scopes=g.rows.map(r=>owners.get(id(r.value)));
    if(new Set(scopes.map(s=>s?.lane)).size>1)g.problems.push("boundary");
    for(const s of scopes)if(s)g.problems.push(...s.barriers);
    g.direct=g.direct&&g.rows.length===2&&scopes.every(s=>s?.direct);
    for(const row of g.rows){
      const d=byValue.get(id(row.value));
      if(!d){g.problems.push("non-measure");continue}
      for(const role of ["axis" as const,...roles]){
        if(row[role])continue;
        const opts=options(d,role,role==="field"?8:7);
        if(opts.length&&opts[0].strength!==opts[1]?.strength){
          const e=opts[0];
          if(role==="axis"&&row.domain.length)continue;
          if(e.via==="dependency"&&!(d.slots[role]??[]).some(a=>a.basis===e.basis&&a.via!=="dependency"))continue;
          assign(row,role,e.ref,"syntax");
          if(role==="axis")row.domain=[e.ref];
        }
      }
    }
    for(const row of g.rows) {
      const d=byValue.get(id(row.value));
      if(d)d.admitted=row.domain.slice();
    }
    const t=solve(g,3);result.traces.push(t);
    if(t.rows.length>1&&t.rows.every(r=>r.axis))result.assembled.push(t);
  }
}
type Path={score:number;chosen:BindingHypothesis[];tie:boolean};
export function joint(a:Analysis,opts:Options={}){
  const map=new Map(a.domains.map(d=>[id(d.value),d]));
  const eligible=new Map(a.domains.map(d=>{
    const offered=options(d,"axis",5);
    const structural=offered.filter(e=>["time","identifier","parallel","schema"].includes(e.family));
    const admitted=structural.length?structural:offered;
    d.admitted=admitted.map(x=>x.ref);
    return [id(d.value),admitted];
  }));
  // Split an adjacent run where a pair cannot share a missing argument.
  // The same heading is insufficient to connect unrelated complete claims.
  const lanes=new Map<string,ScopeCandidate[]>();
  let part=0,previous:ScopeCandidate|undefined;
  const dimension=(s:ScopeCandidate,role:"unit"|"field")=>new Set(s.members.flatMap(v=>
    options(map.get(id(v))!,role,role==="field"?9:6).map(e=>key(e.ref))));
  const separate=(left:ScopeCandidate,right:ScopeCandidate)=>{
    if(left.barriers.length||right.barriers.length||left.direct||right.direct||left.distributed||right.distributed)return true;
    if(left.members.length>1&&right.members.length>1)return true;
    return (["unit","field"] as const).some(role=>{
      const l=dimension(left,role),r=dimension(right,role);
      return l.size&&r.size&&![...l].some(k=>r.has(k));
    });
  };
  for(const s of a.scopes){
    if(!previous||s.lane!==previous.lane||separate(previous,s))part++;
    const k=s.lane+"#"+part;
    if(!lanes.has(k))lanes.set(k,[]);
    lanes.get(k)!.push(s);previous=s;
  }
  for(const parts of lanes.values()){
    const budget=Math.max(1,Math.min(4096,opts.limit??4096));
    const c:ResolutionCertificate={start:parts[0].start,end:parts.at(-1)!.end,states:0,alternatives:0,
      limited:false,accepted:[],rejected:{},held:[]};
    a.certificates.push(c);
    const tick=()=>{if(++c.states>=budget){c.states=budget;c.limited=true;return false}return true};
    const reject=(reason:string)=>{c.rejected[reason]=(c.rejected[reason]??0)+1};
    const paths:Path[]=[{score:0,chosen:[],tie:false}];
    const held=new Map<number,ResolutionTrace>();
    function interval(begin:number,through:number){
      const run=parts.slice(begin,through+1),head=run[0];
      if(!tick())return;
      const ds=run.flatMap(p=>p.members.map(v=>map.get(id(v))!));
      if(ds.length<2)return;
      if(ds.length>512){reject("extent");return}
      if(run.length>1&&run.some(p=>p.distributed||p.direct||p.barriers.length)){reject("closed-scope");return}
      // Complete independent clauses are not evidence of a larger joint claim.
      if(run.length>1&&run.filter(p=>p.members.length>1).length>1){reject("independent");return}
      const domains=ds.map(d=>eligible.get(id(d.value))!);
      const chosen:EvidenceAtom[]=[],used=new Set<string>();
      const ranked:BindingHypothesis[]=[];
      function finish(){
        if(!tick())return;
        c.alternatives++;
        const g=graph(head.scope,head.kind);
        g.contextual=run.length>1&&head.kind!=="list";
        g.direct=run.length===1&&head.direct;
        g.problems=run.flatMap(r=>r.barriers);
        const proof=new Set<string>();
        // Distinct slots with the same witness may support an assignment only
        // once. Neither extra readers nor retries are additional votes.
        let score=0;
        const bind=(v:EvidenceAtom)=>{
          if(!proof.has(v.basis)){score+=v.strength;proof.add(v.basis)}
        };
        const structured=chosen.map(x=>["time","identifier","parallel","schema"].includes(x.family)?x.family:"entity");
        if(new Set(structured).size>1)g.problems.push("axis-type");
        const axes=chosen.map(e=>e.ref);
        // Intersect local measurement domains before choosing a shared head.
        // Strong possessives/objects cannot be overridden by a weaker schema.
        const concepts=ds.map(d=>{
          const local=options(d,"field",4).filter(y=>y.family!=="heading"&&
            !axes.some(h=>overlap(h,y.ref))&&!options(d,"entity",5).some(x=>overlap(x.ref,y.ref)));
          const strong=local.filter(y=>y.strength>=9);
          return strong.length?strong:local;
        });
        const present=concepts.filter(list=>list.length);
        const shared=new Set(present[0]?.map(e=>key(e.ref)));
        for(const candidates of present.slice(1)){
          const compatible=new Set(candidates.map(e=>key(e.ref)));
          for(const name of shared)if(!compatible.has(name))shared.delete(name);
        }
        if(present.length&&!shared.size)g.problems.push("conflicting-fields");
        // Preserve each compatible measurement interpretation as its own
        // candidate. Competition happens after shared roles have been bound.
        for(const concept of shared.size?shared:[undefined]){
          if(!tick())return;
          const candidate={...g,problems:g.problems.slice(),rows:[] as typeof g.rows};
          assemble(concept,candidate);
        }
        function assemble(concept:string|undefined,g:ReturnType<typeof graph>){
        score=0;proof.clear();
        for(const [i,d] of ds.entries()){
          const f=frame(d.value),x=chosen[i];
          bind(x);
          assign(f,"axis",x.ref,x.family==="time"?"calendar":"syntax");f.domain=[x.ref];
          if(x.strength<6)g.problems.push("unsupported");
          if(!["time","identifier","parallel","schema"].includes(x.family)&&
            !(d.slots.axis??[]).some(e=>e.basis===x.basis&&e.via!=="dependency"&&e.strength>=5))g.problems.push("dependency-only");
          for(const role of roles){
            const valid=options(d,role,role==="field"?3:5).filter(y=>{
              if(role==="field"&&concept)return key(y.ref)===concept&&concepts[i].some(x=>id(x.ref)===id(y.ref));
              if(role==="field"||role==="entity")return !axes.some(h=>overlap(h,y.ref));
              return role!=="actor"||y.via!=="dependency"||y.ref.start===x.ref.start;
            });
            const best=valid[0];if(!best)continue;
            if(role==="field"&&best.family==="heading"&&ds.some(s=>options(s,"field",5).some(y=>!axes.some(h=>overlap(h,y.ref)))))continue;
            if(valid[1]?.strength===best.strength&&key(valid[1].ref)!==key(best.ref))g.problems.push("tied-"+role);
            if(role==="field"&&best.via==="dependency"&&!(d.slots.field??[]).some(y=>y.via!=="dependency"&&y.basis===best.basis))
              g.problems.push("dependency-only");
            if(role==="field"&&options(d,"entity",5).some(y=>overlap(best.ref,y.ref)))continue;
            bind(best);
            assign(f,role,best.ref,best.family==="heading"?"heading":best.family==="schema"?"schema":"syntax");
          }
          g.rows.push(f);
        }
        if(run.length>1){
          const explicit=g.rows.filter(r=>r.field||r.unit);
          const repeated=explicit.length>1&&["field","unit"].some(k=>{
            const rs=explicit.flatMap(f=>f[k as Role]?[key(f[k as Role]!)]:[]);
            return rs.length>1&&new Set(rs).size===1;
          });
          if(!repeated&&structured[0]!=="time"&&head.kind!=="list")g.problems.push("weak-bridge");
          if(g.rows.some(r=>r.condition))g.problems.push("state-boundary");
        }
        const trace=solve(g,3,true);
        a.assembled.push(trace);
        if(trace.status!=="confirmed"){
          for(const reason of trace.reasons)reject(reason);
          if(begin===through&&!held.has(begin))held.set(begin,trace);
          return;
        }
        // A positive interpretation needs an independently grounded dimension.
        if(!trace.rows.every(f=>f.field||f.unit)){reject("no-dimension");return}
        ranked.push({begin,through,trace,proof:[...proof].sort(),score:score+ds.length*20-3});
        }
      }
      function visit(i:number){
        if(!tick())return;
        if(i===ds.length){finish();return}
        for(const e of domains[i]){
          const name=key(e.ref);
          if(used.has(name)||i&&chosen[i-1].ref.end>e.ref.start)continue;
          chosen.push(e);used.add(name);visit(i+1);chosen.pop();used.delete(name);
          if(c.limited)return;
        }
      }
      if(domains.some(d=>!d.length))reject("axis-unavailable");
      else visit(0);
      ranked.sort((x,y)=>y.score-x.score);
      if(!ranked.length)return;
      if(ranked[1]&&ranked[1].score>=ranked[0].score-1){reject("competing-roles");return}
      return ranked[0];
    }
    for(let j=0;j<parts.length&&!c.limited;j++){
      // Every boundary has an explicit no-relation edge of zero weight.
      const best={...paths[j]};
      for(let i=j;i>=0&&!c.limited;i--){
        const h=interval(i,j);
        if(!h)continue;
        const prefix=paths[i],score=prefix.score+h.score;
        if(score===best.score){
          const other=prefix.chosen.concat(h);
          best.chosen=best.chosen.filter(x=>other.some(y=>y.begin===x.begin&&y.through===x.through));
          best.tie=true;
        }
        if(score>best.score){best.score=score;best.chosen=prefix.chosen.concat(h);best.tie=prefix.tie}
      }
      paths.push(best);
    }
    const out=paths.at(-1)!;
    const why=c.limited?"limit":"";
    if(out.tie)reject("competing-scope");
    const taken=new Set<number>();
    if(!why)for(const h of out.chosen){
      a.traces.push(h.trace);c.accepted.push(...h.proof);
      for(let i=h.begin;i<=h.through;i++)taken.add(i);
    }
    for(const [i,s] of parts.entries())if(!taken.has(i)){
      const reasons=why?[why]:out.tie?["competing-scope"]:s.barriers.length?s.barriers:held.get(i)?.reasons??Object.keys(c.rejected);
      if(!reasons.length)reasons.push("no-relation");
      c.held.push(...reasons);
      const trial=held.get(i);
      a.traces.push(trial&&!why?trial:{start:s.start,end:s.end,scope:s.scope,kind:s.kind,
        rows:s.members.map(frame),status:"incomplete",shared:[],reasons});
    }
    c.held=[...new Set(c.held)].sort();
  }
  a.traces.sort((x,y)=>x.start-y.start||x.end-y.end);
}
