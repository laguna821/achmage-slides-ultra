import { chartTypes, dictionary, factSources, rules, type Rule, type Term } from "./selectionIndex";
import { dateKey, numeric, type DataProfile } from "./profile";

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
function flowFacts(p:DataProfile):Facts {
  const {from,to,value}=p.cols;
  if(from==null||to==null)return {};
  const links=new Map<string,Map<string,number>>(),incoming=new Map<string,number>();
  let repeated=false,twoWayFlows=false;
  for(const [i,row] of p.rows.entries()){
    const a=row[from],b=row[to];
    const next=links.get(a)??new Map<string,number>();
    if(next.has(b)){repeated=true;continue}
    if(links.get(b)?.has(a))twoWayFlows=true;
    next.set(b,i);
    links.set(a,next);
    if(!incoming.has(a))incoming.set(a,0);
    incoming.set(b,(incoming.get(b)??0)+1);
  }
  const nodes=incoming.size,edges=[...incoming.values()].reduce((a,b)=>a+b,0);
  const branches=[...links.values()].some(next=>next.size>1);
  const merges=[...incoming.values()].some(n=>n>1);
  const queue=[...incoming].filter(([,n])=>!n).map(([key])=>key);
  const starts=queue.length,level=new Map(queue.map(key=>[key,0]));
  const sequence:number[]=[];
  let staged=true;
  for(let i=0;i<queue.length;i++){
    const u=queue[i],depth=level.get(u)!+1;
    for(const [v,index] of links.get(u)??[]){
      sequence.push(index);
      if(level.has(v)&&level.get(v)!==depth)staged=false;
      level.set(v,depth);
      const left=incoming.get(v)!-1;
      incoming.set(v,left);
      if(!left)queue.push(v);
    }
  }
  const returns=queue.length!==nodes;
  const onePath=!returns&&starts===1&&!branches&&!merges;
  let cycle:boolean|undefined=returns?undefined:false;
  if(returns&&!branches&&!merges&&edges===nodes){
    const seen=new Set<string>();
    let current=p.rows[0][from];
    while(!seen.has(current)){
      seen.add(current);
      current=Array.from(links.get(current)!.keys())[0];
    }
    cycle=seen.size===nodes;
  }
  const amounts=value==null?[]:sequence.map(i=>p.numbers[value][i]);
  const loss=onePath&&!repeated&&amounts.length>1&&amounts.every(x=>Number.isFinite(x)&&x>=0)
    ?amounts.every((x,i)=>!i||x<amounts[i-1]):undefined;
  return {nodes,edges,twoWayFlows,branches,returns,cycle,onePath,onlyLoss:loss,
    oneWayStages:!returns&&staged,hundredsNodes:nodes>=100};
}

function tableFacts(p:DataProfile):Facts {
  const {rows,cols:c}=p;
  const out:Record<string,number|boolean|undefined>={};
  const kinds=new Set(p.candidates.map(s=>s.kind));
  if(kinds.has("candlestick"))out.financial=true;
  if(kinds.has("scatter")&&p.metrics.length===2)out.observedBivariate=true;
  if(c.region!=null)out.hundredsRegions=new Set(rows.map(r=>r[c.region!])).size>=100;
  if(c.parent!=null&&c.label!=null){
    const leaves=new Set(rows.map(row=>row[c.label!]));
    if(leaves.size===rows.length&&rows.every(row=>!leaves.has(row[c.parent!]))){
      out.levels=2;
      if(p.head.length===2)out.hierarchyOnly=true;
    }
  }
  if(c.label!=null&&c.group!=null&&c.time==null&&c.value!=null){
    const cols=new Set(rows.map(r=>r[c.label!])).size,groups=new Set(rows.map(r=>r[c.group!])).size;
    const cells=new Set(rows.map(r=>JSON.stringify([r[c.label!],r[c.group!]]))).size;
    out.categoricalGrid=cells===rows.length&&cells===cols*groups&&p.numbers[c.value].length===rows.length;
  }
  const group=c.group??c.label;
  if(group!=null&&c.value!=null&&p.numbers[c.value].length===rows.length&&
     (kinds.has("box")||kinds.has("beeswarm")||kinds.has("ridgeline"))){
    const counts=new Map<string,number>();
    for(const row of rows)counts.set(row[group],(counts.get(row[group])??0)+1);
    out.maxGroupCount=Math.max(...counts.values());
    out.thousandsPerGroup=Math.min(...counts.values())>=1000;
  }
  if(c.start!=null&&c.end!=null&&kinds.has("timeline")){
    const days=rows.map(row=>[row[c.start!],row[c.end!]]);
    if(days.every(pair=>pair.every(s=>s.match(/\d+/gu)?.length===3&&Number.isFinite(dateKey(s))))){
      const spans=days.map(([a,b])=>dateKey(b)-dateKey(a));
      if(spans.every(n=>n===0)){out.pointEvents=true;out.duration=false}
      if(spans.every(n=>n>0)){out.pointEvents=false;out.duration=true}
    }
  }
  return out;
}

