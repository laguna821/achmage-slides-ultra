// The reviewed sampler retains the selected records in RAM. Never emit paths, hashes,
// source identifiers, document-level scores, exception messages or screen contents.
import {compile,launch,observe} from "./private-observe.mjs";
import {verify} from "./acceptance-private.mjs";
import {localLibrary} from "./private-sampling.mjs";
import {resolve} from "node:path";
const emit=o=>process.stdout.write(JSON.stringify(o)+"\n");
let stage="preflight";
function fatal(){emit({incomplete:true,stage});process.exit(1)}
process.on("unhandledRejection",fatal);process.on("uncaughtException",fatal);
const fields="decks pages origins lost unmapped invalid protectedFailures networkRefs blockedStorage tables tableRows tableFailure codeBlocks codeWarnings imageErrors fallbackGaps overflowPages overlapPages missingFlow missingLists missingNumbers confirmed rejected supportErrors".split(" ");
async function run(){
 if(process.env.ASU_LOCAL_ONLY!=="1"||!process.env.ASU_LOCAL_VAULT||process.env.DEBUG||process.env.PWDEBUG)throw Error();
 const engine=await compile(resolve("src"));
 stage="offline-sentinel";
 const schema=await verify(engine);
 if(!fields.every(k=>schema.includes(k)))throw Error();
 stage="inventory";
 const library=localLibrary();
 const records=[...library.selected.dev,...library.selected.blind];
 if(records.length!==480){emit({incomplete:true,phase:"sampling",count:records.length});process.exitCode=1;return}
 const stats=Object.fromEntries(fields.map(k=>[k,0]));
 let host,errors=0;
 try{
  for(const [i,rec] of records.entries()){
   if(i%32===0){
    stage="local-renderer";
    if(host)await host.browser.close();
    host=await launch(engine);
    await host.page.evaluate(()=>{Object.assign(window.ASU.defaults,{semanticSelection:"combined",layoutEngine:"semantic",externalImages:false,cacheLayouts:false})});
   }
   stage="observe";
   try{
    const output=await host.page.evaluate(observe,{...library.input(rec),theme:"signature",density:"dense"});
    if(!fields.every(k=>Number.isSafeInteger(output[k])&&output[k]>=0))throw Error();
    for(const k of fields)stats[k]+=output[k];
   }catch{errors++}
   if(host.errors.length||host.requests.length||stats.networkRefs||stats.blockedStorage){stage="privacy-boundary";throw Error()}
   if((i+1)%60===0)emit({completed:i+1,errors,pages:stats.pages});
  }
 }finally{if(host)await host.browser.close()}
 const pass=!errors&&stats.decks===480&&!["lost","protectedFailures","overflowPages","overlapPages","tableFailure","missingNumbers","networkRefs","blockedStorage"].some(k=>stats[k]);
 emit({mode:"combined",selection:"180+300 current local sample",pass,errors,stats});
 if(!pass)process.exitCode=1;
}
run().catch(fatal);
