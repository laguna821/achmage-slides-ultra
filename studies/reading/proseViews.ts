import {groupedInk} from "./prose/order";
import {composeRelations,compositionCss} from "./prose/view";
import {readUtterances,readClauses,resolveRelations} from "./relations";
import {escape,type Block} from "../../src/v2/source";
import type {Passage} from "../../src/v4/binding";
import type {RelationEvidence} from "../../src/v4/evidence";
import {hierarchy} from "../../src/v4/ownership";
import type {SourceSpan} from "../../src/v6/spans";
import type {DocumentGroup} from "../document/ownership";
import type {Choice} from "../document/planner";
import {verbatimPair} from "./claim";
import {withdrawal} from "../document/decision-scope";
import {ask,conclusion,contrast,guarded,qualification,quotation,sourceFlags,withdrawnGoals} from "./task-tree";

type Kind="sequence"|"hierarchy"|"contrast"|"argument";
type Role="context"|"actor"|"step"|"parent"|"member"|"left"|"right"|"evidence"|"conclusion";
type Part=SourceSpan&{block:number;role:Role};
type Proof={kind:Kind;spans:Part[];order?:"source"|"explicit"};
// Legacy relation proofs and R6 passages share absolute source intervals.
export interface PassageProof {
  kind: string;
  spans: {block:number;start:number;end:number;role:string;row?:number}[];
  order?: "source"|"explicit";
}
export interface ProseChoice extends Choice{proof:PassageProof;originalInk:string}
type Mark=SourceSpan&{html:string};
type Paragraph={block:number;offset:number;raw:string;marks:Mark[];units:Passage[];facts:RelationEvidence[]};
type Cut={at:number;role:Role};

function fragment(raw:string,marks:Mark[],start:number,end:number){
  let pos=start,html="";
  for(const m of marks){
    if(m.end<=start||m.start>=end)continue;
    if(m.start<pos||m.end>end)return;
    html+=escape(raw.slice(pos,m.start))+m.html;
    pos=m.end;
  }
  return html+escape(raw.slice(pos,end));
}

// The graph is block-relative, relation proofs are document-relative, and
// morphological offsets index visible UTF-16. Reconcile all three against
// the actual paragraph before allowing the first cut.
function paragraph(b:Block,block:number,portion:string|undefined,open=false):Paragraph|undefined{
  const source=b.node?.source,sem=b.semantics,graph=sem?.graph;
  if(b.kind!=="flow"||!portion||portion!==b.html||b.media?.length||b.clips?.length||
     source?.token!=="paragraph_open"||source.tokenLevel!==0||!sem||!graph?.units.length||
     graph.unavailable||graph.callout||source.end-source.start>1200)return;
  const flags=sourceFlags(b);
  if(flags.fixed||b.node?.role==="quote"||graph.units.some(u=>u.block!==block||u.parent!==undefined||
    u.item!==undefined||u.owner!==undefined||!u.value||(!open&&ask.test(u.value))||withdrawal.test(u.value)||
    /(?:철회|번복|정정|취소되|withdrawn|retracted|disproved)/iu.test(u.value)))return;
  let raw="";
  const marks:Mark[]=[];
  for(const s of sem.spans){
    if(s.kind!=="sentence"||s.start<raw.length||s.end>source.end-source.start)return;
    raw+=" ".repeat(s.start-raw.length);
    for(const t of s.inline){
      if(t.start!==raw.length||t.end-t.start!==t.text.length)return;
      if(t.kind==="emphasis"){
        const marker=t.text.slice(0,(t.text.length-t.value.length)/2);
        const tag=marker==="**"||marker==="__"?"strong":marker==="*"||marker==="_"?"em":marker==="=="?"mark":"";
        if(!tag||t.text!==marker+t.value+marker)return;
        marks.push({start:t.start,end:t.end,html:"<"+tag+">"+escape(t.value)+"</"+tag+">"});
      }else if(t.kind!=="text"||t.value!==t.text)return;
      raw+=t.text;
    }
    if(raw.slice(s.start)!==s.text||raw.length!==s.end)return;
  }
  if(!raw||b.html.trim()!=="<p>"+fragment(raw,marks,0,raw.length)+"</p>")return;
  if(graph.units.some((u,index)=>u.start<0||u.end>raw.length||u.start>=u.end||
    index>0&&u.start<graph.units[index-1].end||u.roots.length!==u.value.length||
    u.roots.some((n,j)=>n<u.start||n>=u.end||j>0&&n<=u.roots[j-1]||raw[n]!==u.value[j])))return;
  return {block,offset:source.start,raw,marks,units:graph.units,facts:sem.relations};
}

