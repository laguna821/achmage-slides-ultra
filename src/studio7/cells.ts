import {clone,uid,type Item} from "./model";
import type {CellStyle,SheetStyle} from "./advanced";
import type {UI} from "./ui";
import {valueOfCell} from "./design";
const keyAt=(e:Item,i:number,j:number)=>e.rowIds[i]+":"+e.sheet!.cols[j];
export function tableMetrics(e:Item){
  const t=e.sheet;
  const spans=new Map<string,string>();
  if(t)for(const m of t.spans){
    const i=Math.min(...m.rows.map(r=>e.rowIds.indexOf(r))),j=Math.min(...m.cols.map(c=>t.cols.indexOf(c)));
    for(const r of m.rows)for(const c of m.cols)spans.set(r+":"+c,"skip");
    spans.set(keyAt(e,i,j),' rowspan="'+m.rows.length+'" colspan="'+m.cols.length+'"');
  }
  const stats=new Map<number,number[]>();
  return (i:number,j:number,raw:string)=>{
    if(!t)return {css:"",span:"",display:""};
    const key=keyAt(e,i,j),s=t.cells[key],span=spans.get(key)??"";
    if(!s)return {css:"",span,display:""};
    let css="",display="";
    const v=valueOfCell(raw);
    let bg=s.bg;
    if(v!==undefined){
      const test=s.rule;
      if(test&&test!=="off"){
        if(!stats.has(j))stats.set(j,e.rows.slice(1).map(r=>valueOfCell(r[j])).filter((n):n is number=>n!==undefined));
        const a=stats.get(j)!,x=s.threshold??0;
        if(test==="min"?v===Math.min(...a):test==="max"?v===Math.max(...a):test==="gt"?v>x:test==="lt"?v<x:v===x)bg=s.highlight??"#ffe9a2";
      }
      if(s.format&&s.format!=="raw"){
        const precision=s.decimals??0;
        const n=(s.format==="percent"&&!raw.trim().endsWith("%")?v*100:v);
        const str=n.toLocaleString("ko-KR",{minimumFractionDigits:precision,maximumFractionDigits:precision});
        display=s.format==="won"?"₩"+str:s.format==="dollar"?"$"+str:s.format==="percent"?str+"%":str;
      }
    }
    if(bg)css+=";background:"+bg;
    if(s.ink)css+=";color:"+s.ink;
    if(s.size)css+=";font-size:"+s.size/12.8+"cqw";
    if(s.bold!==undefined)css+=";font-weight:"+(s.bold?750:400);
    if(s.align)css+=";text-align:"+s.align;
    if(s.valign)css+=";vertical-align:"+s.valign;
    if(s.pad!==undefined)css+=";padding:"+s.pad/12.8+"cqw";
    if(s.wrap!==undefined)css+=";white-space:"+(s.wrap?"normal;overflow-wrap:anywhere":"nowrap");
    if(s.line)css+=";border"+(!s.side||s.side==="all"?"":"-"+s.side)+":"+(s.thick??1)/12.8+"cqw "+s.line+" "+(s.border??"#64748b");
    return {css,display,span};
  };
}
export function ensureSheet(e:Item):SheetStyle{return e.sheet??={cols:e.rows[0].map(()=>uid()),cells:{},spans:[],heights:{}}}
export function cellPanel(ui:UI,root:HTMLElement,e:Item,r:number,c:number,refresh:()=>void){
  const {el,row,input,number,button,modal,select}=ui;
  const {panel,close}=modal(root,"셀 서식");
  const draft=clone(e),t=ensureSheet(draft);
  const key=keyAt(draft,r,c);
  let style:CellStyle=clone(t.cells[key]??{}),start=[r,c],end=[r,c],range=false;
  const tools=row(panel),hint=el(panel,"strong","range-label"),layout=el(panel,"div","edit-duo");
  const preview=el(layout,"div","matrix cell-preview"),fields=el(layout,"div","edit-fields");
  const limits=()=>[Math.min(start[0],end[0]),Math.min(start[1],end[1]),Math.max(start[0],end[0]),Math.max(start[1],end[1])];
  function keys(){
    const [a,b,x,y]=limits(),list:string[]=[];
    for(let i=a;i<=x;i++)for(let j=b;j<=y;j++)list.push(keyAt(draft,i,j));
    return list;
  }
  let before=clone(style);
  // Editing a second cell should keep the first change, without copying unrelated fields across the selection.
  function changes(){
    return Object.fromEntries(Object.entries(style).filter(([key,value])=>before[key as keyof CellStyle]!==value));
  }
  function commit(){
    const patch=changes();
    if(Object.keys(patch).length)for(const k of keys())t.cells[k]={...t.cells[k],...patch};
  }
  const all=[e.rows.length-1,e.rows[0].length-1];
  const mode=button(tools,"범위 선택",()=>{range=!range;mode.classList.toggle("on",range);paint()});
  button(tools,"행 전체",()=>{start[1]=0;end[1]=all[1];paint()});
  button(tools,"열 전체",()=>{start[0]=0;end[0]=all[0];paint()});
  button(tools,"표 전체",()=>{start=[0,0];end=all.slice();paint()});
  const table=el(preview,"table"),cells:HTMLTableCellElement[]=[];
  e.rows.forEach((line,i)=>{
    const tr=el(table,"tr");
    line.forEach((value,j)=>{
      const cell=el(tr,"td","",value||"　");cells.push(cell);
      cell.onclick=ev=>{
        if(!range&&!ev.shiftKey){commit();start=[i,j];style=clone(t.cells[keyAt(draft,i,j)]??{});before=clone(style);options()}
        end=[i,j];paint();
      };
    });
  });
  function paint(){
    const [a,b,x,y]=limits();hint.textContent=(a+1)+"행 "+(b+1)+"열 → "+(x+1)+"행 "+(y+1)+"열 · "+(range?"끝 셀을 선택하세요.":"범위 선택 또는 Shift로 확장");
    const copy={...t,cells:{...t.cells}};
    const patch=changes();
    for(const k of keys())copy.cells[k]={...copy.cells[k],...patch};
    const styleOf=tableMetrics({...draft,sheet:copy});
    cells.forEach((cell,k)=>{
      const i=Math.floor(k/t.cols.length),j=k%t.cols.length;
      const v=styleOf(i,j,e.rows[i][j]);cell.setAttribute("style",v.css.replace(/([\d.]+)cqw/g,(_,n:string)=>Number(n)*10+"px"));
      cell.textContent=v.display||e.rows[i][j]||"　";
      cell.classList.toggle("chosen",i>=a&&i<=x&&j>=b&&j<=y);
      cell.classList.toggle("merged",!!v.span);
    });
  }
  let copied:CellStyle|undefined;
  function options(){
    fields.replaceChildren();
    const colors=row(fields);
    function pick(key:"bg"|"ink"|"border"|"highlight",name:string,fallback:string){
      const l=el(colors,"label","",name);const f=input(l,style[key]??fallback,name,undefined,"color");
      f.oninput=()=>{style[key]=f.value;paint()};
    }
    pick("bg","배경","#ffffff");pick("ink","글자","#182e48");pick("border","선","#64748b");pick("highlight","강조","#ffe9a2");
    const text=row(fields);
    const bold=button(text,"굵게",()=>{style.bold=!style.bold;bold.classList.toggle("on",style.bold);paint()},style.bold?"on":"");
    const wrap=button(text,"줄바꿈",()=>{style.wrap=!style.wrap;wrap.classList.toggle("on",style.wrap);paint()},style.wrap?"on":"");
    number(text,"글자 크기",style.size??20,6,100,v=>{style.size=v;paint()});
    const l=row(fields);
    select(l,"가로 정렬",{left:"왼쪽",center:"가운데",right:"오른쪽"},style.align??"left",v=>{style.align=v;paint()});
    select(l,"세로 정렬",{top:"위",middle:"중앙",bottom:"아래"},style.valign??"middle",v=>{style.valign=v;paint()});
    number(l,"여백",style.pad??4,0,48,v=>{style.pad=v;paint()});
    const lines=row(fields);
    select(lines,"테두리 방향",{all:"전체",top:"위",bottom:"아래",left:"왼쪽",right:"오른쪽"},style.side??"all",v=>{style.side=v;style.line??="solid";paint()});
    select(lines,"선 종류",{none:"선 없음",solid:"실선",dashed:"파선",dotted:"점선"},style.line??"none",v=>{style.line=v;paint()});
    number(lines,"선 굵기",style.thick??1,0,12,v=>{style.thick=v;style.line??="solid";paint()});
    const dim=row(fields);
    number(dim,"행 높이",t.heights[e.rowIds[start[0]]]??32,1,500,v=>{const [a,,x]=limits();for(let i=a;i<=x;i++)t.heights[e.rowIds[i]]=v});
    number(dim,"열 너비 %",draft.widths?.[start[1]]??100/t.cols.length,1,100,v=>{
      const [,a,,b]=limits(),count=b-a+1;
      if(count===t.cols.length||v*count>=100){delete draft.widths;return}
      draft.widths=t.cols.map((_,i)=>i>=a&&i<=b?v:(100-v*count)/(t.cols.length-count));
    });
    el(fields,"h3","","숫자 표시와 조건부 서식");
    const form=row(fields);
    select(form,"숫자 형식",{raw:"입력 그대로",number:"숫자",won:"원화",dollar:"달러",percent:"백분율"},style.format??"raw",v=>{style.format=v;paint()});
    number(form,"소수점",style.decimals??0,0,8,v=>{style.decimals=Math.floor(v);paint()});
    el(fields,"small","","백분율은 0.25를 25%로 표시합니다. %가 붙은 값은 그대로 둡니다.");
    const rule=row(fields);
    select(rule,"조건부 서식",{off:"조건 없음",max:"열 최댓값",min:"열 최솟값",gt:"기준 초과",lt:"기준 미만",eq:"기준과 같음"},style.rule??"off",v=>{style.rule=v;paint()});
    number(rule,"기준값",style.threshold??0,-1e16,1e16,v=>{style.threshold=v;paint()});
  }
  const bar=row(panel);
  button(bar,"셀 병합",()=>{
    const [a,b,x,y]=limits();
    if(a===x&&b===y)throw Error("병합할 범위를 먼저 선택하세요.");
    const chosen=new Set(keys());
    if(t.spans.some(s=>s.rows.some(i=>s.cols.some(j=>chosen.has(i+":"+j)))))throw Error("겹치는 병합을 먼저 해제하세요.");
    t.spans.push({rows:e.rowIds.slice(a,x+1),cols:t.cols.slice(b,y+1)});paint();
    hint.textContent="왼쪽 위의 값만 표시합니다. 원래 값들은 병합 해제 시 복원됩니다.";
  });
  button(bar,"병합 해제",()=>{const chosen=new Set(keys());t.spans=t.spans.filter(s=>!s.rows.some(i=>s.cols.some(j=>chosen.has(i+":"+j))));paint()});
  button(bar,"서식 복사",()=>{copied=clone(style);hint.textContent="복사했습니다. 대상 셀을 선택한 뒤 서식 붙이기를 누르세요."});
  button(bar,"서식 붙이기",()=>{if(copied){before={};style=clone(copied);options();paint()}});
  button(bar,"서식 초기화",()=>{for(const k of keys())delete t.cells[k];before={};style={};options();paint()});
  button(bar,"셀 서식 적용",()=>{
    commit();
    e.sheet=t;e.widths=draft.widths;close();refresh();
  },"primary");
  options();paint();
}
