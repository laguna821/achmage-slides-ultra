import {read} from "../../src/v6/parallel/read";
import type {Options,ScopeCandidate} from "../../src/v6/parallel/contracts";
import type {MaterialReport,Block} from "../../src/v6/materials/model";
import {heading,phrases,statusOf} from "../../src/v6/binding/observe";
import {id,key,witness,type Role,type SourceRef} from "../../src/v6/binding/model";
import {protectedScope} from "../../src/v4/evidence";
import {order,intersects,type EvidenceLink,type InterpretationForest,type RoleDomain} from "./contracts";

const segments=new Intl.Segmenter(undefined,{granularity:"word"});
function statusIn(ref:SourceRef){
  for(const {segment,isWordLike} of segments.segment(ref.text))if(isWordLike&&statusOf({...ref,text:segment}))return true;
  return false;
}
type Register=(value:SourceRef,role:Role,ref:SourceRef,via:string,rank:number)=>void;

// A matrix with scalar cells and a common axis can be read by row.
// Keep both orientations available on genuinely ambiguous numeric matrices.
function transpose(raw:string,b:Block,owner:number,add:Register,scopes:ScopeCandidate[]){
  if(b.kind!=="table"||b.issues.some(x=>["unmatched-schema","projection","incomplete","limit"].includes(x)))return;
  const ref=(a:{start:number;end:number})=>witness(raw,owner,a.start,a.end);
  const cells=b.atoms.filter(a=>a.kind==="cell"||a.kind==="header");
  const headers=cells.filter(a=>!a.row).sort((a,b)=>a.column!-b.column!);
  if(headers.length<3||headers.length>65||cells.length>8192)return;
  const axes=headers.slice(1).map(ref);
  if(axes.some(x=>!x.text||protectedScope(x.text))||new Set(axes.map(key)).size!==axes.length)return;
  const rows=cells.length/headers.length;
  if(!Number.isInteger(rows)||rows<2)return;
  const seen=new Set(scopes.flatMap(s=>s.members.map(id)));
  const parts=b.atoms.filter(a=>a.kind==="amount"||a.kind==="number");
  const fits=(r:SourceRef)=>parts.some(a=>r.start<=a.start&&a.end<=r.end);
  // A single data row has only one orientation. For multiple rows,
  // numbered labels provide extra evidence. Otherwise preserve ambiguity.
  const numbered=axes.every(fits);
  for(let row=1;row<rows;row++){
    const line=cells.filter(a=>a.row===row).sort((a,b)=>a.column!-b.column!).map(ref);
    if(line.length!==headers.length||!line[0].text)continue;
    const barriers:string[]=[];
    if(b.scope!=="body"&&b.scope!=="quote"||protectedScope(line[0].text)||axes.some(statusIn)||statusIn(line[0]))barriers.push("guard");
    const members:SourceRef[]=[];
    for(const [j,cell] of line.slice(1).entries()){
      const ns=parts.filter(a=>cell.start<=a.start&&a.end<=cell.end);
      if(ns.length!==1||ns[0].start!==cell.start||ns[0].end!==cell.end)break;
      const atom=ns[0],cut=atom.end-(atom.unit?.length??0);
      const value=witness(raw,owner,cell.start,cut);
      if(!value.text||!Number.isFinite(Number(value.text.replaceAll(",","")))||atom.unit&&!cell.text.endsWith(atom.unit))break;
      members.push(value);
      add(value,"axis",axes[j],"matrix",24);add(value,"field",line[0],"matrix",24);
      if(cut!==atom.end)add(value,"unit",witness(raw,owner,cut,atom.end),"matrix",24);
    }
    if(members.length!==axes.length)continue;
    if(members.some(v=>seen.has(id(v)))){
      if(!numbered)continue;
      for(const s of scopes)if(s.members.some(m=>members.some(v=>id(m)===id(v))))s.barriers.push("competing-orientation");
    }else if(rows>2&&!numbered)barriers.push("ambiguous-orientation");
    scopes.push({members,barriers,kind:"table",scope:b.scope,lane:"row/"+owner+"/"+row,direct:false,distributed:false,start:b.start,end:b.end});
  }
}

