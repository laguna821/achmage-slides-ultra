import type {TaskBranch,TaskPart,TaskTree} from "../reading/task-tree";

type Arrangement="peers"|"lead"|"join"|"frame";
type Mode="parallel"|"wrap"|"inner"|"stack";
type Layout={kind:Arrangement; mode:Mode; columns:number; nestedColumns:boolean; widths:number[];principal:number[]};
type Rule={
  says:string; encoding:string; useWhen:(t:TaskTree)=>boolean;
  avoidWhen:(t:TaskTree)=>boolean; pitfalls:string; alternative:Mode[];
};
function ownsBand(t:TaskTree,parts:TaskPart[]){
  const ids=new Set(t.branches.map(b=>b.start));
  return parts.every(p=>{
    if(p.role==="heading")return true;
    const r=t.relations.find(r=>r.block===p.block);
    return r?.status==="resolved"&&r.owners.length===ids.size&&
      new Set(r.owners).size===ids.size&&r.owners.every(k=>ids.has(k));
  });
}

export const compositionGuide:Record<Arrangement,Rule>={
  peers:{says:"같은 질문의 동등한 대상",encoding:"공통 시작선과 같은 위계",
    useWhen:t=>!t.lead.length&&!t.tail.length,avoidWhen:t=>t.branches.length<2,
    pitfalls:"근거 없는 우열",alternative:["wrap","inner","stack"]},
  lead:{says:"기준을 먼저 확인",encoding:"공통 영역 아래 병렬 근거",
    useWhen:t=>!!t.lead.length&&!t.tail.length,avoidWhen:t=>!ownsBand(t,t.lead),
    pitfalls:"한쪽만의 조건을 전체에 적용",alternative:["inner","wrap","stack"]},
  join:{says:"여러 근거의 공통 귀결",encoding:"근거의 경계를 닫고 전폭에서 종합",
    useWhen:t=>!t.lead.length&&!!t.tail.length,avoidWhen:t=>!ownsBand(t,t.tail),
    pitfalls:"마지막 항목만의 결론으로 축소",alternative:["inner","wrap","stack"]},
  frame:{says:"기준을 제시하고 근거를 거쳐 종합",encoding:"상하의 서로 다른 공통 범위",
    useWhen:t=>!!t.lead.length&&!!t.tail.length,avoidWhen:t=>!ownsBand(t,t.lead)||!ownsBand(t,t.tail),
    pitfalls:"지역 조건과 전체 한정의 혼동",alternative:["inner","wrap","stack"]}
};

function contiguous(t:TaskTree){
  let cursor=t.start;
  const take=(p:TaskPart)=>p.block===cursor++;
  function valid(b:TaskBranch):boolean{
    return b.start===cursor&&!!b.parts.length&&b.parts.every(take)&&b.children.every(valid)&&cursor===b.end;
  }
  return t.lead.every(take)&&t.branches.every(valid)&&t.tail.every(take)&&cursor===t.end;
}

