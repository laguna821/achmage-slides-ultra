import type MarkdownIt from "markdown-it";
import type {Block,Group} from "../../src/v2/source";
import type {SourceNode} from "../../src/v3/semantic";
import type {SourceSpan} from "../../src/v6/spans";
import type {ResolutionTrace} from "../../src/v6/binding/model";

export type Arm="A"|"B"|"C"|"D"|"E";
export function arm(s:object):Arm{
  const engine=(s as {layoutEngine?:string}).layoutEngine;
  if(engine==="blocks"||engine==="v2")return "A";
  const a=(s as {__doc50?:Arm}).__doc50;
  return a&&["A","B","C","D","E"].includes(a)?a:"E";
}
export type OutlineNode={level:number;from:number;to:number;anchor?:SourceNode;children:OutlineNode[];own:number[]};
export type RecordSchema={nodes:OutlineNode[];fields:string[]};
export type Projection={tableBound?:true;previousAssertion?:string;siblings?:true;card?:import("../reading/ledger").Card;assertion?:string;first:number;last:number;item?:number;license?:import('../reading/claim').License;reading:ResolutionTrace};
export type DocumentOutline={sourceGrids?:import("../reading/sourcegrid").SourceGrid[];tree:OutlineNode;records:RecordSchema[];topics:number[];breaks:number[];charts:Projection[]};
export type DocumentGroup=Group&{structure50?:DocumentOutline};
export function smallest(node:SourceNode,span:SourceSpan){
  const items=node.children.filter(x=>x.token==="list_item_open");
  const nested=(child:SourceNode):boolean=>child.children.some(x=>x.token==="list_item_open"||nested(x));
  const hits=items.map((x,index)=>({index,x})).filter(({x})=>x.start<=span.start&&span.end<=x.end);
  return hits.length===1&&!nested(hits[0].x)?hits[0]:undefined;
}
export const level=(b:Block)=>b.kind==="flow"&&b.node?.source.token==="heading_open"?Number(b.html.charAt(2))||0:0;
export const marked=(b:Block)=>b.kind==="flow"&&!!b.semantics?.graph?.callout;
function role(b:Block){
  if(marked(b))return "callout";
  if(b.kind!=="flow")return b.kind;
  return b.html.startsWith("<p>")?"body":b.node?.role??"other";
}
// Surface form and length are not field names. Align authored labels
// only if all rows supply the same labels in the same order.
function fields(rows:Block[][]){
  const labels=rows.map(row=>row.flatMap(b=>b.kind==="list"&&!b.branches?b.items.map(html=>{
    const at=html.indexOf("<strong>"),end=html.indexOf("</strong>");
    return (at===0||html.slice(0,at)==="<p>")&&end>at?html.slice(at+8,end):"";
  }):[]));
  return labels[0]?.length&&labels[0].every(x=>x&&!x.includes("<"))&&new Set(labels[0]).size===labels[0].length&&
    labels.every(r=>JSON.stringify(r)===JSON.stringify(labels[0]))?labels[0]:[];
}
function cohesion(g:Group){
  const tokens=g.blocks.map(b=>new Set((b.semantics?.graph?.units??[]).flatMap(u=>u.value.toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(t=>t.length>1))));
  const scores=tokens.map((_,i)=>{
    const a=new Set(tokens.slice(Math.max(0,i-3),i).flatMap(t=>[...t])),b=new Set(tokens.slice(i,i+3).flatMap(t=>[...t]));
    return [...a].filter(t=>b.has(t)).length/Math.sqrt(Math.max(1,a.size*b.size));
  });
  return scores.flatMap((x,i)=>x<scores[i-1]&&x<scores[i+1]?[i]:[]);
}
export function outline(g:Group):DocumentOutline{
  const root:OutlineNode={level:0,from:-1,to:g.blocks.length,own:[],children:[]};
  const stack=[root],topics:number[]=[],records:RecordSchema[]=[];
  for(const [i,b] of g.blocks.entries()){
    const l=level(b);
    if(!l){stack.at(-1)!.own.push(i);continue}
    while(stack.at(-1)!.level>=l)stack.pop()!.to=i;
    const node={level:l,from:i,to:g.blocks.length,anchor:b.node?.source,children:[],own:[]};
    stack.at(-1)!.children.push(node);stack.push(node);topics.push(i);
  }
  const visit=(parent:OutlineNode)=>{
    let run:OutlineNode[]=[];
    function emit(){
      if(run.length>1)records.push({nodes:run,fields:fields(run.map(n=>n.own.map(i=>g.blocks[i])))});
      run=[];
    }
    for(const child of parent.children){
      visit(child);
      if(child.children.length||!child.own.length||child.own.some(i=>!["list","body","callout"].includes(role(g.blocks[i])))){emit();continue}
      if(run.length&&run[0].level!==child.level)emit();
      run.push(child);
    }
    emit();
  };
  visit(root);
  return {tree:root,records,topics,breaks:topics.length?[]:cohesion(g),charts:[]};
}
// Change only the flanking decision at an East Asian punctuation boundary.
// Leave delimiter matching, escapes, literals and nested inline rules to Markdown-it.
export function cjk(md:MarkdownIt){
  type Scan={can_open:boolean;can_close:boolean;length:number};
  type S={src:string;scanDelims:(start:number,split:boolean)=>Scan};
  const installed=new WeakSet<object>();
  const script=(ch:string)=>/[\p{Script=Hangul}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u.test(ch);
  md.inline.ruler.before("emphasis","document-emphasis",(state)=>{
    if(installed.has(state)||state.src[state.pos]!=="*")return false;
    const s=state as unknown as S;
    const original=s.scanDelims.bind(s);
    s.scanDelims=(start,split)=>{
      const d=original(start,split);
      if(s.src[start]==="*"&&d.length===2){
        const last=s.src[start-1]??"",next=s.src[start+d.length]??"";
        if(script(next)&&/\p{P}/u.test(last))d.can_close=true;
        if(script(last)&&/\p{P}/u.test(next))d.can_open=true;
      }
      return d;
    };
    installed.add(state);return false;
  });
}
