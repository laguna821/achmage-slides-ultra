import type { Block, Group } from "../v2/source";
import type { RelationEvidence as Fact } from "../v4/evidence";
import { reject, suggest } from "../v4/evidence";
import type { Passage } from "../v4/binding";
import type { SourceSpan } from "./spans";

export interface FieldSchema {
  block:number; fields:string[]; rows:number; key?:number;
}
interface DocumentEntity {group:number;block:number;row:number;key:string;field:string;context:string}
export type RelationKind="identity"|"evidence"|"correction"|"withdrawal"|"exception"|
  "definition"|"contrast"|"example"|"condition"|"response"|"action"|"conclusion";
interface DiscourseRelation {
  kind:RelationKind; block:number; target:number; other:number; reverse:boolean;
  status:"confirmed"|"suggested"; basis:"reference"|"id"|"connective"|"ambiguous";
}
interface ReadingGroup {first:number;last:number;purpose:RelationKind|"record";weight:number}
export interface DocumentSection {
  schemas:FieldSchema[];
  links:DiscourseRelation[];
  reading:ReadingGroup[];
  dependencies:string[];
}
interface Claim {group:number;block:number;fact:Fact;span:SourceSpan}
const normalize=(s:string)=>s.normalize("NFC").replace(/\s+/gu," ").toLowerCase().trim();
export const idField=/^(?:id|code|identifier|key|ref(?:erence)?|번호|코드|식별자|식별번호|관리번호|참조번호|품번|(?:.+?)[ _-](?:id|code|identifier|번호|코드)|우편번호|일련번호|코드번호|시리얼|zip(?: code)?)$/iu;
const identifier=/^(?=.{2,48}$)(?=.*\d)[\p{L}\d][\p{L}\d._-]*$/u;
const correction=/(?:정정|오류(?:다|였|이|입)|철회|폐기|잘못(?:된|됐|되었)|바로잡)|\b(?:correction|corrected|erroneous|incorrect|retracted|withdrawn|superseded)\b/iu;
const denial=/(?:아니|지\s*않|아님|할까|인[가지]|예시|가정|가능성|[?？])|\b(?:no|not|never|if|might|could|should|example|whether|possible)\b/iu;
const withdraw=/폐기|철회|\b(?:withdrawn|retracted)\b/iu;
const except=/예외|제외|\b(?:exception|except|excluding)\b/iu;
const reference=/(?:제\s*(\d+(?:\.\d+)*)\s*(?:절|장)|(\d+(?:\.\d+)*)절)(?:에|의|을|로|에서|이|과|은|\s|$)|\b(?:section|chapter|sec\.)\s+(\d+(?:\.\d+)*)\b|§\s*(\d+(?:\.\d+)*)/giu;
const operators:[RegExp,RelationKind][]=[
 [/^(?:예를 들|가령|예시|for (?:example|instance)\b)/iu,"example"],
 [/^(?:다만|단,|예외|except\b|unless\b)/iu,"exception"],
 [/^(?:반면|그러나|한편|하지만|by contrast\b|in contrast\b|however\b|whereas\b)/iu,"contrast"],
 [/^(?:근거|왜냐하면|이에 대한 근거|because\b|evidence\b)/iu,"evidence"],
 [/^(?:결론|따라서|결국|그러므로|therefore\b|thus\b|in conclusion\b)/iu,"conclusion"],
 [/^(?:대응|해결|대책|solution\b|response\b)/iu,"response"],
 [/^(?:추진 전략|전략|실행|조치|strategy\b|action\b)/iu,"action"],
 [/^(?:조건|만약|if\b|provided that\b)/iu,"condition"],
 [/^(?:정의|이란|즉(?=[,，\s])|definition\b|in other words\b)/iu,"definition"],
];
const body=(b:Block)=>b.semantics?.graph?.units.map(u=>u.value).join(" ")??"";
function schemas(g:Group,i:number,plain:(s:string)=>string,entities:Map<string,DocumentEntity[]>) {
  const schemas:FieldSchema[]=[];
  for(const [block,b] of g.blocks.entries()){
    if(b.restricted||!b.node)continue;
    if(b.kind==="list"&&b.items.length>=2&&b.node.fields.length)
      schemas.push({block,fields:b.node.fields,rows:b.items.length});
    if(b.kind!=="table"||!b.head.length)continue;
    const fields=b.head.map(s=>normalize(plain(s)));
    if(fields.some(s=>!s)||new Set(fields).size!==fields.length)continue;
    const keys=fields.flatMap((s,j)=>idField.test(s)?[j]:[]);
    const key=keys.length===1?keys[0]:undefined;
    schemas.push({block,fields,rows:b.rows.length,key});
    if(key===undefined)continue;
    const context=g.name.match(/\b(?:19|20|21)\d{2}(?!\d)/gu)?.join(",")??"";
    for(const [row,r] of b.rows.entries()){
      const id=plain(r[key]??"").trim();
      if(!identifier.test(id)||/^\d{1,4}$/u.test(id))continue;
      const values=entities.get(id)??[];
      values.push({group:i,block,row,key:id,field:fields[key],context});
      entities.set(id,values);
    }
  }
  return schemas;
}
const effective=(p:Passage)=>!denial.test(p.value)&&
  (!p.guard||p.guard==="refutation"||p.guard==="withdrawn")&&
  !/(?:거부|기각|반려|요청|검토|제안|보류)|\b(?:rejected|refused|proposed|requested|request)\b/iu.test(p.value);

