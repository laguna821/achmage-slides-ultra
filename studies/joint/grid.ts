import {registeredUnit} from "../reading/unit-scale";
import {witness,id,key} from "../../src/v6/binding/model";
import {statusOf} from "../../src/v6/binding/observe";
import {protectedScope} from "../../src/v4/evidence";
import {trial,type Ref,type Input,type Region,type UnitRow,type Remainder} from "./contracts";
import type {Scope} from "../../src/v6/materials/model";

type Matrix={cells:Ref[][];header:number;scope:Scope;caption:Ref[];start:number;end:number;source:"pipe"|"tab";faults:string[]};
type Label={field:Ref;unit?:Ref};
const segments=new Intl.Segmenter("en",{granularity:"word"});
const digit=(v:string)=>v>="0"&&v<="9";
const words=(r:Ref)=>[...segments.segment(r.text)].filter(t=>t.isWordLike);
const flagged=(r:Ref)=>protectedScope(r.text)||words(r).some(t=>statusOf({...r,text:t.segment}));
function slice(r:Ref,a:number,b=r.text.length){
  const w=witness(r.text,r.owner,a,b);
  return {...w,start:r.start+w.start,end:r.start+w.end};
}
// Parentheses are shared by qualifiers, dates and measurements. Only
// dimension names can introduce an inherited unit without a unit heading.
const dimensions=new Set("m cm mm km m² km² m³ g kg mg t ml l s ms min h hz w kw kwh db % °c °f $ € £ ₩ usd eur krw 명 개 건 회 초 분 시간 일 월 원 천원 만원 억원 톤 리터 장 점 번 대 곳 권 팀 가구 배 units hours days seconds minutes".split(" "));
function label(r:Ref):Label{
  const last=r.text.at(-1);
  const a=last===")"?r.text.lastIndexOf("("):last==="]"?r.text.lastIndexOf("["):-1;
  if(a>0&&a<r.text.length-2){
    const field=slice(r,0,a),unit=slice(r,a+1,r.text.length-1);
    if(validUnit(unit)&&(dimensions.has(key(unit))||registeredUnit(unit.text)))return {field,unit};
  }
  return {field:r};
}
function validUnit(r:Ref){
  if(!r.text||r.text.length>24||flagged(r)||![...r.text].some(c=>!digit(c)))return false;
  if(registeredUnit(r.text))return true;
  for(const c of r.text)if(!/[\p{L}\p{M}\p{N}%°$₩€£µ·/²³⁻]/u.test(c))return false;
  return true;
}
// Parse a decimal and one contiguous unit. A second amount, an exponent,
// malformed grouping, a bound or a footnote cannot become an observation.
export function scalar(c:Ref){
  const s=c.text,first="$₩€£".includes(s[0])?1:0;
  let end=first;
  if(["-","+","−"].includes(s[end]))end++;
  if(!digit(s[end]))return;
  const from=end;
  while(digit(s[end]))end++;
  if(s[end]===","&&end-from>3)return;
  while(s[end]===","){
    const begin=++end;
    while(digit(s[end]))end++;
    if(end-begin!==3)return;
  }
  if(s[end]==="."){
    if(!digit(s[++end]))return;
    while(digit(s[end]))end++;
  }
  const unit=first?slice(c,0,first):end<s.length?slice(c,end):undefined;
  if(first&&end<s.length||unit&&(!validUnit(unit)||[...unit.text].some(digit)))return;
  return {value:slice(c,first,end),unit};
}
export function tables({raw,doc}:Input){
  const all:Matrix[]=[];
  for(const [i,b] of doc.blocks.entries()){
    if(b.kind!=="table")continue;
    const cells:Ref[][]=[];
    for(const x of b.atoms)if((x.kind==="cell"||x.kind==="header")&&x.row!==undefined&&x.column!==undefined){
      (cells[x.row]??=[])[x.column]=witness(raw,i,x.start,x.end);
    }
    all.push({cells,header:1,caption:[],scope:b.scope,start:b.start,end:b.end,source:"pipe",
      faults:b.issues.filter(x=>["unmatched-schema","projection","limit","incomplete"].includes(x))});
  }
  if(!raw.includes("\t"))return all;
  // TSV may have an empty corner. Markdown-it sees the leading tab of
  // that single header as indentation. Do not relax any fenced code owner.
  const lines:Ref[]=[];let start=0,owner=0;
  for(const line of raw.split("\n")){
    while(owner+1<doc.blocks.length&&doc.blocks[owner].end<=start)owner++;
    const end=start+line.length-(line.endsWith("\r")?1:0);
    lines.push({owner,start,end,text:raw.slice(start,end)});start+=line.length+1;
  }
  for(let i=0;i<lines.length;i++){
    const first=lines[i];if(!first.text.includes("\t"))continue;
    const start=i;
    while(i+1<lines.length&&lines[i+1].text.includes("\t"))i++;
    if(i===start)continue;
    const batch=lines.slice(start,i+1);
    if(batch.some((l,k)=>{
      const b=doc.blocks[l.owner];
      return !b||b.scope!=="body"||b.kind!=="paragraph"&&!(k===0&&b.kind==="code"&&l.start===b.start&&b.end<=lines[start+1].start&&l.text.startsWith("\t"));
    }))continue;
    const cells=batch.map(r=>{
      let x=0;
      return r.text.split("\t").map(s=>{const a=x;x+=s.length+1;return slice(r,a,x-1)});
    });
    const caption:Ref[]=[];
    for(let j=start-1;j>=0&&caption.length<2;j--){
      const l=lines[j],b=doc.blocks[l.owner];
      if(!l.text.trim()||l.text.includes("\t")||b?.scope!=="body"||b.kind!=="paragraph"||l.text.length>110)break;
      caption.unshift(l);
    }
    all.push({cells,caption,header:1,start:first.start,end:lines[i].end,source:"tab",scope:"body",faults:[]});
  }
  return all.sort((a,b)=>a.start-b.start);
}
// Source labels are never synthesized. A caption is shared only where
// the source has a dimension marker, and an optional explicit unit.
function context(lines:Ref[]){
  let field:Ref|undefined,unit:Ref|undefined,condition:Ref|undefined,conflict=false;
  for(const r of lines){
    const colon=Math.max(r.text.indexOf(":"),r.text.indexOf("："));
    if(colon>=0&&r.text.startsWith("[")&&r.text.endsWith("]")){
      if(!["unit","units","단위"].includes(key(slice(r,1,colon))))continue;
      const part=slice(r,colon+1,r.text.length-1);
      if(validUnit(part)&&(!unit||key(unit)===key(part)))unit=part;else conflict=true;
      continue;
    }
    const items=words(r);
    const end=items.findIndex(t=>t.segment.toLowerCase()==="by"||t.segment.endsWith("별"));
    if(end<0)continue;
    field=items[end].segment.endsWith("별")?slice(r,items[end].index+items[end].segment.length):slice(r,0,items[end].index);
    const tail=items.reduce((last,v,i)=>[...v.segment].every(digit)?i:last,-1);
    if(tail>end&&tail+1<items.length)condition=slice(r,items[tail+1].index);
    if(!field.text||flagged(field))conflict=true;
  }
  return {field,unit,condition,conflict};
}
const time=(r:Ref)=>{
  let n=0;while(digit(r.text[n]))n++;
  return n>0&&(n===4&&r.text.length===4||["년","월","분기","일"].includes(r.text.slice(n)));
};
export function gridRegions(input:Input){
  const out:Region[]=[];
  for(const m of tables(input)){
    const g:Region={source:"grid",start:m.start,end:m.end,paths:[],why:m.faults.slice()};
    out.push(g);
    const {cells}=m,width=cells[0]?.length;
    if(!width||width>64||cells.length>513||cells.length<2||cells.some(row=>row.length!==width||row.filter(Boolean).length!==width)){
      g.why.push("irregular-grid");continue;
    }
    // A second label band is usable only when complete and nonnumeric.
    while(m.header+1<cells.length&&cells[m.header].slice(1).every(c=>!scalar(c)&&c.text)&&
          cells[m.header].length>2&&cells[m.header][0].text==="")m.header++;
    const body=cells.slice(m.header),head=cells.slice(0,m.header);
    const paths=head[0].map((_,j)=>head.map(row=>row[j]).filter(r=>!!r.text));
    const values=body.map(row=>row.map(scalar));
    const quantitative=head[0].map((_,j)=>j).filter(j=>j>0&&values.every(row=>!!row[j]));
    if(!quantitative.length){g.why.push("no-numeric-track");continue}
    const first=quantitative[0],ctx=context(m.caption);
    if(ctx.conflict)g.why.push("unresolved-caption");
    const last=quantitative.at(-1)!;
    const leaves=quantitative.map(j=>paths[j].at(-1));
    if(leaves.some(x=>!x||flagged(x))||head.flat().some(r=>r.text&&flagged(r)))g.why.push("unbound-header");
    const rowLabels=body.map(row=>row.slice(0,first));
    if(rowLabels.flat().some(c=>!c.text||flagged(c)))g.why.push("unbound-row");
    // Complete textual annotation columns are retained with the raw table.
    // A partial measurement column or a qualified cohort is not a note.
    const trailing=body.flatMap(row=>row.slice(last+1));
    const conflict=trailing.some(c=>flagged(c)||[...c.text].some(digit));
    if(first>2||last-first+1!==quantitative.length||conflict)g.why.push("untyped-column");
    const rowIdentities=rowLabels.map(row=>JSON.stringify(row.map(key)));
    if(new Set(rowIdentities).size!==rowIdentities.length)g.why.push("duplicate-row");
    const signatures=leaves.map(t=>!t?"":time(t)?[...t.text].filter(c=>!digit(c)).join("")||"year":label(t).unit?"measure":"label");
    if(new Set(signatures).size!==1||new Set(leaves.map(t=>t?key(t):"")).size!==leaves.length)g.why.push("nonparallel-headers");
    const across=quantitative.length>=2&&(leaves.every(t=>t&&time(t))||!head[0][0].text||
      first===2||rowLabels.every(x=>!!label(x[0]).unit));
    // Give both directions structural identities. Only a licensed direction
    // is actionable. A numeric width alone is not evidence of a time axis.
    if(!across){
      if(quantitative.length>1&&leaves.some(t=>t&&time(t)))g.why.push("mixed-header-shapes");
      if(quantitative.length>1&&!leaves.every(x=>x&&label(x).unit)&&!rowLabels.every(r=>time(r[0])))g.why.push("orientation");
      for(const j of quantitative){
        const leaf=paths[j].at(-1);if(!leaf)continue;
        const info=label(leaf),flags:string[]=[];
        if(first!==1||paths[j].length>2)flags.push("unspecified-axis");
        const data=values.map((row,i)=>{
          const v=row[j]!;
          const units=[v.unit,info.unit,ctx.unit].filter((r):r is Ref=>!!r);
          if(new Set(units.map(key)).size>1)flags.push("unit-conflict");
          return {...v,axis:body[i][0],field:info.field,unit:v.unit??info.unit??ctx.unit,entity:paths[j].at(-2),condition:ctx.condition};
        });
        trial(g,"column",m.scope,data,[],flags);
      }
    }else{
      if(leaves.some(t=>t&&label(t).unit))g.why.push("measure-as-axis");
      for(const [i,row] of body.entries()){
        const flags:string[]=[];
        const common=paths[first].at(-2);
        if(quantitative.some(j=>paths[j].length>2||(paths[j].at(-2)?.text??"")!==(common?.text??"")))flags.push("multiple-parents");
        const field=first===2?row[1]:common??ctx.field??row[0];
        const info=label(field);
        if(!leaves.every(t=>t&&time(t))&&!common&&!info.unit&&!ctx.field)flags.push("no-shared-dimension");
        if(first===1&&!ctx.field&&!common&&head[0][0].text&&!info.unit&&
          !values[i][first]!.unit)flags.push("axis-or-entity");
        if(common&&first===2||ctx.field&&first===2)flags.push("multiple-owners");
        const data:UnitRow[]=quantitative.map(j=>{
          const v=values[i][j]!;
          const units=[v.unit,info.unit,ctx.unit].filter((r):r is Ref=>!!r);
          if(new Set(units.map(key)).size>1)flags.push("unit-conflict");
          return {...v,axis:paths[j].at(-1),field:info.field,unit:units[0],
            entity:id(field)===id(row[0])?undefined:row[0],condition:ctx.condition};
        });
        trial(g,"row",m.scope,data,[] as Remainder[],flags);
      }
    }
  }
  return out;
}
