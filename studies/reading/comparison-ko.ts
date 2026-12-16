import {capture,omit,portion,suffix,validName,type Sentence,type Direction,type Clause,type Reading,type Ref,type Fragment} from "./comparison-grammar";
import {witness} from "../../src/v6/binding/model";
import {matrixObject} from "../event/frames";

const ending=/(?:이었(?:다|습니다)|였(?:다|습니다)|이다|다|입니다|였다|이었다|으로\s*나타났다|로\s*나타났다|에\s*달했다)$/u;
const comparison=/^(?:보다|(?:으)?로)\s*(?:더\s*)?(?:높|낮|길|짧|넓|많|적|크|컸|작|줄|늘|빨랐|느렸|늘어났|줄어들|빨라졌|느려졌|증가했|감소했|높아졌|낮아졌)(?:았|었)?(?:다|습니다)$/u;
const dimension=/(?:량|액|비|료|값|가|율|률|수|도|양|점|비율|금|인원|비용|거리|크기|무게|시간|길이|기간|간격|성적|속력|실적|매출|수익|생산|수요|규모|비중|횟수|평균|수준|차이|빈도|점유|면적|인구|방문|사용|지출|예산|운임)$/u;
const intro=/(?:은|는|이|가)\s*(?:[\p{L}]+별로\s*)?다음(?:과\s*같|과\s*같았|\s*순(?:서)?(?:으로|이었다|이다)?(?:\s*(?:많|높|낮|적)았)?)[다.]*(?:[.。:：])?$/u;
const subject=/(?:에서는|에선|에서|에는|은|는|이|가|의)$/u;
const predicated=/(?:을|를)\s*(?:(?:[\p{L}]+\s+){0,3}[\p{L}]+별로\s*)?(?:비교|대조|집계|측정|정리|확인|분석|살펴보|나누|보|견주)(?:하니|하면|면|니|한\s*결과|했(?:다|습니다)|았(?:다|습니다)|었다|다)[.。,:：]?$/u;
function noun(r:Ref){
  // A nominal head is bounded by a preceding case or relative ending.
  // Keep the named statistic as part of the field, not on just one row.
  const end=/(?:^|\s)((?:(?:평균|총|일평균|월평균|누적|최종|시간당|일일|일별)\s+)?[\p{L}]+(?:\s+[\p{L}]+)?)$/du.exec(r.text)?.indices?.[1];
  if(!end)return;
  const segment=portion(r,end[0],end[1]);
  const last=omit(segment,/^(?:\S*(?:의|이|가|은|는|한|된|린|별|로|에|당|인|을|를|던)|현재|지난달|오늘|지난주)\s+/u);
  if(!last.text||!dimension.test(last.text)||/^(?:이|다음|비교|발표|차이)$/u.test(last.text))return;
  return last;
}
export function koreanCaption(r:Ref){
  const title=suffix(r,intro);
  return title===r?undefined:noun(title);
}
function metric(r:Ref,c:Clause,typed=false){
  // Case-marked topic + separately case-marked member is not a single
  // subject. Prefer the rightmost topical measurement with a residual name.
  const choices:{field:Ref;rest:Ref}[]=[];
  for(const word of c.words){
    if(!["JX","JKS","JKO"].includes(word.tag)||word.start<r.start||word.end>=r.end||!/\s/u.test(c.raw[word.end]))continue;
    const left=portion(r,0,word.start-r.start);
    let field=noun(left);
    if(!field&&typed&&word.tag==="JX"&&/^(?:은|는)$/u.test(word.text)){
      const words=c.words.filter(t=>t.start>=left.start&&t.end<=word.start);
      const last=words.at(-1);
      if(last&&/^(?:NNG|NNP|XSN|SL)$/u.test(last.tag)){
        const modifiers=words.filter(w=>/^J/u.test(w.tag)||w.tag==="ETM"||w.tag==="EC");
        const edge=modifiers.at(-1)?.end??left.start;
        const nominal=witness(c.raw,c.owner,edge,word.start);
        if(nominal.text&&nominal.text.length<=48)field=nominal;
      }
    }
    if(!field)continue;
    let rest=portion(r,word.end-r.start);
    if(word.tag==="JKO"){
      const after=omit(rest,/^(?:(?:[\p{L}]+\s+){0,3}[\p{L}]+별로\s*)?(?:비교하니|비교하면|견주면|대조하면|대조하니|보면|살펴보면|집계하니|비교한\s*결과|나누면)\s*[,，:]?\s+/u);
      if(rest.text===after.text)continue;
      rest=after;
    }
    choices.push({field,rest:omit(rest,/^[:：,，]\s*/u)});
  }
  return choices.at(-1);
}
function fromContext(previous:Clause|undefined){
  if(!previous||previous.amounts.length)return;
  const r=witness(previous.raw,previous.owner,previous.start,previous.end);
  const matrix=matrixObject(previous);
  if(matrix){
    const left=witness(previous.raw,previous.owner,matrix.words[0].start,matrix.marker.start);
    const right=previous.raw.slice(matrix.marker.end,previous.end).trim();
    if(/(?:측정|대조|비교|조사|집계|기록|산출|정리|계산|확인|분석|조합|집산|산정|관찰|파악|검토|추출|검사)(?:했|하였|한|하였습니)(?:다|습니다)[.。]?$|(?:쟀|뽑았|셌)다[.。]?$/u.test(right)){
      const head=suffix(left,/\s+(?:견적|수치|값|결과|기록)$/u);
      const field=dimension.test(head.text)&&matrix.words.every(w=>/^(?:NNG|NNP|XSN|SL|NNB|NR|MM)$/u.test(w.tag))?head:noun(head);
      if(field)return field;
    }
  }
  const base=suffix(r,predicated);
  if(base!==r){
    // Measurement + a request for comparison supplies the unspoken field
    // only when it has a single overt object.
    const part=suffix(base,/\s+(?:견적|수치|값|결과|기록)$/u);
    return noun(part);
  }
  const match=capture(r,/([\p{L}]+(?:율|률|비중|비율))(?:이|가|은|는)\s+[^.。]+(?:달랐다|차이가\s*났다)[.。]?$/du);
  return match?.[0];
}
function labeled(r:Ref,c:Clause,parallelCase=false,bareParallel=false){
  let axis=r;
  const post=subject.exec(r.text);
  if(post&&(parallelCase&&/^(?:은|는)$/u.test(post[0])||/^(?:에서는|에서|에는|에선)$/u.test(post[0])||
    c.words.some(w=>w.start===r.end-post[0].length&&/^J/u.test(w.tag)))){
    axis=portion(r,0,post.index);
  }
  const tokens=c.words.filter(w=>w.start>=axis.start&&(w.end<=axis.end||
    parallelCase&&w.end===r.end&&w.start===r.start&&/^(?:NNG|NNP)$/u.test(w.tag)));
  if(!validName(axis)||!tokens.length||tokens.some(w=>/^(?:JKO|JKB|JKS|JC|JX|JKG|EF|EC|VCP|VCN|VX|XSV|SN)$/u.test(w.tag))&&
    !(bareParallel&&/^[가-힣]{2,8}$/u.test(axis.text)&&tokens.every(t=>t.tag==="VV"||t.tag==="EC")))return;
  return axis;
}