function parts(p:Paragraph,cuts:Cut[]):Part[]{
  return cuts.map(({at,role},i)=>({block:p.block,start:p.offset+at,
    end:p.offset+(cuts[i+1]?.at??p.raw.length),role}));
}
const testimony=(u:Passage)=>!!u.voice||quotation.test(u.value);
const ambiguous=(u:Passage)=>testimony(u)||!!u.guard||guarded.test(u.value)||qualification.test(u.value)||
  /동시에|한꺼번에|각각|함께|거나|면서|므로|때문에/u.test(u.value)||
  !!u.frames?.some(f=>f.guarded||f.operator==="contrast");
const same=(a:SourceSpan|undefined,b:SourceSpan)=>a?.start===b.start&&a.end===b.end;
const cleanPair=(p:Paragraph)=>p.units.every(u=>!testimony(u)&&!u.guard&&!guarded.test(u.value)&&
  !qualification.test(u.value)&&!/\p{N}/u.test(u.value));
const starts=(p:Paragraph,at:number)=>p.marks.find(m=>m.start<at&&at<m.end)?.start??at;
const subjects=(u:Passage)=>u.terms.filter(w=>w.tag==="JKS"||w.tag==="JX"&&/^(?:은|는)$/u.test(w.text));
const after=/^(?:후|뒤|다음)$/u;

// One explicit shared actor can govern several verbs inside a coarser
// temporal frame. Coordination by itself only authorizes the source order.
function coordinated(p:Paragraph,u:Passage,f?:RelationEvidence):Proof|undefined{
  if(ambiguous(u)||!u.frames?.length)return;
  const words=u.terms;
  const topics=subjects(u);
  if(topics.length!==1)return;
  const topic=topics[0],actor=u.frames[0].args.find(a=>a.role==="subject");
  const verbs=words.filter((w,i)=>w.start>=topic.end&&(w.tag==="VV"||w.tag==="XSV")&&
    (words[i+1]?.tag!=="ETM"||after.test(words[i+2]?.text)));
  if(!actor||actor.end!==p.offset+u.roots[topic.start]||verbs.length<3||verbs.length>6||
    words.some((w,i)=>w.end<=topic.start?/^(?:JC|EC)$/u.test(w.tag):
      /^(?:VA|VCP|VCN|VX|XSA)$/u.test(w.tag)&&words[i+1]?.tag!=="ETM")||
    f&&(!same(f.proof?.subject,actor)||f.binding?.shared?.role!=="actor"))return;
  const cuts:Cut[]=[{at:u.start,role:"actor"}];
  let pos=topic.end,objects=0,timed=false;
  for(const [n,verb] of verbs.entries()){
    const at=pos+(/^[,，]?\s*/u.exec(u.value.slice(pos))![0].length);
    if(at>verb.start||!/\s/u.test(u.value.slice(pos,at)))return;
    const args=words.filter(w=>w.start>=at&&w.end<=verb.start);
    // An adverbial alone cannot disambiguate a bare verb analysis of
    // a modifier in the object of the following verb.
    if(args.some(w=>w.tag==="JKO"||verb.tag==="XSV"&&w.tag==="JKB"))objects++;
    else if(verb.tag!=="XSV"||!args.some(w=>w.tag==="NNG"||w.tag==="NNP"))return;
    let k=words.indexOf(verb)+1;
    while(words[k]?.tag==="EP")k++;
    const end=words[k];
    if(!end)return;
    if(n===verbs.length-1){
      if(end.tag!=="EF"||!/^[.。!！\s]*$/u.test(u.value.slice(end.end)))return;
    }else if(end.tag==="ETM"&&after.test(words[k+1]?.text)){
      timed=true;pos=words[k+1].end;
    }else if(end.tag==="EC"&&/^(?:고|아|어|여)$/u.test(end.lemma)){
      pos=end.end;
    }else return;
    cuts.push({at:starts(p,u.roots[at]),role:"step"});
  }
  if(objects<2)return;
  return surround(p,u.start,u.end,cuts,"sequence",timed||f?"explicit":"source");
}

