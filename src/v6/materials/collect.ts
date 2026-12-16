import {textRange,witness} from "../binding/model";
import { align } from "../../v4/binding";
import { measures } from "./measure";
import { protectedScope } from "../../v4/evidence";
import type { Lexeme } from "../../v4/language";
import { framePassage } from "../clauses";
import { add, issue, type Owner, type Window, type Atom, type MaterialReport } from "./model";
import { owners } from "./source";
import { code, structured } from "./data";

type Tagger = (texts:string[])=>Promise<Lexeme[][]>;
interface Task extends Window { owner: Owner }

function languageTasks(all:Owner[]){
  const tasks:Task[]=[];
  const sentence=new Intl.Segmenter("ko",{granularity:"sentence"});
  for(const owner of all){
    if(owner.block.kind==="table")continue;
    for(const w of owner.windows){
      if(!/[\p{L}]/u.test(w.value))continue;
      for(const {segment,index} of sentence.segment(w.value)){
        let at=0;
        while(at<segment.length){
          let end=Math.min(segment.length,at+1024);
          if(end<segment.length){
            const space=segment.lastIndexOf(" ",end-1);
            if(space>=at+256)end=space+1;
            if(/[\uD800-\uDBFF]/u.test(segment[end-1]))end--;
            issue(owner.block,"limit");
          }
          const start=w.start+index+at;
          const value=segment.slice(at,end);
          if(value.trim())tasks.push({owner,start,end:start+value.length,value,interrupted:segment.length>1024});
          at=end;
        }
      }
    }
  }
  return tasks;
}
function roles(raw:string,w:Task,lex:Lexeme[],retain:boolean){
  const {owner:o,value,start}=w,b=o.block;
  if(retain)(b.passages??=[]).push({value,start,end:w.end,interrupted:w.interrupted,
    words:lex.filter(t=>t.start>=0&&t.end<=value.length&&t.end>t.start)
      .map(t=>({...t,start:t.start+start,end:t.end+start}))});
  const guard=protectedScope(value);
  if(guard)issue(b,"guarded");
  const terms=align(lex.filter(t=>t.start>=0&&t.end<=value.length&&t.end>t.start));
  for(const [i,t] of terms.entries()){
    if(!["NNG","NNP","PROPN","NOUN","NNB"].includes(t.tag))continue;
    const term=add(raw,b,"term","language",start+t.start,start+t.end);
    const previous=terms[i-1];
    if(previous&&["NUM","SN"].includes(previous.tag)&&previous.end<=t.start&&
      !value.slice(previous.end,t.start).trim()&&["NNG","NNB","NOUN"].includes(t.tag))
      o.counted.set(start+previous.start,{end:start+previous.end,term});
  }
  const frames=framePassage({start:0,end:value.length,value,block:b.line,
    terms,roots:Array.from({length:value.length},(_,i)=>i),guard,clauses:[]},start);
  const steps:Atom[]=[];
  for(const frame of frames){
    if(!frame.args.some(a=>a.role==="predicate"))continue;
    for(const a of frame.args){
      if(a.role==="quantity")continue;
      const atom=add(raw,b,a.role,"language",a.start,a.end);
      if(a.role==="action"&&["initial","next","terminal","temporal"].includes(frame.operator))
        steps.push(atom);
    }
  }
  if(steps.length>=2)o.groups.push({kind:"sequence",basis:"ordered-actions",atoms:steps});
}

