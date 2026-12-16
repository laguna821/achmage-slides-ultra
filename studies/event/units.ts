import {positions} from "../../src/v6/binding/observe";
import type {ScopeCandidate} from "../../src/v6/parallel/contracts";
import {protectedScope} from "../../src/v4/evidence";
import {inside,intersects,witness,type Ref,type Amount,type Block,type Clause} from "./model";
import type {Input} from "../joint/contracts";
// Lexical scanner only: one grammar for signed decimals and compound units.
// No part of the scanner chooses the axis, subject, or measurement role.
const decimal=/^[+−-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?/u;
const symbols=new Set("g kg t µg μg mg m mm nm ft cm km in² m² cm² km² m³ ml mL l L min h s ms µs μs hz Hz kHz MHz GHz N kN dB Pa kPa MPa bar V mV A mA W mW kW MW Wh mWh kWh MWh GWh mAh J MJ GB MB KB lux px bpm rpm ppm % ° °C °F ℃ ℉ € ₩ $ £".split(" "));
const counters=new Set("건 회 분 명 개 권 톤 마리 장 곳 점 시간 초 번 통 병 분기 원 대 팀 자루 매 가구 단위 쪽 상자 마일 리터 벌 포기 석 tons tonnes hours minutes days years seconds units litres liters pounds points persons people dollars kg percent".split(" "));
export function literalUnit(s:string){
  const parts=s.split("/");
  return parts.length<=3&&parts.every((p,i)=>symbols.has(p)||counters.has(p)||parts.length>1&&!!i&&p.length>0&&p.length<=6&&/^[a-z]+$/iu.test(p)||
    (!i&&parts.length>1&&/^[a-z]{2,15}$/iu.test(p))||/^(?:나노|마이크로|밀리|센티|킬로|메가)?(?:미터|초|그램|리터|와트|헤르츠|바이트)$/u.test(p));
}
function readUnit(s:string){
  const chars=s.match(/^[\p{L}°%²³℃℉/]+/u)?.[0]??"";

  for(let i=chars.length;i>0;i--){
    const core=chars.slice(0,i),rest=chars.slice(i);
    if(rest&&!(rest[0]>="가"&&rest[0]<="힣"))continue;
    if(literalUnit(core))return core;
  }
  return "";
}
export function cell(r:Ref):Amount|undefined{
  const text=r.text,n=decimal.exec(text)?.[0];
  if(!n)return;
  const tail=text.slice(n.length).trim();
  if(tail&&!literalUnit(tail))return;
  const value={...r,text:n,end:r.start+n.length};
  return {value,unit:tail?{...r,start:r.end-tail.length,text:tail}:undefined,left:r.start,right:r.end};
}
const cleanQuotes=(s:string)=>s.length>=2&&[["“","”"],["\"","\""],["「","」"],["‘","’"]].some(([a,b])=>s.startsWith(a)&&s.endsWith(b)&&![...s.slice(1,-1)].some(c=>c===a||c===b));
export function clauses({raw,doc}:Input,scopes:ScopeCandidate[]){
  const all:Clause[]=[];
  for(const [owner,b] of doc.blocks.entries()){
    if(!b.passages||b.kind!=="paragraph"||!["body","quote"].includes(b.scope))continue;
    for(const p of b.passages){
      const {axes,rows,conditions}=positions(raw,owner,p,b);
      const scope=scopes.find(s=>s.start===p.start&&s.end===p.end);
      const guards=scope?.barriers.slice()??[];
      // Only evaluate modal scope outside attested calendar complements.
      let assertion=p.value;
      for(const a of axes.slice().sort((x,y)=>y.start-x.start)){
        if(p.words.some(t=>t.start===a.start&&t.tag!=="AUX"&&t.tag!=="VERB"))
          assertion=assertion.slice(0,a.start-p.start)+" "+assertion.slice(a.end-p.start);
      }
      if(p.interrupted||protectedScope(assertion))guards.push("protected-syntax");
      if(b.scope==="quote"&&cleanQuotes(p.value.trim())){
        const i=guards.indexOf("voice");if(i>=0)guards.splice(i,1);
      }
      const candidates=[...rows.map(r=>r.value),...p.words.filter(t=>t.tag==="SN"||t.tag==="NUM")].sort((a,b)=>a.start-b.start);
      const amounts:Amount[]=[];
      for(const x of candidates){
        if(axes.some(a=>intersects(a,x))||amounts.some(r=>intersects(r.value,x)))continue;
        let start=x.start;
        if(start>p.start&&["−","+","-"].includes(raw[start-1])&&(start===p.start+1||!raw[start-2].trim()||raw[start-2]==="("))start--;
        const s=raw.slice(start,p.end),literal=decimal.exec(s)?.[0];if(!literal)continue;
        const value=witness(raw,owner,start,start+literal.length),prev=rows.find(r=>intersects(r.value,value));
        const tail=raw.slice(value.end,p.end),clean=tail.trimStart();
        const u=readUnit(clean),loc=value.end+tail.length-clean.length;
        let unit=u?witness(raw,owner,loc,loc+u.length):prev?.unit;
        if(unit&&axes.some(a=>intersects(a,unit!)))unit=undefined;
        if(prev?.unit&&prev.unit.start<value.start)unit=prev.unit;
        if(!unit&&(!tail[0]?.trim()||clean[0]==="°")){
          const next=p.words.find(t=>t.start===loc);
          if(next?.tag==="NOUN"&&next.language==="en"&&!axes.some(a=>intersects(a,next))&&
             p.words.some(t=>t.start>=next.end&&t.tag==="ADP"))unit=witness(raw,owner,next.start,next.end);
        }
        if(!unit&&tail[0]?.trim()&&/[\p{L}%°/]/u.test(tail[0]))guards.push("unresolved-suffix");
        if(unit&&raw[unit.end]==="/")guards.push("partial-unit");
        if(!scope&&!unit)guards.push("unwitnessed-measure");
        amounts.push({value,unit,left:Math.min(start,unit?.start??start),right:Math.max(value.end,unit?.end??value.end)});
      }
      if(amounts.length>24||p.words.length>300)continue;
      if(conditions.length===1&&conditions[0].text.toLowerCase()==="total"&&amounts.length&&conditions[0].end<=amounts[0].left&&
         p.words.some(t=>t.tag==="AUX"&&inside(conditions[0].end,amounts[0].left)(t))){
        const i=guards.indexOf("condition-scope");if(i>=0)guards.splice(i,1);
      }else if(conditions.length)guards.push("qualified");
      all.push({raw,start:p.start,end:p.end,owner,words:p.words,scope:b.scope,dates:axes,conditions,guards:[...new Set(guards)],amounts});
    }
  }
  return all;
}
