import {type MaterialReport} from "../../src/v6/materials/model";
import {assign,frame,observationRoles,occurrence,witness,type ResolutionTrace,type SharedRole} from "../../src/v6/binding/model";
import {resolveRoleLinks,type Observations} from "../document/role-links";
import {literalUnit} from "../event/units";
import {trial,type Region} from "../joint/contracts";
import {distinctNames} from "./visible-name";
import {englishCaption,englishFragments,englishReadings} from "./comparison-en";
import {koreanCaption,koreanFragments,koreanRun} from "./comparison-ko";
import {capture,fieldAgrees,sentence,unasserted,uncertainSource,validName,
  type Clause,type Ref,type NumberSlot,type Sentence,type Reading} from "./comparison-grammar";

const hangul=/\p{Script=Hangul}/u;
const comparisons=new WeakMap<ResolutionTrace,Reading>();
export const composedComparison=(t:ResolutionTrace)=>comparisons.has(t);
export function localFragments(p:Clause){
  const s=sentence(p);
  return s?(hangul.test(s.span.text)?koreanFragments(s):englishFragments(s)):[];
}

// Build the local observations before applying any sharing edges. A measured
// unit is never borrowed across a sentence solely on physical proximity.
function bind(from:number,end:number,slots:NumberSlot[],r:Reading,kind:"list"|"prose",ellipsis:boolean,budget:number,declared?:Ref,observed?:Observations){
  const {field,axis}=r,barriers:string[]=[],links:SharedRole[]=[];
  if(axis.length!==slots.length||slots.length<2||slots.length>14)return;
  if(!distinctNames(axis.map(x=>x.text))||axis.some((a,i)=>!validName(a,kind==="prose"&&/^\p{Lu}[\p{Ll}]+$/u.test(a.text))||
    a.owner!==slots[i].value.owner))barriers.push("invalid-axis");
  const units=slots.flatMap(s=>s.unit??[]),unit=units[0]??declared;
  if(declared&&units.some(u=>u.text!==declared.text))barriers.push("unit-change");
  if(!unit&&!r.count)barriers.push("missing-unit");
  if(unit&&(!fieldAgrees(field,unit)||units.some(u=>u.text!==unit.text)))barriers.push("unit-change");
  if(unit&&!declared&&units.length!==slots.length&&(!ellipsis||units.length!==1||
     !(slots[0].unit||slots.at(-1)!.unit)||/^[£$₩€]$/u.test(unit.text)))barriers.push("unit-scope");
  const inputs=slots.map((m,i)=>{
    const row=frame(m.value);
    row.domain=r.ordered?axis.slice():[axis[i]];
    for(const a of row.domain)row.candidates.push({role:"axis",ref:a,via:"syntax"});
    if(m.unit)assign(row,"unit",m.unit,"measure");
    if(r.fieldParts)row.fieldParts=r.fieldParts;
    return row;
  });
  for(const role of observationRoles){
    if(role==="axis"||role==="value")continue;
    const common=role==="unit"?unit:role==="denominator"?r.denominator??slots.find(m=>m.denominator)?.denominator:r[role];
    const receivers:number[]=[];
    for(const [i,row] of inputs.entries()){
      const direct=role==="unit"?row.unit:role==="denominator"?slots[i].denominator:r.members?.[i]?.[role];
      if(direct&&role!=="unit")assign(row,role,direct,"syntax");
      if(direct&&common&&direct.text.toLowerCase()!==common.text.toLowerCase())barriers.push("changed-"+role);
      if(!common||direct&&occurrence(direct)!==occurrence(common))continue;
      if(!direct&&role!=="unit"&&common.owner===row.value.owner&&common.start>=(slots[i-1]?.right??from)&&
        common.end<=row.value.start)assign(row,role,common,"syntax");
      if(!direct&&role==="unit"&&barriers.includes("unit-scope"))continue;
      receivers.push(i);
    }
    if(common&&receivers.length)links.push({role,donor:common,receivers});
  }
  const resolved=resolveRoleLinks(inputs,{links,ordered:r.ordered,paired:!r.ordered,budget,barriers,observed});
  const first=Math.min(from,field.start,...links.map(x=>x.donor.start));
  const group:Region={source:"operands",start:first,end,why:resolved.reasons,paths:[]};
  trial(group,"composed-comparison","body",resolved.rows,[]);
  const t=group.paths[0];
  t.rows=resolved.rows;t.shared=resolved.shared;t.search=resolved.search;t.kind=kind;
  if(t.reasons.length&&t.search.state==="unique"){t.search.state="none";t.search.solutions=0}
  comparisons.set(t,r);
  return t;
}

