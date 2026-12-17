import {visibleName} from "../reading/visible-name";
import type {Box,VisibleStructure,VisibleText} from "./visible-structure";

import type {TaskTree,TaskPart,TaskBranch} from "../reading/task-tree";

const right=(b:Box)=>b.x+b.w;
const bottom=(b:Box)=>b.y+b.h;
const inside=(a:Box,b:Box)=>a.x>=b.x-1&&a.y>=b.y-1&&right(a)<=right(b)+1&&bottom(a)<=bottom(b)+1;
const position=(a:Box,b:Box)=>a.y-b.y||a.x-b.x;
const area=(b:Box)=>b.w*b.h;
function bounds(items:VisibleText[]){
  const x=Math.min(...items.map(t=>t.box.x)),y=Math.min(...items.map(t=>t.box.y));
  return {x,y,w:Math.max(...items.map(t=>right(t.box)))-x,h:Math.max(...items.map(t=>bottom(t.box)))-y};
}
function obstructs(a:Box,b:Box){
  const width=Math.min(right(a),right(b))-Math.max(a.x,b.x);
  const height=Math.min(bottom(a),bottom(b))-Math.max(a.y,b.y);
  return width>Math.max(1,Math.min(a.w,b.w)*.15)&&height>Math.max(1,Math.min(a.h,b.h)*.22);
}

type Row={name:string;box:Box;ink:Box[];frames:Box[];size:number;weight:number;contrast:number;readable:boolean};

// Reconstruct the painted surface before consulting any source. The outer
// scale is a containment path. The inner scale is the local reading order
// and alignment of runs. Neither headings nor owners come from DOM tags.
function observe(v:VisibleStructure){
  const frames=v.frames.filter(f=>f.w>0&&f.h>0).sort((a,b)=>area(b)-area(a)||position(a,b));
  const innerFirst=[...frames].reverse();
  const flows=new Map<number,Map<Box|undefined,VisibleText[]>>();
  const groups:VisibleText[][]=[];
  for(const t of v.items){
    if(!visibleName(t.text)||t.box.w<=0||t.box.h<=0)continue;
    if(t.flow===undefined){groups.push([t]);continue;}
    // A line may contain several spans (units, bold text and links). Never
    // reassemble fragments across the edge of a card, even with equal flow.
    const frame=innerFirst.find(f=>inside(t.box,f));
    const regions=flows.get(t.flow)??new Map<Box|undefined,VisibleText[]>();
    flows.set(t.flow,regions);
    let group=regions.get(frame);
    if(!group){group=[];regions.set(frame,group);groups.push(group);}
    group.push(t);
  }
  const rows:Row[]=groups.map(items=>{
    const box=bounds(items);
    const contrast=Math.min(...items.map(t=>t.contrast??21));
    return {name:visibleName(items.map(t=>t.text).join("")),box,ink:items.flatMap(t=>t.lineBoxes??[t.box]),frames:frames.filter(f=>inside(box,f)),
      size:Math.max(...items.map(t=>t.size)),weight:Math.max(...items.map(t=>t.weight)),contrast,
      readable:contrast>=1.5&&items.every(t=>!t.cropped&&t.size>=Math.max(2,v.height*.009))};
  }).sort((a,b)=>position(a.box,b.box));
  const names=new Map<string,Row[][]>();
  const regions=new Map<Box|undefined,Row[]>();
  for(const row of rows){
    const hits=names.get(row.name)??[];
    hits.push([row]);names.set(row.name,hits);
    const frame=row.frames.at(-1),lines=regions.get(frame)??[];
    lines.push(row);regions.set(frame,lines);
  }
  function locate(text:string){
    const key=visibleName(text),exact=names.get(key);
    if(exact)return exact;
    // A list or table may be observed as several consecutive lines or cells.
    // Match the whole block in one region. No partial or substring evidence.
    const matches:Row[][]=[];
    for(const lines of regions.values())for(const [i,line] of lines.entries()){
      let value=line.name;
      if(!key.startsWith(value+" "))continue;
      for(let k=i+1;k<lines.length;k++){
        value+=" "+lines[k].name;
        if(value===key){matches.push(lines.slice(i,k+1));break;}
        if(!key.startsWith(value+" "))break;
      }
    }
    names.set(key,matches);
    return matches;
  }
  return {rows,locate};
}

type Group={branch:TaskBranch;head:Row;frame?:Box;parent?:Group;peers:Group[]};
const dominates=(a:Row,b:Row)=>a.size>=1.45*b.size||(a.size>=1.1*b.size&&a.weight>=b.weight+230);
const aligned=(a:Row,b:Row)=>a.box.y<b.box.y&&
  (Math.abs(a.box.x-b.box.x)<=Math.max(a.size,b.size)||Math.min(right(a.box),right(b.box))>Math.max(a.box.x,b.box.x));

