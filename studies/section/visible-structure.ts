export interface Box { x:number; y:number; w:number; h:number }
export type Point={x:number;y:number};
export interface VisibleMark {
  kind:"connector"|"point"|"line"|"shape";
  box:Box;
  endpoints?:[Point,Point];
  stroke?:number;
  contrast?:number;
}

export interface VisibleText {
  kind:"text"|"heading"|"cell"|"label";
  text:string;
  box:Box;
  size:number;
  weight:number;
  contrast?:number;
  cropped?:boolean;
  flow?:number;
  lines?:number;
  lineBoxes?:readonly Box[];
  ink?:string;
}

// An observation belongs to one rendered frame. It may contain unpublished text.
export interface VisibleStructure {
  width:number;
  height:number;
  items:VisibleText[];
  images:Box[];
  frames:Box[];
  marks:VisibleMark[];
  plots?:Box[];
}

const center=(b:Box)=>({x:b.x+b.w/2,y:b.y+b.h/2});
const close=(a:Point,b:Point)=>Math.hypot(a.x-b.x,a.y-b.y)<.8;

type Color=[number,number,number,number];
const white:Color=[1,1,1,1];
function color(css:string):Color|undefined {
  const rgb=css.startsWith("rgb");
  if(!rgb&&!css.startsWith("color(srgb "))return;
  const v=css.match(/[+-]?(?:\d*\.)?\d+(?:e[+-]?\d+)?/gi)?.map(Number);
  if(!v||v.length<3)return;
  const d=rgb?255:1;
  return [v[0]/d,v[1]/d,v[2]/d,v[3]??1];
}
function paint(top:Color,bottom:Color,opacity=1):Color {
  const a=top[3]*opacity;
  return [top[0]*a+bottom[0]*(1-a),top[1]*a+bottom[1]*(1-a),top[2]*a+bottom[2]*(1-a),1];
}
const linear=(c:number)=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4;
const luminance=([r,g,b]:Color)=>.2126*linear(r)+.7152*linear(g)+.0722*linear(b)+.05;
function contrast(fg:Color,bg:Color,opacity:number){
  const ratio=luminance(paint(fg,bg,opacity))/luminance(bg);
  return Math.max(ratio,1/ratio);
}
function borderVisible(css:string,backdrop:Color,opacity:number){
  const fg=color(css);
  return fg?contrast(fg,backdrop,opacity)>1.01:css!=="transparent";
}
function intersection(a:Box,b:Box,horizontal=true,vertical=true):Box {
  const x=horizontal?Math.max(a.x,b.x):a.x,y=vertical?Math.max(a.y,b.y):a.y;
  const w=horizontal?Math.min(a.x+a.w,b.x+b.w)-x:a.w,h=vertical?Math.min(a.y+a.h,b.y+b.h)-y:a.h;
  return {x,y,w:Math.max(w,0),h:Math.max(h,0)};
}
function combine(a:Box,b:Box):Box {
  const x=Math.min(a.x,b.x),y=Math.min(a.y,b.y);
  return {x,y,w:Math.max(a.x+a.w,b.x+b.w)-x,h:Math.max(a.y+a.h,b.y+b.h)-y};
}