// Only a distributive reference to the entire closed set can supply an
// otherwise absent dimension. A singular, numeral or named subset cannot.
function declaredUnit(ref:Ref,n:number){
  if(unasserted(ref.text))return;
  const declaration=capture(ref,/^(both|all)\s+(?:values|amounts|measurements|figures|readings)\s+(?:are|were)\s+(?:expressed\s+|measured\s+|given\s+)?in\s+([\p{L}°℃℉%µμ/²³]+)[.。]?$/diu)??
    capture(ref,/^(두|모든|전체)\s*(?:값|수치|측정값|관측값)(?:들)?의\s*단위는\s*([\p{L}°℃℉%µμ/²³]+?)(?:이다|입니다|다)[.。]?$/du);
  if(!declaration?.[0]||!declaration[1]||/^(?:both|두)$/iu.test(declaration[0].text)&&n!==2)return;
  const unit=declaration[1];
  if(literalUnit(unit.text)||/^(?:metres?|meters?|miles?|kilograms?|euros?)$/u.test(unit.text))return unit;
}
function authorizedCost(prior:string|undefined,part:Sentence){
  if(!prior||!/\bwill\s+cost\s+[£€$₩]/iu.test(part.span.text))return false;
  const target=/\b(?:approved|adopted|fixed|agreed(?:\s+(?:to|on))?)\s+(?:(?:the|a|an|lower|higher|new|annual|regular|monthly|fixed|revised)\s+)*(?:fees?|prices?|costs?|rates?|charges?)\s+for\s+([^.!?]+)/iu.exec(prior)?.[1];
  if(!target)return false;
  const terms=(s:string)=>s.toLowerCase().match(/[\p{L}-]+/gu)?.filter(k=>!/^(?:the|a|an|to|for|on|of|and|in|with|this|that|their|our)$/u.test(k)).map(k=>k.replace(/s$/u,""))??[];
  const recipients=new Set(terms(target));
  const subjects=part.gaps.filter(x=>/\bwill\s+cost$/iu.test(x.text));
  return subjects.length>0&&subjects.every(x=>{
    const names=terms(x.text.replace(/\s+will\s+cost$/iu,""));
    // A restrictive modifier can name a subclass of the approved group.
    return names.length>0&&(names.every(k=>recipients.has(k))||
      names.length>1&&/\b(?:who|which|that)\b/iu.test(target)&&names.slice(0,-1).every(k=>recipients.has(k)));
  });
}
// Join independent clause observations without requiring any complete
// sentence rule to have proposed a track. Each recipient owns its axis,
// number and unit. Only an overt event can lend its head, and no lexical
// residue (e.g. a changed agent, denominator or date) can be bypassed.
function assembleObservations(run:readonly Sentence[],source?:Observations):Reading|undefined{
  if(!source||run.length<2||run.some(s=>s.slots.length!==1))return;
  const axes:Ref[]=[],members:NonNullable<Reading["members"]>=[];
  let field:Ref|undefined,predicate:Ref|undefined;
  const dimension=run[0].slots[0].unit;
  if(!dimension||!literalUnit(dimension.text))return;
  for(const [i,s] of run.entries()){
    const {clause:c,span}=s,slot=s.slots[0],unit=slot.unit;
    if(!unit||unit.text!==dimension.text||slot.denominator||c.scope!=="body"||c.dates.length||
        c.conditions?.length||c.guards.some(x=>x!=="cardinality")||unasserted(span.text))return;
    const f=source.get(slot.value.start);
    if(!f||f.value.owner!==slot.value.owner||f.value.end!==slot.value.end)return;
    const heads=(basis:string)=>[...new Map(f.candidates.filter(x=>!x.against?.length&&x.basis===basis)
      .map(x=>[occurrence(x.ref),x.ref])).values()];
    const events=heads("event-head"),pairs=heads("paired-axis");
    if(events.length>1||pairs.length>1||(!events.length&&!i))return;
    const local=events[0];
    if(local){
      if(field&&field.text.normalize("NFC").toLowerCase()!==local.text.normalize("NFC").toLowerCase())return;
      field??=local;
    }
    let axis:Ref|undefined=pairs[0];
    if(!axis&&i&&!local){
      // An ellipsis must be a complete nominal remnant before its own
      // measure. A pronoun, conjunction or free adjective is not such a row.
      const np=c.words.filter(w=>w.end<=slot.left&&w.start>=span.start);
      if(!np.length||!np.every(w=>["PROPN","NOUN","NNP","NNG","SL"].includes(w.tag)))return;
      axis=witness(c.raw,c.owner,np[0].start,np.at(-1)!.end);
    }
    if(!axis||axis.owner!==c.owner||axis.end>slot.left||axis.start<span.start||
       !validName(axis)||axes.some(x=>x.text.toLowerCase()===axis!.text.toLowerCase()))return;
    const syntax=heads("finite-head").filter(x=>local&&x.start===local.start&&x.end===local.end);
    const verb=syntax[0];
    if(!i)predicate=verb;
    if(local&&!!predicate!==!!verb)return;
    const parts=[axis,slot.value,unit,...local?[local]:[]].sort((a,b)=>a.start-b.start);
    let at=span.start;
    for(const part of parts){
      if(part.start<at||part.end>span.end||part.owner!==c.owner||part.text!==c.raw.slice(part.start,part.end))return;
      const rest=c.raw.slice(at,part.start).trim();
      if(rest&&!/^(?:이|가|은|는|에서|에서는|the|a|an)$/iu.test(rest))return;
      at=part.end;
    }
    if(!/^(?:이었|였|이)?(?:다|습니다)?[.。]?$/u.test(c.raw.slice(at,span.end).trim()))return;
    axes.push(axis);members.push({field:local,predicate:verb});
  }
  if(!field||!fieldAgrees(field,dimension))return;
  return {field,predicate,axis:axes,members};
}
function narrative(raw:string,run:Sentence[],previous:Clause|undefined,budget:number,following?:Clause,observed?:Observations){
  const a=run[0],last=run.at(-1)!;
  const ko=hangul.test(a.span.text);
  if(run.some(x=>hangul.test(x.span.text)!==ko))return;
  const prior=previous&&raw.slice(previous.start,previous.end);
  if(prior&&uncertainSource(prior))return;
  for(const part of run){
    const approved=authorizedCost(prior,part);
    if(unasserted(approved?part.span.text.replace(/\bwill\s+(?=cost\s+[£€$₩])/iu,""):part.span.text))return;
  }
  const readings=(ko?[koreanRun(run,previous)]:englishReadings(run,previous)).filter((r):r is Reading=>!!r);
  const assembled=assembleObservations(run,observed);
  if(assembled)readings.push(assembled);
  const slots=run.flatMap(s=>s.slots);
  const declared=following&&!following.amounts.length&&following.scope==="body"&&!raw.slice(last.span.end,following.start).trim()?
    declaredUnit(witness(raw,following.owner,following.start,following.end),slots.length):undefined;
  const paths:ResolutionTrace[]=[];
  // Equivalent derivations enter once. Union the axis incidence of
  // structurally compatible parses before solving their shared assignment.
  const alternatives=[...new Map(readings.map(r=>[JSON.stringify(r),r]))]
    .sort(([x],[y])=>x<y?-1:x>y?1:0).map(([,r])=>r);
  for(const reading of alternatives){
    if(!reading||previous&&reading.field.start<a.span.start&&unasserted(raw.slice(previous.start,previous.end)))continue;
    const peers=alternatives.filter(x=>x!==reading&&x.ordered===reading.ordered&&
      occurrence(x.field)===occurrence(reading.field)&&x.axis.length===slots.length);
    let evidence=observed;
    if(peers.length&&observed){
      const joint=new Map<number,NonNullable<ReturnType<Observations["get"]>>>();
      slots.forEach(({value},i)=>{
        const row=observed.get(value.start);
        if(row)joint.set(value.start,{...row,candidates:[...row.candidates,...peers.map(x=>({
          role:"axis" as const,ref:x.axis[i],via:"syntax" as const,basis:"paired-axis"}))]});
      });
      evidence=joint;
    }
    const t=bind(a.span.start,declared?following!.end:last.span.end,slots,reading,"prose",run.length===1,budget,declared,evidence);
    if(t){if(t.search&&reading===assembled)t.search.source="observations";paths.push(t);budget=Math.max(0,budget-(t.search?.states??0))}
  }
  return paths;
}