// Map direct speech to local scopes as well as Markdown's container scopes.
// A quoted value cannot join a narrator's amount, or another speaker's quote.
function voices(o:Owner){
  const closing=new Map([["“","”"],["‘","’"],["「","」"],["『","』"],["«","»"],['"','"']]);
  const open:{end:string;offset:number}[]=[],ranges:{start:number;end:number}[]=[];
  for(const w of o.windows){
    for(let j=0;j<w.value.length;j++){
      const c=w.value[j],at=w.start+j;
      if(open.length&&c===open.at(-1)?.end){
        ranges.push({start:open.pop()!.offset,end:at});continue;
      }
      const end=closing.get(c);
      if(end)open.push({end,offset:at+1});
    }
  }
  for(const x of open){ranges.push({start:x.offset,end:o.block.end});issue(o.block,"guarded");}
  return (a:Atom)=>ranges.find(x=>x.start<=a.start&&x.end>=a.end)?.start;
}
function finish(o:Owner){
  const b=o.block;
  const voice=voices(o);
  if(b.scope!=="body")issue(b,"protected");
  if(b.kind!=="table"){
    // These streams are independent until this join. A literal noun spanning
    // the whole surface form conflicts with splitting it into number + unit.
    const nouns=new Set(b.atoms.filter(a=>a.kind==="term").map(a=>a.start+"/"+a.end));
    const groups=new Map<string,Atom[]>();
    for(const a of b.atoms){
      if(a.kind==="amount"&&!/^\d/u.test(a.text)&&nouns.has(a.start+"/"+a.end)){
        a.kind="ambiguous";issue(b,"conflict");continue;
      }
      if(a.kind!=="amount"&&a.kind!=="time"&&a.kind!=="number")continue;
      const binding=o.counted.get(a.start);
      if(a.kind==="number"&&(!binding||binding.end!==a.end))continue;
      const key=[a.kind,a.unit??binding?.term.text.normalize("NFC").toLowerCase(),voice(a)].join("/");
      const list=groups.get(key)??[];
      list.push(a);groups.set(key,list);
    }
    for(const atoms of groups.values()){
      const counted=atoms[0].kind==="number";
      if(atoms.length<2){if(!counted)issue(b,"unpaired");continue;}
      if(counted){
        o.groups.push({kind:"comparison",basis:"shared-term",atoms,context:atoms.map(x=>o.counted.get(x.start)!.term)});
        issue(b,"unattributed");
        continue;
      }
      const time=atoms[0].kind==="time";
      o.groups.push({kind:time?"timeline":"comparison",basis:time?"calendar":"shared-unit",atoms});
      if(!time)issue(b,"unattributed");
    }
  }
  if(o.windows.length&&["paragraph","list","image"].includes(b.kind)&&!b.atoms.some(a=>a.kind==="predicate"))
    issue(b,"no-roles");
  if(o.windows.length&&!b.atoms.length)issue(b,"unread");
  const order=(x:string,y:string)=>x<y?-1:x>y?1:0;
  b.atoms.sort((a,c)=>a.start-c.start||a.end-c.end||order(a.kind,c.kind)||order(a.via,c.via));
  const index=new Map(b.atoms.map((a,i)=>[a,i]));
  for(const g of o.groups){
    const speakers=new Set(g.atoms.map(voice));
    if(speakers.size>1){issue(b,"guarded");continue;}
    const quoted=speakers.values().next().value!==undefined;
    const held=g.basis==="shared-term"||g.kind==="chart"||b.scope==="callout"||b.scope==="task"||b.kind==="data"||
      b.issues.some(i=>["guarded","limit","incomplete","projection","language-unavailable"].includes(i));
    const policy=held?"suggest":quoted||b.scope==="quote"?"quote":"body";
    const evidence=g.atoms.map(a=>index.get(a)!);
    const context=g.context?.map(a=>index.get(a)!);
    b.candidates.push({kind:g.kind,basis:g.basis,evidence,context,policy});
  }
  b.candidates.sort((a,c)=>a.evidence[0]-c.evidence[0]||order(a.kind,c.kind));
  b.issues.sort();
  return b;
}

/** The language worker consumes only eligible text. The independent readers do
 * not wait on it or use its predictions. One barrier joins by owner + span. */
export async function collect(raw:string,tag:Tagger,retain=false):Promise<MaterialReport>{
  const all=owners(raw), tasks=languageTasks(all);
  async function read(){
    for(let i=0;i<tasks.length;i+=64){
      const batch=tasks.slice(i,i+64);
      const answers=await tag(batch.map(t=>t.value)).catch(()=>[]);
      for(const [j,w] of batch.entries()){
        if(!answers[j]){
          issue(w.owner.block,"language-unavailable");
          if(retain)(w.owner.block.passages??=[]).push({value:w.value,start:w.start,end:w.end,words:[],interrupted:true});
        }
        else roles(raw,w,answers[j],retain);
      }
    }
  }
  // Caption words are optional evidence, never new passage facts.
  // Keep the normal language queue and offset space intact.
  async function captions(){
    const headers=all.flatMap(({block},owner)=>{
      if(!retain||block.kind!=="table"||block.scope!=="body"||
         !block.atoms.some(t=>t.kind==="header"&&t.column===2))return [];
      const header=block.atoms.find(t=>t.kind==="header"&&t.column===0);
      const origin=header&&textRange(raw,witness(raw,owner,header.start,header.end));
      return origin&&origin.text.length<=128&&/\s/u.test(origin.text)?[{block,origin}]:[];
    });
    for(let i=0;i<headers.length;i+=64){
      const batch=headers.slice(i,i+64);
      const reply=await tag(batch.map(t=>t.origin.text)).catch(()=>[]);
      if(reply.length!==batch.length)continue;
      for(const [j,{block,origin}] of batch.entries()){
        const {start,end,text:value}=origin;
        if(!Array.isArray(reply[j]))continue;
        block.caption={value,start,end,words:reply[j].map(t=>({...t,start:t.start+start,end:t.end+start}))};
      }
    }
  }
  const pending=Promise.all([read(),captions()]);
  for(const o of all){
    code(raw,o);
    structured(raw,o);
    for(const w of o.windows)measures(raw,o.block,w);
  }
  await pending;
  return {blocks:all.map(finish)};
}
