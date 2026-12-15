import type { MaterialReport } from "../materials/model";
import type { Dependency } from "./contracts";

type Lang="ko"|"en";
type Bundle={code:string;data:Record<Lang|"wasm",string>;sha:Record<Lang|"wasm",string>};
type Input={start:number;text:string;lang:Lang};
type Result={arcs:Dependency[];unaligned:number;heap:number;reason?:string;status:"ok"|"empty"|"unavailable"};
type Response={results:string[];error?:string;heap:number};
const empty=(status:Result["status"]):Result=>({arcs:[],unaligned:0,heap:0,status});
const bundled=():Bundle|undefined=>undefined;

// TokenRange counts scalars, not UTF-16. Reject the entire affected input
// on a gap, surface mismatch, unmatched head, or tokenizer normalization.
export function align(input:Input,conllu:string){
  const offsets=[0];
  for(const ch of input.text)offsets.push(offsets.at(-1)!+ch.length);
  let cursor=0;
  const arcs:Dependency[]=[];
  for(const sentence of conllu.trim().split(/\r?\n\r?\n/u)){
    const nodes=new Map<string,{start:number;end:number;head:string;tag:string;rel:string}>();
    for(const s of sentence.split(/\r?\n/u)){
      if(!s||s.startsWith("#"))continue;
      const c=s.split("\t");
      const range=c[9]?.split("|").find(x=>x.startsWith("TokenRange="));
      if(!range||!Number.isInteger(+c[0])||nodes.has(c[0]))return;
      const [a,b]=range.slice(11).split(":").map(x=>offsets[+x]);
      if(!(a>=cursor&&b>a)||input.text.slice(cursor,a).trim()||input.text.slice(a,b)!==c[1])return;
      cursor=b;
      nodes.set(c[0],{start:a+input.start,end:b+input.start,head:c[6],tag:c[3],rel:c[7]});
    }
    for(const n of nodes.values()){
      if(n.head==="0")continue;
      const h=nodes.get(n.head);if(!h)return;
      arcs.push({start:n.start,end:n.end,rel:n.rel,tag:n.tag,headStart:h.start,headEnd:h.end});
    }
  }
  if(!input.text.slice(cursor).trim())return arcs;
}
async function bytes(pack:Bundle,k:Lang|"wasm"){
  const text=atob(pack.data[k]),data=new Uint8Array(text.length);
  for(let i=0;i<text.length;i++)data[i]=text.charCodeAt(i);
  const hash=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),x=>x.toString(16).padStart(2,"0")).join("");
  if(hash!==pack.sha[k])throw Error("model integrity");
  return data.buffer;
}

export function syntaxClient(provider:()=>Bundle|undefined=bundled){
  let worker:Worker|undefined, timer:number|undefined, cancel:(()=>void)|undefined;
  const loaded=new Set<Lang>();
  let queue=Promise.resolve();
  let generation=0;
  function reset(){
    window.clearTimeout(timer);loaded.clear();worker?.terminate();worker=undefined;
    const stop=cancel;cancel=undefined;stop?.();
  }
  async function run(input:Input[],signal?:AbortSignal):Promise<Result>{
    signal?.throwIfAborted();
    if(!input.length)return empty("empty");
    const abort=()=>reset();
    signal?.addEventListener("abort",abort,{once:true});
    try{
      window.clearTimeout(timer);
      const pack=provider();if(!pack){reset();return empty("unavailable")}
      if(!worker){
        const url=URL.createObjectURL(new Blob([pack.code],{type:"text/javascript"}));
        try{worker=new Worker(url)}finally{URL.revokeObjectURL(url)}
      }
      const target=worker;
      const models:Partial<Record<Lang,ArrayBuffer>>={};
      for(const lang of new Set(input.map(x=>x.lang)))if(!loaded.has(lang))models[lang]=await bytes(pack,lang);
      const wasm=Object.keys(models).length?await bytes(pack,"wasm"):undefined;
      signal?.throwIfAborted();
      if(target!==worker)return empty("unavailable");
      const response=await new Promise<Response>((resolve,reject)=>{
        const fail=()=>reject(Error("Offline parser unavailable"));
        cancel=fail;
        timer=window.setTimeout(fail,60000);
        target.onerror=target.onmessageerror=fail;
        target.onmessage=(e:MessageEvent<Response>)=>e.data.error?reject(Error(e.data.error)):resolve(e.data);
        target.postMessage({input,models,wasm},[...Object.values(models),...(wasm?[wasm]:[])]);
      });
      cancel=undefined;window.clearTimeout(timer);signal?.throwIfAborted();
      if(response.results.length!==input.length)throw Error("Partial parse");
      for(const i of input)loaded.add(i.lang);
      const out=empty("ok");out.heap=response.heap;
      for(const [j,r] of response.results.entries()){
        const links=align(input[j],r);
        if(links)out.arcs.push(...links);else out.unaligned++;
      }
      timer=window.setTimeout(reset,45000);
      return out;
    } catch(cause){reset();signal?.throwIfAborted();return {...empty("unavailable"),reason:cause instanceof Error?cause.message.slice(0,100):"unknown"}}
    finally{signal?.removeEventListener("abort",abort)}
  }
  return {close(){generation++;reset()},parse(doc:MaterialReport,signal?:AbortSignal){
    const input:Input[]=[];
    for(const b of doc.blocks)for(const p of b.passages??[]){
      if(!p.interrupted&&p.value.length<=1024&&b.atoms.some(a=>["number","amount"].includes(a.kind)&&a.start>=p.start&&a.end<=p.end)){
        const ko=p.words.filter(t=>t.language==="ko").length;
        input.push({start:p.start,text:p.value,lang:ko>p.words.filter(t=>t.language==="en").length?"ko":"en"});
      }
    }
    const gen=generation;
    const work=queue.then(()=>gen===generation?run(input,signal):empty("unavailable"));
    queue=work.then(()=>{},()=>{});
    return work;
  }};
}
export const dependencies=syntaxClient();
