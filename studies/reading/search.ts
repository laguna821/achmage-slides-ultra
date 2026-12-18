import {measureSurface,type MeasureContext,type Optics} from "./surface";
import {flexSlots,retainPeers} from "./prose/rhythm";
import {resolution} from "./prose/resolution";
import {projectedRelation} from "./proseViews";
import {focusLoss} from "./editorial";
import {preferLedger} from "./sourcegrid";
import {reserveProbes,proseCost} from "./reserve";
import {footprint,readPath,type RoutePolicy,type RouteSummary} from "./spread";
import { type Choice, type Edge } from "../document/planner";
import { geometry } from "../section/measure";
import {feedback,opportunities} from "./opportunity";
const priority=(a:Choice,b:Choice)=>(b.retained??0)-(a.retained??0)||Number(!!b.figure)-Number(!!a.figure)||b.end-a.end||b.benefit-a.benefit||a.cost-b.cost||
  (a.shape<b.shape?-1:a.shape>b.shape?1:0)||compare(a.intent?.key??"",b.intent?.key??"")||compare(a.html,b.html);
const compare=(a:string,b:string)=>a===b?0:a<b?-1:1;
const distinct=(a:Choice[],key:(x:Choice)=>string|number)=>{
  const seen=new Set<string|number>();
  return a.filter(x=>{const k=key(x);if(seen.has(k))return false;seen.add(k);return true});
};
// The opportunity budget belongs to the start position. A large family of
// point sizes must never crowd all other boundaries out of the search.
export function selection(input:Choice[],rows?:Choice[][],semantic=false,limit=64){
  const ranked = distinct(input.slice().sort(priority),x=>x.end+"|"+(semantic?x.intent?.key??"":"")+"|"+x.html);
  const purposes=semantic?distinct(ranked.filter(x=>x.intent),x=>x.intent!.key):[];
  const complete=semantic?ranked.filter(c=>c.intent?.hierarchy?.status==="resolved"&&c.shape.startsWith("s51-tree-")):[];
  const full=complete.filter(c=>c.end===complete[0].end);
  const families=distinct(full,c=>c.extent?.family??c.shape).slice(0,2);
  const floors=families.map(first=>full.filter(c=>c.extent?.family===first.extent?.family)
    .reduce((a,b)=>(a.extent?.em??0)<=(b.extent?.em??0)?a:b));
  const whole=[...new Set([...families,...floors])];
  const rights=rows?opportunities(ranked):[];
  // One representation per independently licensed occurrence before cosmetic repeats.
  // The remaining probes retain the existing page-boundary and width coverage.
  const protectedChoices=semantic?distinct(ranked.filter(x=>x.figure?.license?.ok),x=>
    x.figure!.license!.sourceOccurrenceId).slice(0,3):[];
  // Represent actual end points and covered decisions before the second
  // size of a template. Native trials use the same slots as custom pages.
  const ranges=semantic?distinct(ranked,x=>JSON.stringify([x.end,x.intent?.hierarchy?.scope?.obligations?.map(o=>o.id)])):[];
  const native=ranked.filter(c=>c.shape==="native-source").slice(0,2);
  const inPlace=semantic?ranked.filter(x=>x.shape.startsWith("editorial-")):[];
  const relations=semantic?[
    inPlace.find(c=>c.shape==="editorial-comparison"),
    ranked.find(c=>c.shape.startsWith("prose-")),
    inPlace.find(c=>c.shape==="editorial-linked-list")
  ].filter((c):c is Choice=>!!c):[];
  const passages=semantic?distinct(ranked.filter(c=>c.shape.startsWith("passage-")),c=>c.shape):[];
  const keyRanges=distinct([...inPlace,...native,...ranges],x=>x.end);
  // Give a whole, legible proof a trial before spending the budget on
  // partial variants. The selector never grants itself a passing verdict.
  const completeProof=ranked.filter(c=>c.intent?.readingGroups?.some(o=>o.start===c.start&&o.end===c.end)&&
    (!c.extent||c.extent.em>=c.extent.floor));
  const proofSeats=distinct(completeProof,c=>c.shape).slice(0,2);
  const saved=ranked.filter(c=>c.retained).slice(0,2);
  // Give one distinct, source-preserving composition a real fit test.
  // Keep the remaining slots for other ends, sizes and licensed marks.
  const neutral=semantic?ranked.find(c=>!c.figure&&/^s51-(even|siblings|first|last|split|preface|pair|mix|board|stack)$/.test(c.shape)):undefined;
  const readingForms=semantic?distinct(ranked.filter(x=>x.composition||x.shape==="editorial-examples"),
    x=>x.shape==="editorial-examples"?x.shape:x.composition?.source??"").slice(0,3):[];
  const prioritySeats=[...saved,...relations,...readingForms,...inPlace.slice(0,1),...proofSeats,...native.slice(0,1),
    ...(neutral?[neutral]:[]),...passages,...keyRanges.slice(0,3),...inPlace.slice(1,3)];
  const bounded=[...new Set([...prioritySeats,...families,...rights,...protectedChoices,...ranges,...native,...whole,...purposes,...distinct(ranked,x=>x.end),...distinct(ranked,x=>x.shape),...ranked])].slice(0,limit).sort(priority);
  const bonded=semantic?distinct(bounded.filter(c=>c.shape.startsWith("s51-message")),c=>c.shape).slice(0,2):[];
  const representatives=[...prioritySeats,...families,...rights,...protectedChoices,...ranges.slice(0,3),...native.slice(0,1),...floors,...bonded];
  const probes=[...new Set([...representatives,
    ...purposes.filter(c=>bounded.includes(c)).slice(0,3),
    ...(rows?reserveProbes(bounded,rows):[]), ...bounded.slice(0,2), ...distinct(bounded,c=>c.end).slice(0,3),
    ...distinct(bounded,c=>c.shape).slice(0,3), ...bounded.slice().sort((a,b)=>a.end-b.end||priority(a,b)).slice(0,1),
    ...bounded
  ])].filter(c=>bounded.includes(c)).slice(0,8);
  return {considered:bounded.length,probes,bounded};
}
// Only mixed paths need an undo journal. Consecutive measured candidates
// are already atomic in stageTask. Native look-ahead can coalesce adjacent
// reservations, so begin at the first block it might actually consume.
export function reopenWindows(path:readonly Edge[],gaps:ReadonlySet<number>|undefined,fences:ReadonlySet<number>){
  const windows=new Map<number,number>();
  if(!gaps?.size)return windows;
  let start=0,native=false;
  for(const [i,edge] of path.entries()){
    const prev=path[i-1],at=edge.start;
    if(!prev||prev.end!==at||fences.has(at)||(!gaps.has(at)&&(edge.html||prev.html))){
      start=at;native=false;
    }
    if(!edge.html)native=true;
    else if(native&&gaps.has(at))windows.set(start,edge.end);
  }
  return windows;
}