// Use this frame's document. A measurement iframe can be offscreen in its host.
// No writes or style changes are allowed while a candidate is being inspected.
export function visibleStructure(area:HTMLElement):VisibleStructure {
  const v:VisibleStructure={width:0,height:0,items:[],images:[],frames:[],marks:[],plots:[]};
  if(!area.isConnected)return v;
  const doc=area.ownerDocument,win=doc.defaultView;
  if(!win)return v;
  const root=area.getBoundingClientRect();
  v.width=root.width;v.height=root.height;
  if(!v.width||!v.height)return v;
  const local=(r:DOMRect)=>({x:r.left-root.left,y:r.top-root.top,w:r.width,h:r.height});
  const range=doc.createRange();
  const grid=new Map<Element,Box[]>();
  const covers:{node:Element;box:Box}[]=[],owners:Element[]=[];
  const ancestors:Color[]=[];
  let background=white;
  for(let el=area.parentElement;el;el=el.parentElement){
    const bg=color(win.getComputedStyle(el).backgroundColor);
    if(bg)ancestors.unshift(bg);
  }
  for(const bg of ancestors)background=paint(bg,background);
  let nextFlow=0;
  type State={opacity:number;clip:Box;bg:Color;flow:number;kind:VisibleText["kind"]};
  const visit=(el:Element,parent:State)=>{
    const tag=el.localName;
    if(/^(script|style|template|noscript|title|desc|defs|symbol|clipPath|mask|metadata)$/u.test(tag))return;
    const css=win.getComputedStyle(el);
    const opacity=parent.opacity*Number(css.opacity);
    if(css.display==="none"||css.contentVisibility==="hidden"||opacity<=.01)return;
    const drawn=css.visibility==="visible";
    const svg=el.namespaceURI==="http://www.w3.org/2000/svg";
    const ink=svg?css.fill:css.color;
    const bg=color(css.backgroundColor);
    const backdrop=bg?paint(bg,parent.bg,opacity):parent.bg;
    let rect:Box|undefined;
    const bounds=()=>rect??=local(el.getBoundingClientRect());
    const clipX=css.overflowX!=="visible",clipY=css.overflowY!=="visible";
    const clip=clipX||clipY?intersection(parent.clip,bounds(),clipX,clipY):parent.clip;
    if(!clip.w||!clip.h)return;
    const kind=tag==="text"?"label":tag==="td"||tag==="th"?"cell":/^h[1-6]$/u.test(tag)?"heading":parent.kind;
    const flow=css.display==="inline"||css.display==="contents"?parent.flow:++nextFlow;
    const state={opacity,clip,bg:backdrop,flow,kind};
    if(drawn&&!svg&&el!==area){
      const opaque=bg&&bg[3]*opacity>.95;
      if(opaque&&css.position!=="static")covers.push({node:el,box:bounds()});
      if(tag==="table"||(tag!=="td"&&tag!=="th"&&
        ((parseFloat(css.borderTopWidth)>0&&parseFloat(css.borderBottomWidth)>0&&
          borderVisible(css.borderTopColor,backdrop,opacity)&&borderVisible(css.borderBottomColor,backdrop,opacity))||
         (bg&&bg[3]>.1&&contrast(bg,parent.bg,opacity)>1.08)))){
        const box=intersection(bounds(),clip);
        if(box.w&&box.h)v.frames.push(box);
      }
    }
    if(drawn&&(/^(img|canvas|video|image)$/u.test(tag)||css.backgroundImage.includes("url("))){
      const box=intersection(bounds(),clip);
      if(box.w&&box.h)v.images.push(box);
    }
    if(drawn&&svg&&/^(path|line|circle|ellipse|rect|polygon|polyline)$/u.test(tag)){
      const line=css.stroke!=="none"&&Number(css.strokeOpacity)>0&&parseFloat(css.strokeWidth)>0;
      const filled=ink!=="none"&&Number(css.fillOpacity)>0;
      if(!line&&!filled)return;
      const box=bounds(),middle=center(box);
      const portion=intersection(box,clip);
      if((!box.w&&!box.h)||(!portion.w&&box.w)||(!portion.h&&box.h)||
        middle.x<clip.x-1||middle.x>clip.x+clip.w+1||middle.y<clip.y-1||middle.y>clip.y+clip.h+1)return;
      const stroke=line&&(tag==="path"||tag==="line"||!filled);
      const fg=color(stroke?css.stroke:ink);
      const alpha=opacity*Number(stroke?css.strokeOpacity:css.fillOpacity);
      const ratio=fg?contrast(fg,backdrop,alpha):undefined;
      const mark:VisibleMark={box,kind:tag==="circle"?"point":"shape",contrast:ratio};
      if(line&&(tag==="path"||tag==="line")){
        const path=el as SVGGeometryElement,matrix=path.getScreenCTM();
        const length=path.getTotalLength();
        if(matrix&&length>0){
          const at=(t:number)=>{
            const actual=path.getPointAtLength(t).matrixTransform(matrix);
            return {x:actual.x-root.left,y:actual.y-root.top};
          };
          mark.stroke=parseFloat(css.strokeWidth)*Math.hypot(matrix.a,matrix.b);
          mark.endpoints=[at(0),at(length)];
          mark.kind=css.markerEnd!=="none"||css.markerStart!=="none"?"connector":"line";
          if(mark.kind==="line"&&(ratio??2)>1.01&&box.h<.5&&box.w>5&&el.parentElement){
            const group=grid.get(el.parentElement)??[];
            group.push(box);grid.set(el.parentElement,group);
          }
        }
      }
      v.marks.push(mark);
      return;
    }
    for(let child=el.firstChild;child;child=child.nextSibling){
      if(child.nodeType===1){visit(child as Element,state);continue;}
      if(!drawn||child.nodeType!==3||!child.textContent?.trim()||ink==="none")continue;
      range.selectNodeContents(child);
      const lines=Array.from(range.getClientRects(),local).filter(b=>b.w>0&&b.h>0);
      if(!lines.length)continue;
      const visible=lines.map(line=>intersection(line,clip));
      if(!visible.some(b=>b.w&&b.h))continue;
      const box=visible.reduce(combine);
      const cropped=lines.some((b,i)=>visible[i].w<b.w-1||visible[i].h<b.h-Math.max(1,.15*b.h));
      const fg=color(ink),alpha=svg?opacity*Number(css.fillOpacity):opacity;
      if(alpha<=.01||fg?.[3]===0)continue;
      const ratio=fg?contrast(fg,backdrop,alpha):undefined;
      const size=lines.reduce((sum,b)=>sum+b.h,0)/lines.length;
      v.items.push({kind,text:child.textContent,box,flow,lines:lines.length,lineBoxes:visible,size,weight:Number(css.fontWeight),
        ink,contrast:ratio,cropped});
      owners.push(el);
    }
  };
  visit(area,{opacity:1,clip:local(root),bg:background,flow:0,kind:"text"});
  if(covers.length)v.items=v.items.filter((t,i)=>{
    const p=center(t.box),x=p.x+root.left,y=p.y+root.top;
    for(const cover of covers){
      const b=cover.box;
      if(p.x<b.x||p.y<b.y||p.x>b.x+b.w||p.y>b.y+b.h||cover.node.contains(owners[i]))continue;
      const top=doc.elementFromPoint(x,y);
      if(top&&cover.node.contains(top)&&!owners[i].contains(top))return false;
    }
    return true;
  });
  for(const lines of grid.values()){
    if(lines.length<2)continue;
    const widest=lines.reduce((a,b)=>a.w>=b.w?a:b);
    const guides=lines.filter(b=>Math.abs(b.x-widest.x)<1&&Math.abs(b.w-widest.w)<1);
    const box=guides.reduce(combine);
    if(box.h>1&&v.marks.some(m=>m.kind==="point"&&Math.abs(center(m.box).x-box.x)<1&&
      center(m.box).y>=box.y-1&&center(m.box).y<=box.y+box.h+1))v.plots!.push(box);
  }
  return v;
}

