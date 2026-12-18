import { add,issue,type Atom,type Owner } from "./model";

interface Field { from:number; to:number; value:string; numeric:boolean }
type RecordRow = Field[];
// Project away only Markdown container prefixes. Keep a backward map even
// for multi-line quoted fields and CRLF so the trace always opens raw text.
function project(o:Owner){
  let text="";
  const roots:number[]=[];
  for(const [i,row] of o.rows.entries()){
    if(i){text+="\n";roots.push(o.rows[i-1].end);}
    text+=row.value;
    for(let j=row.start;j<row.end;j++)roots.push(j);
  }
  return {text,roots};
}
function records(text:string,sep:string) {
  const rows:RecordRow[]=[];
  let row:Field[]=[],p=0;
  while(p<=text.length){
    const from=p;
    let val="";
    if(text[p]==='"'){
      p++;
      let closed=false;
      while(p<text.length){
        const ch=text[p++];
        if(ch!=='"')val+=ch;
        else if(text[p]==='"'){val+='"';p++;}
        else {closed=true;break;}
      }
      if(!closed||(p<text.length&&text[p]!==sep&&text[p]!=="\n"))return;
    }else{
      while(p<text.length&&text[p]!==sep&&text[p]!=="\n"){
        if(text[p]==='"')return;
        p++;
      }
      val=text.slice(from,p);
    }
    const numeric=/^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?(?:[Ee][+-]?\d+)?$/.test(val.trim())&&Number.isFinite(+val);
    row.push({from,to:p,value:val,numeric});
    if(text[p]!==sep){
      if(row.length>1||p>from)rows.push(row);
      row=[];
    }
    p++;
  }
  return rows;
}

function json(text:string):RecordRow[]|undefined {
  // Validate grammar first. Lexemes preserve raw numbers, escapes, duplicate
  // keys and positions that would be lost in a JSON.parse object round trip.
  JSON.parse(text);
  const items=text.matchAll(/"(?:[^"\\]|\\.)*"|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?|true|false|null|[{}[\],:]/gu);
  function next(){const item=items.next();return item.done?undefined:item.value;}
  const field=(m:RegExpExecArray):Field=>({
    from:m.index,to:m.index+m[0].length,
    value:m[0][0]==='"'?String(JSON.parse(m[0])):m[0],
    numeric:/^[-0-9]/.test(m[0])&&Number.isFinite(Number(m[0])),
  });
  const rows:RecordRow[]=[];
  if(next()?.[0]!=="[")return;
  let t=next();
  while(t?.[0]==="{"){
    const record=new Map<string,Field>(),header:Field[]=[];
    let token=next();
    while(token?.[0].startsWith('"')){
      const key=field(token);
      if(record.has(key.value)||next()?.[0]!==":")return;
      const v=next();
      if(!v||v[0]==="{"||v[0]==="[")return;
      header.push(key);
      record.set(key.value,field(v));
      token=next();
      if(token?.[0]!==",")break;
      token=next();
    }
    if(token?.[0]!=="}")return;
    if(!rows.length)rows.push(header);
    if(header.length!==rows[0].length||!rows[0].every(k=>record.has(k.value)))return;
    rows.push(rows[0].map(k=>record.get(k.value)!));
    t=next();
    if(t?.[0]!==",")break;
    t=next();
  }
  return t?.[0]==="]"?rows:undefined;
}

