import { clone,type Item,type Slide } from "./model";
import { markup,renderSlide } from "./render";
import type { UI } from "./ui";
import { dataProfile } from "./design";

export function formatPanel(ui:UI,root:HTMLElement,source:Item,page:Slide,url:(key:string)=>string,save:(e:Item)=>void){
  const {el,modal,row,button,input,select}=ui;
  const {panel,close}=modal(root,"색상 편집");
  const e=clone(source),tones=e.tones??{};
  e.tones=tones;
  const wrap=el(panel,"div","color-layout"),preview=el(wrap,"div","color-preview"),fields=el(wrap,"div","color-fields");
  const chart=e.kind==="chart",table=e.kind==="table";
  function paint(){
    const sample={...page,items:[{...e,x:5,y:6,w:90,h:88,rotation:0,hidden:false}]};
    preview.replaceChildren(markup(root.ownerDocument,renderSlide(sample,url,"colour")));
  }
  function swatch(parent:HTMLElement,key:string,label:string,fallback:string){
    const line=row(parent);line.classList.add("swatch");
    const current=()=>tones[key]??fallback;
    const picker=input(line,current(),label,undefined,"color");
    el(line,"span","grow",label);
    const hex=input(line,current(),label+" HEX");hex.maxLength=7;hex.spellcheck=false;
    function update(v:string){
      if(!/^#[0-9a-f]{6}$/i.test(v)){hex.setAttribute("aria-invalid","true");return}
      hex.removeAttribute("aria-invalid");picker.value=v;hex.value=v;tones[key]=v;paint();
    }
    picker.oninput=()=>update(picker.value);picker.onchange=picker.oninput;
    hex.oninput=()=>update(hex.value.startsWith("#")?hex.value:"#"+hex.value);
    hex.onchange=()=>{hex.value=current();hex.removeAttribute("aria-invalid")};
    button(line,"↺",()=>{delete tones[key];hex.value=picker.value=current();hex.removeAttribute("aria-invalid");paint()}).setAttribute("aria-label",label+" 초기화");
  }
  const palettes=[["청록·산호",page.accent,"#e4774f","#357eaa","#c59830","#886cb7"],["바다","#0e7490","#2563eb","#14b8a6","#38bdf8","#64748b"],["선명하게","#0072b2","#e69f00","#009e73","#cc79a7","#d55e00"]];
  const series=["series-1","series-2","series-3","series-4","series-muted"];
  function controls(){
    fields.replaceChildren();
    if(chart||table){
      el(fields,"h3","","빠른 팔레트");const options=row(fields);
      for(const [label,...values] of palettes){
        const b=button(options,label,()=>{
          tones.accent=values[0];tones.key=values[1];series.forEach((k,i)=>tones[k]=values[i]);paint();controls();
        });
        const dots=el(b,"span","dots");
        for(const v of values)el(dots,"i").style.setProperty("--dot",v);
      }
    }
    if(e.rowIds.length>1&&(chart||table)){
      el(fields,"h3","",table?"행별 배경색":"항목별 색상");
      const names=Object.fromEntries(e.rowIds.slice(1).map((id,i)=>[id,(i+1)+". "+e.rows[i+1].slice(0,2).join(" · ").slice(0,52)]));
      const current=select(fields,"색상을 바꿀 행",names,e.rowIds[1]);
      const group=el(fields,"div","swatch-rows");
      const refresh=()=>{
        group.replaceChildren();
        const id=current.value;
        swatch(group,"row-"+id,table?"이 행 배경":"이 항목",tones.accent??page.accent);
      };
      current.onchange=refresh;refresh();
      if(chart)el(fields,"small","","한 행을 나타내는 점·막대·영역과 범례에 적용합니다. 여러 행을 잇는 선은 계열 색을 사용하세요.");
    }
    el(fields,"h3","","기본 색상");
    swatch(fields,"accent",table?"머리글·강조":"기본 강조",page.accent);
    swatch(fields,"ink","글자·축",page.scene?.ink??e.color);
    swatch(fields,"key","수치·보조 강조","#cf6542");
    if(chart||table)swatch(fields,"border","구분선","#cbd5df");
    if(table){
      swatch(fields,"head-ink","머리글 글자","#ffffff");
      swatch(fields,"stripe","교차 행",page.paper);
    }
    if(chart){
      swatch(fields,"inside","영역 안 글자",page.paper);
      el(fields,"h3","","계열 색상");
      const p=dataProfile(e),group=p?.cols.parent??p?.cols.group;
      const names=group===undefined?[]:Array.from(new Set(e.rows.slice(1).map(r=>r[group])));
      series.forEach((k,i)=>swatch(fields,k,names[i]?.slice(0,16)||"계열 "+(i+1),palettes[0][i+1]));
    }
    if(e.kind==="graph")swatch(fields,"node-text","노드 글자","#ffffff");
  }
  controls();paint();
  const foot=row(panel);
  button(foot,"전체 색상 초기화",()=>{for(const k of Object.keys(tones))delete tones[k];controls();paint()});
  button(foot,"색상 적용",()=>{if(!Object.keys(tones).length)delete e.tones;save(e);close()},"primary");
}
