import {measurementSession} from "../../src/v4/measurement";
import {plain} from "../../src/v2/source";
import type {Choice} from "../document/planner";
import {dimensions} from "./transaction";

// Measure each original and its proof using the selected typeface. Sizing is
// a proposal, not a fit verdict. The existing 8 DOM trials remain authoritative.
export function pace(map:Choice[][],font:string,base:number,automatic:boolean){
 const session=measurementSession(font);
 const advance=(s:string,w:number)=>session.shape(s,base,w,false,0).natural/base;
 for(const line of map){
  const seen=new Set<string>();
  const options:Choice[]=[];
  for(const x of line){
   const fig=x.figure,proof=fig?.license;
   if(!fig||!proof||proof.scope!=="body"||x.shape!=="observations")continue;
   const signature=[x.start,x.end,proof.representationId].join("/");
   if(seen.has(signature))continue;
   seen.add(signature);
   const text=plain(x.html.replace(fig.markup,""));
   const m=dimensions({text,labels:proof.labels,values:proof.values},advance);
   const sizes=automatic?[m.scale,Math.sqrt(m.scale),1]:[1];
   for(const size of new Set(sizes.map(k=>Math.round(k*base)))){
     const i=x.html.indexOf("--doc-size:"),end=x.html.indexOf(";",i);
     if(i<0||end===-1||!x.html.includes(fig.markup))continue;
     const html=(x.html.slice(0,i)+"--claim-left:"+m.left+"fr;--claim-right:"+(100-m.left)+"fr;--doc-size:"+size+"px"+x.html.slice(end))
      .replace('class="doc-board observations"','class="doc-board s52-axis"')
      .replace('data-grammar="observations"','data-grammar="s52-axis"');
     options.push({...x,html,shape:"s52-axis",cost:Math.round((base*m.scale-size)*.28),benefit:x.benefit+10});
   }
  }
  line.push(...options);
 }
 return map;
}