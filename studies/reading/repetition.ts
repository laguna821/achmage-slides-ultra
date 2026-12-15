import {digest} from "../../src/v2/cache";
import type {Block} from "../../src/v2/source";
import type {DocumentGroup,OutlineNode} from "../document/ownership";
type Table=Extract<Block,{kind:"table"}> & {tableAssertion?:string};

// Context exists before any layout or diagram is selected. A nested owner
// is a source occurrence, not its displayed heading. Bind the ordered local
// context and ordinal together. An ambiguous rename stays in recovery.
export async function repeatedTables(groups:DocumentGroup[],raw:string){
  const families=new Map<string,DocumentGroup[]>();
  for(const group of groups){
    const entry=families.get(group.heading)??[];
    entry.push(group);
    families.set(group.heading,entry);
  }
  const part=(b:Block)=>{
    const span=b.node?.source;
    return span&&span.start>=0&&span.start<span.end&&span.end<=raw.length?
      [b.kind,raw.slice(span.start,span.end)]:[b.kind,b];
  };
  for(const [heading,peers] of families){
    if(!peers.some(g=>g.blocks.some(b=>b.kind==="table")))continue;
    const common=peers.length>1?await digest(JSON.stringify(peers.map(g=>g.blocks.map(part)))):"";
    for(const [place,g] of peers.entries()){
      // Old keys contain no subsection provenance. Even a single table at
      // the top level can be a replacement for a withdrawn descendant.
      // Use the same proof everywhere. Unknown saved keys remain recoverable.
      for(const b of g.blocks)if(b.kind==="table")delete (b as Table).tableAssertion;
      let provenance:string|undefined;
      for(const [i,item] of g.blocks.entries()){
        if(item.kind!=="table")continue;
        const b=item as Table;
        let current=g.structure50?.tree;
        const path=[];
        for(;;){
          const next:OutlineNode|undefined=current?.children.find(n=>n.from<=i&&i<n.to);
          if(!next)break;
          path.push(part(g.blocks[next.from]));current=next;
        }
        provenance??=await digest(JSON.stringify(g.blocks.map(part)));
        b.tableAssertion=await digest(JSON.stringify(["grid52",g.lineage,heading,common,place,path,provenance,i]));
      }
    }
  }
}