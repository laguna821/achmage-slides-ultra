import type { Page } from "../v2/layout";
import type { Group } from "../v2/source";

// Resolve section-local anchors after pagination, including reused sections.
// Only validated page numbers and controlled role names enter the player.
export function attachDestinations(pages:Page[],groups:Group[]) {
  const index=new Map<string,number>();
  for(const [i,p] of pages.entries()){
    p.html=p.html.replace(/ data-evidence-links="[^"]*"/u,"");
    for(const id of p.plan?.sourceIds??[]){
      const key=p.group+"/"+id;
      if(!index.has(key))index.set(key,i);
    }
  }
  const byPage=new Map<number,Set<string>>();
  for(const [i,g] of groups.entries())for(const link of g.document?.links??[]){
    if(link.status!=="confirmed")continue;
    const source=g.blocks[link.block]?.node?.id;
    const dest=groups[link.target]?.blocks[link.other]?.node?.id;
    if(!source||!dest)continue;
    const a=index.get(i+"/"+source),b=index.get(link.target+"/"+dest);
    if(a===undefined||b===undefined||a===b)continue;
    const links=byPage.get(a)??new Set<string>();
    links.add([b,link.kind,link.reverse?1:0].join(":"));
    byPage.set(a,links);
  }
  for(const [i,links] of byPage)pages[i].html=pages[i].html.replace(/^(<section\b[^>]*)(>)/u,
    (_,open:string)=>open+' data-evidence-links="'+Array.from(links).join(",")+'">');
}