// A row key and its signed measurement must be whole mentions. A
// capitalized name run is a single entity, even if it contains spaces.
export function wholeMention(p:Passage,at:number,end:number,role:"key"|"quantity"|"field"|"reference"){
  const v=p.value,tail=v.slice(end);
  if(/[\p{L}\p{M}\p{N}_]/u.test(v[at-1]??""))return false;
  if(role==="quantity"){
    if(/[+\-−]\s*$/u.test(v.slice(0,at))||/\d[.,]$/u.test(v.slice(0,at)))return false;
    if(/[0-9]$/u.test(v.slice(at,end))&&/^[.,]\d/u.test(tail))return false;
  }
  if(role==="reference"&&/^[-.]\p{L}/u.test(tail))return false;
  if(/^[\p{L}\p{M}\p{N}_]/u.test(tail)){
    const suffix=p.terms.find(t=>t.start===end);
    const contracted=(suffix?.tag==="EP"||suffix?.tag==="EF")&&p.terms.some(t=>t.tag==="VCP"&&t.end===end);
    if(!suffix||!contracted&&!["JX","JKS","JKO","JKG","JKB","JC","VCP"].includes(suffix.tag))return false;
  }
  return true;
}
function mentions(p:Passage,literal:string,role:"key"|"quantity"|"field",measure?:string){
  if(!literal)return false;
  const v=p.value;
  for(let at=v.indexOf(literal);at>=0;at=v.indexOf(literal,at+1)){
    const end=at+literal.length,tail=v.slice(end);
    if(!wholeMention(p,at,end,role))continue;
    if(role==="key"){
      const named=(t:Passage["terms"][number])=>t.tag==="PROPN"||/^\p{Lu}/u.test(t.text);
      // A field that is explicitly checked in this same claim can
      // immediately follow its owner even in a title-case table key.
      const fieldAt=end+tail.length-tail.trimStart().length;
      const hasField=!!measure&&v.startsWith(measure,fieldAt)&&wholeMention(p,fieldAt,fieldAt+measure.length,"field");
      if(p.terms.some(t=>named(t)&&(!hasField&&t.start>end&&!v.slice(end,t.start).trim()||
        t.end<at&&!v.slice(t.end,at).trim())))continue;
      if(/^[-‐‑]\p{L}/u.test(tail))continue;
    }
    return true;
  }
  return false;
}

/** A correction without a numbered target may challenge a local reading.
 * It cannot assert a replacement. Only a grounded row with both its owner
 * and its original measurement is a candidate. A second possible target
 * blocks the link instead of letting proximity break the tie. */
