import {type UI} from "./ui";
import {clone,clamp,type Slide} from "./model";
import {schedule,baseCue} from "./sequence";
import {renderSlide,markup} from "./render";
import {playItems} from "./effects";
import type {Cue} from "./advanced";

export function timeline(ui:UI,root:HTMLElement,page:Slide,url:(id:string)=>string,save:(s:Slide)=>void,at?:string){
  const {el,row,modal,number,select,button,input}=ui,doc=root.ownerDocument,win=doc.defaultView!;
  const s=clone(page);
  if(!s.items.some(e=>!e.hidden))throw Error("장표에 편집할 개체를 넣어 주세요.");
  const {panel,close,head}=modal(root,"애니메이션 타임라인");
  const closeControl=head.lastElementChild;
  const fold=button(head,"순서만 보기",()=>{
    const compact=panel.classList.toggle("compact");fold.textContent=compact?"타임라인 펼치기":"순서만 보기";
  });head.insertBefore(fold,closeControl);
  panel.classList.add("timeline-panel");
  const preview=el(panel,"div","time-preview"),bar=row(panel),clock=el(bar,"output");
  const seek=input(bar,"0","재생 위치",undefined,"range");seek.className="grow";seek.min="0";seek.step="1";
  const lane=el(panel,"div","lanes"),details=el(panel,"div","track-options");
  const foot=row(panel);
  el(panel,"small","time-note","미리보기는 클릭마다 1초를 기다립니다. 발표에서는 클릭하거나 다음 키를 누르세요.");
  let selected=Math.max(0,schedule(s).findIndex(t=>t.items.some(e=>e.id===at)));
  let now=0,total=0,zoom=1,loop=false,solo=false,frame=0,start=0,soloFrom=0,soloTo=0;
  let stop:(()=>void)|undefined,animations:Animation[]=[];
  const fmt=(ms:number)=>(ms/1000).toFixed(2)+"초";
  const trigger={start:"장표 진입 시",with:"이전과 함께",after:"이전 효과 다음",click:"클릭할 때"};
  function seekTo(t:number){
    now=clamp(t,0,total);seek.value=String(now);clock.textContent=fmt(now)+" / "+fmt(total);
    for(const a of animations)a.currentTime=now;
    lane.style.setProperty("--play",100*now/Math.max(total,1)+"%");
  }
  const pause=()=>{win.cancelAnimationFrame(frame);frame=0};
  function tick(ms:number){
    if(!panel.isConnected){pause();return}
    seekTo(ms-start);
    if(now>=(solo?soloTo:total)){if(!loop){pause();return}start=ms-(solo?soloFrom:0)}
    frame=win.requestAnimationFrame(tick);
  }
  function play(single=false){
    pause();solo=single;draw(false);
    const track=schedule(s)[selected];soloFrom=track.abs;soloTo=track.finish;const t=single?track.abs:now>=total?0:now;
    start=win.performance.now()-t;seekTo(t);frame=win.requestAnimationFrame(tick);
  }
  seek.oninput=()=>{pause();seekTo(+seek.value)};
  button(bar,"▶ 재생",()=>play(),"primary");button(bar,"일시정지",pause);button(bar,"처음",()=>{pause();seekTo(0)});
  button(bar,"선택만",()=>play(true));
  const repeat=button(bar,"반복",()=>{loop=!loop;repeat.classList.toggle("on",loop)});
  select(bar,"확대율",{"1":"1×","2":"2×","4":"4×"},String(zoom),v=>{zoom=+v;draw()});
  function assign(){
    schedule(s).forEach((t,i)=>{
      const e=t.first;
      for(const item of t.items){
        if(item.locked)continue;
        Object.assign(item,{cue:{...t.cue,order:i},duration:e.duration,delay:e.delay,motion:e.motion});
      }
    });
  }
  function draw(reset=true){
    pause();stop?.();if(reset)solo=false;
    assign();
    const tracks=schedule(s),chosen=tracks[selected];
    panel.classList.toggle("has-click",tracks.some(t=>t.stage>0));
    const included=new Set(chosen.items.map(e=>e.id));
    const plate=markup(doc,renderSlide(s,url,"timeline"));
    preview.replaceChildren(plate);plate.classList.add("playing");
    if(solo)for(const b of Array.from(plate.querySelectorAll<HTMLElement>(".box")))if(!included.has(b.dataset.id!))b.hidden=true;
    stop=playItems(plate);
    animations=plate.getAnimations({subtree:true});
    for(const a of animations)a.pause();
    total=Math.max(1000,...tracks.map(t=>t.finish));seek.max=String(total);
    const scroll=lane.scrollTop,left=lane.scrollLeft;
    lane.replaceChildren();details.replaceChildren();
    function move(i:number,to:number){
      if(to<0||to>=tracks.length||i===to||tracks.slice(Math.min(i,to),Math.max(i,to)+1).some(t=>t.items.some(e=>e.locked)))return;
      const order=tracks.slice();order.splice(to,0,...order.splice(i,1));
      order.forEach((t,j)=>t.items.forEach(e=>{if(!e.locked)e.cue={...t.cue,order:j}}));
      selected=to;draw();
    }
    const list=el(lane,"div","tracks");list.style.width=zoom*100+"%";
    const ticks=el(list,"div","time-row time-ruler");
    el(ticks,"small","","순서 · 개체");
    const ruler=el(ticks,"div","time-scale");
    for(let j=0;j<=4;j++)el(ruler,"span","",fmt(total*j/4));
    el(ticks,"small","","순서 이동");
    tracks.forEach((t,i)=>{
      const line=el(list,"div","time-row"+(i===selected?" active":"")),locked=t.items.some(e=>e.locked);
      const title=t.items.length>1?"묶음 "+t.items.length+"개":(t.first.text||t.first.chart||t.first.variant||t.first.kind).split("\n")[0];
      const name=button(line,(i+1)+". "+title.slice(0,22),()=>{selected=i;now=t.abs;draw()},"time-name");
      name.title=title;name.draggable=true;
      name.ondragstart=ev=>ev.dataTransfer?.setData("text/plain",String(i));
      name.ondragover=ev=>ev.preventDefault();
      name.ondrop=ev=>{ev.preventDefault();const v=Number(ev.dataTransfer?.getData("text/plain"));if(Number.isInteger(v)&&tracks[v])move(v,i)};
      const axis=el(line,"div","time-axis");
      const brief=el(axis,"span","time-brief",trigger[t.cue.when]+" · "+({none:"없음",auto:"고유 효과",rise:"올라오기",reveal:"펼치기",fade:"서서히"})[t.first.motion]);
      brief.title=brief.textContent??"";
      const bar=el(axis,"div","time-block"+(t.cue.when==="click"?" click":""));
      bar.textContent=(t.cue.when==="click"?"클릭 · ":"")+fmt(t.abs);
      bar.title=trigger[t.cue.when]+" · "+fmt(t.first.duration);
      bar.style.left=t.abs/total*100+"%";bar.style.width=t.first.duration/total*100+"%";
      el(bar,"span","time-handle");
      bar.onpointerdown=ev=>{
        if(locked)return;
        bar.setPointerCapture(ev.pointerId);
        const resize=(ev.target as Element).classList.contains("time-handle"),width=axis.getBoundingClientRect().width;
        const origin=resize?t.first.duration:t.first.delay;
        const next=(x:number)=>clamp(Math.round((origin+(x-ev.clientX)*total/width)/10)*10,0,resize?30000:60000);
        bar.onpointermove=m=>{const v=next(m.clientX);bar.style[resize?"width":"left"]=(resize?v:t.abs-origin+v)/total*100+"%";bar.textContent=fmt(v)};
        bar.onpointercancel=()=>draw();
        bar.onpointerup=m=>{t.first[resize?"duration":"delay"]=next(m.clientX);selected=i;draw()};
      };
      const arrows=row(line);
      button(arrows,"↑",()=>move(i,i-1)).disabled=locked||!i;
      button(arrows,"↓",()=>move(i,i+1)).disabled=locked||i===tracks.length-1;
    });
    lane.scrollTop=scroll;lane.scrollLeft=left;
    const e=chosen.first,cue=e.cue??baseCue(selected);
    function update(change:Partial<Cue>){e.cue={...cue,...change};draw()}
    if(chosen.items.some(e=>e.locked))el(details,"small","","이 그룹의 잠금을 풀면 시간을 조절할 수 있습니다.");
    else{
      const line=row(details);
      select(line,"시작 방식",trigger,cue.when,v=>update({when:v as Cue["when"]}));
      select(line,"등장",{auto:"고유 효과",none:"없음",fade:"서서히",rise:"올라오기",reveal:"펼치기"},e.motion,v=>{e.motion=v as typeof e.motion;draw()});
      number(line,"지연 ms",e.delay,0,60000,v=>{e.delay=v;draw()});
      number(line,"길이 ms",e.duration,0,30000,v=>{e.duration=v;draw()});
      const extra=row(details);
      select(extra,"강조 효과",{none:"강조 없음",pulse:"확대 강조",glow:"밝게 강조"},cue.accent,v=>update({accent:v as Cue["accent"]}));
      select(extra,"퇴장 효과",{none:"계속 표시",fade:"서서히 퇴장",up:"위로 퇴장"},cue.exit,v=>update({exit:v as Cue["exit"]}));
      if(cue.exit!=="none")number(extra,"유지 ms",cue.hold,0,60000,v=>update({hold:v}));
      button(extra,"고유 효과 복원",()=>{e.motion="auto";e.delay=0;e.duration=850;update(baseCue(selected))});
      button(extra,"기존 설정 복원",()=>{
        for(const item of chosen.items){
          const before=page.items.find(v=>v.id===item.id)!;
          Object.assign(item,{motion:before.motion,delay:before.delay,duration:before.duration,cue:before.cue?clone(before.cue):undefined});
        }
        draw();
      });
    }
    if(!reset&&solo)seekTo(chosen.abs);else seekTo(now);
  }
  let gap=100;number(foot,"간격 ms",gap,0,60000,v=>gap=v);
  button(foot,"간격 일괄",()=>{schedule(s).forEach((t,i)=>{if(!t.first.locked)t.first.delay=i?gap:0});draw()});
  button(foot,"자동 순서",()=>{schedule(s).forEach((t,i)=>{if(!t.first.locked){t.first.delay=i?gap:0;t.first.cue={...t.cue,when:i?"after":"start"}}});draw()});
  button(foot,"원래대로",()=>{for(const e of s.items)if(!e.locked){delete e.cue;e.delay=0;e.duration=850;e.motion="auto"}draw()});
  button(foot,"순서 적용",()=>{assign();save(s);close()},"primary");
  const ob=new MutationObserver(()=>{if(!panel.isConnected){pause();stop?.();ob.disconnect()}});ob.observe(root,{childList:true});
  draw();
}
