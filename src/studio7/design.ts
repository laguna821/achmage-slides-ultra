import { place } from "../v3/geography";
import { chartNames, numeric, profile,isWholeHeader, type ChartKind } from "../v3/profile";
import { chooseVisuals } from "../v3/selection";
import { alternatives,chartTypes,explicitTypes,recipes } from "../v3/selectionIndex";
import { grids,examples,templates,routes,sampleCharts,sampleDiagrams } from "./catalog.generated";
import { validateSlide,clone,createElement,layout,updateDataset,uid,type Item,type Slide,type Kind } from "./model";

export const tables=Object.fromEntries(examples.filter(p=>p[0].startsWith("table-")).map(p=>[p[0].slice(6),p[2]]));
const share=new Set<ChartKind>(["pie","waffle","segmented","donut"]);
const graphTypes:Record<string,string>={
  flow:"순서도 · 가로 흐름",stack:"순서도 · 세로 흐름",cycle:"단계 순환",branch:"분기 · 결정",tree:"계층도 · 조직도",mind:"마인드맵",
  mediation:"매개효과 모형",parallel:"병렬 매개모형",serial:"순차 매개모형",moderation:"조절효과 모형",study:"실험 절차 · 무작위 배정",
};
export const listDiagrams=["flow","stack","cycle","tree","mind"];
const listTypes:Record<string,string>={cards:"카드 나열",compare:"두 가지 비교",steps:"단계별 과정",timeline:"시간 순서",matrix:"사분면 2×2",vertical:"세로 목록",numbers:"핵심 숫자",quote:"인용문",swot:"SWOT 네 가지",pyramid:"피라미드",cycle:"순환 구조"};
const tableSamples:Record<string,string>={
  "base-numeric":"항목|값\n가|32\n나|43\n다|25","before-after":"구분|이전|이후\n가|42|58\n나|54|65","delta-arrows":"항목|전기|당기|증감\n제품 A|45|53|+8\n제품 B|51|48|-3",
  "feature-check":"기능|기본|고급\n표 편집|✓|✓\n협업|—|✓","benchmark-matrix":"모델|검사 A|검사 B\n모델 1|78|88\n모델 2|80|75",
  "booktabs-text":"변수|정의|범위\n변수 A|정의 입력|범위 입력\n변수 B|정의 입력|범위 입력",
  "calendar-month":"일|월|화|수|목|금|토\n|1|2|3|4|5|6\n7|8|9|10|11|12|13\n14|15|16|17|18|19|20\n21|22|23|24|25|26|27\n28|29|30|31|||",
  changelog:"날짜|버전|변경 내용\n1월|1.0|초안\n2월|1.1|수정", "checklist-status":"항목|상태|담당\n기획|완료|가\n검토|진행|나",
  "financial-subtotals":"계정|예산|실적|차이\n제작|70|60|-10\n운영|30|40|+10\n합계|100|100|0",
  "gantt-grid":"과정|1주|2주|3주|4주\n분석|■|■||\n검토||■|■|\n발표||||■",
  glossary:"용어|영문|뜻\n설계|Design|설명 입력\n분석|Analysis|설명 입력",
  "period-summary":"지표|1분기|2분기|3분기\n방문|20|24|36\n신청|10|15|30","pivot-totals":"부서|A|B|합계\n기획|5|10|15\n설계|4|6|10\n합계|9|16|25",
  "pricing-plans":"구분|기본|프로\n월 금액|무료|10,000원\n저장 공간|1GB|10GB",
  "quote-invoice":"항목|수량|단가|금액\n항목 A|2|30|60\n항목 B|1|40|40\n합계|||100",
  raci:"업무|담당자 A|담당자 B|담당자 C\n실행|R|A|C\n검토|I|R|A",
  "risk-register":"위험|가능성|영향|점수|대응|담당\n지연|3|2|6|일정 조정|가\n누락|2|2|4|재검토|나",
  scoreboard:"팀|1회|2회|합계|순위\nA|30|25|55|1\nB|24|25|49|2",
  "scorecard-rag":"분야|목표|실적|상태\n가|20|22|양호\n나|30|25|주의\n다|50|20|위험",
  sources:"번호|자료명|출처\n1|자료 A|출처 입력\n2|자료 B|출처 입력","spec-sheet":"사양|값|단위\n폭|100|mm\n높이|70|mm",
  "survey-distribution":"항목|동의|보통|반대\n항목 1|50%|30%|20%\n항목 2|45%|40%|15%",
  timetable:"시간|세션 A|세션 B\n10:00|발표|실습\n11:00|토론|질문",
  "top-n-detail":"순위|항목|값|변동\n1|가|90|+1\n2|나|75|-1\n3|다|60|0",
  "tree-rollup":"항목|금액\n제작|80\n  기획|30\n  촬영|50\n운영|20\n합계|100",
  "funnel-steps":"단계|인원|이탈\n방문|100|—\n신청|80|20\n수료|65|15",
  "band-header-options":"기준|선택 A|선택 B\n장점|내용 1|내용 2\n단점|내용 3|내용 4",
  "2x2":"조건|수준 A|수준 B\n집단 1|조건 1|조건 2\n집단 2|조건 3|조건 4",
  "2x3":"조건|수준 A|수준 B|수준 C\n집단 1|조건 1|조건 2|조건 3\n집단 2|조건 4|조건 5|조건 6",
};
export function dataProfile(e:Item) {
  const [head,...rows]=e.rows;
  if(!head||!rows.length)return;
  const p=profile(head,rows,e.roles,place);if(!p)return;
  const v=p.cols.value;
  if(v!==undefined&&p.cols.label!==undefined){
    const numbers=p.numbers[v],sum=numbers.reduce((a,b)=>a+b,0);
    const labels=new Set(rows.map(r=>r[p.cols.label!]));
    const precision=rows.map(r=>r[v].trim().replace(/%$/,"").split(".")[1]?.length??0);
    const tolerance=Math.min(.5,precision.reduce((n,d)=>n+.5*10**-d,0));
    const common=e.whole??isWholeHeader(head[v]);
    const valid=common&&rows.length>=2&&labels.size===rows.length&&numbers.length===rows.length&&
      numbers.every(n=>n>=0&&n<=100)&&Math.abs(sum-100)<=tolerance+1e-8&&
      (p.unit[v]==="%"||!p.unit[v])&&p.metrics.length===1&&head.length===2;
    p.candidates=p.candidates.filter(c=>!share.has(c.kind));
    if(valid)for(const k of share)if(k!=="waffle"||numbers.every(Number.isInteger))
      p.candidates.push({kind:k,score:94,task:"구성",reason:"같은 전체 대비 구성비"});
  }else p.candidates=p.candidates.filter(c=>!share.has(c.kind));
  return p;
}
export function compatible(e:Item,k:ChartKind) {
  const p=dataProfile(e);
  return p?.candidates.some(c=>c.kind===k)?p:undefined;
}
export function recommend(e:Item){
  const p=dataProfile(e);if(!p)return [];
  const order=chooseVisuals(p,p.candidates,"","combined").ordered.map(c=>c.kind);
  return Array.from(new Set([...order,...p.candidates.map(c=>c.kind)]));
}
const portion="같은 전체를 나눈 비율을 입력하세요. 합계 100%가 기준이며 표시 자릿수에 따른 반올림 오차만 허용합니다.";
const hierarchy="상위 그룹과 겹치지 않는 고유한 항목명, 0 이상의 수량을 넣으세요. 합계 100% 제한은 없습니다.";
const timelineHint="시점을 오래된 순서로 한 줄씩 넣고 값의 단위를 맞추세요.";
const panelHint="같은 항목과 시점의 조합은 한 번만 입력하세요. 시점별로 같은 항목을 유지하세요.";
const targetHint="실적과 목표의 단위를 맞추고 목표에는 양수를 넣으세요. 합계 100% 제한은 없습니다.";
const graphHint="출발과 도착은 달라야 합니다. 이동량에는 0 이상의 수를 입력하세요.";
const scatterHint="한 행이 관측값 하나입니다. 가로축과 세로축에 쓸 두 수치를 입력하세요.";
const sampleHint="집단 이름을 반복해 각 관측값을 한 줄씩 넣으세요. 평균만으로는 분포를 알 수 없습니다.";
const regionHint="인식되는 지역명을 일관되게 사용하고 지역별 수량을 한 번씩 넣으세요.";
const chartHelp:Record<ChartKind,string>={
  pie:portion,donut:portion,segmented:portion,waffle:"한 칸이 1%입니다. 같은 전체를 나눈 정수 비율의 합계가 정확히 100%여야 합니다.",
  treemap:hierarchy,sunburst:hierarchy,tree:"상위 그룹과 항목을 구분하세요. 항목명은 반복하거나 상위 그룹 이름과 겹치면 안 됩니다.",
  bar:"서로 다른 이름과 같은 단위의 값을 두 행 이상 넣으세요. 비율의 합은 자유롭습니다.",lollipop:"항목별로 같은 단위의 값을 입력하세요. 이름은 중복하지 마세요.",
  pareto:"항목별 수량을 입력하세요. 누적 기여율은 수량에서 계산합니다.",funnel:"첫 열 이름은 ‘단계’로 두고 위에서부터 수량이 늘어나지 않게 입력하세요.",
  line:timelineHint,area:timelineHint,sparkline:timelineHint,stream:panelHint,horizon:panelHint,sparkTable:panelHint,barRace:panelHint,
  gauge:"한 항목의 실적과 목표만 한 행에 입력하세요. "+targetHint,bullet:targetHint,radialBar:targetHint,
  slope:"두 시점의 값을 같은 행에 같은 단위로 입력하세요.",dumbbell:"항목마다 비교할 두 값을 같은 단위로 넣으세요.",
  waterfall:"증감 열에는 누계 대신 단계별로 늘거나 줄어든 값을 부호와 함께 넣으세요.",
  network:"한 줄에 서로 다른 출발과 도착을 넣으세요. 수량이 있으면 같은 단위를 사용하세요.",
  sankey:graphHint,chord:graphHint+" 반대 방향으로 돌아오는 행도 필요합니다.",flowMap:graphHint+" 출발과 도착에 인식되는 지역명을 사용하세요.",
  heatmap:"두 분류가 만나는 칸마다 수치 하나를 입력하세요.",marimekko:"두 범주의 조합별 수량을 넣으세요. 비중은 수량으로 계산합니다.",
  bump:"순위 열에는 1부터 시작하는 정수를 넣으세요. "+panelHint,radar:"각 항목에 같은 평가 기준을 반복하고 점수 단위를 통일하세요.",
  box:sampleHint,ridgeline:sampleHint,beeswarm:sampleHint,histogram:"빈도표가 아닌 개별 관측값을 같은 단위로 한 줄씩 입력하세요.",
  bubble:scatterHint+" 크기 열에는 양수를 넣으세요.",scatter:scatterHint,parallel:"항목마다 여러 수치 열을 나란히 입력하세요. 열마다 단위를 통일하세요.",
  calendar:"날짜를 연-월-일 형식으로 넣고 날짜별 수량을 입력하세요.",skyline:"시점별 실적과 전체 값을 같은 단위로 입력하세요. 실적은 전체를 넘을 수 없습니다.",
  candlestick:"각 시점의 시가·종가는 저가 이상, 고가 이하여야 합니다.",timeline:"시작일과 종료일은 연-월-일로 넣으세요. 종료일은 시작일보다 빠를 수 없습니다.",
  tileMap:regionHint,choropleth:regionHint,symbolMap:"위도는 −90~90, 경도는 −180~180 범위입니다. 규모에 쓸 수량도 넣으세요.",
  cohort:"가입 시점과 경과 기간을 구분하세요. 각 집단의 잔존율은 따로 계산하며 합계 100% 제한은 없습니다."
};
const tableTips:Record<string,string>={
  "base-numeric":"첫 열에는 항목명, 다음 열에는 숫자를 넣으세요. 막대는 각 열의 가장 큰 절댓값을 기준으로 그립니다. 합계 제한은 없습니다.",
  "booktabs-text":"변수마다 한 행을 쓰고 정의와 범위를 구분하세요. 숫자와 설명을 섞어도 됩니다.",
  "band-header-options":"첫 열에는 비교 기준, 첫 행에는 선택지를 적고 각 칸에 해당 내용을 채우세요.",
  changelog:"변경한 날짜, 버전, 변경 내용을 한 행에 적으세요. 입력한 순서대로 표시됩니다.",
  "financial-subtotals":"예산과 실적의 단위를 통일하세요. 차이와 소계·합계는 직접 계산한 값을 입력합니다.",
  glossary:"한 행에 한 용어를 넣고 영문명과 뜻을 나누어 적으세요. 영문명이 없으면 비워 두세요.",
  "period-summary":"첫 행에 기간을 순서대로 놓고 각 지표를 한 행에 넣으세요. 막대는 열별로 비교합니다.",
  "pricing-plans":"열마다 요금제 하나, 행마다 비교 항목 하나를 적으세요. 가격은 통화와 결제 주기를 함께 표시하세요.",
  "quote-invoice":"수량과 단가를 적고 항목별 금액과 마지막 합계를 직접 입력하세요. 자동 계산되지 않습니다.",
  raci:"업무별로 담당자 칸에 R(실행), A(최종 책임), C(협의), I(공유)를 넣으세요.",
  scoreboard:"팀별 점수를 회차마다 적으세요. 합계와 순위는 자동 계산되지 않으니 함께 입력하세요.",
  sources:"자료마다 한 행을 쓰고 본문의 인용 번호와 같은 번호, 자료명, 출처를 넣으세요.",
  "spec-sheet":"사양마다 값과 단위를 나눠 적으세요. 단위가 다른 항목도 한 표에 넣을 수 있습니다.",
  timetable:"첫 열에는 시간을, 첫 행에는 세션이나 장소를 입력하세요. 일정이 없는 칸은 비워 두세요.",
  "top-n-detail":"원하는 순서로 항목을 넣고 순위와 변동을 직접 적으세요. 값에 따라 자동 정렬되지 않습니다.",
  "before-after":"이전과 이후 값을 같은 단위로 나란히 넣으세요.","delta-arrows":"마지막 열의 증감값 부호에 따라 화살표가 바뀝니다.",
  "feature-check":"기능별 지원 여부를 ✓, ×, — 등으로 표시하세요.","benchmark-matrix":"진한 칸은 해당 열에서 큰 수치입니다.",
  "calendar-month":"첫 줄에는 요일을, 다음 줄부터는 한 주씩 넣으세요.","checklist-status":"완료·진행·지연처럼 상태를 입력하면 색으로 구분됩니다.",
  "gantt-grid":"일정에 해당하는 칸에 글자를 넣고 나머지는 비워 두세요.","risk-register":"위험 점수가 6 이상이면 경고색으로 표시됩니다.",
  "survey-distribution":"같은 질문의 응답 비율을 한 행에 넣으세요. 표에서는 합계를 강제하지 않습니다.",
  "tree-rollup":"공백으로 하위 항목을 들여쓰고 소계와 합계를 직접 입력하세요.","pivot-totals":"합계와 소계는 직접 입력하세요. 마지막 열을 강조합니다.",
  "funnel-steps":"진행 순서대로 단계를 쓰고 이탈 인원을 직접 넣으세요.","scorecard-rag":"양호·주의·위험을 입력하면 상태별 색이 표시됩니다.",
  "2x2":"두 요인의 두 수준을 각각 행과 열에 배치하고 본문 네 칸에 조건을 넣으세요.","2x3":"두 수준은 행, 세 수준은 열에 배치하고 본문 여섯 칸에 조건을 넣으세요."
};
export function guideFor(kind:"chart"|"table",id:string){
  if(kind==="chart"&&Object.hasOwn(chartNames,id)){
    const k=id as ChartKind;
    return {name:chartNames[k],rule:chartHelp[k],columns:sampleCharts[k][0].join(" · ")};
  }
  return {name:tables[id]??(id==="2x2"?"2×2 요인 설계":id==="2x3"?"2×3 요인 설계":"표"),
    rule:tableTips[id]??"맨 위는 열 이름, 아래는 항목입니다. 수치와 합계는 입력한 그대로 표시됩니다.",
    columns:(tableSamples[id]??"").split("\n")[0].split("|").join(" · ")};
}
export function feedbackFor(e:Item){
  if(e.kind!=="chart"||!e.chart)return {ok:true,message:"행과 열을 선택해 이동하거나 색을 지정할 수 있습니다."};
  const k=e.chart,ok=!!compatible(e,k),rows=e.rows.slice(1);
  const issue=(message:string)=>({ok,message});
  if(share.has(k)){
    if(e.rows[0]?.length!==2||rows.length<2)return issue("항목과 비율 두 열, 본문 두 행 이상이 필요합니다.");
    const column=e.roles?.indexOf("value")===0?0:1;
    const numbers=rows.map(r=>numeric(r[column]??""));
    const bad=numbers.findIndex(n=>!n||n.n<0||n.n>100);
    if(bad>=0)return issue((bad+2)+"행의 비율을 0~100 사이 숫자로 입력하세요.");
    const values=numbers.map(n=>n!.n);
    const sum=Math.round(values.reduce((a,b)=>a+b,0)*1e6)/1e6;
    const delta=Math.round((100-sum)*1e6)/1e6;
    const status="현재 합계 "+sum+"%"+(delta&&!ok?" · "+Math.abs(delta)+"%p "+(delta>0?"부족":"초과"):"");
    if(ok)return issue(status+(delta?" · 반올림 범위 안입니다.":" · 적용할 수 있습니다."));
    if(k==="waffle"&&values.some(n=>!Number.isInteger(n)))return issue(status+" · 소수는 도넛이나 구성비 차트를 이용하세요.");
    if(e.whole===false||e.whole===undefined&&!isWholeHeader(e.rows[0][column]))return issue(status+" · 같은 전체를 나눈 값이면 ‘비율의 기준’에서 확인하세요. 집단별 응답률은 막대 비교가 적합합니다.");
    if(new Set(rows.map(r=>r[1-column])).size!==rows.length)return issue(status+" · 중복된 항목명을 구분하세요.");
    return issue(status+(delta?" · 값을 조정하거나 표로 저장하세요.":" · 열 역할과 단위(% 또는 숫자)를 통일하세요."));
  }
  if(ok)return issue("현재 데이터로 그릴 수 있습니다.");
  const blank=rows.findIndex(r=>r.some(t=>!t.trim()));
  if(blank>=0)return issue((blank+2)+"행에 빈칸이 있습니다. 필요한 값을 채워 주세요.");
  if(k==="treemap"||k==="sunburst"||k==="tree"){
    const labels=rows.map(r=>r[1]);
    if(new Set(labels).size<labels.length||rows.some(r=>labels.includes(r[0])))return issue("항목명은 서로 달라야 하며 상위 그룹명과도 구분해야 합니다.");
    return issue("값의 단위와 상위·항목 열을 확인하세요. 면적에는 0보다 큰 값이 하나 이상 필요합니다.");
  }
  return issue("입력한 값으로 그릴 수 없습니다. 예시 열과 단위를 맞추거나 표로 저장하세요.");
}
export function chartReason(k:ChartKind){return chartHelp[k]+" 예시 열 · "+guideFor("chart",k).columns}
export function graph(kind:string) {
  const e=createElement("graph","",kind);
  const spec:Record<string,[string,string]>={
    mediation:["독립변인|매개변인|종속변인","01 12 02"],serial:["독립변인|매개 1|매개 2|종속변인","01 12 23"],
    parallel:["독립변인|매개 1|매개 2|종속변인","01 02 13 23"],moderation:["독립변인|종속변인|조절변인","01"],
    study:["참여자|무작위 배정|조건 A|조건 B|측정","01 12 13 24 34"],
    cycle:["계획|실행|확인|개선","01 12 23 30"],tree:["상위 개념|항목 A|항목 B|항목 C","01 02 03"],
    mind:["중심|항목 A|항목 B|항목 C|항목 D","01 02 03 04"],branch:["질문|선택 A|선택 B","01 02"],
  };
  const [labels,links]=spec[kind]??["시작|과정|결과","01 12"];
  e.nodes=labels.split("|").map(label=>({label,id:uid(),x:0,y:0}));
  e.edges=links.split(" ").map(t=>({id:uid(),from:e.nodes[+t[0]].id,to:e.nodes[+t[1]].id,label:"",dashed:false}));
  if(kind==="moderation")e.edges.push({id:uid(),from:e.nodes[2].id,to:e.nodes[1].id,dashed:true,label:"",target:e.edges[0].id});
  arrangeNodes(e,kind);return e;
}
export function arrangeNodes(e:Item,kind:string) {
  const n=e.nodes.length;
  const pos:Record<string,number[][]>={
    moderation:[[17,68],[83,68],[50,22]],parallel:[[14,50],[50,22],[50,78],[86,50]],
    study:[[12,50],[37,50],[62,22],[62,78],[88,50]],mediation:[[15,70],[50,24],[85,70]],
  };
  e.nodes.forEach((p,i)=>{
    const r=2*Math.PI*i/n-Math.PI/2,offset=(j:number,total:number)=>total<2?50:14+72*j/(total-1);
    const [x,y]=pos[kind]?.[i]??(kind==="stack"?[50,offset(i,n)]:kind==="cycle"?[50+34*Math.cos(r),50+33*Math.sin(r)]:
      ["tree","branch"].includes(kind)?i?[offset(i-1,n-1),74]:[50,22]:
      kind==="mind"?i?[50+35*Math.cos((i-1)*2*Math.PI/(n-1)),50+35*Math.sin((i-1)*2*Math.PI/(n-1))]:[50,50]:[offset(i,n),50]);
    p.x=x;p.y=y;
  });
}
export type Choice={id:string;name:string;kind:Kind|"layout";terms:string;reference?:boolean;hint?:string};
const choices:Choice[]=[];
function add(kind:Choice["kind"],values:Record<string,string>,extra=""){
  for(const [id,name] of Object.entries(values))choices.push({kind,id,name,terms:[id,name,extra].join(" ")});
}
add("list",listTypes,"목록 항목 카드");add("text",{normal:"텍스트",title:"제목",source:"출처 · 각주"});
add("shape",{rectangle:"사각형",ellipse:"원형",arrow:"화살표",line:"구분선",callout:"말풍선",diamond:"마름모"},"도형");
add("chart",chartNames,"차트 그래프 chart");add("table",tables,"표 테이블 table");add("table",{"2x2":"2×2 요인 실험설계","2x3":"2×3 요인 실험설계"},"연구");
add("graph",graphTypes,"도식 연구모형 다이어그램");
add("mermaid",Object.fromEntries(Object.entries(sampleDiagrams).map(([k,[name]])=>[k,name])),"Mermaid Pele 머메이드 다이어그램");
add("image",{image:"이미지 · 사진 · GIF"});add("image",{"image-url":"외부 이미지 링크"},"이미지 주소 사진 웹 URL https");
add("media",{video:"동영상 · 오디오"});add("media",{url:"외부 동영상 링크"},"동영상 주소 유튜브 YouTube Vimeo MP4 URL");
add("layout",{auto:"자동 배치",side:"좌우 비교",vertical:"세로 배치",grid:"격자 배치","hero-top":"위쪽 강조"});
for(const [id,desc] of Object.entries(templates))choices.push({kind:"layout",id,name:desc.split(/[.,]/)[0].slice(0,32),terms:id+" "+desc+" "+Object.keys(routes).filter(k=>routes[k].includes(id)).join(" ")});
for(const [id,r] of Object.entries(recipes))choices.push({kind:"layout",id,name:r.says,terms:id+" "+r.says+" "+r.useWhen,hint:r.avoid});
export const catalog=examples.map(([slug,type,name,aliases,family,status])=>{
  const direct=choices.find(c=>c.kind==="table"&&slug==="table-"+c.id||c.kind==="chart"&&chartTypes[c.id]===type||c.kind==="mermaid"&&explicitTypes[c.id]===type);
  const alt=choices.find(c=>c.kind==="chart"&&alternatives[type]?.includes(chartTypes[c.id]??""));
  const view=direct??alt??choices.find(c=>c.id===(/flow|step|process/.test(type)?"steps":/cycle/.test(type)?"cycle":family==="chart"?"base-numeric":"cards"))!;
  const terms=[slug,type,name,aliases].join(" ");
  return {...view,terms,name,reference:!direct||status==="excluded",hint:(direct?"유형 적용 · ":"대체 표현 · ")+view.name};
});
export function insert(c:Choice):Item {
  const {id,kind}=c;
  if(kind==="layout")throw Error("장표 배치를 선택하세요.");
  if(kind==="graph")return graph(id);
  if(kind==="mermaid")return createElement(kind,sampleDiagrams[id][1],id);
  const e=createElement(kind,"",id);
  if(kind==="table")updateDataset(e,tableSamples[id].split("\n").map(r=>r.split("|")));
  if(kind==="chart"){e.chart=id as ChartKind;updateDataset(e,clone(sampleCharts[id]))}
  if(kind==="list")e.text=/matrix|swot/.test(id)?"항목 1\n항목 2\n항목 3\n항목 4":"항목 1\n항목 2\n항목 3";
  if(kind==="text"){e.text=c.name;e.size=id==="title"?48:id==="source"?18:32;e.role=id==="title"?"title":id==="source"?"source":"body";e.bold=e.role==="title"}
  if(kind==="shape"){e.fill="#d9eeec";e.align="center";e.text=/line|arrow/.test(id)?"":"문구 입력"}
  return e;
}
const initial=(v:string)=>Array.from(v,ch=>{const n=ch.charCodeAt(0)-44032;return n>=0&&n<11172?"ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ"[Math.floor(n/588)]:ch}).join("");
const normalize=(s:string)=>s.toLowerCase().replaceAll("×","x").replace(/[\s_-]+/g,"");
// Common Korean names should reach a real component before a substring in
// a reference title. Suitability and data checks still run on each candidate.
const aliases:Record<string,string[]>={
  "table:base-numeric":["표","기본 표","일반 표","표 삽입","테이블","table"],
  "table:booktabs-text":["텍스트 표","문자 표"],"table:before-after":["전후 비교표"],
  "table:feature-check":["비교표"],"table:timetable":["시간표"],
  "chart:bar":["막대","막대그래프","막대차트","바차트","막대형 차트"],
  "chart:pie":["파이","파이차트","파이그래프","원형차트","원형그래프","원그래프","원차트"],
  "chart:donut":["도넛","도넛차트","도넛그래프","도우넛","도우넛차트"],
  "chart:line":["꺾은선","꺾은선그래프","꺾은선차트","선그래프","선차트","라인차트"],
  "chart:waffle":["와플","와플차트"],"chart:treemap":["트리맵","트리맵차트"],
  "chart:sankey":["생키","생키다이어그램","샌키"],"chart:heatmap":["히트맵","열지도"],
  "chart:funnel":["퍼널","깔때기","퍼널차트"],"chart:box":["상자그림","박스플롯"],
  "chart:histogram":["히스토그램"],"chart:radar":["레이더차트","방사형차트"],
  "graph:flow":["흐름도","순서도","가로흐름도"],"graph:stack":["세로흐름도"],
  "graph:tree":["조직도","계층도"],"mermaid:gantt":["간트","간트차트","간트도"],
  "image:image-url":["이미지링크","사진링크"],"media:url":["동영상링크","유튜브","유튜브링크"]
};
const index=[...choices,...catalog].map(c=>{
  const names=c.hint?[]:[c.name,...(aliases[c.kind+":"+c.id]??[])].map(normalize);
  const terms=normalize(c.terms+" "+names.join(" "));
  return {c,terms,names,initial:initial(terms)};
});
export function search(query:string,mode:"insert"|"convert"|"layout",e?:Item,category?:string){
  const exact=normalize(query);
  const tokens=query.toLowerCase().trim().split(/\s+/).map(normalize);
  const allowed=mode==="layout"?["layout"]:mode==="insert"?[]:e&&["table","chart"].includes(e.kind)?["chart","table"]:["text","list","shape","graph"];
  const ranked=e&&mode==="convert"&&allowed.includes("chart")?recommend(e):[];
  const hits=index.filter(({c,terms,initial})=>(allowed.length?allowed.includes(c.kind):c.kind!=="layout")&&(mode!=="convert"||c.kind!=="graph"||!!e&&["text","list"].includes(e.kind)&&listDiagrams.includes(c.id))&&(!category||category===c.kind)&&tokens.every(t=>terms.includes(t)||initial.includes(t)))
    .map(({c,terms,names})=>({c,score:(c.hint?0:3)+(exact&&names.includes(exact)?300:0)+(exact&&terms.startsWith(exact)?5:0)+(c.kind==="chart"&&ranked.includes(c.id as ChartKind)?100-ranked.indexOf(c.id as ChartKind):0)}))
    .sort((a,b)=>b.score-a.score).map(x=>x.c);
  const unique=new Map<string,Choice>();
  for(const hit of hits){
    const key=hit.kind+"-"+hit.id;
    if(!unique.has(key))unique.set(key,hit);
  }
  return [...unique.values()];
}

