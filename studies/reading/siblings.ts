import {type SourceNode} from "../../src/v3/semantic";
import {protectedScope} from "../../src/v4/evidence";
import {compatible,comparableLabels} from "../../src/v4/parallelMeasures";
import {frame,witness,type SourceRef,type ResolutionTrace} from "../../src/v6/binding/model";
import {statusOf} from "../../src/v6/binding/observe";
import type {MaterialReport} from "../../src/v6/materials/model";
import {bounds,compoundBounds} from "../../src/v6/parallel/read";
import {marked,type DocumentGroup} from "../document/ownership";
import {cell} from "../event/units";
import {license} from "./claim";
import {represented} from "./domain";
import {nominalField} from "./level";

const list=(n:SourceNode)=>n.token==="bullet_list_open"||n.token==="ordered_list_open";
const paragraph=(n:SourceNode)=>n.token==="paragraph_open"&&n.children.length===1&&n.children[0].token==="inline";

// A unary branch is a local caption and one set. Do not select just
// the well-formed subset of an incomplete, mixed or multi-parent list.
function records(tree:SourceNode){
  if(!list(tree))return;
  let owner:SourceNode|undefined;
  if(tree.children.length===1){
    const item=tree.children[0], [title,children]=item.children;
    if(item.token!=="list_item_open"||item.children.length!==2||!paragraph(title)||!list(children))return;
    owner=title;
    tree=children;
  }
  if(tree.children.length<2||tree.children.length>14)return;
  const leaves:SourceNode[]=[];
  for(const item of tree.children){
    if(item.token!=="list_item_open"||item.children.length!==1||!paragraph(item.children[0]))return;
    leaves.push(item.children[0]);
  }
  return {owner,leaves};
}

// A heading is evidence of ownership only. A separate measurement
// vocabulary has to license the quantity scale. Unknowns are left intact.
const dimensions=[
 ["time duration hours minutes seconds", "h min s ms hours minutes seconds"],
 ["distance length width depth height", "km m cm mm ft"],
 ["mass weight", "kg g mg t pounds"],
 ["rate percentage proportion share", "% percent"],
 ["memory storage", "KB MB GB"],
] as const;
function headDimensions(title:string){
  return title.toLowerCase().split(/\s+/u).flatMap(w=>dimensions.filter(([names])=>names.split(" ").includes(w)));
}
function dimension(title:string,unit:string){
  if(!title||nominalField(title))return false;
  const ko=compatible(title,unit);
  if(ko===false)return false;
  const words=title.toLowerCase().split(/\s+/u);
  const matches=headDimensions(title);
  if(ko===true)return matches.length===0;
  if(!words.every(w=>/^[a-z]+$/u.test(w)))return false;
  return matches.length===1&&matches[0][1].split(" ").includes(unit);
}

type NameRole="field"|"owner"|"axis";
function plain(doc:MaterialReport,ref:SourceRef,role:NameRole){
  const alphabet=role==="owner"?/^[\p{L}\p{M}\p{N} ]+$/u:/^[\p{L}][\p{L}\p{M} ]*$/u;
  if(ref.text.length>48||!alphabet.test(ref.text)||protectedScope(ref.text))return false;
  if(role!=="field"&&(headDimensions(ref.text).length||!comparableLabels([ref.text])))return false;
  // The same status can be a lexical token within a single written word.
  // Preserve both views of every owner. The language analysis can veto a
  // candidate; it cannot invent a label, a measurement or a source offset.
  const surface=ref.text.toLowerCase().split(/\s+/u);
  const lexical=doc.blocks[ref.owner].passages?.[0]?.words
    .filter(w=>w.start>=ref.start&&w.end<=ref.end)
    .map(w=>w.text.toLowerCase())??[];
  return [surface,lexical].every(parts=>!parts.some((text,i)=>
    bounds.has(text)||compoundBounds.has(text+" "+parts[i+1])||statusOf({...ref,text})));
}

// A structure claim has to consume the actual inline source, not a masked
// passage. Strip only block syntax and whole-field emphasis.
function full(raw:string,b:MaterialReport["blocks"][number],ref:SourceRef,title:boolean){
  let line=raw.slice(b.start,b.end).trim();
  if(b.kind==="heading")line=line.replace(/^#{1,6}[ \t]+/u,"");
  else if(b.kind==="list")line=line.replace(/^(?:[*+-]|\d{1,9}[.)])[ \t]+/u,"");
  if(line===ref.text)return true;
  return title&&["**","__","*","_"].some(mark=>line===mark+ref.text+mark);
}
const names=new Set(["NNP","NNG","NOUN","PROPN","SL"]);
function named(doc:MaterialReport,r:SourceRef){
  const tokens=doc.blocks[r.owner]?.passages?.[0]?.words.filter(t=>t.start>=r.start&&t.end<=r.end);
  return !!tokens?.length&&tokens.every(t=>names.has(t.tag))&&
    tokens.map(t=>t.text).join("")===r.text.split(/\s+/u).join("");
}

