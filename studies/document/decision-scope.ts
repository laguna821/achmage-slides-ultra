// Source coordinates are local to one DocumentGroup. Nothing below knows
// which representations, widths or pagination paths happen to be available.
export type Obligation={id:string;start:number;end:number;required:readonly number[]};
export type ScopeRelation={
  block:number;owners:number[];role:"condition"|"claim"|"detail";
  status:"resolved"|"unknown"|"conflict";
  antecedent?:number;
};
export type Proposition={
  block:number;start:number;text:string;question:boolean;
  linked?:boolean;opposition?:boolean;subordinate?:boolean;
};
type Action={verb:string;object:string};
type Support={kind:"joint"|"individual"|"unknown"|"chain";from:number[];to:number};
type Separation={left:number;right:number;gap:number};
type ScopeIssue={block:number;reason:"ambiguous-purpose"|"unresolved-reference"|"withdrawn"|"independent-boundary"|"scope-limit"};
export type DecisionScope={
  support:Support[];separations:Separation[];issues:ScopeIssue[];obligations:Obligation[];
  coverage:{block:number;required:number[]}[];
};

const normalized=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();
const anaphor=/^(?:it|this|that|these|those|them|something|anything|both|either|one|the (?:former|latter)|이것|그것|저것|이를|그|이|해당|둘|양쪽|모두)$/iu;
const genericObject=/^(?:a|an|the|our|their|your)\s+/u;
const consequence=/^(?:approve|reject|adopt|fund|postpone|choose|decide|request|recommend|propose|authorize|cancel|accept|decline|increase|reduce|report|allocate|purchase|renew|hire|close|open|suspend|resume|extend|terminate|승인|기각|채택|보류|결정|요청|권고|제안|확정|추진|보고|중단|시행|검토|연장|폐지|단축|증액|취소|구매|임대|배정|축소|확대)$/u;
// Two interrogatives can be independent when each asks for an operation
// on an identifiable argument. A pronoun, a bare modal or an intransitive
// predicate supplies no such witness.
export function actionOf(source:string):Action|undefined{
  const text=normalized(source).replace(/[.?!。？！]+$/u,"")
    .replace(/^(?:however|by contrast|in contrast|on the other hand|whereas|conversely|반면|그러나|하지만|반대로)[,，]?\s+/u,"");
  const en=/^(?:(?:please|we|i|you|the (?:board|committee|team)|(?:should|must|shall|can|do) (?:we|i|you|the (?:board|committee|team))) )?(?:(?:should|must|shall|will|need to) )?([a-z]+)\s+(.+)$/u.exec(text);
  const ko=/^(.+?)(?:을|를)\s*([가-힣]+?)(?:해야\s*(?:한다|합니다|하는가|할까|할까요|합니까|된다)|한다|합니다|합시다|하자|할까|할까요|하는가|합니까|했다|해\s*주[가-힣]+|드립니다|바랍니다)$/u.exec(text);
  if(!en&&!ko)return;
  const verb=en?en[1]:ko![2],object=(en?en[2]:ko![1]).replace(genericObject,"").trim();
  if(!consequence.test(verb)||!object||anaphor.test(object)||!/\p{L}/u.test(object))return;
  return {verb,object};
}

export function decisionBoundaries(lines:Proposition[],symmetric:boolean){
  const separations:Separation[]=[],issues:ScopeIssue[]=[];
  const goals=lines.filter(x=>!x.subordinate);
  const opposed=symmetric||goals.length===2&&!!goals[1].opposition;
  if(!opposed){
    let prior:Proposition|undefined;
    let request:{line:Proposition;action:Action}|undefined;
    for(const line of goals){
      const current=actionOf(line.text);
      if(!line.linked&&!line.opposition){
        if(request&&current&&request.action.object!==current.object){
          const left=request.line.block;
          separations.push({left,right:line.block,gap:line.start>left?line.start:line.block});
        }else if(prior&&normalized(prior.text)!==normalized(line.text)&&(!prior.question||line.question)){
          // A question followed by its answer is not a second request.
          // All other unsupported pairs keep their original uncertainty.
          issues.push({block:line.block,reason:"ambiguous-purpose"});
        }
      }
      if(current)request={line,action:current};
      prior=line;
    }
  }
  return {opposed,separations,issues};
}

