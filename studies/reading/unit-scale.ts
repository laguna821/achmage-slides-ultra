import {numeric} from "../../src/v3/profile";
import {scaledAmount} from "../../src/v5/semantic";
import {literalUnit} from "../event/units";

// Treat the existing parsers as spelling authorities only. Never use their
// parsed numbers in place of source values. A dimensional label is not in
// itself permission to compare distances from zero.
export function registeredUnit(unit:string){
 if(!unit||unit.trim()!==unit)return false;
 const probe="1 "+unit;
 const scaled=scaledAmount(probe);
 return numeric(probe)?.unit===unit||!!(scaled&&scaled[1]==="1"&&scaled[2]===unit.replace(/\s+/gu,""));
}
// The stable chart reader already authorizes these scales. Relocate
// the unmodified reader so the data and the layout use a single grammar.
export const legacyPair=/^([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%|원|개|명|건|회|초|분|시간|억|만원|백만원|억원|톤|kg|km|ms|px|GB|MB|점|배|달러)?$/;

// Only calibrated physical quantities and unambiguous counts add new
// lengths. Other recognized tokens retain their printed labels.
const ratios=new Set("µg μg mg g kg t ml mL l L min s h ms µs μs Hz hz kHz MHz GHz kW W MW kWh mWh N Pa kPa MPa bar V mV A mA J MJ lux ppm rpm bpm m mm cm km nm ft m² cm² km² ha m³ ㎥ ₩ $ £ € 마리 가구 자루 개소 리터 상자 벌 포기 석 persons people seconds minutes hours days tons tonnes liters litres pounds percent".split(" "));
// Point coordinates have no natural zero. Only durations support
// proportional length. Classify the field before applying the unit.
// A qualified time heading is ambiguous in the absence of duration
// evidence. In that case show the original pair rather than an axis.
const pointHeads=new Set("시각 시점 일시 시각대 날짜 시기 clock timestamp date instant".split(" "));
const qualifiedCoordinates=new Set(["time","hour","minute","second"]);
const durationHeads=new Set(["elapsed","duration","total","accumulated"]);
const clockUnits=new Set(["시","시간","분","초","h","min","s","hours","minutes","seconds"]);
export function pointAxis(name:string,unit:string){
  // Calendar units may also be bare counts, but a modifier that
  // mentions time cannot change the dimension of mass, money or latency.
  if(unit&&!clockUnits.has(unit))return false;
  const text=name.normalize("NFKC").toLowerCase().trim();
  const words=text.split(/[\s_–-]+/u);
  if(words.some(k=>pointHeads.has(k)))return true;
  if(Array.from(pointHeads).some(k=>(k.codePointAt(0)??0)>127&&text.endsWith(k)))return true;
  return words.length>1&&words.some(k=>qualifiedCoordinates.has(k))&&!words.some(k=>durationHeads.has(k));
}
export function permitsLength(unit:string){
  if(!unit)return true;
  const parts=unit.split("/");
  return parts.length<=3&&parts.every(p=>{
    const key=p.normalize("NFKC");
    if(!p||key.includes("°")||key==="dB")return false;
    const old="1 "+p;
    return !!(legacyPair.test(old)||scaledAmount(old)?.[1]==="1"&&registeredUnit(p))||
      (registeredUnit(p)||literalUnit(p))&&ratios.has(p);
  });
}