// A bounded record only begins at the document or heading boundary.
// A preceding or following free paragraph may supply a qualification.
// The owner chain is material order, not the order of paginated groups.
function contexts(doc:MaterialReport,raw:string){
  const ancestors:number[]=[],parent=new Map<number,number[]>();
  const before=new Map<number,number>(),after=new Map<number,number>();
  let previous=-1;
  for(const [i,b] of doc.blocks.entries()){
    if(b.kind==="space")continue;
    if(previous>=0)after.set(previous,i);
    before.set(i,previous);
    previous=i;
    if(b.kind==="heading"){
      const depth=raw.slice(b.start,b.end).trimStart().match(/^#{1,6}/u)?.[0].length??1;
      ancestors.length=depth-1;
      ancestors.push(i);
    }
    parent.set(i,ancestors.filter(x=>Number.isInteger(x)));
  }
  const check=new Map<number,boolean>();
  function clearTitle(i:number){
    if(check.has(i))return check.get(i);
    const b=doc.blocks[i],p=b.passages?.[0];
    if(b.scope!=="body"||b.passages?.length!==1||!p||p.interrupted)return false;
    const r=witness(raw,i,p.start,p.end);
    const ok=full(raw,b,r,true)&&plain(doc,r,"owner")&&p.words.every(w=>
      names.has(w.tag)||w.tag==="NUM"||w.tag==="SN");
    check.set(i,ok);return ok;
  }
  return (field:number,tail:number)=>{
    const b=before.get(field),a=after.get(tail);
    return (b===-1||b!==undefined&&doc.blocks[b].kind==="heading")&&
      (a===undefined||doc.blocks[a].kind==="heading")&&
      parent.get(field)?.every(i=>i===field||clearTitle(i));
  };
}

export function attachSiblings(groups:DocumentGroup[],raw:string,doc:MaterialReport,certificates:Parameters<typeof license>[3]){
  const closed=contexts(doc,raw);
  const at=new Map<number,number>();
  for(const [i,b] of doc.blocks.entries())at.set(b.start,at.has(b.start)?-1:i);
  function one(n:SourceNode,heading=false){
    const owner=at.get(n.start);
    if(owner===undefined||owner<0)return;
    const b=doc.blocks[owner];
    if(b.end!==n.end||b.scope!=="body"||(!heading&&b.kind!=="list")||
       !b.passages||b.passages.length!==1||b.passages[0].interrupted||
       b.issues.some(s=>!["no-roles","unpaired","unattributed"].includes(s)))return;
    const p=b.passages[0];
    const start=p.start+p.value.length-p.value.trimStart().length;
    const r=witness(raw,owner,start,start+p.value.trim().length);
    if(!full(raw,b,r,heading)||!r.text||raw.slice(r.start,r.end)!==p.value.trim()||protectedScope(r.text))return;
    // All text in the material must be recoverable as one uninterrupted
    // source range. A style wrapper is allowed only around the title.
    if(!heading&&(b.atoms.find(a=>a.kind==="item")?.text!==r.text||
       b.atoms.some(a=>a.kind==="emphasis")))return;
    return r;
  }
  function record(n:SourceNode,field:SourceRef) {
    const ref=one(n);
    if(!ref)return;
    const start=ref.text.search(/[0-9]/u);
    if(start<1||!/\s/u.test(ref.text[start-1]))return;
    const end=ref.start+start;
    const amount=cell(witness(raw,ref.owner,end,ref.end));
    if(!amount?.unit||!dimension(field.text,amount.unit.text))return;
    const number=Number(amount.value.text.replaceAll(",",""));
    if(!represented(amount.value.text,number)||!Number.isFinite(number)||number<=0||number>Number.MAX_SAFE_INTEGER)return;
    let axis=witness(raw,ref.owner,ref.start,end);
    if([":","：","—","·"].includes(axis.text.slice(-1)))axis=witness(raw,ref.owner,ref.start,axis.end-1);
    if(!plain(doc,axis,"axis")||!named(doc,axis))return;
    const unit=amount.unit;
    const row=frame(amount.value);
    row.candidates.push({role:"unit",ref:unit,via:"measure"},{role:"axis",ref:axis,via:"schema"},{role:"field",ref:field,via:"heading"});
    return {...row,unit,axis,field};
  }

  for(const g of groups)for(const [last,b] of g.blocks.entries()){
    if(b.kind!=="list"||!b.node)continue;
    const family=records(b.node.source);
    if(!family)continue;
    const first=family.owner?last:last-1;
    const heading=g.blocks[first];
    const title=family.owner??heading?.node?.source;
    if(!title||!family.owner&&(heading?.kind!=="flow"||!(paragraph(title)||title.token==="heading_open")||
        raw.slice(title.end,b.node.source.start).trim()))continue;
    const docGroup=g.structure50!;
    if(docGroup.charts.some(p=>p.first<=last&&p.last>=first))continue;
    if(g.blocks.slice(first,last+1).some(x=>x.superseded||x.restricted||x.clips?.length||
        x.media?.length||marked(x)||x.semantics?.relations?.some(f=>f.status==="confirmed")))continue;
    const field=one(title,true);
    if(!field||!plain(doc,field,"field")||!named(doc,field))continue;
    const matched=family.leaves.flatMap(n=>record(n,field)??[]);
    if(matched.length!==family.leaves.length||!comparableLabels(matched.map(row=>row.axis.text)))continue;
    if(!closed(field.owner,matched.at(-1)!.value.owner))continue;
    const reading:ResolutionTrace={
      scope:"body",kind:"list",status:"confirmed",start:field.start,end:b.node.source.end,
      rows:matched,reasons:[],shared:[{role:"field",donor:field,receivers:matched.map((_,i)=>i)}],
    };
    const proof=license(raw,reading,doc,certificates);
    if(proof.ok)docGroup.charts.push({first,last,siblings:true,reading,license:proof});
  }
}
