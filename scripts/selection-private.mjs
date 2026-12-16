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
const fields="decks pages origins lost unmapped invalid protectedFailures networkRefs blockedStorage tables tableRows tableFailure codeBlocks codeWarnings imageErrors fallbackGaps overflowPages overlapPages missingFlow missingLists missingNumbers confirmed rejected supportErrors ms pairs thinPairs pairContinuations thinPages repeatedGrammar reviewPass reviewUnknown reviewViolation reviewProtected reviewConflict reviewMissing reviewOwnership reviewCondition reviewHierarchy reviewChart reviewUnknownTask reviewUnknownMain".split(" ");
async function run(){
 if(process.env.ASU_LOCAL_ONLY!=="1"||!process.env.ASU_LOCAL_VAULT||process.env.DEBUG||process.env.PWDEBUG)throw Error();
 const sources=process.env.ASU_BASELINES?JSON.parse(process.env.ASU_BASELINES):[];
 if(sources.length&&![2,3].includes(sources.length))throw Error();
 const editions=[...sources.map((root,i)=>({version:["5.1.0","P-056","P-057"][i],src:resolve(root,"src")})),{version:"P-058",src:resolve("src")}];
 const library=localLibrary();
 const records=[...library.selected.dev,...library.selected.blind];
 if(records.length!==480){emit({incomplete:true,phase:"sampling",count:records.length});process.exitCode=1;return}
 const before=[];
 for(const {version,src} of editions){
 const engine=await compile(src);
 stage="offline-sentinel";
 const schema=await verify(engine);
 if(!fields.every(k=>schema.includes(k)))throw Error();
 const observations=[];
 const deltas=before.map(b=>({version:b.version,paired:0,morePages:0,fewerPages:0,samePages:0,moreThin:0,moreRepeated:0,fewerPairs:0,newLoss:0}));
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
    observations[i]=output;
    for(const [j,b] of before.entries()){
      const prior=b.observations[i];if(!prior)continue;
      const d=deltas[j];d.paired++;
      d[output.pages===prior.pages?"samePages":output.pages>prior.pages?"morePages":"fewerPages"]++;
      d.moreThin+=Number(output.thinPages>prior.thinPages);
      d.moreRepeated+=Number(output.repeatedGrammar>prior.repeatedGrammar);
      d.fewerPairs+=Number(output.pairs<prior.pairs);
      d.newLoss+=Number(["lost","protectedFailures","missingNumbers","tableFailure"].some(k=>output[k]>prior[k]));
    }
   }catch{errors++}
   if(host.errors.length||host.requests.length||stats.networkRefs||stats.blockedStorage){stage="privacy-boundary";throw Error()}
   if((i+1)%60===0)emit({version,completed:i+1,errors,pages:stats.pages});
  }
 }finally{if(host)await host.browser.close()}
 const pass=!errors&&stats.decks===480&&!["lost","protectedFailures","overflowPages","overlapPages","tableFailure","missingNumbers","networkRefs","blockedStorage"].some(k=>stats[k]);
 const reviews=stats.reviewPass+stats.reviewProtected+stats.reviewUnknown+stats.reviewViolation;
 const complete=pass&&(version!=="P-058"||reviews===stats.pages&&!stats.reviewViolation);
 emit({version,engineSha:engine.bundleSha,stylesSha:engine.stylesSha,mode:"combined",selection:"180+300 current local sample",integrity:pass,complete,errors,stats,deltas});
 before.push({version,observations});
 if(!complete)process.exitCode=1;
 }
}
run().catch(fatal);
