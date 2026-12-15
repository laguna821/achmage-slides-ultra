import {legibleName,distinctNames} from "./visible-name";
import {statusOf} from "../../src/v6/binding/observe";
import {nominalField} from "./level";
import type {ResolutionTrace} from "../../src/v6/binding/model";
import {id,key,witness,type Ref,type Amount,type Block} from "../event/model";
import {cell,literalUnit} from "../event/units";
import type {Option} from "../joint/contracts";

type Label={field:Ref;unit?:Ref;condition?:Ref};
type Schema={
  caption?:Block["caption"];
  parseLabel:(raw:string,r:Ref)=>Label;
  dimension:ReadonlySet<string>;
  ownerHeaders:ReadonlySet<string>;
  contextHeaders:ReadonlySet<string>;
};
type Plan={kind:"row";unit?:Ref;condition?:Ref}|{kind:"hold"}|{kind:"column"};
const hold:Plan={kind:"hold"};
const tokens=new Intl.Segmenter("en",{granularity:"word"});
const braces=new Map([["(",")"],["[","]"]]);
const plain=(s:string)=>![...s].some(c=>braces.has(c)||c==="]"||c===")");

// Each physical cell must be present once, in reading order. The material
// atom spans the original markup while its inner witness may omit emphasis.
export function ownedMatrix(raw:string,b:Block,cells:Ref[][]){
  const slots=b.atoms.filter(a=>a.kind==="header"||a.kind==="cell");
  const width=cells[0]?.length;
  if(!width||width>64||cells.length>65||slots.length!==width*cells.length)return false;
  const seen=new Set<number>();
  for(const a of slots){
    const r=a.row,c=a.column;
    if(r===undefined||c===undefined||!Number.isInteger(r)||!Number.isInteger(c)||
       r<0||c<0||r>=cells.length||c>=width||(a.kind==="header")!==(r===0))return false;
    const ref=cells[r]?.[c],i=r*width+c;
    if(seen.has(i)||!ref?.text||a.start<b.start||a.end>b.end||a.start>ref.start||a.end<ref.end||
       raw.slice(a.start,a.end)!==a.text||raw.slice(ref.start,ref.end)!==ref.text)return false;
    seen.add(i);
  }
  const refs=cells.flat();
  return refs.every((r,i)=>legibleName(r.text)&&(i===0||refs[i-1].end<=r.start));
}

// Prefer the longest existing dimension at a word boundary. Never remove
// a free-standing caption or use its words to name a subject.
function corner(raw:string,r:Ref,s:Schema){
  const {field,unit,condition}=s.parseLabel(raw,r);
  if(s.dimension.has(key(field)))return {typed:true,condition,unit};
  if(condition&&s.dimension.has(key(condition)))return {typed:true,condition:field};
  const parts=[...tokens.segment(field.text)].filter(t=>t.isWordLike);
  for(const t of parts){
    if(!t.index)continue;
    const at=field.start+t.index;
    if(!s.dimension.has(key(witness(raw,r.owner,at,field.end))))continue;
    if(condition)return;
    const prefix=witness(raw,r.owner,field.start,at);
    const enclosed=braces.get(prefix.text[0])===prefix.text.at(-1);
    if(!enclosed&&raw[at-1].trim())continue;
    return {typed:true,unit,condition:enclosed?witness(raw,r.owner,prefix.start+1,prefix.end-1):prefix};
  }
  if(unit||condition||parts.length!==1||parts[0].segment!==field.text)return;
  return {typed:false};
}

// A unit witness alone says nothing about whether a caption is an
// assertion. Only a complete noun phrase, tied to this source interval,
// can be carried over verbatim without creating an extra condition.
function neutralWord(part:Ref,s:Schema){
  const {text}=part;
  return /^\p{L}[\p{L}\p{M}]*$/u.test(text)&&!nominalField(text)&&!literalUnit(text)&&
    !statusOf(part)&&!s.contextHeaders.has(key(part))&&!s.ownerHeaders.has(key(part))&&!s.dimension.has(key(part));
}
function nominalCaption(raw:string,origin:Ref,s:Schema){
  const caption=s.caption;
  if(!caption?.words.length||caption.start!==origin.start||caption.end!==origin.end||
     caption.value!==origin.text)return false;
  let end=origin.start,nouns=0;
  for(const w of caption.words){
    if(!Number.isInteger(w.start)||!Number.isInteger(w.end)||w.start<end||w.end<=w.start||w.end>origin.end||
       raw.slice(end,w.start).trim()||raw.slice(w.start,w.end)!==w.text)return false;
    if(!neutralWord(witness(raw,origin.owner,w.start,w.end),s))return false;
    if(["NNG","NNP","NOUN","PROPN"].includes(w.tag))nouns++;
    else if(w.tag!=="XSN"||w.start!==end||!nouns)return false;
    end=w.end;
  }
  return end===origin.end&&nouns>=2;
}

