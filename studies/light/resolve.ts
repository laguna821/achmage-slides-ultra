import {assign,frame,id,key,type Role,type SourceRef,type ResolutionTrace} from "../../src/v6/binding/model";
import {statusOf} from "../../src/v6/binding/observe";
import {axes,has} from "./frames";
import {identity,intersects,order,type DecisionTrace,type InterpretationForest,type MeasurementFrame,type Proposition,type EvidenceLink} from "./contracts";

type Option=EvidenceLink|undefined;
const unique=(xs:SourceRef[])=>new Set(xs.map(key)).size;
function groups(g:InterpretationForest,join:boolean){
  const lanes=new Map<string,MeasurementFrame[][]>();
  for(const f of g.frames){
    const name=f.scope.lane+(join?"":"@"+f.scope.start);
    const parts=lanes.get(name)??[];
    if(!parts.length||parts.at(-1)![0].scope!==f.scope)parts.push([]);
    parts.at(-1)!.push(f);lanes.set(name,parts);
  }
  return lanes;
}
function analyze(fs:MeasurementFrame[],dec:DecisionTrace,out:Proposition[],limit:number){
  const first=fs[0].scope,last=fs.at(-1)!.scope;
  const reject=(reason:string)=>{dec.rejected[reason]=(dec.rejected[reason]??0)+1;};
  function tick(){
    dec.states++;
    if(dec.states>=limit){dec.limited=true;return false}
    return true;
  }
  if(!tick())return;
  if(fs.length>64){dec.limited=true;reject("width");return}
  const choices=fs.map(axes);
  if(choices.some(c=>!c.length)){reject("absent-axis");return}
  const dispatch=(opts:Option[][],cb:(xs:Option[])=>void)=>{
    if(opts.some(o=>!o.length))return;
    const stack:Option[]=[];
    const expand=(i:number)=>{
      if(!tick())return;
      if(i===opts.length){cb(stack);return}
      for(const o of opts[i]){
        if(dec.limited)break;
        stack.push(o);expand(i+1);stack.pop();
      }
    };
    expand(0);
  };
  dispatch(choices,chosen=>{
    const labels=chosen.map(t=>t!.ref);
    if(unique(labels)!==fs.length){reject("nonunique-axis");return}
    if(labels.some((x,i)=>i&&x.start<=labels[i-1].start)){reject("nonmonotone");return}
    const blocked=new Set(fs.flatMap(f=>f.scope.barriers));
    if(fs.some(f=>f.scope.scope==="callout"||f.scope.scope==="task"||f.scope.kind==="data"))blocked.add("protected");
    const kinds=new Set(chosen.map(t=>has(t!,"time")?"date":has(t!,"identifier")?"id":
      has(t!,"schema","matrix")?"table":"nominal"));
    if(kinds.size>1)blocked.add("inconsistent-axis");
    // Independent qualifiers are obligations, not alternatives to discard.
    if(fs.some(f=>new Set(f.licensed.condition?.map(e=>id(e.ref))).size>1))blocked.add("compound-condition");
    const verbs=fs.flatMap(f=>f.domain.choices.predicate?.filter(e=>has(e,"lexical-action")).map(e=>e.ref)??[]);
    const actors=fs.flatMap(f=>f.licensed.actor?.map(e=>e.ref)??[]);
    if(unique(verbs)>1||unique(actors)>1)blocked.add("changed-argument");
    const fields=fs.map((f,i)=>{
      const list=(f.licensed.field??[]).filter(x=>!labels.some(a=>intersects(a,x.ref))&&
        !(f.licensed.entity??[]).some(e=>intersects(x.ref,e.ref)&&has(e,"subject")&&has(chosen[i]!,"time")));
      const named=list.filter(e=>!has(e,"section"));
      return named.filter(e=>!named.some(h=>h!==e&&has(h,"constituent")&&h.ref.start<=e.ref.start&&h.ref.end>=e.ref.end));
    });
    const heads=fs.flatMap(f=>f.licensed.field?.filter(x=>has(x,"section"))??[]);
    const bareTitle=!fields.some(x=>x.length)&&heads.length>0&&
      !fs.some(f=>f.licensed.unit?.some(e=>has(e,"section")));
    if(bareTitle)blocked.add("unverified-heading");
    const data=fields.some(x=>x.length)?fields.flat():heads;
    const keys=new Set(data.map(e=>key(e.ref)));
    const common=[...keys].filter(k=>fields.every(c=>!c.length||c.some(e=>key(e.ref)===k)));
    if(!common.length)blocked.add(keys.size?"different-fields":"unlicensed-measure");
    const names=common.length?common:[""];
    for(const name of names){
      if(!tick())return;
      const donors=data.filter(e=>key(e.ref)===name);
      const donated=new Map(donors.map(d=>[id(d.ref),d]));
      const perField=fields.map(local=>{
        const same=local.filter(e=>key(e.ref)===name);
        if(same.length)return same;
        // Multiple equivalent local mentions donate only the closest actual span.
        return [] as EvidenceLink[];
      });
      const other=fs.map((f,i)=>{
        const entities=(f.licensed.entity??[]).filter(e=>!labels.some(x=>intersects(x,e.ref))&&
          !donors.some(d=>intersects(e.ref,d.ref)));
        const measure=(f.licensed.unit??[]).filter(e=>!labels.some(x=>intersects(x,e.ref)));
        const direct=measure.filter(e=>!has(e,"section","heading"));
        const condition=f.licensed.condition??[];
        const available=perField[i].length?perField[i]:[...donated.values()].sort((a,b)=>
          Math.abs(a.ref.start-f.domain.value.start)-Math.abs(b.ref.start-f.domain.value.start)).slice(0,1);
        return [available,direct.length?direct:measure,condition,entities].map(x=>x.length?x:[undefined]);
      });
      dispatch(other.flat(),selection=>{
        const reasons=new Set(blocked);
        const rows=fs.map((f,i)=>{
          const r=frame(f.domain.value);
          r.domain=choices[i].map(e=>e.ref);
          assign(r,"axis",labels[i],"parallel");
          for(const [j,role] of (["field","unit","condition","entity"] as Role[]).entries()){
            const e=selection[i*4+j];if(e)assign(r,role,e.ref,has(e,"section")?"heading":"syntax");
          }
          for(const k of ["actor","predicate"] as const){
            const arr=f.licensed[k];
            if(arr?.length===1&&(!r.field||!intersects(r.field,arr[0].ref)))assign(r,k,arr[0].ref,"syntax");
          }
          return r;
        });
        const shared:ResolutionTrace["shared"]=[];
        for(const k of ["entity","unit","field","condition"] as const){
          const assigned=rows.flatMap(r=>r[k]?[r[k]!]:[]);
          if(!assigned.length)continue;
          const mixed=unique(assigned)>1;
          if(k==="condition"){
            const states=new Set(assigned.map(x=>statusOf(x)??key(x)));
            if(mixed&&(!first.direct||first!==last||states.size!==2||![...states].every(x=>x==="actual"||x==="target")))
              reasons.add("incompatible-status");
          }else if(mixed)reasons.add("incompatible-"+k);
          if(assigned.length===rows.length||mixed)continue;
          if(k==="condition"||k==="unit"&&!(first.distributed&&first===last)){
            reasons.add("partial-"+k);continue;
          }
          for(const r of rows)if(!r[k])assign(r,k,assigned[0],"context");
        }
        for(const k of ["entity","field","unit","condition"] as const){
          const refs=new Map(rows.flatMap(r=>r[k]?[[id(r[k]!),r[k]!] as const]:[]));
          for(const donor of refs.values()){
            const receivers=rows.flatMap((r,i)=>r[k]&&id(r[k]!)===id(donor)?[i]:[]);
            if(receivers.length>1)shared.push({role:k,donor,receivers});
          }
        }
        for(const [i,r] of rows.entries()){
          const obligations=["field","entity"] as const;
          for(const k of obligations){
            const owned=fs[i].licensed[k]?.filter(e=>has(e,"ownership"))??[];
            if(owned.some(e=>![r.field,r.axis,r.entity,r.condition].some(t=>t&&intersects(t,e.ref))))
              reasons.add("lost-ownership");
          }
        }
        if(actors.some(actor=>!rows.some(r=>[r.entity,r.axis,r.field].some(t=>t&&intersects(actor,t)))))reasons.add("unattributed-actor");
        if(!name||rows.some(r=>!r.field))reasons.add("missing-field");
        if(rows.some(r=>r.field&&r.unit&&key(r.field)===key(r.unit)))reasons.add("role-collision");
        for(const reason of reasons)reject(reason);
        out.push({start:first.start,end:last.end,kind:first.kind,scope:first.scope,
          status:reasons.size?"suggested":"confirmed",reasons:[...reasons].sort(),rows,shared,
          cost:reasons.size,origin:dec.lane});
      });
    }
  });
}
export function decide(g:InterpretationForest,join:boolean,budget=4096){
  for(const [lane,parts] of groups(g,join)){
    const members=parts.flat().map(f=>id(f.domain.value));
    const dec:DecisionTrace={lane,members,states:0,limited:false,rejected:{},accepted:[]};
    g.decisions.push(dec);
    const spans:{from:number;to:number;p:Proposition}[]=[];
    const held=new Map<number,Proposition>();
    for(let i=0;i<parts.length&&!dec.limited;i++){
      const current:MeasurementFrame[]=[];
      for(let j=i;j<parts.length&&!dec.limited;j++){
        current.push(...parts[j]);if(current.length<2)continue;
        if(j>i&&current.length>64)break;
        const batch:Proposition[]=[];
        analyze(current,dec,batch,Math.min(budget,4096));
        const distinct=new Map(batch.map(p=>[identity(p.rows),p]));
        const good=[...distinct.values()].filter(p=>!p.reasons.length);
        g.assembled.push(...distinct.values());
        if(good.length===1)spans.push({from:i,to:j+1,p:good[0]});
        else if(good.length>1)dec.rejected.ambiguous=(dec.rejected.ambiguous??0)+1;
        if(batch.length&&!held.has(i))held.set(i,good[0]??batch[0]);
      }
    }
    // Hold tied segmentations. Extra pages do not make a reading more credible.
    const dp:{covered:number;edges:typeof spans;uncertain:boolean}[]=[];
    dp[parts.length]={covered:0,edges:[],uncertain:false};
    for(let i=parts.length-1;i>=0;i--){
      const options=[dp[i+1],...spans.filter(x=>x.from===i).map(x=>({
        covered:x.p.rows.length+dp[x.to].covered,edges:[x,...dp[x.to].edges],uncertain:dp[x.to].uncertain}))];
      options.sort((a,b)=>b.covered-a.covered||a.edges.length-b.edges.length);
      const best=options[0],alt=options[1];
      dp[i]={...best,uncertain:best.uncertain||!!alt&&best.covered===alt.covered&&best.edges.length===alt.edges.length};
    }
    const selected=dec.limited||dp[0].uncertain?[]:dp[0].edges;
    for(let i=0;i<parts.length;i++){
      const win=selected.find(x=>x.from===i);
      if(win){g.traces.push(win.p);dec.accepted.push(identity(win.p.rows));i=win.to-1;continue}
      const candidate=held.get(i);
      const reasons=dec.limited?["budget"]:dp[0].uncertain?["partition"]:candidate?.reasons.length?candidate.reasons:["unresolved"];
      const s=parts[i][0].scope;
      const safe=candidate&&candidate.end<=s.end;
      g.traces.push({start:s.start,end:s.end,scope:s.scope,kind:s.kind,status:safe?"suggested":"incomplete",
        reasons,shared:safe?candidate.shared:[],rows:safe?candidate.rows:parts[i].map(f=>frame(f.domain.value))});
    }
  }
  g.traces.sort((a,b)=>a.start-b.start||a.end-b.end||order(identity(a.rows),identity(b.rows)));
}
