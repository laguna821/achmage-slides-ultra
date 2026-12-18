import type {ProseChoice} from "../proseViews";
/** Local envelopes for expressions which cannot readily stand alone.
 * The operation is co-display, not coreference substitution. Never copy
 * a noun, fill an omitted subject, add a number, or label a premise true.
 * Scope is contiguous and cannot cross any author or engine boundary.
 */
import type {Paragraph,Unit} from "./plan";
import {authorities,junctions,material,subject,type Term} from "../syntax";
import {type Fragment} from "./edition";
type Member=Paragraph|undefined;
type Reason="predicate"|"nominal"|"dimension";
type Hit={reason:Reason,dependent:number,start:number};
const norm=(s:string)=>s.normalize("NFC").replace(/\s+/gu,"");
const noun=(t:Term)=>t&&/^(?:NNG|NNP|SL|SH)$/u.test(t.tag);
const mask=/[?？]|(?:철회|정정|오류였|오보|취소|무효|번복|반박|잘못된|거짓|부인했다|다른\s*주제|그렇다고)/u;
function safeSentence(u:Unit){
 if(!u.terms.length||u.voice||!/[.。!！]\s*$/u.test(u.value)||mask.test(u.value)||!material(u).finite)return false;
 const g=authorities(u);
 if(g.question||g.reported||g.corrected||g.unbalanced||g.bs.some(z=>z.kind==="quote"))return false;
 return !junctions(u).some(x=>!x.embedded&&/^(?:condition|report|choice)$/u.test(x.k));
}
function usable(x:Member):x is Paragraph{
 return !!x&&x.units.length===1&&x.raw.length<256&&x.raw.length>=8&&
   !x.facts.some(t=>t.status==='confirmed'||t.through||t.partition)&&safeSentence(x.units[0]);
}
const isCore=(t:Term)=>/^(?:VA|VV|VCN|VCP|VX|XSV|XSA)$/u.test(t.tag);
function pro(u:Unit){
 const r=u.terms.filter(w=>! /^(?:SF|SE|SP)$/u.test(w.tag));
 const k=r.findLastIndex(isCore);
 if(k<0||!r.slice(k+1).some(t=>t.tag==='EF'))return false;
 const t=r[k];
 if(/^(?:그렇|그러하)$/u.test(t.lemma)&&/^(?:VA|VV)$/u.test(t.tag))return true;
 return t.tag==="VCP"&&r[k-1]?.lemma==="마찬가지"||t.lemma==="마찬가지"&&t.tag==="VA";
}
function dependent(u:Unit){
 if(!pro(u)||!safeSentence(u))return false;
 const t=u.terms;
 // Require a grammatical focus or an overt additive construction.
 return t.some(x=>x.tag==="JX"&&/^(?:은|는|도|조차|까지|마저|만)$/u.test(x.text))||
  t.some(x=>x.tag==="MAG"&&/^(?:특히|더욱|역시|마찬가지로|더군다나|유독)$/u.test(x.lemma));
}
// An observable dimension is used to keep the *whole statement* together.
// We never ask which of its numbers denotes the deictic nominal. An
// independent conjunction with two amounts would require a choice.
const dimensions=[
 {keys:["금액","액수","비용","가격","요금","단가","임금","수입"],units:/^(?:원|달러|위안|유로|엔|파운드)$/u},
 {keys:["시간","기간","일수","기한","소요"],units:/^(?:시간|초|분|일|개월|달|년|주|주일|일간|년간)$/u},
 {keys:["인원","인원수","인구"],units:/^(?:명|인|사람)$/u},
 {keys:["거리","길이","높이","폭","너비"],units:/^(?:mm|m|km|cm|㎝|㎞|미터|킬로미터)$/iu},
 {keys:["비율","비중","확률"],units:/^(?:%|퍼센트|프로)$/u},
];
function measureCue(w:Term[],head:string){
 const row=dimensions.find(t=>t.keys.includes(head));if(!row)return false;
 const ids=w.flatMap((e,i)=>e.tag==="SN"?[i]:[]);
 const has=ids.some(k=>{
  for(const a of w.slice(k+1,k+5)){
   if(row.units.test(a.text))return true;
   if(!/^(?:SN|NR|MM|SP)$/u.test(a.tag)&&! /^(?:십|백|천|만|억|조|[,.])$/u.test(a.text))break;
  }
  return false;
 });
 return has;
}
function earlyNP(u:Unit){
 const t=u.terms;
 for(let i=0;i<Math.min(8,t.length);i++){
  if(isCore(t[i])||t[i].tag==="EC"||subject(t[i])||t[i].tag==="JKO")return;
  if(t[i].tag!=="MM"||! /^(?:이|그|해당)$/u.test(t[i].text))continue;
  let j=i+1;
  while(j<t.length&&j<i+5&&noun(t[j]))j++;
  if(j===i+1||j>=t.length||! /^(?:JKS|JKO|JX)$/u.test(t[j].tag))return;
  const k=t[j-1];if(k.lemma.length<2)return;
  return {head:k.lemma,extent:j};
 }
}
export function dependsOn(a:Member,b:Member):Reason|undefined{
 if(!usable(a)||!usable(b)||a.block+1!==b.block||a.offset+a.raw.length>=b.offset)return;
 const l=a.units[0],r=b.units[0],w=l.terms;
 if(norm(l.value)===norm(r.value)||pro(l))return;
 const plural=junctions(l).some(q=>!q.embedded&&/^(?:coordinate|turn|simultaneous|temporal)$/u.test(q.k));
 if(plural||/^(?:한편|반대로|이와\s*달리|그렇지만|반면|그러나|다만|하지만)(?:\s|[,，])/u.test(r.value))return;
 if(dependent(r))return "predicate";
 const t=earlyNP(r);
 if(!t)return;
 if(w.filter(e=>noun(e)&&e.lemma===t.head).length===1)return "nominal";
 if(measureCue(w,t.head))return "dimension";
}
// A deictic predicate completing a subordinate clause cannot supply a
// stand-alone right-hand label. Context-dependent testimony stays intact.
export function inseparable(p:Paragraph){
 return p.units.length===1&&dependent(p.units[0]);
}
export type Window={first:number;last:number;reasons:Reason[]};
export function envelopes(ps:Member[],fences:ReadonlySet<number>,reserved:ReadonlySet<number>){
 const hits:(Hit|undefined)[]=ps.map((p,i)=>{
  if(!i||!p||reserved.has(i)||reserved.has(i-1)||fences.has(i))return;
  const reason=dependsOn(ps[i-1],p);
  return reason?{reason,dependent:i,start:i-1}:undefined;
 });
 const desk:Window[]=[];
 for(let i=1;i<ps.length;i++){
   if(!hits[i]||hits[i-1])continue;
   let last=i;
   while(hits[last+1])last++;
   const group=ps.slice(i-1,last+1) as Paragraph[];
   if(group.length>3||group.reduce((a,b)=>a+norm(b.raw).length,0)>335)continue;
   // No choice between two plausible nominal antecedents. A three-unit
   // window is only admitted for successive *different* dependencies.
   const reasons=hits.slice(i,last+1).map(t=>t!.reason);
   if(reasons.length===2&&(reasons[1]!=="predicate"||reasons[0]==="predicate"))continue;
   if(earlyNP(group[0].units[0])||pro(group[0].units[0]))continue;
   desk.push({first:i-1,last,reasons});
 }
 return desk;
}
type Size={width:number;height:number;density:string};
export function displayWindow(w:Window,ps:Member[],base:number,dimension:Size,frag:Fragment):ProseChoice|undefined{
 const p=ps.slice(w.first,w.last+1) as Paragraph[];
 const governed=w.reasons.at(-1)==="predicate",triple=p.length===3;
 const spans=p.map((q,i)=>({block:q.block,start:q.offset,end:q.offset+q.raw.length,role:triple&&!i?"source":i===p.length-1?"extension":"anchor"}));
 const cells=p.map((q,i)=>{
   const part=spans[i],v=frag(q.raw,q.marks,0,q.raw.length);
   if(!v)return;
   return '<div class="r6-run context-'+part.role+'" data-prose-part="'+part.role+'" data-source-block="'+part.block+'" data-source-start="'+part.start+'" data-source-end="'+part.end+'">'+v+'</div>';
 });
 if(cells.some(t=>t===undefined))return;
 const mass=p.map(x=>norm(x.raw).length),sum=mass.reduce((a,b)=>a+b,0);
 const a=mass.at(-2)!,b=mass.at(-1)!;
 const left=Math.round(Math.max(33,Math.min(67,100*Math.sqrt(a)/(Math.sqrt(a)+Math.sqrt(b)))));
 const floor=Math.max(28,base),preferred=Math.round(Math.sqrt(dimension.width*dimension.height/Math.max(sum,1)/3.75));
 const size=Math.max(floor,Math.min(preferred,sum<88?78:sum<180?66:52));
 const stacked=!triple&&Math.max(a,b)>2.6*Math.min(a,b);
 const tag=' data-r6-source="syntax" data-r6-sync="together" data-prose-view="continuity" data-r6-grant="co-read"';
 const mode=stacked?'steps':triple?'bridge':'spread';
 const html='<div class="asu-relation asu-prose-view r6 r6-continuity"'+tag+' data-bs="'+mode+'" data-elliptic="'+Number(governed)+'" style="font-size:'+size+'px;--bs-a:'+left+'fr;--bs-b:'+(100-left)+'fr">'+(triple?cells[0]:'')+
  '<div class="r6-together">'+cells.at(-2)+cells.at(-1)+'</div></div>';
 return {start:w.first,end:w.last+1,shape:"prose-r6-continuity",benefit:129,cost:19,html,
  proof:{kind:"continuity",spans},originalInk:p.flatMap(q=>q.units.map(t=>t.value)).join(""),
  composition:{offset:p[0].offset,kind:"continuity",rule:w.reasons.join("+"),marks:"co-read",source:"syntax",floor,size,ceiling:sum<140?84:58,plain:false,independent:false,grouped:true}};
}
export const companionStyle=`
.sheet .r6.r6-pivot.r6-hinge-only .r6-run:is(.contextual,.crest,.tail){font-size:1em;line-height:1.39;color:var(--r6-main);font-weight:515;letter-spacing:-.028em;text-wrap:pretty}
.sheet .r6.r6-pivot.r6-hinge-only .r6-run.crest{padding:.35em 0 .02em;border-top:.063em solid var(--r6-accent);font-weight:615}
.sheet .r6.r6-pivot.r6-hinge-only .r6-run.tail{padding:.2em 0 0;border:0}
.sheet .r6-continuity{gap:.65em;letter-spacing:-.033em}
.sheet .r6-continuity .context-source{font-size:1.01em;line-height:1.42;border-bottom:2px solid var(--r6-rule);padding-bottom:.6em;text-wrap:pretty}
.sheet .r6-together{display:grid;align-items:center;grid-template-columns:minmax(0,var(--bs-a)) minmax(0,var(--bs-b));gap:.88em}
.sheet .r6-together .context-anchor{font-size:1.12em;line-height:1.3;font-weight:740;letter-spacing:-.04em;color:var(--r6-main);text-wrap:balance}
.sheet .r6-together .context-extension{position:relative;font-size:.96em;line-height:1.49}
.sheet .r6-together .context-extension::before{content:"";position:absolute;top:0;bottom:0;left:-.46em;border-left:2px solid var(--r6-rule)}
.sheet .r6-continuity[data-bs=steps] .r6-together{grid-template-columns:minmax(0,1fr);gap:.6em}
.sheet .r6-continuity[data-bs=steps] .context-extension{border-top:.072em solid var(--r6-accent);padding-top:.58em}
.sheet .r6-continuity[data-bs=steps] .context-extension::before{display:none}
.sheet .r6-continuity[data-elliptic="0"] .context-anchor{font-size:1em;font-weight:570}
.sheet .r6-continuity[data-elliptic="0"] .context-extension{font-weight:640}
@media(max-width:850px){
 #stage.reading .sheet .r6-together{display:flex;flex-direction:column;align-items:stretch;gap:.6em}
 #stage.reading .sheet .r6-together .context-extension::before{display:none}
 #stage.reading .sheet .r6-together .context-extension{border-top:1px solid var(--r6-rule);padding-top:.6em}
}
`;
