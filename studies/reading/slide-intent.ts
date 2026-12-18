import {isQuestion} from "./utterance";
import {holdParagraph} from "./prose/visible-passage";
import type {Block} from "../../src/v2/source";
import type {DocumentGroup} from "../document/ownership";
import {actionOf,decisionBoundaries,refersToResult,type Proposition} from "../document/decision-scope";
import {represented,seriesDomain} from "../../src/v3/domain";
import {withdrawnGoals,ask,conclusion,contrast,decision,example,guarded,isHeading,plain,qualification,quotation,sourceFlags,
  symmetry,incompleteScope,taskAt,type TaskTree} from "./task-tree";

type Series = {label:string; values:readonly number[]};
type Window = "all"|"last";
type Direction = "up"|"down";
type TrendFocus = {mode:"neutral"|Window|"unknown"; labels:string[]};

const down = /감소|하락|하향|줄어|줄었|줄[어지인]|떨어|내려|내린|\b(?:declin(?:e[ds]?|ing)|decreas(?:e[ds]?|ing)|fall(?:s|ing)?|fell|fallen|drop(?:s|ped|ping)?|went down|shrank|shrunk)\b/iu;
const up = /증가|상승|상향|늘어|늘었|오르|올랐|오른|\b(?:increas(?:e[ds]?|ing)|ris(?:e[ns]?|ing)|rose|grew|grow(?:s|n|ing)?|climb(?:s|ed|ing)?|went up)\b/iu;
const pair = /(?:두|2)\s*(?:개\s*)?(?:구간|기간|차례|번)(?:에서|에|에[서]?도)?\s*(?:모두|다|연속)|\b(?:both|two consecutive)\s+(?:time\s+)?(?:intervals|periods|steps|months|quarters|years)\b/iu;
const every = /(?:각|매|모든|전)\s*(?:구간|기간|달|월|년|분기|시점)|구간마다|매번|줄곧|꾸준히|계속해서|\b(?:(?:each|every|all)\s+(?:time\s+)?(?:interval|period|step|month|quarter|year)s?|consistently|throughout)\b/iu;
const latest = /(?:마지막|최종|최근|직전)\s*(?:한\s*)?(?:달|월|구간|기간|분기|해|연도|시점)|\b(?:last|final|latest|most recent)\s+(?:time\s+)?(?:month|interval|period|step|quarter|year)\b/iu;
const extraOperation = /않|아닌|아니|없|제외|이상|이하|미만|초과|가장|최대|최소|예상|추정|전망|가능|경우|조건|한정|[“”「」"<>≤≥%]|[0-9]|\b(?:if|unless|except|excluding|only|adjusted|may|might|could|would|can|will|predicted|forecast|not|no|never|neither|without|most|least|steepest|largest|greatest|fastest|smallest|more|less|than|percent|or|either)\b|n['’]t\b/iu;
const normalized = (s:string)=>s.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();

function trendTask(heading:string,size:number): {mode:TrendFocus["mode"]; direction?:Direction} {
  const text=normalized(heading);
  const decreases=down.test(text), increases=up.test(text);
  if(!decreases&&!increases)return {mode:"neutral"};
  const two=pair.test(text), all=two||every.test(text), last=latest.test(text);
  if(decreases===increases||all===last||two&&size!==3||extraOperation.test(text.replace(pair,"").replace(/\bmost recent\b/gu,"")))
    return {mode:"unknown"};
  return {mode:all?"all":"last",direction:decreases?"down":"up"};
}

export function trendFocus(heading:string, series:readonly Series[], times?:readonly string[]):TrendFocus {
  const size=series[0]?.values.length??0;
  const names=series.map(s=>normalized(s.label));
  if(size<2||names.includes("")||new Set(names).size!==series.length||
     series.some(s=>s.values.length!==size||!s.values.every(Number.isFinite)))return {mode:"unknown",labels:[]};
  const {mode,direction}=trendTask(heading,size);
  if(mode==="unknown")return {mode,labels:[]};
  if(mode!=="neutral"&&!ask.test(heading)&&!/\b(?:list|identify|find)\b|(?:한|된|던|간|는|진|른)\s+[가-힣]+\s*$/iu.test(heading))
    return {mode:"unknown",labels:[]};
  if(mode==="neutral")return {mode,labels:series.map(s=>s.label)};
  if(times&&(times.length!==size||!matchingPeriods(heading,mode,times)))return {mode:"unknown",labels:[]};
  const first=mode==="last"?size-1:1;
  const matches=series.filter(({values})=>{
    for(let i=first;i<size;i++)
      if(!(direction==="up"?values[i]>values[i-1]:values[i]<values[i-1]))return false;
    return true;
  });
  return {mode,labels:matches.map(s=>s.label)};
}

type Period = {unit:"year"|"month"|"quarter"|"day"; index:number};
function period(text:string):Period|undefined {
  const value=normalized(text);
  const month=/^(\d{1,2})월$/u.exec(value);
  if(month&&+month[1]>=1&&+month[1]<=12)return {unit:"month",index:+month[1]-1};
  const quarter=/^(?:(\d{4})[년 -]?\s*)?(?:q([1-4])|([1-4])분기)$/u.exec(value);
  if(quarter)return {unit:"quarter",index:Number(quarter[1]??0)*4+Number(quarter[2]??quarter[3])-1};
  const d=/^(\d{4})(?:[.년/-]\s*(\d{1,2})(?:[.월/-]\s*(\d{1,2})[일.]?)?월?)?년?$/u.exec(value);
  if(!d)return;
  const year=+d[1];
  if(!d[2])return {unit:"year",index:year};
  const m=+d[2]-1;
  if(m<0||m>11)return;
  if(!d[3])return {unit:"month",index:year*12+m};
  const date=Date.UTC(year,m,+d[3]);
  if(new Date(date).getUTCMonth()===m)return {unit:"day",index:date/86400000};
}

function matchingPeriods(heading:string,mode:Window,times:readonly string[]){
  const unit=/달|월|\bmonths?\b/iu.test(heading)?"month":/분기|\bquarters?\b/iu.test(heading)?"quarter":
    /년|마지막\s*해|\byears?\b/iu.test(heading)?"year":undefined;
  const points=times.map(period);
  return points.every((p,i)=>{
    if(!p||p.unit!==points[0]?.unit||unit&&p.unit!==unit)return false;
    if(!i)return true;
    const gap=p.index-points[i-1]!.index;
    return gap>0&&(!unit||mode==="last"&&i<points.length-1||gap===1);
  });
}

type Pair = {label:string; before:number; after:number};
type PairFocus = {mode:"neutral"|"increase"|"decrease"|"unknown";labels:string[]};
const biggest=/가장\s*(?:크게|많이|큰)|최대|\b(?:most|largest|biggest|greatest)\b/iu;
const beforeAfter=/전후|전\s*[·과]\s*후|변경\s*전.+변경\s*후|\bbefore\b.+\bafter\b/iu;
export function pairedFocus(heading:string,pairs:readonly Pair[]):PairFocus {
  const text=normalized(heading), names=pairs.map(p=>normalized(p.label));
  const unknown:PairFocus={mode:"unknown",labels:[]};
  if(!names.length||names.includes("")||new Set(names).size!==names.length||
     pairs.some(p=>!Number.isFinite(p.after-p.before)))return unknown;
  const decrease=down.test(text),increase=up.test(text);
  if(!decrease&&!increase&&!biggest.test(text))return {mode:"neutral",labels:pairs.map(p=>p.label)};
  const query=ask.test(text)||/^(?:list|identify|find)\b|(?:항목|집단|지역|분야|부문|대상)\s*$/iu.test(text);
  if(!query||decrease===increase||!beforeAfter.test(text)||!biggest.test(text)||
     /%|증가율|감소율|증감률|비율|상대|퍼센트|\b(?:percentage|ratio|relative|rate)\b/iu.test(text)||
     extraOperation.test(text.replace(biggest,"")))return unknown;
  const changes=pairs.map(p=>increase?p.after-p.before:p.before-p.after);
  const max=changes.reduce((a,b)=>Math.max(a,b),0);
  if(changes.some(x=>x!==max&&Math.abs(x-max)<=Number.EPSILON*Math.abs(max)*4))return unknown;
  const labels=pairs.filter((_,i)=>max>0&&changes[i]===max).map(p=>p.label);
  return {mode:increase?"increase":"decrease",labels};
}

type Purpose="cover"|"transition"|"question"|"decision"|"claim"|"comparison"|"trend"|"contrast"|
  "definition"|"example"|"sequence"|"lookup"|"quotation"|"figure"|"context";
type Role=Purpose|"heading"|"evidence"|"qualifier"|"counterpoint";
type Span={block:number;parent:number;source?:[number,number];role:Role;voice:"author"|"quotation"};
type TableTask={
  table:number; column?:number; columns?:number[]; rows:number[][]; periods?:string[];
  unit:string; operation:"compare"|"increase"|"decrease"|"trend";
};
export type SourceSlice={block:number;from:number;to:number;columns?:number[]};
export interface SlideIntent {
  focus?:import("./relations").Focus;
  hierarchy?:TaskTree;
  readingGroups?:readonly import("./physical").ReadingGroup[];
  slices?:SourceSlice[];
  key:string;
  purpose:Purpose;
  status:"resolved"|"conflict"|"unknown"|"protected";
  reasons:string[];
  boundaries:number[];
  keep:number[];
  primary:string[];
  peers:string[];
  qualifiers:string[];
  forbidden:string[];
  evidence?:string[];
  links?:{from:string;to:string}[];
  window?:Window;
  direction?:Direction;
  scope:{start:number;end:number;parent:number};
  spans:Span[];
  task?:TableTask;
}

function fingerprint(text:string){
  let a=2166136261,b=5381;
  for(let i=0;i<text.length;i++){
    a=Math.imul(a^text.charCodeAt(i),16777619);
    b=Math.imul(b,33)^text.charCodeAt(i);
  }
  return (a>>>0).toString(36)+"."+(b>>>0).toString(36);
}
const anchor=(text:string)=>Array.from(text).slice(0,48).join("").trimEnd();
const distinct=(v:string[])=>new Set(v.map(normalized)).size===v.length;
const temporal=/^(?:시점|시기|기간|월|년월|연도|년도|날짜|일자|분기|time|month|year|date|quarter|period)$/iu;
const previous=/^(?:이전|전|변경전|전년|before|previous)$/iu;
const current=/^(?:이후|후|변경후|실제|결과|실적값?|관측값|값|수량|잔존율|인원|유량|after|actual|value|count)$/iu;
const identifier=/(?:번호|코드|식별자|순위)$|\b(?:id|identifier|code|number|rank|zip)$/iu;
const summary=/^(?:소계|합계|총계|전체|평균|누계|total|subtotal|average|mean|overall|grand total)$/iu;
type TrendGrid={kind:"trend";series:Series[];times:string[];rows:number[][];unit:string;column?:number;columns?:number[]};
type PairedGrid={kind:"paired";pairs:Pair[];unit:string;columns:number[]};

function quantity(text:string){
  const m=/^([+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%p?|℃|°C|₩|\$|원|명|건|개|회|점|만원|억원|초|분|시간|일|kg|km|ms|GB|MB|units?|people|days?|hours?)?$/u.exec(text);
  if(!m)return;
  const raw=m[1].replace("−","-"),value=Number(raw.replaceAll(",",""));
  if(!represented(raw,value)||Math.abs(value)>Number.MAX_SAFE_INTEGER)return;
  return {value,unit:m[2]??""};
}

function readGrid(head:string[],rows:string[][]):TrendGrid|PairedGrid|undefined {
  if(head.length<3||!head.every(Boolean)||!distinct(head)||!rows.length||
     rows.some(r=>r.length!==head.length||!r.every(Boolean)))return;
  const titles=head.map(h=>h.replace(/\s/gu,"").replace(/[（([][^）)\]]+[）)\]]$/u,""));
  const headers=head.map(h=>/[（([]([^）)\]]+)[）)\]]$/u.exec(h)?.[1]?.trim()??"");
  const time=titles.findIndex(h=>temporal.test(h)),before=titles.findIndex(h=>previous.test(h));
  const after=titles.findIndex(h=>current.test(h));
  function values(cols:number[]){
    const units=new Set(cols.map(c=>headers[c])),seen=new Set<string>();
    const result:number[][]=[];
    for(const row of rows){
      const rowValues:number[]=[];
      for(const col of cols){
        const n=quantity(row[col]);
        if(!n||identifier.test(titles[col]))return;
        rowValues.push(n.value);
        seen.add(n.unit);
      }
      result.push(rowValues);
    }
    if(seen.size!==1||units.size!==1)return;
    const [literal]=seen,[header]=units;
    if(literal&&header&&literal!==header)return;
    return {result,unit:literal||header};
  }
  if(time>=0&&head.length===3){
    const rest=[0,1,2].filter(c=>c!==time);
    const measured=rest.filter(c=>rows.every(r=>quantity(r[c])));
    if(measured.length!==1)return;
    const column=measured[0],label=rest.find(c=>c!==column)!;
    if(rows.some(r=>summary.test(r[label])))return;
    const result=values([column]);
    const domain=seriesDomain(rows,time,label,s=>period(s)?.index??NaN);
    if(!result||!domain||!matchingPeriods("","all",domain.times))return;
    const coordinates=domain.series.map((_,i)=>domain.per.map(day=>day[i]));
    const series=domain.series.map(([name],i)=>({label:name,values:coordinates[i].map(r=>result.result[r][0])}));
    return {kind:"trend",unit:result.unit,times:domain.times,rows:coordinates,column,series};
  }
  if(head.length===3&&before>=0&&after>=0){
    const label=[0,1,2].find(i=>i!==before&&i!==after)!;
    if(rows.some(r=>summary.test(r[label])))return;
    const columns=[before,after],data=values(columns);
    if(!data)return;
    const pairs=rows.map((r,i)=>({label:r[label],before:data.result[i][0],after:data.result[i][1]}));
    return {kind:"paired",unit:data.unit,pairs,columns};
  }
  const dates=head.map(period),label=dates.findIndex(p=>!p);
  if(label<0||dates.filter(x=>!x).length!==1||rows.some(r=>summary.test(r[label])))return;
  const columns=head.map((_,i)=>i).filter(i=>i!==label).sort((a,b)=>dates[a]!.index-dates[b]!.index);
  const times=columns.map(c=>head[c]);
  if(!matchingPeriods("","all",times))return;
  const data=values(columns);
  if(!data)return;
  const series=rows.map((r,i)=>({label:r[label],values:data.result[i]}));
  return {kind:"trend",unit:data.unit,series,times,columns,rows:rows.map((_,r)=>columns.map(()=>r))};
}

