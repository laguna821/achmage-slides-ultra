import {tagPassages,type Lexeme} from "../../src/v4/language";
import {plain,escape} from "../../src/v2/source";
import {indexSections,hasRepeatedTable,enabled,type Indexed} from "./ownership";
import type {AchmageSettings} from "../../src/settings";
export type Cue={start:number;end:number;kind:string};
type Word=Lexeme&{entity?:string;entityId?:number};
let labels:Set<string>|undefined;
function units(){
  if(labels)return labels;
  const set=new Set<string>();
  const intl=Intl as unknown as {supportedValuesOf?:(k:string)=>string[]};
  // Discover display spellings from the local CLDR data. Do not convert or
  // invent units. An absent unit database only drops a line-breaking hint.
  for(const id of intl.supportedValuesOf?.("unit")??[]){
    for(const locale of ["ko","en"])try{
      const value=new Intl.NumberFormat(locale,{style:"unit",unit:id,unitDisplay:"short"})
        .formatToParts(3).find(x=>x.type==="unit")?.value;
      if(value)set.add(value);
    }catch{ /* Optional unit. */ }
  }
  labels=set;return set;
}
export function quantities(text:string,words:Word[]){
  const out:Cue[]=[];
  for(let i=0;i<words.length;i++){
    const w=words[i];
    if(w.start<0||w.end<=w.start||w.end>text.length||w.text!==text.slice(w.start,w.end))continue;
    const entity=w.entity&&["MONEY","DATE","TIME","PERCENT","DURATION","QUANTITY"].includes(w.entity);
    let j=i;
    if(entity&&w.entityId!==undefined){
      while(j+1<words.length&&words[j+1].entityId===w.entityId&&words[j+1].entity===w.entity&&words[j+1].language===w.language)j++;
    }else if(["SN","NUM"].includes(w.tag)){
      const n=words[j+1];
      if(n&&n.start>=w.end&&n.start<=w.end+2&&!text.slice(w.end,n.start).trim()&&
        (n.tag==="NNB"||units().has(n.text)||n.text==="%"))j++;
    }
    const z=words[j];
    if(j>i&&z.end-w.start<=32&&z.end<=text.length&&z.end>w.end&&w.start>=(out.at(-1)?.end??0)&&
       words.slice(i,j+1).every((x,k)=>text.slice(x.start,x.end)===x.text&&x.end>x.start&&(!k||
         words[i+k-1].end<=x.start&&!text.slice(words[i+k-1].end,x.start).trim()))){
      out.push({start:w.start,end:z.end,kind:entity?w.entity!:"UNIT"});i=j;
    }
  }
  return out;
}
export async function attachSections(groups:Indexed[],s:AchmageSettings,signal?:AbortSignal){
  if(!enabled(s)){for(const g of groups)delete g.sectionIndex;return}
  const queue:{group:Indexed;i:number;text:string}[]=[];
  for(const g of groups){
    delete g.sectionIndex;
    if(!g.structure50||hasRepeatedTable(g))continue;
    g.sectionIndex=indexSections(g,g.structure50);
    if((s as {__cues51?:boolean}).__cues51===false)continue;
    for(const [i,b] of g.blocks.entries()){
      if(b.kind!=="flow"||b.restricted||b.superseded||b.clips?.length||b.media?.length||!b.html.startsWith("<p>"))continue;
      const text=plain(b.html);
      if(text.length>1400||!/[0-9]/u.test(text)||"<p>"+escape(text)+"</p>"!==b.html)continue;
      queue.push({group:g,i,text});
    }
  }
  for(let off=0;off<queue.length;off+=64){
    signal?.throwIfAborted();
    const batch=queue.slice(off,off+64);
    try{
      const tags=await (tagPassages as (...a:[string[],AbortSignal|undefined,boolean])=>Promise<Lexeme[][]>)(batch.map(m=>m.text),signal,true);
      for(const [j,o] of batch.entries()){
        const cues=quantities(o.text,tags[j]);
        if(cues.length)o.group.sectionIndex!.cues[o.i]=cues;
      }
    }catch{
      signal?.throwIfAborted();
      for(const g of groups)if(g.sectionIndex){g.sectionIndex.cues={};g.sectionIndex.unavailable=true}
      return;
    }
  }
}
export function protectedFlow(html:string,cues?:Cue[]){
  if(!cues?.length)return html;
  const t=plain(html);
  if(html!=="<p>"+escape(t)+"</p>")return html;
  let output="<p>",cursor=0;
  for(const cue of cues){
    output+=escape(t.slice(cursor,cue.start))+'<span class="s51-quantity" data-quantity="'+cue.kind+'">'+escape(t.slice(cue.start,cue.end))+'</span>';
    cursor=cue.end;
  }
  return output+escape(t.slice(cursor))+"</p>";
}
