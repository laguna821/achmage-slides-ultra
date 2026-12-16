import assert from "node:assert/strict";
import {build} from "esbuild";
import {harness} from "./acceptance-v5-view.mjs";
import {table} from "./atlas-fixtures.mjs";
import fs from "node:fs";
import path from "node:path";

const source = await build({stdin:{resolveDir:process.cwd(),contents:[
  'export {selection,allocate,stageTask} from "./studies/reading/search"',
  'export {taskGaps} from "./studies/reading/task-tree"',
  'export {slideIntent} from "./studies/reading/slide-intent"',
  'export {readPath,footprint} from "./studies/reading/spread"',
].join("\n")},plugins:[{name:"test-host",setup(b){
  b.onResolve({filter:/^obsidian$/},()=>({path:"test",namespace:"host"}));
  b.onLoad({filter:/.*/,namespace:"host"},()=>({contents:"export class PluginSettingTab{};export class Setting{};export class Notice{};export const normalizePath=x=>x;export class TFile{};export const requestUrl=()=>{throw Error('remote request')}"}));
}}],footer:{js:"//# sourceURL=page-routing-test.js"},bundle:true,format:"esm",platform:"node",write:false});
const api=await import("data:text/javascript;base64,"+Buffer.from(source.outputFiles[0].contents).toString("base64"));
const failures=[];
function check(name,test){
  try{test();console.log("PASS",name)}catch(error){failures.push(name);console.error("FAIL",name,error.message.slice(0,210))}
}
const one=(key,extra={})=>({start:0,end:1,cost:0,benefit:1,shape:"same",html:"same",intent:{key,purpose:"comparison",status:"resolved",keep:[],boundaries:[],reasons:[],primary:[]},...extra});
const a=one("both"),b=one("last");
check("the order of bands and the aligned columns inside them matter",()=>{
  function layout(...rows){
    const children=rows.flatMap((widths,i)=>{
      let left=0;
      return widths.map(width=>{
        const b={top:i*100,bottom:i*100+80,left,right:left+width,width,height:80};
        left=b.right+10;
        return {getBoundingClientRect:()=>b};
      });
    });
    return {querySelectorAll:()=>[{children}]};
  }
  const before=layout([1010],[500,500]),after=layout([500,500],[1010]);
  assert.equal(api.footprint(before),api.footprint(after));
  const seen=[before,after,layout([500,500]),layout([330,330,330]),
    layout([330,330,330],[180,180,180,440]),layout([600,190,200])].map(x=>api.footprint(x,true));
  assert.equal(new Set(seen).size,6);
  assert.equal(api.footprint(layout([1010],[502,498]),true),seen[0]);
});
check("identical surfaces retain distinct reading obligations",()=>{
  for(const row of [[a,b],[b,a]]) assert.deepEqual(api.selection(row,undefined,true).probes.map(x=>x.intent.key),["both","last"]);
  assert.equal(api.selection([a,b],undefined,false).probes.length,1);
});
check("unrelated cosmetic variants cannot use up the reading budget",()=>{
  const variants=Array.from({length:100},(_,i)=>one("both",{html:"html-"+i,benefit:60+i}));
  const s=api.selection([...variants,b],undefined,true);
  assert(s.probes.some(x=>x.intent.key==="last"));
  assert(s.probes.length<=8&&s.considered<=64);
});
check("wrong focus loses even when it fits with lower cost",()=>{
  const wrong=one("both",{cost:-10000,verdict:{status:"violation",risk:0}});
  assert.equal(api.readPath([[wrong,b]],[])[0],b);
});
check("protected evidence and essential qualifications survive a cheap cut",()=>{
  const broken=one("both",{cost:-10000,breaksObligation:true});
  const together=one("both",{end:2,cost:10});
  assert.deepEqual(api.readPath([[broken,together],[{...b,start:1,end:2}]],[]),[together]);
});
check("reading burden beats a denser page of competing highlights",()=>{
  const busy=one("both",{cost:-120,verdict:{status:"pass",risk:3}});
  const clear=one("both",{cost:20,verdict:{status:"pass",risk:0}});
  assert.deepEqual(api.readPath([[busy,clear]],[]),[clear]);
});
check("unresolved source is not a reason to give up a measured sibling family",()=>{
  const hooks={assess:()=>({status:"unknown",risk:11,reasons:["unresolved-intent"]}),keep:new Set([1])};
  const area={querySelector:()=>null,querySelectorAll:()=>[]};
  const family=one("family",{end:2,shape:"s51-siblings",html:"family",benefit:136});
  const path=api.allocate([[family],[]],[],()=>.68,[],[1],area,"dense",[],true,undefined,hooks);
  assert.equal(path[0].html,"family");
});
check("one intact uncertain family does not pay a new debt for every source child",()=>{
 const text={status:"unknown",reasons:["unresolved-intent"],risk:11};
 const whole=one("family",{end:3,cost:140,verdict:text});
 const short=one("part",{cost:1,verdict:text});
 const more=one("next",{start:1,end:3,cost:5,verdict:text});
 assert.deepEqual(api.readPath([[short,whole],[more],[]],[]),[whole]);
});
check("equally scoped unverifiable evidence never wins on price",()=>{
  const safe=one("main",{cost:100,verdict:{status:"pass",risk:0,reasons:[]}});
  for(const reason of ["primary-unobserved","evidence-owner-ambiguous","native-pending","anchor-ambiguous"]){
    const weak=one("main",{cost:99,verdict:{status:"unknown",risk:reason==="native-pending"?0:11,reasons:[reason]}});
    assert.equal(api.readPath([[weak,safe]],[])[0],safe,reason);
  }
});
check("a fully measured fragment cannot displace its larger safe context just by being resolved",()=>{
  const whole=one("group",{end:2,cost:10,verdict:{status:"unknown",risk:11,reasons:["unresolved-intent"]}});
  const fragment=one("title",{cost:135,verdict:{status:"pass",risk:0}});
  const tail=one("tail",{start:1,end:2,cost:135,verdict:{status:"unknown",risk:11,reasons:["unresolved-intent"]}});
  assert.deepEqual(api.readPath([[fragment,whole],[tail]],[]),[whole]);
});
check("reopening the affected suffix never remeasures rejected surfaces",()=>{
  let count=0;
  const hooks={assess:()=>({status:"pass",risk:0,reasons:[]}),keep:new Set()};
  const area={querySelector:()=>null,querySelectorAll:()=>[]};
  const choices=[one("both",{html:"one",benefit:130}),one("last",{html:"two",benefit:124})];
  const first=api.allocate([choices],[],()=>{count++;return .92},[],[],area,"adaptive",[],true,undefined,hooks);
  assert.equal(first[0].html,"one");
  const next=hooks.reject(first[0],[]);
  assert.equal(next[0].html,"two");
  const fallback=hooks.reject(next[0],[]);
  assert.equal(fallback[0].html,undefined);
  assert.equal(count,2);
});
check("a proven whole task beats a less expensive split but cannot purchase a violation",()=>{
  const whole=one("whole",{end:2,html:"whole",completesTask:true,cost:300,verdict:{status:"pass",risk:0}}),tail={...b,start:1,end:2};
  assert.deepEqual(api.readPath([[a,whole],[tail]],[]),[whole]);
  assert.deepEqual(api.readPath([[a,{...whole,verdict:{status:"violation",risk:0}}],[tail]],[]),[a,tail]);
  assert.deepEqual(api.readPath([[a,{...whole,completesTask:false}],[tail]],[]),[a,tail]);
});
check("a wider proven page must not be split to earn credit for a smaller intact task",()=>{
  const pass={status:"pass",risk:0};
  const joined=one("all",{end:3,html:"overview",cost:8,verdict:pass});
  const bonded=one("two",{end:2,html:"small",completesTask:true,cost:5,verdict:pass});
  const orphan=one("last",{start:2,end:3,html:"orphan",cost:110,verdict:pass});
  for(const row of [[joined,bonded],[bonded,joined]]){
    assert.deepEqual(api.readPath([row,[],[orphan]],[]),[joined]);
    assert.deepEqual(api.readPath([[{...joined,verdict:{status:"violation"}},bonded],[],[orphan]],[]),[bonded,orphan]);
  }
});
check("hierarchy gets a fit probe before cosmetic sizes even when a local graphic is eligible",()=>{
  const whole=one("whole",{shape:"s51-tree-join",html:"join",end:4,benefit:2,
    intent:{...a.intent,hierarchy:{status:"resolved"}}});
  const variants=Array.from({length:51},(_,i)=>one("fig"+i,{html:"x"+i,benefit:100+i,shape:"g"+i,figure:{}}));
  for(const row of [[...variants,whole],[whole,...variants.reverse()]]){
    const p=api.selection(row,undefined,true);
    assert.ok(p.probes.includes(whole));
    assert.ok(p.probes.length<=8&&p.considered<=64);
  }
});
check("a failed successor can reopen a previous measured edge without crossing the frozen prefix",()=>{
  const hooks={assess:()=>({status:"pass",risk:0,reasons:[]}),keep:new Set()};
  const area={querySelector:()=>null,querySelectorAll:()=>[]};
  let calls=0;
  const start=one("start",{html:"start",benefit:130});
  const second=one("second",{start:1,end:2,html:"second",benefit:130});
  const wider=one("both",{start:1,end:3,html:"wider",benefit:35});
  const last=one("last",{start:2,end:3,html:"last",benefit:130});
  const p=api.allocate([[start],[second,wider],[last]],[],()=>{calls++;return .95},[],[],area,"adaptive",[],true,undefined,hooks);
  assert.deepEqual(p.map(e=>e.html),["start","second","last"]);
  const repaired=hooks.reject(p[2],[],1);
  assert.deepEqual(repaired.map(e=>e.html),["wider"]);
  assert.equal(calls,4);
  assert.equal(hooks.reject(p[2],[],1).length,0);
});
{
  const b=(text,tag="p")=>({kind:"flow",html:"<"+tag+">"+text+"</"+tag+">"});
  const source={name:"Checks",blocks:[...["Moisture","Pressure","Heat"].flatMap(name=>[b(name,"h3"),b("Read the meter.")]),
    b("Conclusion: run all three checks."),b("Except on Sundays.")]};
  const actual=api.slideIntent(source,0,8);
  const gaps=api.taskGaps(source,new Set(actual.keep));
  const intro=one("evidence",{start:0,end:6}),tail=one("conclusion",{start:6,end:8});
  const group=new Map([[0,intro],[6,tail]]);
  const staged=await api.stageTask(intro,group,gaps,new Set(),0,async e=>e===tail?undefined:1);
  assert.equal(staged.failed,tail);
  assert.equal(staged.ready.length,0);
  assert.equal((await api.stageTask(intro,group,gaps,new Set([6]),0,async()=>1)).ready.length,1);
  const x=one("intro"),y=one("body",{start:1,end:2}),z=one("next",{start:2,end:3});
  const picked=new Map([[0,x],[1,y],[2,z]]),both=new Set([1,2]),none=new Set();
  const seen=[];
  const run=async(edge,before,offset)=>{
    seen.push([edge.start,before,offset]);
    return edge===y?undefined:before+1;
  };
  const result=await api.stageTask(x,picked,both,none,10,run);
  assert.equal(result.failed,y);
  assert.deepEqual(result.ready,[]);
  assert.deepEqual(seen,[[0,10,0],[1,11,1]]);
  const blocked=await api.stageTask(x,picked,both,new Set([1]),10,run);
  assert.equal(blocked.ready.length,1);
  assert.equal(blocked.ready[0].value,11);
  assert.equal((await api.stageTask(x,picked,none,none,10,run)).ready.length,1);
  console.log("PASS late rejection withholds earlier staged pages, preserving forced and independent boundaries");
}
if(process.argv.includes("--browser"))await browserChecks();
assert.deepEqual(failures,[]);
async function browserChecks(){
  const out=process.env.ASU_EVIDENCE||"build/slide-review";
  fs.mkdirSync(out,{recursive:true});
  const rows=["서울","부산","대전","제주"].flatMap((name,i)=>["2026-01","2026-02","2026-03"].map((month,j)=>[name,month,String([[84,105,133],[121,104,89],[70,102,94],[65,81,115]][i][j])]));
  const grid=table(["항목","월","신청(명)"],rows);
  const {page,browser,errors,requests}=await harness();
  try{
    const {runVisibleStructureProbes}=await import("./visible-structure-test.mjs");
    const kit=await build({stdin:{resolveDir:process.cwd(),contents:
      'export * from "./studies/reading/slide-verdict";export * from "./studies/section/visible-structure";export {measuredDecisions} from "./src/v3/decision";'},
      bundle:true,write:false,globalName:"surfaceProbeApi"});
    await page.addScriptTag({content:kit.outputFiles[0].text});
    const probes=await page.evaluate(runVisibleStructureProbes);
    fs.writeFileSync(path.join(out,"surface-probes.json"),JSON.stringify(probes,null,2));
    const snapshot=await page.evaluate(async ({grid,pair})=>{
      const vault={getName:()=>"Review-local",adapter:{getBasePath:()=>"local"}};
      const options={editable:true,livePreview:true,sourcePath:"Judgment.md"};
      const render=async(md,overrides={})=>{
        const deck=await compose(md,vault,{...defaults,externalImages:false,semanticSelection:"combined",density:"sparse",cacheLayouts:true,...overrides},{},options);
        return {storage:deck.layoutStats.storage,keys:deck.pageKeys,pages:deck.preview.pages.map(p=>{
          const doc=new DOMParser().parseFromString(p.html,"text/html");
          const f=p.selectionTrace?.find(x=>x.verified==="marks");
          const strokes=Array.from(doc.querySelectorAll("[data-series-panel]"),panel=>({
            label:panel.querySelector("text")?.textContent,
            widths:Array.from(panel.querySelectorAll("path[data-trace-start]"),el=>Number(el.getAttribute("stroke-width"))),
          }));
          return {review:p.slideReview,focus:f?.focus,recipe:f?.recipe,panels:strokes.length,strokes,edited:!!doc.querySelector(".accented"),
            text:doc.querySelector(".area")?.textContent};
        })};
      };
      const results=[];
      for(const heading of ["지역별 신청 추이","두 구간 모두 감소한 지역은 어디인가?","마지막 달에 감소한 지역은 어디인가?"]){
        results.push(await render("## "+heading+"\n\n"+grid));
      }
      const md="## 읽기 범위\n\n입력 원문을 보존한다.\n\n단, 긴급 접수 건은 제외한다.";
      const cold=await render(md),warm=await render(md),changed=await render(md,{tier3WashMode:"dark"});
      const edited=await render(md,{slideEdits:{"Judgment.md":{[cold.keys[0]]:{0:{accent:true}}}}});
      const restored=await render(md);
      const off=await render(md,{semanticSelection:"baseline"});
      const dual=await render("## Which category had the largest increase from before to after?\n\n"+pair);
      const conflicts=[];
      for(const md of ["## 사업 현황\n\n심사 대기 시간을 단축해야 한다.\n\n다음 분기 예산 증액을 승인해야 한다.",
          "## Project review\n\nWe must reduce waiting time.\n\nWe must approve the new budget."])conflicts.push(await render(md));
      const tied=await render("## Project review\n\nWe must reduce waiting time.\n\nFor example, applications wait seven days.\n\nExcept for emergency cases.");
      const a={fontChoice:"pretendard",tier3WashOpacity:10};
      const pending="## 두 구간 모두 감소한 지역은 어디인가?\n\n마지막 달에 감소한 지역은 어디인가?\n\n"+grid;
      const scoped=await render(pending);
      await render(md,a);
      const paintControl=await render(md,a);
      const paint=await render(md,{...a,tier3WashOpacity:17});
      const fontControl=await render(md,{...a,tier3WashOpacity:17});
      const font=await render(md,{fontChoice:"google",tier3WashOpacity:17});
      const region=await render("## 마지막 달에 감소한 지역은 어디인가?\n\n"+grid.replace("항목","지역"));
      const pairedProof=await render("## 심사 대기 시간\n\n시범사업 1차 접수의 총 처리 기간 10일 중 심사 대기는 7일이었다.\n\n| 단계 | 소요 기간 |\n| --- | ---: |\n| 접수 | 1일 |\n| 심사 대기 | 7일 |\n| 통보 | 2일 |\n\n단, 긴급 접수 건은 제외했다.");
      const firstSections="## 배경\n\n설명.\n\n## 승인\n\n근거를 점검해야 한다.";
      await render(firstSections);
      const shifted=firstSections.replace("설명.","처음 문단의 길이를 바꾼다.");
      const resumed=await render(shifted);
      const fresh=await render(shifted,{cacheLayouts:false});
      const host=document.createElement("section");
      host.style.cssText="width:1800px;background:white;color:black;position:absolute;top:0;left:0";
      document.body.append(host);
      const original=await compose("## Which category had the largest increase from before to after?\n\n"+pair,{}, {...defaults,semanticSelection:"combined",density:"sparse",externalImages:false,cacheLayouts:false},{},options);
      host.innerHTML="<style>"+original.preview.css+"</style>"+original.preview.pages[0].html;
      const marks=[...host.querySelectorAll("[data-compare-side]")][0].querySelectorAll("[data-vm]");
      const numericText=[marks[0],marks[1]].map(row=>row.querySelectorAll("text")[1]);
      const inspect=()=>surfaceProbeApi.measuredDecisions(host,false).reasons;
      const validPair=inspect();
      const dy=numericText.map(t=>t.getBoundingClientRect().top);
      numericText.forEach((t,i)=>t.style.transform="translateY("+((dy[1-i]-dy[i])/t.getScreenCTM().d)+"px)");
      const badPair=inspect();
      host.remove();
      const races=Array.from({length:7},(_,i)=>["2026-01","2026-02","2026-03"].map((m,j)=>["R"+(i+1),m,String((i*5+j*3)%36+10)])).flat();
      const contest="## 지역별 순위\n\n"+["항목|월|전환율(%)","---|---|---",...races.map(r=>r.join("|"))].map(r=>"|"+r+"|").join("\n");
      const film=await compose(contest,{}, {...defaults,semanticSelection:"combined",density:"sparse",cacheLayouts:false,externalImages:false},{},{captureVideoArtifact:true,sourcePath:"Static.md"});
      const filmDoc=new DOMParser().parseFromString(film.html,"text/html");
      const staticTrace={race:!!filmDoc.querySelector('[data-viz="ztd:barRace"]'),rows:filmDoc.querySelectorAll("tbody tr").length,
        reasons:film.slideReviews.flatMap(r=>r.reasons)};
      const many=await render("## Session register\n\n"+Array.from({length:33},(_,i)=>"- Entry "+String(i+1).padStart(2,"0")+" has its own distinct reference for display.").join("\n"));
      return {many,validPair,badPair,staticTrace,results,cold,warm,changed,off,dual,conflicts,tied,paint,font,paintControl,fontControl,scoped,edited,restored,region,pairedProof,resumed,fresh};
    },{grid,pair:table(["Name","Before","After"],[["North","50","57"],["Central","65","93"],["South","80","73"]])});
    fs.writeFileSync(path.join(out,"page-reviews.json"),JSON.stringify(snapshot,null,2));
    check("a real composed page carries its independent final verdict",()=>{
      const all=snapshot.results.flatMap(x=>x.pages);
      assert(all.length>=3&&all.every(x=>x.review?.status&&x.review.phase==="final"));
      assert(!JSON.stringify(all.map(p=>p.review)).includes("부산"));
      assert(snapshot.off.pages.every(p=>!p.review));
    });
    check("real chart emphasis covers exactly the requested answer set",()=>{
      assert.deepEqual(snapshot.results.map(x=>x.pages.find(p=>p.panels)?.focus?.count),[0,1,2]);
      assert(snapshot.results.every(x=>x.pages.every(p=>!p.recipe&&p.review?.status==="pass")));
      const observed=d=>d.pages.flatMap(p=>p.strokes).filter(s=>s.widths.some(w=>w>4))
        .map(s=>[s.label,s.widths.map(w=>Number(w>4))]);
      assert.deepEqual(snapshot.results.map(observed),[[],[["부산",[1,1]]],[["부산",[0,1]],["대전",[0,1]]]]);
      assert.deepEqual(observed(snapshot.region),observed(snapshot.results[2]));
    });
    check("different actions must separate and a qualification must stay with its claim",()=>{
      assert.deepEqual(snapshot.conflicts.map(d=>d.pages.length),[2,2]);
      assert.equal(snapshot.tied.pages.length,1);
    });
    check("the table obeys the local question when a parent asks about a different period",()=>{
      const p=snapshot.scoped.pages.find(p=>p.panels);
      assert.equal(p?.focus?.mode,"last");
      assert.equal(p?.focus?.count,2);
      assert.equal(p?.review?.status,"pass");
    });
    check("an approved pair is visible at the final width with a measured scale",()=>{
      assert(snapshot.dual.pages.some(p=>p.recipe==="before-after-two-up"&&p.review?.status==="pass"));
    });
    check("continued lists carry their own source slices and cover all input items once",()=>{
      const pages=snapshot.many.pages;
      assert(pages.length>1);
      const slices=pages.flatMap(p=>p.review?.slices??[]);
      assert.deepEqual(slices.flatMap(s=>Array.from({length:s.to-s.from},(_,i)=>s.from+i)),Array.from({length:33},(_,i)=>i));
      assert(pages.every(p=>!p.review.reasons.includes("peer-missing")));
    });
    check("a bar must keep its own visible number when only positions change",()=>{
      assert.deepEqual(snapshot.validPair,[]);
      assert(snapshot.badPair.includes("recipe:alignment"));
    });
    check("a static veto governs standalone and joined automatic comparison output",()=>{
      assert.equal(snapshot.staticTrace.rows,21);
      assert.equal(snapshot.staticTrace.race,false);
      assert(!snapshot.staticTrace.reasons.includes("veto:72"));
      assert(!snapshot.staticTrace.reasons.includes("peer-missing"));
    });
    check("manual edits refresh their own evidence and leave the cached source intact",()=>{
      assert(snapshot.edited.pages[0].edited);
      assert.equal(snapshot.edited.pages[0].review?.status,"protected");
      assert.deepEqual(snapshot.restored.pages,snapshot.cold.pages);
      assert.deepEqual(snapshot.resumed.pages,snapshot.fresh.pages);
    });
    check("a caption, original table and essential qualification share a measured page",()=>{
      const pages=snapshot.pairedProof.pages;
      assert.equal(pages.length,1);assert.equal(pages[0].review.status,"pass");
      assert(pages[0].text.includes("7일")&&pages[0].text.includes("제외했다"));
    });
    check("cache reuses matching evidence and invalidates changed paint",()=>{
      assert.equal(snapshot.warm.storage,"hit");
      assert.notEqual(snapshot.changed.storage,"hit");
      assert.equal(snapshot.paintControl.storage,"hit");
      assert.equal(snapshot.fontControl.storage,"hit");
      assert.notEqual(snapshot.paint.storage,"hit");
      assert.notEqual(snapshot.font.storage,"hit");
      assert.deepEqual(snapshot.cold.pages,snapshot.warm.pages);
      assert(snapshot.changed.pages.every(p=>p.review?.phase==="final"));
    });
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
  }finally{await browser.close()}
}