export const valueOfCell=(s:string)=>numeric(s)?.n;

export function applyRecipe(s:Slide,id:string) {
  const key=recipes[id]?.layout??id;
  const tracks=grids[key];
  if(!Array.isArray(tracks)){layout(s,key);return}
  const available=tracks.map(([name,x,y,w,h])=>({name,x,y,w,h}));
  const shown=s.items.filter(e=>!e.hidden);
  const body=shown.filter(e=>e.role==="body");
  function place(e:Item,re:RegExp,minHeight:number) {
    const candidates=available.filter(t=>t.h>=minHeight&&t.w>=8&&re.test(t.name));
    const slot=candidates.sort((a,b)=>b.w*b.h-a.w*a.h)[0];
    if(!slot)return false;
    available.splice(available.indexOf(slot),1);
    if(!e.locked){
      const {x,y,w,h}=slot;
      Object.assign(e,{x,y,w,h});
      if(e.role!=="body")e.size=Math.max(12,Math.min(e.size,Math.floor(h*7.2/1.38)));
      if(e.kind==="list"){
        if(key==="steps-strip")e.variant="steps";
        if(key==="two-compare")e.variant="compare";
        if(key==="three-compare")e.variant="cards";
        if(key==="grid-four-equal")e.variant="matrix";
        if(key==="exec-summary")e.variant="vertical";
        if(key==="quote-attribution")e.variant="quote";
      }
    }
    return true;
  }
  for(const e of shown.filter(e=>e.role!=="body")){
    if(!place(e,e.role==="title"?/^(title|statement|question|section|ask|quote)$/:/^(foot|meta|who)$/,2))throw Error("제목 또는 출처 자리가 맞지 않습니다.");
  }
  const remaining=available.filter(t=>t.h>=12&&t.w>=14&&!/^(foot|kicker|filter|title|progress|subtitle|meta|line|rule)$/.test(t.name));
  if(body.length>remaining.length)throw Error("본문 "+body.length+"개 중 "+(body.length-remaining.length)+"개를 담을 자리가 부족합니다.");
  for(const e of body){
    const preferred=e.kind==="chart"?/chart|trend|rank|hero|figure|proof/:e.kind==="table"?/table|metrics/:["graph","image","mermaid"].includes(e.kind)?/visual|figure|hero|map|preview/:e.kind==="text"?/statement|note|quote|ask|question|point/:/hero|summary|proof/;
    if(!place(e,preferred,12)&&!place(e,/^(?!foot|kicker|filter|title|progress|subtitle|meta|line|rule)/,12))throw Error("내용이 맞지 않습니다.");
    if(body.length===1&&e.kind==="list"&&!e.locked&&/^(steps-strip|two-compare|three-compare|grid-four-equal|exec-summary)$/.test(key)){
      const x=Math.min(...remaining.map(t=>t.x)),y=Math.min(...remaining.map(t=>t.y));
      Object.assign(e,{x,y,w:Math.max(...remaining.map(t=>t.x+t.w))-x,h:Math.max(...remaining.map(t=>t.y+t.h))-y});
    }
  }
  const check=validateSlide(s);
  if(check.overlap.length||check.outside.length)throw Error("잠금 또는 영역 검사를 통과하지 못했습니다.");
  s.layout=key;
}
