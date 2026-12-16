import type {ResolutionTrace} from "../../src/v6/binding/model";
import {permitsLength,pointAxis} from "./unit-scale";
import {represented} from "./domain";

// Values and displayed strings have different jobs. The row reader
// owns the quantity, the renderer only projects its endpoints.
export interface MeasuredPoint {
  start:number;
  end:number;
  label:string;
  unit:string;
  n:number;
}
export function measuredPoints(rows:ResolutionTrace["rows"],labels:string[]):MeasuredPoint[]|undefined {
  if(rows.length!==labels.length||rows.length<2||rows.length>14)return;
  const unit=rows[0].unit?.text??"";
  // Calendar intervals, temperatures and logarithmic measures do not
  // establish a new ratio scale by being spelled alike.
  if(!permitsLength(unit)||rows.some(r=>r.field&&pointAxis(r.field.text,unit)))return;
  const points:MeasuredPoint[]=[];
  for(const [i,row] of rows.entries()){
    if((row.unit?.text??"")!==unit)return;
    const {start,end,text}=row.value;
    const token=text.replace("−","-").replaceAll(",","");
    if(/^[+-]?0\d/u.test(token))return;
    const n=Number(token);
    if(!represented(token,n))return;
    const label=labels[i];
    const prefix=row.unit&&row.unit.end===start;
    if(prefix?label!==unit+text:(!label.startsWith(text)||label.slice(text.length).trim()!==unit))return;
    points.push({start,end,label,unit,n});
  }
  const ns=points.map(m=>m.n);
  const width=Math.max(0,...ns)-Math.min(0,...ns);
  if(!(width>0&&Number.isFinite(width)))return;
  // Reserve the two-pixel origin plus a visible pixel. The measured
  // receipt checks the actual track width and the sign after layout.
  if(ns.some(n=>n!==0&&Math.abs(n)/width<3/1920))return;
  return points;
}
