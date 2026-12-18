import {witness} from "./prose/visible-passage";
import type {SlideIntent} from "./slide-intent";
import type {Box,Point,VisibleStructure,VisibleText} from "../section/visible-structure";
import {observedPlots} from "../section/visible-structure";
import {visibleName} from "./visible-name";

import {provedGroups,sequenceInk} from "./physical";
import {checkHierarchy} from "../section/visible-hierarchy";

export interface SlideVerdict {
  status:"pass"|"violation"|"unknown"|"protected";
  satisfied?:string[];
  reasons:string[];
  risk:number;
  repair:"none"|"source"|"placement"|"representation"|"boundary"|"preserve";
  metrics:{texts:number;marks:number;images:number;matched:number;supportRisk?:number};
}

function locate(items:VisibleText[]){
  const labels=items.map(item=>({item,name:visibleName(item.text)}));
  const flows=new Map<number,VisibleText[]>();
  for(const t of items){
    if(t.flow===undefined||t.kind==="label")continue;
    const group=flows.get(t.flow)??[];
    group.push(t);flows.set(t.flow,group);
  }
  for(const runs of flows.values()){
    if(runs.length<2)continue;
    const name=visibleName(runs.map(t=>t.text).join(""));
    const item=runs.reduce((a,b)=>a.text.length>=b.text.length?a:b);
    const combined={...item,cropped:runs.some(t=>t.cropped),contrast:Math.min(...runs.map(t=>t.contrast??21))};
    labels.push({name,item:combined});
  }
  const cache=new Map<string,VisibleText[]>();
  return (anchor:string)=>{
    const key=visibleName(anchor);
    let matches=cache.get(key);
    if(!matches){
      const exact=key.length<3||/^[+-]?[\d.,%]+$/u.test(key);
      const hits=labels.filter(({name,item})=>key&&(name===key||
        (!exact&&item.kind!=="cell"&&item.kind!=="label"&&name.includes(key))));
      matches=hits.filter(({item},i)=>item.flow===undefined||item.kind==="label"||
        hits.findIndex(h=>h.item.flow===item.flow)===i).map(x=>x.item);
      cache.set(key,matches);
    }
    return matches;
  };
}
const legible=(item:VisibleText)=>!item.cropped&&(item.contrast===undefined||item.contrast>=1.5);

function gap(a:Box,b:Box){
  return Math.hypot(Math.max(0,a.x-b.x-b.w,b.x-a.x-a.w),Math.max(0,a.y-b.y-b.h,b.y-a.y-a.h));
}
const near=(p:Point,t:VisibleText)=>gap({...p,w:0,h:0},t.box)<=t.size;
const inside=(a:Box,b:Box)=>a.x>=b.x-1&&a.y>=b.y-1&&a.x+a.w<=b.x+b.w+1&&a.y+a.h<=b.y+b.h+1;

function association(v:VisibleStructure,anchor:VisibleText,note:VisibleText){
  if(anchor===note)return;
  if(note.size<anchor.size*.25)return "qualifier-unreadable";
  const a=anchor.box,b=note.box;
  const em=Math.max(anchor.size,note.size);
  const belongs=(t:VisibleText)=>v.frames.filter(f=>inside(t.box,f)).sort((x,y)=>x.w*x.h-y.w*y.h)[0];
  const frame=belongs(note), shared=frame&&frame===belongs(anchor);
  if(anchor.kind==="cell"&&note.kind==="cell"&&shared&&
    Math.abs(a.y+a.h/2-b.y-b.h/2)<em*.65)return;
  for(const {endpoints,kind} of v.marks){
    if(kind!=="connector"||!endpoints)continue;
    const [p,q]=endpoints;
    if((near(p,anchor)&&near(q,note))||(near(q,anchor)&&near(p,note)))return;
  }
  const distance=gap(a,b);
  if(distance<em*2)return;
  const attached=v.items.some(t=>t!==anchor&&t!==note&&t.kind!=="heading"&&legible(t)&&
    gap(t.box,b)<Math.min(distance/3,1.5*em)&&(!frame||inside(t.box,frame)));
  if(attached&&((frame&&!shared)||(distance>em*6&&(!shared||Math.abs(a.x-b.x)>em*3))))return "qualifier-misbound";
  if(!shared&&distance>6*em)return "weak-association";
}

