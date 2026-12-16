import {digest} from "../../src/v2/cache";
import type {Block,Group} from "../../src/v2/source";
import type {SourceNode} from "../../src/v3/semantic";

// A layout group need not be a whole document section. Walk heading
// ancestry once, across group boundaries and independently of pagination.
// Do not concatenate user text with delimiters to form an identity.
type Ancestor=[number,string];
export async function documentContexts(groups:Group[],raw:string){
 const stack:Ancestor[]=[],names:string[]=[];
 const uses=new Map<string,number>();
 const sections:{group:Group;path:string;body:string;names:string[]}[]=[];
 const part=(span:SourceNode|undefined)=>span&&span.start>=0&&span.end>span.start&&span.end<=raw.length?
    raw.slice(span.start,span.end).replace(/\r?\n$/u,""):undefined;
 function push(html:string,span:SourceNode|undefined){
    const depth=Number(html.charAt(2));
    if(!html.startsWith("<h")||!Number.isInteger(depth)||depth<1||depth>6)return;
    while(stack.length&&stack[stack.length-1][0]>=depth)stack.pop();
    stack.push([depth,part(span)??html]);
    names.length=stack.length-1;
    const name=JSON.stringify(stack);
    uses.set(name,(uses.get(name)??0)+1);
    names.push(name);
 }
 const identity=(b:Block)=>[b.kind,b.node?.source.token,part(b.node?.source)];
 const jobs:Promise<void>[]=[];
 for(const g of groups){
   if(g.heading)push(g.heading,g.headingSource);
   const scope={group:g,path:JSON.stringify(stack),body:JSON.stringify(g.blocks.map(identity)),names:names.slice()};
   if(g.blocks.length)sections.push(scope);
   for(const b of g.blocks){
      if(b.kind==="flow"&&b.node?.source.token==="heading_open"){
        push(b.html,b.node.source);
        if(names.length)scope.names.push(names[names.length-1]);
      }
   }
 }
 // Repeated heading paths provide no stable identity across revisions.
 // Restrict only ambiguous scopes to this exact source and occurrence.
 // An unchanged unique path stays independent of unrelated edits.
 let revision: string|undefined;
 for(const [ordinal,scope] of sections.entries()){
    const ambiguous=scope.names.some(k=>(uses.get(k)??0)>1);
    if(ambiguous)revision??=await digest(raw);
    const path=ambiguous?JSON.stringify(["occurrence",revision,ordinal,scope.path]):scope.path;
    jobs.push(Promise.all([digest(path),digest(scope.body)]).then(([ancestor,section])=>{
      scope.group.lineage=ancestor;scope.group.localSource=section;
    }));
 }
 await Promise.all(jobs);
}
