import type {Passage,Term} from "../v4/binding";
import type {RelationEvidence as Fact} from "../v4/evidence";
import {validLabel} from "../v2/atlas";
import {original,type SourceSpan} from "./spans";
import type {ClauseFrame} from "./clauses";

const noun = new Set(["NOUN","PROPN","NNG","NNP","NNB","SL","NP","PRON"]);
const modifiers=new Set(["ADJ","DET","XPN","XSN","MM"]);
const cases=new Set(["JKS","JKO","JX","JKB"]);
const terminals=new Set([".","!","。"]);
const joiners=new Set([",","，","·","、","and","및"]);
const nominal=(t:Term)=>noun.has(t.tag)||modifiers.has(t.tag);
const lemma=(t:Term)=>t.lemma.toLowerCase();
const slot=(s:SourceSpan)=>({start:s.start,end:s.end});
function phrase(p:Passage,parts:Term[],offset:number){
  if(!parts.length||!parts.some(t=>noun.has(t.tag)))return;
  // A number, an embedded verb or literal is not a nominal argument.
  if(parts.some((t,index)=>!nominal(t)&&
    !(index===parts.length-1&&index>0&&t.tag==="VERB"&&noun.has(parts[index-1].tag)&&
      t.text.endsWith("s")&&t.text!==t.lemma)))return;
  return original(p,parts[0].start,parts.at(-1)!.end,offset);
}
function series(p:Passage,parts:Term[],offset:number){
  let current:Term[]=[];
  const groups:Term[][]=[];
  for(const t of parts){
    if(joiners.has(lemma(t))||t.tag==="JC"){
      if(current.length)groups.push(current);
      current=[];
    }else current.push(t);
  }
  if(current.length)groups.push(current);
  if(!current.length||groups.length<2||groups.length>7)return;
  const children=groups.map(g=>phrase(p,g,offset));
  if(children.every((s):s is SourceSpan=>!!s))return children;
}
// Lexical valency is separate from word order. The same argument slots
// supply both directions of membership and both noun phrase extractors.
const forward=new Set(["include","contain","comprise","consist"]);
const inverse=new Set(["belong","member","part"]);
const korean=new Set(["포함","구성","소속","속하"]);
// A forward determiner can leave the object open even when it names
// the *type* of the following members. A filled object, an alternative
// or an unchecked cardinality must not be interpreted as a new slot.
const forwardReference=new Set(["following","다음","아래"]);
function opensClass(parts:Term[]){
  if(!parts.length)return true;
  if(!forwardReference.has(lemma(parts[0])))return false;
  return parts.slice(1).every(t=>noun.has(t.tag)||t.tag==="XSN");
}
// Return only a syntactically unfilled object. Existing objects and
// examples are not invitations to append an unrelated list.
export function membershipHead(p:Passage,offset:number){
  const ts=p.terms.filter(t=>!terminals.has(t.text)&&t.tag!=="PUNCT"&&t.tag!=="SF");
  const heads=ts.filter(t=>forward.has(lemma(t))||korean.has(lemma(t)));
  if(heads.length!==1)return;
  const head=heads[0],at=ts.indexOf(head);
  if(forward.has(lemma(head))){
    const tail=ts.slice(at+1);
    if(lemma(head)==="consist"&&tail.shift()?.lemma!=="of")return;
    if(tail[0]?.tag==="DET"&&lemma(tail[0])==="the")tail.shift();
    if(head.tag!=="VERB"||!opensClass(tail))return;
    return phrase(p,ts.slice(0,at),offset);
  }
  const topic=ts.findIndex(t=>t.tag==="JKS"||t.tag==="JX");
  // A relational noun marked as topic can introduce its complement.
  // The possessor ends before the genitive marker, never at the colon.
  if(at>1&&ts[at-1].tag==="JKG"&&topic===at+1&&lemma(head)==="구성"){
    const body=ts.slice(topic+1);
    if(!body.length||!forwardReference.has(lemma(body[0]))||
        !body.slice(1).every(t=>t.tag==="JKB"||t.tag==="EF"||t.tag==="VCP"||t.tag==="VA"&&lemma(t)==="같"))return;
    return phrase(p,ts.slice(0,at-1),offset);
  }
  if(topic<=0||topic>=at||!ts.slice(at+1).every(t=>["XSV","EP","EF"].includes(t.tag)))return;
  const object=ts.slice(topic+1,at);
  if(["JKO","JKB"].includes(object.at(-1)?.tag??""))object.pop();
  if(!opensClass(object))return;
  if(!["포함","구성"].includes(lemma(head)))return;
  return phrase(p,ts.slice(0,topic),offset);
}
export function nominalRoles(p:Passage,offset:number,source:string):Fact|undefined{
  if(p.voice||p.guard||p.fenced||p.task===false||p.terms.length>90)return;
  const ts=p.terms.filter(t=>!terminals.has(t.text));
  const verbs=ts.filter(t=>forward.has(lemma(t))||inverse.has(lemma(t))||korean.has(lemma(t)));
  if(verbs.length!==1)return;
  const head=verbs[0],root=lemma(head),at=ts.indexOf(head);
  let left=ts.slice(0,at),right=ts.slice(at+1),reverse=inverse.has(root);
  if(korean.has(root)){
    if(!right.length||!right.some(t=>t.tag==="EF")||right.some(t=>!["EF","EP","XSV","VCP"].includes(t.tag)))return;
    const pivot=left.findIndex(t=>cases.has(t.tag));
    if(pivot<1)return;
    right=left.slice(pivot);
    left=left.slice(0,pivot);
    reverse=root==="소속"||root==="속하"||
      (root==="포함"&&right.at(-1)?.tag==="JKB");
    while(right.length&&cases.has(right[0].tag))right.shift();
    while(right.length&&cases.has(right.at(-1)!.tag))right.pop();
  }else{
    if(root==="part"||root==="member"){
      if(left.at(-1)?.lemma!=="be")return;
      left.pop();
    }else if(head.tag!=="VERB")return;
    if(reverse||root==="consist"){
      if(right[0]?.lemma!==(root==="belong"?"to":"of"))return;
      right.shift();
    }
    if(reverse&&left[0]?.lemma==="both")left.shift();
  }
  const owner=phrase(p,reverse?right:left,offset);
  const children=series(p,reverse?left:right,offset);
  if(!owner||!children)return;
  const labels=[owner,...children].map(s=>source.slice(s.start,s.end));
  if(!labels.every(validLabel)||new Set(labels.map(s=>s.normalize("NFC").toLowerCase())).size!==labels.length)return;
  return {kind:"hierarchy",status:"confirmed",start:p.start,end:p.end,labels,
    rule:"소속 술어의 방향과 병렬 명사구의 원문 경계",
    proof:{span:{start:offset+p.start,end:offset+p.end},subject:owner,labels:children,values:[]}};
}
function words(p:Passage,c:ClauseFrame,offset:number){
  return p.terms.filter(t=>p.roots[t.start]+offset>=c.start&&p.roots[t.end-1]+offset<c.end);
}
// A missing actor is bound only across an unbroken series with explicit
// ordering. A different actor, quote, parent, or segment terminates scope.
export function sharedSteps(units:Passage[],offset:number,source:string):Fact[]{
  const output:Fact[]=[];
  const safe=(p:Passage)=>!p.guard&&!p.voice&&!p.fenced&&p.task!==false&&!!p.frames?.length;
  for(let i=0;i<units.length;i++){
    const p=units[i];
    if(!safe(p))continue;
    const start=p.frames!.findIndex(c=>c.operator==="initial");
    if(start<0||start>1)continue;
    const pre=start===1?p.frames![0]:undefined;
    if(pre&&(pre.operator!=="plain"||pre.args.some(a=>a.role==="predicate"||a.role==="object")))continue;
    const steps=p.frames!.slice(start).map(c=>({c,u:p}));
    let j=i;
    while(j+1<units.length&&steps.length<=7){
      const u=units[j+1];
      if(!safe(u)||u.item!==p.item||u.parent!==p.parent||u.owner!==p.owner||
        !["next","terminal"].includes(u.frames![0].operator))break;
      steps.push(...u.frames!.map(c=>({c,u})));j++;
    }
    if(steps.length<2||steps.length>7||!steps.slice(1).some(({c})=>c.operator==="next"||c.operator==="terminal")||
      steps.some(({c},k)=>c.guarded||c.operator==="contrast"||(k&&c.operator==="initial")||
        (k!==steps.length-1&&c.operator==="terminal")))continue;
    const actor=pre?.args.find(a=>a.role==="subject")??
      (pre?phrase(p,words(p,pre,offset),offset):undefined)??steps[0].c.args.find(a=>a.role==="subject");
    if(!actor)continue;
    const text=(s:SourceSpan)=>source.slice(s.start,s.end);
    const rows=steps.map(({c,u})=>{
      const a=c.args.find(a=>a.role==="subject");
      if(a&&text(a)!==text(actor))return;
      const predicate=c.args.find(a=>a.role==="predicate");
      const terms=words(u,c,offset);
      // A determiner followed by its noun independently anchors the object
      // if the POS tagger assigned a noun sense to an English predicate.
      // Recover a mis-tagged predicate only with a literal repeated
      // actor, an independent subject reading and an aligned object.
      // A missing mention cannot be stripped by matching a string prefix.
      const boundary=terms.findIndex(t=>u.roots[t.end-1]+offset===c.start+text(actor).length-1);
      const repeated=!a&&boundary>=0&&terms[0].tag==="PROPN"&&
        source.slice(c.start,c.start+text(actor).length)===text(actor)&&
        terms[boundary+2]?.tag==="DET"&&terms.slice(boundary+3).some(t=>noun.has(t.tag));
      const object=repeated||terms.length>=3&&terms[1].tag==="DET"&&terms.slice(2).some(t=>noun.has(t.tag));
      if(!predicate&&!object)return;
      const action=c.args.find(a=>a.role==="action");
      if(!action)return;
      const label={start:repeated?u.roots[terms[boundary+1].start]+offset:action.start,end:c.end};
      if(!validLabel(text(label)))return;
      const mention=repeated?{start:c.start,end:c.start+text(actor).length}:a??actor;
      return {label,actor:slot(mention),action:slot(repeated?label:action),object:c.args.find(a=>a.role==="object")};
    });
    if(!rows.every((r):r is NonNullable<typeof r>=>!!r))continue;
    const labels=rows.map(r=>text(r.label));
    if(new Set(labels).size!==labels.length)continue;
    const end=units[j].end;
    output.push({start:p.start,end,kind:"sequence",status:"confirmed",subject:text(actor),labels,
      rule:"순서가 명시된 절들의 공통 주체와 원문 행동 범위",
      proof:{span:{start:offset+p.start,end:offset+end},labels:rows.map(r=>r.label),values:[],subject:slot(actor)},
      binding:{rows,shared:{role:"actor",span:slot(actor)},state:"bound"}});
    i=j;
  }
  return output;
}
