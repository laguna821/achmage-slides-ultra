/** Trial configuration belongs to a single render. No process-wide switches or saved preferences. */
export type Arm = "A" | "B" | "C" | "D";
export interface Trial { meaning:Arm; layout:Arm }
const shipped:Trial={meaning:"A",layout:"A"};
function arm(settings:object,key:keyof Trial):Arm{
  const value=(settings as {__tri6?:Trial}).__tri6?.[key];
  return value==="A"||value==="B"||value==="C"||value==="D"?value:shipped[key];
}
export const meaningArm=(s:object)=>arm(s,"meaning");
export const layoutArm=(s:object)=>arm(s,"layout");
// Only an explicit historical control is allowed to replay pre-study
// attribution errors. No stored product setting enables this control.
export const controlReading=(s:object)=>(s as {__tri6?:Trial}).__tri6?.meaning==="A";
export const controlLayout=(s:object)=>(s as {__tri6?:Trial}).__tri6?.layout==="A";
