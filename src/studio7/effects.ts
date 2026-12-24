import { stageMotion,motionEngine } from "../v2/motion";
import { makeElement } from "../v2/dom";

// This function also runs in exported, script-hashed HTML. All dependencies
// including the original chart and Pele animation implementation are injected.
export function runStudioEffects(plate:HTMLElement,enter:ReturnType<typeof stageMotion>["enterDiagram"],only?:string){
  const win=plate.ownerDocument.defaultView!;
  const owned:Animation[]=[];
  const reduced=win.matchMedia("(prefers-reduced-motion: reduce)");
  const stop=()=>{for(const a of owned)a.cancel();owned.length=0};
  for(const box of Array.from(plate.querySelectorAll<HTMLElement>('.box:not(.native)'))){
    if(only&&box.dataset.id!==only)continue;
    const d=box.dataset,seq=d.phase!==undefined;
    if(seq&&!only&&plate.dataset.step!==undefined&&d.phase!==plate.dataset.step)continue;
    const delay=only?0:seq?Number(plate.dataset.step===undefined?d.abs:d.rel):parseFloat(box.style.animationDelay)||0;
    const duration=parseFloat(box.style.animationDuration)||0;
    if(!box.animate||reduced.matches)continue;
    function effect(frames:Keyframe[],start:number,ms:number,fill:FillMode="backwards"){
      const a=box.animate(frames,{delay:start,duration:ms,fill,easing:"ease-out"});a.id="studio-cue";owned.push(a);
    }
    if(seq){
      let tail=delay+duration;
      if(delay>0)effect([{opacity:0},{opacity:0}],0,delay,"none");
      if(d.fx==="rise")effect([{opacity:0,translate:"0 28px"},{opacity:1,translate:"0 0"}],delay,duration);
      if(d.fx==="fade")effect([{opacity:0},{opacity:1}],delay,duration);
      if(d.fx==="reveal")effect([{clipPath:"inset(0 100% 0 0)"},{clipPath:"inset(0)"}],delay,duration);
      if(d.accent!=="none"){
        effect(d.accent==="pulse"?[{scale:"1"},{scale:"1.06"},{scale:"1"}]:[{filter:"brightness(1)"},{filter:"brightness(1.6)"},{filter:"brightness(1)"}],tail,400,"none");tail+=400;
      }
      if(d.exit!=="none"){
        effect([{opacity:1},{opacity:0,translate:d.exit==="up"?"0 -26px":"0 0",visibility:"hidden"}],tail+Number(d.hold),350,"forwards");
      }
    }
    if(!duration||d.fx!=="auto")continue;
    const diagram=box.querySelector<HTMLElement>(".viz,.diagram");
    if(diagram&&enter(diagram,delay,duration,owned))continue;
    const paths=Array.from(box.querySelectorAll<SVGPathElement>("[data-edge] path"));
    for(const [i,path] of paths.entries()){
      const l=path.getTotalLength();
      if(!l||path.hasAttribute("stroke-dasharray"))continue;
      const effect=path.animate([{strokeDasharray:l+" "+l,strokeDashoffset:l},{strokeDasharray:l+" "+l,strokeDashoffset:0}],{delay:delay+duration*(.11+.37*i/paths.length),duration:duration*.46,fill:"backwards"});
      effect.id="studio-edge";owned.push(effect);
    }
    const parts=Array.from(box.querySelectorAll<HTMLElement>("tr,.part,[data-node],.pele-node,.pele-period"));
    const nodes=parts.length&&parts.length<200?parts:[box];
    for(const [i,el] of nodes.entries()){
      const along=el.matches("tr");
      const animation=el.animate([{opacity:0,translate:along?"-10px 0":"0 10px"},{opacity:1,translate:"0 0"}],{
        delay:delay+duration*(nodes.length===1?0:.59*i/(nodes.length-1)),
        duration:duration*(nodes.length===1?.86:.4),easing:"cubic-bezier(.2,.72,.24,1)",fill:"backwards"});
      animation.id=along?"studio-row":el.hasAttribute("data-node")?"studio-node":"studio-item";owned.push(animation);
    }
  }
  reduced.addEventListener?.("change",stop);
  return ()=>{stop();reduced.removeEventListener?.("change",stop)};
}
export function playItems(plate:HTMLElement,only?:string){
  const doc=plate.ownerDocument;
  const helper=stageMotion(doc,motionEngine(),()=>true,makeElement);
  doc.defaultView!.removeEventListener("beforeprint",helper.stop);
  return runStudioEffects(plate,helper.enterDiagram,only);
}