// Do not publish half of a connected reading task. Advance only over an
// authored bond and measured neighbours. Native pages and locks are fences.
// A failed proof drops all drafts (including figure occurrence counters).
export async function stageTask<T>(first:Edge,selected:Map<number,Edge>,keep:ReadonlySet<number>|undefined,
  fences:ReadonlySet<number>,initial:T,stage:(e:Edge,prior:T,index:number)=>Promise<T|undefined>){
  const ready:Array<{edge:Edge;value:T}>=[];
  let previous=initial;
  for(let e:Edge|undefined=first;e?.html;){
    const value=await stage(e,previous,ready.length);
    if(value===undefined)return {ready:[],failed:e};
    ready.push({edge:e,value});previous=value;
    if(e.end<=e.start||fences.has(e.end)||!keep?.has(e.end))break;
    e=selected.get(e.end);
  }
  return {ready,failed:undefined};
}

export type SurfaceCost={domTrials?:number;states?:number;nativeTrials?:number;resumes?:number;unmeasured?:number;route?:RouteSummary;excluded?:Record<string,number>;generated:number;shortlist:number;probes:number;rejected:number;carry:number;final:number;committed:number};
export type ReviewSearch=Pick<RoutePolicy,'obligations'|'fences'|'measuredOnly'>&{
  refine?:MeasureContext["refine"];
  observe?:(start:number,end:number,node:HTMLElement)=>Optics[];
  assess:(choice:Choice,area:HTMLElement)=>NonNullable<Edge["verdict"]>;
  track?:(start:number,end:number,node:HTMLElement)=>string|undefined;
  keep:Set<number>;
  realize?:(runs:(Pick<Edge,"start"|"end"|"pageEnds"|"verdict"|"continuation">&{
    focusLoss?:number;proseCost?:number;sheets?:import("./physical").Sheet[]
  })[],prior:string[])=>Edge[];
  reject?:(failed:Edge,prior:string[],restart?:number)=>Edge[];
};
export function allocate(rows:Choice[][],history:string[],probe:(html:string,start:number)=>number|undefined,
  breaks:number[],coupled:number[],area:HTMLElement,density:string,receipts:SurfaceCost[]=[],semantic=false,ledger?:import("./intent").ReadingLedger,review?:ReviewSearch){
  const graph=rows.map((row,i)=>{
    const {probes:stock,considered:originalCount,bounded}=selection(row,density==="dense"?rows:undefined,semantic,review?.measuredOnly?63:64);
    const probes=review?.measuredOnly?flexSlots(stock,Math.min(7,stock.length+63-originalCount)):stock;
    const considered=originalCount+probes.length-stock.length;
    const options:(Edge & {foot?:string;aligned?:boolean})[]=[];
    const receipt:SurfaceCost={generated:row.length+probes.length-stock.length,shortlist:considered,probes:0,rejected:0,carry:0,final:0,committed:0};
    receipts[i]=receipt;
    // The last slot belongs to the real native layout and its continuation sheets.
    for(const proposal of review?.measuredOnly?probes.slice(0,7):density==="dense"?feedback(probes,bounded,()=>options.length):probes){
      if(proposal.shape==="native-source")receipt.nativeTrials=(receipt.nativeTrials??0)+1;
      else receipt.probes++;
      ledger?.count(proposal,"probed");
      const surface=measureSurface(proposal,{area,probe,observe:review?.observe,refine:review?.refine,
        count:()=>{receipt.domTrials=(receipt.domTrials??0)+1}});
      if(!surface)continue;
      const {choice:c,fill,optics}=surface;
      const live=geometry(area);if(!live)continue;
      const readable=review?.measuredOnly?projectedRelation(c,area):undefined;
      if(readable===false)continue;
      const verdict=review?.assess(c,area);
      if(verdict?.status==="violation"){
        const excluded=receipt.excluded??={};
        for(const code of verdict.reasons)excluded[code]=(excluded[code]??0)+1;
        continue;
      }
      ledger?.count(c,"fit");
      const desired=density==="dense"?.53:density==="sparse"?.19:.38;
      const voidCost=c.shape==="editorial-turn"||readable?0:Math.round(145*Math.max(0,desired-fill));
      const boundary=(coupled.includes(c.end)?86:0)-(breaks.includes(c.end)?8:0);
      const emphasis=density==="sparse"&&c.end-i>3?16*(c.end-i-3):0;
      const reading=review?.measuredOnly?proseCost(area):0;
      // Count the reading quality of each source block once. A flat
      // per-slide reward would favour splitting an identical treatment.
      // Credit only a proved relation whose separate targets survived
      // measurement. Equal spans of styled text get no automatic credit.
      const quality=live.cost+c.cost+voidCost+emphasis-Math.min(c.benefit,138)-(readable?48:0);
      const cost=(review?quality*(c.end-i):139+quality)+boundary+reading;
      const aligned=c.shape.startsWith("record")||c.shape.startsWith("registry")||c.shape==="table";
      const foot=review?.track?.(c.start,c.end,area)??footprint(area,!!review,review?.measuredOnly?c.intent:undefined);
      options.push({...c,cost,optics,measured:probes.length,considered,foot,aligned,
        ...(review?{verdict,pageEnds:[c.end],focusLoss:c.intent?focusLoss(c.intent,area):0}:{})});
    }
    const tested=receipt.probes+(receipt.nativeTrials??0);
    receipt.rejected=tested-options.length;
    receipt.unmeasured=Math.max(0,row.length-tested);
    for(const edge of options)edge.measured=tested;
    if(!review?.measuredOnly)options.push({start:i,end:i+1,shape:"",cost:options.some(x=>x.figure)?215:options.length?112:0,
      ...(review?{verdict:{status:"unknown" as const,risk:0,reasons:["native-pending"]}}:{})});
    return preferLedger(resolution(retainPeers(options),density));
  });
  let active:Edge[]=[];
  let incomplete=false;
  const observations=new Map<number,Set<string>>();
  function route(prior:string[],restart=0){
    // Replay only the frozen prefix in the state machine. Its already
    // counted source duties and last intent matter even if footprints agree.
    const fixed=new Map(active.filter(x=>x.end<=restart).map(x=>[x.start,x]));
    const complete=!restart||[...fixed.values()].some(x=>x.end===restart);
    const options=restart&&complete?graph.map((r,i)=>i<restart?[fixed.get(i)].filter((e):e is Edge=>!!e):r):graph;
    const protectUncertain=review?.measuredOnly||review?.obligations!==undefined&&density!=="sparse";
    const path=readPath(options,complete?history:prior,complete?0:restart,{
      ...(restart&&complete?{resume:{at:restart,prior}}:{}),
      documentRhythm:!review,measuredOnly:review?.measuredOnly,
      ...(protectUncertain?{}:{compact:false}),
      keep:review?.keep,obligations:review?.obligations,fences:review?.fences,
      requireReceipt:!!review?.obligations?.length,
      summary:r=>{const row=receipts[restart];if(row){row.route=incomplete||receipts.some(c=>c.unmeasured)?{...r,exact:false}:r;row.states=Math.max(row.states??0,r.states)}}
    });
    if(path.length)active=path;
    return path.filter(e=>e.start>=restart);
  }
  // Realized runs come from the same native paginator that will be used
  // on replay. Replace only a reservation that was actually consumed.
  // Neither unmeasured alternatives nor stale receipts are promoted.
  if(review)review.realize=(runs,prior)=>{
    if(review.measuredOnly){
      // An overlapping native slice is indivisible. No unobserved original
      // can advance the search or take credit for a hypothetical page.
      for(const run of runs){
        const {start,end,pageEnds,verdict}=run;
        if(!verdict||!Number.isInteger(start)||start<0||end<=start||end>graph.length||
          !pageEnds?.length||pageEnds.at(-1)!==end||
          pageEnds.some((v,i)=>!Number.isInteger(v)||v<=start||v>end||i>0&&v<pageEnds[i-1])||
          [...review.fences??[]].some(k=>k>start&&k<end))continue;
        const r=receipts[start];
        if(r.probes+(r.nativeTrials??0)>=8||r.shortlist>=64){incomplete=true;continue}
        r.generated++;
        r.shortlist++;
        r.nativeTrials=(r.nativeTrials??0)+1;
        if(verdict.status==="violation"){r.rejected++;continue}
        const measured={start,end,shape:"native-measured",cost:run.proseCost??0,
          continuation:run.continuation,foot:run.sheets?.at(-1)?.foot,sheets:run.sheets,verdict,pageEnds,focusLoss:run.focusLoss??0};
        graph[start].push(measured);
      }
      return route(prior);
    }
    let changed=false;
    if(!runs.length){
      if(active.some(e=>!e.html)&&receipts[0]?.route)receipts[0].route.exact=false;
      return [];
    }
    // A refresh is a single generation. If a carried or interrupted sheet
    // cannot be priced, older prices for it must not certify a new route.
    const witnessed=active.filter(e=>e.shape==="native-measured");
    if(witnessed.some(e=>!runs.some(r=>r.start<=e.start&&r.end>=e.end&&
        r.pageEnds?.at(-1)===r.end&&r.verdict&&r.verdict.status!=="protected"))){
      incomplete=true;
      if(receipts[0]?.route)receipts[0].route.exact=false;
      return [];
    }
    for(const run of runs){
      const {start,end,pageEnds}=run;
      if(!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<=start||end>graph.length||
          !pageEnds?.length||pageEnds.at(-1)!==end||pageEnds.some((v,i)=>!Number.isInteger(v)||
            v<=start||v>(end)||i>0&&v<pageEnds[i-1])||
          run.verdict?.status==="protected")continue;
      if(Array.from(review.fences??[]).some(at=>at>start&&at<end))continue;
      if(run.verdict?.status==="violation"||run.sheets?.some(s=>s.verdict.status==="violation")){
        const row=graph[start],at=row.findIndex(x=>x.shape==="native-measured"||x.verdict?.reasons?.[0]==="native-pending");
        if(at>=0){
          row.splice(at,1);
          changed=true;
          if(receipts[0]?.route)receipts[0].route.exact=false;
        }
        continue;
      }
      // Keep every proved page break addressable. Repeated terminal
      // positions are fragments of one block, never a new entry point.
      let from=start;
      for(let j=0;j<pageEnds.length;){
        const to=pageEnds[j],first=j;
        while(j<pageEnds.length&&pageEnds[j]===to)j++;
        const row=graph[from],expense=receipts[from];
        const slot=row.findIndex(x=>x.shape==="native-measured"||x.verdict?.reasons?.[0]==="native-pending");
        if(slot>=0){
          const pieces=run.sheets?.slice(first,j).map(x=>x.verdict);
          const verdict:Edge["verdict"]=pieces?.length?{
            status:pieces.every(x=>x.status==="pass")?"pass":"unknown",
            risk:pieces.reduce((n,x)=>n+x.risk,0),
            reasons:[...new Set(pieces.flatMap(x=>x.reasons))],
            satisfied:pieces.length===1?pieces[0].satisfied:[]
          }:run.verdict;
          const next={start:from,end:to,pageEnds:pageEnds.slice(first,j),cost:(run.proseCost??0)*(to-from)/(end-start),shape:"native-measured",
            continuation:run.continuation,foot:run.sheets?.[j-1]?.foot,verdict};
          const signature=JSON.stringify(next);
          if(signature!==JSON.stringify(row[slot])){
            const seen=observations.get(from)??new Set<string>();
            if(seen.has(signature)||expense.probes+(expense.nativeTrials??0)>=8){
              // The live pagination remains authoritative. A stale price
              // must not trigger another replay or certify an optimum.
              incomplete=true;
              if(receipts[0]?.route)receipts[0].route.exact=false;
              return [];
            }
            seen.add(signature);observations.set(from,seen);
            expense.nativeTrials=(expense.nativeTrials??0)+1;
            row[slot]=next;
            changed=true;
          }
        }
        from=to;
      }
    }
    return changed?route(prior):[];
  };
  if(review)review.reject=(failed,prior,restart=failed.start)=>{
    const row=graph[failed.start],index=row.indexOf(failed);
    if(index<0||!failed.html||!Number.isInteger(restart)||restart<0||restart>failed.start)return [];
    row.splice(index,1);
    const r=receipts[restart];if(r)r.resumes=(r.resumes??0)+1;
    return route(prior,restart);
  };
  // The first pass only prices the direct candidates. Commit no path
  // until the source paginator has submitted its actual page ranges.
  return review?.measuredOnly?[]:route(history);
}