function unknown(intent:SlideIntent,reason:string){
  intent.status="unknown";
  intent.reasons.push(reason);
}
function tableIntent(intent:SlideIntent,heading:string,table:number,grid?:TrendGrid|PairedGrid){
  if(!grid){
    if(up.test(heading)||down.test(heading))unknown(intent,"unresolved-grid");
    return;
  }
  const answer=grid.kind==="trend"?trendFocus(heading,grid.series,grid.times):pairedFocus(heading,grid.pairs);
  const members=grid.kind==="trend"?grid.series:grid.pairs;
  const names=members.map(x=>x.label);
  intent.purpose=grid.kind==="trend"?"trend":"comparison";
  if(answer.mode==="unknown"){unknown(intent,"ambiguous-operation");return}
  const chosen=new Set(answer.labels);
  if(answer.mode==="neutral")intent.peers=names;
  else {
    intent.primary=answer.labels;
    intent.forbidden=names.filter(s=>!chosen.has(s));
    if(!chosen.size)intent.reasons.push("empty-answer-set");
  }
  const selected=names.flatMap((label,j)=>chosen.has(label)?[j]:[]);
  if(grid.kind==="trend"){
    const first=answer.mode==="last"?grid.times.length-2:0;
    if(answer.mode==="all"||answer.mode==="last"){
      intent.window=answer.mode;
      intent.direction=trendTask(heading,grid.times.length).direction;
    }
    intent.task={table,column:grid.column,columns:grid.columns?.slice(first),unit:grid.unit,operation:"trend",
      periods:grid.times.slice(first),rows:selected.map(j=>grid.rows[j].slice(first))};
  }else{
    intent.task={table,unit:grid.unit,columns:grid.columns.slice(),rows:selected.map(j=>[j,j]),
      operation:answer.mode==="increase"||answer.mode==="decrease"?answer.mode:"compare"};
  }
}

