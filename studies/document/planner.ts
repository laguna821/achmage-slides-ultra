import {preferLedger} from "../reading/sourcegrid";
export interface Edge{
  optics?:readonly import("../reading/surface").Optics[];
  links?:readonly import("../reading/relations").LinkProof[];
  composition?:{kind:string;rule:string;source:"form"|"syntax";grouped:boolean;independent:boolean;option?:"along"|"over"|"under";alongside?:string;
    plain?:boolean;attached?:boolean;marks?:string;
    floor:number;size:number;ceiling:number;ink?:import("../reading/prose/rhythm").Ink;offset:number};

  intent?:import("../reading/slide-intent").SlideIntent;
  verdict?:Pick<import("../reading/slide-verdict").SlideVerdict,"status"|"risk"|"reasons">&{satisfied?:readonly string[]};
  /** Eligible saved figures in this surface, before edit replay. */
  retained?:number;
  breaksObligation?:boolean;
  /** Actual half-open sheet boundaries for a measured (possibly multi-page) interval. */
  pageEnds?:readonly number[];
  sheets?:readonly import("../reading/physical").Sheet[];
  /** Only states with identical carry/owner context are interchangeable. */
  continuation?:string;
  start:number;end:number;cost:number;shape:string;html?:string;benefit?:number;measured?:number;considered?:number;claims?:NonNullable<Edge['figure']>[];figure?:{license?:import('../reading/claim').License;spec:import("../../src/v2/atlas").DiagramSpec;origin:string;metric:string;markup:string;id:string}}
type Path={cost:number;last:string[];via?:Edge;prev?:Path};
function rhythm(history:string[],shape:string){
  if(!shape||shape==="table"||shape==="record-table")return 0;
  // Sequence consistency is desirable for parts of the same record set.
  const repeated=history.at(-1)===shape&&!shape.startsWith("records");
  return repeated?21:history.at(-2)===shape&&history.at(-1)===history.at(-3)?9:0;
}
export function solve(options:Edge[][],prior:string[]):Edge[]{
  const paths=Array.from({length:options.length+1},()=>new Map<string,Path>());
  paths[0].set("",{last:prior.slice(-3),cost:0});
  for(const [i,edges] of options.entries()){
    for(const p of paths[i].values())for(const e of edges){
      if(e.end<=i||e.end>options.length||e.start!==i||!Number.isFinite(e.cost))continue;
      const last=[...p.last,e.shape].slice(-3),key=last.join("/");
      const cost=p.cost+e.cost+rhythm(p.last,e.shape);
      const to=paths[e.end],best=to.get(key);
      if(!best||cost<best.cost)to.set(key,{cost,last,via:e,prev:p});
    }
    paths[i].clear();
  }
  const result:Edge[]=[];
  let head:Path|undefined=[...paths.at(-1)!.values()].sort((a,b)=>a.cost-b.cost)[0];
  while(head?.via){result.push(head.via);head=head.prev}
  return result.reverse();
}
export interface Choice extends Edge{extent?:import('../reading/opportunity').Extent;scope52?:import('../reading/reserve').Window;benefit:number;html:string}
export function plan(options:Choice[][],prior:string[],measure:(html:string,start:number)=>number|undefined,global:boolean,breaks:number[],together:number[]){
  const graph:Edge[][]=[];
  for(const [i,candidates] of options.entries()){
    const available:Edge[]=[];
    const seen=new Set<string>();
    const ordered=candidates.slice(0,64).sort((a,b)=>b.end-a.end||b.benefit-a.benefit||a.cost-b.cost);
    const pool:Choice[]=[];
    // Reserve probes for different page boundaries before measuring cosmetic variants.
    for(const option of ordered){
      const k=option.end+"/"+option.shape;
      if(!seen.has(k)){seen.add(k);pool.push(option)}
    }
    const probes=[...pool,...ordered.filter(e=>!pool.includes(e))].slice(0,8);
    for(const option of probes){
      const fill=measure(option.html,i);if(fill===undefined)continue;
      const orphan=fill<.08&&option.end===i+1&&candidates.some(e=>e.end>option.end);
      const cost=115+option.cost+Math.round(90*Math.max(0,.5-fill))+
        (orphan?120:0)+(together.includes(option.end)?80:0)-
        option.benefit-(breaks.includes(option.end)?12:0);
      available.push({...option,cost,measured:probes.length});
    }
    // Adjacent skips delegate a bounded interval to the native paginator.
    // It is available even for paragraphs larger than the entire viewport.
    available.push({start:i,end:i+1,cost:available.some(e=>e.figure)?153:candidates.length?105:0,shape:""});
    graph.push(preferLedger(available));
  }
  if(global)return solve(graph,prior);
  const result:Edge[]=[];
  for(let i=0;i<graph.length;){
    const best=graph[i].slice().sort((a,b)=>a.cost/(a.end-i)-b.cost/(b.end-i))[0];
    result.push(best);i=best.end;
  }
  return result;
}
