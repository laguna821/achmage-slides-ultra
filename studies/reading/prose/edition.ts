import type {Paragraph,Part,Plan} from "./plan";
import {insideWholeMark} from "./discourse";
export type Fragment=(raw:string,marks:Paragraph["marks"],a:number,b:number)=>string|undefined;
// Whole, authored emphasis can be resumed at a complete sentence boundary.
// Every visible scalar is emitted from precisely one source interval. No
// inferred markup is accepted. All other inline fragments remain indivisible.
export function sliceOriginal(p:Paragraph,x:Part,fragment:Fragment){
 const ordinary=fragment(p.raw,p.marks,x.start,x.end);
 if(ordinary!==undefined)return ordinary;
 const overlapping=p.marks.filter(m=>m.start<x.end&&x.start<m.end);
 if(overlapping.length!==1)return;
 const m=overlapping[0],tag=/^<(strong|mark)>/u.exec(m.html)?.[1];
 if(!tag||!m.html.endsWith("</"+tag+">"))return;
 if(x.start>m.start&&!insideWholeMark(p,x.start)||x.end<m.end&&!insideWholeMark(p,x.end))return;
 if(x.start<m.start&&p.raw.slice(x.start,m.start).trim()||x.end>m.end&&p.raw.slice(m.end,x.end).trim())return;
 const a=Math.max(x.start,m.start+2),b=Math.min(x.end,m.end-2);
 if(b<=a)return;
 const core=fragment(p.raw,[],a,b);if(core===undefined)return;
 return "<"+tag+">"+core+"</"+tag+">";
}
type Layout={body:string;attrs:string;left:number};
const share=(m:number,n:number)=>Math.round(Math.min(64,Math.max(36,100*Math.sqrt(m)/(Math.sqrt(m)+Math.sqrt(n)))));
export function arrangement(s:Plan,cells:string[],lens:number[]):Layout|undefined{
 const runs=(a:number,b?:number)=>cells.slice(a,b).join("");
 const box=(name:string,body:string)=>'<div class="'+name+'">'+body+'</div>';
 const find=(role:string)=>s.parts.findIndex(x=>x.role===role);
 const mass=(a:number,b:number)=>lens.slice(a,b).reduce((x,y)=>x+y,0);
 let left=50,attrs="",body="";
 if(s.kind==="activities"){
   const a=find("item"),b=s.parts.findLastIndex(x=>x.role==="item")+1;
   if(a<0||b-a<3||b-a>6||s.parts.slice(a,b).some(x=>x.role!=="item"))return;
   const n=b-a,reply=find("point"),intro=find("lead"),pre=find("contextual");
   const preLength=pre<0?0:lens[pre];
   const series=mass(a,b)+(intro<0?0:lens[intro])+(reply<0?0:lens[reply]);
   const col=pre===0&&preLength>66&&series>41&&preLength<series*2.75&&series<preLength*2.65;
   const depth=col?1:n===4||n>=5?2:n===3&&Math.max(...lens.slice(a,b))<26?3:1;
   const range=col?Math.max(35,Math.min(57,share(preLength,series*1.23))):50;
   left=range;
   const set='<div class="r6-items" style="--r6-groups:'+depth+'">'+runs(a,b)+'</div>';
   const group=box("r6-governed",(intro>=0?cells[intro]:"")+set+(reply>=0?cells[reply]:""));
   attrs+=' data-treatment="'+(col?"side":"tier")+'" data-lines="'+depth+'"';
   body=box("r6-paragraph",(pre>=0?cells[pre]:"")+group)+runs(reply>=0?reply+1:b);
 }else if(s.kind==="amounts"||s.kind==="actions"){
   const a=find("entity"),b=s.parts.findLastIndex(x=>x.role==="detail")+1;
   if(a<0||b-a<4||(b-a)%2||s.parts[b]?.role!=="closing")return;
   const count=(b-a)/2,direct=s.kind==="actions";
   const stack=direct||mass(b,cells.length)<48||count>4;
   const lines=[];
   for(let k=a;k<b;k+=2){
    if(s.parts[k].role!=="entity"||s.parts[k+1].role!=="detail"||s.parts[k].row!==s.parts[k+1].row)return;
    lines.push('<div class="r6-quantity" data-read-row="'+s.parts[k].row+'">'+cells[k]+cells[k+1]+'</div>');
   }
   const cols=direct?count>3?2:count:1;
   attrs+=' data-count="'+count+'" data-treatment="'+(stack?"full":"inline")+'"';
   const fields='<div class="r6-values" style="--r6-columns:'+cols+'">'+lines.join("")+'</div>';
   left=stack?50:Math.max(40,Math.min(59,share(mass(a,b),mass(b,cells.length))));
   body=runs(0,a)+box("r6-observations",fields+runs(b));
 }else if(s.kind==="parallels"||s.kind==="examples"){
   const exemplars=s.kind==="examples",key=exemplars?"entity":"ground",value=exemplars?"detail":"return";
   const a=find(key),b=s.parts.findLastIndex(x=>x.role===value)+1;
   if(a<0||b-a<4||(b-a)%2)return;
   const rows=[];
   let w=0,h=0;
   for(let j=a;j<b;j+=2){
    const p=s.parts[j],q=s.parts[j+1];
    if(p.role!==key||q.role!==value||p.row!==q.row)return;
    w+=lens[j];h+=lens[j+1];
    const divider='<i class="r6-hinge" aria-hidden="true"></i>';
    rows.push('<div class="r6-exchange" data-read-row="'+p.row+'">'+cells[j]+divider+cells[j+1]+'</div>');
   }
   left=exemplars?Math.min(43,Math.max(25,Math.round(100*Math.pow(w,.67)/(Math.pow(w,.67)+Math.pow(h,.67))))):share(w,h);
   const field=box("r6-series",rows.join(""));
   if(exemplars&&a>=1&&find("contextual")===0&&lens[0]>=48&&lens[0]<mass(a,b)*2.6){
     attrs+=' data-treatment="ledger"';
     const width=Math.max(31,Math.min(51,share(lens[0],mass(1,b))));
     body='<div class="r6-ledger" style="--r6-pre:'+width+'fr;--r6-post:'+(100-width)+'fr">'+cells[0]+
      box("r6-companion",runs(1,a)+field)+'</div>'+runs(b);
   }else body=runs(0,a)+field+runs(b);
   if(mass(0,cells.length)>300)attrs+=' data-complex="yes"';
 }else if(s.kind==="reported"){
   if(cells.length!==2)return;
   left=share(lens[0],lens[1]);
   const side=lens[0]>=55&&lens[1]>=36&&Math.min(...lens)>.44*Math.max(...lens);
   attrs+=' data-treatment="'+(side?'aside':'voice')+'"';
   body=box("r6-address",cells[0]+box("r6-verbatim",cells[1]));
 }else if(s.kind==="coda"){
  const a=find("run"),b=find("crest");
  if(b<0)return;
  if(s.rule==="authored-closing-lines"){
    if(a<0||b<=a)return;
    const count=b-a;
    attrs+=' data-treatment="essay" data-panels="'+count+'"';
    const inside=Array.from({length:count},(_,k)=>Math.pow(lens[k+a],.53).toFixed(3)+"fr");
    const top=runs(0,a);
    const field='<div class="r6-example-field" style="--r6-columns:'+inside.map(t=>'minmax(0,'+t+')').join(' ')+'">'+runs(a,b)+'</div>';
    body=top+field+cells[b];
  }else{
   attrs+=' data-treatment="voice"';
   if(b===1){body=runs(0);attrs+=' data-two="true"'}
   else {
     const mid=Array.from({length:b-1},(_,j)=>j+1);
     const divider=mid.sort((x,y)=>Math.abs(mass(0,x)-mass(x,b))-Math.abs(mass(0,y)-mass(y,b)))[0];
     left=share(mass(0,divider),mass(divider,b));
     body=box("r6-staves",box("r6-stave",runs(0,divider))+box("r6-stave",runs(divider,b)))+cells[b];
   }
  }
 }else if(s.kind==="modifiers"){
   const a=find("modifier"),b=find("head");
   if(a<0||b<=a)return;
   left=share(mass(a,b),lens[b]);
   const bracket='<div class="r6-bridge" aria-hidden="true"><i></i></div>';
   body=runs(0,a)+box("r6-bound",box("r6-bunch",runs(a,b))+bracket+cells[b])+runs(b+1);
 }else if(s.kind==="range"){
   const a=find("before"),b=find("after");if(a<1||b!==a+1)return;
   body=runs(0,a)+box("r6-change",cells[a]+'<span class="r6-bond" aria-hidden="true"><i></i></span>'+cells[b])+runs(b+1);
 }else if(s.kind==="relay"){
   const a=find("passed"),b=find("picked"),c=find("head");
   if(a<1||b!==a+1||c!==b+1)return;
   left=share(lens[a],lens[b]);
   const bridge='<span class="r6-inset" aria-hidden="true"><i></i><b></b></span>';
   body=runs(0,a)+box("r6-reprise",box("r6-echo",cells[a]+bridge+cells[b])+cells[c]);
 }else if(s.kind==="pivot"){
   const b=find("crest");
   if(b!==1)return;
   const leading=lens[0],central=lens[b],trailing=lens[b+1]??0;
   if(trailing&&central+trailing>leading*.68&&leading>central*.55){
    attrs+=' data-treatment="side"';
    left=Math.min(55,share(leading,central*1.35+trailing));
    body=box("r6-aside",cells[0]+box("r6-later",runs(b)));
   }else{
    attrs+=' data-treatment="stage"';
    body=runs(0);
   }
 }else if(s.kind==="listed"){
   const a=find("item"),b=s.parts.findLastIndex(x=>x.role==="item")+1;
   if(a<0||b-a<2)return;
   const cols=b-a===4?2:b-a===6||b-a===3?3:b-a;
   attrs+=' data-items="'+cols+'"';
   body=runs(0,a)+'<div class="r6-set" style="--r6-grid:'+cols+'">'+runs(a,b)+'</div>'+runs(b);
 }else return;
 return {body,attrs,left};
}