function surround(p:Paragraph,start:number,end:number,cuts:Cut[],kind:Kind,order?:Proof["order"]):Proof|undefined{
  if(!cuts.length||cuts[0].at!==start)return;
  for(const u of p.units){
    if(u.start>=start&&u.end<=end)continue;
    // Quoted names in a different sentence are not an actor here. Never
    // cross a quotation, a retraction or a condition on the action itself.
    if(testimony(u)&&!/(?:‘[^’]+’|“[^”]+”|「[^」]+」|"[^"]+")/u.test(u.value))return;
    if(qualification.test(u.value)&&u.guard!=="qualified")return;
    if(!u.guard)continue;
    const duration=u.start>=end&&u.guard==="qualified"&&
      u.terms.some(w=>/^(?:초|분|시간|일|주|개월|년)$/u.test(w.text))&&!guarded.test(u.value);
    // A later observation with its own subject, separated by another
    // sentence, stays visible but is never included among the steps.
    const separate=kind==="sequence"&&u.guard==="negative"&&subjects(u).length>0&&
      p.units.some(other=>other.start>=end&&other.end<=u.start&&!other.guard)&&
      !qualification.test(u.value)&&!contrast.test(u.value);
    if(!duration&&!separate)return;
  }
  if(start>0)cuts.unshift({at:0,role:"context"});
  if(end<p.raw.length){
    const rest=p.units.find(u=>u.start>=end);
    if(!rest)return;
    cuts.push({at:rest.start,role:"context"});
  }
  return {kind,spans:parts(p,cuts),order};
}

function bound(f:RelationEvidence):f is RelationEvidence&Required<Pick<RelationEvidence,"proof"|"binding">>{
  const {proof,binding}=f;
  return !!proof&&binding?.state==="bound"&&(f.status==="confirmed"||
    f.status==="suggested"&&f.kind==="comparison"&&f.option?.spec.family==="bar"&&!f.option.spec.values?.length)&&!f.partition&&
    !f.measure&&f.condition===undefined&&!f.conditions?.length&&!f.observations?.length&&!f.witness&&
    !f.branches?.length&&!proof.values.length&&proof.labels.length>=2&&proof.labels.length<=6&&
    binding.rows.length===proof.labels.length&&binding.rows.every((r,i)=>same(r.label,proof.labels[i]));
}

function proven(p:Paragraph,f:RelationEvidence):Proof|undefined{
  if(!bound(f)||f.through)return;
  const {proof,binding}=f;
  if(proof.span.start!==p.offset+f.start||proof.span.end!==p.offset+f.end)return;
  const units=p.units.filter(u=>u.start<f.end&&u.end>f.start);
  if(units[0]?.start!==f.start||units.at(-1)?.end!==f.end||units.some(u=>testimony(u)||u.guard||guarded.test(u.value)))return;
  const local=(s:SourceSpan)=>({start:s.start-p.offset,end:s.end-p.offset});
  const labels=f.kind==="hierarchy"?f.labels.slice(1):f.labels;
  const anchors=proof.labels.map(local);
  if(labels.length!==anchors.length||anchors.some((r,i)=>
     r.start<f.start||r.end>f.end||r.start>=r.end||i>0&&r.start<anchors[i-1].end||
     p.raw.slice(r.start,r.end)!==labels[i]))return;
  if(proof.subject){
    const s=local(proof.subject);
    if(s.start<f.start||s.end>anchors[0].start||s.start>=s.end||
       p.raw.slice(s.start,s.end)!==(f.kind==="hierarchy"?f.labels[0]:f.subject)||
       !same(binding.shared?.span,proof.subject)||binding.rows.some(r=>!same(r.actor,proof.subject!)))return;
  }
  if(f.kind==="comparison"){
    if(units.length!==1||!cleanPair(p)||!verbatimPair(p.raw,{...f,
      proof:{...proof,span:local(proof.span),labels:anchors}},units[0],true))return;
    const edge=anchors[0].end;
    const start=edge+(/^[,，]?\s*/u.exec(p.raw.slice(edge))![0].length);
    return surround(p,f.start,f.end,[{at:f.start,role:"left"},{at:start,role:"right"}],"contrast");
  }
  if(f.kind==="hierarchy"){
    if(!proof.subject||binding.shared?.role!=="parent")return;
    return surround(p,f.start,f.end,[{at:f.start,role:"parent"},
      ...anchors.map(r=>({at:starts(p,r.start),role:"member" as const}))],"hierarchy");
  }
  if(f.kind!=="sequence"||units.some(ambiguous))return;
  // A heading that names a process can introduce an unordered partition.
  // Its shared noun alone cannot override the explicit parent predicate.
  if(units.length===1&&hierarchy([units[0].value.replace(/[.。!！]+$/u,"")]))return;
  if(units.length===1&&proof.subject){
    const topics=subjects(units[0]);
    if(topics.length>1||topics.length&&units[0].terms.some(w=>w.tag==="JC"&&w.end<=topics[0].start))return;
    const expanded=coordinated(p,units[0],f);
    if(expanded)return expanded;
  }
  const cuts:Cut[]=[];
  if(units.length===anchors.length&&units.every((u,i)=>anchors[i].start>=u.start&&anchors[i].end<=u.end)){
    for(const u of units)cuts.push({at:u.start,role:"step"});
  }else if(units.length===1){
    if(proof.subject||f.operandStart!==undefined||starts(p,anchors[0].start)>f.start&&
       !units[0].frames?.some(frame=>frame.operator==="initial"))
      cuts.push({at:f.start,role:proof.subject?"actor":"context"});
    for(const [i,r] of anchors.entries())cuts.push({at:i||cuts.length?starts(p,r.start):f.start,role:"step"});
  }else return;
  return surround(p,f.start,f.end,cuts,"sequence","explicit");
}

function orderedParagraphs(sources:Paragraph[],f:RelationEvidence){
  const first=sources[0],last=sources.at(-1)!;
  if(!bound(f)||f.kind!=="sequence"||f.proof.subject||f.binding.shared||f.start!==0||
     f.labels.length!==sources.length||f.proof.labels.length!==sources.length||
     f.proof.span.start!==first.offset||f.proof.span.end!==last.offset+last.raw.length||
     f.end!==f.proof.span.end-first.offset)return [];
  for(const [i,p] of sources.entries()){
    const label=f.proof.labels[i],u=p.units[0];
    if(p.units.length!==1||ambiguous(u)||i&&p.facts.length||label.start<p.offset+u.start||
       label.end>p.offset+u.end||label.start>=label.end||
       p.raw.slice(label.start-p.offset,label.end-p.offset)!==f.labels[i])return [];
  }
  return sources.flatMap(p=>parts(p,[{at:0,role:"step"}]));
}

const support=/^(?:근거(?:는|가|로|[:：\s])|왜냐하면|이에 대한 근거|evidence\b)/iu;
function connective(pattern:RegExp,value:string){
  const cue=pattern.exec(value)?.[0];
  if(!cue)return false;
  const tail=value.slice(cue.length);
  return /^[\s,，:：]/u.test(tail)||cue==="반면"&&/^에[\s,，:：]/u.test(tail)||
    cue==="결론"&&/^(?:은|적으로)[\s,，:：]/u.test(tail);
}
function linked(a:Paragraph,b?:Paragraph,purpose?:string):Proof|undefined{
  if(!cleanPair(a)||b&&!cleanPair(b)||a.facts.length||b?.facts.length)return;
  const units=b?[...a.units,...b.units]:a.units;
  if(units.length!==2)return;
  const [left,right]=units;
  if(!left.terms.length||!right.terms.length||left.value===right.value)return;
  const pair=(kind:Kind,x:Role,y:Role):Proof=>({kind,spans:b?
    [...parts(a,[{at:0,role:x}]),...parts(b,[{at:0,role:y}])]:
    parts(a,[{at:0,role:x},{at:right.start,role:y}])});
  if((!b||purpose==="contrast")&&connective(contrast,right.value))return pair("contrast","left","right");
  if((!b||purpose==="conclusion")&&connective(conclusion,right.value))return pair("argument","evidence","conclusion");
  if((!b||purpose==="evidence")&&support.test(right.value))return pair("argument","conclusion","evidence");
}

function single(p:Paragraph){
  if(p.facts.length){
    const facts=p.facts.filter(f=>f.status!=="rejected");
    if(facts.length!==1)return;
    const [chosen]=facts;
    if(p.facts.some(f=>f!==chosen&&f.start<chosen.end&&f.end>chosen.start))return;
    return proven(p,chosen);
  }
  const serial=p.units.flatMap(u=>coordinated(p,u)??[]);
  if(serial.length===1)return serial[0];
  if(!serial.length)return linked(p);
}

function render(proof:Proof,sources:Paragraph[],base:number):ProseChoice[]{
  const {spans,kind,order}=proof;
  const first=sources[0],last=sources.at(-1)!;
  const row=kind==="hierarchy"?"member":kind==="sequence"?"step":undefined;
  const count=spans.filter(s=>s.role===row).length;
  let html="",items=0;
  for(const s of spans){
    const p=sources[s.block-first.block];
    const start=s.start-p.offset,end=s.end-p.offset;
    if(start<0||start>=end||end>p.raw.length)return [];
    const content=fragment(p.raw,p.marks,start,end);
    if(!content?.trim()||/^\s*[,，;；.。]/u.test(content))return [];
    const list=s.role===row;
    if(list&&!items)html+='<div class="asu-prose-row" role="list" style="--members:'+count+'">';
    html+='<div data-prose-part="'+s.role+'" data-source-block="'+s.block+
      '" data-source-start="'+s.start+'" data-source-end="'+s.end+'"'+(list?' role="listitem"':"")+'>'+content+'</div>';
    if(list&&++items===count)html+="</div>";
  }
  const length=sources.reduce((n,p)=>n+p.raw.length,0);
  const floor=Math.max(base,28);
  const size=Math.max(floor,Math.min(68,Math.round(660/Math.sqrt(Math.max(1,length)))));
  const benefit=order==="source"?116:138;
  const intermediate=Math.max(floor,Math.round(size*.8));
  return [...new Set([size,intermediate,floor])].map((px,i)=>({
    start:first.block,end:last.block+1,shape:"prose-"+kind,benefit:benefit-7*i,cost:0,proof,
    originalInk:sources.map(p=>p.units.map(u=>u.value).join("")).join(""),
    html:'<div class="asu-relation asu-prose-view" data-prose-view="'+kind+'"'+
      (order?' data-order="'+order+'"':"")+' style="font-size:'+px+'px">'+html+'</div>'
  }));
}

// Reuse the existing editable atlas where the entire source statement
// is a bound diagram. Do not turn a partial clause into a complete chart.
export function nativeRelation(g:DocumentGroup,index:number,f?:RelationEvidence){
  const b=g.blocks[index],next=g.blocks[index+1];
  if(!f||!f.proof||f.binding?.state!=="bound"||f.status!=="confirmed"||f.through||f.excerpt||
     f.partition||f.measure||f.condition!==undefined||f.conditions?.length||!b||b.kind!=="flow"||
     b.readWithNext||g.blocks[index-1]?.readWithNext||g.semantic?.provisional||
     withdrawnGoals(g).has(index)||next?.kind==="flow"&&qualification.test(next.html.replace(/<[^>]*>/gu,"").trim())||
     next?.kind==="code"||next?.kind==="table")return false;
  const p=paragraph(b,index,b.html);
  if(!p||p.facts.length!==1||p.facts[0]!==f||p.marks.length||p.units.some(u=>testimony(u)||u.guard||guarded.test(u.value))||
     f.start!==0||f.end!==p.raw.length||f.proof.span.start!==p.offset||f.proof.span.end!==p.offset+p.raw.length)return false;
  if(f.kind==="time"){
    const {labels,values}=f.proof,rows=f.binding.rows;
    const exact=(span:SourceSpan,text?:string)=>!!text&&span.start>=p.offset&&
      span.end<=p.offset+p.raw.length&&p.raw.slice(span.start-p.offset,span.end-p.offset)===text;
    return labels.length>=2&&labels.length<=7&&labels.length===values.length&&rows.length===labels.length&&
      f.labels.length===labels.length&&f.observations?.length===values.length&&
      labels.every((label,i)=>exact(label,f.labels[i])&&exact(values[i],f.observations?.[i])&&
        same(rows[i].label,label)&&same(rows[i].value,values[i])&&values[i].end<=label.start&&
        (!i||labels[i-1].end<=values[i].start));
  }
  if(f.kind==="comparison"||!bound(f))return false;
  if(f.kind==="hierarchy"&&f.labels.length<5)return false;
  if(f.kind==="sequence"&&!/(?:→|->|⇒|⟶)/u.test(p.raw))return false;
  return !!proven(p,f);
}

function originalViews(g:DocumentGroup,portions:readonly (string|undefined)[],
    fences:ReadonlySet<number>,base:number):ProseChoice[][]{
  const withdrawn=withdrawnGoals(g);
  const sources=g.blocks.map((b,i)=>withdrawn.has(i)?undefined:paragraph(b,i,portions[i]));
  const links=new Map(g.document?.reading.filter(r=>r.last===r.first+1).map(r=>[r.first,r.purpose]));
  const explicit=new Map(g.document?.links.filter(l=>!l.reverse&&l.basis==="connective"&&l.block===l.other+1)
    .map(l=>[l.other,l.kind]));
  return sources.map((p,i)=>{
    if(!p||g.semantic?.provisional||g.blocks[i-1]?.readWithNext)return [];
    const fact=p.facts[0];
    if(fact?.through&&p.facts.length===1&&fact.through>0&&fact.through<=5){
      const run=sources.slice(i,i+1+fact.through);
      if(run.length!==fact.through+1||!run.every((q,n):q is Paragraph=>
        !!q&&!(n&&fences.has(i+n))&&!g.blocks[i+n].readWithNext))return [];
      const spans=orderedParagraphs(run,fact);
      return spans.length?render({kind:"sequence",spans,order:"explicit"},run,base):[];
    }
    if(g.blocks[i].readWithNext){
      const b=sources[i+1],purpose=links.get(i);
      if(!b||!purpose||explicit.get(i)!==purpose||fences.has(i+1)||g.blocks[i+1].readWithNext)return [];
      const proof=linked(p,b,purpose);
      return proof?render(proof,[p,b],base):[];
    }
    const proof=single(p);
    return proof?render(proof,[p],base):[];
  });
}

// Index by the proof object shared by measured copies, never by template
// name, rendered text, or an attribute supplied by the generated markup.
type SourcePart={block:number;from:number;to:number;role:string;ink:string};
const passageParts=new WeakMap<PassageProof,SourcePart[]>();
const plainInk=(s:string)=>s.normalize("NFC").replace(/\s+/gu,"");
function bindPassage(c:ProseChoice,ps:(Paragraph|undefined)[]){
 const parts:SourcePart[]=[];
 for(const span of c.proof.spans){
   const p=ps[span.block];
   if(!p||span.block<c.start||span.block>=c.end)return;
   const from=span.start-p.offset,to=span.end-p.offset;
   if(from<0||to<=from||to>p.raw.length)return;
   const ink=plainInk(p.units.map(u=>{
     if(u.end<=from||u.start>=to)return "";
     let word="";
     for(let j=0;j<u.roots.length;j++)if(u.roots[j]>=from&&u.roots[j]<to)word+=u.value[j];
     return word;
   }).join(""));
   if(!ink)return;
   parts.push({block:span.block,from,to,role:span.role,ink});
 }
 passageParts.set(c.proof,parts);
}
export function matchesPassage(c:ProseChoice,texts:readonly string[]){
 const expected=passageParts.get(c.proof);
 if(!expected||texts.length!==expected.length||expected.some((t,i)=>t.ink!==plainInk(texts[i])))return false;
 const links=c.links??[];
 const focus=c.intent?.focus;
 if(focus&&(focus.status==="conflict"||focus.support.length!==links.length))return false;
 const owns=(a:import("./relations").Occurrence,role?:string)=>{
   const s=a.span;
   return s.unit==="text"&&expected.some(t=>t.block===a.block&&t.from===s.from&&t.to===s.to&&
     (role===undefined||t.role===role));
 };
 // Only an exact span can be an anchor. Guard spans can cover several
 // aligned cells. All cells must be retained in the original sequence.
 if(focus?.anchors.some(t=>!owns(t)))return false;
 for(const limit of focus?.limits??[]){
   const s=limit.span;if(s.unit!=="text")return false;
   const cells=expected.filter(t=>t.block===limit.block&&t.to>s.from&&t.from<s.to);
   if(!cells.length||cells[0].from>s.from||cells.at(-1)!.to<s.to||
     cells.some((v,i)=>i>0&&v.from!==cells[i-1].to))return false;
 }
 return links.every(l=>l.right!=="encode"&&l.ends.length===l.roles.length&&l.ends.every((a,i)=>owns(a,l.roles[i])));
}

// The proof is a proposal. Its actual words must be legible, complete
// and independently pointable at the rendered locations before it can
// compete on reading effort with a paragraph or an authored headline.
export function projectedRelation(c:Choice,area:HTMLElement){
  if(!("originalInk" in c)||!("proof" in c))return;
  const {originalInk,proof} = c as ProseChoice;
  const parts=Array.from(area.querySelectorAll<HTMLElement>("[data-prose-part]"));
  const clean=(x:string)=>x.normalize("NFC").replace(/\s+/gu,"");
  if(!parts.length||parts.length!==proof.spans.length||
     clean(parts.map(n=>n.textContent).join(""))!==clean(originalInk))return false;
  if(c.composition&&!matchesPassage(c as ProseChoice,parts.map(t=>t.textContent??"")))return false;
  const range=area.ownerDocument.createRange();
  let prev:DOMRect|undefined;
  for(const part of parts){
    range.selectNodeContents(part);
    const box=range.getBoundingClientRect(),style=area.ownerDocument.defaultView!.getComputedStyle(part);
    if(c.composition){
      const bounds=area.getBoundingClientRect();
      if(box.left<bounds.left-3||box.right>bounds.right+3||box.top<bounds.top-3||box.bottom>bounds.bottom+3||
        style.opacity==="0"||style.color==="rgba(0, 0, 0, 0)"||style.clipPath!=="none"||
        part.checkVisibility&&!part.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;
    }
    if(!box.width||!box.height||parseFloat(style.fontSize)<24||style.visibility!=="visible")return false;
    if(prev&&box.top<prev.bottom-2&&
        !(box.left>=prev.right+6&&box.bottom>prev.top))return !!c.composition?.grouped&&groupedInk(area,parts);
    prev=box;
  }
  return true;
}

const originalCss=`
.sheet .asu-prose-view{display:grid;align-self:center;align-items:stretch;gap:.86em;min-width:0;width:100%;line-height:1.4;letter-spacing:-.026em;word-break:keep-all;overflow-wrap:anywhere;text-wrap:pretty}
.sheet .asu-prose-view [data-prose-part]{min-width:0;position:relative}
.sheet .asu-prose-view [data-prose-part=context]{font-size:.9em;line-height:1.5;max-width:48em}
.sheet .asu-prose-view [data-prose-part=context]:last-child{border-top:2px solid var(--border);padding-top:.6em}
.sheet .asu-prose-view :is([data-prose-part=actor],[data-prose-part=parent]){font-size:1.22em;line-height:1.23;font-weight:790;color:var(--key);text-wrap:balance}
.sheet .asu-prose-view .asu-prose-row{display:grid;grid-template-columns:repeat(var(--members),minmax(0,1fr));align-items:stretch;counter-reset:step}
.sheet .asu-prose-view [role=listitem]{font-weight:650;padding:.9em .6em .55em 0;text-wrap:balance}
.sheet .asu-prose-view [data-prose-part=step]::before{content:"";display:block;width:.56em;height:.56em;border-radius:50%;background:var(--accent);margin:0 0 .75em}
.sheet .asu-prose-view[data-order=explicit] [data-prose-part=step]::before{counter-increment:step;content:counter(step,decimal-leading-zero);font-weight:780;font-size:.8em;line-height:1.9;width:1.9em;height:1.9em;text-align:center;color:var(--key);border:.09em solid var(--accent);background:var(--card);font-variant-numeric:tabular-nums}
.sheet .asu-prose-view[data-order=explicit] [data-prose-part=step]:not(:last-child)::after{content:"";position:absolute;left:1.65em;right:0;top:1.7em;border-top:3px solid var(--accent)}
.sheet .asu-prose-view [data-prose-part=parent]{text-align:center;justify-self:center}
.sheet .asu-prose-view[data-prose-view=hierarchy] .asu-prose-row{position:relative;margin-top:.42em}
.sheet .asu-prose-view[data-prose-view=hierarchy] .asu-prose-row::before{content:"";position:absolute;bottom:100%;height:.94em;left:50%;border-left:3px solid var(--accent)}
.sheet .asu-prose-view [data-prose-part=member]{padding:1.35em .4em .5em;text-align:center;border-top:3px solid var(--accent)}
.sheet .asu-prose-view [data-prose-part=member]::before{content:"";position:absolute;left:50%;top:0;height:.95em;border-left:3px solid var(--accent)}
.sheet .asu-prose-view:is([data-prose-view=contrast],[data-prose-view=argument]){grid-template-columns:repeat(2,minmax(0,1fr));gap:1.05em}
.sheet .asu-prose-view [data-prose-part=context]{grid-column:1/-1}
.sheet .asu-prose-view :is([data-prose-part=left],[data-prose-part=right]){border-top:.16em solid var(--key);font-weight:620;padding:.78em 0;text-wrap:balance}
.sheet .asu-prose-view [data-prose-part=right]{border-color:var(--accent)}
.sheet .asu-prose-view [data-prose-part=evidence]{align-self:center}
.sheet .asu-prose-view [data-prose-part=conclusion]{color:var(--key);font-size:1.16em;font-weight:760;line-height:1.32;text-wrap:balance;padding:.85em;border-left:.15em solid var(--accent);background:var(--card)}
@media(max-width:840px){
  #stage.reading .sheet .asu-prose-view{font-size:clamp(18px,4.2vw,26px)!important;grid-template-columns:1fr}
  #stage.reading .sheet .asu-prose-view .asu-prose-row{grid-template-columns:1fr;margin:0}
  #stage.reading .sheet .asu-prose-view [data-prose-part=step]{padding:.55em 0 .55em 2.4em}
  #stage.reading .sheet .asu-prose-view [data-prose-part=step]::before{position:absolute;top:.48em;left:0}
  #stage.reading .sheet .asu-prose-view [data-prose-part=step]::after{display:none}
  #stage.reading .sheet .asu-prose-view [data-prose-part=member]{padding:.44em .4em;text-align:left;border:0;border-left:3px solid var(--accent)}
  #stage.reading .sheet .asu-prose-view [data-prose-part=parent]{justify-self:start}
  #stage.reading .sheet .asu-prose-view .asu-prose-row::before,#stage.reading .sheet .asu-prose-view [data-prose-part=member]::before{display:none}
}
`;

export const proseViewCss=originalCss+compositionCss;
export function proseViews(g:DocumentGroup,portions:readonly (string|undefined)[],fences:ReadonlySet<number>,base:number,
    bounds?:{width:number;height:number;density:string}):ProseChoice[][] {
  const old=originalViews(g,portions,fences,base);
  if(!bounds||g.semantic?.provisional)return old;
  const withdrawn=withdrawnGoals(g);
  const ps=g.blocks.map((b,i)=>withdrawn.has(i)||g.blocks[i-1]?.readWithNext||b.readWithNext?
    undefined:paragraph(b,i,portions[i],true));
  if(!ps.some(p=>p&&/[가-힣]/u.test(p.raw)))return old;
  const bindings=resolveRelations(g,readClauses(readUtterances(g)),ps);
  const rows=composeRelations(ps,old,base,fragment,bounds,fences);
  for(const row of rows)for(const c of row){
    const x=c.composition;
    if(!x)continue;
    bindPassage(c,ps);
    // Attached introductions still use the following paragraph's proof.
    const origin=c.end-1,p=ps[origin];
    const spans=c.proof.spans.filter(s=>s.block===origin);
    const binding=p&&bindings[origin]?.find(a=>a.form.kind===x.kind&&a.form.rule===x.rule.replace(/^attached-fragment\//u,"")&&
      a.form.parts.length===spans.length&&a.form.parts.every((t,j)=>p.offset+t.start===spans[j].start&&
        p.offset+t.end===spans[j].end&&t.role===spans[j].role));
    if(binding)c.links=binding.links;
  }
  return rows;
}