export function taskLayouts(t:TaskTree,weight:(block:number)=>number):Layout[]{
  if(t.status!=="resolved"||t.branches.length<2||!contiguous(t)||t.relations.some(r=>r.status!=="resolved"))return [];
  if(t.scope?.coverage.some(c=>c.required.some(k=>k<t.start||k>=t.end)))return [];
  const premises=new Set<number>();
  const claims=new Set([...t.lead,...t.tail].filter(p=>p.role==="claim").map(p=>p.block));
  for(const link of t.scope?.support??[]){
    if(!claims.has(link.to))return [];
    if(link.kind==="chain"){
      const [previous]=link.from;
      if(link.from.length!==1||previous>=link.to||!claims.has(previous))return [];
      premises.add(previous);
    }else if(!link.from.length||link.from.some(id=>!t.branches.some(b=>b.start===id)))return [];
  }
  const principal=[...claims].filter(k=>!premises.has(k));
  // Several unrelated terminal claims have no unique strongest band.
  if(principal.length>1)return [];
  const kind=(Object.keys(compositionGuide) as Arrangement[]).find(k=>{
    const rule=compositionGuide[k];
    return rule.useWhen(t)&&!rule.avoidWhen(t);
  });
  if(!kind)return [];
  // Never change semantic scope to make a layout fit. Check each
  // local obligation again at every alternative's common entry point.
  const local=(branch:TaskBranch,root:number):boolean=>
    branch.parts.every(p=>{
      const r=t.relations.find(r=>r.block===p.block);
      if(!r)return p.role!=="condition"&&p.role!=="claim";
      return r.owners.length===1&&(r.owners[0]===branch.start||r.owners[0]===root);
    })&&branch.children.every(b=>local(b,root));
  if(t.branches.some(b=>!local(b,b.start)))return [];
  const n=t.branches.length;
  const columns=n===2?2:n%2===0&&n%3!==0?2:3;
  const profiles=new Map<string,Layout>();
  const add=(mode:Mode,cols:number,nestedColumns=false)=>{
    const widths:number[]=[];
    for(let i=0;i<n;i+=cols){
      const count=Math.min(n-i,cols);
      for(let j=0;j<count;j++)widths.push(6/count);
    }
    profiles.set(widths.join(",")+"/"+nestedColumns,{kind,mode,columns:cols,nestedColumns,widths,principal});
  };
  add("parallel",columns);
  const childSets=t.branches.some(b=>b.children.length>=2);
  const mass=t.branches.map(b=>{
    let total=0;
    for(let i=b.start;i<b.end;i++)total+=weight(i);
    return total;
  });
  for(const mode of compositionGuide[kind].alternative){
    if(mode==="inner"&&childSets)add(mode,1,true);
    if(mode==="wrap"&&n>2)add(mode,columns===3?2:3);
    if(mode==="stack"&&(n===2||Math.max(...mass)>2*Math.min(...mass)))add(mode,1);
  }
  return [...profiles.values()];
}

export function groupBody(b:TaskBranch,render:(parts:TaskPart[])=>string,columns:boolean):string{
  const body=render(b.parts);
  if(!b.children.length)return body;
  const row=columns&&b.children.length>1;
  return body+'<div class="s58-children'+(row?' s58-across':'')+'">'+
    b.children.map(child=>'<div class="s58-sub">'+groupBody(child,render,false)+'</div>').join("")+'</div>';
}

export const taskCss=`
.sheet .s51.s58-task{grid-template-columns:repeat(6,minmax(0,1fr));gap:.62em;line-height:1.36;word-break:keep-all;overflow-wrap:anywhere}
.sheet .s58-task .s51-card{gap:.46em;border-radius:.32em;padding:.83em .94em;justify-content:flex-start;box-shadow:none;min-width:0;grid-column:span var(--s58-span)}
.sheet .s58-task .s51-card.s58-band{grid-column:1/-1;gap:.3em;border-inline-start:.22em solid var(--accent);background:color-mix(in srgb,var(--paper) 90%,var(--accent));padding:.67em .97em}
.sheet .s58-task .s58-band .s51-principal>p{font-size:1.27em;line-height:1.24;font-weight:770;color:var(--key);text-wrap:pretty}
.sheet .s58-task .s51-heading :is(h1,h2,h3,h4,h5,h6){font-size:1.17em;font-weight:710;line-height:1.24;text-wrap:balance}
.sheet .s58-task .s58-band .s51-heading :is(h1,h2,h3,h4,h5,h6){font-size:1.31em;font-weight:760}
.sheet .s58-task .s58-children{display:grid;grid-template-columns:minmax(0,1fr);gap:.6em}
.sheet .s58-task .s58-across{grid-template-columns:repeat(2,minmax(0,1fr))}
.sheet .s58-task .s58-sub{display:flex;flex-direction:column;gap:.34em;min-width:0;border-top:1px solid var(--border);padding-top:.5em}
.sheet .s58-task .s58-sub .s51-heading :is(h1,h2,h3,h4,h5,h6){font-size:1.02em;font-weight:680;color:var(--ink)}
.sheet .s58-task .s58-sub .s51-heading+.s51-part{padding-top:0;border:0}
.sheet .s58-task .s51-part :is(p,li){text-wrap:pretty;word-break:keep-all;overflow-wrap:anywhere}
@media(max-width:840px){#stage.reading .sheet .s58-task[style],#stage.reading .sheet .s58-task .s58-across{grid-template-columns:1fr}#stage.reading .sheet .s58-task .s51-card{grid-column:auto}}
`;
