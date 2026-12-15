import MarkdownIt from "markdown-it";
import { add, issue, type Block, type BlockKind, type Owner, type Scope, type Window } from "./model";

interface Line extends Window { next: number }
function lines(raw:string) {
  const out:Line[]=[];
  let start=0;
  for(const m of raw.matchAll(/\r\n|\r|\n/g)){
    out.push({start,end:m.index,value:raw.slice(start,m.index),next:m.index+m[0].length});
    start=m.index+m[0].length;
  }
  if(start<raw.length) out.push({start,end:raw.length,value:raw.slice(start),next:raw.length});
  return out;
}

function trim(raw:string,start:number,end:number):Window {
  const original=raw.slice(start,end);
  const value=original.trim();
  start+=original.length-original.trimStart().length;
  return {start,end:start+value.length,value};
}
function splitCells(raw:string, row:Window) {
  const cells:Window[]=[];
  let start=row.start, slash=false;
  for(let i=start;i<row.end;i++){
    if(raw[i]==="|"&&!slash){
      if(i!==row.start) cells.push(trim(raw,start,i));
      start=i+1;
    }
    slash=raw[i]==="\\"&&!slash;
  }
  if(start<row.end) cells.push(trim(raw,start,row.end));
  return cells;
}

// Inline delimiters are resolved for a whole paragraph. Read the positions
// consumed by Markdown-it, then mask only markup. Outer links can never
// unmask a protected child such as inline code. Source order is a single sweep.
function inlineReader(raw:string) {
  const inline=new MarkdownIt({html:false});
  const rules=inline.inline.ruler.getRules("").slice();
  let active="",mask=new Uint8Array(0);
  const delimiter=new WeakMap<object,number>();
  let mark:(kind:"link"|"inline-code"|"formula"|"emphasis"|"image"|"alt",a:number,z:number)=>void=()=>{};
  inline.inline.ruler.before("text","materials", (state,silent)=>{
    if(silent||state.src!==active)return false;
    const start=state.pos, before=state.tokens.length,c=active[start];
    if(active.startsWith("![[",start)||active.startsWith("[[",start)){
      const end=active.indexOf("]]",start);
      if(end>start&&end+2<=state.posMax){
        const image=c==="!",a=active.indexOf("|",start)+1;
        mark(image?"image":"link",start,end+2);
        if(a>start&&a<end&&!/^\d+(?:x\d+)?$/.test(active.slice(a,end))){
          mask.fill(2,start,a);mask.fill(2,end,end+2);
          if(image)mark("alt",a,end);
        }else mask.fill(2,start,end+2);
        state.pos=end+2;return true;
      }
    }
    if(c==="$"&&!/\s/.test(active[start+1])){
      const close=active.indexOf("$",start+1);
      if(close>start+1&&close<state.posMax&&!/\s/.test(active[close-1])){
        state.pos=close+1;mark("formula",start,state.pos);mask.fill(2,start,state.pos);return true;
      }
    }
    for(const rule of rules){
      if(!rule(state,false))continue;
      const end=state.pos;
      if(c==="*"||c==="_"){
        for(let i=1;i<=end-start;i++){
          const token=state.tokens[state.tokens.length-i];
          if(token)delimiter.set(token,end-i);
        }
      }
      for(let i=before;i<state.tokens.length;i++){
        const type=state.tokens[i].type;
        if(type==="code_inline"){
          mark("inline-code",start,end);mask.fill(2,start,end);break;
        }
        if(type!=="image"&&type!=="link_open")continue;
        const image=type==="image",open=start+Number(image);
        mark(image?"image":"link",start,end);
        const close=active[open]==="["?state.md.helpers.parseLinkLabel(state,open): -1;
        if(close<=open+1){mask.fill(2,start,end);break;}
        mask.fill(2,start,open+1);mask.fill(2,close,end);
        if(image){
          mark("alt",open+1,close);
          // Image descriptions are parsed by Markdown-it in a separate state.
          // Do not pass embedded code or a nested link to the language reader.
          if(/[\u0060[]/u.test(active.slice(open+1,close)))mask.fill(2,open+1,close);
        }
        break;
      }
      return true;
    }
    return false;
  });
  inline.inline.ruler2.before("fragments_join","resolved-markers",state=>{
    if(state.src!==active)return false;
    const opens:number[]=[];
    for(const token of state.tokens){
      const pos=delimiter.get(token);
      if(pos===undefined||!["strong_open","strong_close","em_open","em_close"].includes(token.type))continue;
      const start=token.nesting===1?pos-token.markup.length+1:pos;
      const end=start+token.markup.length;
      for(let i=start;i<end;i++)if(mask[i]===0)mask[i]=1;
      if(token.nesting===1)opens.push(end);
      else{
        const from=opens.pop();
        if(from!==undefined&&from<start)mark("emphasis",from,start);
      }
    }
    return false;
  });
  return (o:Owner,rows:Window[],env:object)=>{
    if(!rows.length)return;
    active=rows.map(x=>x.value).join("\n");
    mask=new Uint8Array(active.length);
    const roots:number[]=[];
    for(const [i,row] of rows.entries()){
      if(i)roots.push(rows[i-1].end);
      for(let j=row.start;j<row.end;j++)roots.push(j);
    }
    mark=(kind,a,z)=>{
      if(z>a&&a>=0&&z<=roots.length)add(raw,o.block,kind,"source",roots[a],roots[z-1]+1);
    };
    inline.parseInline(active,env);
    let pos=0;
    for(const row of rows){
      const stop=pos+row.value.length;
      while(pos<stop){
        if(mask[pos]===2){pos++;continue;}
        const first=pos;
        let value="";
        while(pos<stop&&mask[pos]!==2){value+=mask[pos]===1?" ":active[pos];pos++;}
        if(value.trim())o.windows.push({start:roots[first],end:roots[pos-1]+1,value});
      }
      pos++;
    }
  };
}

export function owners(raw:string): Owner[] {
  const ls=lines(raw),out:Owner[]=[],md=new MarkdownIt({html:false}),env={};
  const scan=inlineReader(raw);
  const stack:{name:string;start:number;scope?:Scope}[]=[];
  let cursor=0;
  function create(kind:BlockKind,i:number,j:number,language?:string) {
    const scope=stack.some(x=>x.scope==="callout")?"callout":stack.some(x=>x.scope==="quote")?"quote":
      stack.some(x=>x.scope==="task")?"task":"body";
    const block:Block={kind,scope,language,line:i+1,last:j,start:ls[i].start,end:ls[j-1].next,
      path:stack.map(x=>x.name+"@"+(x.start+1)),atoms:[],issues:[],candidates:[]};
    const o:Owner={block,windows:[],rows:[],groups:[],counted:new Map()};
    out.push(o);cursor=j;
    return o;
  }
  function gap(until:number){
    while(cursor<until){
      // Empty quoted rows are separators. A gap with real content remains
      // explicitly unsupported and is never discarded as formatting.
      const blank=!strip(ls[cursor]).value.trim();
      let j=cursor+1;
      while(j<until&&blank===!strip(ls[j]).value.trim())j++;
      const o=create(blank?"space":"syntax",cursor,j);
      if(!blank)issue(o.block,"unsupported");
    }
  }
  // Parse without the optional BOM, retaining it in the first owner.
  if(ls[0]?.value.startsWith("\uFEFF"))ls[0].value=" "+ls[0].value.slice(1);
  let offset=0;
  if(ls[0]?.value.trim()==="---"){
    const end=ls.findIndex((l,i)=>i>0&&/^(---|\.\.\.)\s*$/.test(l.value));
    if(end>0&&ls.slice(1,end).some(l=>/^[\w가-힣-]+\s*:/.test(l.value))){offset=end+1;create("metadata",0,offset);}
  }
  function strip(line:Line) {
    let value=line.value;
    for(const ctx of stack) {
      if(ctx.scope==="quote"||ctx.scope==="callout")value=value.replace(/^\s*>[ \t]?/,"");
      if(ctx.name==="list_item"&&ls[ctx.start]===line)value=value.replace(/^\s*(?:[-*+]|\d+[.)])\s+/,"");
    }
    return {start:line.end-value.length,end:line.end,value};
  }
  const tokens=md.parse(raw.slice(ls[offset]?.start??raw.length).replace(/^\uFEFF/,""),env);
  for(const t of tokens){
    if(t.nesting===-1){stack.pop();continue;}
    const i=(t.map?.[0]??0)+offset,j=Math.min(ls.length,(t.map?.[1]??0)+offset);
    if(t.nesting===1){
      const name=t.type.slice(0,-5);
      let scope:Scope|undefined;
      if(t.type==="blockquote_open")
        scope=/^\s*>\s*\[![^\]\r\n]+\]/u.test(strip(ls[i]).value)?"callout":"quote";
      if(t.type==="list_item_open"&&/^\s*(?:[-+*]|\d+[.)])\s+\[[^\]]\]/u.test(strip(ls[i]).value))scope="task";
      stack.push({name,start:i,scope});
    }
    if(!t.map||i<cursor||i>=j||!["table_open","inline","fence","code_block","hr"].includes(t.type))continue;
    gap(i);
    if(t.type==="hr"){create("syntax",i,j);continue;}
    if(t.type==="fence"||t.type==="code_block"){
      const lang=t.info.trim().split(/\s+/)[0].toLowerCase();
      const kind=["mermaid","pele"].includes(lang)?"diagram":["csv","json","tsv"].includes(lang)?"data":"code";
      const o=create(kind,i,j,lang);
      const fence=t.type==="fence";
      const last=strip(ls[j-1]).value.trim();
      const closed=!fence||(j>i+1&&last.length>=t.markup.length&&[...last].every(c=>c===t.markup[0]));
      if(!closed)issue(o.block,"incomplete");
      o.rows=ls.slice(i+Number(fence),j-Number(fence&&closed)).map(strip);
      if(kind==="diagram")add(raw,o.block,"diagram","source",o.block.start,o.block.end);
      continue;
    }
    if(t.type==="table_open"){
      const o=create("table",i,j);
      for(let k=i;k<j;k++){
        if(k===i+1)continue;
        const row=strip(ls[k]);
        const cells=splitCells(raw,trim(raw,row.start,row.end));
        cells.forEach((cell,column)=>{
          if(!cell.value)return;
          add(raw,o.block,k===i?"header":"cell","source",cell.start,cell.end,{column,row:k===i?0:k-i-1});
          scan(o,[cell],env);
        });
        o.rows.push(row);
      }
      continue;
    }
    const kind=stack.some(x=>x.name==="heading")?"heading":stack.some(x=>x.name==="list_item")?"list":"paragraph";
    const o=create(kind,i,j);
    const parts=t.content.split("\n"),segments:Window[]=[];
    for(const [k,part] of parts.entries()){
      const line=ls[i+k];
      if(!line||i+k>=j||!part.trim())continue;
      const value=part.trim();
      const prefix=strip(line);
      const skip=kind==="heading"?prefix.value.match(/^\s*#{1,6}\s+/)?.[0].length??0:0;
      const at=line.value.indexOf(value,prefix.start-line.start+skip);
      if(at<0){issue(o.block,"projection");continue;}
      let a=line.start+at;
      const end=a+value.length;
      const marker=/^(?:\[![^\]\n]+\][+-]?|\[[^\]]\](?=\s))\s*/u.exec(value);
      if(marker&&k===0&&(o.block.scope==="callout"||o.block.scope==="task")){
        add(raw,o.block,o.block.scope==="task"?"marker":"callout","source",a,a+marker[0].trimEnd().length);
        a+=marker[0].length;
      }
      if(a>=end)continue;
      if(kind==="heading"||kind==="list")add(raw,o.block,kind==="heading"?"title":"item","source",a,end);
      segments.push({start:a,end,value:raw.slice(a,end)});
    }
    scan(o,segments,env);
    if(kind==="paragraph"&&o.block.atoms.some(a=>a.kind==="image")){
      o.block.kind="image";
      if(!o.windows.length)issue(o.block,"image-only");
    }
    if(t.content.trim().startsWith("$$")){
      o.block.kind="math";
      o.windows=[];
      issue(o.block,"protected");
    }
  }
  gap(ls.length);
  return out;
}
