/**
 * Align statements that are already quantified. No conversion, scale,
 * subtraction, rate, ratio, ranking or extrapolation. The original suffix
 * belongs to the amount. Rows are local and never jump a missing branch.
 */
import type {Unit,Paragraph,Cut,Emit} from "./plan";
import {authorities,junctions,material,type Term} from "../syntax";
const clean=(s:string)=>s.replace(/\s/gu,"");
const start=(u:Unit,n:number)=>n?u.roots[n]:u.start;
const number=String.raw`(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?`;
const qualified=new RegExp("^(?:(?:약|최소|최대|각각|대략|각|무려)\\s*)?"+number+"(?:\\s*([~∼–〜])\\s*"+number+")?\\s*(?:[십백천만억조]+\\s*)?(만원|원|달러|엔|유로|위안|파운드|명|개|건|곳|장|대|부|마리|병|톤|평|석|권|봉지|포대|상자|그루|그램|미터|리터|킬로그램|킬로미터|시간|분|초|개월|kg|㎏|km|㎞|cm|mm|mg|ml|mL|m|g|L|t|%|퍼센트|점|㎡|㎢)(?:\\s*(이상|이하|초과|미만|안팎|정도|가량|씩|뿐|남짓|이내|내외))?(으로|로|은|는|을|를|에|이|가|의|과|와|도|씩|뿐)?(?=\\s|[,，、。.]|$)","u");
const numeric=/(?:^|\s|[,，])(?:(?:약|최소|최대|각각|대략|각|무려)\s*)?\d/gu;
const individual=/^\d+\s*(?:개소|차례|가지|마리|가구|곳|개|건|명|통|권|장|부|팀|편|잔|점|대|회|차량|마을|그루|병)(?:의)?\s*/u;
const noun=/^(?:NNG|NNP|SL|SH|XR|XPN|XSN|MM|NNB|NR)$/u;
const nom=(w:Term)=>noun.test(w.tag);
// Two analysers share this pipeline. A numeric tag needs a literal
// surface digit in both schemes. A unit is still licensed by the scanner.
const anyNumber=(t:Term)=>/^(?:NUM|SN)$/u.test(t.tag)&&/[0-9]/u.test(t.text);
const temporalNoun=(x:Term)=>/^(?:NNG|NNB)$/u.test(x.tag)&&/^(?:동안|때|경우|무렵|시점|당시|초기|후반|직전|직후|전후|중|도중|이후|이전|내내|마지막|사이)$/u.test(x.lemma);
const plainLabel=(s:string)=>/^[가-힣\p{Script=Han}a-zA-Z][가-힣\p{Script=Han}a-zA-Z·.\s-]{0,30}$/u.test(s.trim());
const skip=(s:string,k:number)=>k+(/^\s*/u.exec(s.slice(k))?.[0].length??0);
const commas=(s:string)=>[...s.matchAll(/[,，、](?!\d{3}(?:[,.]|\D|$))/gu)].map(m=>m.index!);
const phrases=(s:string)=>{
 const terms=commas(s);
 return [0,...terms.map(c=>skip(s,c+1))].map((a,i)=>({a,z:terms[i]??s.length}));
};
function safe(p:Paragraph,unit:Unit){
 if(!/\d/u.test(p.raw)||p.raw.length>385||p.units.length>4||p.facts.some(t=>t.through||t.partition||t.status==="confirmed"))return false;
 for(const u of p.units){
   const g=authorities(u);
   if(g.corrected||g.unbalanced||g.question||u.voice||g.bs.some(t=>t.kind==="quote"))return false;
   // Any denial of the account as a whole defeats a local grouping.
   if(/(?:철회|정정|반박|번복|허위|오보|거짓|사실이\s*아니|취소|잘못|사실무근|부인)/u.test(u.value))return false;
   if(u!==unit){
    if(/^(?:그|이|위|앞|방금|하지만|그러나|정작|그렇지만|다만|반면)/u.test(u.value)&&(g.adverse||g.reported||g.modal))return false;
    continue;
   }
   if(g.reported||g.bs.length||g.modal)return false;
   if(/(?:아니(?:라|었|었고|다|라는)|반박|부인|취소|잘못|거짓|정정|가정|추정|전망|예상|보도|오류|오인|대신|중\s*(?:하나|어느|한\s*가)|(수|지도)\s*도?\s*(?:있|없)|[다라]는\s*(?:말|보도|계획|사실|꿈|소망)|(?:일|라|다|ㄴ다)면)/u.test(u.value))return false;
   if(junctions(u).some(t=>!t.embedded&&/^(?:choice|report|condition)$/u.test(t.k)))return false;
 }
 return true;
}
type Entry={lo:number;fig:number;end:number;label:string;unit:string;post:string};
// Negative scope must not change the status of a displayed row. A
// negative adnominal adjunct in the remainder can stay there if a
// distinct finite matrix predicate with its own argument still follows.
function sharedDenial(u:Unit,tail:number){
 const w=u.terms;
 return w.some((x,i)=>{
   if(!/^(?:않|못|없|아니)$/u.test(x.lemma)||! /^(?:VA|VX|VCN|MAG|VV)$/u.test(x.tag))return false;
   if(x.start<tail)return true;
   const rest=w.slice(i+1);
   const q=rest.findIndex(t=>/^(?:ETM|EC|EF)$/u.test(t.tag));
   if(q<0||rest[q].tag!=="ETM"||rest[q+1]?.tag!=="NNB")return true;
   const b=material(u,rest[q+1].end);
   return !b.finite||!b.verb||!b.object;
 });
}
function priced(u:Unit){
 const s=u.value,pieces=phrases(s);
 if(pieces.length<2||pieces.length>10||!material(u).finite||sharedDenial(u,s.length))return;
 const entries:Entry[]=[];
 for(const {a,z} of pieces){
   const lane=s.slice(a,z);
   const m=lane.match(numeric);
   if(!m)break;
   const head=[...lane.matchAll(numeric)][0];
   const fig=skip(s,a+head.index!+(/^\s/u.test(head[0])?1:0));
   const amount=qualified.exec(s.slice(fig));
   if(!amount)return;
   if(!u.terms.some(t=>anyNumber(t)&&t.start>=fig&&t.start<fig+amount[0].length))return;
   const pre=u.terms.filter(t=>t.start>=a&&t.end<=fig);
   let k=pre.length;
   while(k&&nom(pre[k-1])){
    const t=pre[k-1];
    if(!entries.length&&k<pre.length&&temporalNoun(t)&&/\s/u.test(s[t.end]??""))break;
    k--;
   }
   if(k===pre.length)return;
   const lo=pre[k].start;
   if(lo>a&&(entries.length>0||!temporalNoun(pre[k-1])&&!/^(?:JKB|JX|JKS|EC|MAG|NNB)$/u.test(pre[k-1]?.tag??"")))return;
   if(lo>0&&lo>a&&!/\s/u.test(s[lo-1]))return;
   const label=clean(s.slice(lo,fig));
   if(!plainLabel(s.slice(lo,fig))||!pre.slice(k).some(t=>/^(?:NNG|NNP|SH|SL)$/u.test(t.tag)))return;
   if(/^(?:총|합계|소계|전체|누계|도합|각각|그리고|또는|이하|이상|제외|미만|초과|나머지)/u.test(label)||/부터|까지|보다/u.test(label))return;
   const end=fig+amount[0].length;
   const post=amount[4]??"";
   entries.push({lo,fig,end,label,unit:amount[2],post});
   if(end>z)return;
   if(s.slice(end,z).trim())break;
   if(z===s.length||post)return;
 }
 if(entries.length<2||entries.length>5||new Set(entries.map(t=>t.unit)).size!==1||new Set(entries.map(t=>t.label)).size!==entries.length)return;
 const [first]=entries,last=entries.at(-1)!;
 if(first.lo&&(!s.slice(0,first.lo).trim()||/\d/u.test(s.slice(0,first.lo))))return;
 // Any additional amount must have an explicitly marked scope (e.g.
 // a stated total). Never drop a mismatched final unit to make a pair.
 const rest=s.slice(last.end).trimStart();
 if(!last.post||rest.length<3||!material(u,last.end).verb)return;
 if(/^\d|^([,，、]|(?:혹은|또는|이며|대신|및|중|당|미만|이상|이하|초과|제외))/u.test(rest))return;
 if(/\d/u.test(rest)&&!/^(?:총|합계|도합|모두|합쳐|합하면|전체|누계|소계|합산|더해|모아서|전부)/u.test(rest))return;
 if(/(?:못했|아닌|제외한|이\s*아니|(?:없었|없다)|않는다)/u.test(rest))return;
 if(last.end-first.lo<Math.min(24,s.length*.22))return;
 return entries;
}
function events(u:Unit){
 const s=u.value,list=phrases(s),bound=junctions(u).filter(e=>!e.embedded&&e.k==="temporal");
 if(list.length<2||list.length>7||!material(u).finite)return;
 const rows:{lo:number;fig:number;end:number;label:string}[]=[];
 const ids=new Set();
 for(const {a,z:limit} of list){
  const at=bound.find(e=>e.end>a&&e.end<=limit);
  const z=at?.end??limit;
  const terms=u.terms.filter(t=>t.start>=a&&t.end<=z),sn=terms.find(anyNumber);
  if(!sn)break;
  if(sn.start!==a&&(rows.length||!/[ \t]/u.test(s[sn.start-1])||terms.some(t=>t.end<=sn.start&&/^(?:EC|EF|ETM|SN|JKO)$/u.test(t.tag))))break;
  const group=individual.exec(s.slice(sn.start,z));
  if(!group)break;
  const nouns=sn.start+group[0].length;
  const target=terms.find(t=>t.tag==="JKO"&&t.start>=nouns);
  if(!target)return;
  const label=s.slice(nouns,target.start).trim();
  if(!plainLabel(label)||ids.has(label)||!terms.some(t=>t.start>=nouns&&t.end<=target.start&&nom(t)))return;
  ids.add(label);
  if(terms.some(t=>t.start>=nouns&&t.end<=target.start&&!nom(t)))return;
  const fig=skip(s,target.end);
  const action=terms.filter(t=>t.start>=fig);
  if(action.some(t=>/^(?:SN|JKS|JKO|JX|VX|VCN)$/u.test(t.tag))||!action.some(t=>t.tag==="VV"||t.tag==="XSV"))return;
  const piece=s.slice(fig,z).trimEnd();
  const time=/(?:뒤|후|다음)(?:에|에는)?$/u.test(piece)&&action.some(t=>t.tag==="ETM");
  const parallel=action.some(t=>t.tag==="EC"&&/^(?:고|고서|며|으며)$/u.test(t.lemma)&&t.end===z);
  if(!time&&!parallel)break;
  if(z>=s.length&&!time)return;
  rows.push({lo:sn.start,fig,end:z,label});
  if(time)break;
 }
 const last=rows.at(-1);
 if(!last||rows.length<2||rows.length>4||last.end>=s.length)return;
 const tail=bound.find(t=>t.end===last.end)?.next??(/^[,，、]/u.test(s.slice(last.end))?skip(s,last.end+1):0);
 if(!tail)return;
 if(sharedDenial(u,tail)||!material(u,tail).finite||!material(u,tail).verb||individual.test(s.slice(tail))||
    /(?:했을|(?:일|적|사실)이\s*없(?:었|다)|아니었|검토\s*중|출처|주장|정정)/u.test(s.slice(tail)))return;
 return {rows,tail};
}
export function repeatedMeasures(p:Paragraph,emit:Emit){
 if(!/[0-9]/u.test(p.raw))return;
 const readings=p.units.flatMap(u=>{
   if(!safe(p,u))return [];
   const rows=priced(u);
   if(rows)return [{u,rows,tail:skip(u.value,rows.at(-1)!.end),kind:"amounts" as string}];
   const pack=events(u);
   return pack?[{u,...pack,rows:pack.rows.map(x=>({...x,unit:'',post:''})),kind:"actions" as string}]:[];
 });
 if(readings.length!==1)return;
 const {u,rows,tail,kind}=readings[0];
 const begin=start(u,rows[0].lo),finish=start(u,tail);
 if(finish-begin<Math.min(35,p.raw.length*.22)||begin>p.raw.length*.53)return;
 const cuts:Cut[]=begin?[{at:0,role:"contextual"}]:[];
 for(const [i,r] of rows.entries())cuts.push({at:start(u,r.lo),role:"entity",row:i+1},{at:start(u,r.fig),role:"detail",row:i+1});
 cuts.push({at:finish,role:"closing"});
 if(p.units.some(t=>t.start>=finish&&t.guard==="correction"))return;
 emit(kind==="amounts"?"amounts":"actions",cuts,kind==="amounts"?"repeated-label-bound-unit":"measured-objects-with-governing-clause","match","syntax",
  ["no-scaled-mark","no-ranking","no-derived-sum","keep-case","retain-qualifiers","co-reveal"]);
}
