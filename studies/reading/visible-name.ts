// Identity for the reader after markup and unit extraction. Kept
// separate from byte-exact source and edit witnesses.
const stripped=(s:string)=>s.replace(/\p{Extended_Pictographic}[\uFE0E\uFE0F]/gu,m=>m.slice(0,-1));
export const legibleName=(s:string)=>!(/\p{Default_Ignorable_Code_Point}/u.test(stripped(s)));
export const visibleName=(s:string)=>stripped(s).normalize("NFKC").toLowerCase().trim().split(/\s+/u).join(" ");
export function distinctNames(labels:string[]){
  return labels.every(t=>legibleName(t)&&visibleName(t))&&new Set(labels.map(visibleName)).size===labels.length;
}
