import type {Item,Deck} from "./model";

export type Cue={order:number;when:"start"|"with"|"after"|"click"; accent:"none"|"pulse"|"glow";exit:"none"|"fade"|"up";hold:number};
export type Frame={zoom:number;x:number;y:number;mask:"rect"|"oval"|"diamond"|"hex"|"triangle";round:number;border:number;line:string;shadow:number;opacity:number;flipX:boolean;flipY:boolean;angle:number};
export const defaultFrame:Frame={zoom:1,x:50,y:50,mask:"rect",round:0,border:0,line:"#ffffff",shadow:0,opacity:100,flipX:false,flipY:false,angle:0};
export type GraphStyle={
  name?:string;hideTitle?:boolean;titleSize?:number;titleColor?:string;titleAlign?:string;
  axisX?:string;axisY?:string;axisSize?:number;angle?:number;lo?:number;hi?:number;step?:number;
  legend?:string;legendOrder?:boolean;legendSize?:number;names?:string[];
  label?:string;labelSize?:number;precision?:number;comma?:boolean;unit?:string;
  grid?:string;gridColor?:string;gridWidth?:number;weight?:number;radius?:number;gap?:number;
  dots?:number;dash?:boolean;ring?:number;center?:string;noGroup?:boolean;
};
export type CellStyle={bg?:string;ink?:string;bold?:boolean;size?:number;align?:string;valign?:string;pad?:number;wrap?:boolean;
  side?:string;border?:string;line?:string;thick?:number;format?:string;decimals?:number;rule?:string;threshold?:number;highlight?:string};
export type SheetStyle={cols:string[];cells:Record<string,CellStyle>;spans:{rows:string[];cols:string[]}[];heights:Record<string,number>};
export type Extras={font?:"default"|"sans"|"serif"|"mono";cropBase?:{x:number;y:number;w:number;h:number};cue?:Cue;frame?:Frame;chartStyle?:GraphStyle;sheet?:SheetStyle;subgroups?:string[];shadow?:number;outline?:string;stroke?:number};
const hex=/^#[\da-f]{6}$/i;
const id=/^[a-zA-Z0-9_-]{1,100}$/;
function guard(ok:unknown):asserts ok{if(!ok)throw Error("지원하지 않는 고급 편집 설정입니다.")}
const num=(n:unknown,min:number,max:number)=>typeof n==="number"&&Number.isFinite(n)&&n>=min&&n<=max;
const items=(a:unknown)=>Array.isArray(a)&&a.every(v=>typeof v==="string"&&id.test(v))&&new Set(a).size===a.length;
type Rules=Record<string,string|[number,number]>;
function checked(o:object,rules:Rules,all=false){
  guard(o&&typeof o==="object"&&!Array.isArray(o));
  if(all)guard(Object.keys(rules).every(k=>Object.hasOwn(o,k)));
  for(const [k,v] of Object.entries(o)){
    guard(Object.hasOwn(rules,k));
    const rule=rules[k];
    if(typeof rule!=="string")guard(num(v,...rule));
    else if(rule==="bool")guard(typeof v==="boolean");
    else if(rule==="names")guard(Array.isArray(v)&&v.length<=500&&v.every(t=>typeof t==="string"&&t.length<=128));
    else guard(typeof v==="string"&&(rule==="#"?hex.test(v):rule==="text"?v.length<=256:rule.split("|").includes(v)));
  }
}
const align="left|center|right",lines="none|solid|dotted|dashed";
export function validateCell(style:CellStyle){
  checked(style,{bg:"#",ink:"#",bold:"bool",size:[6,100],align,valign:"top|middle|bottom",pad:[0,48],wrap:"bool",side:"all|left|right|top|bottom",border:"#",line:lines,thick:[0,12],format:"raw|number|won|dollar|percent",decimals:[0,8],rule:"off|min|max|gt|lt|eq",threshold:[-1e16,1e16],highlight:"#"});
}
export function validateExtras(e:Item){
  if(e.font!==undefined)guard(["default","sans","serif","mono"].includes(e.font));
  if(e.cropBase)checked(e.cropBase,{x:[0,100],y:[0,100],w:[.01,100],h:[.01,100]},true);
  if(e.group!==undefined)guard(id.test(e.group));
  if(e.subgroups!==undefined)guard(e.group&&items(e.subgroups)&&!e.subgroups.includes(e.group)&&e.subgroups.length<=12);
  if(e.stroke!==undefined)guard(num(e.stroke,0,24));
  if(e.shadow!==undefined)guard(num(e.shadow,0,50));
  if(e.outline!==undefined)guard(hex.test(e.outline));
  if(e.cue!==undefined)checked(e.cue,{order:[0,1e6],when:"start|with|after|click",accent:"none|pulse|glow",exit:"none|fade|up",hold:[0,60000]},true);
  if(e.frame!==undefined)checked(e.frame,{zoom:[1,10],x:[0,100],y:[0,100],mask:"rect|oval|diamond|hex|triangle",round:[0,50],border:[0,24],line:"#",shadow:[0,50],opacity:[0,100],flipX:"bool",flipY:"bool",angle:[-180,180]},true);
  if(e.chartStyle!==undefined)checked(e.chartStyle,{name:"text",hideTitle:"bool",titleSize:[8,72],titleColor:"#",titleAlign:align,axisX:"text",axisY:"text",axisSize:[6,48],angle:[-90,90],lo:[-1e16,1e16],hi:[-1e16,1e16],step:[.000001,1e16],legend:"auto|left|right|top|bottom|none",legendOrder:"bool",legendSize:[6,48],names:"names",label:"auto|inside|outside|none",labelSize:[6,64],precision:[0,8],comma:"bool",unit:"text",grid:lines,gridColor:"#",gridWidth:[0,10],weight:[.1,32],radius:[0,30],gap:[0,80],dots:[1,30],dash:"bool",ring:[5,95],center:"text",noGroup:"bool"});
  if(e.sheet!==undefined){
    const {cols,cells,spans,heights}=e.sheet;
    guard(items(cols)&&cols.length===e.rows[0]?.length);
    const rs=new Set(e.rowIds),cs=new Set(cols);
    for(const [key,style] of Object.entries(cells)){
      const [r,c]=key.split(":");guard(key===r+":"+c&&rs.has(r)&&cs.has(c));
      validateCell(style);
    }
    for(const [r,h] of Object.entries(heights))guard(rs.has(r)&&num(h,1,500));
    const used=new Set<string>();
    for(const s of spans){
      guard(items(s.rows)&&items(s.cols)&&s.rows.length&&s.cols.length);
      const contiguous=(a:string[],b:string[])=>{const indices=a.map(k=>b.indexOf(k));return Math.min(...indices)>=0&&Math.max(...indices)-Math.min(...indices)+1===a.length};
      guard(contiguous(s.rows,e.rowIds)&&contiguous(s.cols,cols));
      for(const r of s.rows)for(const c of s.cols){const key=r+":"+c;guard(rs.has(r)&&cs.has(c)&&!used.has(key));used.add(key)}
    }
  }
}
export function projectVersion(d:Deck){
  return d.slides.some(s=>s.items.some(e=>e.font||e.cropBase||e.sheet||e.chartStyle||e.frame||e.cue||e.subgroups||e.stroke||e.shadow||e.outline))?2:1;
}
