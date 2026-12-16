import {protectedScope} from "../../src/v4/evidence";
import {witness,type SourceRef as Ref,type Role} from "../../src/v6/binding/model";
import {bounds,compoundBounds} from "../../src/v6/parallel/read";
import {literalUnit} from "../event/units";
import type {Clause} from "../event/model";
import {nominalField} from "./level";

export type {Ref,Clause};
export type Direction={subject:number;order:1|-1|0};
export type Complement=Partial<Record<Exclude<Role,"value"|"axis"|"unit">,Ref>>;
export type Reading=Complement&{field:Ref;axis:Ref[];direction?:Direction;conflict?:string;ordered?:boolean;
  members?:Complement[];fieldParts?:Ref[]};
export type NumberSlot={value:Ref;unit?:Ref;denominator?:Ref;left:number;right:number};
export type Sentence={span:Ref;slots:NumberSlot[];gaps:Ref[];clause:Clause};
export type Fragment={axes:Ref[];event?:Ref;continuation?:Ref;predicate?:Ref};
export function portion(s:Ref,a=0,z=s.text.length){
  const r=witness(s.text,s.owner,a,z);
  return {...r,start:r.start+s.start,end:r.end+s.start};
}
// Captures stay attached to the local source even if two names or values
// are identical. No text search in a concatenated paragraph or document.
export function capture(s:Ref,re:RegExp){
  const m=re.exec(s.text);
  return m?.indices?.slice(1).map(interval=>interval?portion(s,...interval):undefined);
}
export function suffix(s:Ref,re:RegExp){
  const m=re.exec(s.text);
  return m&&m.index+m[0].length===s.text.length?portion(s,0,m.index):s;
}
export const omit=(s:Ref,re:RegExp)=>portion(s,re.exec(s.text)?.[0].length??0);

