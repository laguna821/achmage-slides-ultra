import type {Page} from "../../src/v2/layout";
import type {Block,Group} from "../../src/v2/source";
type Observation={pages:number;source:string;ids:string;marks:string[];shapes:string[];slack:number;unsafe?:boolean};
type State={cost:number;shape:string;lane:number;prev?:State};
type RecordBlock=Block&{lightReadings?:unknown[]};
// Use a complete table only. A split or oversized original is delegated
// intact to the native repeated-header paginator.
export function tableBody(b:Block,index:number){
  if(b.kind!=="table")return "";
  const head=b.head.map(h=>"<th>"+h+"</th>").join("");
  const rows=b.rows.map((r,i)=>'<tr data-row="measurement-'+index+"-"+i+'">'+
    r.map(x=>"<td>"+x+"</td>").join("")+"</tr>").join("");
  return "<table><thead><tr>"+head+"</tr></thead><tbody>"+rows+"</tbody></table>";
}

// Use the signed atom itself rather than parsing a value/unit display label.
// Positions are drawing coordinates; no derived numbers enter the slide text.
export function magnitude(atoms:string[]){
  if(atoms.length<2||atoms.length>14)return;
  const values=atoms.map(s=>{
    if(!/^[+−-]?(?:[0-9]+|[0-9]{1,3}(?:,[0-9]{3})+)(?:\.[0-9]+)?$/u.test(s))return NaN;
    return Number(s.replace("−","-").replaceAll(",",""));
  });
  const lo=Math.min(0,...values),hi=Math.max(0,...values);
  if(!Number.isFinite(hi-lo)||hi===lo)return;
  const x=(v:number)=>(v-lo)/(hi-lo)*100;
  return values.map(v=>({left:Math.min(x(v),x(0)),width:Math.abs(x(v)-x(0)),zero:x(0)}));
}

export function groundedGraphic(original:string,t:import("../../src/v6/binding/model").ResolutionTrace,
  spec:{labels:string[];measure?:string;values?:string[]},escape:(s:string)=>string){
  // A second text-only copy of a table earns no graphic credit.
  if(t.kind!=="table"||original.includes('class="chart"'))return original;
  if(!spec.measure||!spec.values||!t.rows.every(r=>r.field&&r.axis))return "";
  const ranges=magnitude(t.rows.map(r=>r.value.text));
  if(!ranges||ranges.length!==spec.labels.length||new Set(spec.labels).size!==ranges.length)return "";
  const title=escape(spec.measure);
  return '<figure class="chart" aria-label="'+title+'"><figcaption>'+title+'</figcaption>'+
    ranges.map(({left,width,zero},i)=>'<div class="bar" tabindex="0"><span>'+escape(spec.labels[i])+
      '</span><span class="track"><i style="left:'+left+'%;width:'+width+'%"></i><b style="left:'+zero+
      '%"></b></span><strong>'+escape(spec.values![i])+'</strong></div>').join("")+'</figure>';
}

type Reading=import("../../src/v6/binding/model").ResolutionTrace;
type Fact=import("../../src/v4/evidence").RelationEvidence&{assignedReading?:Reading};
// Keep one signed source receipt per narrative comparison. Tables retain
// their own cell graph, not a second assertion about a prose sentence.
export function acknowledge(b:Block,t:Reading,spec:{labels:string[];values?:string[];measure?:string},length:number){
  if(!b.node||t.kind==="table"||t.status!=="confirmed"||!spec.values)return;
  const offset=b.node.source.start;
  const sem=b.semantics??(b.semantics={relations:[],spans:[]});
  const refs=t.rows.flatMap(r=>r.candidates.map(c=>c.ref)),conditions=t.rows.flatMap(r=>r.condition?[r.condition]:[]);
  const receipt:Fact={kind:"comparison",status:"confirmed",rule:"measurement ownership",assignedReading:t,
    start:Math.max(0,t.start-offset),end:t.end-offset,through:length>1?length-1:undefined,
    labels:spec.labels,observations:spec.values,measure:spec.measure,conditions:conditions.map(c=>c.text),
    support:refs.filter(r=>r.start>=offset).map(r=>({start:r.start-offset,end:r.end-offset})),
    proof:{span:{start:t.start,end:t.end},labels:t.rows.map(r=>r.axis!),values:t.rows.map(r=>r.value),
      field:t.rows[0].field,subject:t.rows[0].entity,conditions}};
  sem.relations.push(receipt);
}
// Separate the renderer's input from the source snapshot. The assigned
// observation already has a dedicated renderer. Do not also bill it to the
// legacy paragraph visualizer (especially on source-only alternatives).
function ownRendering(groups:Group[]){
  for(const group of groups)for(const b of group.blocks){
    if(!b.semantics||!("lightReadings" in b))continue;
    b.semantics={...b.semantics,relations:b.semantics.relations.filter((f:Fact)=>!f.assignedReading)};
  }
}

