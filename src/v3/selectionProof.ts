import type { DataProfile } from "./profile";
import type { Decision } from "./selection";

// This temporary witness only exists during layout. Page diagnostics contain codes and counts.
export type FacetWitness={id:string;profile:DataProfile;facts?:import("./decision").Facts;pair?:{row:number}};
export type SelectionTrace={
  block:number; structure:string; evidence:string; question:string; choices:string[];
  exclusions:string[]; layout:"pending"|"source"|"paired"|"separate"; verified:"pending"|"source"|"marks"|"existing";
  recipe?:string;
  recipeCheck?:Decision["recipeCheck"];
  focus?:{mode:string;count:number};
  checks?:Decision["checks"]; advice?:string[];
  grounds?:string[]; continuations?:string[];
  path?:import("../../studies/reading/intent").ReadingReceipt;
};
export function traceOf(block:number,kind:string,d:Decision|undefined,verified:number,custom:boolean):SelectionTrace {
  return {block,structure:kind,checks:d?.checks,advice:d?.advice,evidence:custom?"user":verified?"licensed":d?"profile":"unresolved",
    question:d?.question??(verified?"comparison":"preserve"),choices:d?.ordered.map(c=>c.facets?"small-multiples":c.kind)??[],
    exclusions:d?.rejected.map(x=>x.kind+"/"+x.reason)??[],recipeCheck:d?.recipeCheck,
    focus:d?.focus?{mode:d.focus.mode,count:d.focus.mode==="neutral"?0:d.focus.labels.length}:undefined,layout:"pending",verified:"pending"};
}
export function facetReceipt(area:HTMLElement,proofs:ReadonlyMap<string,FacetWitness>){
  const seen=new Set<string>();
  for (const figure of Array.from(area.querySelectorAll<HTMLElement>('figure[data-variant="small-multiples"]'))){
    const key=figure.dataset.figure;
    if(!key||seen.has(key))return false;
    seen.add(key);
    const proof=proofs.get(key);
    if(!proof)return false;
    const {profile:p,id}=proof,o=p.observations,v=p.cols.value;
    if(!o||v==null||p.cols.time==null)return false;
    const values=p.numbers[v],lo=Math.min(...values),hi=Math.max(...values);
    const panels=Array.from(figure.querySelectorAll<SVGGElement>("[data-series-panel]"));
    if(panels.length!==o.series.length)return false;
    const rows=new Set<number>();
    for(const [j,panel] of panels.entries()){
      if(panel.dataset.domain!==lo+","+hi||panel.dataset.seriesPanel!==String(j))return false;
      const labels=Array.from(panel.querySelectorAll("text"),t=>t.textContent);
      if(labels[0]!==o.series[j][0]||labels[1]!==String(hi)||labels[2]!==String(lo)||
          labels[3]!==o.times[0]||labels[4]!==o.times[o.times.length-1])return false;
      const marks=Array.from(panel.querySelectorAll<SVGGElement>("[data-vm]"));
      if(marks.length!==o.times.length)return false;
      for(const [t,mark] of marks.entries()){
        const i=o.per[t][j],cell=p.rows[i][v],unit=p.unit[v]??"";
        const title=[o.series[j][0],p.rows[i][p.cols.time],cell+(cell.endsWith(unit)?"":unit)].join(" · ");
        if(rows.has(i)||mark.dataset.vr!==id+"-"+i||mark.dataset.vi!==String(i)||
           mark.dataset.vc!==String(v)||mark.dataset.vl!==title||mark.getAttribute("aria-label")!==title)return false;
        rows.add(i);
        const dot=mark.querySelector("circle");
        if(!dot||dot.getAttribute("cx")!==mark.dataset.vx||dot.getAttribute("cy")!==mark.dataset.vy)return false;
        const cellH=420/Math.ceil(o.series.length/2),top=Math.floor(j/2)*cellH+38,bottom=top+cellH-68;
        const x=j%2*400+84+296*o.offsets[t],y=bottom-(values[i]-lo)/(hi-lo)*(bottom-top);
        if(!Number.isFinite(Number(mark.dataset.vx))||!Number.isFinite(Number(mark.dataset.vy))||
           Math.abs(Number(mark.dataset.vx)-x)>.006||Math.abs(Number(mark.dataset.vy)-y)>.006)return false;
      }
    }
    if(rows.size!==p.rows.length)return false;
  }
  return true;
}
