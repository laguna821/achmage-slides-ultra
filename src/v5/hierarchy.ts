import type {DiagramSpec} from "../v2/atlas";
import {plain} from "../v2/source";
import {focalRole} from "../v4/typography";
import {protectedScope} from "../v4/evidence";

export interface Hierarchy {focus:number;role:string;weights:number[];mass:number}
export function hierarchy(parts:string[],figure:DiagramSpec,width:(p:string)=>number,marked:number):Hierarchy {
 const rows=parts.map((p,i)=>{
  const text=plain(p), role=focalRole(text), mass=width(p);
  const protectedText=!!protectedScope(text);
  const bound=figure.labels.length>=2&&figure.labels.every(s=>text.includes(s))&&
   (!figure.values?.length||figure.values.every(s=>text.includes(s)));
  // No synthesized takeaway. An authored conclusion outranks a value.
  // Modality belongs to the whole statement, never just the highlighted word.
  const weight=protectedText?0:role==="conclusion"?5:bound?4:i===marked?3:
   /<strong[ >]/.test(p)?2:role?1:0;
  return {weight,role:bound?"comparison":role??"statement",mass};
 });
 const weights=rows.map(r=>r.weight),best=Math.max(0,...weights);
 const focus=best&&weights.indexOf(best)===weights.lastIndexOf(best)?weights.indexOf(best):-1;
 return {focus,weights,role:rows[focus]?.role??"context",mass:rows[focus]?.mass??0};
}

// Larger type is a proposal, never a final decision. The physical grid must
// still verify the complete copy, including every qualification.
export function displaySize(h:Hierarchy|undefined,base:number,body:number,width:number) {
 if(!h||h.focus<0||h.mass<=0||body<base)return 0;
 const available=Math.max(1,width-2.6*body)/h.weights.length;
 const stretch=h.weights.length>1?1.7:3.35;
 const lines=h.weights.length>1?3:4;
 const px=Math.floor(Math.min(112,body*stretch,base*available*lines/h.mass));
 return px>=body*1.48?px:0;
}
