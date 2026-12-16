import { dictionary, rules, type Rule, type Term } from "./selectionIndex";
import type { DataProfile } from "./profile";

// Absence means unknown. False is evidence against a proposition, never a missing observation.
export type Facts = Readonly<Record<string, number | boolean | undefined>>;
export type Truth = "yes" | "no" | "unknown";
export type Check = { id:number; state:Truth; target:string; missing:string[]; kind:"veto"|"fit"|"prefer" };
const bySource = new Map<string, Rule[]>();
for(const rule of rules){
  const list=bySource.get(rule.from)??[];
  list.push(rule); bySource.set(rule.from,list);
}
function value(term:Term,facts:Facts): Truth {
  const x=Object.hasOwn(facts,term[0])?facts[term[0]]:undefined;
  if(term.length===1)return x===true?"yes":x===false?"no":"unknown";
  if(typeof x!=="number"||!Number.isSafeInteger(x)||x<0)return "unknown";
  const [,op,n]=term;
  const match=op==="="?x===n:op===">"?x>n:op==="<"?x<n:op===">="?x>=n:x<=n;
  return match?"yes":"no";
}
export function check(rule:Rule, facts:Facts):Check {
  const missing=new Set<string>();
  let state:Truth="no";
  for(const clause of rule.terms){
    const terms=clause.map(t=>value(t,facts));
    if(terms.includes("no"))continue;
    if(!terms.includes("unknown")){state="yes";missing.clear();break}
    state="unknown";
    clause.forEach((term,i)=>{if(terms[i]==="unknown")missing.add(term[0])});
  }
  return {id:rule.id,state,target:rule.to,missing:[...missing].sort(),
    kind:rule.facets.includes("X")?"veto":rule.facets.includes("S")?"fit":"prefer"};
}
export function evaluate(id:string,facts:Facts){
  const decisions=(bySource.get(id)??[]).map(r=>check(r,facts));
  const active=decisions.filter(x=>x.state==="yes");
  return {id,decisions,active,blocked:active.some(x=>x.kind==="veto"),
    cost:active.reduce((s,x)=>s+(x.kind==="fit"?22:x.kind==="prefer"?11:0),0)};
}
export type Review=ReturnType<typeof evaluate>;
// A target needs independent admission and may itself be vetoed. No recursion.
export function route(start:Review,eligible:readonly Review[]){
  const survivors=new Set(eligible.filter(r=>!r.blocked&&!r.active.length).map(r=>r.id));
  return [...new Set(start.active.map(x=>x.target).filter(id=>id!==start.id&&survivors.has(id)))].sort();
}
export function explain(id:string){
  const item=dictionary[id];
  return item?{...item,avoidWhen:(bySource.get(id)??[]).map(r=>({id:r.id,when:r.when,use:r.to}))}:undefined;
}
// These are reading requests, never measurements. They cannot create subjects, units or evidence.
const tasks:Record<string,RegExp>={
  trend:/추이|추세|시계열|\btrend\b|over time/iu, direction:/증감|오르내|증가|상승|감소|방향|하락|전후\s*변화|direction|increase|decrease|rise|fall|went up/iu,
  overlay:/겹쳐|한 축|교차점|overlay|intersection|same axis/iu,
  separateTrends:/개별|패턴|그룹별|부서별|각각|따로|소형|나누어|별도|나눠|separate|pattern|small multiples|by group|each series/iu,
  rank:/순위|랭킹|\brank(ing)?\b/iu, gap:/간격|격차|차이|gap|difference|distance/iu,
  distribution:/분포|distribution/iu, exactValues:/정확한 (?:수치|값)|정밀 비교|exact values?|precise comparison/iu,
  composition:/구성비|전체 중|비중|composition|share of (?:the )?total/iu,
  ownership:/담당자별|부서별 책임|책임 구분|responsibilit|ownership by/iu,
  handoff:/업무 인계|인수인계|hand[- ]?off/iu, criticalPath:/임계 경로|critical path/iu,
  showHierarchy:/계층 구조|위계 구조|hierarch/iu, proceduralOrder:/처리 순서|작업 순서|절차|procedure/iu,
  stateChange:/상태 변화|상태 전이|state transition/iu, messageOrder:/호출 순서|메시지 순서|message sequence/iu,
  compareGroups:/집단별 비교|집단 간 비교|compare groups/iu, compareIndicators:/지표별 비교|여러 지표|compare indicators/iu,
  compareMagnitude:/크기 비교|compare magnitudes/iu, finalScores:/최종 성능|final scores/iu,
  timeChange:/기간별 변화|시간에 따른 변화|change over time/iu, attainmentTrend:/달성 추이|attainment trend/iu,
  gapOnly:/차이만|격차만|gap only/iu, ranksOnly:/순위만|ranks only/iu,
  exactQuantiles:/정확한 (?:중앙값|사분위)|exact quantiles/iu,
  exactRegionalRank:/지역별 순위|regional ranking/iu, rankOverLocation:/위치보다 순위|rank over location/iu,
  distributionShape:/분포 모양|distribution shape/iu, scoreTrend:/점수 변화|score trend/iu,
  compareConversion:/전환율 비교|compare conversion/iu, beforeAfter:/전후|before and after/iu,
  performanceBands:/평가 구간|performance bands/iu, correlation:/상관관계|correlation/iu,
};
export function readingIntent(heading:string):Facts {
  const facts:Record<string,boolean>={};
  const plain=heading.replace(/<[^>]*>/g," ").normalize("NFC").replace(/\s+/g," ").trim();
  if(/하지 않|금지|아닌|보류|제외|가정|[?？]|\b(no|not|without|hypothetical)\b/iu.test(plain))return facts;
  for(const [key,re] of Object.entries(tasks))if(re.test(plain))facts[key]=true;
  return facts;
}
export function profileFacts(p:DataProfile,intent:Facts,whole:boolean,close:boolean):Facts{
  const {rows,cols:c,observations:o,head}=p;
  const distinct=(k:number|undefined)=>k==null?undefined:new Set(rows.map(row=>row[k])).size;
  const values=c.value==null?[]:p.numbers[c.value]??[];
  const measured=values.length>0&&values.length===rows.length&&values.every(Number.isFinite);
  const groups=o?.series.length??distinct(c.group);
  const times=o?.times.length??distinct(c.time)??(c.before!=null?2:undefined);
  const cats=distinct(c.label??c.region)??(c.time==null?rows.length:undefined);
  const indicators=new Set([c.value,c.x,c.y,c.size,...p.metrics].filter(i=>i!=null)).size;
  const metric=c.value==null?"":head[c.value];
  const pairs=c.from!=null&&c.to!=null?rows.map(r=>[r[c.from!],r[c.to!]]):[];
  const ids=new Set(pairs.flat());
  const edges=new Set(pairs.map(a=>JSON.stringify(a)));
  const reversed=pairs.some(([a,b])=>a!==b&&edges.has(JSON.stringify([b,a])));
  const branch=pairs.length>0&&new Set(pairs.map(a=>a[0])).size<pairs.length;
  const positive=measured?values.every(n=>n>0):undefined;
  const absolute=c.region!=null&&/매출|인구수|인원|총액|population|revenue|sales/iu.test(metric)&&
    !/당|밀도|평균|비율|률|%|rate|per capita|density/iu.test(metric);
  return {...intent,presentation:true,observations:rows.length,categories:cats,subjects:cats,
    series:groups,times,groups,indicators:indicators||undefined,parts:c.time==null?rows.length:undefined,
    timeOrder:c.time!=null&&!!o||undefined,intrinsicOrder:c.time!=null||c.rank!=null||undefined,
    nonTemporalCategories:c.time==null&&c.before==null&&c.label!=null,
    unorderedCategories:c.label!=null&&/^(항목|범주|카테고리|category|item)$/iu.test(head[c.label].trim())||undefined,
    noTargetOrBands:c.target==null&&!intent.performanceBands,actualTarget:c.target!=null&&c.value!=null,
    pairPerCategory:c.before!=null&&c.value!=null||undefined,
    valuePerCategory:o?.times.length??(c.before!=null||c.target!=null?2:undefined),
    notWhole:measured?!whole:undefined,similarShares:whole&&close,
    subPercent:whole&&values.some(v=>!Number.isInteger(v)),allPositive:positive,
    negative:measured?values.some(v=>v<0):undefined,fractional:measured?values.some(v=>!Number.isInteger(v)):undefined,
    nodes:ids.size||undefined,edges:edges.size||undefined,twoWayFlows:pairs.length?reversed:undefined,
    branches:pairs.length?branch:undefined,absoluteRegionalTotal:absolute||undefined,
    rateOrDensity:c.region!=null&&/밀도|비율|률|%|density|rate/iu.test(metric)||undefined,
    repeatedOvershoot:c.target!=null&&measured?values.filter((v,i)=>v>p.numbers[c.target!]?.[i]).length>=2:undefined};
}