const reason=/^(?:따라서|그렇기에|그러므로|이\s*때문에|이로\s*인해|이에\s*따라|왜냐하면|근거\s*[:：]|이유\s*[:：])|(?:을|를)\s*(?:근거|이유|바탕)로|(?:때문에|로\s*인해|덕분에)|^evidence\s*:|\b(?:because|therefore|consequently|as a result|for this reason|based on|given this|thus|in light of|evidence for)\b/iu;
const definition=/^(?:정의|용어)\s*[:：]|(?:이란|이란\s*말은|란)\s+.+(?:이다|뜻|의미|말한다|가리킨다)|\b(?:is defined as|refers to|means|definition:)\s*/iu;
const statement=/\d+(?:[.,]\d+)?\s*(?:%|원|일|분|명|건|회|점|개|배|시간|days?\b|hours?\b|people\b|units?\b)/iu;

type SourceBlock={
  text:string; role:Role; voice:Span["voice"]; stamp:string; fixed:boolean;
  linked:boolean; hasCondition:boolean; grid?:TrendGrid|PairedGrid; entries?:string[];
};
type Located=SourceBlock & Span;
const descriptors=new WeakMap<Block,{key:string;source:SourceBlock}>();
function roleOf(text:string,b:Block,voice:Span["voice"]):Role {
  if(voice==="quotation")return "quotation";
  if(isHeading(b))return "heading";
  if(b.kind==="code")return "figure";
  if(b.kind==="table")return "lookup";
  if(b.kind==="list")return b.start!==null?"sequence":b.node?.role==="comparison"?"comparison":"lookup";
  if(!text||b.node?.role==="figure")return "figure";
  if(isQuestion(b,b.node?.role==="question"||ask.test(text)))return "question";
  if(example.test(text))return "example";
  if(contrast.test(text))return "counterpoint";
  if(definition.test(text))return "definition";
  if(qualification.test(text))return "qualifier";
  if(guarded.test(text))return "context";
  if(decision.test(text)||actionOf(text))return "decision";
  if(conclusion.test(text)||b.node?.role==="conclusion")return "claim";
  if(/^(?:근거|이유|자료|\b(?:evidence|because|data)\b)\s*[:：]?/iu.test(text))return "evidence";
  if(b.semantics?.relations?.some(r=>r.status==="confirmed"&&r.kind==="sequence"))return "sequence";
  if(b.semantics?.relations?.some(r=>r.status==="confirmed"&&r.kind==="comparison"))return "comparison";
  if(statement.test(text)||b.node?.role==="evidence")return "evidence";
  return "context";
}

