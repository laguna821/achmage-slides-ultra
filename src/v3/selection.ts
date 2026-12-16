import type { ChartKind, DataProfile, VisualizationSpec } from "./profile";
import { dateKey, numeric, summaryRow } from "./profile";
import { permitsLength } from "../../studies/reading/unit-scale";
import { represented, seriesDomain } from "./domain";
import { pairedFocus, trendFocus } from "../../studies/reading/slide-intent";
import { alternatives, chartTypes, recipes } from "./selectionIndex";
import { evaluate, readingIntent, profileFacts, route, type Check } from "./decision";

export type SelectionMode = "baseline" | "rules" | "forms" | "combined";
export type TrendFocus = ReturnType<typeof trendFocus>;
export type RecipeCheck = {id:string; status:"complete"|"partial"|"unsupported"; missing:string[]};
export const comparisonBarWidth=176;
export type PairPlan = {row:number;maximum:number};
export type Option = VisualizationSpec & { facets?: boolean; pair?:PairPlan };
export type Decision = {
  ordered: Option[];
  rejected: { kind: ChartKind; reason: string; instead: string[] }[];
  question: string;
  checks?: Check[];
  advice?: string[];
  recipe?: keyof typeof recipes;
  recipeCheck?: RecipeCheck;
  focus?: TrendFocus;
  facts?:import("./decision").Facts;
};
const cmp = (a: string,b: string) => a < b ? -1 : a > b ? 1 : 0;
const shares = new Set<ChartKind>(["pie","donut","waffle","segmented"]);
const nonAdditive = /비율|점유율|평균|점수|확률|률|효율|퍼센트|percentage|rate\b|score|average|mean\b|ratio|index\b/i;
const whole = /구성비|점유율|비중|전체\s*(?:중|대비)|(?:market\s+)?share\b|part of (?:the )?(?:total|whole)|composition\b|% of total/i;
const additive = /매출|인원|금액|수량|건수|비용|대수|판매량|금액|인구|지출|예산|revenue|expenses?|budget|sales|units|volume|count|population/i;
const trend = /추이|추세|시계열|변화|trend|over time|trajectory/i;
const simultaneous = /겹쳐|한 축|동시점|교차점|overlay|intersection|same axis/i;
const split = /패턴|각각|소형|나눠|나누어|개별|각 그룹|그룹별|부서별|별도|separate|pattern|small multiples|by group|each series/i;
export function oneHop(start: readonly string[], graph = alternatives) {
  // The source is immutable. Never enqueue a newly returned neighbor.
  const original = new Set(start);
  return [...new Set([...original].flatMap(id=>graph[id]??[]))].filter(id=>!original.has(id)).sort(cmp);
}

function exactColumn(p:DataProfile,v:number) {
  const unit=p.head[v].match(/[（([]([^\])）]+)[)）\]]$/u)?.[1]??"";
  return p.rows.every((row,i)=>{
    const cell=numeric(row[v]);
    return !!cell&&cell.n===p.numbers[v][i]&&represented(row[v],cell.n)&&
      (!unit||!cell.unit||unit===cell.unit)&&(cell.unit||unit)===p.unit[v];
  });
}

export function facetSafe(p: DataProfile) {
  const o=p.observations, c=p.cols, v=c.value;
  if (!o || v==null || c.time==null || c.target!=null || c.rank!=null || c.total!=null || c.before!=null ||
      o.series.length<2 || o.series.length>6 || o.times.length<3 || o.times.length>16 ||
      o.series.length*o.times.length!==p.rows.length || o.times.some(t=>t.length>13) ||
      o.offsets.some((n,i)=>!Number.isFinite(n)||(i>0&&n-o.offsets[i-1]<.048)) ||
      o.series.some(([s,ids])=>!s.trim()||Array.from(s).length>15||ids.length!==o.times.length)) return false;
  const ys=p.numbers[v];
  if (!ys || ys.length!==p.rows.length || !ys.every(Number.isFinite) ||
      ys.some(n=>String(n).length>7) || Math.max(...ys)===Math.min(...ys)) return false;
  const group=c.label??c.group??c.region;
  if(group==null||!exactColumn(p,v))return false;
  const source=seriesDomain(p.rows,c.time,group,dateKey);
  if(!source||o.times.length!==source.times.length||o.per.length!==source.per.length||
     o.offsets.length!==source.offsets.length||o.series.length!==source.series.length)return false;
  return o.series.every(([name,ids],j)=>name===source.series[j][0]&&
    ids.every((id,i)=>id===source.series[j][1][i]))&&o.times.every((time,h)=>
    time===source.times[h]&&o.offsets[h]===source.offsets[h]&&o.per[h]?.length===source.series.length&&
    o.per[h].every((id,j)=>id===source.per[h][j]));
}

function obligations(id:string,proved:readonly string[]):RecipeCheck{
  const spec=recipes[id];
  const missing=spec.requires.filter(rule=>!proved.includes(rule));
  for(const step of spec.steps)if(!proved.includes("slot:"+step.slot))missing.push("slot:"+step.slot);
  return {id,missing,status:spec.support==="unsupported"?"unsupported":
    spec.support==="supported"&&!missing.length?"complete":"partial"};
}

