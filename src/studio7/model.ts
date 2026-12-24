import MarkdownIt from "markdown-it";
import { chartNames, type ChartKind, type Role } from "../v3/profile";

export const uid = () => "u" + Array.from(crypto.getRandomValues(new Uint32Array(3)), n => n.toString(36)).join("-");
export type Kind = "text"|"list"|"table"|"chart"|"graph"|"mermaid"|"image"|"shape"|"media";
export const kinds:Kind[]=["text","list","table","chart","graph","mermaid","image","shape","media"];
export type Box = {x:number;y:number;w:number;h:number};
export type Look = {color:string;fill:string;size:number;bold:boolean;align:"left"|"center"|"right";motion:"auto"|"none"|"fade"|"rise"|"reveal";delay:number;duration:number;rotation:number};
export type Item = Box & Look & import("./advanced").Extras & {
  id:string; kind:Kind; role:"title"|"body"|"source"; text:string; variant:string; locked:boolean; hidden:boolean;
  rows:string[][]; rowIds:string[]; roles?:Role[]; whole?:boolean; focus?:string; chart?:ChartKind; asset?:string;
  nodes:{id:string;label:string;x:number;y:number;color?:string}[];
  edges:{id:string;from:string;to:string;dashed:boolean;label:string;target?:string}[];
  tones?:Record<string,string>;source?:string; localImage?:string; group?:string; widths?:number[]; alt?:string;
};
export type Backdrop = {image?:string;key:string; ink:string; opacity:number; wash:number; mode:string};
export type Slide = {scene?:Backdrop;id:string; paper:string; accent:string; items:Item[]; layout:string};
export type Template = {name:string;paper:string;accent:string;layout:string;slots:(Box & Look & {role:Item["role"];kind:Kind;variant:string})[]};
export type Deck = {publication?:import("./publish").Published;cursor?:string;id:string; revision:string; title:string; source:string; slides:Slide[]; templates:Template[]};
export type Asset = {mime:string;data:Uint8Array<ArrayBuffer>};
export type Assets = Map<string,Asset>;
export const clone = <T>(x:T):T => structuredClone(x);
export const clamp=(v:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,v));
export function slide():Slide { return {id:uid(),paper:"#ffffff",accent:"#106d76",items:[],layout:"auto"}; }
export function createElement(kind:Kind,text="",variant=""):Item {
  return {id:uid(),kind,role:"body",text,variant,locked:false,hidden:false,rows:[],rowIds:[],nodes:[],edges:[],
    x:6,y:20,w:88,h:69,color:"#182e48",fill:"transparent",size:32,bold:false,align:"left",motion:"auto",duration:850,delay:0,rotation:0};
}
export function updateDataset(e:Item,rows:string[][],ids?:string[]) {
  const width=Math.max(1,...rows.map(r=>r.length));
  if(width>100||rows.length>2001)throw Error("한 표는 100열, 본문 2,000행까지 지원합니다.");
  e.rows=rows.map(row=>Array.from({length:width},(_,i)=>row[i]??""));
  e.rowIds=e.rows.map((_,i)=>ids?.[i]??uid());
  if(!ids)delete e.sheet;
  if(e.sheet){
    const t=e.sheet;
    t.cols=Array.from({length:width},(_,i)=>t.cols[i]??uid());
    const rs=new Set(e.rowIds),cs=new Set(t.cols);
    for(const k of Object.keys(t.cells)){const [r,c]=k.split(":");if(!rs.has(r)||!cs.has(c))delete t.cells[k]}
    for(const k of Object.keys(t.heights))if(!rs.has(k))delete t.heights[k];
    const contiguous=(a:string[],b:string[])=>{const ix=a.map(x=>b.indexOf(x));return Math.min(...ix)>=0&&Math.max(...ix)-Math.min(...ix)+1===a.length};
    t.spans=t.spans.filter(s=>contiguous(s.rows,e.rowIds)&&contiguous(s.cols,t.cols));
  }
  if(e.tones)for(const key of Object.keys(e.tones))if(key.startsWith("row-")&&!e.rowIds.includes(key.slice(4)))delete e.tones[key];
  if(!e.rowIds.includes(e.focus??""))delete e.focus;
  delete e.whole;
  if(!ids||e.roles?.length!==width)delete e.roles;
  if(e.widths?.length!==width)delete e.widths;
}
export function editRows(e:Item,field:string) {
  const lines=field.replaceAll("\r","").replace(/\n$/,"").split("\n");
  const delim=field.includes("\t")?"\t":field.includes("|")?"|":",";
  const rows=lines.map(s=>delim==="|"?s.trim().replace(/^\||\|$/g,"").split("|").map(c=>c.trim()):s.split(delim));
  if(delim==="|" && rows[1]?.every(c=>/^:?-{2,}:?$/.test(c)))rows.splice(1,1);
  updateDataset(e,rows);
}
export function duplicate(e:Item) {
  const copy=clone(e);
  copy.id=uid();delete copy.group;delete copy.subgroups;delete copy.source;
  return copy;
}
export function copySlide(s:Slide) {
  const groups=new Map<string,string>();
  return {...s,id:uid(),items:s.items.map(e=>{
    const item=duplicate(e);
    if(e.group){if(!groups.has(e.group))groups.set(e.group,uid());item.group=groups.get(e.group)}
    if(e.subgroups)item.subgroups=e.subgroups.map(g=>{if(!groups.has(g))groups.set(g,uid());return groups.get(g)!});
    return item;
  })};
}
export function geometry(e:Box):Box {return {x:e.x,y:e.y,w:e.w,h:e.h}}
export function fitBox(box:Box) {
  box.w=clamp(box.w,3,100);box.h=clamp(box.h,3,100);
  box.x=clamp(box.x,0,100-box.w);box.y=clamp(box.y,0,100-box.h);
}
export function intersects(a:Box,b:Box) {
  return a.x<b.x+b.w-.01&&a.x+a.w>b.x+.01&&a.y<b.y+b.h-.01&&a.y+a.h>b.y+.01;
}
export function validateSlide(s:Slide) {
  const shown=s.items.filter(e=>!e.hidden);
  return {overlap:shown.filter((e,i)=>shown.slice(i+1).some(b=>intersects(e,b))),outside:shown.filter(e=>e.x<0||e.y<0||e.x+e.w>100.01||e.y+e.h>100.01)};
}
export function layout(s:Slide,mode:string) {
  const shown=s.items.filter(e=>!e.hidden);
  const titles=shown.filter(e=>e.role==="title"),notes=shown.filter(e=>e.role==="source");
  const body=shown.filter(e=>e.role==="body");
  const top=titles.length?20:6,bottom=notes.length?88:94;
  function grid(items:Item[],x:number,y:number,w:number,h:number,cols:number) {
    if(!items.length)return;
    cols=Math.min(items.length,cols);
    const rows=Math.ceil(items.length/cols),cw=(w+2)/cols,ch=(h+2)/rows;
    if(cw<5||ch<5)throw Error("내용이 많습니다. 장표를 나눠 주세요.");
    items.forEach((e,i)=>{if(!e.locked)Object.assign(e,{x:x+i%cols*cw,y:y+Math.floor(i/cols)*ch,w:cw-2,h:ch-2})});
  }
  grid(titles,6,4,88,14,1);grid(notes,6,90,88,7,1);
  if(body.length>1&&/hero-left|beside|note-left|two-up|side|table-first/.test(mode)){
    const first=mode.includes("note-left")?32:56;
    grid(body.slice(0,1),6,top,first,bottom-top,1);grid(body.slice(1),8+first,top,86-first,bottom-top,1);
  } else if(body.length>1&&/hero-top|summary|statement-over|kpi-row|band|lead/.test(mode)){
    const h=(bottom-top)*.56;
    grid(body.slice(0,1),6,top,88,h,1);grid(body.slice(1),6,top+h+2,88,bottom-top-h-2,3);
  } else grid(body,6,top,88,bottom-top,/stack|rows|wide|vertical|quote|statement-only/.test(mode)?1:/three|strip|columns/.test(mode)?3:/four|two|grid|pair/.test(mode)?2:Math.ceil(Math.sqrt(body.length)));
  if(validateSlide(s).overlap.some(e=>!e.locked||shown.some(b=>!b.locked&&intersects(e,b))))throw Error("잠긴 개체와 겹칩니다. 다른 배치를 고르세요.");
  s.layout=mode;
}
export function saveTemplate(s:Slide,name:string):Template {
  const slots=s.items.filter(e=>!e.hidden).map(e=>{
    const {role,kind,color,fill,size,bold,align,motion,duration,delay,rotation}=e;
    return {...geometry(e),role,kind,color,fill,size,bold,align,motion,duration,delay,rotation,variant:["list","shape","table"].includes(kind)?e.variant:""};
  });
  return {name,slots,paper:s.paper,accent:s.accent,layout:s.layout};
}
export function applyTemplate(s:Slide,t:Template){
  const queue=t.slots.slice();
  for(const e of s.items.filter(e=>!e.hidden)){
    const at=queue.findIndex(p=>p.role===e.role&&p.kind===e.kind);
    if(at<0)throw Error("역할과 개체 수가 맞는 장표만 적용할 수 있습니다.");
    const p=queue.splice(at,1)[0];
    if(!e.locked){
      const {x,y,w,h,color,fill,size,bold,align,motion,duration,delay,rotation}=p;
      Object.assign(e,{x,y,w,h,color,fill,size,bold,align,motion,duration,delay,rotation});
      if(["list","shape","table"].includes(e.kind))e.variant=p.variant;
    }
  }
  if(queue.length||validateSlide(s).overlap.length)throw Error("빈 자리 또는 겹침이 생겨 적용을 취소했습니다.");
  s.paper=t.paper;s.accent=t.accent;s.layout=t.layout;
}
export function titleItem(text:string) {
  const e=createElement("text",text);e.role="title";e.bold=true;e.size=48;return e;
}
export function blank(title="새 프레젠테이션"):Deck {
  const first=slide();first.items.push(titleItem(title),createElement("list","첫 번째 항목\n두 번째 항목\n세 번째 항목","cards"));
  layout(first,"auto");
  return {id:uid(),revision:uid(),slides:[first],title,source:"",templates:[]};
}
export function fromMarkdown(source:string,name="내 발표"):Deck {
  const deck=blank(name);deck.source=source;deck.slides=[];
  const visible=source.replace(/<!--[\s\S]*?-->/g,"").replace(/%%[\s\S]*?%%/g,"");
  const tokens=new MarkdownIt({html:false}).enable("table").parse(visible.replace(/^---\r?\n[\s\S]*?\r?\n---\s*(?:\r?\n|$)/,""),{});
  let s=slide(),list:Item|undefined,table:Item|undefined,depth=0;
  const finish=()=>{
    if(s.items.length){layout(s,"auto");deck.slides.push(s)}
    s=slide();list=undefined;
  };
  const push=(e:Item,idx:number)=>{
    if(s.items.length>=7)finish();
    e.source="md-"+idx;s.items.push(e);
  };
  for(const [i,t] of tokens.entries()){
    if(t.type==="hr"){finish();continue}
    if(t.type==="heading_open" && (t.tag==="h1"||t.tag==="h2") && s.items.length)finish();
    if(t.type==="table_open"){table=createElement("table","","base-numeric");push(table,i)}
    if(t.type==="tr_open")table?.rows.push([]);
    if(t.type==="table_close"&&table){updateDataset(table,table.rows);table=undefined}
    if(/^(bullet|ordered)_list_open$/.test(t.type)&&!depth++){list=createElement("list","","cards");push(list,i)}
    if(/^(bullet|ordered)_list_close$/.test(t.type)&&!--depth)list=undefined;
    if(t.type==="fence"||t.type==="code_block")push(createElement(/^(?:mermaid|pele)$/i.test(t.info.trim())?"mermaid":"text",t.content),i);
    if(t.type!=="inline")continue;
    if(table){table.rows.at(-1)?.push(t.content);continue}
    if(list){list.text+=(list.text?"\n":"")+"  ".repeat(Math.max(0,depth-1))+t.content;continue}
    const text=t.content.trim(); if(!text)continue;
    const wiki=/^!\[\[([^|\]]+)(?:\|[^\]]+)?\]\]$/.exec(text);
    const image=t.children?.length===1&&t.children[0].type==="image"?t.children[0]:undefined;
    const link=wiki?.[1]??image?.attrGet("src");
    if(link){
      const e=createElement("image",image?.content??"","contain");e.localImage=link;push(e,i);continue;
    }
    if(tokens[i-1]?.type==="heading_open"&&!s.items.length){push(titleItem(text),i);continue}
    const e=createElement("text",text);
    if(/^(출처|참고|Source)\s*[:：]/i.test(text)){e.role="source";e.size=20}
    push(e,i);
  }
  finish();
  if(!deck.slides.length)deck.slides.push(slide());
  return deck;
}
export function convertElement(e:Item,kind:Kind,variant:string) {
  if(e.locked)throw Error("잠긴 개체입니다.");
  if(kind==="chart"||kind==="table"){
    if(!["chart","table"].includes(e.kind))throw Error("표를 선택하거나 새 표를 추가하세요.");
    if(kind==="chart"){
      if(!Object.hasOwn(chartNames,variant))throw Error("지원하지 않는 차트입니다.");
      e.chart=variant as ChartKind;
    } else e.variant=variant;
  }else if(["list","text","shape"].includes(kind)&&["list","text","shape"].includes(e.kind))e.variant=variant;
  else throw Error("같은 데이터를 사용할 수 있는 표현을 선택하세요.");
  e.kind=kind;
}
export class History {
  private undoStack:Deck[]=[];private redoStack:Deck[]=[];
  constructor(public deck:Deck){}
  run(change:(d:Deck)=>void){
    const next=clone(this.deck);change(next);
    if(!next.slides.length)throw Error("마지막 장표는 삭제할 수 없습니다.");
    if(JSON.stringify(next)===JSON.stringify(this.deck))return;
    next.revision=uid();this.undoStack.push(this.deck);
    if(this.undoStack.length>60)this.undoStack.shift();
    this.redoStack=[];this.deck=next;
  }
  undo(){const d=this.undoStack.pop();if(d){this.redoStack.push(this.deck);this.deck=d}}
  redo(){const d=this.redoStack.pop();if(d){this.undoStack.push(this.deck);this.deck=d}}
}
