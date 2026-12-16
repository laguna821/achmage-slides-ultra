import type { Passage } from "../v4/binding";
import type { RelationEvidence } from "../v4/evidence";
import { bindSteps, contrastRows } from "./arguments";
import { validLabel } from "../v2/atlas";
import { original, type SourceSpan } from "./spans";

/** A clause is a cut in the projected stream plus its roles, not formatted
 * text. Ranges kept in a frame are offsets in the original document. */
export interface Argument extends SourceSpan {
  role:"subject"|"action"|"object"|"predicate"|"quantity"|"condition"|"time";
  text:string;
}
export interface ClauseFrame extends SourceSpan {
  args:Argument[];
  operator:"initial"|"next"|"terminal"|"coordinate"|"temporal"|"contrast"|"plain";
  guarded:boolean;
}
export interface Observation {
  fact:RelationEvidence;
  basis:"action"|"parallel"|"enumeration"|"legacy"|"field"|"table";
}
type Segment={lo:number;hi:number;operator:ClauseFrame["operator"]};
const markers=/(?:^|[\s,，])(?:and\s+)?(first(?:ly)?|next|then|finally|lastly|afterwards|second(?:ly)?|third(?:ly)?|먼저|우선|처음에는|이어서|그\s*다음(?:에|으로)?|다음(?:으로|에는)?|마지막(?:으로)?|끝으로|이후)(?=[\s,，:：]|$)[,，:：]?\s*/giu;
const initial=/^(?:first(?:ly)?|먼저|우선|처음에는)$/iu;
const terminal=/^(?:finally|lastly|마지막(?:으로)?|끝으로)$/iu;
const contrast=/\b(?:compared\s+(?:to|with)|versus|vs\.?|against|whereas|while|as opposed to)\s+/giu;
const clauseEnd=/[\s,，.;。:：!]+$/u;
const participle=/^(?:뒤|후|다음)$/u;
function split(p:Passage):Segment[] {
  const s=p.value,cuts=new Map<number,{end:number;op:Segment["operator"]}>();
  for(const m of s.matchAll(markers)){
    const op=initial.test(m[1])?"initial":terminal.test(m[1])?"terminal":"next";
    const at=m.index+m[0].indexOf(m[1]);
    const marker=p.terms.find(t=>t.start===at);
    if(at>0&&!/[,，]/u.test(m[0])&&((marker?.tag==="ADJ"&&op!=="initial")||m[1]==="다음"))continue;
    cuts.set(m.index,{end:m.index+m[0].length,op});
  }
  for(const m of s.matchAll(contrast))cuts.set(m.index,{end:m.index+m[0].length,op:"contrast"});
  // A conjunctive verbal ending is not a comma inside a list of objects.
  // Only an overt ordering cue can license turning coordination into steps.
  for(const [i,t] of p.terms.entries()){
    const before=p.terms[i-1];
    if(t.tag==="EC"&&t.lemma==="고"&&before&&/^(VV|XSV|EP|VX)$/.test(before.tag)){
      if(cuts.size&&!cuts.has(t.end))cuts.set(t.end,{end:t.end,op:"coordinate"});
    }
    if(!cuts.has(t.end)&&participle.test(t.text)&&before?.tag==="ETM"&&/^(NNG|NNB)$/.test(t.tag))
      cuts.set(t.end,{end:t.end,op:"temporal"});
  }
  const parts:Segment[]=[];
  let cursor=0,op:Segment["operator"]="plain";
  function add(end:number){
    const seg=s.slice(cursor,end).replace(clauseEnd,"");
    const lo=cursor+seg.length-seg.trimStart().length;
    if(lo<cursor+seg.length)parts.push({lo,hi:cursor+seg.length,operator:op});
  }
  for(const [at,v] of [...cuts].sort(([a],[b])=>a-b)){
    if(at<cursor)continue;
    add(at);cursor=v.end;op=v.op;
  }
  add(s.length);
  return parts;
}
function clause(p:Passage,offset:number,{lo,hi,operator}:Segment):ClauseFrame {
  const words=p.terms.filter(t=>t.start>=lo&&t.end<=hi);
  const start=p.roots[lo]+offset,end=p.roots[hi-1]+offset+1;
  const args:Argument[]=[];
  const add=(role:Argument["role"],from:number,to:number)=>{
    const part=p.value.slice(from,to);
    const text=part.trim();
    if(!text)return;
    const at=from+part.length-part.trimStart().length;
    const range=original(p,at,at+text.length,offset);
    if(range)args.push({...range,text,role});
  };
  const guard=!!p.guard||p.fenced||p.task===false||!!p.voice;
  const ko=words.some(t=>/^(?:JKS|JX|JKO|XSV|VV|EF|ETM)$/.test(t.tag));
  const predicate=ko?words.filter(t=>/^(?:XSV|VV|VCP|VA)$/.test(t.tag)).at(-1):
    words.find(t=>t.tag==="VERB")??words.find(t=>t.tag==="AUX");
  const subj=ko?words.find(t=>t.tag==="JKS"||t.tag==="JX"):undefined;
  const first=words[0];
  let action=lo;
  if(subj&&subj.start>lo&&(!predicate||subj.start<predicate.start)){
    add("subject",lo,subj.start);action=subj.end;
  }else if(!ko&&first&&first.tag==="PRON"&&words.length>1){
    add("subject",lo,first.end);action=first.end;
  }else if(!ko&&predicate&&predicate.start>lo&&words.some(t=>t.end<=predicate.start&&/^(NOUN|PROPN)$/.test(t.tag))){
    add("subject",lo,predicate.start);action=predicate.start;
  }
  if(predicate)add("predicate",predicate.start,predicate.end);
  const object=words.find(w=>w.tag==="JKO");
  if(object)add("object",action,object.start);
  else if(predicate&&!ko&&predicate.end<hi)add("object",predicate.end,hi);
  // Derivational 하 joins a nominal predicate. The preceding noun (and
  // its required objects) is the literal action, without the connective.
  const stop=ko&&predicate&&predicate.tag==="XSV"&&predicate.start>action?predicate.start:
    ko&&predicate?.tag==="VV"&&predicate.end<hi?predicate.end:hi;
  if(stop>action)add("action",action,stop);
  for(const w of words)if(/^(?:NUM|SN)$/.test(w.tag))add("quantity",w.start,w.end);
  if(p.guard)add("condition",lo,hi);
  return {start,end,args,operator,guarded:!!guard};
}
export function framePassage(p:Passage,offset:number) {
  if(p.fenced||!p.roots.length||p.value.length>2048)return [];
  return split(p).map(part=>clause(p,offset,part));
}
const punctuation=/\s*(?:[,，、·]|\band\b|\bthen\b|[와과](?=\s))\s*/iu;
function enumeration(p:Passage):Observation|undefined {
  const s=p.value.replace(clauseEnd,"");
  const tail=/[,，]?\s+(?:in (?:that|this) order|in sequence|순(?:서)?(?:로|대로|이다|입니다)(?:\s+\S+)?)$/iu.exec(s);
  const head=/^.{0,40}?(?:\b(?:stages|steps|sequence|order|procedure|process)\b(?:\s+(?:is|are|was|were))?|(?:절차|순서|단계|과정|공정|일정)[은는])\s*[:：]?\s+/iu.exec(s);
  if(!tail||!head)return;
  const labels=s.slice(head[0].length,tail.index).split(punctuation).filter(Boolean);
  if(labels.length<2||labels.length>7||!labels.every(validLabel)||new Set(labels).size!==labels.length)return;
  return {basis:"enumeration",fact:{kind:"sequence",start:p.start,end:p.end,operandStart:p.roots[head[0].length],labels,status:"confirmed",rule:"명시한 열거 범위와 순서 한정어"}};
}
export function observe(p:Passage,frames:ClauseFrame[],source:string,prior:RelationEvidence[],offset:number){
  if(!frames.length||frames.some(f=>f.guarded)||p.voice||/[\uFFFC?？→⇒]/u.test(p.value))return [];
  const known=prior.some(f=>f.kind==="sequence"&&f.status==="confirmed");
  const pair=contrastRows(p,frames,offset,source);
  const steps=bindSteps(p,frames,source,offset,known);
  return [steps?{basis:"action" as const,fact:steps}:undefined,enumeration(p),pair?{basis:"parallel" as const,fact:pair}:undefined]
    .filter((x):x is Observation=>!!x);
}