export function profileFacts(p:DataProfile,intent:Facts,whole:boolean,close:boolean):Facts{
  const {rows,cols:c,observations:o,head}=p;
  const distinct=(k:number|undefined)=>k==null?undefined:new Set(rows.map(row=>row[k])).size;
  const values=c.value==null?[]:p.numbers[c.value]??[];
  const measured=values.length>0&&values.length===rows.length&&values.every(Number.isFinite);
  const groups=o?.series.length??distinct(c.group);
  const times=o?.times.length??distinct(c.time)??(c.before!=null?2:undefined);
  const cats=distinct(c.label??c.region)??(c.time==null?rows.length:undefined);
  const measureColumns=new Set([c.value,c.x,c.y,c.size,...p.metrics].filter((i):i is number=>i!=null));
  const indicators=measureColumns.size;
  const units=[...measureColumns].map(i=>p.unit[i]);
  const sameUnit=units.length>=2&&units.every(Boolean)?new Set(units).size===1:undefined;
  const metric=c.value==null?"":head[c.value];
  const positive=measured?values.every(n=>n>0):undefined;
  const absolute=c.region!=null&&/매출|인구수|인원|총액|population|revenue|sales/iu.test(metric)&&
    !/당|밀도|평균|비율|률|%|rate|per capita|density/iu.test(metric);
  return {...intent,presentation:true,observations:rows.length,categories:cats,subjects:cats,
    sameUnit,mixedUnits:sameUnit==null?undefined:!sameUnit,
    twoCategories:c.label!=null&&c.group!=null&&c.time==null||undefined,
    thousands:rows.length>=1000,tensOfThousands:rows.length>=10000,
    hundredsOfCells:c.label!=null&&c.group!=null?rows.length>=100:undefined,
    series:groups,times,groups,indicators:indicators||undefined,parts:c.time==null?rows.length:undefined,
    timeOrder:c.time!=null&&!!o||undefined,intrinsicOrder:c.time!=null||c.rank!=null||undefined,
    nonTemporalCategories:c.time==null&&c.before==null&&c.label!=null,
    unorderedCategories:c.label!=null&&/^(항목|범주|카테고리|category|item)$/iu.test(head[c.label].trim())||undefined,
    noTargetOrBands:c.target==null&&!intent.performanceBands,actualTarget:c.target!=null&&c.value!=null,
    pairPerCategory:c.before!=null&&c.value!=null||undefined,
    valuePerCategory:o?.times.length??(c.before!=null||c.target!=null?2:undefined),
    notWhole:whole?false:measured&&/(?:합격률|성공률|전환율|증감률|independent|pass rate|growth rate)/iu.test(metric)||undefined,
    similarShares:whole?close:undefined,
    subPercent:whole?values.some(v=>!Number.isInteger(v)):undefined,allPositive:positive,
    negative:measured?values.some(v=>v<0):undefined,fractional:measured?values.some(v=>!Number.isInteger(v)):undefined,
    ...flowFacts(p),...tableFacts(p),absoluteRegionalTotal:absolute||undefined,
    rateOrDensity:c.region!=null&&/밀도|비율|률|%|density|rate/iu.test(metric)||undefined,
    repeatedOvershoot:c.target!=null&&measured?values.filter((v,i)=>v>p.numbers[c.target!]?.[i]).length>=2:undefined};
}

type Box=Pick<DOMRect,"left"|"top"|"width"|"height">;
type Point=[number,number];
type PairWitness={profile:DataProfile;pair?:{row:number};facts?:Facts};
type Side={heading:string;rows:{
  name:string;cell:string;x:number;y:number;width:number;height:number;emphasized:boolean;visible:boolean;aligned?:boolean
}[]};

