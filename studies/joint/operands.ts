import {key,witness} from "../../src/v6/binding/model";
import {positions,phrases} from "../../src/v6/binding/observe";
import type {ScopeCandidate} from "../../src/v6/parallel/contracts";
import type {Lexeme} from "../../src/v4/language";
import {overlap,trial,type Input,type Ref,type Region,type UnitRow,type Remainder} from "./contracts";

// Units denoting a difference, not a level. A scale alone never licenses
// comparison: a common field, two ratios and independent axes are required.
const scales=new Set(["pp","%p","%포인트","퍼센트포인트","percentage point","percentage points"]);
const ratio=new Set(["%","percent","퍼센트"]);
const direction=new Set(["up","down","rose","fell","dropped","decreased","increased","grew","declined","낮","높","감소","증가","상승","하락","오르","올랐","줄","늘","내리","떨어지"]);
function period(x:Ref){
  const suffix=[...x.text].filter(c=>c<"0"||c>"9").join("");
  return !suffix?"year":suffix===x.text?"calendar-word":suffix;
}
const subject=new Set(["JKS","JX"]);
const predicate=new Set(["AUX","VERB"]);
const within=(a:number,b:number)=>(t:{start:number;end:number})=>t.start>=a&&t.end<=b;
const firstVerb=(ws:Lexeme[])=>ws.find(x=>predicate.has(x.tag));
function ordered(axes:Ref[],points:UnitRow[]){
  const before=axes.every((a,i)=>a.end<=points[i].value.start&&(!i||points[i-1].value.end<=a.start));
  const after=axes.every((a,i)=>points[i].value.end<=a.start&&(!i||axes[i-1].end<=points[i].value.start));
  return before||after;
}
export function operandRegions({raw,doc}:Input,scopes:ScopeCandidate[]){
  const out:Region[]=[];
  for(const [owner,b] of doc.blocks.entries()){
    if(!["paragraph","quote","list"].includes(b.kind)||!b.passages?.length)continue;
    for(const p of b.passages){
      const {axes,conditions,rows}=positions(raw,owner,p,b);
      if(rows.length<2||rows.length>64||p.interrupted)continue;
      const scope=scopes.find(s=>s.start===p.start&&s.end===p.end);
      if(!scope)continue;
      const region:Region={source:"operands",start:p.start,end:p.end,paths:[],
        why:scope.barriers.filter(x=>x!=="calendar-conflict")};
      if(conditions.length)region.why.push("qualified-values");
      const ws=p.words,at=(a:number,z:number)=>witness(raw,owner,a,z);
      const reserved=rows.flatMap(r=>r.unit?[r.value,r.unit]:[r.value]).concat(axes);
      const nouns=phrases(raw,owner,ws,reserved).map(n=>at(n.start,n.end));
      const tags=(r:Ref)=>ws.filter(t=>overlap(t,r));
      const next=(n:Ref)=>ws.find(t=>t.start>=n.end);
      const marked=(n:Ref)=>subject.has(next(n)?.tag??"");
      const points:UnitRow[]=rows.map(r=>{
        const left=r.value.start-1;
        const signed=left>=p.start&&["−","-","+"].includes(raw[left])&&
          (left===p.start||!raw[left-1].trim()||raw[left-1]==="(");
        return {value:signed?at(left,r.value.end):r.value,unit:r.unit};
      });
      const head=points[0].value.start;
      const prefix=ws.filter(t=>t.end<=head);
      const comma=prefix.find(w=>w.tag==="PUNCT"&&w.text===",");
      const boundary=comma?.end??p.start;
      const verb=firstVerb(prefix.filter(w=>w.start>=boundary));
      // A measured object can be the complement of a transitive predicate.
      // Never promote a bare agent to a field just because it precedes a number.
      const initial=nouns.filter(within(boundary,verb?.start??head));
      const objects=verb?nouns.filter(within(verb.end,head)):[];
      const phrase=(chunks:Ref[])=>{
        if(!chunks.length)return;
        for(const [i,r] of chunks.entries())if(i){
          const links=ws.filter(within(chunks[i-1].end,r.start));
          if(links.filter(w=>w.tag==="ADP").length!==1||links.some(w=>w.tag!=="ADP"&&w.tag!=="DET"))return;
        }
        return at(chunks[0].start,chunks.at(-1)!.end);
      };
      const subj=phrase(initial),obj=phrase(objects);
      const core=prefix.filter(t=>t.start>=boundary&&t.end<=(verb?.start??head));
      const actor=obj&&subj?at(core[0].start,subj.end):undefined;
      const field=verb?obj??subj:initial.filter(marked).at(-1);
      const lead=comma?ws.find(w=>w.tag==="ADP"&&w.end<=comma.start):undefined;
      const condition=lead?at(lead.start,comma!.start):undefined;
      if(comma&&(!condition||lead?.text.toLowerCase()==="for"))region.why.push("prefix-scope");
      if(verb&&objects.length&&!obj)region.why.push("uncertain-object");
      const predicate=verb?at(verb.start,verb.end):undefined;

      // Find a maximal run of observations. A later number still belongs to
      // this scope until we can exhibit either a distinct scale or a clause.
      if(axes.length>=2&&axes.length<points.length){
        const amount=points.slice(0,axes.length);
        const finish=amount.at(-1)!.value.end;
        const rest=points.slice(axes.length);
        const extra:Remainder[]=rest.map((r,i)=>{
          const ref=r.value,between=ws.filter(within(i?rest[i-1].value.end:finish,ref.start));
          const following=ws.filter(t=>t.start>=ref.end).slice(0,2);
          const scale=following.map(t=>at(ref.end,t.end)).find(t=>scales.has(key(t)));
          const motion=ws.find(w=>direction.has(w.text.toLowerCase())&&
            (w.start<amount[0].value.start||w.start>=finish));
          const newHead=nouns.some(n=>n.start>=finish&&n.end<=ref.start&&
            !(motion&&overlap(motion,n)));
          if(scale&&motion&&!newHead&&amount.every(t=>t.unit&&ratio.has(key(t.unit))))
            return {kind:"change",ref,proof:[scale,at(motion.start,motion.end)]};
          const join=between.findIndex(t=>t.tag==="EC"||t.tag==="CCONJ");
          const tail=between.slice(join+1);
          const topic=tail.find(t=>subject.has(t.tag));
          const subj=topic?tail.find(t=>t.end<=topic.start):undefined;
          if(join>=0&&topic&&subj&&field){
            const who=at(subj.start,topic.start);
            if(key(who)!==key(field))return {kind:"separate",ref,proof:[at(between[join].start,between[join].end),who]};
          }
          return {kind:"unknown",ref,proof:[]};
        });
        const flags:string[]=[];
        if(new Set(axes.map(period)).size!==1)flags.push("time-grain");
        // An initial coordinate list can govern a later ordered range only
        // when both lists independently witness the same ordering.
        const coordinated=axes.length===2&&ws.some(t=>within(axes[0].end,axes[1].start)(t)&&
          (t.tag==="JC"||t.tag==="CCONJ"));
        const markers=amount.map(t=>next(t.unit??t.value));
        const ranged=coordinated&&markers[0]?.tag==="JKB"&&markers[1]?.tag==="JKB"&&
          markers[0].text==="에서"&&["로","으로"].includes(markers[1].text);
        if(!ordered(axes,amount)&&!(axes.at(-1)!.end<=head&&(scope.distributed||ranged)))flags.push("unaligned-axes");
        if(!field||nouns.some(n=>n.start>=head&&n.end<=finish))flags.push("changed-dimension");
        trial(region,"levels",b.scope,amount.map((r,i)=>({...r,axis:axes[i],field,condition,predicate,actor})),extra,flags);
      }
      if(!axes.length){
        // Nominal case chain: a shared head and one labelled subject per measurement.
        const chunks=points.map((r,i)=>nouns.filter(within(i?points[i-1].value.end:p.start,r.value.start)));
        const subjects=chunks.map(ns=>ns.filter(marked));
        if(subjects[0].length>=2&&subjects.slice(1).every(ns=>ns.length===1)){
          const common=subjects[0].at(-2)!;
          const local=subjects.map(ns=>ns.at(-1)!);
          const left=subjects[0].length===2&&chunks[0].length===2;
          const flags=left&&chunks.slice(1).every(ns=>ns.length===1)?[]:["extra-topic"];
          if(ws.some(t=>t.tag==="ETM"&&t.start>=common.end&&t.end<local[0].start))flags.push("embedded-subject");
          if(local.some(n=>tags(n).length===0)||new Set(local.map(n=>next(n)?.tag)).size!==1)flags.push("unaligned-case");
          trial(region,"topic",b.scope,points.map((r,i)=>({...r,axis:local[i],field:common})),[],flags);
        }
        if(verb&&field){
          if(!obj&&verb.tag!=="AUX")region.why.push("possible-agent");
          // Parallel complements must expose the same head and a single
          // noun phrase. A common adjacent unit must be witnessed in each slot.
          const tails=points.map((r,i)=>{
            const stop=points[i+1]?.value.start??p.end;
            const span=within(r.value.end,stop);
            const adps=ws.filter(span).filter(w=>w.tag==="ADP");
            if(adps.length!==1||firstVerb(ws.filter(span)))return;
            const prep=adps[0];
            const local=nouns.filter(within(prep.end,stop));
            if(local.length!==1)return;
            const units=nouns.filter(within(r.value.end,prep.start));
            if(units.length>1||units.length&&r.unit||units.some(u=>raw.slice(r.value.end,u.start).trim()))return;
            return {axis:local[0],unit:r.unit??units[0],prep:prep.text.toLowerCase()};
          });
          if(tails.every(Boolean)&&new Set(tails.map(t=>t?.prep)).size===1){
            const data=points.map((r,i)=>({...r,field,predicate,actor,condition,axis:tails[i]!.axis,unit:tails[i]!.unit}));
            trial(region,"parallel-complements",b.scope,data,[]);
          }
        }
      }
      if(region.paths.length)out.push(region);
    }
  }
  return out;
}