type Variant="source"|"projection"|"joint";

function feasible(a:Observation,b:Observation){
  return !b.unsafe&&b.pages>0&&b.pages<=a.pages&&a.source===b.source&&a.ids===b.ids&&
    b.marks.length>0&&new Set(b.marks).size===b.marks.length;
}
// Every arc is a measured section, never an estimate of a single card.
// Cost is integral. Equal costs retain the first preceding path.
export function choose(tracks:Observation[][]){
  let states:State[]=[{cost:0,shape:"",lane:-1}];
  for(let i=0;i<tracks[0].length;i++){
    const next:State[]=[];
    for(const [lane,track] of tracks.entries()){
      const row=track[i];
      if(lane&&!feasible(tracks[0][i],row))continue;
      const local=row.pages*1024+row.slack-96*row.marks.length;
      let best:State|undefined;
      for(const prev of states){
        const cost=local+prev.cost+(prev.shape&&prev.shape===row.shapes[0]?12:0);
        if(!best||best.cost>cost)best={cost,shape:row.shapes.at(-1)??"",lane,prev};
      }
      next.push(best!);
    }
    states=next;
  }
  let last:State|undefined=states.reduce((a,b)=>b.cost<a.cost?b:a);
  const picks:number[]=[];
  while(last?.prev){picks.push(last.lane);last=last.prev}
  return picks.reverse();
}
function summarize(groups:Group[],pages:Page[],host:Document){
  const rows=groups.map(()=>({unsafe:false,pages:0,source:"",marks:[] as string[],shapes:[] as string[],slack:0,refs:[] as string[]}));
  const holder=host.createElement("template");
  for(const page of pages){
    const row=rows[page.group];row.pages++;
    // Template content is inert. Never attach media or execute note content.
    holder.innerHTML=page.html;
    const body=holder.content.querySelector(".area");
    if(!body)throw Error("Missing presentation area");
    body.querySelectorAll("figure[data-measure]").forEach(figure=>row.marks.push(figure.getAttribute("data-measure")!));
    body.querySelectorAll("figure,svg").forEach(x=>x.remove());
    row.source+=(body.textContent??"").normalize("NFC").replaceAll(/\s/gu,"");
    for(const key of page.plan?.sourceIds??[])if(row.refs.at(-1)!==key)row.refs.push(key);
    const d=page.plan?.decision;
    if(d&&d.height>d.capacity+1)row.unsafe=true;
    if(page.surfaceFailed)row.unsafe=true;
    if(d&&d.capacity>0)row.slack+=Math.round(32*Math.max(0,1-d.height/d.capacity)**2);
    row.shapes.push(d?.grammar??page.kind);
  }
  return rows.map(({refs,...v})=>({...v,ids:JSON.stringify(refs)}));
}
function reduce(g:Group,limit:number){
  let count=0;
  for(const block of g.blocks as RecordBlock[]){
    if(!block.lightReadings)continue;
    // An observation span is indivisible. A budget may drop whole visuals only.
    if(count+block.lightReadings.length>limit)delete block.lightReadings;
    else count+=block.lightReadings.length;
  }
}
export async function composeSections(groups:Group[],host:Document,settings:object,measure:(groups:Group[])=>Promise<Page[]>){
  ownRendering(groups);
  const variant=(settings as {__variant48?:Variant}).__variant48??"joint";
  if(variant==="projection")return;
  const sizes=groups.map(g=>g.blocks.reduce((n,b)=>n+((b as RecordBlock).lightReadings?.length??0),0));
  if(!sizes.some(Boolean))return;
  if(variant==="source"){groups.forEach(g=>reduce(g,0));return}
  const tracks:Observation[][]=[],limits=[0,Infinity];
  if(sizes.some(n=>n>1))limits.push(1);
  for(const limit of limits){
    const copy=structuredClone(groups);
    copy.forEach(g=>reduce(g,limit));
    const pages=await measure(copy);
    tracks.push(summarize(copy,pages,host));
  }
  const picks=choose(tracks);
  // Joins can change pagination, ID ownership or the available space.
  // Rehearse the combined route and fail back to source as a whole.
  const selected=structuredClone(groups);
  selected.forEach((g,i)=>reduce(g,limits[picks[i]]));
  const mixed=new Set(picks).size>1;
  const actual=mixed?summarize(selected,await measure(selected),host):tracks[picks[0]];
  const verified=actual.every((row,i)=>{
    const plan=tracks[picks[i]][i];
    return (!picks[i]||feasible(tracks[0][i],row))&&row.source===plan.source&&
      row.ids===plan.ids&&row.pages===plan.pages&&JSON.stringify(row.marks)===JSON.stringify(plan.marks);
  });
  groups.forEach((g,i)=>reduce(g,verified?limits[picks[i]]:0));
}
