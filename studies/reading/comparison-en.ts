import {capture,omit,portion,suffix,validName,type Clause,type Direction,type Reading,type Ref,type Sentence} from "./comparison-grammar";
import {witness} from "../../src/v6/binding/model";
const article=(r:Ref)=>omit(r,/^(?:the|an?)\s+/iu);
const operator=/^(?:,\s*)?(?:(?:and|versus|vs\.?|against|whereas|while|compared\s+(?:with|to)|as\s+against|followed\s+by|but)\s+)?/iu;
const preposition=/^(?:in|on|at|for|from|by|among|with|using|under|through|via)\s+/iu;
const unitInterval=/^(?:(?:a|an|per)\s+(?:hour|day|week|month|year|quarter|minute|second))(?=\s|,|$)/iu;
const verb=/^(.*?)\s+(?:will\s+)?([\p{L}]+)(?:\s+at)?$/diu;
const measurable=/\b(?:average|mean|median|rate|ratio|proportion|share|figure|count|weight|mass|length|distance|number|time|duration|total|amount|quantity|hours|minutes|seconds|percentage|fees?|costs?|charges?|prices?|volume|use|value|results?|measurements?|levels?|size|speed|intake|output|yield|scores?)\b/iu;
const report=/\b(?:measured|compared?|recorded|tested|logged|counted|tracked|ranked|difference|collected|tallied|checked|surveyed|assessed|approved)\b/iu;
const comparative=/^(?:the\s+)?(?:higher|lower|faster|slower|more|less|shorter|longer|better|worse|greater|smaller|larger|quicker|cheaper)\s+/iu;
const superlative=/(?:^|\s)(?:the\s+)?(?:highest|lowest|fastest|slowest|greatest|smallest|largest|shortest|longest|quickest|cheapest|most|least|best|worst)\s+/iu;
const called=new Set(["was","were","had","has","recorded","logged","measured","took","cost","costs","averaged","registered","reported","saw","handled","received","collected","provided","produced","supplied","used","spent","reached","totaled","totalled"]);
const cleanIntro=(r:Ref)=>omit(r,/^(?:for|in|during|on|at|across|among|over|throughout|under|after|within|of)\s+[^,]+,\s*/iu);
function name(r:Ref,c:Clause){
  const n=article(r);
  if(!validName(n)||/^(?:this|that|these|those|their|our|his|her|its|we|you|i|another|over|up|less|more|under|almost|lower|higher)\b/iu.test(n.text))return;
  const terms=c.words.filter(w=>w.start>=n.start&&w.end<=n.end);
  if(!terms.length||terms.some((w,i)=>w.tag==="AUX"||w.tag==="PRON"||
    w.tag==="VERB"&&!(w.text.endsWith("ing")&&i+1<terms.length||i===terms.length-1&&
      /^(?:the|a|an)\s+/iu.test(r.text)&&w.lemma===w.text.toLowerCase())))return;
  return n;
}
function topic(r:Ref){
  const field=article(cleanIntro(r));
  if(!field.text||field.text.length>96||!/^[\p{L}\s-]+$/u.test(field.text)||
    /\b(?:and|or|while|but|than|if|as|also|from|versus|not|compared|difference|change|increased?|decreased?|rose|fell|of\s+these)\b/iu.test(field.text))return;
  // A finite clause or relative clause may modify a measured noun. Keep
  // the actual head of the nominal measure in the comparison caption.
  const measured=field.text.match(measurable);
  if(measured){
    const lead=portion(field,0,measured.index!+measured[0].length);
    const rest=portion(field,measured.index!+measured[0].length);
    if(/^(?:returned|made|reported|recorded|found|using|needing|of|who|when|that|in|at|on|for|with|from)\b/iu.test(rest.text))return lead;
  }
  return field;
}
function context(previous?:Clause){
  if(!previous||previous.amounts.length)return;
  const r=witness(previous.raw,previous.owner,previous.start,previous.end);
  if(!report.test(r.text))return;
  const first=capture(r,/\b(?:by|of|in|compared?|recorded|tracked|measured|approved|counted)\s+(?:the\s+|an?\s+)?((?:(?:total|mean|average|median|annual|daily|monthly|base)\s+)?[\p{L}-]+(?:\s+[\p{L}-]+)?)(?=\s+(?:by|of|per|in|from|delivered|needed|on|at|for|collected|during|that|from|to)\b|[.,]|$)/diu)?.[0];
  if(first&&measurable.test(first.text))return suffix(first,/\s+(?:\p{L}+(?:ed|ing)|of|from|for|in|by|to)$/iu);
  const measure=capture(r,/\b((?:(?:average|total|mean|median|annual|daily|monthly)\s+)?(?:[\p{L}-]+\s+)?(?:hours|time|length|distance|cost|price|weight|mass|volume|count|fees?|number|rate|duration|amount|share))\b/diu)?.[0];
  return measure?article(omit(measure,/^(?:compared?|measured|recorded|for|by|the|of|in|a|an|per|on|to)\s+/iu)):undefined;
}
export function englishCaption(r:Ref){
  const title=suffix(r,/\s+(?:(?:was|is|are|were)\s+)?(?:as\s+follows|listed\s+below|in\s+(?:ascending|descending)\s+order)(?:,\s*from\s+[\p{L}-]+\s+to\s+[\p{L}-]+)?[.:]?$/iu);
  if(title===r)return;
  const field=article(cleanIntro(title));
  if(!measurable.test(field.text)||/\b(?:and|versus|or|different)\b/iu.test(field.text))return;
  const metric=suffix(field,/\s+(?:for|by|on|at|in|to)\s+(?:each|every|the)\s+[\p{L}-]+$/iu);
  const counted=capture(metric,/^(.+?\b(?:number|count|amount|volume|weight|total))\s+of\s+([\p{L}-]+(?:\s+[\p{L}-]+)*)$/diu);
  if(counted?.[0]&&counted[1]){
    const head=suffix(counted[1],/\s+[\p{L}-]+(?:ed|ing)$/iu);
    return {entity:counted[0],field:head};
  }
  return {field:metric};
}
function copula(r:Ref){
  const pair=capture(cleanIntro(r),/^(.+?)\s+(?:is|was|are|were|averaged|stood\s+at|totalled|reached)(?:\s+(.+))?$/diu);
  if(!pair?.[0])return;
  const field=topic(pair[0]);
  if(!field)return;
  const rate=capture(field,/^(.+?)\s+(per\s+(?:[\p{L}-]+\s+)?[\p{L}-]+)$/diu);
  return {field:rate?.[0]??field,condition:rate?.[1],rest:pair[1]};
}
function predicated(r:Ref,c:Clause){
  const match=capture(r,verb);
  if(!match?.[0]||!match[1])return;
  const [s,v]=match;
  if(!called.has(v.text.toLowerCase())&&!c.words.some(t=>t.start===v.start&&t.tag==="VERB")||
    /\b(?:suggested|asked|imagined|declined|rose|fell|changed|lost|gained|increased|decreased|predicted|estimated|approved|rejected|refused|included|excluded|started|ended|became|contained|covers?)\b/iu.test(v.text))return;
  const axis=name(s,c);
  if(axis)return {axis,predicate:v};
}
function connector(r:Ref){
  const tail=omit(r,operator);
  return tail.text===r.text?undefined:tail;
}
function postposed(r:Ref,c:Clause,allowBare=false){
  const after=omit(r,preposition);
  return allowBare||after.text!==r.text?name(after,c):undefined;
}
function direction(word:string,s:Sentence):Direction{
  const term=word.trim().toLowerCase().replace(/^the\s+/u,"");
  const duration=/^(?:ms|s|min|h|seconds?|minutes?|hours?|days?)\b/iu.test(s.slots.find(m=>m.unit)?.unit?.text??"");
  if(/^(?:faster|fastest|quicker|quickest|slower|slowest)$/u.test(term)){
    const slow=term.startsWith("slow");
    return {subject:0,order:slow===duration?1:-1};
  }
  if(/^(?:high(?:er|est)|great(?:er|est)|larg(?:er|est)|long(?:er|est)|most|more|above|ahead\s+of)$/u.test(term))
    return {subject:0,order:1};
  if(/^(?:low(?:er|est)|small(?:er|est)|short(?:er|est)|cheap(?:er|est)|least|less|below|behind)$/u.test(term))
    return {subject:0,order:-1};
  // An evaluative claim ("best", "worse") alone supplies no numeric sign.
  return {subject:0,order:0};
}
function ordered(s:Sentence){
  const {clause:c,gaps:g}=s;
  if(!/^,?\s*respectively$/iu.test(g.at(-1)!.text)||g.slice(1,-1).some(x=>!/^(?:,|,?\s*and)$/iu.test(x.text)))return;
  const phrase=suffix(g[0],/,?\s+(?:at|with|of|were|was|are|is)$/iu);
  const head=copula(phrase);
  if(head?.rest){
    const rest=omit(head.rest,comparative),pieces:Ref[]=[];
    let start=0;
    for(const m of rest.text.matchAll(/(?:,\s*(?:and\s+)?|\s+(?:than|and|versus)\s+)/giu)){
      pieces.push(portion(rest,start,m.index));start=m.index+m[0].length;
    }
    pieces.push(portion(rest,start));
    const axis=pieces.flatMap(x=>postposed(x,c,true)??[]);
    const comparison=comparative.exec(head.rest.text);
    if(axis.length===pieces.length&&axis.length===s.slots.length)
      return {field:head.field,axis,condition:head.condition,direction:comparison?direction(comparison[0],s):undefined};
  }
  // In "the amounts for A and B were ... respectively", the two
  // coordinated nominal arguments precede the copula and share its field.
  const aligned=capture(phrase,/^(.+?)\s+(?:for|at|on|in|from|by)\s+(.+)$/diu);
  if(aligned?.[0]&&aligned[1]&&measurable.test(aligned[0].text)){
    const names=aligned[1],axis:Ref[]=[];
    let current=0;
    for(const m of names.text.matchAll(/,\s*(?:and\s+)?|\s+and\s+/giu)){
      const a=postposed(portion(names,current,m.index),c,true);
      if(!a)return;
      axis.push(a);current=m.index+m[0].length;
    }
    const last=postposed(portion(names,current),c,true);
    if(last&&axis.length+1===s.slots.length)return {field:article(aligned[0]),axis:[...axis,last]};
  }
  const ranked=capture(phrase,/\b(?:puts?|placed|places|ranks?|ranked)\s+(.+?)\s+(?:ahead\s+of|above|below|behind)\s+(.+?)\s+for\s+(.+)$/diu);
  if(ranked?.[0]&&ranked[1]&&ranked[2]&&s.slots.length===2){
    const axis=[ranked[0],ranked[1]].flatMap(r=>name(r,c)??[]);
    const phrase=suffix(ranked[2],/\s+(?:on|in|at|during)\s+.+$/iu);
    const head=omit(phrase,/^[\p{L}]+(?:ed|ing)\s+/iu);
    const entity=phrase.start===head.start?undefined:portion(phrase,0,head.start-phrase.start);
    if(axis.length===2){
      const operator=s.clause.raw.slice(ranked[0].end,ranked[1].start);
      return {axis,field:head,entity,direction:direction(operator,s)};
    }
  }
}
function leading(s:Sentence){
  const head=copula(s.gaps[0]);
  if(!head?.rest)return;
  const superl=omit(head.rest,superlative);
  if(superl.text===head.rest.text)return;
  const phrase=suffix(superl,/\s+at$/iu);
  if(phrase===superl)return;
  const axis=postposed(phrase,s.clause);
  if(axis)return {field:head.field,condition:head.condition,axis,
    direction:direction(head.rest.text.slice(0,superl.start-head.rest.start),s)};
}
function ranked(s:Sentence,other?:Sentence){
  const lead=leading(s);
  if(!lead)return;
  const axis=[lead.axis];
  if(other){
    if(s.slots.length!==1||s.gaps.at(-1)!.text||
       !/^(?:the\s+)?(?:corresponding|other|respective)\s+(?:figures?|rates?|values?|numbers?|amounts?|results?)\s+(?:were|was|stood\s+at)$/iu.test(other.gaps[0].text))return;
    const tail=afterValues(other,0);
    if(tail){
      // An additional period in the continuation cannot be projected
      // back onto an unqualified first value or replace its denominator.
      const conflict=tail.condition&&tail.condition.text!==lead.condition?.text?"inconsistent-denominator":undefined;
      return {field:lead.field,condition:lead.condition,direction:lead.direction,axis:axis.concat(tail.axis),conflict};
    }
    return;
  }
  if(s.gaps.at(-1)!.text)return;
  for(const gap of s.gaps.slice(1,-1)){
    const rest=connector(gap);
    if(!rest)return;
    const n=suffix(rest,/\s+at$/iu);
    if(n===rest)return;
    const a=postposed(n,s.clause,true);
    if(!a)return;
    axis.push(a);
  }
  return {field:lead.field,condition:lead.condition,direction:lead.direction,axis};
}
function afterValues(s:Sentence,skip:number){
  const axis:Ref[]=[],periods:Ref[]=[];
  let bare=false;
  for(const [i,gap] of s.gaps.slice(1).entries()){
    const p=unitInterval.exec(gap.text);
    if(p)periods.push(portion(gap,0,p[0].length));
    const rem=omit(gap,unitInterval);
    const side=suffix(rem,/(?:,|,?\s*(?:\s|^)(?:and|versus|against|vs\.?|compared\s+with|compared\s+to))$/iu);
    if(i<s.slots.length-1&&side===rem||i===s.slots.length-1&&side!==rem)return;
    if(i>=skip){
      const item=postposed(side,s.clause,bare||i>0&&/^(?:online|offline|digitally|in-person)$/iu.test(side.text));
      if(!item)return;
      axis.push(item);
    }else if(side.text)return;
    bare=/\b(?:versus|vs\.?)$/iu.test(rem.text);
  }
  if(periods.length&&(!periods.every(p=>p.text===periods[0].text)||
     periods.length!==s.slots.length&&!(periods.length===1&&periods[0].start===s.gaps[1].start)))return;
  return {axis,condition:periods[0]};
}
function beforeValues(sentences:Sentence[],previous?:Clause){
  const first=sentences[0],head=predicated(cleanIntro(first.gaps[0]),first.clause);
  if(!head)return;
  const field=context(previous)??head.predicate;
  const axis=[head.axis];
  let condition:Ref|undefined;
  for(const [k,s] of sentences.entries()){
    if(s.gaps.at(-1)!.text)return;
    for(const [i,g] of s.gaps.slice(0,-1).entries()){
      if(!k&&!i)continue;
      let rest=g;
      if(!k&&i===1&&field!==head.predicate&&/^had$/iu.test(head.predicate.text)){
        const state=capture(g,/^([\p{L}]+ing)(,\s*.+)$/diu);
        if(state?.[0]&&state[1]&&s.clause.words.some(w=>w.start===state[0]!.start&&w.tag==="VERB")){
          condition=state[0];rest=state[1];
        }
      }
      const input=!i?g:connector(rest);
      if(!input)return;
      const explicit=predicated(input,s.clause);
      if(explicit){
        if(explicit.predicate.text.toLowerCase()!==head.predicate.text.toLowerCase())return;
        axis.push(explicit.axis);
      }else{
        if(!i)return;
        const n=name(input,s.clause);
        if(!n)return;
        axis.push(n);
      }
    }
  }
  // A stand-alone verb such as "had" cannot supply a measure without a
  // surrounding comparison. Two explicit, identical verbs may share a unit.
  if(field===head.predicate&&(!called.has(field.text.toLowerCase())&&sentences.length===1||
     /^(?:has|had|were|was)$/iu.test(field.text)))return;
  // An overt count noun with a shared participle names the population.
  // The enclosing survey may call that statistic a "length", even when
  // the observation counts entities. Keep the actual state in the caption.
  if(condition&&first.slots[0].unit?.text.match(/^(?:people|persons|[a-z]+s)$/iu))
    return {field:condition,axis,predicate:head.predicate};
  return {field,axis,predicate:head.predicate,condition};
}