const uncertain=/\b(?:would|should|must|can|could|might|will|shall|may|reportedly|possibly|probably|approximately|imagine|imaginary|exercise|simulation|scenarios?|targets?|forecast\w*|predict\w*|expect\w*|projected|projections?|estimates?|estimated|planned|assum\w*|illustrations?|illustrative|examples?|fictional|hypothetical|dummy|practice|provisional|claimed?|claiming|says?|said|saying|told|reported|stated|alleged|suggests?|argued|according\s+to|as\s+per|quot(?:e|ed|es)|if|provided|except|excluding|unless|not|unverified|unconfirmed|incomparable|different\s+(?:periods?|dates?|denominators?|definitions?|units?|populations?))\b|예시|예제|가령|연습|가상|모의\s*(?:수치|자료|결과|실험)|시나리오|말했|계획\s*중|확정되지|(?:실제|관측|실측)(?:값|치)?이?\s*아니|가정하|가정한|가정해|가정이다|기대\s*(?:수익|효과|비용|매출)|전망|추정|예상|목표|잠정|전언|허구|예측|조건부|따르면|에\s*의하면|주장|발언|설명했|보도|(?:라|다)고\s*(?:했|말|전|밝|보|주장|적|진술)|(?:할|일)\s*(?:수|것|예정)|확인되지|불확실|각기\s*다른|서로\s*다른|비교할\s*수\s*없/iu;
const punctuation=/[\uFFFC*_\x60~<>{}\[\]“”‘’「」『』«»"?？±≥≤≈≃…]|(?:^|\s)['’]|['’](?:\s|$)/u;
export function uncertainSource(s:string){
  // Distinguish a noun serving as an activity adjunct from a prenominal
  // marker of illustrative data. Keep an unqualified imperative guarded.
  const assertion=s.replace(/\b(?:at|during|before|after|since|until)\s+(?:(?:the|a)\s+[\p{L}-]+\s+of\s+)?practice(?=\s*[,.:;!?]|$)/giu," ");
  return uncertain.test(assertion)||punctuation.test(s);
}
export function unasserted(text:string){
  // The Korean connective after a currency is 원 + 인. Only remove the
  // copular syllable from this guard view, never from the source intervals.
  const assertion=text.replace(/(\d(?:[십백천만억조]+)?\s*원)인(?=\s*데\s*비해)/gu,"$1")
    .replace(/(?:대조|비교)하면|견주면|별로\s*보면/gu,"");
  return uncertainSource(assertion)||!!protectedScope(assertion);
}
const periods=/\b(?:january|february|march|april|may|june|july|august|september|october|november|december|spring|summer|autumn|winter|yesterday|tomorrow|today|year|month|quarter|week|during|since|before|after|throughout|while|when|until)\b|(?:오늘|내일|어제|지난|올해|내년|작년|지난해|이번|다음|전년|전월|익월|상반기|하반기|분기|월말|연말|작주|금년|내달|올봄|올가을|올여름|올겨울|금주|매월|매년)/iu;
const excluded=/\b(?:also|including|excluded|remaining|total|difference|increase|decrease|combined|change|balance|only|overall|both|either|neither|same|of\s+these|other\s+than|out\s+of|except|versus|per|or|and|but|at|in|on|to|by|of|from|for|than|with|without|is|was|are|were|has|had|have|it|they|them|respectively|each|as)\b|포함|제외|가운데|대비|증가|감소|차액|합계|이중|중에서|반면|대신|기준|이상|이하|이내|넘는|미만|초과|정도|이후|이전|까지|부터|경우|한편|중복|(?:^|\s)(?:약|총|합|일부|이\s*중|모두|단|각|각각)(?:\s|$)/iu;
export function validName(r:Ref,proper=false){
  const s=r.text;
  if(!/^[\p{L}\p{M}]+(?:[ \-’'][\p{L}\p{M}]+){0,7}$/u.test(s)||s.length>62||
    periods.test(s)&&!proper||excluded.test(s.replace(/-[\p{L}]+/gu,"x"))||uncertainSource(s)||nominalField(s))return false;
  const keys=s.toLowerCase().split(/\s+/u);
  return !keys.some((k,i)=>bounds.has(k)||compoundBounds.has(k+" "+keys[i+1]));
}
export function fieldAgrees(field:Ref,unit:Ref){
  const name=field.text,dim=unit.text.split(/\s+per\s+/iu)[0].replace(/\s+/gu,"");
  if(nominalField(name)||!name||name.length>96||/\d|순위|날짜|날짜별|등수|식별자|시각|시점$|\b(?:rank|date|identifier|index|clock|timestamp|code|serial|id)\b/iu.test(name))return false;
  if(/(?:온도|기온|수온|체온)$|\btemperature$/iu.test(name))return /^(?:도|°[CF]?|℃|℉|K|degrees?)$/u.test(dim);
  if(/(?:속도|속력)$|\b(?:speed|velocity)$/iu.test(name))
    return /^(?:(?:m|km|cm|mm|ft|mi)\/(?:s|min|h)|mph|kph|knots?)$/u.test(dim)||
      /^(?:miles?|metres?|meters?|kilometres?|kilometers?)\s+per\s+(?:hour|second|minute)$/iu.test(unit.text);
  if(/(?:비율|율|률|비중)$|\b(?:share|proportion|percentage|percent)\b/iu.test(name))return /^(?:%|percent)$/iu.test(dim);
  if(/(?:시간|기간|지연)$|\b(?:duration|elapsed|time|hours?|minutes?|seconds?)$/iu.test(name))return /^(?:시간|분|(?:밀리|마이크로|나노)?초|일|days?|hours?|minutes?|(?:milli|micro|nano)?seconds?|min|h|s|ms|µs|μs|ns)$/u.test(dim);
  if(/(?:요금|단가|가격|금액|비용|수익|매출|임차료|임금|사용료|예산|운임|비)$|\b(?:costs?|prices?|fees?|charges?|rent|profits?|revenue)$/iu.test(name))return /^(?:[£$€₩]|(?:[십백천만억조]+)?원|달러|dollars?|euros?|pounds?)$/u.test(dim);
  if(/(?:길이|거리|높이|너비)$|\b(?:distance|length|width|height)$/iu.test(name))return /^(?:km|m|cm|mm|ft|px|metres?|meters?|miles?|킬로미터|미터|센티미터)$/u.test(dim);
  if(/(?:무게|질량)$|\b(?:weight|mass)$/iu.test(name))return /^(?:mg|g|kg|t|톤|그램|킬로그램|tons?|tonnes?|pounds?|kilograms?)$/u.test(dim);
  if(/건수$/u.test(name))return dim==="건";
  if(/(?:인원|명수|인구)$/u.test(name))return dim==="명";
  return true;
}

// A number is supplied by the clause reader. Re-read *only its edges* to
// recover attached counters, a denominator, or a currency homograph. The
// complete residual on both sides still has to parse in the grammar.
function measure(c:Clause,value:Ref,ko:boolean):NumberSlot|undefined {
  const {owner,raw}=c;
  const token=value.text;
  if(!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)(?:\.\d+)?$/u.test(token)||
      !Number.isFinite(Number(token.replaceAll(",","")))||Number(token.replaceAll(",",""))>Number.MAX_SAFE_INTEGER||
      raw.slice(value.start,value.end)!==token)return;
  const currency=/[£$€₩]/u.test(raw[value.start-1]),left=value.start-Number(currency);
  if(left>c.start&&/[\p{L}\p{N}.,+\-−~±≈<>≤≥]/u.test(raw[left-1]))return;
  const tail=raw.slice(value.end,c.end),after=tail.trimStart(),at=value.end+tail.length-after.length;
  if(currency)return {value,unit:witness(raw,owner,left,value.start),left,right:value.end};
  let len=0;
  if(ko){
    const scaled=/^(?:[십백천만억조]+\s*)?(?:원|달러|유로|명|건|개|회|대|부|권|톤|시간|분|초|리터|점|곳|도|통|팀|마리|장|미터|킬로미터|밀리미터|센티미터|킬로그램|그램|가구|석|배)/u.exec(after)?.[0];
    if(scaled)len=scaled.length;
    const counter=c.words.find(w=>w.start===at&&w.tag==="NNB"&&/^[가-힣]+$/u.test(w.text));
    // Korean classifiers can be productive compounds. Require a tagged
    // bound noun at the numeral or a complete physical unit from the scanner.
    const scanned=c.amounts.find(a=>a.value.start===value.start)?.unit;
    if(counter&&!/^(?:때|수|것|중|이상|이하|정도|차|번째)$/u.test(counter.text))len=Math.max(len,counter.end-at);
    if(scanned?.start===at&&literalUnit(scanned.text))len=Math.max(len,scanned.end-at);
  }
  if(!len){
    const unit=/^[\p{Script=Latin}µμ°℃℉%²³]+(?:\/[\p{Script=Latin}µμ²³]+){0,2}/u.exec(after)?.[0];
    const noun=unit&&c.words.some(t=>t.start===at&&t.tag==="NOUN"&&t.end===at+unit.length);
    if(unit&&(literalUnit(unit)||/^(?:metres?|meters?|miles?|kilograms?|euros?)$/u.test(unit)||
      !ko&&noun&&at!==value.end&&/^[a-z]+s$/iu.test(unit)))len=unit.length;
  }
  let denominator:Ref|undefined;
  if(!ko&&len){
    const denom=/^\s+per\s+(?:(?:hundred|thousand|million)\s+)?[\p{L}-]+/iu.exec(after.slice(len));
    if(denom){
      denominator=witness(raw,owner,at+len,at+len+denom[0].length);
      len+=denom[0].length;
    }
  }
  const unit=len?witness(raw,owner,at,at+len):undefined;
  return {value,unit,denominator,left,right:unit?.end??value.end};
}
export function sentence(c:Clause):Sentence|undefined{
  const span=witness(c.raw,c.owner,c.start,c.end);
  if(c.scope!=="body"||!c.words.length||!c.amounts.length||c.amounts.length>14||span.text.length>1024||
     c.guards.some(g=>["voice","qualified-value","partial-unit","search-limit","unasserted-source"].includes(g)))return;
  const ko=/\p{Script=Hangul}/u.test(span.text);
  const slots:NumberSlot[]=[],gaps:Ref[]=[];
  let cursor=c.start;
  for(const m of c.amounts){
    const slot=measure(c,m.value,ko);
    if(!slot||slot.left<cursor)return;
    gaps.push(witness(c.raw,c.owner,cursor,slot.left));
    slots.push(slot);cursor=slot.right;
  }
  const end=span.end-Number(/[.。]$/u.test(span.text));
  gaps.push(witness(c.raw,c.owner,cursor,end));
  // A single shared Korean calendar complement may govern a later set.
  // Dates inside an axis or between distinct values are not comparable.
  if(gaps.some((g,i)=>/\d/u.test(i?g.text:g.text.replace(/^\d{1,2}월\s+/u,""))))return;
  return {span,slots,gaps,clause:c};
}