function describe(b:Block):SourceBlock {
  const {quoted,fixed}=sourceFlags(b);
  const contents=b.kind==="flow"?b.html:b.kind==="table"?[b.head,b.rows]:b.kind==="list"?[b.start,b.items]:[b.lang,b.text];
  const key=JSON.stringify([b.kind,b.node?.role,b.node?.source?.hash,fixed,quoted,b.readWithNext,contents,
    b.semantics?.relations?.map(r=>[r.kind,r.status])]);
  const cached=descriptors.get(b);
  if(cached?.key===key)return cached.source;
  const entries=b.kind==="list"?b.items.map(plain):undefined;
  const text=b.kind==="flow"?plain(b.html):entries?.join("\n")??"";
  const voice=quoted||b.kind==="flow"&&!isHeading(b)&&quotation.test(text)?"quotation":"author";
  const role=roleOf(text,b,voice);
  const source:SourceBlock={role,voice,text,entries,fixed,stamp:fingerprint(key),
    hasCondition:voice==="author"&&b.kind==="flow"&&!isHeading(b)&&qualification.test(text),
    linked:voice==="author"&&reason.test(text)};
  if(b.kind==="table"&&!fixed)source.grid=readGrid(b.head.map(plain),b.rows.map(r=>r.map(plain)));
  descriptors.set(b,{key,source});
  return source;
}

