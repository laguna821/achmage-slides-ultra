import type {Group,Block} from "../../src/v2/source";
import type {DiagramSpec} from "../../src/v2/atlas";
import {suggest} from "../../src/v4/evidence";
import {collect} from "../../src/v6/materials/collect";
import {tagPassages} from "../../src/v4/language";
import type {ResolutionTrace} from "../../src/v6/binding/model";
import {arm,fields} from "./contracts";
import {interpret} from "./index";

type Projection={reading:ResolutionTrace;length:number;spec:DiagramSpec&{assigned:true}};
type Owner=Block&{lightReadings?:Projection[]};
function specification(t:ResolutionTrace):Projection["spec"]{
  const first=t.rows[0],join=(values:(string|undefined)[])=>values.filter(Boolean).join(" · ");
  return {family:"bar",assigned:true,measure:join([first.entity?.text,first.field?.text]),
    labels:t.rows.map(r=>join([r.axis!.text,r.condition?.text])),
    values:t.rows.map(({value,unit})=>!unit?value.text:unit.end===value.start?unit.text+value.text:
      value.text+(unit.start===value.end?"":" ")+unit.text)};
}
function locate(groups:Group[],x:number,y:number){
  for(const g of groups){
    const i=g.blocks.findIndex(b=>b.node&&b.node.source.start<=x&&b.node.source.end>=y);
    if(i!==-1)return {g,i};
  }
}
export function register(raw:string,groups:Group[],reading:ResolutionTrace){
  if(reading.status!=="confirmed")return "held";
  if(!["quote","body"].includes(reading.scope)||reading.kind==="data")return "protected";
  const {rows}=reading;
  if(rows.length<2||rows.some(r=>!r.axis||!r.field||fields.some(k=>{
    const x=r[k];return x&&(!x.text||raw.slice(x.start,x.end)!==x.text);
  })))return "unbound";
  const a=locate(groups,rows[0].value.start,rows[0].value.end);
  const z=locate(groups,rows.at(-1)!.value.start,rows.at(-1)!.value.end);
  if(!a||!z||a.g!==z.g||a.i>z.i)return "boundary";
  const run=a.g.blocks.slice(a.i,z.i+1);
  if(run.some(b=>b.media?.length||b.clips?.length||b.kind==="code"||b.semantics?.graph?.callout||b.superseded))return "protected";
  const first:Owner=run[0];
  if(first.kind==="table"&&run.length===1&&reading.scope==="body"&&
    first.head.length===2&&rows.length===first.rows.length&&!rows.some(r=>r.condition||r.entity)){
    first.restricted=false;
    return "native-table";
  }
  if(run.some(b=>b.kind!=="flow"))return "structured-original";
  if(reading.scope==="quote"&&(first.kind!=="flow"||run.length!==1||!first.html.startsWith("<blockquote>")||
     first.html.split("</blockquote>").length!==2))return "quote-boundary";
  if(run.some(b=>b.restricted)&&reading.scope!=="quote")return "protected";
  (first.lightReadings??=[]).push({length:run.length,reading,spec:specification(reading)});
  return "candidate";
}

export async function project(groups:Group[],raw:string,s:object,signal?:AbortSignal){
  const level=arm(s);
  if(level==="base"||level==="D")return;
  const material=await collect(raw,tagPassages,true);
  signal?.throwIfAborted();
  const result=interpret(raw,material,level);
  for(const g of groups)for(const b of g.blocks){
    for(const f of b.semantics?.relations??[])if(f.kind==="comparison")suggest(f,"수치 귀속 검토");
    // Table rendering keeps original cells. Do not silently reuse a different axis.
    if(b.kind==="table")b.restricted=true;
  }
  for(const t of result.traces)register(raw,groups,t);
}
function projectOne(blocks:Block[],index:number,draw:(s:DiagramSpec,index:number)=>string){
  const plans=(blocks[index] as Owner).lightReadings;
  if(!plans?.length||plans.some(p=>p.length!==plans[0].length))return;
  const last=index+plans[0].length-1;
  const html=blocks.slice(index,last+1).map(b=>b.kind==="flow"?b.html:"").join("");
  const graphics=plans.map((p,i)=>{
    const witness=p.reading.rows.map(x=>x.value.start+"-"+x.value.end).join("_");
    return draw(p.spec,i).replace("<figure ",'<figure data-measure="'+witness+'" ');
  });
  if(graphics.some(x=>!x))return;
  const body=plans[0].reading.scope==="quote"?html.replace("</blockquote>",()=>graphics.join("")+"</blockquote>"):
    '<div class="evidence">'+html+'</div>'+graphics.join("");
  return {body,last};
}

export function projected(blocks:Block[],index:number,draw:(s:DiagramSpec,j:number)=>string,pack:boolean,base:number){
  let sequence=0;
  const render=(s:DiagramSpec)=>draw(s,sequence++);
  const first=projectOne(blocks,index,render);
  if(!first)return [];
  if(!pack)return [first];
  const next=first.last+1;
  const second=next<blocks.length?projectOne(blocks,next,render):undefined;
  const card=(v:string,cols:number,i:number)=>'<div class="v4-cell note" style="grid-column:span '+cols+';--unit:'+Math.round(base*(i?1:1.18))+'px">'+v+'</div>';
  const section=(body:string)=>'<article class="v4-source v5-dense v5-brief" data-grammar="measurement-panels" style="--body-size:'+base+'px">'+body+'</article>';
  const solo={body:section(card(first.body,12,0)),last:first.last};
  const pair=second?[{body:section(card(first.body,6,0)+card(second.body,6,1)),last:second.last}]:[];
  return [...pair,solo,first];
}
