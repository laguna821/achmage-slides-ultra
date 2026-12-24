import type {UI} from "./ui";
import {clone,type Item,type Slide} from "./model";
import type {GraphStyle} from "./advanced";
import {dataProfile} from "./design";
import {markup,renderSlide} from "./render";

export const horizontal=(k:string)=>["bar","bullet","barRace","dumbbell","lollipop"].includes(k);
export function domainIssue(e:Item){
  const t=e.chartStyle,k=e.chart;
  if(!t||!k||e.kind!=="chart"||!horizontal(k)&&!["line","slope"].includes(k))return "";
  const p=dataProfile(e);if(!p)return "";
  const cols=[p.cols.value,p.cols.target,p.cols.before].filter((i):i is number=>i!==undefined);
  const values=cols.flatMap(i=>p.numbers[i]??[]);if(horizontal(k))values.push(0);
  if(!values.length)return "";
  const min=Math.min(...values),max=Math.max(...values);
  if((t.lo??min)>min||(t.hi??max)<max)return "원자료가 잘립니다. 최솟값 "+min+"부터 최댓값 "+max+"까지 포함하세요.";
  const d=(t.hi??max)-(t.lo??min);
  if((t.lo!=null||t.hi!=null)&&d<=0)return "최댓값을 최솟값보다 크게 지정하세요.";
  if(t.step!=null&&(t.step<=0||t.step>d||d/t.step>40))return "눈금은 1~40구간으로 표시할 수 있게 간격을 바꾸세요.";
  return "";
}
export function chartPanel(ui:UI,root:HTMLElement,original:Item,s:Slide,url:(key:string)=>string,save:(e:Item)=>void){
  const {panel,close}=ui.modal(root,"차트 세부 설정");
  const {el,row,input,button,select}=ui;
  const e=clone(original),k=e.chart!;
  const line=k==="line"||k==="slope",h=horizontal(k);
  const slices=["pie","waffle","donut","segmented","radialBar"].includes(k);
  const profile=dataProfile(e),column=profile?.cols.group??profile?.cols.label??0;
  const series=Array.from(new Set(e.rows.slice(1).map(r=>r[column])));
  const duo=el(panel,"div","edit-duo"),p=el(duo,"div","color-preview"),preview=el(p,"div");
  const status=el(p,"div","range-label");status.setAttribute("aria-live","polite");
  const fields=el(duo,"div","edit-fields");
  const foot=row(panel);
  let t:GraphStyle=e.chartStyle??={};
  function draw(){
    const msg=domainIssue(e);
    status.textContent=msg||"원본 데이터는 그대로 유지됩니다.";status.classList.toggle("warn",!!msg);apply.disabled=!!msg;
    if(msg)return;
    const page={...s,items:[{...e,hidden:false,x:4,y:6,w:92,h:88,rotation:0}]};
    preview.replaceChildren(markup(root.ownerDocument,renderSlide(page,url,"stylechart")));
    if(preview.querySelector(".unfit")){status.textContent="이 설정으로는 차트를 그릴 수 없습니다.";apply.disabled=true}
  }
  function field(name:string,key:keyof GraphStyle,mode:"text"|"number"|"color"|"checkbox"|"select",fallback:string|number|boolean="",min=0,max=100,values:Record<string,string>={}){
    const label=el(fields,"label","option",name);
    const value=t[key]??fallback;
    const update=(v:unknown)=>{if(v==="")delete t[key];else Object.assign(t,{[key]:v});draw()};
    if(mode==="select"){select(label,name,values,String(value),update);return}
    const f=input(label,String(value),name,undefined,mode);
    if(mode==="checkbox"){f.checked=!!value;f.onchange=()=>update(f.checked);return}
    if(mode==="number"){f.min=String(min);f.max=String(max);f.step="any";f.placeholder="자동"}
    if(mode==="text")f.maxLength=128;
    f.oninput=()=>{if(f.validity.valid)update(mode==="number"&&f.value!==""?Number(f.value):f.value)};
    f.onchange=()=>{if(!f.validity.valid){f.value=String(t[key]??fallback);draw()}};
  }
  const section=(name:string)=>el(fields,"h3","",name);
  function options(){
    fields.replaceChildren();
    section("제목");
    field("차트 제목","name","text");field("제목 숨기기","hideTitle","checkbox",false);
    field("제목 크기","titleSize","number",18,8,72);field("제목 색","titleColor","color",s.scene?.ink??e.color);
    field("제목 정렬","titleAlign","select","center",0,0,{left:"왼쪽",center:"가운데",right:"오른쪽"});
    if(h||line){
      section("축과 격자");
      field("가로축 제목","axisX","text");field("세로축 제목","axisY","text");
      el(fields,"small","",h?"가로축 수치에는 0이 포함됩니다.":"비워 두면 시점별 수치에 맞춥니다.");
      field("최솟값","lo","number","",-1e16,1e16);field("최댓값","hi","number","",-1e16,1e16);field("눈금 간격","step","number","",.000001,1e16);
      field("눈금 글자","axisSize","number",16,6,48);field("눈금 각도","angle","number",0,-90,90);
      field("격자선","grid","select",h?"none":"solid",0,0,{none:"없음",solid:"실선",dashed:"파선",dotted:"점선"});
      field("격자선 색","gridColor","color","#cbd5df");field("격자선 굵기","gridWidth","number",1.5,0,10);
    }
    if(slices||line&&series.length>1){
      section("범례");
      const choices:Record<string,string>={auto:"자동",none:"숨김",top:"위",bottom:"아래"};
      if(k!=="segmented"){choices.left="왼쪽";choices.right="오른쪽"}
      field("범례 위치","legend","select","auto",0,0,choices);
      field("순서 뒤집기","legendOrder","checkbox",false);field("범례 크기","legendSize","number",18,6,48);
      series.slice(0,500).forEach((label,i)=>{
        const node=el(fields,"label","option",label);
        const f=input(node,t.names?.[i]??"",(i+1)+"번째 범례 이름");f.maxLength=128;
        f.oninput=()=>{t.names??=series.slice(0,500).map(()=>"");t.names[i]=f.value;draw()};
      });
    }
    section("항목 강조");
    select(fields,"강조할 항목",{"":"모두 표시",...Object.fromEntries(e.rows.slice(1).map((r,i)=>[e.rowIds[i+1],(i+1)+" · "+r[0].slice(0,35)]))},e.focus??"",v=>{e.focus=v||undefined;draw()});
    section("레이블과 모양");
    const position:Record<string,string>={auto:"자동",none:"숨김"};
    if(h||line){position.inside="안쪽";position.outside="바깥쪽"}
    field("레이블 위치","label","select","auto",0,0,position);
    field("레이블 크기","labelSize","number",21,6,64);
    if(h||line||slices){field("소수 자릿수","precision","number","",0,8);field("천 단위 구분","comma","checkbox",false);field("표시 단위","unit","text")}
    if(["bar","barRace","waffle","treemap"].includes(k))field("모서리","radius","number",5,0,30);
    if(k==="waffle")field("칸 간격","gap","number",6,0,28);
    if(k==="bar"||k==="barRace")field("막대 간격 %","gap","number",39,0,80);
    if(line||h&&k!=="lollipop"&&k!=="dumbbell")field(line?"선 굵기":"막대 두께","weight","number","",.1,32);
    if(line||k==="lollipop")field("점 크기","dots","number",7,1,30);
    if(line)field("점선","dash","checkbox",false);
    if(k==="donut"){field("가운데 문구","center","text");field("고리 두께 %","ring","number",35,5,95)}
    if(k==="treemap")field("그룹 제목 숨기기","noGroup","checkbox",false);
    draw();
  }
  button(foot,"차트 초기화",()=>{delete e.focus;t=e.chartStyle={};options()});
  const apply=button(foot,"차트 설정 적용",()=>{if(!Object.keys(t).length)delete e.chartStyle;save(e);close()},"primary");
  options();
}
