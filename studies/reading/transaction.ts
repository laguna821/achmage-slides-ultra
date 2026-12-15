import type {License} from "./claim";

type Evidence={markup:string;license?:License};

// A page is an ordered set of occurrence IDs. A source occurrence may own
// one graphic, even when the same measurement occurs elsewhere verbatim.
// A mismatch rejects the whole composition, including all staged edits.
export function bundle<T extends Evidence>(pieces:T[],html:string,max:number):T[]|undefined {
 if(pieces.length>max)return;
 let cursor=0;
 const ids=new Set<string>();
 for(const p of pieces){
   const k=p.license?.sourceOccurrenceId;
   if(!k||!p.license?.ok||p.license.scope!=="body"||ids.has(k)||!p.markup)return;
   const begin=html.indexOf(p.markup);
   if(begin<cursor||html.lastIndexOf(p.markup)!==begin)return;
   cursor=begin+p.markup.length;
   ids.add(k);
 }
 return pieces;
}
// All positions are resolved against the original markup. Inserted markup
// cannot itself become a match for a subsequent source occurrence.
export function transform(html:string,replacements:[string,string][]){
 let cursor=0,output="";
 for(const [before,after] of replacements){
   const start=html.indexOf(before);
   if(!before||start<cursor||html.lastIndexOf(before)!==start)return;
   output+=html.slice(cursor,start)+after;
   cursor=start+before.length;
 }
 return output+html.slice(cursor);
}
type Content={text:string;labels:string[];values:string[]};
type Width=(text:string,weight:number)=>number;
export function dimensions(src:Content,em:Width=(text)=>Array.from(text).length){
 // Units are ems. Estimate the demand of the source independently from
 // the label/value columns plus the middle comparison track of each bar.
 const phrase=Math.max(1,em(src.text,450));
 const rows=src.labels.map((label,i)=>em(label,510)+em(src.values[i]??"",710)+12);
 const ledger=rows.reduce((x,y)=>x+y,0);
 const merit=Math.sqrt(phrase)/(Math.sqrt(phrase)+Math.sqrt(Math.max(1,ledger)));
 const left=Math.max(32,Math.min(68,Math.round(100*merit)));
 const scale=Math.min(2.5,Math.max(1,Math.sqrt(390/(phrase+ledger+32))));
 return {left,scale};
}
export const readingStyle=`
.sheet .doc-board.s52-axis{grid-template-columns:minmax(0,var(--claim-left)) minmax(0,var(--claim-right));align-items:stretch}
.sheet .s52-axis .doc-cell:first-child{border-top:0;border-inline-start:.14em solid var(--accent);font-weight:650;line-height:1.26;letter-spacing:-.022em;padding:1.15em .95em}
.sheet .s52-axis .doc-cell:last-child{justify-content:center;padding:1.2em 1em}
.sheet .s52-axis .doc-cell figure{width:100%;font-size:1em}
.sheet .s52-axis .chart figcaption{font-weight:720;font-size:1.04em;line-height:1.2;margin-bottom:.65em}
.sheet .s52-axis .chart .bar{font-size:max(16px,.8em);padding-block:.3em;line-height:1.26}
.sheet .s52-axis .chart .bar strong{font-variant-numeric:tabular-nums}
.sheet .s52-axis .chart .track{height:clamp(10px,.38em,20px)}
.sheet .s52-ledger .s51-evidence{display:flex;flex-direction:column;gap:.55em}
.sheet .s52-ledger .s51-evidence>p{font-weight:540}
.sheet .s52-ledger .s51-evidence figure{padding:0;margin:.25em 0}
.sheet .s52-ledger .s51-evidence figcaption{font-size:1.06em;font-weight:720;line-height:1.22;margin-bottom:.42em}
@media(max-width:780px){body.reading .sheet .doc-board.s52-axis,body.reading .sheet .s51.s52-ledger{grid-template-columns:minmax(0,1fr);font-size:var(--base,20px)}}
`;