const individual=/\b(?:independently|separately|individually|alone|on (?:its|their) own|each (?:supports?|suffices?))\b|각각|개별적|독립적|하나만으로|단독으로/iu;
const joint=/\b(?:together|jointly|collectively|as one|in combination|in conjunction|both\b.+\b(?:necessary|required|needed)|all\b.+\b(?:necessary|required|needed))\b|함께|공동으로|동시에|한꺼번에|모두\s*(?:필요|충족|만족|확인|통과)|해야만/iu;
export const refersToResult=/^(?:(?:based on|given|using|in light of|following)\s+(?:that|this|the (?:previous|preceding|above))\s+(?:conclusion|finding|decision|result|outcome)\b|(?:이|그|위|앞(?:의|선))\s*(?:결론|결정|판단|결과)(?:을|를|에|로|으로)?\s*(?:근거로|바탕으로|따라|토대로|반영))/iu;
export const withdrawal=/(?:\b(?:withdraw|retract|revoke|rescind)(?:s|n|ed)?\s+(?:(?:that|this|the|our|my)\s+)?(?:(?:previous|prior|preceding|above|earlier)\s+)?(?:conclusion|decision|recommendation|request|approval)\b|\b(?:conclusion|decision|recommendation|request|approval)\s+(?:is|was|has been)\s+(?:withdrawn|retracted|revoked|rescinded)\b|(?:결론|결정|요청|승인|권고)(?:을|를|이|가|은|는)?\s*(?:철회|취소|번복)(?:한다|했다|합니다|되었|됐다|됨))/iu;
export function decisionKind(text:string){
  if(/\bconclus(?:ion|ions)\b|결론/iu.test(text))return "conclusion";
  if(/\brequest(?:s|ed)?\b|요청/iu.test(text))return "request";
  if(/\bapprov(?:e|ed|es|al)\b|승인/iu.test(text))return "approval";
  if(/\brecommend(?:ation|s|ed)?\b|권고/iu.test(text))return "recommendation";
  return "decision";
}
// A retraction is an event reference, not a last-writer-wins register.
// An explicit object can reach across newer decisions of the same type.
// With no object, only a unique candidate or an explicit recency cue wins.
export function resolveWithdrawal(text:string,events:readonly {block:number;kind:string;object?:string}[]){
  const phrase=normalized(text).replace(/[.?!。？！]+$/u,"");
  const match=withdrawal.exec(phrase);
  if(!match)return;
  const kind=decisionKind(match[0]);
  const candidates=events.filter(e=>e.kind===kind||kind==="decision"&&e.kind!=="conclusion");
  const left=phrase.slice(0,match.index).trim(),right=phrase.slice(match.index+match[0].length).trim();
  const korean=/[가-힣]/u.test(match[0]);
  const previous=/\b(?:previous|preceding|prior|last)\b|(?:앞선|직전|이전)(?:의)?$/u.test(phrase);
  const adjunct=/\s+(?:today|tomorrow|yesterday|(?:this|last)\s+(?:week|year|month|morning|evening))$/u;
  const english=/\b(?:was|is|been)\s+\w+$/u.test(match[0])&&/^by\s+/u.test(right)?"":right.replace(adjunct,"");
  const named=korean?left.replace(/^(?:저희는|우리는|위원회는)\s+/u,"")
    .replace(/(?:에 대한|의)$/u,"").replace(/^(?:(?:앞선|직전|이전)(?:의)?|그|해당|위)$/u,"").trim():
    english.replace(/^(?:for|of|on|about|regarding)\s+/u,"").replace(genericObject,"").trim();
  const eligible=named?candidates.filter(e=>e.object===named):previous?candidates.slice(-1):candidates;
  return {target:eligible.length===1?eligible[0].block:undefined,ambiguous:(eligible.length?eligible:candidates).map(e=>e.block)};
}