function locate(g:DocumentGroup,start:number,end:number){
  const rows:Located[]=[];
  let parent=start-1;
  while(parent>=0&&!isHeading(g.blocks[parent]))parent--;
  for(let block=start;block<end;block++){
    const b=g.blocks[block],node=b.node?.source;
    rows.push({...describe(b),block,parent,source:node?[node.start,node.end]:undefined});
    if(isHeading(b))parent=block;
  }
  return rows;
}

export function chartQuestion(g:DocumentGroup,index:number){
  for(let j=index-1;j>=0;j--){
    const b=g.blocks[j],source=describe(b);
    if(source.role==="heading")return source.text;
    if(source.voice!=="author"||b.kind!=="flow")break;
    if(source.role==="question")return source.text;
    if(!source.hasCondition&&source.role!=="context")break;
  }
  return plain(g.heading??g.name??"");
}

function reading(g:DocumentGroup,rows:Located[],intent:SlideIntent,title:string){
  const {start,end}=intent.scope;
  const keep=new Set<number>(),breaks=new Set<number>();
  const content=rows.filter(r=>r.role!=="heading");
  function bind(from:number,to:number){
    for(let k=Math.max(from+1,start+1);k<=to&&k<end;k++)keep.add(k);
  }
  for(const r of rows){
    if(r.role==="heading"||g.blocks[r.block].readWithNext)bind(r.block,r.block+1);
  }
  for(const p of g.structure50?.charts??[])if(p.license)bind(p.first,p.last);
  // An authored family is checked by occurrence and containment. Repeating
  // its local evidence in flat text links would lose the occurrence again.
  const family=!intent.slices&&rows.filter(r=>r.role==="heading").length>=2?taskAt(g,start,end):undefined;
  if(family){
    const {tree,opposed,breaks}=family;
    intent.hierarchy=tree;
    for(const [i,part] of tree.relations.entries()){
      const prior=tree.relations[i-1];
      if(prior&&part.role==="condition"&&prior.block===part.block-1&&
        part.owners.length===prior.owners.length&&part.owners.every((id,k)=>id===prior.owners[k]))
        bind(prior.block,part.block);
    }
    if(opposed&&tree.status==="resolved")bind(tree.branches[0].start,tree.branches.at(-1)!.end-1);
    intent.keep=[...keep].sort((a,b)=>a-b);
    if(tree.status==="conflict"){
      intent.boundaries=breaks.filter(k=>!keep.has(k));
      if(intent.boundaries.length){
        intent.status="conflict";
        intent.reasons.push("independent-purposes");
      }else unknown(intent,"bound-independent-purposes");
      return;
    }
    if(tree.status==="unknown"){unknown(intent,"unresolved-scope");return}
    const premises=new Set(tree.scope?.support.flatMap(s=>s.kind==="chain"?s.from:[]));
    const shared=[...tree.lead,...tree.tail].filter(p=>p.role==="claim"&&!premises.has(p.block));
    if(shared.length===1&&!opposed){
      const goal=shared[0];
      intent.purpose=rows[goal.block-start].role==="decision"?"decision":"claim";
      intent.primary=[anchor(goal.text)];
    }else{
      intent.purpose=opposed?"contrast":ask.test(tree.lead[0]?.text??title)?"question":"lookup";
      intent.peers=tree.branches.map(b=>anchor(b.label));
    }
    return;
  }
  const withdrawn=withdrawnGoals(g);
  const symmetric=symmetry.test(title);
  const objectives:Proposition[]=[];
  const explicitSupport=new Set<number>();
  for(const [i,r] of content.entries()){
    const before=content[i-1];
    if(before&&before.parent===r.parent&&(r.hasCondition||r.linked||r.role==="counterpoint"||
       r.role==="example"||r.role==="evidence"&&reason.test(r.text)||
       before.role==="question"&&r.role!=="question"||
       g.blocks[r.block].kind==="table"&&["claim","evidence","decision"].includes(before.role))){
      bind(before.block,r.block);
    }
    if(r.hasCondition){
      const to=anchor(r.text);
      intent.qualifiers.push(to);
      if(!before||before.parent!==r.parent)unknown(intent,"unattached-qualification");
      else {
        const preceding=content[i-2],block=g.blocks[before.block];
        const fact=block.kind==="table"&&preceding?.parent===r.parent&&preceding.text&&
          block.rows.some(row=>row.length>=2&&row.every(c=>plain(c)&&preceding.text.includes(plain(c))))?
          preceding:before;
        if(fact.text)intent.links!.push({from:anchor(fact.text),to});
        else unknown(intent,"unattached-qualification");
      }
    }
    if(withdrawn.has(r.block)||!["decision","question","claim"].includes(r.role))continue;
    const linked=r.linked||refersToResult.test(r.text);
    // A fact is not another request. A locally closed lookup can have an
    // independent answer only if a source statement and its table actually
    // attest the same row and the table's condition has already been bound.
    const action=r.role==="decision"?actionOf(r.text):undefined;
    if(action&&before&&!objectives.length&&!linked&&!symmetric){
      const words=(s:string)=>s.normalize("NFKC").toLowerCase().replace(/[^\p{L}\p{N}]+/gu," ").trim();
      const key=words(action.object);
      const applies=(text:string)=>key.length>1&&(" "+words(text)+" ").includes(" "+key+" ");
      if(before.parent===r.parent&&before.role==="evidence"&&applies(before.text)){
        bind(before.block,r.block);
        explicitSupport.add(before.block);
      }else if(before.hasCondition){
        const grid=content[i-2],fact=content[i-3],table=grid&&g.blocks[grid.block];
        if(fact&&table?.kind==="table"&&grid.parent===fact.parent&&before.parent===grid.parent&&
            !applies(fact.text)&&!applies(before.text)&&!table.head.some(cell=>applies(plain(cell)))&&
            table.rows.some(cells=>cells.length>=2&&cells.every(cell=>plain(cell)&&fact.text.includes(plain(cell))))){
          const gap=r.parent>before.block?r.parent:r.block;
          if(keep.has(gap))unknown(intent,"bound-independent-purposes");else breaks.add(gap);
        }
      }
    }
    objectives.push({block:r.block,start:r.parent,text:r.text,question:r.role==="question",linked});
  }
  const decisions=decisionBoundaries(objectives,symmetric);
  for(const {gap} of decisions.separations){
    if(keep.has(gap))unknown(intent,"bound-independent-purposes");
    else breaks.add(gap);
  }
  const contrastSet=content.filter(r=>r.text&&r.voice==="author"&&!r.hasCondition&&r.role!=="example");
  const opposed=contrastSet.length>=2&&(symmetric||contrastSet.some(r=>r.role==="counterpoint"));
  if(opposed&&symmetric)bind(contrastSet[0].block,contrastSet.at(-1)!.block);
  intent.keep=[...keep].sort((a,b)=>a-b);
  intent.boundaries=[...breaks].filter(k=>!keep.has(k)).sort((a,b)=>a-b);
  if(rows.some(r=>r.fixed)||g.semantic?.provisional){
    intent.status="protected";
    intent.reasons.push("source-protection");
    intent.purpose=content.find(r=>r.voice==="quotation")?"quotation":"context";
    return;
  }
  if(intent.boundaries.length){
    intent.status="conflict";
    intent.reasons.push("independent-purposes");
    return;
  }
  if(decisions.issues.length&&!opposed){
    unknown(intent,"ambiguous-purpose");
    return;
  }
  if(!content.length){
    intent.purpose=g.cover?"cover":"transition";
    const label=rows.at(-1)?.text??title;
    if(label)intent.primary=[anchor(label)];
    else unknown(intent,"empty-source");
    return;
  }
  const tables=rows.filter(r=>g.blocks[r.block].kind==="table");
  const questions=rows.filter(r=>r.role==="question");
  const goals=rows.filter(r=>!withdrawn.has(r.block)&&(r.role==="decision"||r.role==="claim"));
  if(!goals.length&&content.some(r=>withdrawn.has(r.block))){unknown(intent,"withdrawn-goal");return}
  const definitionRow=rows.find(r=>r.role==="definition");
  if(goals.length&&!opposed){
    const goal=goals.at(-1)!;
    intent.purpose=goal.role==="decision"?"decision":"claim";
    intent.primary=[anchor(goal.text)];
    const previous=content[content.indexOf(goal)-1];
    // A role label can introduce material after its claim. It cannot by
    // itself establish which later request the material supports.
    const linkToGoal=(r:Located)=>explicitSupport.has(r.block)||r===previous&&goal.linked||
      r.linked&&(r.block>goal.block||!/^(?:evidence|근거|이유)\s*[:：]/iu.test(r.text));
    intent.evidence=content.filter(r=>r.parent===goal.parent&&
      (r.role==="evidence"&&linkToGoal(r)||r.role==="example"))
      .map(r=>anchor(r.text));
  }else if(opposed){
    intent.purpose="contrast";
    intent.peers=contrastSet.map(r=>anchor(r.text));
  }else if(definitionRow){
    intent.purpose="definition";
    intent.primary=[anchor(definitionRow.text)];
    intent.evidence=content.filter(r=>r.role==="example").map(r=>anchor(r.text));
  }else if(tables.length){
    intent.purpose="lookup";
    const table=tables[0];
    const owner=table.parent>=0?describe(g.blocks[table.parent]).text:title;
    const task=chartQuestion(g,table.block)||questions[0]?.text||owner;
    if(tables.length===1){
      tableIntent(intent,task,table.block,table.grid);
      const original=g.blocks[table.block];
      if(original.kind==="table"&&!table.grid&&intent.status==="resolved")
        intent.peers=original.head.map(plain).filter(Boolean).map(anchor);
    }
    else if(up.test(task)||down.test(task))unknown(intent,"ambiguous-table-scope");
  }else if(questions.length){
    intent.purpose="question";
    intent.primary=[anchor(questions[0].text)];
  }else if(content.every(r=>r.voice==="quotation")){
    intent.purpose="quotation";
    intent.peers=content.map(r=>anchor(r.text)).filter(Boolean);
  }else if(content.some(r=>r.role==="sequence")){
    intent.purpose="sequence";
    const steps=content.filter(r=>r.role==="sequence").flatMap(r=>r.entries??[r.text]).filter(Boolean);
    intent.peers=steps.length===1?steps:steps.map(anchor);
  }else if(content.some(r=>r.role==="comparison"||r.role==="lookup")){
    intent.purpose=content.some(r=>r.role==="comparison")?"comparison":"lookup";
    intent.peers=content.filter(r=>r.role==="comparison"||r.role==="lookup").flatMap(r=>r.entries??[r.text]).filter(Boolean).map(anchor);
  }else if(content.every(r=>r.role==="figure")){
    intent.purpose="figure";
    unknown(intent,"unread-media");
  }else if(content.some(r=>r.role==="example")){
    intent.purpose="example";
    intent.peers=content.filter(r=>r.role==="example").map(r=>anchor(r.text));
  }else if(ask.test(title)){
    intent.purpose="question";
    if(start===0)intent.primary=[anchor(title)];
  }else if(content.some(r=>r.role==="evidence")){
    intent.purpose="lookup";
    intent.peers=content.filter(r=>r.role==="evidence").map(r=>anchor(r.text));
  }else {
    unknown(intent,"no-unique-task");
  }
}

