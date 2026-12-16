import {range,part,scopeOf,label,type Clause,type Ref,type Lexeme,type Amount,type Frame,type Member,type Draft} from "./model";
const lower=(w:Lexeme)=>w.text.toLowerCase();
const punct=(w:Lexeme)=>["PUNCT","SS","SF","SP","SY"].includes(w.tag);
const boundary=(ws:Lexeme[],test:(w:Lexeme)=>boolean)=>ws.reduce((last,w,i)=>test(w)?i:last,-1);
function strip(ws:Lexeme[]){
  let a=0,b=ws.length;
  while(a<b&&punct(ws[a]))a++;
  while(a<b&&punct(ws[b-1]))b--;
  return ws.slice(a,b);
}
const conjunction=(w:Lexeme)=>["CCONJ","SCONJ","JC"].includes(w.tag);
const determiner=(x:Lexeme)=>x.tag==="DET"&&["an","the"].includes(lower(x))||x.text==="a"||
  (x.tag==="PRON"||x.tag==="DET")&&["my","our","your","his","her","its","their"].includes(lower(x));
function noun(p:Clause,ws:Lexeme[]){
  ws=strip(ws);if(ws.length>1&&determiner(ws[0]))ws=ws.slice(1);
  if(!ws.length||ws.length===1&&determiner(ws[0])||ws.some(w=>punct(w)||conjunction(w)||w.tag==="AUX"||w.tag==="NUM"))return;
  let end=ws.at(-1)!.end;
  if(p.raw[end-1]===".")end--;
  const r=part(p,ws[0].start,end);
  return r.text&&r.text.length<=72?r:undefined;
}
function roles(p:Clause,ws:Lexeme[]):Frame|undefined{
  ws=strip(ws);if(!ws.length)return;
  const prep=boundary(ws,w=>["JKB"].includes(w.tag)||["시","때","동안","경우"].includes(w.text));
  const condition=prep>=0&&prep<ws.length-1?range(p,ws.slice(0,prep+1)):undefined;
  if(condition)ws=ws.slice(prep+1);
  const gen=boundary(ws,t=>t.tag==="JKG");
  const entity=gen>0?noun(p,ws.slice(0,gen)):undefined;
  const field=noun(p,ws.slice(gen+1));
  if(!field||gen>=0&&!entity)return;
  return {field,entity,condition};
}
const terminal=new Set(["JKO","JKS","JX","JKB"]);
type Local={amount:Amount;name?:Ref;marker?:string;frame?:Frame;possessed?:Frame;prep?:string;unbound?:boolean};
function korean(p:Clause,amount:Amount,tokens:Lexeme[]):Local{
  // Phrase edges are checked on the original orthography. A particle tagged
  // in the middle of a compound is not the end of the phrase.
  const cut=boundary(tokens,t=>punct(t)&&t.text!=="/"||t.tag==="EC"&&t.start>tokens[0].start);
  const raw=strip(tokens.slice(cut+1));
  while(raw[0]?.tag==="JKB"||raw[0]?.tag==="JX")raw.shift();
  while(raw.at(-1)?.tag==="JX"&&["JKS","JKB"].includes(raw.at(-2)?.tag??""))raw.pop();
  const last=raw.at(-1);
  if(!last)return {amount};
  const isCase=(w:Lexeme)=>terminal.has(w.tag)&&(!p.raw[w.end]?.trim()||w.end>=last.end);
  const time=last.text==="때"||last.text==="시";
  const end=isCase(last)||time?last.start:last.end;
  const labelTokens=raw.filter(t=>t.end<=end);
  const index=boundary(labelTokens,w=>isCase(w)&&w.tag!=="JKB");
  const object=boundary(tokens,w=>w.tag==="JKO"&&!p.raw[w.end]?.trim());
  let frame=index>0?roles(p,labelTokens.slice(0,index)):undefined;
  const borrowed=object>0&&object<cut&&cut<object+6;
  if(!frame&&borrowed)frame=roles(p,tokens.slice(0,object));
  const member=labelTokens.slice(index+1);
  if(index>=0&&labelTokens[index].tag==="JKO"){
    const clauseEnd=boundary(member,t=>["EC","EF","VV","XSV"].includes(t.tag));
    if(clauseEnd>=0)member.splice(0,clauseEnd+1);
  }
  // A subject of a relative clause cannot simultaneously be the shared
  // variable of the following nominal coordinate.
  if(index>=0&&labelTokens[index].tag==="JKS"&&member.some(w=>w.tag==="ETM"||w.tag==="VV"))frame=undefined;
  const name=noun(p,member);
  const possessed=roles(p,labelTokens);
  return {amount,name,marker:time?"time":isCase(last)?last.tag:undefined,frame,
    possessed:possessed?.entity?possessed:undefined};
}
// Verb valency distinguishes a witness of an observation from its owner.
// Mapping lexical heads is independent of the phrasing and of the entities.
const observerHeads=new Set(["observe","measure","report","note","record","count","log","time","register","find","estimate","document","detect","monitor","survey","cite","list","track","calculate","read","publish","collect"]);
const transition=new Set(["to","versus","vs","against","while","whereas","compared","but"]);
export const isTransition=(word:string)=>transition.has(word);
function english(p:Clause,m:Amount,lead:Lexeme[],post:Lexeme[],index:number):Local{
  const edge=index?boundary(lead,t=>conjunction(t)||punct(t)||transition.has(lower(t))):-1;
  let ws=strip(lead.slice(edge+1)),condition:Ref|undefined,entity:Ref|undefined;
  const comma=ws.findIndex(t=>t.text===",");
  if(comma>0&&["ADP","SCONJ"].includes(ws[0].tag)){
    if(lower(ws[0])==="for")entity=noun(p,ws.slice(1,comma));
    else condition=range(p,ws.slice(0,comma));
    ws=ws.slice(comma+1);
  }
  const verb=boundary(ws,t=>t.tag==="AUX"||t.tag==="VERB");
  const local:Local={amount:m};
  // A coordinated complement can borrow a frame only when the space
  // between the conjunction and the amount has no untreated arguments.
  const split=lead.findIndex(t=>conjunction(t)||punct(t)||transition.has(lower(t)));
  if(index>0&&(ws.length||split>=0&&strip(lead.slice(split+1,edge)).some(t=>!conjunction(t)&&!transition.has(lower(t)))))local.unbound=true;
  if(verb>0){
    const left=ws.slice(0,verb),right=ws.slice(verb+1);
    const predicate=range(p,[ws[verb]]);
    while(right.length&&["ADP","PART"].includes(right.at(-1)!.tag))right.pop();
    const subject=noun(p,left),object=noun(p,right);
    const pronoun=left.every(w=>w.tag==="PRON");
    const observer=observerHeads.has(ws[verb].lemma??"");
    // Only a copula, a bounded range or a documented measure-taking
    // predicate can attach a measurement directly to a subject.
    const attested=ws[verb].tag==="AUX"||lower(ws.at(-1)!)==="from"||
      ["measure","reach","average","weigh","total","cost","rise","fall","drop","grow","increase","decrease","stand"].includes(ws[verb].lemma?.toLowerCase()??"");
    if(object&&subject&&observer){
      const who=range(p,left[0].tag==="PRON"&&left.length>1?left.slice(1):left);
      local.frame={field:object,actor:who,entity,predicate,condition};
    }else if(object&&subject&&(!entity||pronoun)){
      local.frame={field:object,entity:pronoun?entity:subject,predicate,condition};
      if(!pronoun)local.possessed=local.frame;
    }else if(subject&&!pronoun&&!right.length&&attested){
      local.frame={field:subject,entity,condition,predicate};
    }
  }
  if(local.frame)local.unbound=false;
  const first=post[0];
  if(!first||first.tag!=="ADP")return local;
  const rest=post.slice(1),stop=rest.findIndex(t=>conjunction(t)||transition.has(lower(t))||punct(t));
  const body=rest.slice(0,stop<0?rest.length:stop);
  if(index===p.amounts.length-1&&stop>=0&&strip(rest.slice(stop)).length)local.unbound=true;
  if(body.some(w=>w.tag==="ADP"||w.tag==="AUX"))return local;
  local.name=noun(p,body);
  local.prep=lower(first);
  return local;
}
export function partition(p:Clause){
  const ko=p.words.some(w=>w.tag.startsWith("J")||["EF","VCP","NNG"].includes(w.tag));
  const locals=p.amounts.map((a,i)=>{
    const pre=scopeOf(p,p.amounts[i-1]?.right??p.start,a.left);
    const post=scopeOf(p,a.right,p.amounts[i+1]?.left??p.end);
    return ko?korean(p,a,pre):english(p,a,pre,post,i);
  });
  return {ko,locals};
}
export type Segment={clause:Clause;ko:boolean;locals:Local[]};
// Resolve the last finite clause before taking an object. In Korean a
// prenominal predicate closes its own argument, while a connective closes
// the preceding event. Neither supplies the matrix predicate's object.
export function matrixObject(c:Clause){
  const end=boundary(c.words,w=>w.tag==="EC");
  const ws=c.words.slice(end+1);
  const targets=ws.flatMap((w,i)=>w.tag==="JKO"?[i]:[]);
  const open=targets.filter((i,k)=>!ws.slice(i+1,targets[k+1]??ws.length).some(w=>w.tag==="ETM"));
  if(open.length!==1)return;
  const head=open[0];
  const start=boundary(ws.slice(0,head),w=>w.tag==="ETM"||w.tag.startsWith("J")||punct(w))+1;
  if(start>=head)return;
  return {words:ws.slice(start,head),marker:ws[head],tail:ws.slice(head+1)};
}
function equal(xs:(string|undefined)[]){return !!xs[0]&&xs.every(x=>x===xs[0])}
function same(frames:Frame[]){
  return equal(frames.map(x=>label(x.field)))&&new Set(frames.map(x=>label(x.condition))).size===1;
}
function suffix(p:Clause,locals:Local[]){
  const parts=locals.map(l=>l.name?scopeOf(p,l.name.start,l.name.end):[]);
  let n=0;
  while(parts.every(ts=>ts.length>n+1&&lower(ts.at(-n-1)!)===lower(parts[0].at(-n-1)!)))n++;
  if(!n)return;
  // Repeated suffix must start at a real word boundary in every member.
  while(n&&parts.some(ws=>p.raw.slice(ws.at(-n-1)!.end,ws.at(-n)!.start).length===0))n--;
  if(!n||parts.some(ws=>ws.slice(-n).some(w=>w.tag.startsWith("J")||w.tag==="ETM")))return;
  return parts.map(ws=>({name:range(p,ws.slice(0,-n))!,field:range(p,ws.slice(-n))!}));
}
export function options(s:Segment,prior?:Segment):Draft[]{
  const {clause:p,locals,ko}=s;
  if(locals.length<2)return [];
  const out:Draft[]=[];
  const propose=(source:string,shared:Frame,members:Member[],extra:string[]=[],support?:Ref[])=>{
    out.push({source,shared,members,scope:p.scope,start:p.start,end:p.end,barriers:[...p.guards,...extra,...(locals.some(l=>l.unbound)?["unconsumed-argument"]:[])],support});
  };
  const own=locals.map(l=>l.possessed);
  if(own.every((o):o is Frame=>!!o?.entity)&&same(own)){
    propose("parallel-owners",{field:own[0].field,condition:own[0].condition},locals.map((l,i)=>({
      amount:l.amount,axis:own[i].entity!,own:{...own[i],entity:undefined}
    })),locals.some(l=>l.prep)?["other-axis"]:[]);
  }
  const frame=locals[0].frame;
  const trailing=locals.slice(1).flatMap(l=>l.frame?[l.frame]:[]);
  if(ko&&frame&&locals.every(l=>l.name)&&!trailing.length){
    const series=locals.map(l=>({axis:l.name!,amount:l.amount}));
    const parallel=equal(locals.map(l=>l.marker));
    propose("case-series",frame,series,parallel?[]:["unmatched-case"]);
  }
  if(!ko&&frame&&!trailing.length&&locals.every(l=>l.name)&&equal(locals.map(l=>l.prep))){
    propose("preposition-series",frame,locals.map(l=>({amount:l.amount,axis:l.name!})));
  }
  if(ko&&!frame&&!trailing.length&&own.every(x=>!x)&&locals.every(l=>l.name)&&equal(locals.map(l=>l.marker))){
    const last=prior?.clause;
    const target=last&&last.owner===p.owner&&!last.amounts.length&&!last.guards.length?matrixObject(last):undefined;
    const subject=last&&target?roles(last,target.words):undefined;
    if(subject)propose("adjacent-object",subject,locals.map(l=>({axis:l.name!,amount:l.amount})),[],[subject.field]);
    else {
      const pairs=suffix(p,locals);
      if(pairs&&pairs.every(r=>r.field.text.length>1))propose("parallel-attributes",{field:pairs[0].field},
        locals.map((l,i)=>({axis:pairs[i].name,amount:l.amount,own:{field:pairs[i].field}})));
    }
  }
  return out;
}
export function join(a:Segment,b:Segment):Draft|undefined{
  const p=a.clause,q=b.clause;
  if(a.ko!==b.ko||a.locals.length!==1||b.locals.length!==1||q.scope!==p.scope||p.dates.length||q.dates.length)return;
  const x=a.locals[0],y=b.locals[0],u=x.possessed,v=y.possessed;
  if(!u?.entity||!v?.entity||!same([u,v])||label(u.entity)===label(v.entity)||x.prep||y.prep)return;
  if(q.owner!==p.owner&&(p.scope==="quote"||p.raw.slice(p.end,q.start).trim()))return;
  if(label(u.predicate)!==label(v.predicate))return;
  return {start:p.start,end:q.end,source:"repeated-attribute",scope:p.scope,shared:{field:u.field,condition:u.condition},
    members:[{amount:x.amount,axis:u.entity,own:{...u,entity:undefined}},{amount:y.amount,axis:v.entity,own:{...v,entity:undefined}}],
    barriers:[...p.guards,...q.guards]};
}
