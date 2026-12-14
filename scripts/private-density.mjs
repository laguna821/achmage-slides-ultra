// Local, opt-in, aggregate data only. All evaluation takes place with storage and network disabled.
import {resolve} from "node:path";
import {localLibrary} from "./private-sampling.mjs";
import {compile,launch,observe} from "./private-observe.mjs";
const fields="decks pages thinPairs pairs pairContinuations packed packedCells origins lost unmapped invalid protectedFailures networkRefs blockedStorage tableRows tableFailure codeWarnings proseWarnings imageErrors missingImages externalImages fallbackGaps overflowPages overlapPages proseInsertions proseMismatches missingFlow missingLists missingNumbers headlineWarnings outOfArea xScroll yScroll textClip flowBounds listBounds tableBounds boardBounds canvasBounds codeBounds imageBounds mathBounds cardBounds headingBounds codeInline embedded preClip preRight preLeft preVertical preTabs preWhitespace".split(" ");
async function compare(){
 if(process.env.ASU_LOCAL_ONLY!=="1"||process.env.DEBUG||process.env.PWDEBUG)throw Error();
 const lib=localLibrary();
 const records=[...lib.selected.dev,...lib.selected.blind];
 const sizes=records.length;
 const mode=process.argv[2];
 for(const [kind,path] of [["reference","build/v5/pre401/src"],["candidate","src"]]){
  if(mode&&kind!==mode)continue;
  const stats=Object.fromEntries(fields.map(x=>[x,0]));
  let errors=0;
  const bundle=await compile(resolve(path));
  let host;
  try{
   for(const [i,x] of records.entries()){
    if(i%32===0){
     if(host)await host.browser.close();
     host=await launch(bundle);
    }
    try{
     const outcome=await host.page.evaluate(observe,{...lib.input(x),theme:"signature",density:"dense"});
     for(const f of fields){if(!Number.isSafeInteger(outcome[f]))throw Error();stats[f]+=outcome[f];}
    }catch{errors++;}
    if(host.errors.length||host.requests.length||stats.blockedStorage||stats.networkRefs)throw Error();
    if((i+1)%60===0)console.log(JSON.stringify(Object.fromEntries(fields.slice(20).map(k=>[k,stats[k]]).filter(([,v])=>v>0))));
    if((i+1)%60===0)console.log(kind,i+1,sizes,errors,stats.pages,stats.pairs,stats.thinPairs,stats.pairContinuations,stats.packed);
   }
  }finally{if(host)await host.browser.close()}
  console.log(JSON.stringify({kind,sizes,errors,stats}));
  if(errors||stats.lost||stats.overflowPages||stats.overlapPages||stats.tableFailure)process.exitCode=1;
 }
}
compare().catch(()=>{console.log("Private check incomplete");process.exitCode=1});
