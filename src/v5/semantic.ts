import { boundaryMatches } from "../textBoundary";
import type { SemanticSpan } from "../v4/evidence";
interface Bound { start:number; end:number }
interface Atom extends Bound { raw:string }
export interface Binding { owner:Bound; amount:Bound; field:Bound; unit:string }
export interface Frame {
 labels:string[]; values:string[]; measure:string; slots:Binding[];
 ordered:boolean; valid:boolean;
}
type Edge={owner:Atom;field:Atom;amount:Atom;unit:string};

// Lexical dimensions are not conversion factors. Keep the original spelling.
const scales=["thousand","million","billion","trillion","천만","백만","만","천","억","조"];
const units=["percentage points","percent","개월","시간","분","초","원","명","건","대","개","회","점","톤","배","개소","%p","%","USD","EUR","KRW","GBP","dollars","hours","days","minutes","seconds","kg","km","mm","cm","mg","g","kWh","MWh","MW","kW","W","ms","GB","MB","m²","m","L","℃","°C"];
const numbers=new RegExp("\\d+(?:,\\d{3})*(?:\\.\\d+)?\\s*(?:(?:"+scales.join("|")+")\\s*)?(?:"+units.sort((a,b)=>b.length-a.length).join("|")+")(?![a-zA-Z\\d/])","giu");
const exactAmount=new RegExp("^(?:"+numbers.source+")$","iu");
export function scaledAmount(raw:string) {
 if(!exactAmount.test(raw))return;
 const literal=/^[\d,.]+/u.exec(raw)?.[0];
 return literal?[raw,literal,raw.slice(literal.length).replace(/\s+/gu,"")]:undefined;
}
const join=/\s*(?:[,，·、]|\band\b|[와과](?=\s)|→)\s*/giu;
const predicate=/(?:[은는이가]|\s+(?:was|were|is|are))\s*$/iu;
const conjunction=/^\s*(?:이며|이고|였고|였으며|로|고)?\s*[,，]?\s*(?:그리고\s+|\band\s+)?/iu;
const final=/^\s*(?:이다|였다|이었다|입니다|였습니다|다)?[.!?。？]?\s*$/u;
const normalize=(s:string)=>s.trim().replace(/\s+/gu," ").toLowerCase();

