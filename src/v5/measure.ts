/** Evidence sizing can negotiate with the parent track. The body and any
 * handwritten overrides never use this floor. All units are physical px. */
export const evidenceFloor=10;
export const rowsAtFloor=(height:number)=>Math.max(0,Math.floor(height/(evidenceFloor*2.08+1))-1);
export function fitEvidence<T extends {requiredWidth:number;requiredHeight:number}>(
  width:number,height:number,preferred:number,at:(px:number)=>T,
) {
 let probe=at(preferred);
 if(probe.requiredWidth<=width&&probe.requiredHeight<=height)return {probe,px:preferred};
 // Exact wrapped heights can jump. Visit a descending, finite type scale.
 for(let px=preferred-1;px>=evidenceFloor;px--){
  probe=at(px);
  if(probe.requiredHeight<=height&&probe.requiredWidth<=width)return {probe,px};
 }
 return {probe,px:evidenceFloor};
}
