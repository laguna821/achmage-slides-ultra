import {type Slide,type Item,type Look,type Box,geometry,clone,blank,createElement,uid,slide} from "./model";
import {validateCell,type Extras,type GraphStyle,type CellStyle} from "./advanced";
import {ensureSheet} from "./cells";
import {chartNames} from "../v3/profile";
import {validateDeck} from "./project";
import {insert,search} from "./design";
import {markup,renderSlide} from "./render";
import type {UI} from "./ui";

export const paintModes={all:"전체 서식",color:"색상",type:"글자",edge:"테두리·배경·그림자",size:"크기·위치",chart:"차트 서식",motion:"애니메이션"};
type Mode=keyof typeof paintModes;
type Slot=Box&Look&Pick<Item,"kind"|"role"|"variant"|"tones"|"font"|"chart">&Pick<Extras,"frame"|"chartStyle"|"cue"|"outline"|"shadow"|"stroke">&{path?:number[];swatches?:Record<string,string>;cells?:Record<string,CellStyle>};
type Preset={id:string;name:string;tags:string[];favorite:boolean;used:number;type:"slide"|"group"|"item";paper:string;accent:string;slots:Slot[]};
const types={slide:"장표",group:"그룹",item:"개체"};
const styles=new Set(search("","insert").filter(c=>["list","shape","table"].includes(c.kind)).map(c=>c.kind+"/"+c.id));
const privateKeys=["name","axisX","axisY","lo","hi","step","names","center","unit"] as const;
function chartLook(g:GraphStyle){
  const copy=clone(g);
  for(const key of privateKeys)delete copy[key];
  return copy;
}
// Do not serialize a project object, source identifiers or data labels into a preset.
export function capture(e:Item):Slot{
  const {kind,role,color,fill,size,bold,align,motion,duration,delay,rotation}=e;
  const slot:Slot={...geometry(e),kind,role,color,fill,size,bold,align,motion,duration,delay,rotation,variant:styles.has(kind+"/"+e.variant)?e.variant:""};
  if(e.tones)slot.tones=Object.fromEntries(Object.entries(e.tones).filter(([key])=>!key.startsWith("row-")));
  if(e.font)slot.font=e.font;
  if(e.chart)slot.chart=e.chart;
  if(e.chartStyle)slot.chartStyle=chartLook(e.chartStyle);
  const swatches:Record<string,string>={};
  e.rowIds?.forEach((id,i)=>{const c=e.tones?.["row-"+id];if(c)swatches["r"+i]=c});
  e.nodes?.forEach((n,i)=>{if(n.color)swatches["n"+i]=n.color});
  if(Object.keys(swatches).length)slot.swatches=swatches;
  if(e.sheet){
    const cells:Record<string,CellStyle>={};
    for(const [key,v] of Object.entries(e.sheet.cells)){
      const [row,col]=key.split(":");
      const style=clone(v);delete style.threshold;
      if(style.rule&&!["min","max"].includes(style.rule))delete style.rule;
      if(Object.keys(style).length)cells[e.rowIds.indexOf(row)+":"+e.sheet.cols.indexOf(col)]=style;
    }
    if(Object.keys(cells).length)slot.cells=cells;
  }
  for(const key of ["cue","frame","outline","shadow","stroke"] as const)if(e[key]!==undefined)Object.assign(slot,{[key]:clone(e[key])});
  return slot;
}
export function paint(e:Item,slot:Slot,mode:Mode,placement=false){
  if(e.locked)return;
  const all=mode==="all",p=clone(slot);
  if(all||mode==="color"){
    e.fill=p.fill;e.color=p.color;
    const local=Object.entries(e.tones??{}).filter(([key])=>key.startsWith("row-"));
    e.tones={...p.tones,...Object.fromEntries(local)};
  }
  if(all||mode==="type"){e.font=p.font;e.size=p.size;e.bold=p.bold;e.align=p.align}
  if(all||mode==="edge"){e.fill=p.fill;e.shadow=p.shadow;e.outline=p.outline;e.stroke=p.stroke}
  if(mode==="size"||placement){e.w=p.w;e.h=p.h;e.rotation=p.rotation;e.x=p.x;e.y=p.y}
  if(all||mode==="motion"){
    e.motion=p.motion;e.delay=p.delay;e.duration=p.duration;
    e.cue=p.cue?{...p.cue,order:placement?p.cue.order:e.cue?.order??p.cue.order}:undefined;
  }
  if((all||mode==="color"||mode==="chart")&&e.kind===p.kind){
    for(const [key,color] of Object.entries(p.swatches??{})){
      const n=Number(key.slice(1));
      if(key[0]==="r"&&e.rowIds[n])(e.tones??={})["row-"+e.rowIds[n]]=color;
      if(key[0]==="n"&&e.nodes[n])e.nodes[n].color=color;
    }
  }
  if(all&&e.kind===p.kind){
    if(e.kind==="table"&&p.cells){
      const t=ensureSheet(e);
      for(const [key,style] of Object.entries(p.cells)){
        const [i,j]=key.split(":").map(Number);
        if(e.rowIds[i]&&t.cols[j]){
          const cell=e.rowIds[i]+":"+t.cols[j];t.cells[cell]={...t.cells[cell],...style};
        }
      }
    }
    if(p.variant)e.variant=p.variant;
    if(e.kind==="image"){e.frame=p.frame;delete e.cropBase}
  }
  if((all||mode==="chart")&&e.kind==="chart"&&p.kind==="chart"){
    const g=e.chartStyle??{};
    e.chartStyle={...Object.fromEntries(privateKeys.filter(k=>g[k]!==undefined).map(k=>[k,g[k]])),...p.chartStyle};
    if(mode==="chart"&&p.tones)e.tones={...e.tones,...p.tones};
  }
}
export function makeDesign(s:Slide,name:string,tags:string[]=[],ids?:Set<string>):Preset{
  const list=s.items.filter(e=>!e.hidden&&(!ids||ids.has(e.id)));
  if(!list.length)throw Error("보이는 개체를 먼저 선택해 주세요.");
  const groups=new Map<string,number>();
  const slots=list.map(e=>{
    const p=capture(e);
    if(e.group)p.path=[e.group,...e.subgroups??[]].map(key=>{if(!groups.has(key))groups.set(key,groups.size);return groups.get(key)!});
    return p;
  });
  return {id:uid(),name:name.trim().slice(0,80)||"내 디자인",tags:tags.slice(0,15),favorite:false,used:Date.now(),type:!ids?"slide":slots.length>1?"group":"item",paper:s.paper,accent:s.accent,slots};
}
export function useDesign(s:Slide,p:Preset,ids?:Set<string>){
  const list=s.items.filter(e=>!e.hidden&&(p.type==="slide"||ids?.has(e.id)));
  if(!list.length||list.length!==p.slots.length)throw Error(p.type==="slide"?"보이는 개체 수가 맞는 장표를 선택하세요.":p.slots.length+"개 개체를 선택하세요.");
  const pool=p.slots.slice(),groups=new Map<number,string>();
  const targets=list.map(e=>{
    const i=pool.findIndex(a=>a.kind===e.kind&&(p.type!=="slide"||e.role===a.role));
    if(i<0)throw Error("개체 종류나 역할이 맞지 않아 적용하지 않았습니다.");
    return [e,pool.splice(i,1)[0]] as const;
  });
  if(p.type==="slide"){s.paper=p.paper;s.accent=p.accent}
  const preserveGroup=list.some(e=>e.locked||e.group&&s.items.some(i=>i.group===e.group&&!list.includes(i)));
  if(list.every(e=>e.locked))throw Error("잠긴 개체입니다.");
  for(const [e,a] of targets){
    if(e.locked)continue;
    paint(e,a,"all",p.type!=="item");
    if(p.type!=="item"&&!preserveGroup){
      const path=a.path?.map(k=>{if(!groups.has(k))groups.set(k,uid());return groups.get(k)!});
      e.group=path?.[0];e.subgroups=path&&path.length>1?path.slice(1):undefined;
    }
  }
  s.layout="manual";
}
function ok(value:unknown):asserts value{if(!value)throw Error("지원하지 않는 디자인 파일입니다. 기존 보관함은 유지됩니다.")}
export function decodeDesign(raw:string):Preset[]{
  ok(raw.length<8*1024*1024);
  const data=JSON.parse(raw) as {format:string;version:number;designs:Preset[]};
  ok(data?.format==="asudesign"&&data.version===1&&Array.isArray(data.designs)&&data.designs.length<=500);
  const ids=new Set<string>();
  return data.designs.map(p=>{
    ok(Object.hasOwn(types,p.type)&&typeof p.id==="string"&&/^[\w-]{1,100}$/.test(p.id)&&!ids.has(p.id));
    ids.add(p.id);
    ok(typeof p.name==="string"&&p.name.length<=80&&typeof p.favorite==="boolean"&&Number.isSafeInteger(p.used)&&Array.isArray(p.tags)&&p.tags.length<=15&&p.tags.every(t=>typeof t==="string"&&t.length<=40));
    ok(Array.isArray(p.slots)&&p.slots.length>0&&p.slots.length<=500&&(p.type!=="item"||p.slots.length===1));
    const d=blank(),s=slide();s.paper=p.paper;s.accent=p.accent;d.slides=[s];
    const slots=p.slots.map(a=>{
      const safe=capture(a as Item);
      if(a.chart!==undefined)ok(typeof a.chart==="string"&&Object.hasOwn(chartNames,a.chart));
      if(a.swatches!==undefined){
        ok(a.swatches&&typeof a.swatches==="object"&&!Array.isArray(a.swatches));
        for(const [key,v] of Object.entries(a.swatches))ok(/^[rn]\d{1,4}$/.test(key)&&typeof v==="string"&&/^#[\da-f]{6}$/i.test(v));
        safe.swatches=a.swatches;
      }
      if(a.cells!==undefined){
        ok(a.cells&&typeof a.cells==="object"&&!Array.isArray(a.cells));
        for(const [key,v] of Object.entries(a.cells)){
          ok(/^\d{1,4}:\d{1,2}$/.test(key)&&v.threshold===undefined);validateCell(v);
        }
        safe.cells=a.cells;
      }
      ok(typeof safe.bold==="boolean"&&a.variant===safe.variant);
      if(a.path!==undefined){ok(Array.isArray(a.path)&&a.path.length<=13&&a.path.every(v=>Number.isSafeInteger(v)&&v>=0)&&new Set(a.path).size===a.path.length);safe.path=a.path}
      ok(Object.keys(a).every(k=>Object.hasOwn(safe,k))&&(!a.chartStyle||!privateKeys.some(k=>Object.hasOwn(a.chartStyle!,k))));
      s.items.push({...createElement(a.kind),...safe});
      return safe;
    });
    validateDeck(d,new Map());
    const {id,name,tags,favorite,used,type,paper,accent}=p;
    return {id,name,tags,favorite,used,type,paper,accent,slots};
  });
}
export const encodeDesign=(designs:Preset[])=>JSON.stringify({format:"asudesign",version:1,designs});
export type DesignStore={read:()=>Promise<string|undefined>;write:(json:string)=>Promise<void>};
export function browserStore(win:Window):DesignStore{
  const io=(data?:string)=>new Promise<string|undefined>((resolve,reject)=>{
    const req=win.indexedDB.open("asu-device-designs",1);
    req.onupgradeneeded=()=>req.result.createObjectStore("designs");
    req.onerror=req.onblocked=()=>reject(Error("기기 저장소를 열 수 없습니다."));
    req.onsuccess=()=>{
      const db=req.result,tx=db.transaction("designs",data===undefined?"readonly":"readwrite"),store=tx.objectStore("designs");
      const op=data===undefined?store.get("local"):store.put(data,"local");
      tx.oncomplete=()=>{db.close();resolve(data===undefined?op.result as string|undefined:undefined)};
      tx.onabort=()=>{db.close();reject(Error(tx.error?.message||"기기 저장소에 저장할 수 없습니다."))};
    };
  });
  return {read:()=>io(),write:async s=>{await io(s)}};
}
function preview(p:Preset){
  const s=slide();s.accent=p.accent;s.paper=p.paper;
  const choices=search("","insert");
  for(const a of p.slots){
    const c=choices.find(c=>c.kind===a.kind&&(!a.variant||c.id===a.variant)&&(!a.chart||a.kind!=="chart"||c.id===a.chart));
    const sample=a.kind==="image"?{...createElement("image"),asset:"example"}:c&&["list","shape","table","chart","graph"].includes(a.kind)?insert(c):createElement("text",a.role==="title"?"제목":a.kind==="media"?"▷":"예시 문구");
    paint(sample,a,"all",true);s.items.push(sample);
  }
  return s;
}

export function designLibrary(ui:UI,root:HTMLElement,store:DesignStore,write:(data:Uint8Array<ArrayBuffer>)=>Promise<void>){
  const {el,button,modal,input,select,pick,row,run}=ui;
  let memory:Preset[]=[];
  return async(s:Slide,ids:Set<string>,apply:(p:Preset,all:boolean)=>void)=>{
    let local=true,original:string|undefined;
    try{original=await store.read();if(original)memory=decodeDesign(original)}catch{local=false}
    const {panel,close}=modal(root,"개인 디자인 보관함");panel.classList.add("library-panel");
    const status=el(panel,"small","");status.setAttribute("role","status");
    function report(){status.textContent=(local?"이 기기에 저장됩니다. ":"기기 저장소를 쓸 수 없어 현재 창에만 유지됩니다. 파일로 내보내세요. ")+"문구·수치·원본 이미지·주소는 담지 않습니다. 이름과 태그는 파일에 포함됩니다."}
    report();
    const form=row(panel),name=input(form,"","디자인 이름"),tags=input(form,"","태그 · 쉼표로 구분");
    name.maxLength=80;name.className="grow";tags.className="grow";
    const split=(v:string)=>[...new Set(v.split(/[,，]/).map(t=>t.trim().slice(0,40)).filter(Boolean))].slice(0,15);
    async function persist(){
      if(memory.length>500)throw Error("기기당 디자인을 500개까지 저장할 수 있습니다.");
      const data=encodeDesign(memory);decodeDesign(data);
      if(local){
        try{
          if(await store.read()!==original)throw Error("다른 창에서 보관함을 수정했습니다. 다시 열어 주세요.");
          await store.write(data);original=data;
        }catch(err){local=false;report();if(err instanceof Error&&err.message.startsWith("다른 창"))throw err}
      }
      render();
    }
    async function add(selection?:Set<string>){
      const entry=makeDesign(s,name.value||"디자인 "+(memory.length+1),split(tags.value),selection);
      memory=[entry,...memory];filter.value="all";searchBox.value="";name.value=tags.value="";await persist();
    }
    button(form,"장표 저장",()=>add(),"primary");
    if(ids.size)button(form,ids.size===1?"개체 저장":"그룹 저장",()=>add(ids));
    const tools=row(panel),searchBox=input(tools,"","이름·태그 검색");searchBox.className="grow";
    const filter=select(tools,"디자인 분류",{all:"전체",star:"즐겨찾기",recent:"최근 사용",...types},"all",()=>render());
    searchBox.oninput=()=>render();
    const download=(list:Preset[])=>write(new TextEncoder().encode(encodeDesign(list)));
    button(tools,"가져오기",()=>pick(".asudesign",async file=>{
      if(file.size>8*1024*1024)throw Error("8MB 이하의 디자인 파일을 선택하세요.");
      const list=decodeDesign(await file.text());
      if(memory.length+list.length>500)throw Error("기기당 디자인 500개까지만 저장됩니다.");
      for(const entry of list)if(memory.some(p=>p.id===entry.id)){entry.id=uid();entry.name=(entry.name.slice(0,73)+" (복사본)")}
      memory=[...list,...memory];filter.value="all";searchBox.value="";await persist();
    }));
    button(tools,"전체 내보내기",()=>{if(!memory.length)throw Error("저장한 디자인이 없습니다.");return download(memory)});
    const grid=el(panel,"div","library-grid");
    function render(){
      grid.replaceChildren();
      const q=searchBox.value.trim().toLowerCase();
      const hits=memory.filter(p=>[p.name,...p.tags].join(" ").toLowerCase().includes(q)&&
        (filter.value==="all"||filter.value==="recent"||filter.value==="star"&&p.favorite||filter.value===p.type));
      if(filter.value==="recent")hits.sort((a,b)=>b.used-a.used);
      if(!hits.length)el(grid,"small","",memory.length?"검색 결과가 없습니다.":"장표나 선택한 개체를 저장하면 이곳에서 다시 쓸 수 있습니다.");
      function page(n:number){
        for(const p of hits.slice(n,n+12)){
          const card=el(grid,"section","design-card");
          const head=row(card);el(head,"strong","grow",p.name);
          const fav=button(head,p.favorite?"★":"☆",async()=>{p.favorite=!p.favorite;await persist()},p.favorite?"on":"");
          fav.setAttribute("aria-label","즐겨찾기 "+(p.favorite?"해제":"추가"));
          const thumb=el(card,"div","sample");thumb.setAttribute("aria-label","예시 내용으로 미리보기");
          const neutral='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 320 180"><path fill="#d2e5ef" d="M0 0h320v180H0z"/><circle fill="#ffd374" cx="208" cy="60" r="32"/><path fill="#328789" d="M0 160 84 84 162 149 260 104 320 150V180H0Z"/></svg>');
          thumb.append(markup(root.ownerDocument,renderSlide(preview(p),()=>neutral,"sample"+p.id)));
          el(card,"small","",types[p.type]+" · "+p.slots.length+"개  "+p.tags.map(t=>"#"+t).join(" "));
          async function use(all=false){apply(p,all);p.used=Date.now();await persist();close()}
          const actions=row(card);button(actions,"적용",()=>use(),"primary");
          if(p.type==="slide")button(actions,"여러 장",()=>{
            const dialog=modal(root,"여러 장에 적용");
            el(dialog.panel,"p","","개체 수와 역할이 맞는 모든 장표에 적용합니다. 잠긴 개체는 유지합니다.");
            button(dialog.panel,"일치하는 장표에 적용",async()=>{await use(true);dialog.close()},"primary");
          });
          button(actions,"관리",()=>{
            const dlg=modal(root,"디자인 관리");
            const title=input(dlg.panel,p.name,"이름 변경"),labels=input(dlg.panel,p.tags.join(", "),"태그 변경");title.maxLength=80;
            const actions=row(dlg.panel);
            button(actions,"변경 저장",async()=>{p.name=title.value.trim()||p.name;p.tags=split(labels.value);await persist();dlg.close()},"primary");
            button(actions,"복제",async()=>{memory.unshift({...clone(p),id:uid(),name:p.name.slice(0,73)+" (복사본)"});await persist();dlg.close()});
            button(actions,"파일 내보내기",()=>download([p]));
            const remove=button(actions,"삭제",()=>{remove.textContent="삭제 확인";remove.onclick=()=>run(async()=>{memory=memory.filter(t=>t!==p);await persist();dlg.close()})});
          });
        }
        if(hits.length>n+12){const more=button(grid,"더 보기",()=>{more.remove();page(n+12)})}
      }
      page(0);
    }
    render();
  };
}
