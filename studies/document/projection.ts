import {plain,type Block,type Group} from "../../src/v2/source";
import {recordReading,settle,type Observation} from "../reading/intent";
import {suggest} from "../../src/v4/evidence";
import {collect} from "../../src/v6/materials/collect";
import {protectedGrid} from "../reading/channels";
import {series} from "../reading/grid";
import {repeatedTables} from "../reading/repetition";
import {attachSourceGrids,sourceGridChoices} from "../reading/sourcegrid";
import {attachLedgers,ledgerChoices} from "../reading/ledger";
import {presentExcerpt} from "../reading/excerpt";
import {documentContexts} from "../reading/context";
import {attachSiblings} from "../reading/siblings";
import {identify} from "../reading/identity";
import {tagPassages} from "../../src/v4/language";
import {quotePanel} from "../reading/spread";
import {license,type License} from "../reading/claim";
import {interpret} from "./claims";
import {composedComparison} from "../reading/comparisons";
import {arm,level,marked,outline,smallest,type DocumentGroup,type Projection,type DocumentOutline} from "./ownership";
import {comparisonFigure,record,namedSeries,unitsAgree} from "../../src/v4/compose";
import {bodyMinimum} from "../../src/v4/typography";
import {observationRoles,type ResolutionTrace} from "../../src/v6/binding/model";
import type {Choice} from "./planner";
import type {AchmageSettings} from "../../src/settings";