const medium=(t:VisibleText)=>t.kind==="heading"?"text":t.kind;
function compare(a:VisibleText,b:VisibleText){
  const stronger=(x:VisibleText,y:VisibleText)=>x.size>=y.size*1.35||
    (x.size>=y.size*1.1&&x.weight-y.weight>=140)||x.weight-y.weight>=260;
  const fainter=(x:VisibleText,y:VisibleText)=>x.contrast!==undefined&&y.contrast!==undefined&&
    x.contrast<3&&y.contrast>x.contrast*2;
  const up=stronger(a,b)||fainter(b,a),down=stronger(b,a)||fainter(a,b);
  return up&&down?"mixed":up?"stronger":down?"weaker":"equal";
}

type Flag=(code:string,action:SlideVerdict["repair"],severity?:SlideVerdict["status"])=>void;

function checkPair(intent:SlideIntent,v:VisibleStructure,flag:Flag){
  if(intent.primary.length!==1||!intent.forbidden.length)return;
  const expected=[...intent.primary,...intent.forbidden].map(visibleName);
  const labels=v.items.filter(t=>t.kind==="label"&&legible(t)&&expected.includes(visibleName(t.text)));
  const columns=v.marks.filter(m=>m.kind==="line"&&m.box.w<1&&m.box.h>0&&(m.contrast??2)>1.01)
    .map(({box:axis})=>labels.filter(t=>{
      const gap=axis.x-t.box.x-t.box.w,y=t.box.y+t.box.h/2;
      return gap>=-1&&gap<t.size*1.5&&y>=axis.y&&y<=axis.y+axis.h;
    }).sort((a,b)=>a.box.y-b.box.y)).filter(rows=>rows.length);
  if(columns.length!==2){
    if(columns.length)flag("unverified-pair","representation");
    return;
  }
  const [left,right]=columns;
  if(left.some((t,i)=>right[i]&&visibleName(t.text)!==visibleName(right[i].text)))
    flag("different-order","placement","violation");
  for(const column of columns){
    const names=column.map(t=>visibleName(t.text));
    if(expected.some(s=>!names.includes(s))){
      flag("missing-focus","representation","violation");
      continue;
    }
    const chosen=column[names.indexOf(expected[0])];
    for(const row of column){
      if(row===chosen)continue;
      if(row.weight>chosen.weight+120)flag("competing-focus","representation","violation");
      else if(chosen.weight-row.weight<120&&compare(chosen,row)!=="stronger")flag("weak-focus","representation");
    }
  }
}

