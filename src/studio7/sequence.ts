import {type Slide} from "./model";
import {members} from "./geometry";
import type {Cue} from "./advanced";
export function baseCue(order:number):Cue{return {order,when:"start",accent:"none",exit:"none",hold:800}}
export function schedule(s:Slide,wait=1000){
  const groups=members(s.items.filter(e=>!e.hidden));
  const tracks=groups.map((items,i)=>{
    const first=items.find(e=>e.cue)??items[0],cue=first.cue??baseCue(i);
    return {items,first,cue,start:0,end:0,abs:0,finish:0,stage:0};
  }).sort((a,b)=>a.cue.order-b.cue.order);
  let stage=0,prev=0,end=0,clicks=0;
  const tails=[0];
  for(const t of tracks){
    const {first:e,cue}=t;
    if(cue.when==="start")stage=0;
    if(cue.when==="click"){stage=++clicks;tails.push(0)}
    const start=e.delay+(cue.when==="with"?prev:cue.when==="after"?end:0);
    const finish=start+e.duration+(cue.accent!=="none"?400:0)+(cue.exit!=="none"?cue.hold+350:0);
    Object.assign(t,{start,end:finish,stage});
    prev=start;end=finish;tails[stage]=Math.max(tails[stage],finish);
  }
  const offsets=[0];
  for(let i=1;i<tails.length;i++)offsets[i]=offsets[i-1]+tails[i-1]+wait;
  for(const t of tracks){
    t.abs=offsets[t.stage]+t.start;t.finish=offsets[t.stage]+t.end;
  }
  return tracks;
}
export function markers(s:Slide){
  const data=new Map<string,string>();
  if(!s.items.some(e=>e.cue&&!e.hidden))return data;
  for(const t of schedule(s))for(const e of t.items)data.set(e.id,
    ' data-phase="'+t.stage+'" data-rel="'+t.start+'" data-abs="'+t.abs+'" data-accent="'+t.cue.accent+'" data-exit="'+t.cue.exit+'" data-hold="'+t.cue.hold+'"');
  return data;
}
// Serialized into public HTML. Keep the step controller independent of the editor.
export function stepper(plate:HTMLElement,play:()=>()=>void,changed:(phase:number,total:number)=>void,initial=0){
  const boxes=Array.from(plate.querySelectorAll<HTMLElement>(".box[data-phase]"));
  const total=Math.max(0,...boxes.map(e=>Number(e.dataset.phase)));
  let phase=0,stop:(()=>void)|undefined;
  function go(n:number){
    stop?.();phase=n;
    plate.dataset.step=String(phase);
    for(const b of boxes){
      const stage=Number(b.dataset.phase);
      const hidden=stage>phase||stage<phase&&b.dataset.exit!=="none";
      b.style.visibility=hidden?"hidden":"";b.inert=hidden;
      if(hidden){
        b.querySelectorAll("audio,video").forEach(t=>(t as HTMLMediaElement).pause());
        b.querySelector<HTMLButtonElement>(".stop-link")?.click();
      }
    }
    stop=play();changed(phase,total);
  }
  go(initial<0?total:Math.min(total,initial));
  return {step(delta:number){
    const n=phase+delta;if(n<0||n>total)return false;go(n);return true;
  },stop(){stop?.();delete plate.dataset.step;for(const b of boxes){b.inert=false;b.style.removeProperty("visibility")}}};
}