export function collectGraph(raw:string,doc:MaterialReport,opts:Options={}):InterpretationForest{
  const observations=read(raw,doc,[],opts);
  const links=new Map<string,EvidenceLink>(),mentions=new Map<string,SourceRef>();
  const qualifiers:InterpretationForest["qualifiers"]=[];
  const intern=(x:SourceRef)=>{
    if(!mentions.has(id(x)))mentions.set(id(x),Object.freeze({start:x.start,end:x.end,owner:x.owner,text:x.text}));
    return mentions.get(id(x))!;
  };
  const add:Register=(v,role,ref,via,rank)=>{
    if(!ref.text||raw.slice(ref.start,ref.end)!==ref.text||raw.slice(v.start,v.end)!==v.text)return;
    const basis=[id(v),role,id(ref)].join("/");
    const edge=links.get(basis)??{value:intern(v),role,ref:intern(ref),via:[] as string[],rank,basis};
    if(!edge.via.includes(via))edge.via.push(via);
    edge.rank=Math.max(edge.rank,rank);links.set(basis,edge);
  };
  for(const e of observations.evidence)add(e.value,e.role,e.ref,e.family,e.strength);
  for(const [owner,b] of doc.blocks.entries())transpose(raw,b,owner,add,observations.scopes);
  let title:ReturnType<typeof heading>,last=-1;
  const byOwner=new Map<number,ScopeCandidate[]>();
  for(const s of observations.scopes)if(s.members.length){
    const n=s.members[0].owner;
    if(!byOwner.has(n))byOwner.set(n,[]);
    byOwner.get(n)!.push(s);
  }
  for(const [owner,b] of doc.blocks.entries()){
    if(b.kind==="space")continue;
    if(b.kind==="heading"){title=heading(raw,b,owner);last=-1;continue}
    if(!byOwner.has(owner)||b.scope!=="body")title=undefined;
    for(const s of byOwner.get(owner)??[]){
      const vs=s.members;
      for(const v of vs)add(v,"value",v,"source",30);
      if(s.kind==="table"||s.kind==="data")continue;
      const p=b.passages?.find(x=>x.start===s.start&&x.end===s.end);
      if(!p)continue;
      const ref=(t:{start:number;end:number})=>witness(raw,owner,t.start,t.end);
      const dates=observations.numbers.filter(n=>n.kinds.includes("date")&&n.value.start>=s.start&&n.value.end<=s.end).map(n=>n.value);
      const units=observations.evidence.filter(e=>e.role==="unit"&&vs.some(v=>id(v)===id(e.value))).map(e=>e.ref);
      const cond=observations.evidence.filter(e=>e.role==="condition"&&vs.some(v=>id(v)===id(e.value))).map(e=>e.ref);
      for(const link of b.candidates.filter(c=>c.basis==="shared-term")){
        const sources=link.evidence.map(i=>b.atoms[i]),terms=(link.context??[]).map(i=>b.atoms[i]);
        for(const v of vs){
          const n=sources.findIndex(a=>!!a&&a.start===v.start&&a.end>=v.end);
          const t=terms[n];
          if(!t||t.start<v.end||raw.slice(v.end,t.start).trim())continue;
          const u=ref(t);
          if(!dates.some(d=>intersects(d,u))){add(v,"unit",u,"count-link",18);units.push(u)}
        }
      }
      for(const v of vs){
        const next=p.words.find(t=>t.start>=v.end);
        if(!next||raw.slice(v.end,next.start).trim()||!["NNG","NNB","NNBC","NOUN","SL"].includes(next.tag))continue;
        const u=ref(next);
        if([...dates,...cond].some(d=>intersects(d,u))||statusOf(u))continue;
        add(v,"unit",u,"count-head",13);units.push(u);
      }
      const reserved=[...dates,...units,...cond,...vs];
      const nouns=phrases(raw,owner,p.words,reserved);
      const lead=nouns.filter(x=>x.end<=vs[0].start);
      const sep=p.words.find(w=>w.end<=vs[0].start&&["PUNCT","SP"].includes(w.tag));
      const adjunct=sep&&p.words[0]?.tag==="ADP"&&lead.some(t=>t.start>=sep.end)?lead.filter(x=>x.end<=sep.start):[];
      if(adjunct.length===1&&!dates.some(d=>d.end<=sep!.start)){
        qualifiers.push({type:"passage",members:vs.map(id),ref:adjunct[0]});
        for(const v of vs)add(v,"condition",adjunct[0],"adjunct",20);
      }
      for(const [i,v] of vs.entries()){
        if(title&&last<0&&title.field.text.length<=36){
          add(v,"field",title.field,"section",11);
          if(title.unit)add(v,"unit",title.unit,"section",15);
        }
        const lower=vs[i-1]?.end??s.start;
        for(const t of p.words){
          if(t.start<lower||t.end>v.start||!["VERB","VV","VA","XSV"].includes(t.tag))continue;
          const verb=ref(t);
          if(!reserved.some(a=>intersects(a,verb))&&!b.atoms.some(a=>a.kind==="subject"&&a.start<=verb.start&&a.end>=verb.end))
            add(v,"predicate",verb,"lexical-action",14);
        }
        const eligible=nouns.filter(n=>n.start>=lower&&n.end<=v.start&&!adjunct.includes(n));
        for(const n of eligible){
          add(v,"axis",n,"local",8);add(v,"field",n,"local",8);
        }
        for(const a of b.atoms){
          if(a.kind!=="subject"||a.start<lower||a.end>v.start||reserved.some(t=>intersects(ref(a),t)))continue;
          const subject=ref(a);
          if(p.words.some(t=>t.start>=a.start&&t.end<=a.end&&["DET","PUNCT","ADP","CCONJ","SP","JKO"].includes(t.tag)))continue;
          add(v,"field",subject,"constituent",16);add(v,"axis",subject,"constituent",14);
        }
      }
    }
    if(b.kind!=="list")last=owner;
  }
  const ordered=[...links.values()].sort((a,b)=>a.value.start-b.value.start||b.rank-a.rank||order(a.basis,b.basis));
  const map=new Map<string,RoleDomain>();
  for(const e of ordered){
    e.via.sort();
    const d=map.get(id(e.value))??{value:e.value,choices:{} as RoleDomain["choices"]};
    (d.choices[e.role]??=[]).push(e);map.set(id(e.value),d);
  }
  return {observations,domains:[...map.values()],mentions:[...mentions.values()].sort((a,b)=>a.start-b.start||a.end-b.end),
    links:ordered,qualifiers,frames:[],assembled:[],traces:[],decisions:[]};
}