export function englishRun(sentences:Sentence[],previous?:Clause):Reading|undefined{
  const s=sentences[0],g=s.gaps;
  if(sentences.length===1&&/respectively$/iu.test(g.at(-1)!.text))return ordered(s);
  if(sentences.length<=2){
    const ranking=ranked(s,sentences[1]);
    if(ranking)return ranking;
  }
  if(sentences.length===1){
    const head=copula(g[0]);
    if(head&&!head.rest){
      const post=afterValues(s,0);
      if(post&&!(post.condition&&head.condition))return {field:head.field,axis:post.axis,condition:head.condition??post.condition};
    }
    // A repeated, shorter denominator ("per hundred") can refer back
    // to one fully spelled rate, never to a different base or population.
    const unit=s.slots[0].unit,reporter=capture(g[0],/^(we|they|I)\s+(recorded|counted|measured|logged|observed)$/diu);
    if(unit&&reporter?.[0]&&reporter[1]){
      const scale=capture(unit,/^[\p{L}]+\s+(per\s+(?:hundred|thousand|million))\s+[\p{L}]+$/diu)?.[0];
      if(scale){
        const gaps=g.slice();
        for(let i=1;i<s.slots.length;i++){
          if(s.slots[i].unit||!gaps[i+1].text.startsWith(scale.text+" "))return;
          gaps[i+1]=portion(gaps[i+1],scale.text.length);
        }
        const post=afterValues({...s,gaps},0);
        if(post)return {axis:post.axis,actor:reporter[0],field:reporter[1]};
      }
    }
    const inverse=afterValues(s,1);
    if(inverse){
      const start=cleanIntro(g[0]),lead=predicated(start,s.clause);
      const named=capture(start,/^(.+?)\s+(?:for|at|in|on)\s+(.+?)\s+(?:was|is|were|are|averaged)$/diu);
      if(named?.[0]&&named[1]&&measurable.test(named[0].text)){
        const field=topic(named[0]),axis=name(named[1],s.clause);
        if(field&&axis)return {field,axis:[axis,...inverse.axis],condition:inverse.condition};
      }
      if(lead&&called.has(lead.predicate.text.toLowerCase()))return {
        axis:[lead.axis,...inverse.axis],field:lead.predicate,condition:inverse.condition
      };
      const split=capture(start,/\b(?:compared|ranked|reviewed)\s+(?:the\s+)?(.+?)\s+(?:(?:before|after)\s+\w+\s+)?and\s+found\s+that\s+(.+?)\s+was\s+(?:the\s+)?(\w+est)\s+at$/diu);
      if(split?.[0]&&split[1]){
        const axis=name(split[1],s.clause);
        if(axis&&split[2])return {field:split[0],axis:[axis,...inverse.axis],condition:inverse.condition,direction:direction(split[2].text,s)};
      }
    }
  }
  return beforeValues(sentences,previous);
}
