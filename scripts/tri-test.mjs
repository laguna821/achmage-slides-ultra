import assert from "node:assert/strict";
import {harness,fixture} from "./acceptance-v5-view.mjs";
import {resolve} from "node:path";
import {existsSync} from "node:fs";
const run=async (root,legacy)=>{
 const {page,browser,errors,requests}=await harness(root);
 try{
 const rec=await page.evaluate(async ({md,legacy})=>{
  const base={...defaults,externalImages:false,cacheLayouts:false,motion:"reduce"};
  const effect=d=>JSON.stringify(d.preview.pages.map(p=>[p.key,p.group,p.kind,p.plan?.sourceIds,p.html]));
  const vault={};
  const opt={livePreview:true,editable:true};
  if(legacy)return effect(await compose(md,vault,base,{},opt));
  const raw={settingsVersion:13,__tri6:{meaning:"A",layout:"C"},externalImages:false};
  const persisted={...raw,legacyLayout:{...raw},previousSettings:{...raw},upgradeSnapshot:{...raw}};
  const restored=migrate(persisted);
  if([restored,restored.legacyLayout,restored.previousSettings,migrate(restored,true),swapSnapshot(restored,false)]
    .some(x=>x?.__tri6)||!persisted.__tri6||restored.externalImages)throw Error("A trial leaked into user settings");
  const settings={...base,__tri6:{meaning:"A",layout:"A"}};
  let frozen;
  const direct=effect(await compose(md,vault,settings,{},opt));
  const a=effect(await compose(md,vault,settings,{},{...opt,onResolved:r=>frozen=r}));
  if(!frozen)throw Error("no source snapshot for an independent layout");
  const hash=()=>JSON.stringify(frozen.copy().groups);
  const before=hash();
  const repeat=effect(await compose(md,vault,settings,{},{...opt,resolvedDocument:frozen}));
  if(before!==hash()||repeat!==a||direct!==a)throw Error("replay changed a source decision");
  for(const layout of ["B","C","D"])await compose(md,vault,{...settings,__tri6:{meaning:"A",layout}},{},{...opt,resolvedDocument:frozen});
  if(hash()!==before)throw Error("layout mutated an observation");
  let errors=0;
  for(const [text,s] of [[md+"!",settings],[md,{...settings,__tri6:{meaning:"C",layout:"A"}}],[md,{...settings,headingDivider:[]}]]){
    try{await compose(text,vault,s,{},{...opt,resolvedDocument:frozen})}catch(e){if(e.message==="Incompatible source snapshot")errors++}
  }
  if(errors!==3)throw Error("invalid replay not rejected");
  // Replay is valid only when the effective permission stays offline.
  const same=await compose(md,vault,{...settings,externalImages:true,presentationExternalImages:false},{},{...opt,resolvedDocument:frozen});
  if(effect(same)!==a||same.media.externalImages)throw Error("offline replay leaked a different policy");
  let rejectedPresentation=false;
  try{await compose(md,vault,{...settings,externalImages:true,presentationExternalImages:true},{},{...opt,resolvedDocument:frozen})}
  catch(e){rejectedPresentation=e.message==="Incompatible source snapshot"}
  if(!rejectedPresentation)throw Error("Presentation changed permission but reused a source snapshot");
  let baseline;
  const separate={...settings,semanticSelection:"baseline"};
  await compose(md,vault,separate,{},{...opt,onResolved:r=>baseline=r});
  let rejected=false;
  try{await compose(md,vault,{...separate,externalImages:true},{},{...opt,resolvedDocument:baseline})}
  catch(e){rejected=e.message==="Incompatible source snapshot"}
  if(!rejected)throw Error("changed resource policy was not rejected");
  return a;
 },{md:fixture,legacy});
 assert.equal(requests.length+errors.length,0);
 return rec;
 }finally{await browser.close()}
};
const actual=await run(process.cwd(),false);
const control=resolve("build/tri6/A");
if(existsSync(control))assert.ok(actual===await run(control,true),"A/A page markup and source parity");
console.log("OK · A/A native, immutable read replay and mismatch rejection"+(existsSync(control)?" + exact baseline":" (no local A available)"));
const {cross,score,reviewKey}=await import("./tri-score.mjs");
assert.equal(cross.length,576);
assert.equal(new Set(cross.map(c=>JSON.stringify(c))).size,576);
const expected={kind:"comparison",span:[0,10],labels:[[0,1],[5,6]],values:[[2,4],[7,9]]};
const gold=[{id:"x",start:0,end:10,status:"positive",expected:[expected]},{id:"x",start:11,end:22,status:"negative",expected:[]}];
const tally=readings=>score(gold,readings.map(x=>({...x,id:"x"})));
assert.equal(tally([expected,expected]).tp,1);
assert.equal(tally([expected,expected]).fp,1);
assert.equal(tally([{...expected,subject:[1,2]}]).tp,0);
assert.equal(tally([{...expected,values:expected.values.toReversed()}]).tp,0);
assert.equal(tally([{...expected,span:[12,20]}]).counter,1);
assert.equal(tally([{...expected,span:[2,16]}]).counter,1);
const item={source:"f",anchors:[[0,12]],evidence:"e",before:"l",after:"r",pixels:"d"};
for(const k of Object.keys(item))assert.notEqual(reviewKey(item),reviewKey({...item,[k]:"other"}));
console.log("OK · full factorial, exact role scoring, duplicates, guard scope and review identity");
