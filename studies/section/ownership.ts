import type {Group} from "../../src/v2/source";
import type {DocumentGroup,DocumentOutline,OutlineNode} from "../document/ownership";
import type {Cue} from "./cues";
export interface Section {index:number;end:number;directEnd:number;parent:number;level:number}
export type SectionIndex={unavailable?:boolean;owners:number[];headings:Section[];families:Section[][];cues:Record<number,Cue[]>};
export type Indexed=DocumentGroup&{sectionIndex?:SectionIndex};

// Ownership is total. A block belongs to the nearest enclosing heading even
// if a specialized renderer has exclusive rights to consume that block.
export function indexSections(g:Group,outline:DocumentOutline):SectionIndex{
  const owners:number[]=g.blocks.map(()=>-1),headings:Section[]=[],families:Section[][]=[];
  function visit(node:OutlineNode){
    if(node.from>=0)owners[node.from]=node.from;
    for(const i of node.own)owners[i]=node.from;
    let run:Section[]=[];
    const emit=()=>{if(run.length>1)families.push(run);run=[]};
    for(const x of node.children){
      const n={index:x.from,end:x.to,directEnd:x.children[0]?.from??x.to,parent:node.from,level:x.level};
      if(run.length&&run[0].level!==n.level)emit();
      headings.push(n);run.push(n);
    }
    emit();
    node.children.forEach(visit);
  }
  visit(outline.tree);
  headings.sort((a,b)=>a.index-b.index);
  return {headings,owners,families,cues:{}};
}
// FigureBook keys include the occurrence count among emitted tables, not
// just an ordinal in the source. Keep that sequence unchanged on ambiguity.
export function hasRepeatedTable(group:Group){
  const seen=new Set<string>();
  for(const b of group.blocks){
    if(b.kind!=="table"||b.tableAssertion)continue;
    const signature=JSON.stringify([b.head,b.rows]);
    if(seen.has(signature))return true;
    seen.add(signature);
  }
  return false;
}
export const enabled=(s:object)=>(s as {__section51?:boolean}).__section51!==false;