function checkPlots(intent:SlideIntent,visible:VisibleStructure,flag:Flag) {
  const plots=observedPlots(visible);
  if(!plots.length){
    const cells=visible.items.filter(t=>t.kind==="cell"&&legible(t));
    const names=new Set(cells.map(t=>visibleName(t.text)));
    const periods=intent.task?.periods??[];
    const hasPeriods=periods.length>0&&periods.every(t=>names.has(visibleName(t)));
    if(!hasPeriods||!cells.some(t=>/\d/.test(t.text)&&!periods.includes(t.text)))flag("trend-evidence-unobserved","source");
    return;
  }
  const reject=(code:string)=>flag(code,"representation","violation");
  const names=(list:string[])=>list.map(visibleName);
  const primary=names(intent.primary),peers=names(intent.peers),other=names(intent.forbidden);
  const expected=[...primary,...peers,...other];
  const owner=plots.map(p=>visibleName(p.label?.text??""));
  if(plots.length===1&&expected.length>1&&!expected.includes(owner[0])){
    flag("unverified-chart","representation");
    return;
  }
  if(expected.some(name=>!owner.includes(name)))reject("missing-focus");
  if(owner.some(name=>!expected.includes(name)))flag("anchor-ambiguous","source");
  const base=plots[0];
  const focused=plots.filter((_,i)=>primary.includes(owner[i]));
  const controls=plots.filter((_,i)=>other.includes(owner[i]));
  const maxStroke=(t:typeof base)=>Math.max(0,...t.widths);
  const maxDot=(t:typeof base)=>Math.max(0,...t.dots.map(p=>p.diameter));
  for(const [i,p] of plots.entries()){
    const {dots,widths,plot,scale}=p;
    const dates=intent.task?.periods;
    if(dates?.length&&intent.window==="last"&&dates.some(label=>!p.times.includes(label)&&
      !visible.items.some(t=>t.kind==="cell"&&legible(t)&&t.text===label)))reject("wrong-window");
    if(dates?.length&&scale[3]&&(scale[3]!==dates[dates.length-1]||
      (intent.window!=="last"&&scale[2]&&scale[2]!==dates[0])))reject("wrong-window");
    if(scale.some(t=>!t))flag("scale-unobserved","representation");
    else if(scale.some((t,k)=>t!==base.scale[k])||Math.abs(plot.h-base.plot.h)>1||
      Math.abs(plot.w-base.plot.w)>1)reject("different-scales");
    if(dots.length<2||dots.length!==base.dots.length||widths.includes(0)||
      Math.abs(dots[0].x-plot.x)>1||Math.abs(dots[dots.length-1].x-plot.x-plot.w)>1){
      reject("incomplete-trace");
      return;
    }
    if(dots.some((d,k)=>Math.abs(d.x-plot.x-base.dots[k].x+base.plot.x)>1))reject("different-scales");
    if(intent.direction&&intent.window){
      const start=intent.window==="all"?1:dots.length-1;
      const deltas=dots.slice(start).map((d,k)=>(d.y-dots[k+start-1].y)*(intent.direction==="down"?1:-1));
      if(primary.includes(owner[i])?deltas.some(d=>d<=0):other.includes(owner[i])&&deltas.every(d=>d>0))
        reject("wrong-direction");
    }
  }
  const equal=focused.length?focused:plots;
  for(const p of equal.slice(1)){
    const a=equal[0];
    if((a.label&&p.label&&["stronger","weaker"].includes(compare(a.label,p.label)))||
      p.widths.some((w,k)=>Math.abs(w-a.widths[k])>w*.25)||
      p.dots.some((d,k)=>a.dots[k]&&Math.abs(d.diameter-a.dots[k].diameter)>d.diameter*.25))reject("unequal-peers");
  }
  for(const p of focused)for(const control of controls){
    const baseStroke=maxStroke(control),baseDot=maxDot(control);
    if(baseStroke>maxStroke(p)*1.2||baseDot>maxDot(p)*1.2||
      control.widths.some((w,k)=>w>p.widths[k]*1.2)||
      control.dots.some((d,k)=>p.dots[k]&&d.diameter>p.dots[k].diameter*1.2)||
      (control.label&&p.label&&compare(control.label,p.label)==="stronger"))reject("competing-focus");
    else if(baseStroke>0){
      const strong=p.widths.map(w=>w>=baseStroke*1.25);
      if(!strong.some(Boolean)){
        if(p.label&&control.label&&compare(p.label,control.label)==="stronger")reject("competing-focus");
        else flag("weak-focus","representation");
      }else if(intent.window&&strong.some((on,i)=>on!==(intent.window==="all"||i===strong.length-1)))reject("wrong-window");
    }
  }
}

