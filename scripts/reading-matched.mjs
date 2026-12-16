import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync,readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {harness} from "./acceptance-v5-view.mjs";

const digest=x=>createHash("sha256").update(x).digest("hex");
const normalize=x=>x.normalize("NFKC").toLowerCase().replace(/[\s,‘’'".·]/gu,"");
const numbers=md=>[...md.matchAll(/(?<![\d.])[-+]?\d+(?:,\d{3})*(?:\.\d+)?(?!\d)/gu)];
function reference(md,r){
  return r.members.map(m=>{
    const value=numbers(md).filter(x=>x[0]===m.value)[(m.occurrence??1)-1];
    assert(value&&m.label&&md.includes(m.label),"invalid independent source address");
    return {lo:value.index,hi:value.index+value[0].length,label:m.label,unit:r.unit};
  }).sort((a,b)=>a.lo-b.lo);
}
function matching(md,expected,trace){
  const addresses=trace.occurrence.split("_").map(span=>span.split("-").map(Number));
  if(addresses.length!==expected.length)return "arity";
  const text=ref=>ref?md.slice(ref[1],ref[2]):"";
  for(const [i,{lo,hi,label,unit}] of expected.entries()){
    const [a,b]=addresses[i];
    if(!(a<=lo&&hi<=b)||normalize(md.slice(lo,hi))!==normalize(md.slice(a,b).replace(/[^\d.,+-]/gu,"")))return "coordinates";
    const row=trace.bindings?.[i];
    const member=normalize(text(row?.axis));
    if(!member||!normalize(label).includes(member)&&!member.includes(normalize(label)))return "axis";
    if(unit&&!normalize(text(row?.unit)+" "+md.slice(a,b)).includes(normalize(unit)))return "unit";
  }
  return "match";
}
function audit(md,gold,traces){
  const approved=traces.filter(t=>t.authorization==="licensed"),used=new Set();
  const relations=gold.relations.map(r=>{
    const expected=reference(md,r);
    const index=approved.findIndex((t,i)=>!used.has(i)&&matching(md,expected,t)==="match");
    if(index>=0){
      used.add(index);
      const p=approved[index];
      return {recognized:true,visible:!!p.shown,stage:p.stage,occurrence:p.occurrence};
    }
    const partial=traces.find(t=>["match","axis","unit"].includes(matching(md,expected,t)));
    return {recognized:false,visible:false,stage:partial?.stage??"not-bound",
      reason:partial?matching(md,expected,partial):"missing-complete-source",diagnoses:partial?.reasons};
  });
  const extra=approved.flatMap((p,i)=>used.has(i)?[]:[{occurrence:p.occurrence,shown:!!p.shown,stage:p.stage}]);
  return {relations,extra};
}
function summarize(docs){
  const included=docs.filter(d=>d.decision!=="unclear");
  const relations=included.flatMap(d=>d.relations);
  const tp=relations.filter(r=>r.recognized).length,fp=included.reduce((n,x)=>n+x.extra.length,0);
  const recall=relations.length?tp/relations.length:null,precision=tp+fp?tp/(tp+fp):null;
  const forbidden=included.filter(d=>d.decision==="forbid"&&d.extra.length).length;
  const shown=relations.filter(r=>r.visible).length;
  const stages={};
  for(const r of relations)stages[r.stage]=(stages[r.stage]??0)+1;
  return {documents:docs.length,unclear:docs.length-included.length,expected:relations.length,tp,fp,missed:relations.length-tp,
    shown,hiddenAfterLicense:tp-shown,forbidden,recall,precision,stages,
    thresholdMet:recall!==null&&precision!==null&&recall>=.85&&precision>=.98&&!forbidden};
}
function test(){
  const md="North 12 kg, West 12 kg";
  const ref={relations:[{members:[{label:"North",value:"12"},{label:"West",value:"12",occurrence:2}],unit:"kg"}]};
  const trace={authorization:"licensed",occurrence:"6-8_18-20",stage:"visible",shown:1,
    bindings:[{axis:[0,0,5],unit:[0,9,11]},{axis:[0,13,17],unit:[0,21,23]}]};
  const run=ts=>summarize([{decision:"allow",...audit(md,ref,ts)}]);
  assert(run([trace]).thresholdMet);
  assert.equal(run([trace,trace]).fp,1);
  assert.equal(run([{...trace,bindings:trace.bindings.slice().reverse()}]).tp,0);
  assert.equal(run([{...trace,occurrence:"6-8_6-8"}]).tp,0);
  assert.equal(run([{...trace,shown:0}]).hiddenAfterLicense,1);
  assert.equal(run([{...trace,authorization:"refused"}]).precision,null);
  assert.equal(summarize([{decision:"forbid",...audit(md,{relations:[]},[trace])}]).forbidden,1);
}
test();
const [directory,output]=process.argv.slice(2);
if(directory){
  const source=readFileSync(join(directory,"sources.json")),key=readFileSync(join(directory,"gold.json"));
  const records=JSON.parse(source),answers=JSON.parse(key);
  assert.equal(answers.length,records.length);
  assert.equal(new Set(records.map(x=>x.id)).size,records.length);
  assert(output);mkdirSync(output,{recursive:true});
  const file=join(output,"matched.json");assert(!existsSync(file));
  const h=await harness();
  try{
    const rows=[];
    for(const {id,md,lang} of records){
      const gold=answers.find(x=>x.id===id);
      assert(gold&&["allow","forbid","unclear"].includes(gold.decision));
      assert.equal(gold.decision==="allow",gold.relations.length>0);
      const observed=await h.page.evaluate(async md=>{
        const deck=await compose(md,{}, {...defaults,layoutEngine:"semantic",semanticSelection:"combined",
          cacheLayouts:false,externalImages:false,motion:"reduce",density:"adaptive"},{},{livePreview:true,editable:true,sourcePath:"Blind.md"});
        const pages=deck.preview.pages,paths=new Map();
        for(const page of pages)for(const trace of page.selectionTrace??[]){
          if(!trace.path)continue;
          const p=trace.path,old=paths.get(p.occurrence);
          if(!old||p.shown>old.shown||old.authorization!=="licensed"&&p.authorization==="licensed")paths.set(p.occurrence,p);
        }
        return {traces:[...paths.values()],pages:pages.length,reviews:pages.map(p=>p.slideReview?.status)};
      },md);
      rows.push({id,lang,decision:gold.decision,pages:observed.pages,reviews:observed.reviews,...audit(md,gold,observed.traces)});
    }
    assert.deepEqual(h.errors,[]);assert.deepEqual(h.requests,[]);
    const report={scope:"synthetic independent reading, no human responses",sources:digest(source),key:digest(key),
      main:digest(readFileSync("main.js")),summary:Object.fromEntries(["ko","en"].map(lang=>[lang,summarize(rows.filter(d=>d.lang===lang))])),rows};
    writeFileSync(file,JSON.stringify(report,null,2));
    console.log(JSON.stringify(report.summary));
  }finally{await h.browser.close()}
}else console.log("Source address, axis, duplicate, authorization, visibility and forbidden controls passed.");
