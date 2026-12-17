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
const fields="decks pages origins lost unmapped invalid protectedFailures networkRefs blockedStorage tables tableRows tableFailure codeBlocks codeWarnings imageErrors missingImages fallbackGaps overflowPages overlapPages missingFlow missingLists missingNumbers confirmed rejected supportErrors ms pairs thinPairs pairContinuations thinPages repeatedGrammar reviewPass reviewUnknown reviewViolation reviewProtected reviewConflict reviewMissing reviewOwnership reviewCondition reviewHierarchy reviewChart reviewUnknownTask reviewUnknownMain thinBody bodyPages generated shortlist probes rechecked carry maxStates maxProbes maxRetained nativeTrials resumes unmeasured budgetOverruns".split(" ");
// A conservative, symmetric witness. Compare only complete, non-overlapping
// body partitions covering exactly the same interval. The other build must
// have committed and passed that interval with a visible answer. A distinct
// decision, an ambiguous slice or a fragment cannot be counted as avoidable.
function pairedWindows(left,right,d){
 const portions=list=>{
   const groups=new Map();
   for(const [g,a,b,pass,safe,...cuts] of list){
     if(a>=b)continue;
     if(!groups.has(g))groups.set(g,[]);
     groups.get(g).push({a,b,pass,safe,cuts});
   }
   return groups;
 };
 const l=portions(left),r=portions(right);
 for(const group of new Set([...l.keys(),...r.keys()])){
   const before=l.get(group)??[],after=r.get(group)??[];
   if(!before.length||!after.length)continue;
   const clean=xs=>xs.every((x,i)=>!i||x.a>=xs[i-1].b);
   if(!clean(before)||!clean(after))continue;
   const bounds=new Set(before.map(x=>x.a));
   for(const first of after){
     if(!bounds.has(first.a))continue;
     const x=before.find(v=>v.a===first.a);
     if(!x.pass&&!first.pass)continue;
     const end=Math.max(x.b,first.b);
     const cover=xs=>xs.filter(v=>v.a>=x.a&&v.b<=end);
     const a=cover(before),b=cover(after);
     const exact=xs=>xs[0]?.a===x.a&&xs.at(-1)?.b===end&&xs.every((v,i)=>!i||xs[i-1].b===v.a);
     if(!exact(a)||!exact(b)||[...a,...b].some(v=>!v.safe))continue;
     if([...a,...b].some(v=>v.cuts.some(at=>at>x.a&&at<end))){
       d.independentCutsBefore+=a.filter(v=>v.a>x.a&&v.cuts.includes(v.a)).length;
       d.independentCutsAfter+=b.filter(v=>v.a>x.a&&v.cuts.includes(v.a)).length;
       continue;
     }
     if((a.length===1&&x.pass)||(b.length===1&&first.pass)){
       d.commonWindows++;
       d.eligibleCutsBefore+=a.length-1; d.eligibleCutsAfter+=b.length-1;
     }
   }
 }
}
async function run(){
 if(process.env.ASU_LOCAL_ONLY!=="1"||!process.env.ASU_LOCAL_VAULT||process.env.DEBUG||process.env.PWDEBUG)throw Error();
 const sources=process.env.ASU_BASELINES?JSON.parse(process.env.ASU_BASELINES):[];
 if(sources.length&&![1,2,3,4].includes(sources.length))throw Error();
 const currentOnly=process.argv.includes("--verify521");
 const patch=currentOnly||process.argv.includes("--release521");
 const release=patch||process.argv.includes("--release52");
 const editorial=release||process.argv.includes("--editorial");
 const reference=patch?"5.2.0":release?"P-060":"P-059";
 if(editorial&&sources.length!==(currentOnly?0:2))throw Error();
 const editions=currentOnly?[{version:"5.2.1",src:resolve("src")}]:editorial?[{version:"5.1.0",src:resolve(sources[0],"src")},{version:reference,src:resolve(sources[1],"src")},{version:patch?"5.2.1":release?"5.2.0":"P-060",src:resolve("src")}]:[...sources.map((root,i)=>({version:sources.length===1?"P-058":["5.1.0","P-056","P-057","P-058"][i],src:resolve(root,"src")})),{version:"P-059",src:resolve("src")}];
 // Bundle every checkout before the private inventory. In particular, the
 // isolated reference needs its own locked language factories.
 stage="compile";
 const compiled=new Map();
 for(const {src} of editions)compiled.set(src,await compile(src,true));
 stage="inventory";
 const library=localLibrary();
 const records=[...library.selected.dev,...library.selected.blind];
 if(records.length!==480){emit({incomplete:true,phase:"sampling",count:records.length});process.exitCode=1;return}
 const densities=editorial?["dense","adaptive","sparse"]:["dense"];
 const compared=new Map(densities.map(d=>[d,[]]));
 for(const {version,src} of editions){
 const engine=compiled.get(src);
 stage="offline-sentinel";
 const schema=await verify(engine);
 if(!fields.every(k=>schema.includes(k)))throw Error();
 await Promise.all(densities.map(async density=>{
 const before=compared.get(density);
 const observations=[];
 const deltas=before.map(b=>({version:b.version,paired:0,morePages:0,fewerPages:0,samePages:0,moreThin:0,moreRepeated:0,fewerPairs:0,newLoss:0,addedPages:0,savedPages:0,netPages:0,unknownAdded:0,independentCutsBefore:0,independentCutsAfter:0,commonWindows:0,eligibleCutsBefore:0,eligibleCutsAfter:0}));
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
    const output=await host.page.evaluate(observe,{...library.input(rec),theme:"signature",density,compareWindows:true});
    if(!fields.every(k=>Number.isSafeInteger(output[k])&&output[k]>=0))throw Error();
    for(const k of fields)stats[k]=k.startsWith("max")?Math.max(output[k],stats[k]):stats[k]+output[k];
    output.intervals=await host.page.evaluate(()=>{const a=window.__intervals;delete window.__intervals;return a});
    if(!Array.isArray(output.intervals)||output.intervals.some(row=>row.length<5||!row.every(Number.isSafeInteger)))throw Error();
    observations[i]=output;
    for(const [j,b] of before.entries()){
      const prior=b.observations[i];if(!prior)continue;
      const d=deltas[j];d.paired++;
      const delta=output.pages-prior.pages;
      d.addedPages+=Math.max(0,delta);d.savedPages+=Math.max(0,-delta);d.netPages+=delta;
      const seen=d.eligibleCutsAfter+d.independentCutsAfter;
      if(b.version===(editorial?reference:"P-058"))pairedWindows(prior.intervals,output.intervals,d);
      // Count only positive changes supported in this same document.
      d.unknownAdded+=Math.max(0,delta-(d.eligibleCutsAfter+d.independentCutsAfter-seen));
      d[output.pages===prior.pages?"samePages":output.pages>prior.pages?"morePages":"fewerPages"]++;
      d.moreThin+=Number(output.thinPages>prior.thinPages);
      d.moreRepeated+=Number(output.repeatedGrammar>prior.repeatedGrammar);
      d.fewerPairs+=Number(output.pairs<prior.pairs);
      d.newLoss+=Number(["lost","protectedFailures","missingNumbers","tableFailure"].some(k=>output[k]>prior[k]));
    }
   }catch{errors++}
   if(host.errors.length||host.requests.length||stats.networkRefs||stats.blockedStorage){stage="privacy-boundary";throw Error()}
   if((i+1)%60===0)emit({version,density,completed:i+1,errors,pages:stats.pages});
  }
 }finally{if(host)await host.browser.close()}
 const times=observations.filter(Boolean).map(v=>v.ms).sort((a,b)=>a-b);
 const rt=p=>times[Math.ceil(p*times.length)-1]??0;
 const timeMs={p50:rt(.50),p95:rt(.95),max:rt(1)};
 const pass=deltas.every(d=>d.paired===480&&d.netPages===d.addedPages-d.savedPages)&&!errors&&stats.decks===480&&!["lost","unmapped","invalid","budgetOverruns","protectedFailures","overflowPages","overlapPages","tableFailure","missingNumbers","missingFlow","missingLists","codeWarnings","imageErrors","missingImages","fallbackGaps","supportErrors","networkRefs","blockedStorage"].some(k=>stats[k]);
 const reviews=stats.reviewPass+stats.reviewProtected+stats.reviewUnknown+stats.reviewViolation;
 const pair=deltas.find(x=>x.version==="P-058");
 const baseline=before.find(x=>x.version==="P-058")?.stats;
 const improved=!!pair&&baseline.pages===7483&&baseline.thinPages===1948&&
   baseline.reviewViolation===257&&baseline.reviewUnknown===2799&&
   stats.pages<baseline.pages&&stats.thinPages<baseline.thinPages&&stats.thinBody<baseline.thinBody&&
   stats.reviewViolation<=baseline.reviewViolation&&stats.reviewUnknown<=baseline.reviewUnknown&&
   pair.commonWindows>0&&pair.eligibleCutsAfter<pair.eligibleCutsBefore&&!pair.newLoss;
 const complete=pass&&(editorial||version!=="P-059"||reviews===stats.pages&&improved&&!stats.reviewViolation&&!stats.reviewUnknown);
 emit({version,density,engineSha:engine.bundleSha,stylesSha:engine.stylesSha,mode:"combined",selection:"180+300 current local sample",integrity:pass,complete:editorial?undefined:complete,improved:editorial?undefined:improved,timeMs,errors,stats,deltas});
 before.push({version,observations,stats});
 if(!complete)process.exitCode=1;
 }));
 }
}
run().catch(fatal);