function challenged(claims:Claim[],p:Passage){
  const hits:Claim[]=[];
  for(const claim of claims){
    const {fact}=claim;
    if(fact.kind!=="comparison"||fact.status!=="confirmed"||!fact.proof||!fact.observations)continue;
    if(fact.labels.length!==fact.proof.values.length)continue;
    const matched=fact.labels.flatMap((label,k)=>mentions(p,label,"key",fact.measure)?[k]:[]);
    if(matched.length===1&&mentions(p,fact.observations[matched[0]],"quantity"))hits.push(claim);
  }
  return hits;
}
// Index all claims before resolving links. Identifier or section collisions
// must not privilege whichever mention the first reader saw.
export function analyzeDocument(groups:Group[],plain:(s:string)=>string,feedback=false) {
  const sections=new Map<string,number[]>(),claims:Claim[][]=[];
  const entities=new Map<string,DocumentEntity[]>();
  const doc:DocumentSection[]=groups.map((g,i)=>{
    const number=/^\s*(?:제\s*|(?:section|chapter)\s+|§\s*)?(\d+(?:\.\d+)*)(?=[\s.)、:장절]|$)/iu.exec(g.name)?.[1];
    if(number)sections.set(number,[...(sections.get(number)??[]),i]);
    const section:DocumentSection={schemas:schemas(g,i,plain,entities),links:[],reading:[],dependencies:[]};
    claims[i]=[];
    for(const [block,b] of g.blocks.entries()){
      if(!b.node||b.restricted||b.semantics?.graph?.callout)continue;
      for(const fact of b.semantics?.relations??[]){
        if(fact.status!=="confirmed"||!fact.proof)continue;
        claims[i].push({group:i,block,fact,span:fact.proof.span});
      }
    }
    g.document=section;
    return section;
  });
  function link(i:number,block:number,j:number,other:number,kind:RelationKind,basis:DiscourseRelation["basis"]){
    if(i===j&&block===other)return;
    const status=basis==="ambiguous"||basis==="connective"?"suggested":"confirmed";
    const bind=(a:number,b:number,u:number,v:number,reverse:boolean)=>{
      const d=doc[a];
      if(d.links.some(l=>l.block===b&&l.target===u&&l.other===v&&l.kind===kind&&l.status===status))return;
      d.links.push({block:b,target:u,other:v,kind,status,basis,reverse});
      const target=groups[u];
      d.dependencies.push([kind,status,b,reverse,target.headingSource?.hash,target.blocks[v]?.node?.source.hash].join("/"));
    };
    bind(i,block,j,other,false);bind(j,other,i,block,true);
  }
  for(const hits of entities.values()){
    if(hits.length!==2)continue;
    const [a,b]=hits;
    if(a.group===b.group)continue;
    const compatible=a.field===b.field&&a.context===b.context;
    link(a.group,a.block,b.group,b.block,"identity",compatible?"id":"ambiguous");
  }
  for(const [i,g] of groups.entries()){
    for(const [j,b] of g.blocks.entries()){
      const graph=b.semantics?.graph;
      if(!graph||b.restricted||graph.callout||b.kind!=="flow"||graph.unavailable)continue;
      for(const p of graph.units){
        if(p.fenced||p.voice||p.task===false||p.value.includes("\uFFFC"))continue;
        const v=p.value;
        const refs=Array.from(v.matchAll(reference),m=>m[1]??m[2]??m[3]??m[4]);
        if(feedback&&!refs.length&&effective(p)&&correction.test(v)){
          const hits=challenged(claims[i].filter(c=>c.block<j),p);
          if(hits.length===1){
            const old=hits[0];
            const prior=g.blocks[old.block];
            link(i,j,i,old.block,withdraw.test(v)?"withdrawal":"correction","ambiguous");
            suggest(old.fact,"같은 주체와 원래 수치가 정정 문맥에 등장함");
            prior.superseded=!prior.semantics?.relations.some(r=>r.status==="confirmed");
            if(prior.superseded&&prior.node)prior.node.role="evidence";
          }
        }
        if(refs.length!==1||denial.test(v))continue;
        const targets=sections.get(refs[0]);
        if(targets?.length!==1||targets[0]===i)continue;
        const target=targets[0];
        const kind=withdraw.test(v)?"withdrawal":correction.test(v)?"correction":except.test(v)?"exception":"evidence";
        const suppress=kind==="correction"||kind==="withdrawal";
        const matches=claims[target].filter(({fact})=>{
          if(suppress&&fact.measure&&!mentions(p,fact.measure,"field"))return false;
          return fact.labels.some((label,n)=>mentions(p,label,"key",fact.measure)&&(!suppress||!fact.observations?.length||
            (!!fact.observations[n]&&mentions(p,fact.observations[n],"quantity"))));
        });
        if(matches.length!==1){
          // Do not manufacture an anchor for a section-only reference.
          continue;
        }
        const old=matches[0];
        const fact=old.fact;
        const supported=!suppress||effective(p);
        link(i,j,target,old.block,kind,supported?"reference":"ambiguous");
        if(suppress&&supported){
          reject(fact);
          fact.rule+=" · 명시적으로 정정하거나 철회한 원문";
          const earlier=groups[target].blocks[old.block];
          earlier.superseded=!earlier.semantics?.relations.some(r=>r.status==="confirmed");
          if(earlier.superseded&&earlier.node)earlier.node.role="evidence";
        }
      }
      const prev=g.blocks[j-1];
      if(!prev||prev.kind!=="flow"||!prev.semantics?.graph||prev.restricted||prev.semantics.graph.callout)continue;
      const kind=operators.find(([rule])=>rule.test(body(b)))?.[1];
      if(kind&&!graph.units.some(p=>p.voice||p.fenced)){
        prev.readWithNext=kind==="contrast"||kind==="condition"?3:2;
        doc[i].reading.push({first:j-1,last:j,purpose:kind,weight:prev.readWithNext});
        if(!doc[i].links.some(x=>x.block===j&&x.target!==i))link(i,j,i,j-1,kind,"connective");
      }
    }
    for(const s of doc[i].schemas)doc[i].reading.push({first:s.block,last:s.block,purpose:"record",weight:1});
  }
  return doc;
}
