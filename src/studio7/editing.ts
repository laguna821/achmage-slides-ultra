import { arrangeNodes, applyRecipe, listDiagrams } from "./design";
import { clone, intersects, layout, uid, type Box, type Deck, type Item, type Slide } from "./model";

export interface PreviewContext {
  selected: string;
  visible: string;
  source: string;
  edited: boolean;
}

// The 6.0 preview may have several frames for one section. Never select an
// item on the strength of an ordinal or a repeated heading alone.
export function previewLocation(deck:Deck,preview:PreviewContext) {
  const norm=(s:string)=>s.normalize("NFC").replace(/[\s*_~\x60]+/g,"");
  const selected=norm(preview.selected),visible=norm(preview.visible);
  const candidates=deck.slides.map((s,index)=>{
    let score=0;
    const exact:Item[]=[];
    for(const item of s.items){
      const text=norm(item.rows.length?item.rows.flat().join(""):item.text);
      if(!text)continue;
      const equal=text===selected;
      if(equal||selected.length>=4&&text.includes(selected)){
        score+=equal?1000:500;exact.push(item);
      }
      if(text.length>=3&&visible.includes(text))score+=Math.min(100,text.length);
    }
    return {index,score,item:exact.length===1?exact[0].id:undefined};
  }).sort((a,b)=>b.score-a.score);
  const first=candidates[0];
  return first?.score&&first.score!==candidates[1]?.score?first:undefined;
}

export type Point={x:number;y:number};
export function vacantBox(s:Slide,item:Item,point?:Point):Box|undefined {
  const blocks=s.items.filter(e=>!e.hidden);
  if(!blocks.length&&!point)return;
  const simple=["text","shape"].includes(item.kind);
  const sizes=simple?[[36,16],[26,12],[16,9]]:[[50,52],[38,38],[30,28],[24,21]];
  const cx=point?.x??50,cy=point?.y??50;
  for(const [w,h] of sizes){
    const xs=[cx-w/2,3,97-w],ys=[cy-h/2,3,97-h];
    for(const b of blocks){xs.push(b.x+b.w+1.5,b.x-w-1.5);ys.push(b.y+b.h+1.5,b.y-h-1.5)}
    let distance=Infinity,pick:Box|undefined;
    // Bound search on imported documents containing hundreds of objects.
    const nearest=(values:number[],mid:number,size:number)=>Array.from(new Set(values.map(x=>Math.min(98-size,Math.max(2,x))))).sort((a,b)=>Math.abs(a-mid)-Math.abs(b-mid)).slice(0,32);
    const ysNear=nearest(ys,cy-h/2,h);
    for(const x of nearest(xs,cx-w/2,w))for(const y of ysNear){
      const d=Math.hypot(x+w/2-cx,y+h/2-cy),box={x,y,w,h};
      if(d>=distance||blocks.some(b=>intersects(b,box)))continue;
      distance=d;pick=box;
    }
    if(pick)return pick;
  }
}

// Manual coordinates and locks are durable. Only the user's explicit
// automatic layout command may reflow a manually composed page.
export function placeItem(s:Slide,item:Item,point?:Point) {
  if(s.layout==="manual"||point||s.items.some(e=>e.locked&&!e.hidden)){
    const box=vacantBox(s,item,point);
    if(box){
      s.items.push({...item,...box});s.layout="manual";return;
    }
    if(s.items.some(e=>!e.hidden))throw Error("빈 공간이 부족합니다. 자동 배치를 고르거나 새 장표를 추가하세요.");
  }
  s.items.push(item);
  const trial=clone(s);
  try {applyRecipe(trial,s.layout==="manual"?"auto":s.layout)}
  catch {layout(s,"auto");return}
  Object.assign(s,trial);
}

export function diagramFromList(e:Item,kind:string) {
  if(e.locked||!["text","list"].includes(e.kind)||!listDiagrams.includes(kind))
    throw Error("여러 줄의 텍스트 또는 목록을 선택하세요.");
  const lines=e.text.replaceAll("\r","").split("\n").filter(line=>line.trim());
  if(lines.length<2||lines.length>6)throw Error("도식에는 2~6개 항목을 한 줄씩 입력하세요.");
  if(kind==="cycle"&&lines.length<3)throw Error("순환에는 3개 이상이 필요합니다.");
  const root=kind==="tree"||kind==="mind";
  e.kind="graph";e.variant=kind;
  e.nodes=lines.map(label=>({id:uid(),label,x:0,y:0}));
  e.edges=e.nodes.slice(1).map((node,i)=>({id:uid(),from:e.nodes[root?0:i].id,to:node.id,dashed:false,label:""}));
  if(kind==="cycle")e.edges.push({id:uid(),from:e.nodes.at(-1)!.id,to:e.nodes[0].id,dashed:false,label:""});
  arrangeNodes(e,kind);
}