// Resolve a small multiple in painted coordinates. Moving a label across a gutter
// changes its owner even if the original SVG group and metadata are untouched.
export function observedPlots(v:VisibleStructure) {
  const labels=v.items.filter(t=>t.kind==="label"&&!t.cropped&&(t.contrast??2)>=1.5);
  return (v.plots??[]).map(plot=>{
    const {x,y,w,h}=plot;
    const above=labels.filter(t=>Math.abs(t.box.x-x)<t.size*.7&&center(t.box).y<y&&y-center(t.box).y<2.2*t.size);
    const axis=(pos:number)=>labels.find(t=>Math.abs(center(t.box).y-pos)<.7*t.size&&
      t.box.x+t.box.w<=x+1&&x-t.box.x-t.box.w<t.size*1.4)?.text;
    const times=labels.filter(t=>center(t.box).x>=x&&center(t.box).x<=x+w&&
      center(t.box).y>y+h&&center(t.box).y-y-h<2*t.size).sort((a,b)=>a.box.x-b.box.x);
    const scale=[axis(y),axis(y+h),times[0]?.text,times[times.length-1]?.text];
    const dots=v.marks.filter(m=>m.kind==="point"&&(m.contrast??2)>1.01).map(m=>({...center(m.box),diameter:m.box.w}))
      .filter(p=>p.x>=x-.5&&p.x<=x+w+.5&&p.y>=y-.5&&p.y<=y+h+.5).sort((a,b)=>a.x-b.x);
    const widths=dots.slice(1).map((p,i)=>{
      const q=dots[i];
      let width=0;
      for(const line of v.marks){
        if(line.kind!=="line"||!line.endpoints||(line.contrast??2)<=1.01)continue;
        const [a,b]=line.endpoints;
        if((close(a,p)&&close(b,q))||(close(b,p)&&close(a,q)))width=Math.max(width,line.stroke??0);
      }
      return width;
    });
    return {label:above.length===1?above[0]:undefined,scale,times:times.map(t=>t.text),dots,widths,plot};
  });
}