export function slideVerdict(intent:SlideIntent,visible:VisibleStructure):SlideVerdict {
  const metrics={texts:visible.items.length,marks:visible.marks.length,images:visible.images.length,matched:0,supportRisk:0};
  const issues=new Set<string>();
  let status:SlideVerdict["status"]="pass", repair:SlideVerdict["repair"]="none";
  function flag(code:string,action:SlideVerdict["repair"],severity:SlideVerdict["status"]="unknown"){
    issues.add(code);
    if(status==="pass"||(status==="unknown"&&severity==="violation")){
      status=severity;
      repair=action;
    }
  }
  let witnessed:string[]=[];
  function result():SlideVerdict {
    const obligations=intent.hierarchy?.scope?.obligations;
    const groups=intent.readingGroups;
    const sound=status==="pass";
    if(sound&&groups?.length){
      const observed=provedGroups(groups,visible.items);
      witnessed=[...witnessed,...observed];
      if(observed.length!==groups.length)flag("incomplete-reading-group","placement");
    }
    const risk=issues.size+Math.min(9,metrics.supportRisk)+(status==="violation"?100:status==="unknown"?10:0);
    return {status,reasons:Array.from(issues),risk,repair,metrics,
      ...(obligations?.length||groups?.length?{satisfied:sound?witnessed:[]}:{})};
  }
  if(intent.status!=="resolved"){
    if(intent.status==="protected")flag("protected-source","preserve","protected");
    else if(intent.status==="conflict")flag("conflicting-purposes","boundary","violation");
    else {
      flag("unresolved-intent","source");
      if(intent.reasons?.includes("unattached-qualification"))flag("anchor-ambiguous","source");
    }
    return result();
  }
  if(!visible.items.length||visible.width<=0||visible.height<=0){
    flag(visible.images.length?"image-content":"no-observations","source");
    return result();
  }
  if(intent.hierarchy){
    const h=checkHierarchy(intent.hierarchy,visible);
    witnessed=h.satisfied??[];
    for(const code of h.violations)flag(code,"placement","violation");
    for(const code of h.unknown)flag(code,"placement");
    metrics.supportRisk+=h.risk;
  }
  const find=locate(visible.items);
  const read=(s:string)=>{
    const found=find(s).filter(legible);
    if(found.length||intent.primary[0]!==s&&intent.peers[0]!==s)return found;
    const passage=witness<VisibleText>(intent,visible);
    return passage?[passage]:[];
  };
  const focus=[...intent.primary,...intent.peers];
  const matched=focus.filter(s=>read(s).length||
    intent.purpose==="sequence"&&intent.peers.length===1&&!intent.primary.length&&sequenceInk(s,visible.items));
  metrics.matched=matched.length;
  if(!matched.length){
    flag("primary-unobserved","source");
    return result();
  }
  if(matched.length<focus.length){
    if(intent.peers.some(s=>!read(s).length))flag("peer-missing","placement","violation");
    else flag("primary-unobserved","source");
  }
  const primary=intent.primary.flatMap(read);
  for(const s of new Set(intent.evidence)){
    const proof=read(s);
    if(!proof.length)flag("evidence-missing","placement","violation");
    else {
      const bindings=intent.links?.filter(l=>l.to===s)??[];
      if(!bindings.length){
        if(primary.length&&proof.every(t=>primary.every(main=>association(visible,main,t))))metrics.supportRisk++;
        continue;
      }
      const anchors=bindings.flatMap(l=>read(l.from));
      if(anchors.length!==1||proof.length!==1){
        flag("evidence-owner-ambiguous","source");continue;
      }
      const note=proof[0],owner=anchors[0];
      const rivals=(intent.links??[]).filter(l=>l.to!==s&&l.from!==bindings[0].from).flatMap(l=>read(l.from));
      const wrongFrame=visible.frames.some(f=>inside(note.box,f)&&!inside(owner.box,f)&&rivals.some(r=>inside(r.box,f)));
      const issue=association(visible,owner,note);
      if(wrongFrame||issue==="qualifier-misbound")flag("evidence-misbound","placement","violation");
      else if(issue)metrics.supportRisk++;
    }
  }
  for(const s of intent.qualifiers){
    const notes=read(s);
    if(!notes.length){
      flag(find(s).length?"qualifier-unreadable":"qualifier-missing","placement","violation");
      continue;
    }
    if(notes.every(t=>(t.contrast??3)<3))metrics.supportRisk++;
    const owners=intent.links?.filter(link=>link.to===s).map(link=>link.from);
    const targets=owners?.length?owners:focus.concat(intent.evidence??[]);
    const anchors=Array.from(new Set(targets.flatMap(read)));
    if(notes.length!==1||anchors.length!==1){
      flag("anchor-ambiguous","source");
      continue;
    }
    const issue=association(visible,anchors[0],notes[0]);
    if(issue)flag(issue,"placement",issue==="weak-association"?"unknown":"violation");
  }
  const peers=intent.peers.length?intent.peers.flatMap(read):intent.primary.length>1?primary:[];
  const inks=new Map<VisibleText["kind"],Map<string,number>>();
  for(const t of peers){
    if(!t.ink)continue;
    const counts=inks.get(t.kind)??new Map<string,number>();
    counts.set(t.ink,(counts.get(t.ink)??0)+1);
    inks.set(t.kind,counts);
  }
  for(const counts of inks.values()){
    const uses=Array.from(counts.values());
    if(uses.length===2&&uses.includes(1)&&Math.max(...uses)>1)flag("isolated-accent","placement");
  }
  for(const [i,a] of peers.entries())for(const b of peers.slice(i+1)){
    if(medium(a)!==medium(b))continue;
    const rank=compare(a,b);
    if(rank==="mixed")flag("mixed-signals","placement");
    else if(rank!=="equal")flag("unequal-peers","placement","violation");
  }
  if(intent.purpose==="trend")checkPlots(intent,visible,flag);
  if(intent.task?.operation==="increase"||intent.task?.operation==="decrease")checkPair(intent,visible,flag);
  for(const rival of intent.forbidden.flatMap(read))for(const target of primary){
    if(medium(rival)!==medium(target))continue;
    const rank=compare(rival,target);
    if(rank==="stronger")flag("competing-focus","representation","violation");
    if(rank==="mixed")flag("mixed-signals","placement");
  }
  if(primary.length&&intent.purpose!=="trend"){
    const size=Math.max(...primary.map(t=>t.size));
    if(visible.items.some(t=>t.kind==="text"&&legible(t)&&t.size>=size*1.8&&!primary.includes(t)))flag("weak-focus","placement");
  }
  if(visible.images.some(b=>b.w*b.h>visible.width*visible.height*.35))flag("image-content","source");
  return result();
}
