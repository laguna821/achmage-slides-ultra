import {witness, type SourceRef as Ref} from "../../src/v6/binding/model";
import type {Lexeme} from "../../src/v4/language";

type Role="topic"|"subject"|"object"|"agent"|"oblique"|"nominal"|"predicate"|"modifier";
export type Node=Ref & {envelope?:Ref;role:Role;mark:string;head:number};
export type SyntaxForest={nodes:Node[];actor?:Node;patient?:Node;predicate?:Node;topic?:Node;voice:"passive"|"active"|"unknown";limited:boolean};
const cases=new Map<string,Role>([["JKS","subject"],["JKO","object"],["JKB","oblique"],["JX","topic"],["JKG","modifier"],["JC","nominal"]]);
const verbs=new Set(["VV","VA","XSV","VCP","VCN","XSA"]);
const nouns=new Set(["NNG","NNP","NP","NNB","SL","SH","NR","XR","NOUN","ADJ","PROPN","PRON","SN","NUM"]);
const delim=new Set(["PUNCT","SCONJ","SP","SF","EF","EC","ETM","SYM"]);
const auxiliaries=new Set(["am","is","are","was","were","be","been","being","get","got"]);
const unique=(nodes:Node[])=>nodes.length===1?nodes[0]:undefined;
const surface=(w:Lexeme)=>w.text.toLowerCase();
export function syntax(raw:string,words:Lexeme[],owner=0):SyntaxForest{
  const edges=new Map<string,Node>(),w=words;
  let limited=false;
  // Edges are keyed by source and role. An alternative derivation of
  // the same edge is not an independent vote.
  function push(i:number,j:number,role:Role,mark="",head=j-1){
    const outer=i;
    while(j>i+1&&w[i].tag==="DET")i++;
    if(j<=i)return;
    const r=witness(raw,owner,w[i].start,w[j-1].end);
    if(!r.text)return;
    const key=[role,r.start,r.end,mark].join("/");
    const envelope=outer===i?undefined:witness(raw,owner,w[outer].start,r.end);
    edges.set(key,{...r,role,mark,head,envelope});
  }
  // The unit of case is the phrase immediately to the left, not the
  // complete prefix. Preserve stacked topic and case as separate edges.
  for(let i=0;i<w.length;i++){
    const t=w[i],k=cases.get(t.tag);
    if(k){
      let j=i;while(j>0&&cases.has(w[j-1].tag))j--;
      let a=j;while(a>0&&nouns.has(w[a-1].tag))a--;
      push(a,j,k,t.text);
    }
    if(verbs.has(t.tag)){
      const stem=t.tag.startsWith("X")&&i>0&&nouns.has(w[i-1].tag)?i-1:i;
      if(!w[i+1]||w[i+1].tag!=="ETM")push(stem,i+1,"predicate",t.tag,i);
    }
  }
  // English heads can also occur inside Korean phrases. Attach a case
  // to the whole phrase before considering it as an unmarked argument.
  let start=0,mark="",finite=false,det=false,aux=false;
  const finish=(end:number)=>{
    if(start<end){
      if(mark)push(start,end,mark==="by"?"agent":"oblique",mark);
      else if(!cases.has(w[end]?.tag))push(start,end,finite?"object":"subject");
      push(start,end,"nominal",mark);
    }
    start=end;det=false;mark="";
  };
  for(let i=0;i<w.length;i++){
    const t=w[i];
    if(t.language==="ko"||cases.has(t.tag)||verbs.has(t.tag)||delim.has(t.tag)){
      finish(i);start=i+1;aux=false;continue;
    }
    if(t.tag==="ADP"||t.tag==="CCONJ"){
      const keep=mark;finish(i);
      mark=t.tag==="ADP"?surface(t):keep;
      start=i+1;continue;
    }
    if(t.tag==="AUX"||t.tag==="VERB"&&(!det||aux||i===start||nouns.has(w[i-1]?.tag)&&w[i-1]?.tag!=="ADJ")){
      finish(i);finite=true;
      if(t.tag==="AUX")aux=auxiliaries.has(surface(t));
      else {push(i,i+1,"predicate",aux&&!surface(t).endsWith("ing")?"participle":"verb");aux=false}
      start=i+1;continue;
    }
    if((t.tag==="DET"||t.tag==="PRON")&&start<i)finish(i);
    if(t.tag==="DET")det=true;
    if(t.tag==="ADV"&&!mark&&!det){finish(i);start=i+1}
  }
  finish(w.length);
  const nodes=[...edges.values()].sort((a,b)=>a.start-b.start||a.end-b.end||(a.role<b.role?-1:a.role>b.role?1:0));
  const inRole=(k:Role)=>nodes.filter(n=>n.role===k);
  const pred=unique(inRole("predicate")),topic=unique(inRole("topic"));
  const passive=pred?.mark==="participle";
  const subj=unique(inRole("subject")),obj=unique(inRole("object"));
  // A topic by itself does not name an agent. A second overt case
  // licenses a distinct topical argument in this small partial grammar.
  const actor=passive?unique(inRole("agent")):subj??(obj&&topic?.start!==obj.start?topic:undefined);
  const patient=passive?subj:obj??(subj&&topic?.start!==subj.start?topic:undefined);
  limited=nodes.length>4096;
  return {nodes,actor:pred&&!limited?actor:undefined,patient:pred&&!limited?patient:undefined,
    predicate:pred,topic,voice:!pred?"unknown":passive?"passive":"active",limited};
}