function records(raw:string,doc:MaterialReport,first:number,next:number,caption:Clause,budget:number){
  if(next-first<2||next-first>14||caption.amounts.length||caption.scope!=="body")return;
  const title=witness(raw,caption.owner,caption.start,caption.end);
  if(unasserted(title.text)||raw.slice(caption.end,doc.blocks[first].start).trim())return;
  const ko=hangul.test(title.text)?koreanCaption(title):undefined;
  const captionField=ko?{field:ko}:englishCaption(title);
  if(!captionField)return;
  const axis:Ref[]=[],slots:NumberSlot[]=[];
  for(let i=first;i<next;i++){
    const b=doc.blocks[i],p=b.passages?.[0];
    if(!p||p.interrupted||!p.words.length||b.scope!=="body"||b.passages!.length!==1||
      !/^[-*+]\s+$/u.test(raw.slice(b.start,p.start))||raw.slice(p.end,b.end).trim()||unasserted(p.value))return;
    const text=witness(raw,i,p.start,p.end);
    const match=capture(text,/^(.+?)(?:\s*[—–:：·]\s*|\s+)(\d{1,3}(?:,\d{3})+|\d+)(?:\s*)([\p{L}%°]+)$/du);
    if(!match?.[0]||!match[1]||!match[2]||!validName(match[0])||!p.words.some(w=>w.start===match[1]!.start))return;
    const [label,value,unit]=match;
    if(!/^(?:0|[1-9]\d*|[1-9]\d{0,2}(?:,\d{3})+)$/u.test(value.text)||Number(value.text.replaceAll(",",""))>Number.MAX_SAFE_INTEGER)return;
    if(!hangul.test(unit.text)&&!p.words.some(w=>w.start===unit.start&&w.end===unit.end&&w.tag==="NOUN")&&unit.text!=="%")return;
    axis.push(label);
    slots.push({value,unit,left:value.start,right:unit.end});
  }
  return bind(title.start,doc.blocks[next-1].end,slots,{...captionField,axis},"list",false,budget);
}