export function structured(raw:string,o:Owner){
  const b=o.block;
  if(b.kind==="table"){
    const cells=b.atoms.filter(x=>x.kind==="header"||x.kind==="cell");
    const cols=cells.filter(a=>a.row===0).length;
    if(!cols||cells.length!==cols*o.rows.length||cells.some(x=>x.column!>=cols)){
      issue(b,"unmatched-schema");return;
    }
    const numeric=cells.map(x=>x.row!==0&&/^[+-]?\d+(?:\.\d+)?$/.test(x.text));
    propose(o,cells,cols,numeric);
    return;
  }
  if(b.kind!=="data"||b.issues.includes("incomplete"))return;
  const {text,roots}=project(o);
  let rows: RecordRow[]|undefined;
  try{
    rows=b.language==="json"?json(text):records(text,b.language==="csv"?",":"\t");
  }catch{issue(b,"invalid-data");return;}
  if(!rows){issue(b,b.language==="json"?"unmatched-schema":"invalid-data");return;}
  const width=rows[0]?.length;
  const cells:Atom[]=[],numeric:boolean[]=[];
  for(const [row,line] of rows.entries()){
    for(const [column,f] of line.entries()){
      if(f.to===f.from)continue;
      cells.push(add(raw,b,row===0?"header":"cell","schema",roots[f.from],roots[f.to-1]+1,{row,column}));
      numeric.push(f.numeric);
    }
  }
  if(!width||rows.length<2||rows.some(r=>r.length!==width)||cells.length!==rows.length*width
    ||rows[0].some(h=>!h.value.trim())||new Set(rows[0].map(h=>h.value.trim())).size!==width){
    issue(b,"unmatched-schema");return;
  }
  o.groups.push({kind:"table",basis:"columns",atoms:cells});
  propose(o,cells,width,numeric,rows.slice(1).map(row=>row[0].value.trim()));
}
function propose(o:Owner,cells:Atom[],width:number,numeric:boolean[],decoded?:string[]){
  if(width<2||cells.length<3*width)return;
  const cols=Array.from({length:width},()=>[] as Atom[]);
  for(let i=0;i<cells.length;i++)cols[i%width].push(cells[i]);
  const labels=decoded??cols[0].slice(1).map(a=>a.text.trim());
  if(labels.some(x=>!x)||new Set(labels).size!==labels.length||cells.slice(0,width).some(a=>!a.text.trim())
    ||new Set(cells.slice(0,width).map(a=>a.text)).size!==width)return;
  for(let j=1;j<width;j++){
    if(cols[j].slice(1).every((_,k)=>numeric[(k+1)*width+j]))
      o.groups.push({kind:"chart",basis:"numeric-column",atoms:cols[0].flatMap((a,i)=>[a,cols[j][i]])});
  }
}

/** Lexical structure only. A code comment is neither prose nor an assertion.
 * Avoid identifying tokens inside ordinary string literals or comments. */
export function code(raw:string,o:Owner){
  const b=o.block;
  if(b.kind!=="code")return;
  const {text,roots}=project(o);
  const hash=["python","py","sh","bash","ruby","r","yaml","yml"].includes(b.language??"");
  const sql=b.language==="sql";
  const brackets:string[]=[];
  const pairs:Record<string,string>={"(":")","{":"}","[":"]"};
  const id=/[$_\p{ID_Start}][$_\p{ID_Continue}]*/uy;
  let p=0;
  while(p<text.length){
    const s=p,c=text[p++];
    let kind:"structure"|"comment"|"identifier"|undefined;
    if(c==='"'||c==="'"||c==="\u0060"){
      const mark=text.startsWith(c.repeat(3),s)?c.repeat(3):c;
      p=s+mark.length;
      while(p<text.length&&!text.startsWith(mark,p)){p+=text[p]==="\\"?2:1;}
      if(p>=text.length)issue(b,"incomplete");
      p+=mark.length;continue;
    }
    if((hash&&c==="#")||(sql&&text.startsWith("--",s))||(!hash&&!sql&&text.startsWith("//",s))){
      while(p<text.length&&text[p]!=="\n")p++;
      kind="comment";
    }else if(text.startsWith("/*",s)){
      const end=text.indexOf("*/",p+1);
      if(end<0)issue(b,"incomplete");
      p=end<0?text.length:end+2;
      kind="comment";
    }else if("([{".includes(c)){
      brackets.push(pairs[c]);kind="structure";
    }else if(")]}".includes(c)){
      if(brackets.pop()!==c)issue(b,"incomplete");
      kind="structure";
    }else{
      id.lastIndex=s;
      if(id.test(text)){kind="identifier";p=id.lastIndex;}
    }
    if(kind)add(raw,b,kind,"code",roots[s],roots[p-1]+1);
  }
  if(brackets.length)issue(b,"incomplete");
  if(!b.atoms.length)issue(b,"unread");
}