export function compareSides(sides:readonly Side[],proof?:PairWitness):string[] {
  if(sides.length!==2||sides[0].rows.length<2||sides[0].rows.length!==sides[1].rows.length)return ["recipe:both-sides"];
  const [a,b]=sides, p=proof?.profile;
  const issues=new Set<string>();
  const bars:{value:number;width:number}[]=[];
  let focus=-1;
  for(const [k,side] of sides.entries()){
    const field=k===0?p?.cols.before:p?.cols.value;
    const name=p?.cols.label??p?.cols.group;
    if(!side.heading||p&&(field==null||side.heading!==p.head[field]||p.rows.length!==side.rows.length))issues.add("recipe:source");
    const strong=side.rows.flatMap((r,i)=>r.emphasized?[i]:[]);
    if(strong.length!==1||k&&strong[0]!==focus||proof?.pair&&strong[0]!==proof.pair.row)issues.add("recipe:same-focus");
    focus=strong[0];
    for(const [i,r] of side.rows.entries()){
      const cell=numeric(r.cell);
      if(!r.visible||r.height<=0||![r.x,r.y,r.width,r.height].every(Number.isFinite))issues.add("recipe:hidden");
      if(!cell||cell.n<0||!r.name||r.name!==a.rows[i].name||
        p&&(field==null||name==null||r.cell!==p.rows[i]?.[field]||r.name!==p.rows[i]?.[name]))issues.add("recipe:source");
      if(r.aligned===false||Math.abs(r.x-side.rows[0].x)>.5||Math.abs(r.y-a.rows[i].y)>.5||
         i>0&&r.y<=side.rows[i-1].y||a.rows[i].x+a.rows[i].width>=b.rows[i].x)issues.add("recipe:alignment");
      if(cell)bars.push({value:cell.n,width:r.width});
    }
  }
  const max=bars.reduce((best,r)=>r.value>best.value?r:best,{value:0,width:0});
  if(max.value<=0||max.width<=0||bars.some(r=>Math.abs(r.width-r.value/max.value*max.width)>.35))
    issues.add("recipe:common-zero-scale");
  return [...issues].sort();
}

function sidesOf(figure:HTMLElement):Side[] {
  const view=figure.ownerDocument.defaultView;
  function shown(el:Element|null){
    if(!el||!view)return false;
    const css=view.getComputedStyle(el);
    const rect=el.getBoundingClientRect();
    if(css.visibility!=="visible"||css.display==="none"||Number(css.opacity)<=0||rect.height<=0)return false;
    if(el.matches("text,rect")&&(css.fill==="none"||Number(css.fillOpacity)<=0||/rgba\(.*,[ ]*0\)$/u.test(css.fill)))return false;
    const viewport=el.closest("svg")?.getBoundingClientRect();
    if(viewport&&(rect.top<viewport.top-1||rect.left<viewport.left-1||rect.bottom>viewport.bottom+1||rect.right>viewport.right+1))return false;
    return true;
  }
  return Array.from(figure.querySelectorAll<SVGGElement>("[data-compare-side]"),(side,k)=>{
    const heading=side.querySelector("text"), visible=shown(figure)&&shown(side)&&shown(heading);
    const rows=Array.from(side.querySelectorAll<SVGGElement>("[data-vm]"),row=>{
      const [label,value]=Array.from(row.querySelectorAll("text")),bar=row.querySelector("rect");
      const rect=bar?.getBoundingClientRect(),left=label?.getBoundingClientRect(),right=value?.getBoundingClientRect();
      const viewport=side.closest("svg")?.getBoundingClientRect();
      const aligned=!!(rect&&left&&right&&viewport&&left.right<=rect.left+1&&right.left>=rect.right-1&&
        left.left>=viewport.left+viewport.width*k/2-1&&right.right<=viewport.left+viewport.width*(k+1)/2+1&&
        [left,right].every(t=>Math.abs(t.top+t.height/2-rect.top-rect.height/2)<=rect.height/2));
      const bold=(el:Element)=>!!el&&!!view&&Number(view.getComputedStyle(el).fontWeight)>700;
      return {name:label?.textContent??"",cell:value?.textContent??"",
        x:rect?.left??NaN,y:rect?.top??NaN,width:rect?.width??NaN,height:rect?.height??NaN,
        aligned,visible:visible&&shown(row)&&shown(bar)&&shown(label)&&shown(value),
        emphasized:bold(label)&&bold(value)};
    });
    return {heading:heading?.textContent??"",rows};
  });
}