const pairRecipe="before-after-two-up";
const pairEvidence=["same-items","same-order","comparable-units","comparable-maxima","nonnegative","exact-values","unique-change"];

function pairedPlan(p:DataProfile,heading:string):PairPlan|undefined {
  const {cols:c,head,rows,numbers,unit,sourceRoles}=p;
  const name=c.label??c.group, before=c.before, after=c.value;
  if(name==null||before==null||after==null||head.length!==3||rows.length<2||rows.length>6||
    sourceRoles[after]!=="value"||sourceRoles[before]!=="before"||unit[before]!==unit[after]||!permitsLength(unit[before])||
    !/^(?:이전|전|변경전|전년|before|previous)$/iu.test(head[before].replace(/\s/g,"").replace(/[（([].*$/,""))||
    !exactColumn(p,before)||!exactColumn(p,after))return;
  const width=(s:string)=>Array.from(s).reduce((w,ch)=>w+(/[a-z0-9.,]/u.test(ch)?12:19),0);
  if(rows.some(row=>width(row[name])>100||width(row[before])>83||width(row[after])>83)||
    [before,after].some(col=>width(head[col])>248))return;
  const a=Math.max(...numbers[before]),b=Math.max(...numbers[after]),maximum=Math.max(a,b);
  if(maximum<=0||Math.min(a,b)<maximum/2||
    [before,after].some(col=>numbers[col].some(x=>x<0||x>0&&x/maximum*comparisonBarWidth<2)))return;
  const focus=pairedFocus(heading,rows.map((r,i)=>({label:r[name],before:numbers[before][i],after:numbers[after][i]})));
  if((focus.mode!=="increase"&&focus.mode!=="decrease")||focus.labels.length!==1)return;
  const row=rows.findIndex(r=>r[name]===focus.labels[0]);
  if(row<0)return;
  return {row,maximum};
}

export function pairedComposition(){
  return obligations(pairRecipe,[...pairEvidence,"common-zero-scale","same-focus","both-sides","slot:side-a","slot:side-b"]);
}

export function chooseVisuals(p: DataProfile, input: readonly VisualizationSpec[], context: string, mode: SelectionMode): Decision {
  const rules=mode==="rules"||mode==="combined", forms=mode==="forms"||mode==="combined";
  const c=p.cols, o=p.observations, v=c.value, metric=v==null?"":p.head[v];
  const values=v==null?[]:p.numbers[v]??[], n=p.rows.length;
  const grouped=o?.series.length??1, periods=o?.times.length??0;
  const common=whole.test(metric)&&!/(?:합격률|성공률|전환율|증감률|independent|pass rate|growth rate)/i.test(metric);
  const percent=common&&values.length===n&&values.every(x=>Number.isFinite(x)&&x>=0)&&
    Math.abs(values.reduce((a,b)=>a+b,0)-100)<.001;
  const canSum=additive.test(metric)&&!nonAdditive.test(metric)&&p.unit[v??-1]!=="%";
  const intent=readingIntent(context);
  const askDirection=!!intent.direction&&!intent.gap;
  const question=c.target!=null?"target":c.before!=null?(askDirection?"direction":"gap"):
    c.rank!=null?"rank":c.time!=null?"time":common?"composition":"comparison";
  const answer: Decision={ordered:[],rejected:[],question};
  if (mode==="baseline") return {...answer,ordered:[...input]};
  const order=[...input].sort((a,b)=>b.score-a.score||cmp(a.kind,b.kind)||cmp(a.task,b.task)||cmp(a.reason,b.reason));
  const seen=new Set<string>();
  const block=summaryRow(p.rows,c.label??0);
  const pair=forms&&!block&&c.before!=null?pairedPlan(p,context):undefined;
  const canFacet=forms&&facetSafe(p);
  const focus=canFacet&&o?trendFocus(context,o.series.map(([label],j)=>({
    label,values:o.per.map(ids=>values[ids[j]])
  })),o.times):undefined;
  const directed=focus?.mode==="all"||focus?.mode==="last";
  const facet=canFacet&&!simultaneous.test(context)&&(grouped>=4||split.test(context)||directed);

  const sorted=[...values].sort((a,b)=>a-b);
  const close=sorted.some((x,i)=>i>0&&x-sorted[i-1]<2);
  const facts=profileFacts(p,intent,percent,close);
  if(rules)answer.facts=facts;
  const reviews=new Map([...new Set(order.map(x=>chartTypes[x.kind]).filter((v):v is string=>!!v))].map(id=>[id,evaluate(id,facts)]));
  // Keep unsupported alternatives in advice only. A horizontal mark cannot grant vertical capability.
  if(canFacet)reviews.set("small-multiples",evaluate("small-multiples",facts));
  if(rules){
    answer.checks=[...reviews.values()].flatMap(v=>v.decisions).sort((a,b)=>a.id-b.id);
    answer.advice=[...new Set([...reviews.values()].flatMap(r=>r.active.map(x=>x.target)))].sort();
  }
  for(const candidate of order){
    const {kind:k}=candidate;
    if(seen.has(k))continue;
    seen.add(k);
    const facets=k==="line"&&facet&&!reviews.get("small-multiples")?.blocked;
    const review=reviews.get(facets?"small-multiples":chartTypes[k]??"");
    let reason="", bonus=0;
    if(block) reason="aggregate-and-detail";
    else if(rules) {
      if(shares.has(k)&&!percent) reason="unproven-common-whole";
      else if((k==="pie"||k==="donut")&&(n>=6||close))reason="similar-or-many-shares";
      else if(k==="waffle"&&n>=6)reason="too-many-waffle-parts";
      else if(k==="waffle"&&values.some(x=>!Number.isInteger(x)))reason="waffle-precision";
      else if(k==="segmented"&&n>7)reason="more-than-seven-parts";
      else if(k==="pareto"&&!canSum)reason="non-additive";
      else if((k==="stream"||k==="area"&&grouped>1)&&(!canSum||!o))reason="no-proven-stack";
      else if(k==="line"&&c.time==null) reason="no-time-axis";
      else if(k==="line"&&periods===2&&input.some(x=>x.kind==="slope"))reason="two-instants";
      else if(k==="line"&&grouped>6)reason="too-many-lines";
      else if((k==="slope"||k==="dumbbell")&&periods>2)reason="multiple-instants";
      else if(k==="slope"&&n>20&&c.before!=null)reason="too-many-pairs";
      else if(k==="slope"&&c.before==null&&periods!==2)reason="no-before-or-time-pair";
      else if(k==="dumbbell"&&c.before==null)reason="no-paired-measure";
      else if((k==="gauge"||k==="bullet"||k==="radialBar")&&c.target==null)reason="no-target";
      else if(k==="funnel"&&!/^(단계|stage)$/i.test(p.head[c.label??0]))reason="unordered-categories";
      else if(k==="barRace"&&c.rank==null&&!/순위|랭킹|\brank(?:ing)?\b/i.test(context))reason="rank-not-requested";
      else if(k==="bump"&&c.rank==null)reason="rank-not-observed";
      if(!reason&&review?.blocked)reason="incompatible:"+review.active.filter(x=>x.kind==="veto").map(x=>x.id).join(",");
      if(k==="bullet"&&c.target!=null)bonus=32;
      if(k==="dumbbell"&&question==="gap")bonus=20;
      if(k==="slope"&&askDirection&&n<=6)bonus=25;
      if(k==="line"&&periods>=3&&c.target==null&&(trend.test(context)||grouped>=3||directed))bonus=20;
      if(k==="bar"&&(!common||close||n>=6))bonus=16;
      if(k==="segmented"&&common&&n>=6)bonus=12;
    }
    if(reason){
      answer.rejected.push({kind:k,reason,instead:[]});
      continue;
    }
    if(rules)bonus-=review?.cost??0;
    const paired=k==="dumbbell"&&pair;
    answer.ordered.push({...candidate,score:candidate.score+bonus,facets,...(paired?{pair:paired}:{}),
      reason:candidate.reason+(facets?" · 동일 축 소형 추이":bonus?" · "+question:"")});
  }
  // Dictionary alternatives must independently survive the local evidence gates.
  if(rules){
    const allowed=new Set<string>();
    const viable=answer.ordered.flatMap(option=>{
      const id=option.facets?"small-multiples":chartTypes[option.kind];
      return id?[id]:[];
    });
    const admitted=viable.flatMap(id=>reviews.get(id)??[]);
    for(const review of reviews.values()){
      const next=route(review,admitted);
      for(const id of next)allowed.add(id);
      for(const no of answer.rejected)if(chartTypes[no.kind]===review.id)no.instead=next;
    }
    for(const item of answer.ordered){
      if(allowed.has(item.facets?"small-multiples":chartTypes[item.kind]??"")){
        item.score+=6;
        item.reason+=" · 회피 조건 대안";
      }
    }
    answer.ordered.sort((a,b)=>b.score-a.score||cmp(a.kind,b.kind)||cmp(a.task,b.task));
  }
  if(pair){
    const index=answer.ordered.findIndex(item=>item.pair);
    if(index>=0){
      const [primary]=answer.ordered.splice(index,1);
      answer.ordered.unshift(primary);
      answer.recipeCheck=obligations(pairRecipe,pairEvidence);
    }
  }
  if(answer.ordered.some(option=>option.facets))answer.focus=focus;
  if(answer.ordered[0]?.facets){
    const proved=["common-scale","common-periods","comparable-units"];
    if(grouped>=3)proved.push("groups>=3");
    if(canSum)proved.push("additive-measure");
    answer.recipeCheck=obligations("segment-compare-multiples",proved);
  }else if(answer.ordered[0]?.kind==="bullet"){
    const proved=[];
    if(c.target!=null&&v!=null&&p.unit[c.target]===p.unit[v])proved.push("comparable-units");
    if(!o&&n>=3&&n<=5)proved.push("targets-3..5");
    answer.recipeCheck=obligations("gap-to-target",proved);
  }
  return answer;
}