// An otherwise opaque caption cannot establish a role. A unit in a
// row heading names the horizontal extent of its values. If all rows
// have a single witnessed unit and columns would combine unlike units,
// the heading and the cells independently select the same orientation.
// Keep the entire corner as a visible caption, never as an inferred key.
function witnessedOrientation(raw:string,origin:Ref,labels:Label[],
                              values:(Amount|undefined)[][],s:Schema){
  if(!labels.some(l=>l.unit)||!nominalCaption(raw,origin,s))return false;
  const units=new Set<string>();
  for(const [k,label] of labels.entries()){
    const fields=values[k].slice(1);
    const u=label.unit??fields[0]?.unit;
    // A scanner may keep a slash token intact without proving that the
    // numerator and denominator are units. Check each against the lexicon.
    if(!u||!literalUnit(u.text)||!u.text.split("/").every(literalUnit))return false;
    if(fields.some(a=>!a||(label.unit?a.unit!=null:a.unit?.text!==u.text)))return false;
    units.add(u.text.normalize("NFC"));
  }
  if(units.size<2)return false;
  // No syntax or independent role can be hidden inside the caption.
  const slices=[...tokens.segment(origin.text)];
  for(const {segment:text,index,isWordLike} of slices){
    if(!isWordLike){if(text.trim())return false;continue;}
    const part=witness(raw,origin.owner,origin.start+index,origin.start+index+text.length);
    // Word segmentation alone may retain embedded punctuation or codes.
    if(!neutralWord(part,s))return false;
  }
  return slices.filter(t=>t.isWordLike).length>1;
}

export function rowAxes(raw:string,cells:Ref[][],values:(Amount|undefined)[][],s:Schema,prior:Option[]):Plan{
  const [head,...rows]=cells,axes=head.slice(1),origin=head[0];
  const labels=rows.map(row=>s.parseLabel(raw,row[0]));
  const shared=corner(raw,origin,s)??(witnessedOrientation(raw,origin,labels,values,s)?{typed:false,unit:undefined,condition:undefined}:undefined);
  const columns=axes.map(a=>s.parseLabel(raw,a));
  const down=prior.some(t=>t.status==="confirmed"&&t.basis==="column");
  if(down&&!shared?.typed&&!labels.some(l=>l.unit))return {kind:"column"};
  if(!shared||columns.some(c=>c.unit)||!values.every(row=>!row[0]&&row.slice(1).every(Boolean)))return hold;
  if(prior.some(t=>t.reasons.includes("nonparallel-headers")||t.reasons.includes("mixed-header-shapes")))return hold;
  const reserved=(r:Ref)=>nominalField(r.text)||s.ownerHeaders.has(key(r))||s.contextHeaders.has(key(r));
  if(!shared.typed&&(reserved(origin)||literalUnit(origin.text)||cell(origin)))return hold;
  const condition=shared.condition;
  if(condition&&(!condition.text||!plain(condition.text)||reserved(condition)||literalUnit(condition.text)||
     s.dimension.has(key(condition))||cell(condition)))return hold;
  const across=prior.length===rows.length&&prior.every(t=>t.basis==="row");
  const typedRows=labels.every(l=>l.unit);
  // For a single nonempty stub, the earlier reader needs either a full
  // calendar axis or explicit row units. A counter can also name a period.
  const calendar=across&&!typedRows;
  const year=(r:Ref)=>r.text.length===4&&r.text[0]!=="0"&&[...r.text].every(c=>c>="0"&&c<="9");
  if(axes.some(a=>nominalField(a.text))||axes.some(a=>cell(a))&&!calendar&&!axes.every(year))return hold;
  if(!distinctNames(labels.map(l=>l.field.text))||!distinctNames(axes.map(r=>r.text))||
     labels.some(l=>l.condition||!plain(l.field.text)||nominalField(l.field.text)||cell(l.field)))return hold;
  // The observation has one unit slot. A second explicit unit in the row
  // heading would leave part of that heading without a display witness.
  if(labels.some((l,i)=>l.unit&&values[i].slice(1).some(a=>a?.unit)))return hold;
  // A mixed column settles orientation only if every row has a witnessed
  // dimension. Equal dimensions alone cannot decide between the two axes.
  if(!shared.typed&&!typedRows&&!(calendar&&prior.every(t=>t.status==="confirmed"))){
    const units=labels.map((l,i)=>l.unit??values[i][1]?.unit);
    if(units.some(u=>!u)||new Set(units.map(u=>u?.text.normalize("NFC"))).size<2)return hold;
  }
  return {kind:"row",unit:shared.unit,condition};
}

// A certified reading can fill a missing role but cannot replace an
// incompatible one. One rejected row withdraws the entire matrix.
export function consistentRows(paths:ResolutionTrace[],prior:Option[]){
  if(paths.some(t=>t.status!=="confirmed"))return false;
  const first=new Map(paths.map(t=>[id(t.rows[0].value),t]));
  const roles=["value","axis","field","unit","entity","condition","actor","predicate"] as const;
  for(const u of prior){
    if(u.status!=="confirmed")continue;
    const t=first.get(id(u.rows[0].value));
    if(u.basis!=="row"||!t||u.rows.length!==t.rows.length||
       u.rows.some((a,j)=>roles.some(k=>a[k]&&(!t.rows[j][k]||id(a[k])!==id(t.rows[j][k])))))return false;
  }
  return true;
}