function locate(groups:Group[],offset:number){
  for(const g of groups){
    const index=g.blocks.findIndex(b=>b.node&&b.node.source.start<=offset&&offset<b.node.source.end);
    if(index!==-1)return {g:g as DocumentGroup,index};
  }
}
// A caption or a trailing declaration can be outside the blocks containing
// the values. Every such source must stay in the same owned, visible run.
function evidenceRange(t:ResolutionTrace){
  const refs=t.rows.flatMap(r=>[...observationRoles.flatMap(k=>r[k]??[]),...r.fieldParts??[]]);
  return {first:Math.min(...refs.map(r=>r.start)),last:Math.max(...refs.map(r=>r.end))-1};
}
// A displayed table is an independent witness. It must agree at every
// requested row of one and only one column. A generic rate needs an
// explicit percent sign in the source and the table. A named field can
// never be replaced by a different one with coincidentally equal values.
export function crosscheckColumn(table:{head:string[];rows:string[][]},measure:string,labels:string[],values:string[]){
  const {head,rows}=table;
  if(!measure||head.length<2||head.length>16||rows.length>60||labels.length<2||labels.length!==values.length||
    new Set(labels).size!==labels.length||new Set(head).size!==head.length||head.some(h=>!h||plain(h)!==h)||
    rows.some(r=>r.length!==head.length||!r[0]||r[0]!==plain(r[0])))return;
  const keys=rows.map(r=>r[0]);
  if(new Set(keys).size!==keys.length)return;
  const indices=labels.map(label=>keys.indexOf(label));
  if(indices.some(i=>i<0))return;
  const numeric=/^([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)([%‰]|\p{L}+)?$/u;
  const amounts=values.map(v=>numeric.exec(v));
  if(amounts.some(v=>!v||v[2]!==amounts[0]?.[2])||!unitsAgree(table,indices,amounts.map(v=>v?.[2])))return;
  const generic=/^(?:rate|percentage|percent|비율|백분율)$/iu.test(measure)&&amounts[0]?.[2]==="%";
  const columns=head.flatMap((h,k)=>k&&indices.every((i,j)=>{
    const cell=numeric.exec(rows[i][k]),v=amounts[j]!;
    return cell&&cell[1]===v[1]&&(cell[2]===v[2]||!generic&&!cell[2]&&v[2]!=="%"&&v[2]!=="‰");
  })?[k]:[]);
  if(columns.length!==1)return;
  const column=columns[0],title=head[column];
  if(title!==measure&&(head.some(h=>h.toLowerCase()===measure.toLowerCase())||
      !(generic&&/(?:\brate|\bpercent(?:age)?|[률율]|%)$/iu.test(title))))return;
  return {column,rows:indices};
}

// Keep Document's bound comparison and the full source table indivisible.
// Neither a count of unclaimed numerals nor a suggested language trace
// grants chart rights. This witness cannot be used for a prose-only page.
function pairedEvidence(raw:string,t:ResolutionTrace,block:Block,table:Block|undefined,
  facts:ReadonlySet<import("../../src/v4/evidence").RelationEvidence>):License|undefined{
  if(t.kind!=="prose"||t.scope!=="body"||block.kind!=="flow"||!block.node||block.restricted||level(block)||marked(block)||
    !block.html.startsWith("<p>")||!table||table.kind!=="table"||!table.node||!table.tablePolicy||
    table.tableProtected||table.restricted||!valid(block)||!valid(table)||raw.slice(block.node.source.end,table.node.source.start).trim())return;
  const matches=block.semantics?.relations?.filter(f=>facts.has(f)&&f.proof?.span.start===t.start&&f.proof.span.end===t.end);
  if(matches?.length!==1)return;
  const f=matches[0],proof=f.proof!,labels=f.labels,values=f.observations,measure=f.measure;
  if(!values||!measure||!proof.field||raw.slice(proof.field.start,proof.field.end)!==measure||
    !t.rows.length||t.rows.length!==labels.length||proof.labels.length!==labels.length||proof.values.length!==labels.length||
    t.rows.some((r,i)=>{
      const v=proof.values[i],a=proof.labels[i];
      return !v||!r.axis||r.field?.text!==measure||r.condition||r.attribution||r.denominator||
        a.start!==r.axis.start||a.end!==r.axis.end||raw.slice(a.start,a.end)!==labels[i]||
        v.start!==r.value.start||v.end<r.value.end||raw.slice(v.start,v.end)!==values[i];
    }))return;
  const match=crosscheckColumn(table,measure,labels,values);
  if(!match)return;
  const metric=table.head[match.column],coordinates=match.rows.map(i=>({row:i+1,column:match.column}));
  const sourceOccurrenceId=t.rows.map(r=>r.value.start+"-"+r.value.end).join("_");
  const semanticClaimId=JSON.stringify(["table-pair",metric,labels,values,coordinates]);
  const evidenceIds=[sourceOccurrenceId,...coordinates.map(c=>"table@"+table.node!.source.start+"/"+c.row+"/"+c.column)];
  return {ok:true,scope:"body",metric,labels,values,coordinates,sourceContext:[],sourceOccurrenceId,semanticClaimId,evidenceIds,
    representationId:JSON.stringify(["table-pair",semanticClaimId,evidenceIds]),
    requiredVisibleFields:[metric,...labels.flatMap((k,i)=>[k,values[i]])]};
}

export async function prepare(groups:DocumentGroup[],raw:string,s:AchmageSettings,signal?:AbortSignal){
  const v=arm(s);if(v==="A")return;
  if(v==="E")await documentContexts(groups,raw);
  const bound=new Set<import("../../src/v4/evidence").RelationEvidence>();
  const visual=s.autoDiagrams!==false&&s.autoChart!==false;
  for(const g of groups){
    const d=g.structure50=outline(g);
    if(v==="B"){d.records=[];d.topics=[]}
    for(const [index,b] of g.blocks.entries()){
      if(b.superseded||b.media?.length||b.clips?.length||marked(b))continue;
      for(const f of b.semantics?.relations??[]){
        if(f.status!=="confirmed"||f.kind!=="comparison")continue;
        // A complete, checked part-to-whole partition is already a
        // representation in its own right, independent of pairwise claims.
        if (f.partition) continue;
        if(v==="E"&&f.binding?.state==="bound"&&f.proof&&!f.through&&f.condition===undefined&&
            !f.conditions?.length&&!f.slots?.length&&!f.witness&&!f.excerpt)bound.add(f);
        if(v==="E"&&visual&&presentExcerpt(b,f,raw))continue;
        if(v!=="B"&&b.kind==="list"&&b.node){
          const item=f.proof&&smallest(b.node.source,f.proof.span);
          if(item){
            // A list-wide representation is never licensed by a child fact.
            const proof=f.proof!;
            if(visual&&!b.restricted&&!b.branches&&f.binding?.state==="bound"&&proof.labels.length===proof.values.length&&
                [...proof.values,...proof.labels].every(r=>!!r&&item.x.start<=r.start&&r.end<=item.x.end)){
              const ref=(r:{start:number;end:number})=>({...r,owner:index,text:raw.slice(r.start,r.end)});
              d.charts.push({first:index,last:index,item:item.index,reading:{...proof.span,status:"confirmed",kind:"list",scope:"body",reasons:[],shared:[],
                rows:proof.values.map((r,k)=>({value:ref(r!),axis:ref(proof.labels[k]),candidates:[],domain:[]}))}});
            }
            suggest(f,"소속 항목에서만 표시");
          }else{
            const src=b.node.source,proof=f.proof;
            const aligned=proof&&proof.values.length===b.items.length&&proof.labels.length===b.items.length&&
              proof.values.every((r,k)=>!!r&&smallest(src,r)?.index===k&&smallest(src,proof.labels[k])?.index===k);
            if(!aligned||f.binding?.state!=="bound"||f.binding.rows.length!==b.items.length)suggest(f,"범위 확인");
          }
        }else if(v!=="C"&&b.kind==="flow")suggest(f,"구문 결속 확인");
      }
    }
  }
  if(v==="E")await repeatedTables(groups,raw);
  const preserveGrid=v==="E"&&s.proseLayout!==false&&s.tier3BodyPolishing&&raw.includes("\t");
  // Table charts have their own switch. They still need source-cell proof
  // when automatic diagrams for prose are disabled.
  const verifyTables=v==="E"&&s.autoChart!==false&&groups.some(g=>g.blocks.some(b=>b.kind==="table"));
  if(v==="C"||(!visual&&!verifyTables)){
    if(preserveGrid)attachSourceGrids(groups,raw);
    return;
  }
  const material=await collect(raw,tagPassages,true);
  signal?.throwIfAborted();
  if(preserveGrid)attachSourceGrids(groups,raw,material);
  const {traces,certificates}=interpret(raw,material);
  const audit=new Map<ResolutionTrace,Observation>();
  if(v==="E"&&(s.semanticSelection==="rules"||s.semanticSelection==="combined")){
    for(const t of traces){
      const span=t.kind==="prose"&&t.rows.length?evidenceRange(t):undefined;
      const a=locate(groups,span?.first??t.rows[0]?.value.start??t.start), z=locate(groups,span?.last??t.rows.at(-1)?.value.start??t.start);
      if(!a)continue;
      const row=recordReading(a.g,a.index,z?.g===a.g?z.index:a.index,t);
      if(!row)continue;
      audit.set(t,row);
      if(!z||a.g!==z.g)settle(row,undefined,"cross-owner");
      else if(t.status!=="confirmed")settle(row,undefined,"unresolved-binding");
      else if(t.kind==="prose"&&t.rows.some(r=>!r.axis||!r.field))settle(row,undefined,"missing-role");
    }
  }
  if(v==="E"&&s.semanticSelection!=="combined"){
    for(const g of groups)for(const b of g.blocks){
      if(b.kind==="table"){
        b.tablePolicy=true;
        // An empty unexamined series has no automatic scalar privileges.
        // Never let an absent profile fall back to a second number reader.
        b.verifiedSeries=[];
      }
      if(b.kind==="table"&&protectedGrid(b)){
        b.tableProtected=true;
        b.verifiedSeries=[];
      }
    }
    // Material ownership is independent of presentation group ordering.
    const tableTraces=new Map<number,ResolutionTrace[]>();
    for(const t of traces){
      if(t.kind!=="table"||!t.rows.length)continue;
      const owner=t.rows[0].value.owner;
      const a=tableTraces.get(owner)??[];a.push(t);tableTraces.set(owner,a);
    }
    for(const [owner,items] of tableTraces){
      const m=material.blocks[owner];
      if(m?.kind!=="table")continue;
      const point=locate(groups,items[0].rows[0].value.start);
      const b=point?.g.blocks[point.index];
      if(!b||b.kind!=="table"||b.tableProtected||!b.node||b.restricted||b.superseded||b.media?.length||b.clips?.length)continue;
      // A declined quantitative interpretation must never be treated
      // as an unexamined table by a native chart fallback.
      b.verifiedSeries=[];
      const span=b.node.source;
      const grid=m.atoms.filter(a=>a.kind==="header"||a.kind==="cell");
      if(grid.length!==(b.rows.length+1)*b.head.length||grid.some(a=>a.start<span.start||a.end>span.end))continue;
      const accepted=series(raw,material,owner,items,b);
      b.verifiedSeries=accepted;
      for(const t of items){
        const row=audit.get(t);
        settle(row,accepted.find(l=>l.sourceOccurrenceId===row?.occurrence),"grid-or-channel");
      }
    }
  }
  if(!visual)return;
  const tableCandidates=new Set<ResolutionTrace>();
  for(const t of traces){
    const siblings=t.kind==="list"&&composedComparison(t);
    if(t.status!=="confirmed"||t.kind!=="prose"&&!siblings||!["body","quote"].includes(t.scope)||t.rows.some(r=>!r.field||!r.axis))continue;
    const span=evidenceRange(t);
    const a=locate(groups,Math.min(span.first,composedComparison(t)?t.start:span.first)),z=locate(groups,span.last);
    if(!a||!z||z.g!==a.g||a.index>z.index)continue;
    const run=a.g.blocks.slice(a.index,z.index+1);
    if(siblings){
      const list=run.at(-1);
      if(run.length!==2||run[0].kind!=="flow"||list?.kind!=="list"||list.branches||list.start!==null||
         list.items.length!==t.rows.length||!list.node||!t.rows.every((row,i)=>{
           const item=smallest(list.node!.source,row.value);
           return item?.index===i&&row.axis&&item.x.start<=row.axis.start&&row.unit&&item.x.end>=row.unit.end;
         }))continue;
    }
    if(run.some((b,i)=>b.kind!=="flow"&&!(siblings&&i===run.length-1)||level(b)||b.superseded||b.media?.length||b.clips?.length||marked(b)||b.restricted&&t.scope!=="quote"))continue;
    if(t.scope==="quote"&&(run.length>1||run[0].kind!=="flow"||!run[0].html.startsWith("<blockquote>")||run[0].html.split("</blockquote>").length!==2))continue;
    const proof=license(raw,t,material,certificates);
    if(!proof.ok){
      if(proof.reason==="residual-number")tableCandidates.add(t);
      settle(audit.get(t),undefined,proof.reason);continue;
    }
    // A shared axis is not sufficient evidence for shared measurements.
    // Keep both originals when a named metric contradicts adjacent rows.
    const adjacent=[a.g.blocks[a.index-1], a.g.blocks[z.index+1]];
    const conflicts=adjacent.some(b=>{
      // Compare the same named field on both sides of the passage.
      if(b?.kind!=="table"||!b.head.slice(1).some(h=>plain(h).trim()===proof.metric))return false;
      const keys=new Set(b.rows.map(r=>plain(r[0]).trim()));
      if(!proof.labels.every(l=>keys.has(l.trim())))return false;
      return !namedSeries(b,{spec:{family:"bar",measure:proof.metric,labels:proof.labels,values:proof.values}});
    });
    settle(audit.get(t),conflicts?undefined:proof,"inconsistent-neighbor");
    if(!conflicts)a.g.structure50!.charts.push({first:a.index,last:z.index,reading:t,license:proof,...(siblings?{siblings:true as const}:{})});
  }
  if(v==="E"&&(s.semanticSelection==="baseline"||s.figureEdits&&Object.keys(s.figureEdits).length)){
    for(const t of traces){
      if(t.kind!=="prose"||t.scope!=="body"||t.status!=="confirmed"||!tableCandidates.has(t))continue;
      const a=locate(groups,t.start),z=locate(groups,t.end-1);
      if(!a||z?.g!==a.g||z.index!==a.index)continue;
      const {g,index}=a,charts=g.structure50!.charts;
      if(charts.some(p=>p.first<=index&&p.last>=index))continue;
      const proof=pairedEvidence(raw,t,g.blocks[index],g.blocks[index+1],bound);
      if(!proof)continue;
      const before=g.blocks[index-1];
      if(before?.kind==="table"&&before.head.slice(1).some(h=>plain(h).trim()===proof.metric||plain(h).trim()===t.rows[0].field?.text)&&
          proof.labels.every(l=>before.rows.some(r=>plain(r[0]).trim()===l.trim()))&&
          !crosscheckColumn(before,proof.metric,proof.labels,proof.values))continue;
      charts.push({first:index,last:index,reading:t,license:proof,tableBound:true});
    }
  }
  if(v==="E")attachLedgers(groups,raw,material,traces);
  if(v==="E")attachSiblings(groups,raw,material,certificates);
  await identify(groups,raw);
  if(s.figureEdits&&Object.keys(s.figureEdits).length)await identify(groups,raw,true);
  for(const row of audit.values())if(row.authorization==="pending")settle(row,undefined,"scope-or-protection");
}
function chart(t:ResolutionTrace,id:string,proof:License,domain?:[number,number]){
  const spec={domain,family:"bar" as const,measure:t.rows[0].field?.text,labels:proof.labels,values:proof.values};
  const metric=proof.metric;
  const figure=comparisonFigure(spec,id,metric);
  const markup=figure.replace("<figure ",'<figure data-measure="'+t.rows.map(r=>r.value.start+"-"+r.value.end).join("_")+'" ');
  return {license:proof,spec,metric,markup,id,origin:JSON.stringify([metric,spec.labels,spec.values])};
}
const compact=(s:string)=>s.replace(/<[^>]*>/gu,"").length;
const cell=(s:string,focus=false)=>'<div class="doc-cell'+(focus?' doc-focus':'')+'">'+s+'</div>';
const flow=(b:Block)=>b.kind==="flow"?b.html:"";
const valid=(b:Block)=>!!b?.node&&!b.clips?.length&&!b.media?.length&&!b.superseded&&b.kind!=="code"&&
  (!b.restricted||marked(b)||b.kind==="flow"&&b.html.startsWith("<blockquote>"));
function list(b:Block,chart="",at=-1){
  if(b.kind!=="list")return "";
  const ordered=b.start!==null;
  return (ordered?'<ol start="'+b.start+'">':"<ul>")+b.items.map((x,k)=>(k===at?'<li class="doc-part" style="--doc-rows:'+Math.min(3,Math.max(1,b.items.length-1))+'">':"<li>")+x+(k===at?chart:"")+"</li>").join("")+(ordered?"</ol>":"</ul>");
}
function sourceTable(b:Block,id:string){
  if(b?.kind!=="table"||b.head.length>16||b.rows.length>60||b.rows.some(r=>r.length!==b.head.length))return "";
  const widths=b.head.map((h,k)=>Math.sqrt(Math.max(2,compact(h),...b.rows.map(r=>compact(r[k])))));
  return record(b,id,"",widths);
}
function unordered(b:Block){return b.kind==="list"&&b.start===null&&!b.branches}
function body(b:Block){return b.kind==="list"?list(b):flow(b)}
export function options(g:DocumentGroup,s:AchmageSettings,base:number,density:string,id:(i:number)=>string,protectedBlock:(b:Block)=>boolean,admit?:(id:string)=>boolean){
  const d=g.structure50!,blocks=g.blocks,v=arm(s);
  const map:Choice[][]=blocks.map(()=>[]);
  const sparse=density==="sparse",dense=density==="dense";
  let figure:Choice["figure"];
  const add=(start:number,end:number,shape:string,html:string,benefit:number,cols=1,elastic=false)=>{
    const choices=map[start];
    if(!html||!choices||choices.length>=64||blocks.slice(start,end).some(b=>!valid(b)||protectedBlock(b)))return;
    const sizes=elastic?[Math.round(base*1.21),base,Math.max(bodyMinimum(base),Math.round(base*.92)),bodyMinimum(base)]:[base];
    for(const size of new Set(sizes)){
      const markup='<article class="doc-board '+shape+'" data-grammar="'+shape+'" style="--doc-cols:'+cols+';--doc-size:'+size+'px;--doc-pad:'+(size===base?'.38em':'.30em')+'">'+html+'</article>';
      choices.push({figure,start,end,shape,html:markup,benefit,cost:Math.abs(base-size)});
    }
  };
  if(s.autoDiagrams!==false&&s.autoChart!==false)for(const p of d.charts){
    const b=blocks[p.first];
    if(p.card||!p.license||!p.assertion)continue;
    if(admit&&!admit(p.license.sourceOccurrenceId))continue;
    figure=chart(p.reading,id(p.first)+"-observation-"+p.reading.start,p.license);
    figure.spec.assertion=p.assertion;
    const pic=figure.markup;if(!pic)continue;
    if(p.item!==undefined){
      if(b.kind==="list"&&b.items.length>p.item&&!b.branches)add(p.first,p.first+1,"scoped-list",list(b,pic,p.item),56);
      continue;
    }
    const text=blocks.slice(p.first,p.last+1).map(p.siblings?body:flow).join("");
    const inside=p.reading.scope==="quote",gain=48+Math.min(48,p.reading.rows.length*8);
    if(inside){
        add(p.first,p.last+1,"quotation",text.replace("</blockquote>",()=>pic+"</blockquote>"),gain);
        const pane=!sparse&&quotePanel(text,pic);
        if(pane)add(p.first,p.last+1,"s52-quotation",pane,gain+11,1,true);
      }
    else{
      const html=cell(text)+cell(pic);
      const i=p.last+1,table=blocks[i];
      if(v!=="B"&&!sparse&&table?.kind==="table"){
        const labels=new Set([...table.head,...table.rows.flat()].map(s=>s.trim()));
        const covered=p.reading.rows.every(r=>r.axis&&labels.has(r.axis.text));
        const tab=covered?sourceTable(table,id(i)):"";
        if(tab){
          const next=blocks[i+1],footer=next&&marked(next)?flow(next):"";
          const body='<div class="doc-pair">'+html+'</div>'+tab;
          if(footer)add(p.first,i+2,"measured-table",body+footer,gain+58,1,true);
          add(p.first,i+1,"measured-table",body,gain+40,1,true);
        }
      }
      if(p.tableBound)continue;
      add(p.first,p.last+1,"observations",html,gain,2,true);
      if(!p.siblings&&p.first>0&&level(blocks[p.first-1]))add(p.first-1,p.last+1,"observations",cell(flow(blocks[p.first-1])+text)+cell(pic),gain+18,2,true);
    }
  }
  figure=undefined;
  if(v==="B")return map;
  for(const cluster of d.records){
    const rows=cluster.nodes;
    for(let k=0;k<rows.length;k++){
      const start=rows[k].from;
      const length=Math.min(rows.length-k,sparse?2:dense?6:4);
      for(let count=length;count>=2;count--){
        const part=rows.slice(k,k+count),end=part.at(-1)!.to;
        const cards=part.map(n=>cell(flow(blocks[n.from])+n.own.map(j=>body(blocks[j])).join("")));
        const cols=count%3===0?3:2;
        add(start,end,"records-"+cols,cards.join(""),32,cols,true);
        if(count===3)add(start,end,"records-feature",cards.join(""),30,2,true);
        // Authored labels remain inside every row. No fabricated table header.
        if(cluster.fields.length&&part.every(n=>n.own.length===1&&unordered(blocks[n.own[0]]))){
          const table=part.map(n=>{
            const b=blocks[n.own[0]];if(b.kind!=="list")return "";
            return '<tr><th scope="row">'+flow(blocks[n.from])+'</th>'+b.items.map(x=>'<td>'+x+'</td>').join("")+'</tr>';
          }).join("");
          add(start,end,"record-table",'<table><tbody>'+table+'</tbody></table>',44,1,true);
        }
      }
    }
  }
  for(const [i,b] of blocks.entries()){
    const after=blocks[i+1],last=blocks[i+2];
    if(b.kind==="table"&&b.head.length<=16&&b.rows.length<=60&&b.rows.every(r=>r.length===b.head.length)){
      const tab=sourceTable(b,id(i));
      const before=blocks[i-1];
      const lead=before&&before.kind==="flow"&&!marked(before)&&!before.html.startsWith("<blockquote")&&
        !d.charts.some(p=>p.last===i-1);
      const foot=after&&marked(after);
      if(lead||foot){
        const start=lead?i-1:i,end=i+(foot?2:1);
        add(start,end,"table-attached",(lead?flow(before):"")+tab+(foot?flow(after):""),55,1,true);
        if(foot&&lead)add(i,end,"table-attached",tab+flow(after),43,1,true);
      }
    }
    if(b.kind==="list"&&!sparse&&!b.branches&&b.items.length>=3&&b.items.length<=12&&!d.charts.some(p=>p.first===i)){
      add(i,i+1,"ordered-grid",list(b),35,b.items.length%3===0?3:2,true);
    }
    if(b.kind!=="flow"||!after||after.kind!=="flow"||level(after))continue;
    if(d.charts.some(p=>p.first<=i+1&&p.last>=i))continue;
    const reading=g.document?.reading.find(r=>r.first===i&&r.last===i+1);
    const rel=g.document?.links.find(l=>l.status==="confirmed"&&l.block===i&&l.other===i+1&&!l.reverse);
    const role=rel?.kind??reading?.purpose;
    const focus=b.node?.role==="question"||after.node?.role==="conclusion";
    if(marked(b)||marked(after)||role||focus){
      const kind=marked(b)||marked(after)?"aside":focus?"focus":role==="contrast"?"contrast":"linked";
      add(i,i+2,"reading-"+kind,cell(b.html,b.node?.role==="question")+cell(after.html,after.node?.role==="conclusion"),33,sparse?1:2,true);
    }
    if(level(b)&&!sparse&&last?.kind==="flow"&&!level(last)&&!d.charts.some(p=>p.first===i+2))
      add(i,i+3,"reading-lead",cell(b.html+after.html)+cell(last.html),22,2,true);
  }
  if(v==="E"&&s.autoDiagrams!==false&&s.autoChart!==false)ledgerChoices(d.charts,map,base,id,chart,i=>!valid(blocks[i])||protectedBlock(blocks[i]));
  if(v==="E")sourceGridChoices(g,map,base,protectedBlock);
  return map;
}
