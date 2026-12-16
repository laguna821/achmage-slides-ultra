import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {existsSync,readFileSync,writeFileSync,mkdirSync} from "node:fs";
import {join} from "node:path";
import {build} from "esbuild";

const digest=x=>createHash("sha256").update(x).digest("hex");
// Frozen legacy comparator for pre-source-v1 tables. Never use it for strict credit.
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

// An author cites source occurrences, never an owner number or a parser token.
// Rebuild the Markdown block partition without loading the model or its output.
async function sourceOwners(){
  const bundle=await build({entryPoints:["src/v6/materials/source.ts"],platform:"node",format:"esm",
    bundle:true,write:false,target:"es2022"});
  const {owners}=await import("data:text/javascript;base64,"+Buffer.from(bundle.outputFiles[0].contents).toString("base64"));
  return md=>owners(md).map(({block:{start,end,scope}})=>({start,end,scope}));
}
const schema="source-v1";
const roles=["value","axis","field","unit","count","entity","actor","denominator","time","place","condition","attribution"];
const same=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===3&&b.length===3&&a.every((n,i)=>n===b[i]);
const range=ref=>ref[1]+"-"+ref[2];
const isPositive=x=>Number.isInteger(x)&&x>0;
function address(md,blocks,locator){
  let start,end;
  if(typeof locator==="string"||locator?.text!==undefined){
    const unique=typeof locator==="string",text=unique?locator:locator.text;
    const occurrence=unique?1:locator.occurrence;
    assert(typeof text==="string"&&text.trim()&&isPositive(occurrence),"invalid source quotation");
    if(!unique)assert.deepEqual(Object.keys(locator).sort(),["occurrence","text"]);
    start=-1;
    for(let i=0;i<occurrence;i++){
      start=md.indexOf(text,start+1);
      assert(start>=0,"source quotation or occurrence not found");
    }
    assert(!unique||md.indexOf(text,start+1)<0,"repeated quotation needs an occurrence");
    end=start+text.length;
  }else{
    assert(locator&&typeof locator==="object","invalid source locator");
    assert.deepEqual(Object.keys(locator).sort(),["end","start"]);
    ({start,end}=locator);
  }
  assert(Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&start<end&&end<=md.length&&
    md.slice(start,end).trim(),"invalid source interval");
  const owner=blocks.findIndex(b=>b.start<=start&&end<=b.end);
  assert(owner>=0,"evidence must belong to one source block");
  return [owner,start,end];
}
function compileReading(md,blocks,{members}){
  assert(Array.isArray(members)&&members.length>=2,"comparison needs at least two rows");
  const numeric=new Set(numbers(md).map(m=>m.index+"-"+(m.index+m[0].length)));
  const missing=new Set();
  const rows=members.map((member,i)=>{
    const row={};
    for(const key of Object.keys(member))assert(roles.includes(key),"unknown source-v1 role "+key);
    for(const role of roles){
      if(!Object.hasOwn(member,role)){missing.add(i+"."+role);continue}
      const value=member[role];
      if(value===null){row[role]=[];continue}
      const parts=(role==="field"||role==="condition")&&Array.isArray(value)?value:[value];
      assert(parts.length,"empty evidence list");
      const refs=parts.map(p=>address(md,blocks,p));
      assert(refs.every((r,k)=>!k||refs[k-1][2]<=r[1]),"overlapping or reversed evidence");
      row[role]=refs;
    }
    for(const role of ["value","axis","field"])if(!row[role]?.length)missing.add(i+"."+role);
    if(!row.unit?.length&&!row.count?.length)missing.add(i+".unit-or-count");
    return row;
  });
  if(missing.size)return {missing:[...missing]};
  const values=rows.map(r=>r.value[0]);
  // A spelled-out cardinal is still a source occurrence. Do not convert or
  // insert digits for the engine. The literal word remains in the denominator.
  const cardinal=/^(?:zero|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|(?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?)$/iu;
  const numerical=a=>numeric.has(range(a))||cardinal.test(md.slice(a[1],a[2]))&&
    !/\p{L}/u.test(md[a[1]-1]??"")&&!/\p{L}/u.test(md[a[2]]??"");
  assert(values.every((a,i)=>numerical(a)&&(!i||values[i-1][2]<=a[1])),"expected distinct, ordered numeric tokens");
  const scope=blocks[values[0][0]].scope;
  assert(values.every(v=>blocks[v[0]].scope===scope),"one comparison cannot cross source voices");
  return {rows,scope,blocks,occurrence:values.map(range).join("_")};
}
function compile(md,blocks,answer){
  if(!answer.schema)return answer.relations.map(r=>[{legacy:reference(md,r)}]);
  assert.equal(answer.schema,schema);
  assert(typeof answer.family==="string"&&answer.family.trim(),"missing structural family");
  return answer.relations.map(relation=>{
    assert(!Object.hasOwn(relation,"alternatives")||Array.isArray(relation.alternatives));
    const alternatives=[relation,...(relation.alternatives??[])];
    return alternatives.map(reading=>compileReading(md,blocks,reading));
  });
}
function load(directory,partition){
  const source=readFileSync(join(directory,"sources.json")),key=readFileSync(join(directory,"gold.json"));
  const records=JSON.parse(source),answers=JSON.parse(key);
  assert(Array.isArray(records)&&Array.isArray(answers)&&records.length);
  assert.equal(answers.length,records.length);
  const keys=new Map(answers.map(x=>[x.id,x]));
  assert.equal(keys.size,records.length,"duplicate answer id");
  assert.equal(new Set(records.map(x=>x.id)).size,records.length,"duplicate source id");
  const version=answers[0].schema??"legacy";
  assert(answers.every(a=>(a.schema??"legacy")===version),"do not pool strict and legacy keys");
  const docs=records.map(({id,md,lang})=>{
    const gold=keys.get(id);
    assert(typeof id==="string"&&id&&typeof md==="string"&&md.trim()&&["ko","en"].includes(lang));
    assert(gold&&["allow","forbid","unclear"].includes(gold.decision)&&Array.isArray(gold.relations));
    assert.equal(gold.decision==="allow",gold.relations.length>0);
    const blocks=version===schema?partition(md):[];
    let readings;
    try{readings=compile(md,blocks,gold)}
    catch(error){throw new Error("invalid key for "+id+": "+error.message)}
    const missing=readings.flatMap((set,i)=>set.flatMap((r,j)=>(r.missing??[]).map(k=>[i,j,k])));
    return {id,md,lang,gold,readings,missing};
  });
  return {version,docs,sources:digest(source),key:digest(key)};
}

// A potential role may occur in a different partial analysis of the SAME
// source value. A solution, by contrast, must carry every row in one reading.
const steps=["values","axisCandidates","roleCandidates","solution","confirmation","authorization",
  "generation","measurement","fit","selection","display"];
const passed=steps.length;
const lostAt=step=>steps[step]??"visible";
function bindingRefs(row,role){
  if(role==="field"&&row?.fieldParts)return row.fieldParts;
  if(role==="condition"&&row?.conditionParts)return row.conditionParts;
  return row?.[role]?[row[role]]:[];
}
function candidate(t,index,role,ref){
  return bindingRefs(t.bindings?.[index],role).some(a=>same(a,ref))||
    !!t.candidates?.[index]?.some(c=>c.role===role&&!c.against?.length&&same(c.ref,ref));
}
function roleMismatch(expected,t){
  if(t.occurrence!==expected.occurrence||t.bindings?.length!==expected.rows.length)return "coordinates";
  if(t.scope!==expected.scope)return "scope";
  for(const [i,answer] of expected.rows.entries()){
    const row=t.bindings[i];
    if(!row)return "missing-row";
    // source-v1 does not give semantic credit for the lexical predicate,
    // but a declared predicate must still be a real in-scope occurrence.
    if(row.predicate!==undefined){
      const p=row.predicate,block=expected.blocks?.[p?.[0]];
      if(!Array.isArray(p)||p.length!==3||!p.every(Number.isSafeInteger)||
         !block||block.scope!==expected.scope||p[1]<block.start||p[2]>block.end||p[1]>=p[2])return "predicate";
    }
    if(row.fieldParts&&(!row.fieldParts.some(a=>same(a,row.field))||!row.fieldParts.length))return "field";
    for(const role of roles){
      const refs=bindingRefs(row,role);
      if(refs.length!==answer[role].length||!refs.every((a,j)=>same(a,answer[role][j])))return role;
    }
  }
  // Exact row spans encode implicit recipient sets too. Reject any contradictory
  // declaration even when the row assignments themselves were left untouched.
  const declared=new Set();
  for(const {role,donor,receivers} of t.sharing??[]){
    if(role!=="predicate"&&!roles.includes(role))return "unknown-sharing";
    if(!Array.isArray(donor)||!Array.isArray(receivers))return "invalid-sharing";
    const key=role+"@"+donor.join("/");
    const recipients=role==="predicate"?t.bindings.flatMap((r,i)=>same(r.predicate,donor)?[i]:[]):
      expected.rows.flatMap((r,i)=>r[role].some(a=>same(a,donor))?[i]:[]);
    if(declared.has(key)||!recipients.length||receivers.length!==recipients.length||
      ![...receivers].sort((a,b)=>a-b).every((v,i)=>v===recipients[i]))return "receivers";
    declared.add(key);
  }
  for(const role of roles)for(const [i,row] of expected.rows.entries()){
    const head=role==="field"||role==="condition"?t.bindings[i][role]:row[role][0];
    if(head&&expected.rows.some((other,j)=>i!==j&&other[role].some(a=>same(a,head)))&&
       !declared.has(role+"@"+head.join("/")))return "missing-sharing";
  }
}
function coverage(md,reading,traces){
  if(reading.legacy){
    const rows=reading.legacy.map(({lo,hi,label,unit})=>{
      const present=traces.flatMap(t=>t.occurrence.split("_").flatMap((span,i)=>{
        const [a,b]=span.split("-").map(Number);
        if(a>lo||hi>b||normalize(md.slice(lo,hi))!==normalize(md.slice(a,b).replace(/[^\d.,+-]/gu,"")))return [];
        const axis=[t.bindings?.[i]?.axis,...(t.candidates?.[i]??[]).filter(c=>c.role==="axis"&&!c.against?.length).map(c=>c.ref)];
        const match=axis.some(r=>{
          const x=r&&normalize(md.slice(r[1],r[2]));
          return x&&(normalize(label).includes(x)||x.includes(normalize(label)));
        });
        const u=t.bindings?.[i]?.unit;
        return [{axis:match,unit:!unit||normalize((u?md.slice(u[1],u[2]):"")+" "+md.slice(a,b)).includes(normalize(unit))}];
      }));
      return [present.length>0,present.some(x=>x.axis),present.some(x=>x.unit)];
    });
    return [0,1,2].find(k=>!rows.every(r=>r[k]))??3;
  }
  const rows=reading.rows.map(row=>{
    const present=traces.flatMap(t=>(t.bindings??[]).flatMap((b,i)=>
      same(b.value,row.value[0])&&t.occurrence.split("_")[i]===range(row.value[0])?[{t,i}]:[]));
    const has=role=>row[role].every(ref=>present.some(({t,i})=>candidate(t,i,role,ref)));
    return [present.length>0,has("axis"),roles.every(has)];
  });
  return [0,1,2].find(k=>!rows.every(r=>r[k]))??3;
}
function assess(md,reading,t){
  const reached=coverage(md,reading,[t]);
  const mismatch=reading.legacy?matching(md,reading.legacy,t):roleMismatch(reading,t);
  if(reached<3)return {step:reached,reason:mismatch};
  if(mismatch&&mismatch!=="match")return {step:3,reason:mismatch};
  if(t.search?.state==="none")return {step:3,reason:"no-solution"};
  if(t.search?.state==="limit"&&!isPositive(t.search.solutions))return {step:3,reason:"search-incomplete"};
  if(t.interpretation!=="confirmed"||t.search&&(!t.search.complete||t.search.state!=="unique"))
    return {step:4,reason:t.search?.state??t.interpretation};
  if(t.authorization!=="licensed")return {step:5,reason:t.authorization};
  const events=["generated","probed","fit","chosen","shown"];
  const i=events.findIndex(name=>!isPositive(t[name]));
  return i<0?{step:passed}:{step:6+i,reason:events.slice(i+1).some(k=>t[k])?"incomplete-event-history":events[i]};
}

// Maximum one-to-one matching avoids a greedy first interpretation consuming
// the only prediction available for another independently annotated relation.
function assign(matches){
  const occupied=new Map();
  function augment(i,seen){
    for(const {path} of matches[i]){
      if(seen.has(path))continue;
      seen.add(path);
      if(!occupied.has(path)||augment(occupied.get(path),seen)){
        occupied.set(path,i);
        return true;
      }
    }
    return false;
  }
  matches.forEach((_,i)=>augment(i,new Set()));
  return new Map([...occupied].map(([path,i])=>[i,path]));
}
function diagnose(md,readings,paths){
  const choices=readings.map(set=>set.map((reading,answer)=>{
    const alternatives=paths.map((t,path)=>({answer,path,...assess(md,reading,t)}));
    const depth=Math.max(coverage(md,reading,paths),...alternatives.map(a=>a.step));
    return {answer,depth,alternatives};
  }));
  const approved=choices.map(options=>options.flatMap(o=>o.alternatives).filter(a=>a.step>5)
    .sort((a,b)=>b.step-a.step||a.path-b.path||a.answer-b.answer));
  const assignment=assign(approved);
  const used=new Set(assignment.values());
  const relations=choices.map((options,i)=>{
    const path=assignment.get(i);
    const hit=approved[i].find(a=>a.path===path);
    const best=options.slice().sort((a,b)=>b.depth-a.depth||a.answer-b.answer)[0];
    const depth=hit?.step??Math.min(5,best.depth);
    const alternatives=options.flatMap(o=>o.alternatives.map(({step,...a})=>({...a,firstLoss:lostAt(step)})));
    return {answer:hit?.answer??best.answer,path,recognized:!!hit,visible:depth===passed,firstLoss:lostAt(depth),
      reason:!hit&&approved[i].length?"prediction-already-used":undefined,alternatives};
  });
  const extra=paths.flatMap((t,i)=>t.authorization==="licensed"&&!used.has(i)?[{path:i,occurrence:t.occurrence,shown:!!t.shown}]:[]);
  return {relations,extra};
}
function wilson(hits,total){
  if(!total)return null;
  const z=1.959963984540054,p=hits/total,d=1+z*z/total;
  const center=(p+z*z/(2*total))/d,half=z*Math.sqrt((p*(1-p)+z*z/(4*total))/total)/d;
  return [Math.max(0,center-half),Math.min(1,center+half)];
}
function totals(docs,strict){
  const scored=docs.filter(d=>d.decision!=="unclear"&&!d.unannotated);
  const relations=scored.flatMap(d=>d.diagnostics.relations);
  const firstLoss=Object.fromEntries([...steps,"visible"].map(k=>[k,0]));
  for(const r of relations)firstLoss[r.firstLoss]++;
  const funnel={};
  let remaining=relations.length;
  for(const step of steps)funnel[step]=remaining-=firstLoss[step];
  assert.equal(remaining,firstLoss.visible,"relation attrition does not close");
  const tp=relations.filter(r=>r.recognized).length;
  const fp=scored.reduce((n,d)=>n+d.diagnostics.extra.length,0);
  const forbiddenDocs=scored.filter(d=>d.decision==="forbid");
  const forbidden=forbiddenDocs.filter(d=>d.diagnostics.extra.length).length;
  const unannotated=docs.filter(d=>d.unannotated).length;
  const unclear=docs.filter(d=>d.decision==="unclear").length;
  const expected=relations.length,shown=relations.filter(r=>r.visible).length;
  const ratio=(n,d)=>d?n/d:null;
  const recall=ratio(tp,expected),precision=ratio(tp,tp+fp),axisCoverage=ratio(funnel.axisCandidates,expected);
  assert.equal(funnel.authorization,tp);assert.equal(funnel.display,shown);
  const gaps=scored.flatMap(d=>d.paths).filter(t=>t.shown&&(!t.generated||!t.probed||!t.fit||!t.chosen)).length;
  return {documents:docs.length,unclear,unannotated,forbiddenDocs:forbiddenDocs.length,forbidden,expected,tp,fp,
    missed:expected-tp,shown,hiddenAfterLicense:tp-shown,axisCoverage,recall,precision,firstLoss,funnel,
    incompleteVisibleHistory:gaps,
    intervals95:{axisCoverage:wilson(funnel.axisCandidates,expected),recall:wilson(tp,expected),
      precision:wilson(tp,tp+fp),forbidden:wilson(forbidden,forbiddenDocs.length)},
    thresholdMet:strict&&!unannotated&&!gaps&&expected>0&&tp+fp>0&&forbiddenDocs.length>0&&
      axisCoverage>=.95&&recall>=.85&&precision>=.98&&forbidden===0};
}
const languages=["ko","en"];
const perLanguage=(rows,fn)=>Object.fromEntries(languages.map(lang=>[lang,fn(rows.filter(r=>r.lang===lang))]));
function grouped(rows,strict){
  return perLanguage(rows,docs=>({
    ...totals(docs,strict),
    families:Object.fromEntries([...new Set(docs.map(d=>d.family))].sort().map(k=>
      [k,totals(docs.filter(d=>d.family===k),strict)]))
  }));
}
function compareBaseline(report,file){
  const raw=readFileSync(file),baseline=JSON.parse(raw);
  assert.equal(report.schema,"legacy","a legacy baseline needs its original key");
  assert.equal(baseline.sources,report.sources);
  assert.equal(baseline.key,report.key);
  assert.equal(baseline.rows.length,report.rows.length);
  const current=new Map(report.rows.map(d=>[d.id,d]));
  const pairs=baseline.rows.flatMap(old=>{
    const now=current.get(old.id);
    assert(now&&now.lang===old.lang&&now.decision===old.decision&&old.relations.length===now.relations.length);
    current.delete(old.id);
    return old.relations.map((r,i)=>{
      const q=now.relations[i];
      return {id:old.id,lang:old.lang,relation:i,licensedBefore:r.recognized,licensedNow:q.recognized,
        shownBefore:r.visible,shownNow:q.visible,lostLicense:r.recognized&&!q.recognized,lostDisplay:r.visible&&!q.visible};
    });
  });
  assert.equal(current.size,0);
  return {sha256:digest(raw),licensed:pairs.filter(p=>p.licensedBefore).length,shown:pairs.filter(p=>p.shownBefore).length,
    lostLicense:pairs.filter(p=>p.lostLicense).length,lostDisplay:pairs.filter(p=>p.lostDisplay).length,pairs};
}

// Reports on separate pages can repeat a receipt. Preserve every different
// reading, but never manufacture a path by combining its counters with others.
function collectPaths(pages){
  const legacy=new Map(),unique=new Map();
  for(const reports of pages){
    const copies=new Map();
    for(const p of reports){
      const old=legacy.get(p.occurrence);
      if(!old||p.shown>old.shown||old.authorization!=="licensed"&&p.authorization==="licensed")legacy.set(p.occurrence,p);
      for(const t of p.alternatives??[p]){
        const {stage,generated,probed,fit,chosen,shown,...identity}=t;
        const id=JSON.stringify(identity);
        // A duplicate on the same page is an extra prediction. A later page
        // repeating the same receipt is an updated snapshot of that prediction.
        const ordinal=copies.get(id)??0;
        copies.set(id,ordinal+1);
        const key=ordinal+"/"+id;
        const prior=unique.get(key);
        if(!prior||shown>=prior.shown)unique.set(key,t);
      }
    }
  }
  return {paths:[...unique.values()],legacy:[...legacy.values()]};
}
function score(doc,observed){
  const {id,lang,md,gold,readings,missing}=doc;
  const {paths,legacy}=collectPaths(observed.reports);
  const diagnostics=diagnose(md,missing.length?[]:readings,paths);
  const strict=gold.schema===schema;
  const status=missing.length||!strict&&gold.relations.length?"unannotated":
    gold.decision==="unclear"?"unclear":"scored";
  const base={id,lang,decision:gold.decision,pages:observed.pages,reviews:observed.reviews,
    family:gold.family??"legacy",strictStatus:status,unannotated:!!missing.length,paths,diagnostics};
  if(missing.length)return {...base,missing};
  return strict?base:{...base,...audit(md,gold,legacy)};
}
async function observe(page,md){
  // The browser receives only the plain source, never the key, id, language,
  // group, alternative interpretation, corruption control or scoring result.
  return page.evaluate(async md=>{
    const deck=await compose(md,{}, {...defaults,layoutEngine:"semantic",semanticSelection:"combined",
      cacheLayouts:false,externalImages:false,motion:"reduce",density:"adaptive"},{},{livePreview:true,editable:true,sourcePath:"Blind.md"});
    const pages=deck.preview.pages;
    return {reports:pages.map(p=>(p.selectionTrace??[]).flatMap(t=>t.path?[t.path]:[])),
      pages:pages.length,reviews:pages.map(p=>p.slideReview?.status)};
  },md);
}
function reportFor(dataset,rows){
  const {version,sources,key}=dataset;
  const strict=version===schema,diagnostics=grouped(rows,strict);
  const summary=strict?diagnostics:perLanguage(rows,summarize);
  const strictSummary=strict?summary:grouped(rows.map(r=>({...r,unannotated:r.strictStatus==="unannotated"})),true);
  return {schema:version,scope:"synthetic relation evaluation, no human responses",sources,key,
    main:digest(readFileSync("main.js")),scorer:digest(readFileSync(new URL(import.meta.url))),
    summary,strict:strictSummary,strictThresholdMet:strict&&languages.every(lang=>strictSummary[lang].thresholdMet),
    ...(!strict?{diagnostics}:{}),rows};
}

function strictTest(){
  const md="Cost per person in winter: North 12 kg, West 12 kg";
  const blocks=[{start:0,end:md.length,scope:"body"}];
  const members=["North","West"].map((axis,i)=>({
    value:{text:"12",occurrence:i+1},axis,field:"Cost",unit:{text:"kg",occurrence:i+1},count:null,entity:null,actor:null,
    denominator:"per person",time:null,place:null,condition:"in winter",attribution:null
  }));
  const gold={schema,family:"control",decision:"allow",relations:[{members}]};
  const readings=compile(md,blocks,gold);
  const answer=readings[0][0];
  const bindings=answer.rows.map(row=>Object.fromEntries(roles.flatMap(k=>row[k].length?[[k,row[k][0]]]:[])));
  const sharing=["field","denominator","condition"].map(role=>({role,donor:bindings[0][role],receivers:[0,1]}));
  const trace={scope:"body",interpretation:"confirmed",authorization:"licensed",occurrence:answer.occurrence,
    bindings,sharing,generated:1,probed:1,fit:1,chosen:1,shown:1,stage:"visible"};
  const run=paths=>diagnose(md,readings,paths);
  assert.equal(run([trace]).relations[0].firstLoss,"visible");
  const corruptions=[
    t=>t.bindings[0].axis[2]=t.bindings[0].axis[1]+1,
    t=>t.bindings[1].axis[0]=7,
    t=>delete t.bindings[0].field,
    t=>delete t.bindings[1].condition,
    t=>delete t.bindings[1].denominator,
    t=>[t.bindings[0].axis,t.bindings[1].axis]=[t.bindings[1].axis,t.bindings[0].axis],
    t=>t.bindings[0].unit=t.bindings[1].unit,
    t=>t.bindings[1].value=t.bindings[0].value,
    t=>t.occurrence=t.occurrence.split("_").reverse().join("_"),
    t=>t.sharing[0].receivers.pop(),
    t=>t.sharing=[],
    t=>t.scope="quote",
    t=>{for(const row of t.bindings)row.predicate=[99,100,999];t.sharing.push({role:"predicate",donor:[99,100,999],receivers:[999]})},
    t=>{t.bindings[0].predicate=t.bindings[0].field;t.sharing.push({role:"predicate",donor:t.bindings[0].field,receivers:[1]})},
    t=>t.search={state:"limit",complete:false,states:1},
  ];
  for(const mutate of corruptions){
    const copy=structuredClone(trace);
    mutate(copy);
    const bad=run([copy]);
    assert(!bad.relations[0].recognized&&bad.extra.length===1,"accepted contaminated receipt: "+mutate);
  }
  const multiple=structuredClone(gold);
  for(const m of multiple.relations[0].members)m.condition=["in","winter"];
  // 'in' occurs inside 'winter', so address the first occurrence explicitly.
  for(const m of multiple.relations[0].members)m.condition[0]={text:"in",occurrence:1};
  const allConditions=compile(md,blocks,multiple);
  assert.equal(diagnose(md,allConditions,[trace]).relations[0].recognized,false);
  const interrupted={...trace,search:{state:"limit",complete:false,states:0,solutions:0}};
  assert.equal(assess(md,answer,interrupted).step,3);
  assert.equal(assess(md,answer,{...interrupted,search:{...interrupted.search,states:4,solutions:1}}).step,4);
  const unannotated=structuredClone(gold);
  delete unannotated.relations[0].members[0].condition;
  assert(compile(md,blocks,unannotated)[0][0].missing.length);
  assert.throws(()=>address(md,blocks,"12"));
  assert.throws(()=>address(md,blocks,{start:-1,end:2}));
  assert.throws(()=>address(md,blocks,{text:"12",occurrence:3}));
  assert.deepEqual(address("aaa",blocks,{text:"aa",occurrence:2}),[0,1,3]);
  assert.equal(run([trace,trace]).extra.length,1);
  assert.equal(diagnose(md,[...readings,...readings],[trace]).relations.filter(r=>r.recognized).length,1);
  assert.equal(assign([[{path:0},{path:1}],[{path:0}]]).size,2);
  const refused={...trace,interpretation:"suggested",authorization:"refused",generated:0,probed:0,fit:0,chosen:0,shown:0};
  const doc={id:"a",lang:"en",md,gold,readings,missing:[]};
  assert.equal(score(doc,{reports:[[trace,trace]]}).diagnostics.extra.length,1,"a repeated approval on one page is an extra");
  const repeated=score(doc,{reports:[[{...trace,shown:0}],[trace]]});
  assert.equal(repeated.diagnostics.extra.length,0);
  assert.equal(repeated.diagnostics.relations[0].visible,true);
  const evaluated=score(doc,{reports:[[{...trace,alternatives:[refused,trace]}]]});
  const r=evaluated.diagnostics.relations[0];
  assert.deepEqual(r.alternatives.map(p=>p.firstLoss),["confirmation","visible"]);
  const split=bindings.map(b=>({...refused,occurrence:range(b.value),bindings:[b]}));
  assert.equal(run(split).relations[0].firstLoss,"solution");
  const denied={...evaluated,decision:"forbid",paths:[],diagnostics:diagnose(md,[],[])};
  assert.equal(totals([evaluated,denied],true).thresholdMet,true);
  assert.equal(totals([evaluated],true).thresholdMet,false);
  assert.equal(totals([denied],true).precision,null);
  assert.equal(totals([denied],true).thresholdMet,false);
  assert.equal(totals([{...denied,paths:[trace],diagnostics:diagnose(md,[],[trace])}],true).forbidden,1);
  assert.equal(totals([{...evaluated,unannotated:true},denied],true).expected,0);
  for(const [i,k] of ["generated","probed","fit","chosen","shown"].entries()){
    const h={...trace,[k]:0};
    assert.equal(run([h]).relations[0].firstLoss,steps[6+i]);
  }
  // The two registered interpretations must be compared as whole assignments.
  const other=structuredClone(members);
  for(const row of other){row.condition=null;row.denominator=null}
  const variants=compile(md,blocks,{...gold,relations:[{members,alternatives:[{members:other}]}]});
  const second=structuredClone(trace);
  second.sharing=second.sharing.filter(x=>x.role==="field");
  for(const row of second.bindings){delete row.condition;delete row.denominator}
  assert.equal(diagnose(md,variants,[second]).relations[0].answer,1);
  second.bindings[1].condition=bindings[1].condition;
  assert.equal(diagnose(md,variants,[second]).relations[0].recognized,false);
}
test();
strictTest();
const args=process.argv.slice(2);
if(!args.length){
  console.log("Legacy controls and source-v1 corruption, assignment, attribution, first-loss and denominator controls passed.");
}else{
  const validate=args[0]==="--validate-only";
  const [directory,output,flag,baseline]=validate?args.slice(1):args;
  assert(directory&&(validate?args.length===2:args.length===2||args.length===4&&flag==="--baseline"&&baseline),
    "usage: reading-matched.mjs --validate-only DIR | DIR OUTPUT [--baseline FILE]");
  const dataset=load(directory,await sourceOwners());
  const {version,sources,key,docs}=dataset;
  if(validate){
    const incomplete=docs.flatMap(d=>d.missing.length?[{id:d.id,missing:d.missing}]:[]);
    console.log(JSON.stringify({version,sources,key,incomplete,documents:perLanguage(docs,rows=>({
      count:rows.length,allow:rows.filter(d=>d.gold.decision==="allow").length,forbid:rows.filter(d=>d.gold.decision==="forbid").length,
      unclear:rows.filter(d=>d.gold.decision==="unclear").length,expected:rows.reduce((n,d)=>n+d.readings.length,0)
    }))}));
    if(incomplete.length)process.exitCode=1;
  }else{
    const file=join(output,"matched.json");
    assert(!existsSync(file),"output already exists");
    const {harness}=await import("./acceptance-v5-view.mjs");
    const h=await harness();
    try{
      const rows=[];
      for(const doc of docs)rows.push(score(doc,await observe(h.page,doc.md)));
      assert.deepEqual(h.errors,[]);assert.deepEqual(h.requests,[]);
      const report=reportFor(dataset,rows);
      if(baseline)report.baseline=compareBaseline(report,baseline);
      mkdirSync(output,{recursive:true});
      writeFileSync(file,JSON.stringify(report,null,2),{flag:"wx"});
      console.log(JSON.stringify(report.summary));
    }finally{await h.browser.close()}
  }
}