export function measuredFacts(id:string,boxes:readonly Box[],lines:readonly Point[][]=[]):Facts {
  if(id==="line"||id==="slope"){
    const first=lines[0];
    if(!first||first.length<2||lines.some(points=>points.length!==first.length||
      points.some(([x,y],j)=>!Number.isFinite(x)||!Number.isFinite(y)||Math.abs(first[j][0]-x)>.5)))return {};
    const lineOverlap=lines.some((line,i)=>lines.slice(i+1).some(other=>line.some(([,y],j)=>{
      const offset=y-other[j][1];
      return Math.abs(offset)<1||j>0&&offset*(line[j-1][1]-other[j-1][1])<0;
    })));
    return {lineOverlap,series:lines.length,categories:id==="slope"?lines.length:undefined};
  }
  if(!boxes.length||boxes.some(b=>b.height<=0||b.width<0||![b.left,b.top,b.width,b.height].every(Number.isFinite)))return {};
  if(id==="bar-horizontal")return {categories:boxes.length,thinBars:boxes.some(b=>b.height<3)};
  if(id==="marimekko")return {tinyCells:boxes.some(b=>Math.min(b.width,b.height)<16)};
  if(id==="scatter"||id==="bubble"||id==="symbol-map"){
    const overlapPoints=boxes.some((a,i)=>boxes.slice(i+1).some(b=>
      Math.hypot(a.left+a.width/2-b.left-b.width/2,a.top+a.height/2-b.top-b.height/2)<(a.width+b.width)/2));
    return {overlapPoints,circleOverlap:overlapPoints,thousands:boxes.length>=1000};
  }
  return {};
}

function plottedLine(path:SVGPathElement):Point[] {
  const d=path.getAttribute("d")??"",m=path.getScreenCTM();
  if(!m||!/^M[-.\d]+,[-.\d]+(L[-.\d]+,[-.\d]+)+$/u.test(d)||!path.getBoundingClientRect().width)return [];
  return d.slice(1).split("L").map(pair=>{
    const [x,y]=pair.split(",").map(Number);
    return [m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f];
  });
}

const observedRules=new Map<string,Rule[]>();
for(const [id,list] of bySource){
  const relevant=list.filter(rule=>rule.terms.some(clause=>clause.some(([key])=>factSources[key]==="render"||key==="staticOutput")));
  if(relevant.length)observedRules.set(id,relevant);
}
export function measuredDecisions(area:HTMLElement,staticOutput?:boolean,proofs?:ReadonlyMap<string,PairWitness>){
  const reasons=new Set<string>(),checks:Check[]=[];
  for(const figure of Array.from(area.querySelectorAll<HTMLElement>("figure.chart"))){
    const data=figure.dataset;
    if(data.recipe==="before-after-two-up"||data.variant==="before-after-two-up"){
      const proof=proofs?.get(data.figure??"");
      if(proofs&&!proof)reasons.add("recipe:missing-source");
      for(const issue of compareSides(sidesOf(figure),proof))reasons.add(issue);
      continue;
    }
    const kind=data.viz?.replace(/^ztd:/u,"");
    const id=data.variant==="small-multiples"?"small-multiples":kind?chartTypes[kind]:
      figure.querySelector(".bar .track")?"bar-horizontal":undefined;
    const pending=id?observedRules.get(id):undefined;
    if(!id||!pending)continue;
    const lines=id==="line"||id==="slope"?
      Array.from(figure.querySelectorAll<SVGPathElement>('[data-ve="draw"]>path'),plottedLine):[];
    const selector=id==="bar-horizontal"?".bar .track>i,[data-vm]>rect":["scatter","bubble","symbol-map"].includes(id)?"[data-vm]>circle":
      id==="marimekko"?"[data-vm]>rect":"";
    const boxes=selector?Array.from(figure.querySelectorAll(selector),el=>el.getBoundingClientRect()):[];
    const facts={...proofs?.get(data.figure??"")?.facts,...measuredFacts(id,boxes,lines),staticOutput};
    for(const rule of pending){
      const result=check(rule,facts);
      checks.push(result);
      if(result.state==="yes")reasons.add(result.kind+":"+result.id);
    }
  }
  return {risk:reasons.size,reasons:[...reasons].sort(),checks};
}
