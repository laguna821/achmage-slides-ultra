import {isQuestion} from "./utterance";
import type {Block} from "../../src/v2/source";
import type {DocumentGroup,OutlineNode} from "../document/ownership";
import {actionOf,resolveWithdrawal,decisionKind,decisionScope,refersToResult,withdrawal,type DecisionScope,type Obligation,type Proposition,type ScopeRelation} from "../document/decision-scope";

export interface TaskPart {block:number;text:string;role:"heading"|"detail"|"condition"|"claim"}
export interface TaskBranch {start:number;end:number;label:string;parts:TaskPart[];children:TaskBranch[]}
export interface TaskTree {
  start:number;end:number;status:"resolved"|"unknown"|"conflict";
  lead:TaskPart[];branches:TaskBranch[];tail:TaskPart[];
  relations:ScopeRelation[];
  scope?:DecisionScope;
}

// These are the same author, quotation and protection tests used by flat intents.
export const plain=(value:string)=>value.replace(/<br\s*\/?>|<\/(?:p|li)>/giu," ").replace(/<[^>]*>/gu,"")
  .replaceAll("&lt;","<").replaceAll("&gt;",">").replaceAll("&quot;",'"').replaceAll("&#39;","'").replaceAll("&amp;","&").trim();
export const ask=/[?？]\s*$|(?:는가|인가|일까|나요|할까)[.。]?$|^(?:which|who|how|when|what|why|where)\b/iu;
export const contrast=/^(?:반면|그러나|하지만|반론|반대\s*의견|이에\s*반해|한편으로|반대로|반례|대조적으로)|^(?:by contrast|in contrast|on the other hand|however|whereas|conversely|counterargument|counterexample)\b/iu;
export const symmetry=/찬반|장단점|양면|대안\s*비교|비교\s*(?:검토|평가)|대조|득실|\b(?:versus|vs\.?|pros and cons|trade[- ]offs?|alternatives|both sides|compare|comparison)\b/iu;
export const qualification=/^(?:다만|예외|단(?=[,，:\s])|한정|조건|제외|만약|주의\s*[:：]|적용\s*범위|조사\s*범위|분모)|(?:에\s*한함|에\s*한해|만\s*해당|경우에만|제외(?:한[다]?|했|함|된|되|$))|\b(?:only|unless|except|excluding|excluded|excludes|provided that|restricted to|subject to|conditional on|limited to|denominator|if)\b/iu;
export const guarded=/수\s*없|필요(?:가|는|도)?\s*없|(?:하면|해선|해서는|서는)\s*안\s*(?:되|된|돼)|않|아닌|아니[다었]|아님|불확실|가능성|여부|아직|잠정|수\s*있|추정|예상|가정|[가-힣]다면|\b(?:not|never|no|uncertain|possibly|may|might|could|would|unlikely|estimated|estimate|hypothetical|allegedly|if|unless)\b|n['’]t\b/iu;
export const quotation=/[“‘「『«]|(?:^|[\s,:])(?:"[^"]+"|'[^']+')|(?:라고|다고)\s*(?:말|밝|전|주장|답)|\b(?:according to|reportedly|said|stated|argued|claimed)\b/iu;
export const decision=/(?:승인|요청|결정|권고|제안|채택|기각|보류|확정|추진|보고|중단|시행)(?:[을를]\s*(?:요청|결정|권고|제안))?\s*(?:한[다.]|합니다|합시다|한다|하자|해야|해\s*주|했[다습]|드립니다|바랍니다|임[.。]?$|함[.。]?$)|(?:해야|야만)\s*(?:한[다.]|합니다|된다|한다)|^(?:결정|요청|권고|제안)\s*[:：]|\b(?:we|i|you|the (?:team|board|committee))\s+(?:recommend|request|propose|approve|reject|decide|will|urge|ask|report)\b|\b(?:must|should|need to|needs to|recommendation:|decision:)\s*|^(?:please\s+)?(?:approve|reject|adopt|postpone|choose|increase|reduce|fund)\b/iu;
export const conclusion=/^(?:결론|요컨대|결국|그러므로|따라서|종합하면|핵심은|요지는|권고안|요약하면)|^(?:in conclusion|conclusion|takeaway|therefore|thus|we conclude|our finding|we found|the finding)\b/iu;
export const example=/^(?:예를\s*들|가령|예컨대|예시|사례|예\s*[:：])|^(?:for example|for instance|example|case study|e\.g\.)\b/iu;
export const isHeading=(b:Block)=>b.kind==="flow"&&(b.node?.role==="heading"||/^<h[1-6]\b/iu.test(b.html));

export function sourceFlags(b:Block){
  const units=b.semantics?.graph?.units;
  const quoted=!!(b.node?.role==="quote"||b.kind==="flow"&&/<(?:blockquote|q)\b/iu.test(b.html)||
    units?.some(u=>u.voice==="quotation"));
  const fixed=!!(b.restricted||b.superseded||b.kind==="code"||b.clips?.length||b.kind==="table"&&b.tableProtected||
    units?.some(u=>u.task===false||u.fenced));
  return {quoted,fixed};
}

type Reading={tree:TaskTree;breaks:number[];opposed:boolean;sourceOnly?:boolean};
type Referent={owners:number[];status:"resolved"|"unknown"};
const unresolved=():Referent=>({owners:[],status:"unknown"});
const normalized=(s:string)=>s.normalize("NFKC").trim().replace(/\s+/gu," ").toLowerCase();

// Only a group-denoting nominal can license a count. Numbers of samples,
// dates, time windows and shared units are not counts of sibling sections.
const scopeKo=/(?:^|[^\p{L}\p{N}])(?:(?:이|위|아래|다음|앞의|이들)\s*)?(두|세|네|다섯|여섯|일곱|여덟|아홉|열|\d+|모든|전체|각)\s*(?:(?:개|가지)\s*(?:의\s*)?)?(?:검사|점검|확인\s*사항|검증|시험|테스트|측정|평가|기준|방법|항목|자료|사례|대안|조건|구역|지역|대상|단계|절차|과제|요소|근거|영역|그룹|집단|분야|부분|구획|절|경로|작업|방안|관점|지표|방식|결과|갈래|분류|항목들|가지(?:를|가|는|에|도|\s*모두))/u;
const scopeEn=/\b(?:(?:all|each of|both of)\s+)?(?:(?:the|these|those|following|above)\s+)?(two|three|four|five|six|seven|eight|nine|ten|\d+|both|all|every|each)\s+(?:of (?:these|those) )?(?:checks?|tests?|inspections?|criteria|steps?|tasks?|groups?|sections?|items?|methods?|categories|measures?|measurements?|factors?|cases?|sites?|regions?|areas?|teams?|parts?|alternatives?|options?|branches|stages?|procedures?|approaches|examples?|results?|sources?|conditions?|rules?|trials?|points?|dimensions?|indicators?|observations?)\b/iu;
const countWords=["","one","two","three","four","five","six","seven","eight","nine","ten"];
const countKo=["","한","두","세","네","다섯","여섯","일곱","여덟","아홉","열"];
function referenceCount(text:string){
  const raw=scopeKo.exec(text)?.[1]??scopeEn.exec(text)?.[1]??
    /(?:^|\s)(둘|셋|넷)\s*(?:다|모두)/u.exec(text)?.[1]??
    /\b(all (?:of )?them|both of them|all (?:two|three|four|five|six|seven|eight|nine|ten|\d+))(?=[.,!?]|$|\s+(?:together|jointly|as one)\b)/iu.exec(text)?.[1];
  if(!raw)return;
  const value=raw.replace(/^all /u,"");
  if(/^(?:both(?: of them)?|둘)$/u.test(value))return 2;
  if(value==="셋")return 3;
  if(value==="넷")return 4;
  if(/^\d+$/u.test(value))return Number(value);
  const n=Math.max(countWords.indexOf(value),countKo.indexOf(value));
  if(n>0)return n;
  if(/^(?:모든|전체|각|all|every|each|(?:of )?them)$/u.test(value))return "all";
}

const partial=/일부|몇몇|중(?:에서?)?\s*(?:하나|한\s*(?:개|가지)|둘|두|세|[0-9])|(?:^|\s)한\s*(?:검사|점검|확인\s*사항|항목|대상|방법|단계|가지|집단|사례)|\bone\s+(?:check|test|inspection|group|item|case|section|method|criterion|step|task|region|option|team|branch)\b|(?:두|세|네|\d+)\s*(?:가지|개)?\s*만|\b(?:some|either|several|subset|few|one of|(?:two|three|four|five|six|\d+) of (?:the|these) (?:two|three|four|five|six|\d+))\b/iu;
// An ordinal is a narrower reference even immediately after a
// universal statement. Do not inherit that statement's complete set.
const ordinalEn=/\b(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|final|\d+(?:st|nd|rd|th))\s+(?:check|test|inspection|criterion|step|task|group|section|item|method|category|measure|factor|case|site|region|area|team|part|option|branch|stage|procedure|rule|trial|point|indicator|one)\b/iu;
const ordinalKo=/(?:^|[\s,，])(첫|두|세|네|다섯|여섯|일곱|여덟|아홉|열|마지막|\d+)\s*(?:번째|째)(?=\s|에|만|를|가|은|이|는|$)/u;
function ordinal(text:string,roots:number[]){
  const en=ordinalEn.exec(text)?.[1],ko=ordinalKo.exec(text)?.[1],word=en??ko;
  if(!word)return;
  const words=en?["first","second","third","fourth","fifth","sixth","seventh","eighth","ninth","tenth"]:
    ["첫","두","세","네","다섯","여섯","일곱","여덟","아홉","열"];
  const ix=/^(?:last|final|마지막)$/u.test(word)?roots.length-1:
    /^\d/u.test(word)?Number.parseInt(word,10)-1:words.indexOf(word);
  return ix;
}
const grouping=/함께|공통|동시에|한꺼번에|모두|\b(?:together|jointly|collectively|as one|in common|in a single)\b/iu;
const condition=/^(?:공통\s*(?:조건|기준|예외)|조건부|특례|한계|(?:exception|condition|scope|caveat|limitation|note)\s*[:：])|(?:에만|만\s*(?:적용|해당|별도로|예외))|\b(?:applies? to|applicable to|applies? across|except for|exempt|under the same)\b/iu;
const cutoff=/^(?:에서만|으로만|에만|에게만|에서|으로|에게|만|을|를|이|가|은|는|과|와|도|에|의|로)?(?:[^\p{L}\p{N}]|$)/u;

// Use actual occurrence ids. A repeated name, a mention inside another word
// or two labels in different clauses cannot prove a coordinated subject.
function references(labels:{name:string;id:number}[],roots:number[]){
  return (raw:string,alternatives:number[]):Referent|undefined=>{
    const text=normalized(raw);
    const count=referenceCount(text);
    if(count===0||/\bbut\s+(?:not\s+)?(?:the\s+)?(?:first|second|third|fourth|fifth|sixth|seventh|eighth|ninth|tenth|last|final|\d+(?:st|nd|rd|th))\b/iu.test(text))return unresolved();
    const index=ordinal(text,roots);
    if(index!==undefined){
      if(index<0||index>=roots.length||count!==undefined||partial.test(text)||
        /\b(?:except|excluding|other than|and|or)\b|제외한|빼고|또는|및/u.test(text))return unresolved();
      return {owners:[roots[index]],status:"resolved"};
    }
    const hits:{id:number;at:number;end:number}[]=[];
    for(const {name,id} of labels){
      if(!name)continue;
      let at=-1;
      while((at=text.indexOf(name,at+1))!==-1){
        const end=at+name.length;
        if(at&&/[\p{L}\p{N}]/u.test(text[at-1])||!cutoff.test(text.slice(end)))continue;
        if(/^(?:a|an|the)$/u.test(name)&&raw[at]===name[0]&&/^\s+\p{L}/u.test(text.slice(end)))continue;
        hits.push({id,at,end});
      }
    }
    hits.sort((a,b)=>a.at-b.at||b.end-a.end);
    if(hits.some((hit,i)=>i&&hit.at<hits[i-1].end))return unresolved();
    if(hits.length){
      const left=text.slice(0,hits[0].at),right=text.slice(hits.at(-1)!.end);
      // A fully addressed chain consumes every conjunct, including the
      // flanks. Repetition, disjunction and unknown neighbours are open.
      if(new Set(hits.map(h=>h.id)).size!==hits.length||
         /(?:\b(?:and|or|as well as)\b|[·/&+、]|과|와|및|또는|그리고|혹은)\s*$/iu.test(left)||
         /[\p{L}\p{N}]+,\s*$/u.test(left)&&!condition.test(left)&&!qualification.test(left)&&!/(?:conclusion|therefore|thus),\s*$/iu.test(left)||
         /^(?:(?:을|를|은|는|이|가)?\s*(?:\b(?:and|or|as well as)\b|[·/&+、]|과|와|및|또는|그리고|혹은)|\s*,\s*(?:\b(?:and|or)\b|\p{Lu}))/u.test(right)||
         /^\s*,\s*(?:\b(?:and|or)\b|\p{Lu})/u.test(raw.slice(hits.at(-1)!.end)))return unresolved();
      const except=/\bexcept(?: for)?\s*$|\bexcluding\s*$/iu.test(text.slice(0,hits[0].at))||
        /^(?:을|를)?\s*(?:제외한|뺀|빼고)/u.test(text.slice(hits.at(-1)!.end));
      if(hits.some((hit,i)=>i&&!/^(?:\s|[,·/&+、]|과|와|및|그리고|\band\b)+$/iu.test(text.slice(hits[i-1].end,hit.at))))
        return unresolved();
      if(!except&&count&&count!=="all"&&hits.length!==count)return unresolved();
      const owners=roots.filter(id=>hits.some(h=>h.id===id)!==except);
      if(!owners.length||partial.test(text)&&owners.length===roots.length)return unresolved();
      return {owners,status:"resolved"};
    }
    if(partial.test(text)||count&&/\b(?:except|excluding|other than)\b|제외한|빼고|을 뺀|를 뺀/u.test(text))return unresolved();
    if(typeof count==="number"&&count>0&&count<roots.length){
      if(/\bfirst\b|(?:맨\s*)?앞(?:의|쪽)?\s|처음\s*/u.test(text))return {owners:roots.slice(0,count),status:"resolved"};
      if(/\b(?:last|final)\b|마지막\s*|뒤(?:의|쪽)?\s/u.test(text))return {owners:roots.slice(-count),status:"resolved"};
    }
    if(count!==undefined&&alternatives.filter(n=>count==="all"||count===n).length>1)return unresolved();
    if(count!==undefined)return count==="all"||count===roots.length?{owners:roots,status:"resolved"}:unresolved();
    if(/\b(?:these|those|such|the other|remaining|the former|the latter)\s+(?:checks|items|tests|groups|ones)\b|이들|나머지|위의\s*항목/u.test(text))
      return unresolved();
  };
}

// Reuse the real outline. During source-only review a group may not yet
// have one, so read authored h-levels without assigning any missing parent.
const level=(b:Block)=>b.kind==="flow"?Number(/^<h([1-6])\b/iu.exec(b.html)?.[1])||0:0;
function outlineOf(g:DocumentGroup){
  const tree=g.structure50?.tree;
  if(tree&&tree.to===g.blocks.length)return tree;
  const root:OutlineNode={level:0,from:-1,to:g.blocks.length,own:[],children:[]};
  const stack=[root];
  for(const [i,b] of g.blocks.entries()){
    const depth=level(b);
    if(!depth){stack.at(-1)!.own.push(i);continue}
    while(stack.at(-1)!.level>=depth)stack.pop()!.to=i;
    const n:OutlineNode={level:depth,from:i,to:g.blocks.length,own:[],children:[]};
    stack.at(-1)!.children.push(n);
    stack.push(n);
  }
  return root;
}

type Unit={part:TaskPart;quoted:boolean;unsupported:boolean;goal:boolean;question:boolean;opposition:boolean};
function classify(b:Block,block:number):Unit {
  const {fixed,quoted:sourceQuote}=sourceFlags(b);
  const text=b.kind==="flow"?plain(b.html):b.kind==="list"?b.items.map(plain).join("\n"):
    b.kind==="table"?[b.head,...b.rows].map(row=>row.map(plain).join(" ")).join("\n"):"";
  const heading=isHeading(b);
  const quoted=sourceQuote||(!heading&&quotation.test(text));
  const prose=b.kind==="flow"&&!fixed&&!quoted&&!example.test(text);
  const question=prose&&isQuestion(b,ask.test(text)||b.node?.role==="question");
  const opposition=prose&&contrast.test(text);
  const restrict=prose&&!heading&&(qualification.test(text)||condition.test(text));
  // An embedded yes/no object is the subject of a decision, never an
  // assertion that its unverified outcome has already happened.
  const statement=text.replace(/여부(?=\s*를\s*(?:결정|판단|정하|정한))/gu,"");
  const goal=prose&&!question&&!guarded.test(statement)&&!restrict&&
    (actionOf(text)!==undefined||decision.test(text)||conclusion.test(text)||b.node?.role==="conclusion");
  const role=heading?"heading":restrict?"condition":goal?"claim":"detail";
  return {part:{block,text,role},quoted,goal,question,opposition,
    unsupported:fixed||!text||!!b.media?.length||b.node?.role==="figure"&&b.kind!=="table"||b.kind==="code"};
}

type Projection={start:number;relations:Map<number,ScopeRelation>};
function analyze(g:DocumentGroup,units:Unit[],parent:OutlineNode,end:number,alternatives:number[],
  withdrawn:ReadonlySet<number>,projection?:Projection):Reading|undefined{
  const start=projection?.start??Math.max(0,parent.from),siblings=parent.children;
  if(siblings.length<2||siblings.some(n=>n.level!==siblings[0].level||n.from>=end))return;
  const blocks=units.slice(start,end);
  const unavailable=blocks.some(u=>u.unsupported);
  if(unavailable&&projection)return;
  const roots=siblings.map(n=>n.from),first=roots[0];
  const title=parent.from<0?plain(g.heading||g.name||""):units[parent.from].part.text;
  const tree:TaskTree={start,end,status:"resolved",lead:[],branches:[],tail:[],relations:[]};
  const explicitContrast=symmetry.test(title);
  const refer=references(roots.map(id=>({id,name:normalized(units[id].part.text).replace(/[?？]$/u,"").trim()})),roots);
  const parts:TaskPart[]=[],goals:Proposition[]=[],addresses:{block:number;text:string;root:number}[]=[];
  let branch=-1,owner=-1,previousClaim:ScopeRelation|undefined;
  for(const u of blocks){
    const {block,text}=u.part;
    const before=block<first;
    if(roots[branch+1]===block)branch++;
    if(u.part.role==="heading")owner=block;
    const root=roots[branch]??-1;
    addresses.push({block,text,root});
    if(u.goal||u.question&&!before)goals.push({block,start:root,question:u.question,text,
      opposition:u.opposition,linked:refersToResult.test(text)});
    if(u.part.role==="heading"){parts.push(u.part);continue}
    let role=u.part.role;
    const collective=role==="detail"&&!u.quoted&&!u.question&&g.blocks[block].kind==="flow"&&
      !guarded.test(text)&&!example.test(text)&&grouping.test(text);
    const original=projection?.relations.get(block);
    // A neutral introduction is structural context, not a reference to
    // every sibling that might later be appended to the document.
    let target=original?{owners:before&&original.role==="detail"?roots:original.owners,status:original.status}:
      role!=="detail"||collective?refer(text,branch===roots.length-1?alternatives:[]):undefined;
    if(original)role=original.role;
    else if(collective&&target)role="claim";
    const previous=tree.relations.at(-1);
    let antecedent=original?.antecedent;
    if(!target&&role==="claim"&&refersToResult.test(text)){
      if(previousClaim?.status==="resolved"&&(previous===previousClaim||previous?.role==="condition"&&
        previous.owners.length===previousClaim.owners.length&&previous.owners.every((id,i)=>id===previousClaim!.owners[i]))){
        antecedent=previousClaim.block;
        target={owners:previousClaim.owners,status:"resolved"};
      }else target=unresolved();
    }
    if(!target&&role==="condition"&&previous?.block===block-1&&previous.role!=="detail")
      target={owners:previous.owners,status:previous.status==="resolved"?"resolved":"unknown"};
    if(!target&&role==="claim"&&!explicitContrast&&!u.opposition&&(before||conclusion.test(text)||grouping.test(text)))target=unresolved();
    if(!target&&before&&(role==="condition"||u.quoted))target=unresolved();
    const owners=target?.owners??(before?roots:[owner]);
    const status=withdrawn.has(block)?"unknown":target?.status??"resolved";
    const all=owners.length===roots.length&&owners.every((id,k)=>id===roots[k]);
    const local=!before&&owners.length===1&&(owners[0]===owner||owners[0]===roots[branch]);
    if(status!=="resolved"||!all&&!local||all&&!before&&branch!==roots.length-1)tree.status="unknown";
    const part={block,text,role};
    parts.push(part);
    const relation:ScopeRelation={block,owners,role,status,...(antecedent===undefined?{}:{antecedent})};
    tree.relations.push(relation);
    if(role==="claim")previousClaim=relation;
  }
  // Preserve the table's independent axes when the author did not
  // attach it to a wider statement. A shared claim needs both checks.
  const sourceOnly=unavailable||blocks.some(b=>g.blocks[b.part.block].kind==="table")&&
     !tree.relations.some(r=>r.role!=="detail"&&r.owners.length===roots.length);
  // Protected blocks and independent tables cannot be laid out here.
  // Retain their outline only to disambiguate names outside that interval.
  if(sourceOnly&&!tree.relations.some(r=>r.role!=="detail"&&r.status==="resolved"&&
    r.owners.length>1&&r.owners.length<roots.length))return;
  const paired=goals.length===2&&goals[1].opposition;
  const opposed=explicitContrast||paired;
  const opposite=opposed&&goals.length>=2;
  tree.scope=decisionScope(goals,!!opposed,tree.relations,addresses,withdrawn);
  const breaks=tree.scope.separations.map(s=>s.gap);
  if(tree.scope.issues.length)tree.status="unknown";
  if(breaks.length)tree.status="conflict";
  // Only a contiguous authored suffix can move out of the last section.
  // A local exception after that suffix cannot be reordered to make it fit.
  let stop=end;
  for(let j=tree.relations.length-1;j>=0;j--){
    const r=tree.relations[j];
    if(r.block<first||r.owners.length!==roots.length)continue;
    if(r.block===stop-1)stop--;
    else if(tree.status==="resolved")tree.status="unknown";
  }
  function build(n:OutlineNode):TaskBranch{
    const end=Math.min(n.to,stop),children=n.children.filter(c=>c.from<end).map(build);
    if(end<=n.from+1&&tree.status==="resolved")tree.status="unknown";
    return {start:n.from,end,label:units[n.from].part.text,
      parts:parts.slice(n.from-start,(children[0]?.start??end)-start),children};
  }
  tree.lead=parts.slice(0,first-start);
  tree.tail=parts.slice(stop-start);
  tree.branches=siblings.map(build);
  return {tree,breaks,opposed:!!opposite,sourceOnly};
}

type SourceIndex={withdrawn:ReadonlySet<number>;uncertain:ReadonlySet<number>;readings:Reading[];projections:Reading[];obligations:Obligation[]};
const indexes=new WeakMap<DocumentGroup,{key:string;source:SourceIndex}>();
function sourceIndex(g:DocumentGroup):SourceIndex{
  if(g.semantic?.provisional)return {withdrawn:new Set(),uncertain:new Set(),readings:[],projections:[],obligations:[]};
  // Repeated candidate measurements share one index. Include in-place
  // source edits and voice/protection changes, not just object identity.
  const key=JSON.stringify([g.heading,g.name,g.blocks.map(b=>[b.kind,b.node?.role,b.media?.length,sourceFlags(b),
    b.kind==="flow"?b.html:b.kind==="list"?b.items:b.kind==="table"?[b.head,b.rows]:null])]);
  const cached=indexes.get(g);
  if(cached?.key===key)return cached.source;
  const units=g.blocks.map(classify);
  const found:Reading[]=[],projections:Reading[]=[];
  const withdrawn=new Set<number>();
  // A later approval does not shadow an earlier conclusion. References are
  // resolved against live source events of the requested kind, not the
  // visually nearest card. A protected block closes the discourse stack.
  const active:{block:number;kind:string;object?:string}[]=[];
  const uncertain=new Set<number>();
  for(const {part,goal,quoted,unsupported,question} of units){
    if(unsupported){active.length=0;continue;}
    const {text,block}=part;
    if(quoted||question||example.test(text))continue;
    const reference=withdrawal.test(text)&&!guarded.test(text);
    if(reference){
      const match=resolveWithdrawal(text,active);
      if(match?.target!==undefined){
        withdrawn.add(match.target);
        active.splice(active.findIndex(e=>e.block===match.target),1);
      }else{
        uncertain.add(block);
        for(const at of match?.ambiguous??[])uncertain.add(at);
      }
    }else if(goal){
      const kind=conclusion.test(text)?"conclusion":decisionKind(actionOf(text)?.verb??text);
      active.push({kind,block,object:actionOf(text)?.object});
    }
  }
  // A numeral can match more than one family ending at the same source
  // position. Only an explicit set of names can break that tie.
  const inactive=new Set([...withdrawn,...uncertain]);
  const endings=new Map<number,number[]>(),root=outlineOf(g);
  function index(node:OutlineNode){
    if(node.children.length>=2&&node.children.every(c=>c.level===node.children[0].level)){
      const sizes=endings.get(node.to)??[];
      sizes.push(node.children.length);
      endings.set(node.to,sizes);
    }
    node.children.forEach(index);
  }
  index(root);
  // A projection is a contiguous interval justified by an existing source
  // relation. Re-running name/count resolution on the smaller family could
  // turn an ambiguous "both" into a false positive. Copy the addresses.
  function project(node:OutlineNode,end:number,record:Reading){
    const {tree}=record;
    const relations=new Map(tree.relations.map(r=>[r.block,r]));
    const positions=new Map(node.children.map((n,k)=>[n.from,k]));
    const seen=new Set<string>();
    for(const r of tree.relations){
      if(r.role==="detail"||r.status!=="resolved"||r.owners.length<2||r.owners.length===node.children.length)continue;
      const first=positions.get(r.owners[0]),last=positions.get(r.owners.at(-1)!);
      if(first===undefined||last===undefined||last-first+1!==r.owners.length)continue;
      const children=node.children.slice(first,last+1);
      const start=first===0?tree.start:children[0].from;
      const stop=Math.min(end,children.at(-1)!.to);
      if(r.block<start||r.block>=stop||r.block>=children[0].from&&r.block<children.at(-1)!.from)continue;
      const key=start+"/"+stop;
      if(seen.has(key))continue;
      seen.add(key);
      const slice=analyze(g,units,{...node,children},stop,[],inactive,{start,relations});
      if(slice&&!slice.sourceOnly&&slice.tree.status==="resolved")projections.push(slice);
    }
  }
  function visit(node:OutlineNode,end:number){
    const record=analyze(g,units,node,end,endings.get(end)??[],inactive);
    if(record){
      if(!record.sourceOnly)found.push(record);
      project(node,end,record);
    }
    const stop=record?.sourceOnly?end:record?.tree.tail[0]?.block??end;
    for(const child of node.children)if(child.from<stop)visit(child,Math.min(child.to,stop));
  }
  if(g.blocks.length>=4)visit(root,g.blocks.length);
  const obligations=new Map<string,Obligation>();
  for(const {tree} of [...found,...projections])for(const o of tree.scope?.obligations??[])obligations.set(o.id,o);
  const source={withdrawn,uncertain,readings:found,projections,obligations:[...obligations.values()]};
  indexes.set(g,{key,source});
  return source;
}

export const withdrawnGoals=(g:DocumentGroup)=>sourceIndex(g).withdrawn;
export function taskTrees(g:DocumentGroup):TaskTree[]{
  return sourceIndex(g).readings.map(r=>r.tree);
}
export function compositionTrees(g:DocumentGroup):TaskTree[]{
  const {readings,projections}=sourceIndex(g);
  return [...readings,...projections].map(r=>r.tree);
}
export function taskObligations(g:DocumentGroup):readonly Obligation[]{
  return sourceIndex(g).obligations;
}
// A shared statement remains shared even when the full treatment will
// not fit. A flat slice cannot prove relationships to absent siblings.
export function incompleteScope(g:DocumentGroup,start:number,end:number){
  if([...sourceIndex(g).uncertain].some(at=>at>=start&&at<end))return true;
  if(!start&&end===g.blocks.length||g.blocks.length<4)return false;
  if(g.structure50?.tree?.to===g.blocks.length&&!g.structure50.tree.children.length)return false;
  const {readings,projections}=sourceIndex(g);
  return [...readings,...projections].some(({tree:t})=>{
    if(start<=t.start&&end>=t.end||t.end<=start||t.start>=end)return false;
    if(t.scope?.coverage.some(c=>c.block>=start&&c.block<end&&c.required.some(k=>k<start||k>=end)))return true;
    return t.relations.some(r=>r.block>=start&&r.block<end&&
      (r.status!=="resolved"||r.role!=="detail"&&r.owners.length>1&&r.owners.some(k=>k<start||k>=end)));
  });
}

// A recovery window is wider than a mandatory user bond. It does not
// penalize a legitimate page break when the full layout was too large.
export function taskGaps(g:DocumentGroup,keep:ReadonlySet<number>){
  const gaps=new Set(keep);
  for(const t of compositionTrees(g)){
    if(t.status!=="resolved")continue;
    for(let i=t.start+1;i<t.end;i++)gaps.add(i);
  }
  return gaps;
}
export function taskAt(g:DocumentGroup,start:number,end:number){
  if(end-start<4)return;
  const {readings,projections}=sourceIndex(g);
  const exact=(r:Reading)=>r.tree.start===start&&r.tree.end===end;
  return readings.find(exact)??projections.find(exact);
}