// A resolved anaphor can extend one incomplete antecedent. An ordinary
// overlap never erases an independently resolved actor, metric or unit.
export function extendsAnaphor(t:ResolutionTrace,part:ResolutionTrace){
  if(!composedComparison(t)||part.kind!=="prose"||part.scope!==t.scope||
     part.rows.length+1!==t.rows.length||part.start<=t.rows[0].value.end)return false;
  return part.rows.every((r,i)=>{
    const full=t.rows[i+1];
    const same=(a?:Ref,b?:Ref)=>!!a&&!!b&&a.owner===b.owner&&a.start===b.start&&a.end===b.end;
    return same(r.value,full.value)&&same(r.axis,full.axis)&&same(r.unit,full.unit)&&
      !r.actor&&(!r.predicate||/^(?:were|was|are|is)$/iu.test(r.predicate.text))&&!r.entity&&!r.condition&&!!r.field&&
      /^(?:corresponding|other|respective)\s+(?:figures?|rates?|values?|numbers?|amounts?|results?)$/iu.test(r.field.text);
  });
}

// A false assertion can be explicit in the following sentence even when
// every number parses correctly. Only contextual retractions directed at
// the figures can veto a previous, otherwise self-contained statement.
const retraction=/\b(?:figures?|values?|rates?|percentages?|proportions?|numbers?|these|those|both|amounts?|counts?|results?|totals?|data|they)\b[^.?!]{0,120}\b(?:provisional|illustrative|invented|fabricated|falsified|fictional|hypothetical|examples?|targets?|forecasts?|projections?|estimates?|unconfirmed|unverified|incomparable|not\s+(?:actual|measured|verified|comparable)|(?:different|inconsistent|incompatible)\s+(?:(?:measurement|reporting|observation|reference|time|accounting)\s+)?(?:dates|periods|windows|currencies|definitions|units|populations|denominators|bases|samples|cohorts|scales))\b|(?:수치|결과|자료|값|금액|숫자|이는|모두)[^.!?]{0,72}(?:가정|예시|예측|가상|잠정|허구|조작|날조|허위|미확정|예상|미검증|추정|전망|실제가\s*아)|(?:분모|기간|집계\s*기준|대상|단위|통화)[^.!?]{0,28}(?:서로\s*)?(?:달라|달랐다|다르)|비교할\s*수\s*없/iu;
// The directive may precede its object. Require either an explicit backward
// reference or a complete bare prohibition; unrelated decisions remain local.
const directive=/^(?:please\s+)?(?:(?:do\s+not|don['’]t|never)\s+compare|disregard|ignore|withdraw|discard)\s*(?:(?:these|those|both|the|the\s+preceding|the\s+above)\s+(?:figures?|values?|rates?|numbers?|amounts?|counts?|results?|totals?|data)|them|these|those)?[.!]?$/iu;
const withdrawn=/^(?:(?:these|those|both|the|the\s+above|the\s+preceding)\s+(?:figures?|values?|rates?|numbers?|amounts?|counts?|results?|totals?|data)|they|these|those)\s+(?:(?:are|were|have\s+been|should\s+be|must\s+be)\s+(?:wrong|incorrect|erroneous|false|invalid|inaccurate|unreliable|withdrawn|retracted|discarded|ignored)|(?:must|should|can|may)\s*not\s+be\s+compared|cannot\s+be\s+compared)\b/iu;
const takenBack=/^(?:(?:위|앞의|해당|두|이|그|이들|앞서\s*제시한)\s*)?(?:수치|숫자|금액|결과|값|자료|비율)(?:들)?(?:은|는|이|가|을|를|의)?\s*(?:비교(?:를\s*금지|하(?:지\s*(?:마|말|않)|면\s*안)|해선\s*안|해서는\s*안)|틀렸|틀린|잘못|부정확|오류|거짓|철회|무효|취소|폐기|사용하지\s*마)/u;
const revoke=/\b(?:retract(?:ed|s)?|withdr(?:aw(?:s|n)?|ew)|rescind(?:ed|s)?|invalidate(?:d|s)?|disavow(?:ed|s)?|discard(?:ed|s)?|revoke(?:d|s)?)\b/iu;
const referent=/^(?:(?:both|all|the|these|those|our|my|previous|above|preceding|two|earlier|reported|published)\s+)*(?:figures?|measurements?|numbers?|results?|counts?|rates?|totals?|values?|readings?|amounts?|data)\b|^(?:them|these|those)\s*[.!]?$/iu;
function withdrawal(text:string){
  if(/\b(?:never|not|could|would|might|if|unless|will|should)\b|n['’]t\b|(?:않|아니|예정|철회할|철회하지)/iu.test(text))return false;
  const action=revoke.exec(text);
  if(action){
    const after=text.slice(action.index+action[0].length).trim();
    const before=text.slice(0,action.index).trim();
    // Active objects and passive subjects occupy different source slots.
    if(referent.test(after))return true;
    if(/\b(?:was|were|is|are|been|being|got)(?:\s+\p{L}+ly)?$/iu.test(before)&&
       (referent.test(before)||/^(?:they|these|those)\b/iu.test(before)))return true;
  }
  const object=/(?:^|\s)(?:(?:앞의|앞서|위의?|해당|이|그|두|모든|전체|앞서\s*제시한)\s*)*(?:측정값|관측값|수치|숫자|금액|결과|값|자료|비율)(?:들)?(?:을|를|은|는|이|가|의)?\s*/u.exec(text);
  return !!object&&/^(?:(?:모두|전부|즉시|공식적으로|뒤늦게|일괄)\s+)*(?:철회|취소|폐기|무효화|번복)(?:했|하였|됐|되었|된|한|한다|합니다|되었습니다|된다|되었다|함|한다|$)/u.test(text.slice(object.index+object[0].length));
}
// Resolve a member reference against the actual ordered series before
// applying a discourse veto. A bad observation invalidates its dependent
// comparison, not another numeric event or an unrelated proposal.
function memberVeto(text:string,length:number){
  const assertion=text.replace(/,\s*not\s+(?:the\s+)?(?:first|second|third|fourth|fifth|former|latter|last)\b.*$/iu,"");
  if(/\b(?:not|never|could|would|might|if|unless|will)\b|n['’]t\b|않|아니|예정|철회할|철회하지/iu.test(assertion))return -1;
  const en=/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|final|former|latter|\d+(?:st|nd|rd|th))\s+(?:figure|measurement|number|result|count|rate|total|value|reading|amount)\b/iu.exec(text);
  const ko=/(?:^|\s)(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열|마지막|\d+)\s*(?:번\s*째|째)?\s*(?:측정값|관측값|수치|숫자|금액|결과|값|비율)/u.exec(text);
  const key=(en??ko)?.[1].toLowerCase();
  if(!key)return -1;
  const words=en?["first","second","third","fourth","fifth","sixth","seventh","eighth","ninth","tenth"]:
    ["첫","두","세","네","다섯","여섯","일곱","여덟","아홉","열"];
  const i=/^(?:last|final|마지막)$/u.test(key)?length-1:/^\d/u.test(key)?parseInt(key,10)-1:
    key==="former"||key==="latter"?length===2?Number(key==="latter"):-1:words.indexOf(key);
  if(i<0||i>=length)return -1;
  const mention=(en??ko)!;
  const left=text.slice(0,mention.index).trim(),right=text.slice(mention.index+mention[0].length).trim();
  const verb=revoke.exec(left);
  const direct=verb&&/^(?:(?:the|our|my)\s*)?$/iu.test(left.slice(verb.index+verb[0].length).trim());
  const invalid=/^(?:is|was|has been|had been)\s+(?:wrong|incorrect|erroneous|invalid|inaccurate|unreliable|withdrawn|retracted|revoked|discarded)\b/iu.test(right)||
    /^(?:을|를|은|는|이|가)?\s*(?:철회|취소|폐기|무효|잘못|틀렸|오류|부정확)/u.test(right);
  return direct||invalid?i:-1;
}
const incompatibleBasis=/(?:두|모든|각|이|위|해당|이들|그)?\s*(?:수치|금액|측정값|비율|값|자료|결과)(?:들)?(?:의|은|는|이|가)?\s*(?:분모|집계\s*기준|대상\s*집단|척도|모집단|표본|산정\s*기준|기준\s*시점|기준|단위)(?:은|는|이|가)?\s*(?:서로\s*)?(?:다르(?:다|며|고|기|게)|달랐|일치하지\s*않|상이하)/u;
function retracts(text:string){
  const s=text.trim();
  if(/(?:철회|취소|폐기)하지\s*않|(?:철회|취소|폐기)한\s*것이\s*아니/u.test(s))return false;
  return withdrawal(s)||incompatibleBasis.test(s)||retraction.test(s)||directive.test(s)||withdrawn.test(s)||takenBack.test(s);
}

// One forward pass keeps the currently addressable source set. A blank
// line and an explanatory sentence do not invalidate its anaphors. A new
// quantitative event, protected region or voice does. Attach vetoes by
// occurrence so an alternative grammar cannot bypass the same evidence.
export function discourseVetoes(raw:string,doc:MaterialReport,traces:ResolutionTrace[]){
  const endings=new Map<number,ResolutionTrace[]>(),veto=new Map<number,string>();
  for(const t of traces){
    if(t.status!=="confirmed"||t.scope!=="body"||!["prose","list"].includes(t.kind))continue;
    const last=t.rows.at(-1)?.value;if(!last)continue;
    const p=doc.blocks[last.owner]?.passages?.find(x=>x.start<=last.start&&last.end<=x.end);
    if(!p)continue;
    const rows=endings.get(p.start)??[];rows.push(t);endings.set(p.start,rows);
  }
  let active:ResolutionTrace[]=[];
  for(const [owner,b] of doc.blocks.entries()){
    if(b.kind==="space")continue;
    if(!b.passages?.length||b.scope!=="body"||!["paragraph","list"].includes(b.kind)){active=[];continue}
    for(const p of b.passages){
      const text=p.value.trim();
      if(p.interrupted||raw.slice(p.start,p.end)!==p.value||
        /[“”「」『』"]|\b(?:said|claims?|claimed|according\s+to|reportedly|quoted|stated)\b|따르면|전언|(?:라|다)고\s*(?:말|주장|밝|전|했)/iu.test(text)){
        active=[];continue;
      }
      if(active.length){
        const retract=retracts(text);
        for(const t of active){
          const unit=declaredUnit(witness(raw,owner,p.start,p.end),t.rows.length);
          const conflict=unit&&t.rows.some(row=>row.unit?.text!==unit.text);
          const member=memberVeto(text,t.rows.length);
          if(member>=0)veto.set(t.rows[member].value.start,"qualified-comparison");
          if(retract||conflict)for(const row of t.rows)
            veto.set(row.value.start,conflict?"conflicting-unit-declaration":"qualified-comparison");
        }
      }
      const next=endings.get(p.start);
      if(next)active=next;
      else if(/\d/u.test(text))active=[];
    }
  }
  return veto;
}
// A closed contrast in another paragraph is not itself a qualification
// of the next statement. A refusal or incompatible basis still follows
// the data, including over a blank line.
export function antecedentGuard(text:string,detached:boolean){
  if(retracts(text))return "qualified-antecedent";
  const source=text.replace(/[?？]\s*$/u,"");
  if(!uncertainSource(source))return;
  const rest=source.replace(/(?:각기|서로)\s*다른/gu," ");
  if(detached&&rest!==source&&!uncertainSource(rest)&&/[.。]\s*$/u.test(text)&&
    !/(?:비교|측정|분모|분자|대상|모집단|표본|집계|산정|기준|단위|기간|시점|수치|데이터|통계|정의|척도|조건|범위|방식|비율|지표|결과|자료|신뢰|오류|철회|잘못)/u.test(rest))
    return "detached-contrast";
  return "qualified-antecedent";
}
export function relationGuard(raw:string,doc:MaterialReport,t:ResolutionTrace,heldOwners:ReadonlySet<number>,veto?:ReadonlyMap<number,string>){
  if(!["prose","list"].includes(t.kind)||t.scope!=="body")return;
  const withdrawn=t.rows.map(r=>veto?.get(r.value.start)).find(Boolean);
  if(withdrawn)return withdrawn;
  if(t.rows.some(r=>heldOwners.has(r.value.owner)))return "qualified-heading";
  const reading=comparisons.get(t);
  if(reading?.conflict)return reading.conflict;
  if(reading?.direction){
    // Compare only after every member has the same verified unit. A tie
    // cannot support a strict claim, nor can a direction of unknown sign.
    const {order,subject}=reading.direction;
    const values=t.rows.map(r=>Number(r.value.text.replaceAll(",","")));
    if(!order||!Number.isFinite(values[subject])||
       values.some((n,i)=>i!==subject&&!(order*(values[subject]-n)>0)))return "contradictory-direction";
  }
  const {field,unit}=t.rows[0]??{};
  if(field&&/^(?:corresponding|other|respective)\s+(?:figures?|rates?|values?|numbers?|amounts?|results?)$/iu.test(field.text))return "unresolved-antecedent";
  if(field&&unit&&!fieldAgrees(field,unit))return "inconsistent-dimension";
  const first=t.rows[0]?.value;
  if(!first)return;
  const opened=doc.blocks[first.owner];
  const at=opened?.passages?.findIndex(p=>p.start<=first.start&&first.start<p.end);
  if(at!==undefined&&at>=0){
    const prior=opened.passages![at-1]??doc.blocks[first.owner-(doc.blocks[first.owner-1]?.kind==="space"?2:1)]?.passages?.at(-1);
    // Preserve a separately written forecast or attribution, including a
    // caption immediately before a list, for *every* reader of the track.
    if(prior&&(!raw.slice(prior.end,opened.passages![at].start).trim()||t.kind==="list")){
      const guard=antecedentGuard(prior.value,at===0&&t.kind==="prose");
      if(guard==="qualified-antecedent")return guard;
    }
  }
  const last=t.rows.at(-1)?.value.owner;
  if(last===undefined)return;
  const group=doc.blocks[last];
  const offset=t.rows.at(-1)!.value.start;
  const p=group?.passages?.findIndex(x=>x.start<=offset&&offset<x.end);
  if(p===undefined||p<0)return;
  const current=group.passages![p];
  const next=group.passages![p+1]??doc.blocks[last+(doc.blocks[last+1]?.kind==="space"?2:1)]?.passages?.[0];
  if(!veto&&next&&!raw.slice(current.end,next.start).trim()&&retracts(next.value))return "qualified-comparison";
  if(!composedComparison(t)){
    const segment=raw.slice(Math.min(t.start,opened.passages?.[at??-1]?.start??t.start),Math.max(t.end,current.end));
    if(/\bwill\b/iu.test(segment))return "unasserted-comparison";
    if(/\b(?:according\s+to|said|claimed|reported|reportedly|forecast\w*|estimates?|estimated|predicted|projected|imagine|imaginary|fictional|assum\w*|example|illustrative|hypothetical|suppose)\b|따르면|주장|발언|전망|예시|가령|예측|예상|추정|가상|가정하|[“”「」『』]/iu.test(segment))return "unasserted-comparison";
  }
}

// Whitespace does not close an open parallel construction. Structural
// ownership, interruption, a new event or an explicit change of voice does.
// Each connected run receives a separate budget, including failed parses.
export function comparisonsIn(raw:string,doc:MaterialReport,clauses:Clause[],limit:number,observed?:Observations){
  const result:ResolutionTrace[]=[],limited=new Set<number>();
  const byOwner=new Map<number,Clause[]>();
  for(const p of clauses){
    const a=byOwner.get(p.owner)??[];a.push(p);byOwner.set(p.owner,a);
  }
  const heldOwners=new Set<number>(),ancestors:boolean[]=[];
  const successor=new Map(clauses.slice(1).map((c,i)=>[clauses[i],c]));
  let previous:Clause|undefined,pending:Clause[]=[],activeEvent:string|undefined;
  function flush(){
    if(!pending.length)return;
    const window=pending,prior=previous;
    previous=undefined;pending=[];activeEvent=undefined;
    const total=window.reduce((n,p)=>n+p.amounts.length,0);
    const cost=window.reduce((n,c)=>n+c.words.length,0)*total;
    if(total<2)return;
    if(total>14||cost>limit){
      for(const p of window)for(const a of p.amounts)limited.add(a.value.start);
      return;
    }
    const run=window.flatMap(c=>sentence(c)??[]);
    if(run.length!==window.length)return;
    const paths=narrative(raw,run,prior,limit-cost,successor.get(window.at(-1)!),observed);
    for(const t of paths??[]){
      if(t.search?.state==="limit")for(const row of t.rows)limited.add(row.value.start);
      result.push(t);
    }
  }
  for(let i=0;i<doc.blocks.length;i++){
    const b=doc.blocks[i];
    if(b.kind==="space")continue;
    if(b.kind==="heading"){
      const header=raw.slice(b.start,b.end).trim().replace(/[?？]$/u,"");
      const depth=header.match(/^#{1,6}(?=\s)/u)?.[0].length??(/\n\s*-+\s*$/u.test(header)?2:1);
      ancestors.length=depth-1;
      ancestors.push(uncertainSource(header));
    }
    const held=ancestors.some(Boolean);
    if(held)heldOwners.add(i);
    if(b.kind==="list"){
      flush();
      let next=i+1;
      while(doc.blocks[next]?.kind==="list")next++;
      if(held)for(let j=i+1;j<next;j++)heldOwners.add(j);
      if(previous&&!held&&next-i<=limit){
        const t=records(raw,doc,i,next,previous,limit);
        if(t)result.push(t);
      }
      previous=undefined;i=next-1;continue;
    }
    const parts=byOwner.get(i);
    if(!parts||b.scope!=="body"||parts.length!==b.passages?.length||b.issues.some(s=>s==="limit"||s==="language-unavailable"||s==="projection")||
       held||b.passages.some(p=>p.interrupted||raw.slice(p.start,p.end)!==p.value)){
      flush();previous=undefined;continue;
    }
    for(const p of parts){
      const before=pending.at(-1)??previous;
      if(before&&raw.slice(before.end,p.start).trim()){flush();previous=undefined}
      if(!p.amounts.length){flush();previous=p;continue}
      const event=observed?.get(p.amounts[0].value.start)?.candidates.find(c=>c.basis==="event-head")?.ref;
      const eventKey=event?.text.normalize("NFC").toLowerCase();
      if(pending.length&&eventKey&&activeEvent&&eventKey!==activeEvent)flush();
      if(pending.length&&eventKey&&!activeEvent&&hangul.test(eventKey))flush();
      if(p.amounts.length>1&&pending.length&&
         !/^(?:(?:the\s+)?(?:corresponding|respective|other)\b|it\b|이에\s*비해|반면)/iu.test(raw.slice(p.start,p.end)))flush();
      pending.push(p);
      if(eventKey)activeEvent=eventKey;
      if(p.amounts.length>1)flush();
    }
  }
  flush();
  return {result,heldOwners,limited};
}