export function inlineOffset(token: {kind:string;text:string;value:string}) {
 return token.kind==="link"&&token.text.startsWith("[[")?
  token.text.lastIndexOf(token.value):token.text.indexOf(token.value);
}
// Operate on projected text. An atom is admissible only if it maps back
// to one unchanged contiguous source span, including its scale and unit.
export function bindFrame(span:SemanticSpan):Frame|undefined {
 if(!/\d/u.test(span.text)||span.inline.some(i=>i.kind==="literal"))return;
 const raw=span.inline.map(i=>i.value).join("");
 const values=Array.from(boundaryMatches(raw, numbers, left => !/[\p{L}\d.+-]$/u.test(left)));
 if(values.length<2||values.length>7)return;
 const offsets:number[]=[];
 for(const token of span.inline){
  const shift=inlineOffset(token);
  if(shift<0)return;
  for(let i=0;i<token.value.length;i++)offsets.push(token.start+shift+i);
 }
 const atom=(start:number,end:number):Atom=>{
  const s=raw.slice(start,end);
  return {raw:s.trim(),start:start+s.length-s.trimStart().length,end:start+s.trimEnd().length};
 };
 const source=(a:Atom)=>({start:offsets[a.start],end:offsets[a.end-1]+1});
 const amounts=values.map(v=>atom(v.index,v.index+v[0].length));
 const first=amounts[0].start, last=amounts[amounts.length-1].end;
 const edges:Edge[]=[];
 let ordered=false;
 const bind=(owner:Atom,field:Atom,index:number)=>{
  const amount=amounts[index];
  const unit=amount.raw.replace(/^[\d.,]+/u,"").replace(/\s+/gu,"");
  edges.push({owner,field,amount,unit});
 };
 // Parallel columns. Only a distributive operator licenses zipping.
 const pre=raw.slice(0,first),post=raw.slice(last);
 const prefix=/(?:각각|각기)\s*$/u.exec(pre);
 const suffix=/^\s*,?\s*respectively\b/iu.exec(post);
 if(prefix||suffix){
  const left=pre.slice(0,prefix?.index??first).replace(predicate,"").trimEnd();
  const order=/\s+순서(?:로|대로)?\s/u.exec(left);
  const fieldOf=/^(?:the\s+)?(.+?)\s+of\s+/iu.exec(left);
  const of=left.lastIndexOf("의 ");
  if(!fieldOf&&of<0)return;
  const field=fieldOf?atom(fieldOf[0].indexOf(fieldOf[1]),fieldOf[0].indexOf(fieldOf[1])+fieldOf[1].length):atom(of+1,left.length);
  const end=order?.index??(fieldOf?left.length:of);
  const base=fieldOf?.[0].length??0;
  let start=base;
  // Cross-clause identity needs an explicit reference back to the
  // steps. A second subject can have the same cardinality.
  ordered=!!order;
  if(order){
   const bridge=left.slice(order.index+order[0].length,of).trim();
   const referent=/^(?:[\p{L}]+(?:며|고|서|다)[,，]?\s+)?(?:각|각각의)\s*단계$/u;
   if(fieldOf||of<=order.index||!referent.test(bridge))
    return {labels:[],values:[],slots:[],measure:field.raw,valid:false,ordered:false};
  }
  const owners:Atom[]=[];
  for(const m of raw.slice(base,end).matchAll(join)){
   const at=base+m.index;
   owners.push(atom(start,at));start=at+m[0].length;
  }
  owners.push(atom(start,end));
  if(owners.length<2)return;
  if(owners.length!==amounts.length)return {labels:[],values:[],slots:[],measure:field.raw,valid:false,ordered};
  for(let i=0;i<owners.length;i++){
   if(i&&!/^\s*[,，·、]?\s*(?:and|와|과|및)?\s*$/iu.test(raw.slice(amounts[i-1].end,amounts[i].start)))return;
   bind(owners[i],field,i);
  }
 }else{
  // Row records. Each amount must have its own explicit owner-field edge.
  for(const [i,amount] of amounts.entries()){
   const start=i?amounts[i-1].end:0;
   const segment=raw.slice(start,amount.start);
   const sep=i?conjunction.exec(segment)?.[0].length??0:0;
   if(i&&!segment.slice(0,sep).trim())return;
   const head=segment.slice(sep).replace(predicate,"");
   const marker=/(?:의|['’]s)\s+/iu.exec(head);
   if(!marker)return;
   const at=start+sep;
   bind(atom(at,at+marker.index),atom(at+marker.index+marker[0].length,at+head.length),i);
  }
 }
 const labels=edges.map(x=>x.owner.raw);
 const slots=edges.map(e=>({owner:source(e.owner),field:source(e.field),amount:source(e.amount),unit:e.unit}));
 // Ellipsis and open predicates belong to the shared-field reader.
 // A partial parse cannot revoke a complete interpretation.
 if(!final.test(post.slice(suffix?.[0].length??0))||edges.some(e=>!e.owner.raw||!e.field.raw))return;
 const valid=new Set(labels.map(normalize)).size===edges.length&&edges.every(e=>
  e.unit===edges[0].unit&&normalize(e.field.raw)===normalize(edges[0].field.raw)&&
  e.field.raw.length>0&&e.field.raw.length<=40&&/^[\p{L}\p{N} -]+$/u.test(e.field.raw)&&
  /^[\p{L}\p{N}][\p{L}\p{N} _-]{0,38}$/u.test(e.owner.raw)&&
  [e.owner,e.amount,e.field].every(a=>source(a).end-source(a).start===a.raw.length));
 return {labels,measure:edges[0].field.raw,slots,values:amounts.map(a=>a.raw),ordered,valid};
}