const namedExtreme=/(?:이|가|은|는)\s*(?:가장|제일)\s*(?:높|낮|많|적|길|짧|크|작|컸|빨랐|느렸|더뎠)(?:았|었)?다$/u;
function direction(tail:Ref,axis:Ref[],sentences:Sentence[]):Direction|undefined{
  const named=namedExtreme.exec(tail.text);
  if(!named&&!comparison.test(tail.text))return;
  // "A가 … B보다 짧았다" compares A to B. A second finite assertion
  // ending in "…로 더 길었다" instead compares the latter value to A.
  let subject=axis.length===2?(tail.text.startsWith("보다")?0:1):-1;
  if(named){
    const label=omit(portion(tail,0,named.index),/^(?:으)?로\s+/u).text;
    const hits=axis.flatMap((a,i)=>label===a.text||label.startsWith(a.text+" ")?[i]:[]);
    subject=hits.length===1?hits[0]:-1;
  }
  const predicate=(named?.[0]??tail.text).replace(/^(?:(?:이|가|은|는)\s*(?:가장|제일)|보다|(?:으)?로)\s*(?:더\s+)?/u,"");
  const unit=sentences.flatMap(s=>s.slots).find(x=>x.unit)?.unit?.text;
  if(/^(?:빨|느|더뎠)/u.test(predicate)){
    const duration=/^(?:초|분|시간|일|ms|s|min|h)$/u.test(unit??"");
    return {subject,order:duration===!predicate.startsWith("빨")?1:-1};
  }
  if(/^(?:높|많|길|넓|크|컸|늘|증가)/u.test(predicate))return {subject,order:1};
  if(/^(?:낮|적|짧|작|줄|감소)/u.test(predicate))return {subject,order:-1};
  return {subject,order:0};
}

