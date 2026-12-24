import {domainIssue} from "./charts";
import {cellPanel} from "./cells";
import type { UI } from "./ui";
import { type Item,updateDataset,editRows,clone,uid,clamp } from "./model";
import { roles,type Role } from "../v3/profile";
import { feedbackFor,guideFor,dataProfile,arrangeNodes } from "./design";
import { markup,renderSlide } from "./render";
import { slide } from "./model";
export function dataPanel(ui:UI,root:HTMLElement,original:Item,save:(e:Item)=>void){
  const {row,el,button,modal,select}=ui;
  const {panel,close}=modal(root,"데이터 편집");
  const e=clone(original);
  let r=0,c=0;
  const guide=guideFor(e.kind==="chart"?"chart":"table",e.kind==="chart"?e.chart??"":e.variant);
  const info=el(panel,"section","input-guide");
  el(info,"strong","",guide.name+" · 입력 방법");
  el(info,"p","",guide.rule);
  if(guide.columns)el(info,"small","","예시 열 · "+guide.columns);
  const help=el(info,"div","condition");help.setAttribute("aria-live","polite");
  const tools=row(panel),grid=el(panel,"div","matrix"),channels=row(panel);
  function change(reset=true){
    if(reset&&e.whole!==undefined){
      delete e.whole;
      const basis=channels.querySelector<HTMLSelectElement>('[aria-label="비율의 기준"]');
      if(basis)basis.value="";
    }
    const state=feedbackFor(e);if(state.ok&&domainIssue(e)){delete e.chartStyle!.hi;delete e.chartStyle!.lo;delete e.chartStyle!.step;state.message+=" · 새 값을 포함하도록 축을 자동으로 맞췄습니다."}help.textContent=state.message;help.classList.toggle("invalid",!state.ok);apply.disabled=!state.ok;apply.title=state.ok?"":state.message;
  }
  function draw(){
    grid.replaceChildren();channels.replaceChildren();
    const table=el(grid,"table");
    r=clamp(r,0,e.rows.length-1);c=clamp(c,0,e.rows[0].length-1);
    e.rows.forEach((line,i)=>{
      const tr=el(table,"tr");
      line.forEach((v,j)=>{
        const cell=el(tr,"td",i===r&&j===c?"sel":"");
        const field=ui.input(cell,v,(i+1)+"행 "+(j+1)+"열");
        field.onfocus=()=>{r=i;c=j;grid.querySelector(".sel")?.classList.remove("sel");cell.classList.add("sel");mapping()};
        field.oninput=()=>{e.rows[i][j]=field.value;change()};
        field.onpaste=ev=>{
          const text=ev.clipboardData?.getData("text/plain");if(!text||!/\t|\n/.test(text))return;
          ev.preventDefault();ui.run(()=>{
            const rows=text.replaceAll("\r","").replace(/\n$/,"").split("\n").map(s=>s.split("\t"));
            if(rows.length+i>2001||rows.some(a=>a.length+j>100))throw Error("붙여넣을 범위가 너무 큽니다.");
            rows.forEach((line,a)=>{line.forEach((v,b)=>{(e.rows[i+a]??=[])[j+b]=v})});
            updateDataset(e,e.rows,e.rowIds);change();draw();
          });
        };
      });
    });
    mapping();change(false);
  }
  function mapping(){
    channels.replaceChildren();
    const current=e.roles??dataProfile(e)?.types;
    el(channels,"span","",String(c+1)+"열");
    select(channels,"열 역할",{"":"자동 감지",...roles},e.roles?.[c]??"",v=>{
      if(!v)delete e.roles;
      else {e.roles=current?.slice()??e.rows[0].map((_,i)=>i===0?"label":"metric");e.roles[c]=v as Role}
      change();mapping();
    });
    ui.number(channels,"너비 %",e.widths?.[c]??100/e.rows[0].length,1,100,w=>{
      const count=e.rows[0].length;e.widths=e.rows[0].map((_,i)=>i===c?w:(100-w)/Math.max(1,count-1));
      if(w===100)delete e.widths;
    });
    button(channels,e.focus===e.rowIds[r]?"행 강조 해제":"이 행 강조",()=>{if(!r)return;e.focus=e.focus===e.rowIds[r]?undefined:e.rowIds[r];mapping()});
    select(channels,"비율의 기준",{"":"비율 자동 판단",yes:"같은 전체의 구성비",no:"다른 집단별 비율"},e.whole===undefined?"":e.whole?"yes":"no",v=>{e.whole=v?v==="yes":undefined;change(false)});
  }
  function op(name:string,fn:()=>void){button(tools,name,()=>{fn();updateDataset(e,e.rows,e.rowIds);draw()})}
  button(tools,"셀 서식",()=>cellPanel(ui,root,e,r,c,draw));
  op("행 +",()=>{if(e.rows.length>=2001)throw Error("본문은 최대 2,000행입니다.");e.rows.splice(r+1,0,e.rows[0].map(()=>""));e.rowIds.splice(++r,0,uid())});
  op("열 +",()=>{if(e.rows[0].length>=100)throw Error("표는 최대 100열입니다.");e.rows.forEach(line=>line.splice(c+1,0,""));e.sheet?.cols.splice(c+1,0,uid());c++});
  op("행 −",()=>{if(!r||e.rows.length<=2)throw Error("본문 행을 하나 이상 남겨 주세요.");e.rows.splice(r,1);e.rowIds.splice(r,1)});
  op("열 −",()=>{if(e.rows[0].length<=1)throw Error("열을 하나 이상 남겨 주세요.");e.rows.forEach(line=>line.splice(c,1));e.sheet?.cols.splice(c,1)});
  for(const [name,delta] of [["행 ↑",-1],["행 ↓",1]] as const)op(name,()=>{
    const n=r+delta;if(!r||n<=0||n>=e.rows.length)return;
    [e.rows[r],e.rows[n]]=[e.rows[n],e.rows[r]];[e.rowIds[r],e.rowIds[n]]=[e.rowIds[n],e.rowIds[r]];r=n;
  });
  for(const [name,delta] of [["열 ←",-1],["열 →",1]] as const)op(name,()=>{
    const n=c+delta;if(n<0||n>=e.rows[0].length)return;
    for(const values of [...e.rows,e.roles,e.widths,e.sheet?.cols])if(values)[values[c],values[n]]=[values[n],values[c]];c=n;
  });
  button(tools,"표 붙여넣기",()=>{
    const {panel:p,close:done}=modal(root,"표 전체 바꾸기");
    const box=el(p,"textarea","code");box.placeholder="스프레드시트에서 복사한 셀 또는 Markdown 표";box.focus();
    button(p,"미리 적용",()=>{if(!box.value.trim())return;editRows(e,box.value);r=c=0;draw();done()},"primary");
  });
  const footer=row(panel);
  function commit(asTable=false){
    if(asTable)e.kind="table";
    const state=feedbackFor(e);if(!state.ok)throw Error(state.message);
    save(e);close();
  }
  if(e.kind==="chart")button(footer,"표로 저장",()=>commit(true));
  const apply=button(footer,"적용",()=>commit(),"primary");draw();
}
// Only round-trip an explicit subset. Unknown grammar always stays in the source editor.
export function parseFlow(source:string){
  const lines=source.trim().split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
  const header=/^flowchart (LR|TB|TD)$/.exec(lines.shift()??"");if(!header)return;
  const nodes:Item["nodes"]=[],edges:Item["edges"]=[];
  function node(id:string,label?:string){
    const found=nodes.find(n=>n.id===id);
    if(found&&label&&label!==found.label)throw Error("중복 노드 선언");
    if(!found)nodes.push({id,label:label??id,x:0,y:0});
  }
  for(const line of lines){
    const match=/^([A-Za-z]\w*)(?:\["([^"[\]<>]+)"\])?(?:\s+(-->|-\.->)\s+([A-Za-z]\w*)(?:\["([^"[\]<>]+)"\])?)?$/.exec(line);
    if(!match)return;
    node(match[1],match[2]);
    if(match[3]){node(match[4],match[5]);edges.push({id:uid(),from:match[1],to:match[4],dashed:match[3]==="-.->",label:""})}
  }
  if(nodes.length&&nodes.length<=80)return {nodes,edges,variant:header[1]==="LR"?"flow":"stack"};
}
export function flowSource(e:Item){
  if(e.edges.some(l=>l.label||l.target)||e.nodes.some(n=>/["\n[\]<>]/.test(n.label)))throw Error("경로 지정, 연결선 문구 또는 특수문자가 있어 원본 도식으로 유지합니다.");
  const ids=new Map(e.nodes.map((n,i)=>[n.id,"N"+i]));
  return ["flowchart "+(e.variant==="stack"?"TB":"LR"),...e.nodes.map(n=>ids.get(n.id)+'["'+n.label+'"]'),...e.edges.map(l=>ids.get(l.from)+(l.dashed?" -.-> ":" --> ")+ids.get(l.to))].join("\n");
}
export function diagramPanel(ui:UI,root:HTMLElement,original:Item,save:(e:Item)=>void){
  const e=clone(original);const {row,button,el,input,modal,select}=ui;
  const {panel,close}=modal(root,"다이어그램 편집");
  const cols=el(panel,"div","dataGrid"),tools=el(cols,"div","stack"),preview=el(cols,"div");
  const source=slide();source.items=[e];const redraw=()=>{
    const view=clone(source);Object.assign(view.items[0],{x:2,y:2,w:96,h:96});
    preview.replaceChildren(markup(root.ownerDocument,renderSlide(view,()=>"","detail")));
  };
  let first=e.nodes[0]?.id??"",last=e.nodes[1]?.id??first;
  function controls(){
    tools.replaceChildren();
    if(e.kind==="mermaid"){
      const code=el(tools,"textarea","code");code.value=e.text;code.setAttribute("aria-label","Mermaid 원본");code.oninput=()=>{e.text=code.value;redraw()};
      button(tools,"단순 흐름도를 노드로 편집",()=>{
        const parsed=parseFlow(e.text);if(!parsed)throw Error("단순 LR / TB 흐름도만 지원합니다. 이 도식은 코드로 편집할 수 있습니다.");
        Object.assign(e,parsed);e.kind="graph";arrangeNodes(e,e.variant);first=e.nodes[0].id;last=e.nodes.at(-1)!.id;controls();
      });
    }else{
      const top=row(tools);
      button(top,"노드 +",()=>{const id=uid();e.nodes.push({id,label:"새 단계",x:48,y:80});last=id;controls()});
      button(top,"가로 정렬",()=>{e.variant="flow";arrangeNodes(e,"flow");controls()});
      button(top,"세로 정렬",()=>{e.variant="stack";arrangeNodes(e,"stack");controls()});
      button(top,"Mermaid 코드",()=>{e.text=flowSource(e);e.kind="mermaid";controls()});
      for(const n of e.nodes){
        const line=row(tools);
        const field=input(line,n.label,"노드 이름");field.oninput=()=>{n.label=field.value;redraw()};
        input(line,n.color??"#106d76","노드 색",v=>{n.color=v;redraw()},"color");
        button(line,"삭제",()=>{
          if(e.nodes.length<=1)throw Error("마지막 노드입니다.");
          e.nodes=e.nodes.filter(a=>a.id!==n.id);e.edges=e.edges.filter(l=>l.from!==n.id&&l.to!==n.id);
          e.edges=e.edges.filter(l=>!l.target||e.edges.some(b=>b.id===l.target));first=e.nodes[0].id;last=e.nodes.at(-1)!.id;controls();
        });
      }
      const names=Object.fromEntries(e.nodes.map(n=>[n.id,n.label]));
      const connect=row(tools);
      select(connect,"시작 노드",names,first,v=>first=v);
      select(connect,"도착 노드",names,last,v=>last=v);
      button(connect,"연결",()=>{if(first===last)throw Error("다른 노드를 선택하세요.");e.edges.push({id:uid(),from:first,to:last,dashed:false,label:""});controls()});
      for(const l of e.edges){
        const line=row(tools);el(line,"small","",names[l.from]+" → "+names[l.to]);
        const label=input(line,l.label,"연결선 문구");label.oninput=()=>{l.label=label.value;redraw()};
        button(line,l.dashed?"점선":"실선",()=>{l.dashed=!l.dashed;controls()});
        button(line,"반전",()=>{[l.to,l.from]=[l.from,l.to];controls()});
        button(line,"삭제",()=>{e.edges=e.edges.filter(x=>x.id!==l.id&&x.target!==l.id);controls()});
        if(l.target||e.variant==="moderation")select(line,"조절 대상 경로",{"":"노드에 연결",...Object.fromEntries(e.edges.filter(x=>x!==l&&!x.target).map(x=>[x.id,names[x.from]+" → "+names[x.to]]))},l.target??"",v=>{l.target=v||undefined;redraw()});
      }
    }
    redraw();
  }
  controls();
  button(panel,"도식 적용",()=>{if(preview.querySelector(".unfit"))throw Error("도식 문법을 확인하세요.");save(e);close()},"primary");
}
