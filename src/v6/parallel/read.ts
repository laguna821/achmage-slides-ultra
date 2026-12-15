import {protectedScope} from "../../v4/evidence";
import {heading,phrases,positions,tableGraphs} from "../binding/observe";
import {id,key,witness,type Role,type SourceRef} from "../binding/model";
import type {Block,MaterialReport} from "../materials/model";
import {order,type Analysis,type Dependency,type EvidenceAtom,type NumericKind,type Options,type RoleDomain,type Stream} from "./contracts";

type Passage=NonNullable<Block["passages"]>[number];
const overlaps=(a:{start:number;end:number},b:{start:number;end:number})=>a.start<b.end&&b.start<a.end;
const compare=new Set(["대비","비교","보다","반면","비해","versus","vs","compared"]);
// Bounds belong to a quantity and must survive compression. Until the
// encoder supports open intervals, keep these readings as proposals.
export const bounds=new Set(["<",">","≥","≤","±","~","≈","about","roughly","nearly","almost","approximately","around",
  "under","over","above","below","minimum","maximum","약","대략","이상","이하","최대","최소","미만","초과","가량","쯤"]);
export const compoundBounds=new Set(["at least","at most","less than","more than","up to","no more","no less"]);
const actions=new Set(["VERB","AUX","VV","VA","XSV","VCP","VCN","VX"]);
const separations=new Set(["CCONJ","JC","EC","SP"]);
const ordinal=new Set(["번","호","위","등","차","번지","호선"]);
const slot=(e:EvidenceAtom)=>[id(e.value),e.role,id(e.ref),e.family,e.via,e.basis].join("|");
const first=(a:EvidenceAtom,b:EvidenceAtom)=>b.strength-a.strength||a.ref.start-b.ref.start||order(slot(a),slot(b));
function fuse(items:EvidenceAtom[],opts:Options){
  const streams:Stream[]=["numeric","outward","nominal","predicate","document","dependency"];
  const shift=(opts.rotate??0)%streams.length;
  const all=new Map<string,EvidenceAtom>();
  for(const stream of streams.slice(shift).concat(streams.slice(0,shift))){
    const batch=items.filter(x=>x.via===stream);
    for(const e of opts.duplicate?batch.concat(batch):batch){
      const k=slot(e),old=all.get(k);
      if(!old||old.strength<e.strength)all.set(k,e);
    }
  }
  const evidence=[...all.values()].sort((a,b)=>a.value.start-b.value.start||order(slot(a),slot(b)));
  const domains=new Map<string,RoleDomain>();
  for(const e of evidence){
    const k=id(e.value);
    if(!domains.has(k))domains.set(k,{value:e.value,slots:{}});
    (domains.get(k)!.slots[e.role]??=[]).push(e);
  }
  for(const d of domains.values())for(const a of Object.values(d.slots))a.sort(first);
  return {domains:[...domains.values()],evidence};
}
export function read(raw:string,doc:MaterialReport,deps:Dependency[],opts:Options={}):Analysis{
  const items:EvidenceAtom[]=[],numbers:Analysis["numbers"]=[],scopes:Analysis["scopes"]=[];
  let previousLane:string|undefined,boundary=0,header:ReturnType<typeof heading>;
  function emit(v:SourceRef,via:Stream,role:Role,ref:SourceRef|undefined,family:string,strength:number){
    if(!ref||!ref.text||ref.start<0||raw.slice(ref.start,ref.end)!==ref.text)return;
    const basis=[role,id(v),id(ref)].join("/");
    items.push({value:v,via,role,ref,family,basis,strength});
  }
  function passage(b:Block,owner:number,p:Passage,inVoice:boolean){
    const {axes,rows,conditions}=positions(raw,owner,p,b);
    const tokens=p.words,ref=(a:number,z:number)=>witness(raw,owner,a,z);
    const dates=[...axes],labels:SourceRef[]=[],bars:string[]=[];
    const active:typeof rows=[];
    const words=tokens.map(t=>t.text.toLowerCase());
    const distributed=words.some(w=>["각각","각기","respectively"].includes(w));
    // Identify numeric functions without letting a unit reader settle ownership.
    for(const d of dates)numbers.push({value:d,kinds:["date"],eligible:false});
    for(const [j,r] of rows.entries()){
      const v=r.value, before=tokens.filter(t=>t.end<=v.start).at(-1), after=tokens.find(t=>t.start>=v.end);
      const kinds:NumericKind[]=[r.unit?.text.startsWith("%")?"ratio":"measure"];
      const next=rows[j+1]?.value;
      const join=next?raw.slice(r.unit?.end??v.end,next.start).trim():"";
      if(next&&["–","—","~","∼","-","to","~부터"].includes(join)){kinds.push("range");bars.push("range")}
      const suffix=after&&ordinal.has(after.text);
      const tagged=before&&["NOUN","PROPN","NNG","NNP","SL"].includes(before.tag)&&
        !raw.slice(before.end,v.start).trim()&&(!r.unit||suffix)&&
        (suffix||after&&["AUX","VERB","JX","JKS"].includes(after.tag)&&!!next);
      const prefix=raw[v.start-1]==="#";
      let label:SourceRef|undefined;
      if(tagged||prefix||suffix){
        kinds.push(after&&["위","등"].includes(after.text)?"rank":"identifier");
        label=ref(tagged?before.start:prefix?v.start-1:v.start,suffix?after.end:v.end);
        labels.push(label);
      }
      const left=tokens.filter(t=>t.end<=v.start).slice(-2);
      const right=tokens.find(t=>t.start>=(r.unit?.end??v.end));
      const qualified=left.length===2&&compoundBounds.has(left.map(t=>t.text.toLowerCase()).join(" "));
      const token=before&&bounds.has(before.text.toLowerCase())?before:right&&bounds.has(right.text.toLowerCase())?right:undefined;
      const qualifier=qualified?ref(left[0].start,left[1].end):token?ref(token.start,token.end):undefined;
      if(qualifier&&!label){bars.push("qualified-value");emit(v,"numeric","condition",qualifier,"bound",10)}
      numbers.push({value:v,kinds,eligible:!label,label,qualifier});
      if(!label)active.push(r);
    }
    if(!active.length){
      const prev=scopes.at(-1);
      // A later qualification sharing an explicit referent takes priority
      // over drawing the earlier claim. No status is inferred for other rows.
      if(prev&&conditions.length&&prev.lane.startsWith(boundary+"/")&&prev.scope===b.scope){
        const refs=new Set([...dates.map(key),...words]);
        if(items.some(e=>prev.members.includes(e.value)&&e.role==="axis"&&refs.has(key(e.ref))))
          prev.barriers.push("unbound-qualifier");
      }
      boundary++;header=undefined;return
    }
    const vs=active.map(r=>r.value),first=vs[0],last=vs.at(-1)!;
    const reserved=[...dates,...conditions,...labels,...active.flatMap(r=>r.unit?[r.value,r.unit]:[r.value])];
    const nps=phrases(raw,owner,tokens,reserved);
    const headTerms=nps.flatMap(np=>tokens.filter(t=>t.start>=np.start&&t.end<=np.end&&["NOUN","PROPN","NNG","NNP"].includes(t.tag))
      .map(t=>ref(t.start,t.end)));
    const pred=tokens.filter(t=>actions.has(t.tag)&&!reserved.some(r=>overlaps(r,t)));
    const direct=vs.length===2&&tokens.some(t=>compare.has(t.text.toLowerCase())&&t.start>=first.end&&t.end<=last.start);
    let proposition=p.value;
    for(const a of [...dates].reverse())proposition=proposition.slice(0,a.start-p.start)+" ".repeat(a.end-a.start)+proposition.slice(a.end-p.start);
    if(p.interrupted||protectedScope(proposition)||b.issues.some(x=>["projection","incomplete","limit"].includes(x)))bars.push("guard");
    const marks=[...p.value].filter(c=>'"“”‘’「」『』«»'.includes(c));
    if(inVoice||marks.length)bars.push("voice");
    if(b.scope==="callout"||b.scope==="task")bars.push("protected");
    // Qualifiers must belong to the same operand. Equal cardinality alone
    // cannot license a transfer across the preceding quantity.
    if(conditions.length&&(conditions.length!==active.length||
        conditions.some((e,i)=>e.end>vs[i].start||e.start<(vs[i-1]?.end??p.start))))bars.push("condition-scope");
    const hasPairs=(seq:SourceRef[])=>seq.length===vs.length&&(distributed||
      seq.every((x,i)=>x.end<=vs[i].start&&x.start>=(vs[i-1]?.end??p.start))||
      seq.every((x,i)=>x.start>=vs[i].end&&x.end<=(vs[i+1]?.start??p.end)));
    if(dates.length&&!hasPairs(dates))bars.push("calendar-conflict");
    if(labels.length&&!hasPairs(labels))bars.push("identifier-conflict");
    const cuts=vs.slice(1).map((v,i)=>{
      const between=tokens.filter(t=>t.start>=vs[i].end&&t.end<=v.start);
      return between.find(t=>separations.has(t.tag))?.end??
        (dates[i+1]?.start>=vs[i].end&&dates[i+1].end<=v.start?dates[i+1].start:vs[i].end);
    });
    const datesOk=hasPairs(dates),labelsOk=hasPairs(labels);
    const ordered=nps.filter(np=>np.end<=first.start);
    const separate=distributed&&!dates.length&&!labels.length&&ordered.length>=vs.length;
    if(separate&&ordered.length>vs.length){
      const licensed=ordered.length===vs.length+1&&(ordered[0].after==="of"||
        ["의","'s","’s"].includes(ordered[vs.length-1].after??""));
      if(!licensed)bars.push("cardinality");
    }
    const sequence=separate?(ordered[0]?.after==="of"?ordered.slice(-vs.length):ordered.slice(0,vs.length)):[];
    if(distributed&&!datesOk&&!separate&&!labelsOk)bars.push("cardinality");
    const docField=b.scope==="body"?header:undefined;
    const headerUnit=docField?.unit;
    if(headerUnit&&active.some(r=>r.unit&&key(r.unit)!==key(headerUnit)))bars.push("unit-conflict");
    const syntax=deps.filter(a=>a.start>=p.start&&a.end<=p.end&&a.headStart>=p.start&&a.headEnd<=p.end);
    for(const [i,r] of active.entries()){
      const v=r.value,lo=cuts[i-1]??p.start,hi=cuts[i]??p.end;
      const left=nps.filter(x=>x.start>=lo&&x.end<=v.start&&!sequence.includes(x));
      const right=nps.filter(x=>x.start>=v.end&&x.end<=hi&&!sequence.includes(x));
      const before=left.at(-1),after=right[0];
      const action=pred.filter(t=>t.start>=lo&&t.end<=hi&&!compare.has(t.text.toLowerCase()));
      const predicates=action.filter(t=>["VERB","VV","XSV"].includes(t.tag));
      if(new Set(predicates.map(t=>t.lemma??t.text)).size>1)bars.push("competing-predicates");
      const verb=predicates[0]??action[0];
      const tail=after&&!r.unit&&!raw.slice(v.end,after.start).trim()?after:undefined;
      const document=docField&& (docField.unit||!r.unit||b.kind==="list");
      emit(v,"numeric","value",v,"measure",10);
      emit(v,"numeric","unit",r.unit,"measure",10);
      if(conditions.length===active.length)emit(v,"numeric","condition",conditions[i],"state",10);
      if(document){emit(v,"document","field",docField.field,"heading",3);emit(v,"document","unit",docField.unit,"heading",5)}
      for(const [seq,family] of [[dates,"time"],[labels,"identifier"],[sequence,"parallel"]] as const){
        for(const [k,x] of seq.entries())emit(v,"outward","axis",x,family,k===i?12:2);
      }
      for(const t of predicates.length?predicates:action.slice(0,1))emit(v,"predicate","predicate",ref(t.start,t.end),"action",7);
      // Value-out: neighbouring constituents and semantic boundaries.
      for(const np of [...left,...right]) {
        const post=np.start>=v.end;
        const preposition=post&&["in","at","for","on","from","by"].includes(np.before??"");
        emit(v,"outward","axis",np,"nominal",np===tail?1:preposition?9:post?3:6);
        emit(v,"outward","field",np,"head",np===tail?10:post?2:5);
      }
      for(const h of headTerms)if(h.start>=lo&&h.end<=hi){
        emit(v,"outward","axis",h,"head",2);emit(v,"nominal","field",h,"head",2);
      }
      // Predicate arguments can be subjects or measured objects. They never
      // create numbers, units or a comparison by themselves.
      if(before&&verb&&verb.start>=before.end&&(tail||r.unit)&&verb.tag==="VERB"){
        emit(v,"predicate","actor",before,"subject",7);
        if(datesOk)emit(v,"predicate","entity",before,"subject",8);
        else emit(v,"predicate","axis",before,"nominal",9);
      }
      if(tail){
        emit(v,"predicate","field",tail,"object",10);
        if(docField?.unit&&key(tail)!==key(docField.field)&&key(tail)!==key(docField.unit))bars.push("heading-conflict");
      }
      if(left.length>1){
        const [a,c]=left;
        const fieldFirst=["of",":","：","은","는"].includes(a.after??"")&&i===0;
        const head=fieldFirst?a:c,subject=fieldFirst?c:a;
        emit(v,"predicate","field",head,"ownership",9);
        emit(v,"predicate",datesOk?"entity":"axis",subject,"ownership",9);
      }
      // A dependency arc contributes only when both ends are aligned.
      for(const link of syntax){
        const anchor=overlaps(link,v);
        const head={start:link.headStart,end:link.headEnd};
        const member=overlaps(head,v)||verb&&overlaps(head,verb);
        if(!anchor&&!member)continue;
        const chunk=anchor?head:link;
        if(chunk.start<lo||chunk.end>hi)continue;
        const np=nps.find(x=>overlaps(x,chunk));
        if(!np)continue;
        const rel=link.rel.split(":")[0];
        if(["nummod","obj","compound","nmod"].includes(rel))emit(v,"dependency","field",np,"ud-head",8);
        if(["nsubj","obl","conj"].includes(rel))emit(v,"dependency","axis",np,"ud-subject",8);
        if(rel==="nsubj")emit(v,"dependency","actor",np,"ud-subject",7);
      }
    }
    // Noun-in: independently project each nominal to its adjacent quantities.
    for(const np of nps){
      const prior=vs.filter(v=>v.end<=np.start).at(-1),following=vs.find(v=>v.start>=np.end);
      for(const v of [prior,following])if(v){
        const next=v===following;
        const object=!next&&!raw.slice(v.end,np.start).trim();
        const subject=!!np.after&&["이","가","은","는","의","'s","’s"].includes(np.after);
        emit(v,"nominal","axis",np,"nominal",next?(subject?8:6):object?1:3);
        emit(v,"nominal","field",np,"nominal",object?9:next?5:2);
      }
    }
    const path=b.path.filter(x=>x.startsWith("blockquote@")||x.includes("_list@")).join("/");
    const kind=b.kind==="list"?"list":"prose";
    if(bars.length)boundary++;
    scopes.push({start:p.start,end:p.end,scope:b.scope,kind,lane:[boundary,b.scope,kind,path].join("/"),
      members:vs,barriers:[...new Set(bars)].sort(),direct,distributed});
    if(bars.length){boundary++;header=undefined}
  }
  let inVoice=false;
  for(const [owner,b] of doc.blocks.entries()){
    if(b.kind==="space")continue;
    if(b.kind==="heading"){boundary++;previousLane=undefined;inVoice=false;header=heading(raw,b,owner);continue}
    const lane=[b.scope,b.kind,...b.path.filter(x=>x.startsWith("blockquote@")||x.includes("_list@"))].join("/");
    if(previousLane!==undefined&&previousLane!==lane){boundary++;header=undefined;inVoice=false}
    previousLane=lane;
    if(b.kind==="table"||b.kind==="data"){
      header=undefined;
      for(const g of tableGraphs(raw,b,owner)){
        const bars=[...g.problems];
        if(g.kind==="data"||b.scope==="callout"||b.scope==="task")bars.push("protected");
        scopes.push({start:b.start,end:b.end,lane:"schema/"+ ++boundary,scope:b.scope,kind:g.kind,
          members:g.rows.map(r=>r.value),barriers:bars,direct:false,distributed:false});
        for(const row of g.rows){
          numbers.push({value:row.value,kinds:["measure"],eligible:true});
          for(const c of row.candidates)emit(row.value,"document",c.role,c.ref,"schema",12);
        }
      }
      boundary++;continue;
    }
    if(!["paragraph","list"].includes(b.kind)||!b.passages?.length){boundary++;header=undefined;continue}
    // Voice and protected islands span language windows. Compute ownership
    // from the original block, including regions the lexical reader skipped.
    let cursor=b.start;
    const gap=(end:number)=>{
      if(b.atoms.some(a=>["inline-code","formula","image"].includes(a.kind)&&a.start<end&&a.end>cursor)){
        boundary++;header=undefined;
      }
    };
    for(const p of b.passages){
      gap(p.start);
      passage(b,owner,p,inVoice);
      for(const ch of p.value)if('"“”‘’「」『』«»'.includes(ch))inVoice=!inVoice;
      cursor=p.end;
    }
    gap(b.end);
  }
  return {...fuse(items,opts),numbers,scopes,assembled:[],traces:[],certificates:[]};
}