export function checkHierarchy(tree:TaskTree,v:VisibleStructure):{violations:string[];unknown:string[];risk:number;satisfied?:string[]}{
  const {rows,locate}=observe(v);
  const violations=new Set<string>(),unknown=new Set<string>();
  let risk=0;
  const result=()=>({violations:[...violations].sort(),unknown:[...unknown].sort(),risk:Math.min(9,risk)});
  const relations=new Map(tree.relations.map(r=>[r.block,r]));
  for(const {status} of [tree,...tree.relations]){
    if(status==="conflict")violations.add("hierarchy-conflict");
    if(status==="unknown")unknown.add("hierarchy-unresolved");
  }
  if(!rows.length||!v.width||!v.height||!tree.branches.length){
    unknown.add("hierarchy-unobserved");
    return result();
  }
  const used=new Set<Row>();
  const witnesses=new Map<number,Row[]>();
  const aperture={x:0,y:0,w:v.width,h:v.height};
  function witness(block:number,lines:Row[]){
    if(lines.length)witnesses.set(block,lines);
    for(const row of lines){
      if(!inside(row.box,aperture))violations.add("hierarchy-cropped");
    }
  }
  function take(text:string,region?:Box){
    const matches=locate(text).filter(hit=>hit.every(row=>!used.has(row)));
    const pick=region?matches.find(hit=>hit.every(row=>row.frames.includes(region)))??matches[0]:matches[0];
    if(!pick){violations.add("hierarchy-incomplete");return [];}
    for(const row of pick){
      used.add(row);
      if(!row.readable)violations.add("hierarchy-unreadable");
      else if(row.contrast<3)risk++;
    }
    return pick;
  }
  const groups=new Map<number,Group>();
  function bind(branches:TaskBranch[],parent?:Group){
    const peers:Group[]=[];
    for(const branch of branches){
      const heading=take(branch.label,parent?.frame);
      witness(branch.start,heading);
      const head=heading[0];
      if(!head)continue;
      const group={branch,head,parent,peers};
      groups.set(branch.start,group);peers.push(group);
    }
    for(const [i,g] of peers.entries()){
      const {head}=g;
      // Include the enclosing card even when a heading or a subordinate row
      // has an inset background of its own. Exclude any shared outer wrapper.
      const exclusive=head.frames.find(f=>(!parent||(!inside(parent.head.box,f)&&(!parent.frame||inside(f,parent.frame))))&&
        peers.every(p=>p===g||!inside(p.head.box,f)));
      g.frame=exclusive??parent?.frame;
      if(!parent&&!exclusive)unknown.add("hierarchy-unobserved");
      if(parent?.frame&&!head.frames.includes(parent.frame))violations.add("hierarchy-misbound");
      if(parent&&head.box.y<=parent.head.box.y)violations.add("hierarchy-misbound");
      if((parent&&dominates(head,parent.head))||peers.some(p=>dominates(head,p.head)))violations.add("competing-focus");
      const prev=peers[i-1];
      if(prev&&(prev.frame===g.frame?position(prev.head.box,head.box):
        position(prev.frame??prev.head.box,g.frame??head.box))>0)violations.add("hierarchy-order");
      bind(g.branch.children,g);
    }
    return peers;
  }
  const roots=bind(tree.branches);
  if(roots.length!==tree.branches.length)return result();
  const all=roots.map(g=>g.branch.start);
  const rootOf=(g:Group)=>{while(g.parent)g=g.parent;return g;};
  function scope(row:Row){
    const containing=roots.filter(g=>g.frame&&row.frames.includes(g.frame));
    if(containing.length)return containing.map(g=>g.branch.start);
    // An independent band can contain a short line at either edge. Measure
    // the enclosing region, not the width of the glyphs alone.
    const band=row.frames.find(f=>roots.every(g=>!inside(g.head.box,f)));
    const extent=band??row.box;
    const covered=roots.filter(g=>{
      const card=g.frame??g.head.box,x=card.x+card.w/2;
      return x>=extent.x-1&&x<=right(extent)+1;
    });
    if(!covered.length||(!band&&covered.length<roots.length))unknown.add("hierarchy-unobserved");
    return covered.map(g=>g.branch.start);
  }
  function checkLocal(row:Row,g:Group){
    if(g.frame&&!row.frames.includes(g.frame))violations.add("hierarchy-misbound");
    // Unboxed subheadings share the same card. The last aligned
    // preceding peer on that surface owns the following local rows.
    const prior=g.peers.filter(p=>p.frame===g.frame&&aligned(p.head,row))
      .sort((a,b)=>position(b.head.box,a.head.box))[0];
    if(!prior&&g.parent&&g.peers.some(p=>p!==g&&p.frame===g.frame))unknown.add("hierarchy-unobserved");
    if((prior&&prior!==g)||row.box.y<g.head.box.y-1)violations.add("hierarchy-misbound");
  }
  function compareScope(row:Row,owners:number[],container?:Group){
    const wanted=new Set<number>();
    for(const id of owners){
      const g=groups.get(id);
      if(!g){unknown.add("hierarchy-unresolved");return;}
      if(g.parent&&g!==container)checkLocal(row,g);
      wanted.add(rootOf(g).branch.start);
    }
    const actual=scope(row);
    if(!actual.length||!wanted.size){unknown.add("hierarchy-unresolved");return;}
    const missing=Array.from(wanted).some(id=>!actual.includes(id)),extra=actual.some(id=>!wanted.has(id));
    if(missing||extra)violations.add(missing&&extra?"hierarchy-misbound":missing?"scope-narrowed":"scope-expanded");
  }
  const common:Row[]=[];
  function compare(parts:TaskPart[],g?:Group){
    let previous:Row|undefined;
    for(const part of parts){
      if(g&&part.block===g.branch.start)continue;
      const relation=relations.get(part.block);
      const owners=relation?.owners??(g?[g.branch.start]:all);
      const lines=take(part.text,g?.frame);
      witness(part.block,lines);
      for(const row of lines){
        if(previous){
          const a=previous.box,b=row.box;
          // Two runs with different font sizes can occupy the same
          // line. For that case use the direction of the columns.
          if(bottom(b)<=a.y+1||b.y<bottom(a)-1&&right(b)<=a.x+1)violations.add("hierarchy-order");
        }
        previous=row;
        if(!relation||relation.status==="resolved")compareScope(row,owners,g);
        if(!g){
          // A common rule in the right frame can still be read on the
          // wrong side of its evidence. Use the painted region, not DOM order.
          const tail=parts===tree.tail;
          if(roots.some(group=>{
            const box=group.frame??group.head.box;
            return tail?row.box.y<bottom(box)-1:bottom(row.box)>box.y+1;
          }))violations.add("hierarchy-order");
          if(part.role==="claim"||part.role==="heading")common.push(row);
        }else{
          checkLocal(row,g);
          if(dominates(row,g.head))violations.add("competing-focus");
        }
        if(row.size<(g?.head.size??roots[0].head.size)*.42)
          violations.add("hierarchy-unreadable");
      }
    }
  }
  for(const group of groups.values())compare(group.branch.parts,group);
  compare(tree.lead);compare(tree.tail);
  // A stray line can cover a required label even if the scorer did not
  // bind the stray line to an answer. Decorative rules are not text rows.
  const active:Row[]=[];
  for(const row of rows){
    if(used.has(row)&&row.ink.some((a,i)=>row.ink.slice(i+1).some(b=>obstructs(a,b))))
      violations.add("hierarchy-overlap");
    for(let i=active.length-1;i>=0;i--){
      const prior=active[i];
      if(bottom(prior.box)<=row.box.y)active.splice(i,1);
      else if((used.has(prior)||used.has(row))&&prior.ink.some(a=>row.ink.some(b=>obstructs(a,b))))violations.add("hierarchy-overlap");
    }
    active.push(row);
  }
  for(const c of tree.scope?.coverage??[]){
    if(c.required.some(k=>!witnesses.has(k)))violations.add("hierarchy-incomplete");
  }
  for(const link of tree.scope?.support??[]){
    if(link.kind!=="chain")continue;
    const premise=witnesses.get(link.from[0])?.[0],terminal=witnesses.get(link.to)?.[0];
    if(!premise||!terminal)violations.add("hierarchy-incomplete");
    else if(position(premise.box,terminal.box)>=0)violations.add("hierarchy-order");
    else if(dominates(premise,terminal))violations.add("competing-focus");
  }
  const focus=common.length?common:roots.map(g=>g.head);
  for(const row of rows){
    if(!common.includes(row)&&focus.every(anchor=>dominates(row,anchor)))violations.add("competing-focus");
  }
  if(rows.some(row=>!used.has(row)&&locate(row.name).some(hit=>hit.some(other=>used.has(other)))))
    unknown.add("hierarchy-ambiguous");
  const evidence=result();
  // A successful page does not witness obligations outside its observed
  // rows. Require each named occurrence and its resolved local ownership.
  const satisfied=(tree.scope?.obligations??[]).filter(o=>o.required.length>0&&
    o.required.every(k=>witnesses.has(k)&&
      (!relations.has(k)||relations.get(k)?.status==="resolved"))).map(o=>o.id);
  return {...evidence,...(tree.scope?.obligations.length?{satisfied:violations.size||unknown.size?[]:satisfied}:{})};
}