const ordered=(items:Iterable<number>)=>[...new Set(items)].sort((a,b)=>a-b);
const same=(a:number[],b:number[])=>a.length===b.length&&a.every((n,i)=>n===b[i]);

// Edges always point from an earlier, explicitly identified result to its
// consumer. The owner list comes from the uncut source, never from a page.
export function decisionScope(
  lines:Proposition[],symmetric:boolean,relations:ScopeRelation[],
  parts:{block:number;text:string;root:number}[],withdrawn:ReadonlySet<number>,
):DecisionScope{
  const claims=relations.filter(r=>r.role==="claim"&&r.owners.length>1&&r.status==="resolved");
  const covered=new Set(claims.flatMap(c=>c.owners));
  const goals=lines.filter(line=>!withdrawn.has(line.block)&&!withdrawal.test(line.text)).map(line=>({...line,subordinate:line.question&&covered.has(line.start)&&!actionOf(line.text)}));
  const {separations,issues}=decisionBoundaries(goals,symmetric);
  const scope:DecisionScope={separations,issues,support:[],obligations:[],coverage:[]};
  const byBlock=new Map(relations.map(r=>[r.block,r]));
  const texts=new Map(parts.map(p=>[p.block,p.text]));
  const local=new Map<number,number[]>();
  for(const {block,root} of parts){
    const r=byBlock.get(block);
    if(root<0||r&&r.owners.length!==1)continue;
    const items=local.get(root)??[];
    items.push(block);local.set(root,items);
  }
  const components=new Map<number,{head:number;anchors:number[];mandatory:boolean}>();
  let steps=0;
  for(const r of relations){
    const {block,owners}=r;
    if(r.role==="detail")continue;
    if(r.status!=="resolved"){
      issues.push({block,reason:withdrawn.has(block)?"withdrawn":"unresolved-reference"});
      continue;
    }
    if(owners.length<2)continue;
    const text=texts.get(block)??"";
    const anchors=[block,...owners.flatMap(n=>local.get(n)??[n])];
    steps+=anchors.length;
    if(steps>4096){
      issues.push({block,reason:"scope-limit"});
      scope.obligations=[];
      return scope;
    }
    const previous=byBlock.get(block-1);
    if(r.role==="condition"&&previous&&same(previous.owners,owners)&&components.has(previous.block)){
      const component=components.get(previous.block)!;
      component.anchors.push(block);
      components.set(block,component);
    }else if(r.antecedent!==undefined){
      const prior=components.get(r.antecedent);
      if(!prior||r.antecedent>=block){
        issues.push({block,reason:"unresolved-reference"});
        continue;
      }
      prior.anchors.push(block);
      components.set(block,prior);
      scope.support.push({kind:"chain",from:[r.antecedent],to:block});
    }else{
      const each=individual.test(text),together=joint.test(text);
      const kind=each===together?"unknown":each?"individual":"joint";
      if(r.role==="claim"){
        if(kind==="individual")for(const id of owners)scope.support.push({kind,from:[id],to:block});
        else scope.support.push({kind,from:owners.slice(),to:block});
      }
      components.set(block,{head:block,anchors,mandatory:kind==="joint"&&r.role==="claim"});
    }
  }
  const required=new Map<number,number[]>();
  for(const [block,component] of components){
    const {head,mandatory}=component;
    let positions=required.get(head);
    if(!positions){
      positions=ordered(component.anchors);
      required.set(head,positions);
      const start=positions[0],end=positions.at(-1)!+1;
      if(separations.some(s=>s.gap>start&&s.gap<end))issues.push({block,reason:"independent-boundary"});
      else if(mandatory&&!issues.some(i=>i.block>=start&&i.block<end)){
        scope.obligations.push({id:"decision/"+head+"/"+positions.join("."),start,end,required:positions});
      }
    }
    scope.coverage.push({block,required:positions});
  }
  return scope;
}
