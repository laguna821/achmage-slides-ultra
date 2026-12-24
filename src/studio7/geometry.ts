import {clamp,uid,type Item,type Box} from "./model";
export function bounds(a:Box[]):Box{
  const x=Math.min(...a.map(e=>e.x)),y=Math.min(...a.map(e=>e.y));
  return {x,y,w:Math.max(...a.map(e=>e.x+e.w))-x,h:Math.max(...a.map(e=>e.y+e.h))-y};
}
export function translate(a:Box[],dx:number,dy:number){
  const b=bounds(a);
  dx=clamp(dx,-b.x,100-b.w-b.x);dy=clamp(dy,-b.y,100-b.h-b.y);
  for(const e of a){e.x+=dx;e.y+=dy}
}
export function scaleSet(a:Box[],ratio:number){
  const b=bounds(a);
  const k=clamp(ratio,Math.max(...a.map(e=>3/Math.min(e.w,e.h))),Math.min((100-b.x)/b.w,(100-b.y)/b.h));
  for(const e of a){e.x=b.x+(e.x-b.x)*k;e.y=b.y+(e.y-b.y)*k;e.w*=k;e.h*=k}
}
export function rotateSet(a:Item[],deg:number){
  const b=bounds(a),cx=b.x+b.w/2,cy=b.y+b.h/2;
  const r=deg*Math.PI/180,c=Math.cos(r),s=Math.sin(r);
  for(const e of a){
    const dx=(e.x+e.w/2-cx)*16/9,dy=e.y+e.h/2-cy;
    e.x=cx+(c*dx-s*dy)*9/16-e.w/2;e.y=cy+s*dx+c*dy-e.h/2;
    e.rotation=((e.rotation+deg+540)%360+360)%360-180;
    const t=e.rotation*Math.PI/180;
    const rw=Math.abs(e.w*Math.cos(t))+Math.abs(e.h*Math.sin(t)*9/16);
    const rh=Math.abs(e.h*Math.cos(t))+Math.abs(e.w*Math.sin(t)*16/9);
    if(rw>100||rh>100||e.x+e.w/2<rw/2-.001||e.y+e.h/2<rh/2-.001||e.x+(e.w+rw)/2>100.001||e.y+(e.h+rh)/2>100.001)
      throw Error("회전하면 장표를 벗어납니다. 묶음을 줄이거나 안쪽으로 옮겨 주세요.");
  }
}
export function members(a:Item[]){
  const units=new Map<string,Item[]>();
  for(const e of a){const k=e.group||e.id;if(!units.has(k))units.set(k,[]);units.get(k)!.push(e)}
  return Array.from(units.values());
}
export function detach(e:Item){
  e.group=e.subgroups?.shift();if(!e.group)delete e.group;
  if(!e.subgroups?.length)delete e.subgroups;
}
export function regroup(a:Item[],mode:string){
  if(!a.length)return;
  if(a.some(e=>e.locked))throw Error("잠긴 개체를 먼저 풀어 주세요.");
  const sets=members(a);
  if(mode==="ungroup"){for(const e of a)detach(e);return}
  if(mode==="group"||mode==="join"){
    if(sets.length<2)throw Error("다른 개체를 함께 선택하세요.");
    const group=mode==="join"?a.find(e=>e.group)?.group:uid();
    if(!group)throw Error("묶음을 선택하세요.");
    for(const e of a){
      if(e.group&&e.group!==group)e.subgroups=[e.group,...e.subgroups??[]];
      if((e.subgroups?.length??0)>12)throw Error("묶음은 13단계까지 만들 수 있습니다.");
      e.group=group;
    }
    return;
  }
  const b=bounds(a);
  const units=sets.map(es=>({es,...bounds(es)}));
  if(mode==="distribute"||mode==="vertical"){
    const axis=mode==="vertical"?"y":"x",size=axis==="y"?"h":"w";
    let pos=b[axis];
    const gap=(b[size]-units.reduce((sum,u)=>sum+u[size],0))/Math.max(1,units.length-1);
    for(const u of units.sort((p,q)=>p[axis]-q[axis])){
      translate(u.es,axis==="x"?pos-u.x:0,axis==="y"?pos-u.y:0);pos+=u[size]+gap;
    }
  }else for(const u of units){
    const dx=b.x-u.x,dy=b.y-u.y;
    translate(u.es,mode==="left"?dx:mode==="right"?dx+b.w-u.w:mode==="center"?dx+(b.w-u.w)/2:0,
      mode==="top"?dy:mode==="bottom"?dy+b.h-u.h:mode==="middle"?dy+(b.h-u.h)/2:0);
  }
}
export type Guide={at:number;offset:number;label:string};
export function guide(box:Box,others:Box[],axis:"x"|"y",px:number,last?:Guide,resize=false):Guide|undefined{
  const k=axis==="x"?"w":"h",unit=px/100;
  const edge=box[axis]+box[k],center=box[axis]+box[k]/2;
  const candidates:Guide[]=[];
  const offer=(at:number,pos:number,label:string)=>{
    const offset=at-pos;
    if(Math.abs(offset)*unit<=8)candidates.push({at,offset,label});
  };
  for(const b of [{x:0,y:0,w:100,h:100},...others]){
    for(const at of [b[axis],b[axis]+b[k]/2,b[axis]+b[k]]){
      if(!resize){offer(at,box[axis],"시작");offer(at,center,"중심")}
      offer(at,edge,"끝");
    }
    if(resize)offer(box[axis]+b[k],edge,axis==="x"?"같은 폭":"같은 높이");
  }
  if(!resize){
    const left=others.filter(b=>b[axis]+b[k]<=box[axis]).sort((a,b)=>(b[axis]+b[k])-(a[axis]+a[k]))[0];
    const right=others.filter(b=>b[axis]>=edge).sort((a,b)=>a[axis]-b[axis])[0];
    if(left&&right){const gap=(right[axis]-left[axis]-left[k]-box[k])/2;offer(left[axis]+left[k]+gap,box[axis],"간격 "+Math.round(gap*unit)+"px")}
  }
  const prior=last&&candidates.find(c=>c.at===last.at&&c.label===last.label);
  return prior??candidates.sort((a,b)=>Math.abs(a.offset)-Math.abs(b.offset))[0];
}
