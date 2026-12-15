import type {Group} from "../../src/v2/source";

// Only a complete document boundary can stand in for end-of-file.
// A new heading is a boundary when it is itself the stable, unique owner
// of the unfinished group. An inline edit cannot license half of a group.
// Do not split the input in the Markdown parser. Already-computed source
// references and offsets refer to the full parsed document.
export function resolvedPrefix(groups:Group[],raw:string) {
  const i=groups.findIndex(g=>g.semantic?.provisional);
  if(i<0)return {groups,raw};
  const pending=groups[i],header=pending.headingSource;
  if(!i||i!==groups.length-1||!header||header.token!=="heading_open"||
     header.start<=0||header.end>raw.length||!pending.heading)return;
  const ready=groups.slice(0,i);
  for(const g of groups){
    if(!g.semantic||g.semantic.duplicate)return;
    if(g!==pending&&(
      g.heading===pending.heading||
      (g.headingSource?.end??0)>header.start||
      g.blocks.some(b=>!b.node||b.node.source.end>header.start)
    ))return;
  }
  return {groups:ready,raw:raw.slice(0,header.start)};
}