function closed(tail:Ref,axis:Ref[],single:boolean){
  const text=tail.text;
  if(!text||!suffix(tail,ending).text||/^(?:순|순서)(?:이었다|였다|이다|입니다|로\s*나타났다|으로\s*나타났다)$/u.test(text))return true;
  if(single)return false;
  if(comparison.test(text))return true;
  const rest=omit(tail,/^(?:으)?로\s+/u);
  const name=suffix(rest,namedExtreme);
  return rest.text!==tail.text&&name!==rest&&axis.some(a=>name.text===a.text||name.text.startsWith(a.text+" "));
}

// In a Korean conditional nominal, the object attaches to the restrictive
// predicate. The following bound noun closes the condition and cannot
// stand in for the matrix quantity. Preserve both local occurrences.
function relativeObject(r:Ref,c:Clause){
  const words=c.words.filter(w=>w.start>=r.start&&w.end<=r.end);
  const marker=words.find(w=>w.tag==="JKO"),ending=words.find(w=>w.tag==="ETM");
  const head=words.at(-1);
  if(!marker||!ending||!head||!/^(?:경우|때|상황|조건)$/u.test(head.text)||head.end!==r.end||
    marker.end>=ending.end||ending.end>head.start)return;
  const axis=labeled(witness(c.raw,c.owner,r.start,marker.start),c);
  const modifiers=words.filter(w=>w.start>=marker.end&&w.end<=ending.end);
  if(!axis||!modifiers.some(w=>/^(?:VV|XSV)$/u.test(w.tag))||
     modifiers.some(w=>!/^(?:VV|XSV|EP|ETM|NNG)$/u.test(w.tag)))return;
  return {axis,predicate:witness(c.raw,c.owner,marker.end,ending.end),nominal:head.text};
}
export function koreanFragments(s:Sentence):Fragment[]{
  const lead=metric(s.gaps[0],s.clause),first=lead?.rest??s.gaps[0];
  const parallel=/[은는]$/u.test(first.text)&&s.gaps.slice(1,-1).every(g=>/[은는]$/u.test(g.text));
  return s.slots.map((_,i)=>{
    const r=i?omit(s.gaps[i],/^(?:,|，|이고|이었고|였고|이며)\s*/u):first;
    const relative=relativeObject(r,s.clause);
    const a=relative?.axis??labeled(r,s.clause,parallel);
    return {axes:a?[a]:[],event:i?undefined:lead?.field,predicate:relative?.predicate};
  });
}
export function koreanRun(sentences:Sentence[],previous?:Clause):Reading|undefined{
  const first=sentences[0],g=first.gaps;
  const tail=sentences.at(-1)!.gaps.at(-1)!;
  const verbal=sentences.length===1&&first.slots.length>=2&&first.slots.every(x=>x.unit&&/^(?:초|분|시간|일|밀리초|ms|s|min|h)$/u.test(x.unit.text))&&
    first.clause.words.some(w=>w.start>=tail.start&&w.end<=tail.end&&(w.tag==="VV"||w.tag==="XSV"))?
    capture(tail,/^(?:을|를|에)\s+(?:([\p{L}]+)(?:을|를)\s+)?([\p{L}]+(?:다|습니다))$/du):undefined;
  const typed=first.slots.every(x=>x.unit)&&first.slots.length>=2;
  const lead=metric(g[0],first.clause,typed&&!verbal);
  const field=lead?.field??verbal?.[1]??fromContext(previous);
  if(!field)return;
  if(!lead&&!verbal&&previous&&sentences.length===1&&first.slots.length>1&&closed(tail,[],true)){
    const relative=g.slice(0,-1).map((r,i)=>relativeObject(i?omit(r,/^(?:,|，|이고|이며)\s*/u):r,first.clause));
    const start=relative[0];
    if(start&&relative.every(x=>x?.nominal===start.nominal&&x.predicate.text===start.predicate.text)){
      const rate=capture(field,/^(\p{L}+당)\s+(.+)$/du);
      return {axis:relative.map(r=>r!.axis),predicate:start.predicate,field:rate?.[1]??field,
        denominator:rate?.[0],members:relative.map(r=>({predicate:r!.predicate}))};
    }
  }
  let front=lead?.rest??omit(g[0],/^(?:\d{1,2}월\s+)?(?:[\p{L}]+\s+){1,5}가운데\s+/u);
  const basis=lead?undefined:capture(front,/^((?:한\s+[\p{L}]+에|[\p{L}]+당))\s+(.+)$/du);
  if(basis?.[1])front=basis[1];
  const context=verbal&&capture(front,/^(.+?(?:에서|까지|동안|때|중에))\s+(.+)$/du);
  if(context?.[1])front=context[1];
  const parallelCase=/[은는]$/u.test(front.text)&&g.length>=3&&g.slice(1,-1).every(r=>/[은는]$/u.test(r.text));
  const bareParallel=!!lead&&typed&&g.length>=4&&g.slice(1,-1).every(r=>/^,\s*[가-힣]{2,8}$/u.test(r.text));
  const axis:Ref[]=[];
  if(/(?:각각|각기)$/u.test(front.text)){
    if(sentences.length!==1||g.slice(1,-1).some(r=>!/^(?:,|，|과|와|및)$/u.test(r.text)))return;
    const names=suffix(front,/\s*(?:각각|각기)$/u);
    let start=0;
    for(const separator of names.text.matchAll(/(?:과|와|,|，|\s+및)\s+/gu)){
      axis.push(portion(names,start,separator.index));
      start=separator.index+separator[0].length;
    }
    const last=labeled(portion(names,start),first.clause);
    if(!last||axis.some(r=>!validName(r))||axis.length+1!==first.slots.length)return;
    axis.push(last);
  }else{
    for(const [s,part] of sentences.entries()){
      for(const [i,r] of part.gaps.slice(0,-1).entries()){
        const item=i?omit(r,/^(?:(?:,|，|이고|였고|이며|이었고|인\s*데\s*비해|인\s*반면|인\s*반면에|이에\s*비해|(?:으)?로)\s*(?:그리고\s+|반면\s+)?)/u):
          s?omit(r,/^(?:반면|이에\s*비해)\s*[,，]?\s+/u):front;
        if(i&&item.text===r.text)return;
        if(i&&/^(?:으)?로/u.test(r.text)&&!/^보다/u.test(part.gaps[i+1]?.text))return;
        const label=labeled(item,part.clause,parallelCase,bareParallel);
        if(!label)return;
        axis.push(label);
      }
      if(s<sentences.length-1&&!closed(part.gaps.at(-1)!,axis,true))return;
    }
  }
  const event=/^(?:가|이)\s+[\p{L}]+(?:을|를)\s+[\p{L}]+(?:했다|하였다|받았다|마쳤다)$/u.test(tail.text);
  if(!closed(tail,axis,false)&&!verbal&&!(event&&!lead&&first.slots.every(n=>n.unit?.text==="%")))return;
  const origin=field.owner===first.clause.owner&&field.start>=first.span.start?first.clause:previous;
  const prefix=origin&&witness(origin.raw,field.owner,origin.start,field.start);
  const denominator=basis?.[0]??(prefix&&capture(prefix,/(?:^|\s)([\p{L}]+당)$/du)?.[0])??
    (prefix&&/(?:율|률|비율|비중)$/u.test(field.text)?capture(prefix,/^(.+?)\s+(?:중|가운데)\s+/du)?.[0]:undefined);
  const condition=denominator??context?.[0];
  return {axis,field,condition,denominator,entity:verbal?.[0],predicate:verbal?.[1],
    ordered:/(?:각각|각기)$/u.test(front.text),direction:direction(tail,axis,sentences)};
}
