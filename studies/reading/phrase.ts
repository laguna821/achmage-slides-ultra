// A name and its complete surface phrase serve different readers. The
// short span is the label. The long span proves no modifier was dropped.
type Span={start:number;end:number;text:string};
type Owned=Span&{owner:number};
type Token=Span&{tag:string;language:string};
type Edge=Owned&{role:string;mark:string;envelope?:Owned};
type Forest={nodes:Edge[];limited?:boolean};
type Clause={owner:number;start:number;end:number;words:Token[];amounts:{value:Owned;unit?:Owned}[]};
const article=new Set(["a","an","the"]);
// Clipping a clause at a predicate or another case marker can leave
// a grammatical operator as a label. Inspect the whole proposed interval,
// including the side that used no article bridge.
const grammatical=new Set(["DET","ADP","ADV","PART","CCONJ","SCONJ","AUX","PUNCT"]);
export function orphanLabel(words:Map<number,Token>,axis?:Owned){
  if(!axis)return false;
  const first=words.get(axis.start);
  if(!first||first.language!=="en"||!grammatical.has(first.tag))return false;
  for(const t of words.values()){
    if(t.start>=axis.start&&t.end<=axis.end&&!grammatical.has(t.tag))return false;
  }
  return true;
}
type Link={axis:Owned;value:Owned;unit:Owned;marker:Token};
const isSame=(x:Owned,y:Owned)=>x.start===y.start&&x.end===y.end&&x.owner===y.owner&&x.text===y.text;
function exact(raw:string,ref:Span){
 return ref.start>=0&&ref.end>ref.start&&ref.end<=raw.length&&raw.slice(ref.start,ref.end)===ref.text;
}
function consecutive(raw:string,u:Span,v:Span){
 return u.end<v.start&&!raw.slice(u.end,v.start).trim();
}

import {isTransition} from "../event/frames";
// Allow a boundary only if the next printed measure owns its other side.
// The full gap is checked. A coordinator cannot skip a denominator or
// a qualifying phrase. A terminating quote is not a new value.
function closed(raw:string,c:Clause,end:number,next?:Owned){
 const limit=next&&next.start>=end&&next.end<=c.end&&next.owner===c.owner?next.start:c.end;
 const rest=raw.slice(end,limit).trim();
 if(!next||limit===c.end){
   return !rest||Array.from(rest).every(ch=>".。’”'\")]*_".includes(ch));
 }
 if(!exact(raw,next)||!c.amounts.some(x=>isSame(x.value,next)))return false;
 const bridge=c.words.filter(t=>t.start>=end&&t.end<=limit);
 if(!bridge.length||bridge.length>2)return false;
 let at=end;
 for(const word of bridge){
   if(!exact(raw,word)||raw.slice(at,word.start).trim())return false;
   at=word.end;
 }
 if(raw.slice(at,limit).trim())return false;
 const comma=(t:Token)=>t.text===","||t.text==="，";
 const last=bridge[bridge.length-1];
 return bridge.length===1&&comma(last)||
   (bridge.length===1||comma(bridge[0]))&&(last.tag==="CCONJ"||isTransition(last.text.toLowerCase()));
}
// A comparison is a single entitlement. Apply the same residual test
// to every postposed English name, no matter how it was extracted.
export function completeAxes(raw:string,clauses:Clause[]){
 const containing=new Map<number,Clause[]>();
 for(const c of clauses)for(const w of c.words??[]){
   if(w.language!=="en")continue;
   const list=containing.get(w.start)??[];
   list.push(c);
   containing.set(w.start,list);
 }
 return (rows:{axis?:Owned;value:Owned}[],region:{start:number;end:number})=>rows.every(({axis,value},i)=>{
    if(!axis||axis.start<value.end)return true;
    const parents=containing.get(axis.start);
    if(!parents)return true;
    return axis.owner===value.owner&&axis.end<=region.end&&region.start<=value.start&&
      exact(raw,axis)&&parents.every(c=>c.owner===axis.owner&&c.start<=value.start&&axis.end<=c.end&&
        c.words.some(w=>w.end===axis.end)&&closed(raw,c,axis.end,rows[i+1]?.value));
 });
}

// A bridge is a positive proof, keyed by the preposition's position.
// Retain the full prepositional phrase, not just a gap of plausible length.
export function phraseLinks(raw:string,clauses:Clause[],trees:Forest[]){
 const links=new Map<number,Link[]>();
 for(const [i,c] of clauses.entries()){
   const tree=trees[i];
   if(!tree||tree.limited)continue;
   const starts=new Map(c.words.map((t,k)=>[t.start,k]));
   for(const n of tree.nodes){
     const a=n.envelope;
     if(!a||n.owner!==c.owner||a.owner!==c.owner||!["oblique","agent"].includes(n.role)||
        n.start<=a.start||n.end!==a.end||a.start<c.start||a.end>c.end||!exact(raw,n)||!exact(raw,a))continue;
     const k=starts.get(a.start);if(!k)continue;
     const marker=c.words[k-1],det=c.words[k],head=c.words[k+1];
     if(!head||marker.tag!=="ADP"||det.tag!=="DET"||det.language!=="en"||marker.language!=="en"||
        marker.start<c.start||marker.text.toLowerCase()!==n.mark||n.mark==="per"||
        !article.has(det.text.toLowerCase())||head.start!==n.start||head.end>n.end||
        ![det,marker,head].every(t=>exact(raw,t))||
        !consecutive(raw,marker,det)||!consecutive(raw,det,head))continue;
     const at=links.get(marker.start)??[];
     for(const {value,unit} of c.amounts){
       if(!unit||value.start<c.start||unit.start<value.end||unit.end>=marker.start||
          value.owner!==c.owner||unit.owner!==c.owner||!exact(raw,value)||!exact(raw,unit)||
          raw.slice(value.end,unit.start).trim()||raw.slice(unit.end,marker.start).trim())continue;
       at.push({axis:n,value,unit,marker});
     }
     links.set(marker.start,at);
   }
 }
 return (marker:Span,axis:Owned|undefined,value:Owned,unit:Owned,region:{start:number;end:number})=>{
    if(!axis||!exact(raw,axis)||!exact(raw,marker)||value.owner!==axis.owner||
       region.start>value.start||region.end<axis.end)return false;
    const candidates=links.get(marker.start);
    return !!candidates?.length&&candidates.every(l=>l.marker.end===marker.end&&isSame(l.axis,axis)&&isSame(l.unit,unit)&&isSame(l.value,value));
 };
}