export function slideIntent(g:DocumentGroup,start:number,end:number,slices:readonly SourceSlice[]=[]):SlideIntent {
  let valid=Number.isInteger(start)&&Number.isInteger(end)&&start>=0&&end>=start&&end<=g.blocks.length;
  let continuedTable=false;
  if(valid&&slices.length){
    const blocks=g.blocks.slice(),seen=new Set<number>();
    for(const {block,from,to,columns} of slices){
      const b=blocks[block];
      if(![block,from,to].every(Number.isInteger)||block<start||block>=end||seen.has(block)||from<0||to<=from){valid=false;break}
      seen.add(block);
      if(b.kind==="table"){
        if(to>b.rows.length||!columns?.length||columns.some((c,i)=>!Number.isInteger(c)||c<0||c>=b.head.length||i>0&&c<=columns[i-1])){valid=false;break}
        continuedTable ||= from>0||to<b.rows.length||columns.length<b.head.length;
        continue;
      }
      if(b.kind!=="list"||columns||to>b.items.length){valid=false;break}
      blocks[block]={...b,items:b.items.slice(from,to),start:b.start===null?null:b.start+from};
    }
    g={...g,blocks};
  }
  const rows=valid?locate(g,start,end):[];
  const parent=rows[0]?.parent??-1;
  const title=parent<0?plain(g.heading??g.name??""):describe(g.blocks[parent]).text;
  const spans:Span[]=rows.map(({block,parent,role,source,voice})=>({block,parent,role,source,voice}));
  if(title&&parent<0){
    const source=g.headingSource;
    spans.unshift({block:-1,parent:-1,role:"heading",voice:"author",source:source?[source.start,source.end]:undefined});
  }
  const intent:SlideIntent={key:"",status:"resolved",purpose:"context",reasons:[],keep:[],boundaries:[],primary:[],peers:[],
    qualifiers:[],forbidden:[],evidence:[],links:[],scope:{start,end,parent},spans};
  if(valid){
    if(slices.length)intent.slices=slices.map(s=>({...s}));
    reading(g,rows,intent,title);
    if(intent.status==="resolved"&&incompleteScope(g,start,end))unknown(intent,"incomplete-shared-scope");
    if(continuedTable&&intent.status==="resolved")unknown(intent,"continued-table");
    if(intent.status==="resolved"){
      const occurrences=new Map<string,number>();
      if(intent.hierarchy)for(const r of rows){
        const key=normalized(anchor(r.text));
        occurrences.set(key,(occurrences.get(key)??0)+1);
      }
      for(const r of rows){
        if(r.role!=="evidence"&&r.role!=="example"||r.parent<start||r.voice!=="author")continue;
        const owner=rows[r.parent-start];
        if(owner?.role!=="heading"||!owner.text||!r.text)continue;
        const from=anchor(owner.text),to=anchor(r.text);
        if(intent.hierarchy&&(occurrences.get(normalized(from))!==1||occurrences.get(normalized(to))!==1||
          !intent.hierarchy.relations.some(part=>part.block===r.block&&part.role==="detail"&&
            part.owners.length===1&&part.owners[0]===r.parent)))continue;
        if(!intent.evidence!.includes(to))intent.evidence!.push(to);
        intent.links!.push({from,to});
      }
    }
  }else unknown(intent,"invalid-interval");
  holdParagraph(intent,rows,g.blocks[start]);
  intent.key="s60."+fingerprint(JSON.stringify([g.lineage,g.localSource,g.semantic?.id,g.headingSource?.hash,
    title,rows.map(r=>r.stamp),intent]));
  return intent;
}
