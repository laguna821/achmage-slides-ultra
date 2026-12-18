import type {SlideIntent} from "../slide-intent";
import type {Block} from "../../../src/v2/source";
// Numeric geometry and complete painted text are the only inputs to this
// check. Never authorise a data mark, fact, speaker, answer, or owner here.
type Box={x:number;y:number;w:number;h:number};
type Item={text:string;kind:string;box:Box;size:number;weight:number;cropped?:boolean;contrast?:number;flow?:number};
type Surface={items:Item[];width:number;height:number;images:Box[]};
const canon=(s:string)=>s.normalize("NFC").replace(/\s+/gu,"");
const expected=new WeakMap<object,string>();
// The source is deliberately not enumerable and is never serialized.
// A copy narrowed to exactly the same scope still has the same source.
export function samePassage<T extends {scope:{start:number;end:number}}>(original:T,copy:T):T{
 const raw=expected.get(original);
 if(raw&&original.scope.start===copy.scope.start&&original.scope.end===copy.scope.end)expected.set(copy,raw);
 return copy;
}
export function holdParagraph(intent:SlideIntent,rows:readonly {text:string;fixed?:boolean}[],b:Block|undefined){
 if(!intent||rows.length!==1||b?.kind!=="flow"||b?.media?.length||b?.clips?.length||
     b?.node?.source?.token!=="paragraph_open"||b.node.source.tokenLevel!==0||b.semantics?.graph?.callout||
     rows[0].fixed||intent.status!=="resolved"||intent.slices?.length||intent.task||intent.window||
     intent.primary.length+intent.peers.length!==1||intent.qualifiers.length||intent.forbidden.length||
     intent.evidence?.length||intent.links?.length||!["quotation","question","example","claim","lookup"].includes(intent.purpose))return;
 const raw=canon(rows[0].text),anchor=canon(intent.primary[0]??intent.peers[0]);
 if(raw.length<24||anchor.length<12||!raw.startsWith(anchor)||!/[\p{L}]/u.test(anchor))return;
 // Local memory only. Do not serialize or put source material in the deck.
 expected.set(intent,raw);
}
function combine(a:Box,b:Box):Box{
 const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
 return {x,y,w:Math.max(a.x+a.w,b.x+b.w)-x,h:Math.max(a.y+a.h,b.y+b.h)-y};
}
// Independent check over ordered glyph boxes. A guillotine partition can
// separate consecutive visual groups, then recurse. No sorting. A swapped
// or overlapping run cannot be certified using its source ID.
export function readablePartition(boxes:Box[]){
 if(boxes.length<1||boxes.length>24)return false;
 const n=boxes.length,root:Box[][]=Array.from({length:n},()=>[]);
 const valid=Array.from({length:n},()=>new Uint8Array(n));
 for(let i=0;i<n;i++){root[i][i]=boxes[i];valid[i][i]=1;for(let j=i+1;j<n;j++)root[i][j]=combine(root[i][j-1],boxes[j])}
 for(let span=2;span<=n;span++)for(let i=0,j=i+span-1;j<n;i++,j++){
  for(let k=i;k<j;k++){
   if(!valid[i][k]||!valid[k+1][j])continue;
   const a=root[i][k],b=root[k+1][j];
   const down=a.y+a.h<=b.y+1;
   const across=a.x+a.w<=b.x-3&&Math.max(a.y,b.y)<Math.min(a.y+a.h,b.y+b.h);
   if(down||across){valid[i][j]=1;break}
  }
 }
 return !!valid[0][n-1];
}
export function whollyVisible(raw:string,v:Surface){
 if(!v.width||!v.height||v.images.length||v.items.length<2||v.items.length>24)return false;
 if(v.items.some(t=>t.kind!=="text"||t.cropped||t.size<24||(t.contrast??21)<1.5||
    ![t.size,t.weight,t.box.x,t.box.y,t.box.w,t.box.h].every(Number.isFinite)||
    t.box.w<=0||t.box.h<=0||t.box.x< -2||t.box.y< -2||
    t.box.x+t.box.w>v.width+2||t.box.y+t.box.h>v.height+2))return false;
 if(canon(v.items.map(t=>t.text).join(""))!==canon(raw))return false;
 return readablePartition(v.items.map(t=>t.box));
}
export function witness<T extends Item>(intent:object,v:Surface&{items:T[]}):T|undefined{
 const raw=expected.get(intent);
 if(!raw||!whollyVisible(raw,v))return;
 const parts=v.items as T[];
 const weakest=parts.reduce((a,b)=>a.size<=b.size?a:b);
 return {...weakest,box:parts.map(t=>t.box).reduce(combine),weight:Math.min(...parts.map(t=>t.weight)),
  contrast:Math.min(...parts.map(t=>t.contrast??21))};
}
