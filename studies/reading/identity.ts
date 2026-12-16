import {digest} from "../../src/v2/cache";
import type {SourceRef} from "../../src/v6/binding/model";
import type {DocumentGroup,Projection} from "../document/ownership";

const roles=["axis","field","entity","value","unit","condition","actor","predicate"] as const;

// Bind once, before size alternatives, pagination, and edit trials can change
// which drawings are present. Material owner numbers and absolute addresses
// both change when text is inserted before a statement.
export async function identify(groups:DocumentGroup[],raw:string){
  const occurrences=new Map<string,{group:DocumentGroup;projection:Projection}[]>();
  for(const group of groups){
    const doc=group.structure50;
    if(!doc)continue;
    const owner=(i:number)=>{
      const node=group.blocks[i].node;
      if(!node)return;
      const {token,start,end}=node.source;
      return [token,node.role,raw.slice(start,end).replace(/\r?\n$/u,"")];
    };
    for(const p of doc.charts){
      const start=group.blocks[p.first]?.node?.source.start;
      if(!p.license||start===undefined)continue;
      const context=[];
      let parent=doc.tree;
      for(;;){
        const next=parent.children.find(n=>n.from<=p.first&&p.first<n.to);
        if(!next)break;
        context.push(owner(next.from));
        parent=next;
      }
      const owners=group.blocks.slice(p.first,p.last+1).map((_,i)=>owner(p.first+i));
      if(owners.some(n=>!n))continue;
      // Bind evidence by row and role. Opaque proof IDs include absolute
      // source offsets, so derive the same witnesses relative to this owner.
      const ref=(r?:SourceRef)=>r&&[r.start-start,r.end-start];
      const rows=p.reading.rows.map(row=>roles.map(role=>ref(row[role])));
      const shared=p.reading.shared.map(s=>[s.role,ref(s.donor),s.receivers]);
      const id=await digest(JSON.stringify([
        group.lineage,group.semantic?.id??group.heading,context,owners,p.license.semanticClaimId,rows,shared,
      ]));
      const list=occurrences.get(id)??[];
      list.push({group,projection:p});
      occurrences.set(id,list);
    }
  }

  // Exact duplicates have no independent meaning to recover from. Address
  // them only inside the same ordered set of owners. A changed set leaves
  // the old key in heldKeys, even if some ordinals happen to match again.
  const contexts=new Map<DocumentGroup,string>();
  for(const [id,list] of occurrences){
    const scope=["statement52",id,String(list.length)];
    if(list.length>1){
      const order=[];
      for(const {group,projection} of list){
        let context=contexts.get(group);
        if(!context){
          context=await digest(JSON.stringify(group.blocks.map(({node})=>
            node&&raw.slice(node.source.start,node.source.end))));
          contexts.set(group,context);
        }
        order.push([context,projection.first,projection.last]);
      }
      scope.push(await digest(JSON.stringify(order)));
    }
    for(const [i,{projection}] of list.entries())
      projection.assertion=scope.join(":")+":"+i;
  }
}
