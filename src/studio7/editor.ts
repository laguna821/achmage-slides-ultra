import {type DesignStore,designLibrary,browserStore,capture,paint,paintModes,useDesign} from "./library";
import {timeline} from "./timeline";
import {chartPanel} from "./charts";
import {picturePanel} from "./pictures";
import {bounds,translate,scaleSet,rotateSet,regroup,detach,guide,type Guide} from "./geometry";
import { extrasStyle } from "./extrasStyle";
import { mountVideos,publicLink,videoLink,type ImageLoader } from "./links";
import { playItems } from "./effects";
import { mountReview } from "./review";
import type { Decoration,Project } from "./scene";
import { diagramFromList, placeItem, vacantBox, type Point } from "./editing";
import { movie } from "./movie";
import { publishPanel,type SiteAccess } from "./publish";
import { makeElement } from "../v2/dom";
import { ui } from "./ui";
import { pageStyle, markup, renderSlide, exportPresentation, checkFit } from "./render";
import { uiStyle } from "./uiStyle";
import { guideFor,applyRecipe, insert, search, compatible, chartReason, type Choice } from "./design";
import { formatPanel } from "./format";
import { dataPanel, diagramPanel } from "./panels";
import { decodeBytes,openProject, saveProject, putAsset, merge } from "./project";
import { blank, clone, copySlide, createElement, duplicate, applyTemplate, fitBox, fromMarkdown, geometry, History, layout, saveTemplate, slide, uid, validateSlide, clamp, convertElement, type Asset,type Assets,type Deck, type Item, type Slide } from "./model";

import {publicPresentation} from "../share/shared7";
export type StudioHost={
  shared?:{changed:(project:Project)=>void;save:()=>Promise<void>};
  designStore?:DesignStore;
  decorate?:Decoration;remoteImage?:ImageLoader;automatic?:Project;
  persist?:(project:Project,bytes:Uint8Array<ArrayBuffer>)=>Promise<string|undefined>;
  afterDownload?:(bytes:Uint8Array<ArrayBuffer>)=>Promise<string>;
  linked?:boolean;resetTab?:()=>void;
  initial?:{deck:Deck;assets:Assets};markdown?:string; name?:string; page?:number; font?:string;
  save?:(name:string,bytes:Uint8Array<ArrayBuffer>,mime:string)=>Promise<string>;
  read?:(open:(name:string,bytes:Uint8Array<ArrayBuffer>)=>Promise<void>)=>void;
  close?:()=>void;focus?:string;sourceNotice?:string;site?:()=>SiteAccess|undefined;mobile?:boolean;
};
const labels={text:"텍스트",shape:"도형",list:"목록",chart:"차트",table:"표",graph:"다이어그램",mermaid:"Mermaid",image:"이미지",media:"미디어"};
const fileName=(s:string)=>Array.from(s).filter(ch=>ch.charCodeAt(0)>=32).join("").replace(/[\\/:*?"<>|]/g," ").trim().slice(0,90)||"Slides";
export function mountStudio(container:HTMLElement,host:StudioHost={}){
  const doc=container.ownerDocument,win=doc.defaultView!;
  const shadow=container.shadowRoot??container.attachShadow({mode:"open"});
  shadow.replaceChildren();
  let timer=0,painted="",savedOnce=!!host.linked,disposed=false;
  let stopEffects:(()=>void)|undefined;
  let releaseScene:void|(()=>void),pendingSave:Promise<void>|undefined;
  let leavePlayer:(()=>void)|undefined;
  const controls=ui(doc,msg=>{
    shadow.querySelector(".toast")?.remove();
    const toast=el(root,"div","toast",msg);toast.setAttribute("role","status");
    win.clearTimeout(timer);timer=win.setTimeout(()=>toast.remove(),4300);
  });
  const {el,row,button,input,number,select,modal,pick,run,fail}=controls;
  const notice=(message:string)=>fail(new Error(message));
  const style=el(shadow,"style");
  const root=el(shadow,"div","shell");root.tabIndex=-1;
  const top=el(root,"div","top"),rail=el(root,"div","rail"),work=el(root,"main","work"),tools=el(work,"div","row tools"),canvas=el(work,"div","canvas"),stage=el(canvas,"div","stage"),inspector=el(root,"aside","inspector"),bottom=el(root,"div","bottom");
  const brand=el(top,"div","brand","Slides ");el(brand,"b","","Studio");
  let history=new History(host.initial?.deck??(host.markdown?fromMarkdown(host.markdown,host.name):blank(host.name)));
  let base=clone(history.deck),assets:Assets=host.initial?.assets??new Map<string,Asset>(),readOnly=false,saved=history.deck.revision;
  let pageIndex=clamp(host.page??0,0,history.deck.slides.length-1),selection=new Set<string>(host.focus?[host.focus]:[]),lastThumb=-1,dirty=false;
  const deck=()=>history.deck,current=()=>deck().slides[pageIndex],selected=()=>current().items.find(e=>selection.has(e.id));
  const urls=new Map<string,string>();
  function url(id:string){
    const a=assets.get(id);if(!a)return "";
    if(!urls.has(id))urls.set(id,URL.createObjectURL(new Blob([a.data],{type:a.mime})));
    return urls.get(id)!;
  }
  function release(){for(const u of urls.values())URL.revokeObjectURL(u);urls.clear()}
  function font(){
    const entry=Array.from(assets).find(([,a])=>a.mime==="font/woff2");
    const data=entry?url(entry[0]):host.font;
    style.textContent=uiStyle+pageStyle+extrasStyle+(data?'@font-face{font-family:StudioFont;src:url("'+data+'")}':"");
  }
  font();
  function change(fn:(d:Deck,s:Slide)=>void,reset=false){
    if(readOnly)throw Error("새 버전의 파일입니다. 읽기 전용으로 열었습니다.");
    const index=pageIndex;
    history.run(d=>fn(d,d.slides[index]));
    if(reset)selection.clear();
    draw();
  }
  function modify(fn:(e:Item)=>void,includeLocked=false,manual=false) {
    change((_,s)=>{if(manual)s.layout="manual";for(const e of s.items)if(selection.has(e.id)&&(includeLocked||!e.locked))fn(e)});
  }
  function replace(e:Item){
    change((_,s)=>{const i=s.items.findIndex(n=>n.id===e.id);if(i>=0&&!s.items[i].locked)s.items[i]=e});
  }
  function navigate(i:number){pageIndex=clamp(i,0,deck().slides.length-1);selection.clear();draw()}
  function undo(){if(!readOnly){history.undo();draw()}}
  function redo(){if(!readOnly){history.redo();draw()}}
  function remove(){change((_,s)=>s.items=s.items.filter(e=>!selection.has(e.id)||e.locked),true)}
  function address(kind:"image"|"media",target?:Item,point?:Point){
    const isPhoto=kind==="image";
    const {panel,close}=modal(root,isPhoto?"외부 이미지 링크":"외부 동영상 링크");
    const field=input(panel,!isPhoto&&target?.variant==="url"?target.text:"",isPhoto?"이미지 주소":"동영상 주소");
    field.type="url";field.placeholder=isPhoto?"https://…/photo.jpg":"https://youtu.be/…";
    el(panel,"small","",isPhoto?"공개 이미지 주소를 붙여넣으세요. 16MB 이하 PNG, JPG, GIF, WebP를 가져와 편집 파일에 함께 저장합니다.":"YouTube, Vimeo와 MP4·WebM 주소는 장표에서 재생합니다. 그 외 주소는 원본 사이트에서 열립니다. 재생에는 인터넷이 필요합니다.");
    const help=el(panel,"p","link-info");help.setAttribute("aria-live","polite");
    const submit=button(panel,target?"주소 변경":isPhoto?"이미지 추가":"동영상 추가",async()=>{
      const raw=field.value.trim(),url=publicLink(raw);if(!url){help.textContent="공개된 HTTPS 주소를 입력하세요.";field.focus();return}
      const e=target?clone(target):createElement(kind);
      delete e.asset;delete e.localImage;
      const load=async(src:string)=>{
        if(!host.remoteImage)throw Error("현재 환경에서는 이미지 파일을 선택해 주세요.");
        const data=await host.remoteImage(src);
        return putAsset(assets,data.mime,data.data);
      };
      submit.disabled=true;field.disabled=true;help.textContent="불러오는 중…";
      try{
        if(isPhoto){e.asset=await load(url);e.variant="contain";e.text=""}
        else{
          e.text=raw;e.variant="url";const poster=videoLink(raw)?.poster;
          if(poster&&host.remoteImage)e.asset=await Promise.race([load(poster).catch(()=>undefined),new Promise<undefined>(resolve=>win.setTimeout(()=>resolve(undefined),1700))]);
        }
        if(!panel.isConnected||disposed)return;
        close();if(target)replace(e);else add(e,point);
      }catch(err){help.textContent=err instanceof Error?err.message:"주소를 확인하세요."}
      finally{submit.disabled=false;field.disabled=false}
    },"primary");
    field.oninput=()=>{
      const info=videoLink(field.value.trim());
      help.textContent=!info?"":isPhoto?"이미지 파일로 저장됩니다.":info.embed||info.direct?info.brand+" · 장표 안에서 재생"+(info.poster?" · 미리보기 이미지를 가져옵니다.":""):"이 사이트는 외부에서 열립니다.";
    };
    field.onkeydown=ev=>{if(ev.key==="Enter"&&!ev.isComposing){ev.preventDefault();submit.click()}};
    field.focus();
  }
  function textEdit(e:Item){
    if(e.locked)return;
    if(e.kind==="image"&&e.asset)return picturePanel(controls,root,e,url(e.asset),replace);
    if(e.kind==="media"&&e.variant==="url")return address("media",e);
    if(e.kind==="table"||e.kind==="chart")return dataPanel(controls,root,e,replace);
    if(e.kind==="mermaid"||e.kind==="graph")return diagramPanel(controls,root,e,replace);
    const {panel,close}=modal(root,e.kind==="list"?"항목 편집 · 한 줄에 하나씩":"내용 편집");
    const field=el(panel,"textarea","code");field.value=e.text;field.focus();
    if(e.kind==="list")button(panel,"다음 항목 추가",()=>{field.value+="\n";field.focus();field.setSelectionRange(field.value.length,field.value.length)});
    function apply(){replace({...e,text:field.value});close()}
    button(panel,"적용",apply,"primary");
    field.onkeydown=ev=>{if((ev.ctrlKey||ev.metaKey)&&ev.key==="Enter"&&!ev.isComposing)run(apply)};
  }
  function add(e:Item,point?:Point,editAfter=false){
    const page=current();
    if(page.scene&&e.color==="#182e48"&&e.fill==="transparent")e.color=page.scene.ink;
    function finish(){
      selection=new Set([e.id]);draw(false);
      stopEffects?.();stopEffects=playItems(stage.querySelector<HTMLElement>(".plate")!,e.id);
      if(editAfter)textEdit(e);
    }
    const shown=page.items.filter(it=>!it.hidden);
    if(page.layout==="manual"&&shown.length&&!vacantBox(page,e,point)){
      const {panel,close}=modal(root,"요소를 어디에 넣을까요?");
      el(panel,"p","","현재 장표에 빈 공간이 부족합니다. 배치를 선택한 뒤 실행 취소로 되돌릴 수 있습니다.");
      const choices=el(panel,"div","placement");
      const option=(name:string,model:Slide,after=false)=>{
        const b=button(choices,"",()=>{
          change((deck,s)=>{
            if(after)deck.slides.splice(pageIndex+1,0,model);
            else Object.assign(s,model);
          });
          if(after)navigate(pageIndex+1);
          close();finish();
        });
        b.append(markup(doc,renderSlide(model,url,uid())));el(b,"span","",name);
      };
      if(shown.length===1&&shown[0].role==="title"&&!shown[0].locked){
        const beside=clone(page),heading=beside.items.find(o=>o.id===shown[0].id)!;
        const factor=Math.min(1,42/heading.w);
        Object.assign(heading,{x:5,y:8,w:42,h:84,size:Math.max(8,Math.floor(heading.size*factor))});
        beside.items.push({...e,x:51,y:10,w:44,h:80});
        option("제목 옆에 놓기",beside);
      }
      const next=slide();next.paper=page.paper;next.accent=page.accent;next.layout="manual";
      if(page.scene)next.scene={...page.scene,key:next.id};
      next.items.push({...e,x:7,y:8,w:86,h:84});option("다음 장표에 넣기",next,true);
      if(!shown.some(o=>o.locked)){
        const overlay=clone(page),item={...e,w:42,h:42,x:(point?.x??66)-21,y:(point?.y??55)-21};
        fitBox(item);overlay.items.push(item);option("겹쳐 놓고 직접 이동",overlay);
      }
      return;
    }
    change((_,s)=>placeItem(s,e,point));finish();
  }
  function media(kind:"image"|"media",target?:Item,point?:Point){
    pick(kind==="image"?"image/jpeg,image/png,image/webp,image/gif":"video/mp4,video/webm,audio/mpeg,audio/wav",async file=>{
      const id=await putAsset(assets,file.type,new Uint8Array(await file.arrayBuffer()));
      const e=target?clone(target):createElement(kind);e.asset=id;delete e.localImage;if(kind==="media")e.text="";
      e.variant=kind==="image"?"contain":file.type.startsWith("audio")?"audio":"video";
      if(target)replace(e);else add(e,point);
    });
  }
  function duplicateSelected(){
    const targets=copySlide({...current(),items:current().items.filter(e=>selection.has(e.id)&&!e.locked)}).items;
    if(!targets.length)return;
    translate(targets,2,2);
    change((_,s)=>{s.items.push(...targets);s.layout="manual"});
    selection=new Set(targets.map(e=>e.id));draw();
  }
  function design(mode:"insert"|"convert"|"layout",filter="",point?:Point){
    const owner=selected();
    if(mode==="convert"&&(!owner||owner.locked||!["chart","table","text","list","shape"].includes(owner.kind)))throw Error("표, 목록, 텍스트 또는 도형을 선택하세요.");
    const {panel,close}=modal(root,mode==="insert"?"새 요소 삽입":mode==="convert"?"표현 바꾸기":"장표 디자인");
    const bar=row(panel);
    const field=input(bar,"","비교, 흐름, 막대, 2×2, 간트…");field.className="search";field.type="search";
    const categories:Record<string,string>=mode==="layout"?{"":"모든 배치"}:mode==="convert"?owner?.rows.length?{"":"표와 차트",table:"표",chart:"차트"}:{"":"목록과 텍스트",text:"텍스트",list:"목록",shape:"도형",graph:"도식"}:{"":"모든 요소",...labels};
    const group=select(bar,"종류",categories,filter);
    const hint=el(panel,"small","",mode==="insert"?"삽입할 예시입니다. 추가 후 내용을 바꿀 수 있습니다.":"현재 내용으로 만든 미리보기입니다. 선택하면 한 번에 적용됩니다.");
    const choices=el(panel,"div","choices");const pager=row(panel);
    let from=0,seq=0;
    function list(){
      const matches=search(field.value,mode,owner,group.value);
      choices.replaceChildren();pager.replaceChildren();
      if(!matches.length)el(choices,"div","hint","검색 결과가 없습니다. 종류 또는 검색어를 바꿔 보세요.");
      for(const c of matches.slice(from,from+6)){
        const candidate=clone(current());
        let created:Item|undefined,err="";
        try{
          if(mode==="layout")applyRecipe(candidate,c.id);
          else if(mode==="convert"){
            const next=candidate.items.find(e=>e.id===owner!.id)!;
            if(c.kind==="layout")continue;
            if(c.kind==="graph")diagramFromList(next,c.id);
            else convertElement(next,c.kind,c.id);
            if(next.chart&&next.kind==="chart"&&!compatible(next,next.chart))throw Error(chartReason(next.chart));
          }else{
            created=insert(c);candidate.items=[created];Object.assign(created,{x:5,y:7,w:90,h:86});
          }
        }catch(error){err=(error as Error).message}
        const apply=(choice:Choice)=>{
          if(err){hint.textContent=err;return}
          if(mode==="insert"){
            const item=insert(choice);
            if((item.kind==="image"||item.kind==="media")&&["url","image-url"].includes(item.variant)){close();address(item.kind,undefined,point);return}
            if(item.kind==="image"||item.kind==="media"){close();media(item.kind,undefined,point);return}
            close();add(item,point);
          }else{
            change((_,s)=>Object.assign(s,candidate));close();
            if(mode==="convert"&&owner?.motion==="auto"){
              stopEffects?.();stopEffects=playItems(stage.querySelector<HTMLElement>(".plate")!,owner.id);
            }
          }
        };
        const b=button(choices,"",()=>apply(c),"choice");
        if(err)el(b,"span","blank",err);
        else if(created?.kind==="image"||created?.kind==="media")el(b,"span","blank",created.variant==="url"?"▶ YouTube · Vimeo · MP4":created.variant==="image-url"?"사진 주소 붙여넣기":created.kind==="image"?"사진 또는 GIF":"영상 · 오디오");
        else{
          try{b.append(markup(doc,renderSlide(candidate,url,"p"+(++seq)+"x")))}
          catch{err="이 배치를 사용할 수 없습니다.";el(b,"span","blank",err)}
        }
        el(b,"label","",c.name);
        if(c.kind==="chart"||c.kind==="table"){
          const guide=guideFor(c.kind,c.id);b.title=guide.rule+" 예시 열 · "+guide.columns;
          el(b,"small","format-hint",guide.rule);
        }
        if(c.hint)el(b,"small","hint",c.hint.slice(0,70));
        if(err)b.setAttribute("aria-disabled","true");
      }
      button(pager,"이전",()=>{from-=6;list()}).disabled=from===0;
      el(pager,"small","",(matches.length?from+1:0)+"–"+Math.min(from+6,matches.length)+" / "+matches.length);
      button(pager,"다음",()=>{from+=6;list()}).disabled=from+6>=matches.length;
      choices.scrollTop=0;
    }
    const refresh=()=>{from=0;run(list)};
    field.oninput=ev=>{if(!("isComposing" in ev&&ev.isComposing))refresh()};field.addEventListener('compositionend',refresh);group.onchange=refresh;list();field.focus();
  }
  const openDesigns=designLibrary(controls,root,host.designStore??browserStore(win),data=>write(".asudesign",data,"application/json"));
  function personal(){
    return openDesigns(current(),new Set(selection),(p,all)=>{
      let count=0;
      change((d,s)=>{
        if(!all){useDesign(s,p,selection);return}
        for(const page of d.slides){
          const next=clone(page);
          try{useDesign(next,p)}catch{continue}
          Object.assign(page,next);count++;
        }
        if(!count)throw Error("개체 수와 역할이 맞는 장표가 없습니다.");
      });
      if(all)notice(count+"장에 디자인을 적용했습니다.");
    });
  }
  function templatePanel(){
    const {panel,close}=modal(root,"내 디자인");
    button(panel,"개인 디자인 보관함",()=>{close();return personal()},"primary");
    el(panel,"small","","장표·그룹·개체를 기기에 보관하거나 .asudesign 파일로 옮길 수 있습니다.");
    el(panel,"h3","","이 프로젝트의 템플릿");
    const line=row(panel),name=input(line,"","템플릿 이름");
    button(line,"현재 디자인 저장",()=>{if(!name.value.trim())throw Error("이름을 입력하세요.");change(d=>d.templates.push(saveTemplate(current(),name.value.trim())));close()},"primary");
    el(panel,"small","","문구·수치·그림과 분모 판단은 복사하지 않습니다. 같은 역할의 개체가 있는 장표에 적용합니다.");
    button(panel,"다른 .asu에서 디자인 가져오기",()=>pick(".asu",async file=>{
      const other=await openProject(new Uint8Array(await file.arrayBuffer()));
      const choices=other.deck.slides.map((s,i)=>saveTemplate(s,"가져온 디자인 "+(i+1)));
      change(d=>d.templates.push(...choices,...other.deck.templates.map(t=>saveTemplate({id:uid(),items:t.slots.map(p=>({...createElement(p.kind),...p,hidden:false})),paper:t.paper,accent:t.accent,layout:t.layout},t.name))));close();templatePanel();
    }));
    const targets=el(panel,"div","row");
    const chosen=new Set<number>([pageIndex]);
    deck().slides.forEach((_,i)=>{const l=el(targets,"label");const field=input(l,"",String(i+1)+"장",undefined,"checkbox");field.checked=chosen.has(i);field.onchange=()=>{if(field.checked)chosen.add(i);else chosen.delete(i)};el(l,"span","",String(i+1))});
    const templates=[...deck().templates,...deck().slides.map((s,i)=>saveTemplate(s,(i+1)+"장 디자인"))];
    templates.forEach((t,i)=>{
      const r=row(panel);button(r,t.name,()=>{
        change(d=>{for(const n of chosen)applyTemplate(d.slides[n],t)});close();
      },"grow");
      if(i<deck().templates.length)button(r,"삭제",()=>{change(d=>d.templates.splice(i,1));close()});
    });
  }
  function addSlide(copy=false){
    change((_,s)=>{_.slides.splice(pageIndex+1,0,copy?copySlide(s):slide())});navigate(pageIndex+1);
  }
  const canRestore=()=>!!host.automatic&&deck().id===host.initial?.deck.id;
  function restoreLayout(){
    const automatic=host.automatic;
    if(!automatic||!canRestore())return;
    const key=current().scene?.key;
    const original=key&&automatic.deck.slides.find(s=>s.scene?.key===key);
    const {panel,close}=modal(root,"자동 렌더링으로 복원");
    el(panel,"p","","추가한 요소와 직접 수정한 내용을 선택한 범위에서 되돌립니다. 저장하기 전에는 기존 편집본이 유지되며, 실행 취소도 할 수 있습니다.");
    const alternatives=el(panel,"div","placement");
    if(original){
      const one=button(alternatives,"",()=>{
        for(const [id,item] of automatic.assets)assets.set(id,item);
        change((d,s)=>{
          const next=clone(original);next.id=s.id;
          for(const item of next.items)item.id=uid();
          d.slides[pageIndex]=next;
        },true);
        close();draw(true,true);
      });
      one.append(markup(doc,renderSlide(original,url,uid())));el(one,"span","","이 장표만 복원");
    }else el(panel,"small","","직접 추가한 장표에는 원래 자동 렌더링 장표가 없습니다.");
    const all=button(alternatives,"",()=>{
      const {panel:confirm,close:cancel}=modal(root,"전체 장표를 복원할까요?");
      el(confirm,"p","",deck().slides.length+"장의 편집 내용을 원고에서 생성한 "+automatic.deck.slides.length+"장으로 되돌립니다. 원고와 내 디자인은 유지됩니다.");
      button(confirm,"전체 복원",()=>{
        for(const [id,item] of automatic.assets)assets.set(id,item);
        change(d=>{d.slides=clone(automatic.deck.slides)},true);cancel();close();draw(true,true);
      },"danger");
    });
    all.append(markup(doc,renderSlide(automatic.deck.slides[0],url,uid())));el(all,"span","","전체 "+automatic.deck.slides.length+"장 복원…");
  }
  function slideMenu(){
    const {panel,close}=modal(root,"장표 관리");
    const actions=row(panel);
    if(canRestore())button(actions,"자동 렌더링으로 복원",()=>{close();restoreLayout()});
    button(actions,"새 장표",()=>{addSlide();close()});
    button(actions,"장표 복제",()=>{addSlide(true);close()});
    button(actions,"장표 삭제",()=>{
      if(current().items.some(e=>e.locked))throw Error("잠긴 개체가 있습니다.");
      change(d=>d.slides.splice(pageIndex,1),true);close();
    },"danger");
    const lines=el(panel,"div","stack");
    deck().slides.forEach((s,i)=>{
      const r=row(lines);button(r,(i+1)+" · "+(s.items.find(e=>e.role==="title"&&!e.hidden)?.text??"제목 없음"),()=>{navigate(i);close()},"grow "+(pageIndex===i?"on":""));
      for(const [title,delta] of [["↑",-1],["↓",1]] as const)button(r,title,()=>{
        const target=i+delta;if(target<0||target>=deck().slides.length)return;
        change(d=>{d.slides.splice(target,0,...d.slides.splice(i,1))});navigate(target);close();
      });
    });
  }
  async function fonts(){
    if(host.font&&![...assets.values()].some(a=>a.mime==="font/woff2")){
      const content=host.font.split(",")[1];
      if(content)await putAsset(assets,"font/woff2",decodeBytes(content));
    }
  }
  async function write(ext:string,data:Uint8Array<ArrayBuffer>,mime:string){
    const name=(ext===".asudesign"?"내 디자인":fileName(deck().title))+ext;
    if(host.save){notice(await host.save(name,data,mime));return}
    const anchor=makeElement(doc,"a");anchor.href=URL.createObjectURL(new Blob([data],{type:mime}));anchor.download=name;
    doc.body.append(anchor);anchor.click();anchor.remove();win.setTimeout(()=>URL.revokeObjectURL(anchor.href),30000);
    notice(name+" 다운로드를 요청했습니다.");
  }
  async function save(){
    if(host.shared){await host.shared.save();notice("이 기기에 초안을 저장했습니다. 공개하려면 ‘변경사항 게시’를 누르세요.");return}
    if(pendingSave)return pendingSave;
    if(readOnly)throw Error("상위 버전 파일은 덮어쓸 수 없습니다.");
    const d={...deck(),cursor:current().id};
    const button=saveButton;button.disabled=true;button.textContent="저장 중";
    pendingSave=(async()=>{
      await fonts();
      const bytes=saveProject(d,assets);
      const linked=await host.persist?.({deck:d,assets:new Map(assets)},bytes);
      if(linked)notice(linked);
      else{
        await write(".asu",bytes,"application/octet-stream");
        if(host.afterDownload)notice(await host.afterDownload(bytes));
      }
      if(disposed||deck().id!==d.id)return;
      saved=d.revision;savedOnce=true;base=clone(d);draw(false);
    })().finally(()=>{pendingSave=undefined;button.textContent="저장";button.disabled=false});
    return pendingSave;
  }
  function requestClose(){
    if(!host.close||disposed)return;
    if(pendingSave){void pendingSave.then(()=>{if(!disposed)requestClose()}).catch(()=>{});return}
    if(root.querySelector(".player")){leavePlayer?.();return}
    const dialog=Array.from(root.querySelectorAll(".scrim")).at(-1)?.querySelector<HTMLButtonElement>(".panel button");
    if(dialog){dialog.click();return}
    const focused=shadow.activeElement;
    if(focused?.matches("input,textarea,select"))(focused as HTMLElement).blur();
    confirmReplace(host.close);
  }
  function reset(next:Deck,media:Assets,readonly=false){
    host.resetTab?.();savedOnce=false;painted="";release();assets=media;readOnly=readonly;history=new History(next);base=clone(next);saved=next.revision;font();navigate(Math.max(0,next.slides.findIndex(s=>s.id===next.cursor)));
  }
  function confirmReplace(next:()=>void){
    if(!dirty){next();return}
    const {panel,close}=modal(root,"저장하지 않은 변경 사항");
    el(panel,"p","",canRestore()?"저장하면 미리보기에 반영됩니다. 저장하지 않으면 이번 변경만 사라집니다. 원고는 바뀌지 않습니다.":"저장하지 않은 변경 사항이 사라집니다.");
    const r=row(panel);
    button(r,"저장 후 계속",async()=>{await save();if(!dirty&&!disposed){close();next()}},"primary");
    button(r,"저장하지 않고 계속",()=>{close();next()},"danger");
  }
  async function open(name:string,bytes:Uint8Array<ArrayBuffer>){
    if(/\.(md|markdown|txt)$/i.test(name)){
      const n=fromMarkdown(new TextDecoder().decode(bytes),name.replace(/\.[^.]+$/,""));confirmReplace(()=>reset(n,new Map()));return;
    }
    const incoming=await openProject(bytes);
    const other=()=>reset(incoming.deck,incoming.assets,incoming.readonly);
    if(dirty&&!incoming.readonly&&incoming.deck.id===deck().id){
      const {merged,conflicts}=merge(base,deck(),incoming.deck);
      const {panel,close}=modal(root,"다른 기기의 편집과 비교");
      if(!conflicts.length)button(panel,"겹치지 않는 변경 합치기",()=>{
        for(const [id,a] of incoming.assets)assets.set(id,a);
        change(d=>Object.assign(d,merged),true);base=clone(incoming.deck);font();close();
      },"primary");
      else{
        el(panel,"p","warn","양쪽에서 같은 내용을 수정했습니다. 자동으로 덮어쓰지 않습니다.");
        for(const id of conflicts){
          const idx=deck().slides.findIndex(s=>s.id===id);
          el(panel,"p","",idx<0?id:String(idx+1)+"장");
          const pair=el(panel,"div","dataGrid");
          for(const [s,store] of [[deck().slides[idx],assets],[incoming.deck.slides.find(s=>s.id===id),incoming.assets]] as const) {
            if(s)pair.append(markup(doc,renderSlide(s,k=>store===assets?url(k):"","compare"+uid())));
            else el(pair,"p","","없음");
          }
        }
      }
      button(panel,"현재 파일 저장 후 다른 버전 열기",async()=>{
        await save();
        if(disposed||!panel.isConnected)return;
        if(dirty){notice("저장 중에 바뀐 내용이 있습니다. 다시 저장해 주세요.");return}
        close();other();
      });return;
    }
    confirmReplace(other);
  }
  function openFile(){pick(".asu,.md,.markdown,.txt",async f=>open(f.name,new Uint8Array(await f.arrayBuffer())))}
  function confirmGif(){
    if(deck().slides.some(s=>s.items.some(e=>!e.hidden&&e.frame&&e.asset&&assets.get(e.asset)?.mime==="image/gif"))&&!win.confirm("잘라낸 GIF는 원본 영역을 보호하기 위해 발표용 HTML에 정지 이미지로 저장합니다. 계속할까요?"))throw Error("내보내기를 취소했습니다.");
  }
  function fileMenu(){
    const {panel,close}=modal(root,"파일");
    if(host.mobile)el(panel,"small","","모바일 앱 베타 · 기기를 옮기기 전에는 편집 파일(.asu)을 따로 보관하세요.");
    const act=(title:string,fn:()=>unknown)=>button(panel,title,()=>{close();return fn()});
    if(canRestore())act("자동 렌더링으로 복원",restoreLayout);
    if(!host.shared)act("빈 장표로 시작",()=>confirmReplace(()=>{const d=blank();d.slides=[slide()];reset(d,new Map())}));
    if(!host.shared)act("파일 열기 · .asu / Markdown",openFile);
    if(host.read)act("보관함에서 프로젝트 열기",()=>host.read!(open));
    if(host.read&&host.decorate)act("이전 사본에서 요소 가져오기",()=>host.read!(async(name,bytes)=>{
      const incoming=await openProject(bytes);
      const changedSource=incoming.deck.source!==deck().source;
      const choices=incoming.deck.slides.flatMap((s,i)=>s.items.filter(e=>!e.source&&!e.hidden).map(e=>({e,i})));
      if(!choices.length)throw Error("사본에 따로 추가한 요소가 없습니다.");
      const {panel:items,close:done}=modal(root,"현재 장표에 추가");
      el(items,"small","",name);
      if(changedSource)el(items,"p","warn","현재 원고와 내용이 다릅니다. 아래에서 직접 선택한 요소만 복사합니다. 원고와 사본은 그대로 유지됩니다.");
      for(const {e,i} of choices)button(items,(i+1)+"장 · "+labels[e.kind]+" "+e.text.slice(0,28),()=>{
        if(e.asset)assets.set(e.asset,incoming.assets.get(e.asset)!);
        done();add(duplicate(e));
      });
    }));
    if(!host.shared)act("Markdown 붙여넣기",()=>{
      const {panel:p,close:done}=modal(root,"Markdown 가져오기");const box=el(p,"textarea","code");box.focus();
      button(p,"가져오기",()=>{if(!box.value.trim())return;const next=fromMarkdown(box.value);done();confirmReplace(()=>reset(next,new Map()))},"primary");
    });
    if(!host.shared)act("편집 파일 저장 · .asu",save);
    if(host.persist||host.shared)act("사본 저장 · .asu",async()=>{
      await fonts();await write(".asu",saveProject({...deck(),cursor:current().id},assets),"application/octet-stream");
    });
    act("발표용 HTML 저장",async()=>{confirmGif();await fonts();await checkOutput();await write(".slides.html",new TextEncoder().encode(await exportPresentation(deck(),assets,undefined,doc)),"text/html")});
    if(!host.shared&&!readOnly)act("GitHub Pages에 게시",()=>publishPanel(controls,root,deck(),async()=>{confirmGif();await fonts();await checkOutput();return publicPresentation(doc,{deck:deck(),assets})},publication=>change(d=>d.publication=publication),host.site));
    if(!(host.mobile??win.matchMedia("(pointer:coarse)").matches))act("MP4 저장 · 데스크톱",moviePanel);
    act("글꼴 불러오기 · WOFF2",()=>pick(".woff2",async f=>{
      const data=new Uint8Array(await f.arrayBuffer());if(String.fromCharCode(...data.subarray(0,4))!=="wOF2")throw Error("WOFF2 글꼴이 아닙니다.");
      for(const [k,a] of assets)if(a.mime==="font/woff2")assets.delete(k);
      await putAsset(assets,"font/woff2",data);font();change(d=>d.revision=uid());
    }));
    act("프로젝트 이름 변경",()=>{const {panel:p,close:done}=modal(root,"프로젝트 이름");const title=input(p,deck().title,"이름");button(p,"적용",()=>{change(d=>d.title=title.value.trim()||d.title);done()})});
    el(panel,"small","","편집 파일에는 원고와 숨긴 자료가 포함됩니다. 비공개로 보관하세요. HTML에는 표시되는 자료만 포함됩니다.");
  }
  function moviePanel(){
    const {panel,close}=modal(root,"MP4 저장 · 무음 영상");
    const cs=new AbortController();
    const observer=new MutationObserver(()=>{if(!panel.isConnected){observer.disconnect();cs.abort()}});
    observer.observe(root,{childList:true});
    let wait=1;
    let hold=4;number(panel,"장표당 초",hold,1,60,n=>hold=Math.round(n));
    if(deck().slides.some(s=>s.items.some(e=>e.cue?.when==="click")))number(panel,"클릭 대기 초",wait,0,60,v=>wait=v);
    const label=el(panel,"small","","1920 × 1080 · 30 fps · 효과가 설정 시간보다 길면 효과 종료 후 0.5초까지 늘어납니다. 영상·오디오 개체는 HTML로 내보내세요.");
    const start=button(panel,"영상 만들기",async()=>{
      start.disabled=true;
      try{
        await fonts();await checkOutput();
        const data=await movie(doc,deck(),assets,hold,n=>label.textContent=Math.round(n*100)+"% · 닫으면 취소됩니다.",cs.signal,wait*1000);
        cs.signal.throwIfAborted();await write(".slides.mp4",data,"video/mp4");close();
      }finally{start.disabled=false}
    },"primary");
  }
  async function checkOutput(){
    const probe=el(root,"div","probe");
    try{
      await doc.fonts.ready;
      for(const [i,s] of deck().slides.entries()){
        const node=markup(doc,renderSlide(s,url,"probe"));probe.replaceChildren(node);
        if(checkFit(node).length){navigate(i);throw Error((i+1)+"장의 넘침이나 도식 오류를 고쳐 주세요.")}
      }
    }finally{probe.remove()}
  }
  async function present(){
    if(root.querySelector(".player"))return;
    if((host.shared||host.decorate)&&deck().id===host.initial?.deck.id){
      const player=el(root,"div","player"),surface=el(player,"div");
      const exit=(index:number)=>{viewer.destroy();player.remove();leavePlayer=undefined;navigate(index);root.focus()};
      const viewer=mountReview(surface,{deck:deck(),assets},exit,()=>exit(viewer.index()),host.decorate,pageIndex,true);
      leavePlayer=()=>exit(viewer.index());
      button(player,"발표 종료",leavePlayer);viewer.focus();
      return;
    }
    await fonts();const html=await exportPresentation(deck(),assets,pageIndex,doc);
    if(disposed||root.querySelector(".player"))return;
    const player=el(root,"div","player");const frame=el(player,"iframe");frame.setAttribute("sandbox","allow-scripts allow-popups allow-popups-to-escape-sandbox allow-presentation");frame.allowFullscreen=true;
    frame.title="발표";frame.srcdoc=html;
    const exit=()=>{win.removeEventListener("message",message);player.remove();leavePlayer=undefined;root.focus()};
    const message=(event:MessageEvent)=>{
      if(event.source!==frame.contentWindow||!event.source)return;
      const data=event.data as {studioEdit?:number}|null;
      if(typeof data?.studioEdit!=="number"||!Number.isSafeInteger(data.studioEdit))return;
      exit();navigate(data.studioEdit);
    };
    win.addEventListener("message",message);leavePlayer=exit;
    button(player,"발표 종료",exit);frame.onload=()=>frame.focus();
  }
  button(top,"파일",fileMenu);const title=input(top,deck().title,"프로젝트 이름",v=>change(d=>d.title=v.trim()||d.title));title.className="file";
  const undoBtn=button(top,"↶",undo);undoBtn.title="실행 취소";undoBtn.setAttribute("aria-label","실행 취소");
  const redoBtn=button(top,"↷",redo);redoBtn.title="다시 실행";redoBtn.setAttribute("aria-label","다시 실행");
  el(top,"span","spacer");button(top,"장표",slideMenu,"phone");const saveButton=button(top,host.shared?"초안 저장":"저장",save);button(top,"발표",present,"primary");
  if(host.close)button(top,"닫기",requestClose,"close-studio");
  button(tools,"＋ 삽입",()=>design("insert"),"primary");
  const pictureTool=button(tools,"이미지 편집",()=>{const item=selected();if(item)textEdit(item)});
  button(tools,"장표 디자인",()=>design("layout"));
  const convert=button(tools,"표현 바꾸기",()=>design("convert"));
  button(tools,"내 디자인",templatePanel);
  function animationPanel(){
    timeline(controls,root,current(),url,s=>{change((_,target)=>{target.items=s.items});draw(true,true)},selected()?.id);
  }
  button(tools,"애니메이션",animationPanel);
  let brush:{style:ReturnType<typeof capture>;mode:keyof typeof paintModes}|undefined;
  function stopBrush(){
    brush=undefined;brushTool.classList.remove("brushing");brushTool.textContent="서식 복사";stage.classList.remove("brush");
  }
  function copyLook(){
    if(brush){stopBrush();return}
    const e=selected();if(!e)throw Error("복사할 서식이 있는 개체를 선택해 주세요.");
    const {panel,close}=modal(root,"서식 복사"),line=row(panel);
    el(panel,"small","","붙여넣을 개체를 차례로 누르세요. 장표를 옮겨도 계속 적용됩니다. 종료는 Esc 또는 복사 종료를 누르세요. 크기·위치를 선택하면 원본과 같은 자리에 놓입니다. 전체 서식은 대상의 위치와 크기를 유지합니다.");
    for(const mode of Object.keys(paintModes) as (keyof typeof paintModes)[]){
      if(mode==="chart"&&e.kind!=="chart")continue;
      button(line,paintModes[mode],()=>{
        brush={style:capture(e),mode};brushTool.classList.add("brushing");brushTool.textContent="복사 종료 · "+paintModes[mode];
        stage.classList.add("brush");close();brushTool.scrollIntoView({block:"nearest",inline:"nearest"});
      });
    }
  }
  const brushTool=button(tools,"서식 복사",copyLook);
  button(tools,"장표 관리",slideMenu,"wide");
  const restoreButton=host.automatic?button(tools,"자동본 복원",restoreLayout):undefined;
  button(tools,"↻ 재생",()=>draw(true,true),"replay").title="이 장표의 애니메이션 다시 재생";
  let railKey="";
  function railDraw(){
    const key=deck().revision+":"+pageIndex;
    if(key===railKey)return;
    railKey=key;
    const old=rail.scrollTop;
    rail.replaceChildren();button(rail,"＋ 새 장표",()=>addSlide());
    deck().slides.forEach((s,i)=>{
      const b=button(rail,"",()=>navigate(i),"thumb"+(pageIndex===i?" on":""));b.title=String(i+1)+"장";
      if(Math.abs(i-pageIndex)<5||deck().slides.length<24){
        const thumb=markup(doc,renderSlide(s,url,"th"+i+"x"));thumb.inert=true;b.append(thumb);
      }
      el(b,"small","",String(i+1).padStart(2,"0")+"  "+(s.items.find(e=>e.role==="title"&&!e.hidden)?.text??"장표"));
      b.oncontextmenu=ev=>{ev.preventDefault();navigate(i);design("layout")};
    });
    rail.scrollTop=old;
    if(pageIndex!==lastThumb)rail.querySelector(".on")?.scrollIntoView({block:"nearest"});lastThumb=pageIndex;
  }
  let magnet=true,solo="";
  const snap=button(tools,"자석 켜짐",()=>{magnet=!magnet;snap.textContent=magnet?"자석 켜짐":"자석 꺼짐";snap.classList.toggle("on",magnet)},"on");
  const clearGuides=()=>stage.querySelectorAll(".snap-line,.drag-readout").forEach(n=>n.remove());
  function goSelect(id:string,more=false){
    solo="";
    const item=current().items.find(e=>e.id===id);if(!item)return;
    const multiple=more&&selection.has(id);
    if(!more)selection.clear();
    for(const e of current().items)if(e===item||e.group&&e.group===item.group) {
      if(multiple)selection.delete(e.id);else selection.add(e.id);
    }
  }
  function context(id?:string,point?:Point){
    if(id&&!selection.has(id))goSelect(id);else if(!id)selection.clear();draw();
    const e=selected(),{panel,close}=modal(root,e?labels[e.kind]+" 편집":(pageIndex+1)+"장");
    const act=(name:string,fn:()=>unknown)=>button(panel,name,()=>{close();return fn()});
    if(e&&!e.locked){
      act("내용 편집",()=>textEdit(e));
      if(!convert.disabled)act("표현 바꾸기",()=>design("convert"));
      if(e.kind==="list")act("항목 하나 더",()=>replace({...e,text:e.text+"\n새 항목"}));
      act("복제",duplicateSelected);
    }
    if(id&&current().items.find(v=>v.id===id)?.group)act("묶음 안 개별 선택",()=>{selection=new Set([id]);solo=id;draw(false)});
    if(e)act("서식 복사",copyLook);
    act("애니메이션 순서",animationPanel);
    act("＋ 새 요소 삽입",()=>design("insert","",point));act("장표 디자인",()=>design("layout"));act("내 디자인",templatePanel);
    if(e)act(e.locked?"잠금 해제":"잠금",()=>modify(t=>t.locked=!t.locked,true));
  }
  const stopVideos=mountVideos(stage,makeElement);
  stage.oncontextmenu=ev=>{ev.preventDefault();const b=(ev.target as Element).closest<HTMLElement>(".box");const r=stage.getBoundingClientRect();run(()=>context(b?.dataset.id,b?undefined:{x:100*(ev.clientX-r.left)/r.width,y:100*(ev.clientY-r.top)/r.height}))};
  stage.ondblclick=ev=>{if(brush)return;if((ev.target as Element).closest(".studio-video button,.studio-video a"))return;const id=(ev.target as Element).closest<HTMLElement>(".box")?.dataset.id;const e=current().items.find(x=>x.id===id);if(e)run(()=>textEdit(e))};

  stage.onpointerdown=ev=>{
    if(ev.button!==0||!ev.isPrimary||(ev.target as Element).closest(".studio-video :is(button,a,iframe,video)"))return;
    const target=ev.target as Element,box=target.closest<HTMLElement>(".box"),id=box?.dataset.id;
    if(!box||!id){selection.clear();draw();return}
    if(brush){
      ev.preventDefault();const b=brush;
      run(()=>{
        const target=current().items.find(e=>e.id===id);
        if(!target||target.locked)throw Error("잠긴 개체입니다.");
        if(b.mode==="chart"&&target.kind!=="chart")throw Error("차트를 선택해 주세요.");
        selection=new Set([id]);
        modify(e=>paint(e,b.style,b.mode),false,b.mode==="size");
      });return;
    }
    if(!selection.has(id)||ev.shiftKey||ev.metaKey||ev.ctrlKey)goSelect(id,ev.shiftKey||ev.metaKey||ev.ctrlKey);
    const e=current().items.find(a=>a.id===id);
    if(!e||e.locked||readOnly||!selection.has(id)){draw();return}
    const rect=stage.getBoundingClientRect(),screenBox=box.getBoundingClientRect();
    const resizing=target.classList.contains("handle");
    if(current().items.some(t=>t.locked&&selection.has(t.id))){draw(false);return}
    const nodeId=selection.size>1?undefined:target.closest<SVGGElement>("[data-node]")?.dataset.node;
    const affected=current().items.filter(t=>selection.has(t.id)&&!t.locked);
    const dest=new Map(affected.map(t=>[t.id,geometry(t)]));
    const neighbors=current().items.filter(t=>!t.hidden&&!selection.has(t.id)).map(geometry);
    const sticky:Partial<Record<"x"|"y",Guide>>={};
    let prevX=ev.clientX,prevY=ev.clientY,lastTime=ev.timeStamp;
    let moved=false;
    const hold=ev.pointerType==="touch"?win.setTimeout(()=>{if(!moved){stop();context(id)}},580):0;
    box.setPointerCapture(ev.pointerId);
    function stop(){
      clearGuides();win.clearTimeout(hold);
      if(box){box.onpointermove=null;box.onpointerup=null;box.onpointercancel=null;if(box.hasPointerCapture(ev.pointerId))box.releasePointerCapture(ev.pointerId)}
    }
    let nodePoint:{x:number;y:number}|undefined;
    box.onpointermove=move=>{
      const dx=move.clientX-ev.clientX,dy=move.clientY-ev.clientY;
      if(!moved&&Math.hypot(dx,dy)<4)return;
      moved=true;win.clearTimeout(hold);
      if(nodeId){
        const n=e.nodes.find(n=>n.id===nodeId);
        if(n){
          const k=Math.min(screenBox.width/1000,screenBox.height/500);
          nodePoint={x:clamp(n.x+dx/k/10,10,90),y:clamp(n.y+dy/k/5,9,91)};
          target.closest("[data-node]")?.setAttribute("transform","translate("+nodePoint.x*10+" "+nodePoint.y*5+")");
        }
        return;
      }
      const list=affected.map(geometry),box0=bounds(list);
      const dxp=dx/rect.width*100,dyp=dy/rect.height*100;
      const groupResize=resizing&&list.length>1;
      const proposal={...box0};
      if(resizing){proposal.w+=dxp;proposal.h+=dyp}else{proposal.x+=dxp;proposal.y+=dyp}
      const d={x:0,y:0};
      clearGuides();
      const speed=Math.hypot(move.clientX-prevX,move.clientY-prevY)/Math.max(1,move.timeStamp-lastTime);
      prevX=move.clientX;prevY=move.clientY;lastTime=move.timeStamp;
      for(const axis of ["x","y"] as const){
        const px=axis==="x"?rect.width:rect.height;
        const g=magnet&&!move.altKey&&speed<2.2?guide(proposal,neighbors,axis,px,sticky[axis],resizing):undefined;
        if(!g){delete sticky[axis];continue}
        const line=el(stage,"div","snap-line "+axis);
        line.style.setProperty(axis==="x"?"left":"top",g.at+"%");
        const attached=!!sticky[axis]&&sticky[axis]?.at===g.at||Math.abs(g.offset)*px/100<=4;
        if(attached){d[axis]=g.offset;sticky[axis]=g;line.classList.add("caught")}else delete sticky[axis];
        el(line,"small","",g.label+" · "+(+g.at.toFixed(1))+"%");
      }
      if(groupResize){
        const rx=(proposal.w+d.x)/box0.w,ry=(proposal.h+d.y)/box0.h;
        scaleSet(list,Math.abs(rx-1)>Math.abs(ry-1)?rx:ry);
      }else if(resizing){
        list[0].w=clamp(proposal.w+d.x,3,100-box0.x);list[0].h=clamp(proposal.h+d.y,3,100-box0.y);
      }else translate(list,dxp+d.x,dyp+d.y);
      const b=bounds(list);
      const distances=neighbors.flatMap(n=>[(n.x-b.x-b.w)*rect.width/100,(b.x-n.x-n.w)*rect.width/100,(n.y-b.y-b.h)*rect.height/100,(b.y-n.y-n.h)*rect.height/100]).filter(n=>n>=0);
      const label=el(stage,"div","drag-readout",Math.round(b.x*rect.width/100)+" · "+Math.round(b.y*rect.height/100)+" px"+(distances.length?"   간격 "+Math.round(Math.min(...distances))+" px":""));
      label.style.left=Math.min(75,b.x)+"%";label.style.top=Math.max(0,b.y-6)+"%";
      affected.forEach((a,i)=>{
        const b=list[i];dest.set(a.id,b);
        const item=stage.querySelector<HTMLElement>('[data-id="'+a.id+'"]');
        if(item)Object.assign(item.style,{left:b.x+"%",top:b.y+"%",width:b.w+"%",height:b.h+"%"});
      });
    };
    box.onpointercancel=()=>{stop();draw()};
    box.onpointerup=()=>{
      stop();
      if(moved)run(()=>change((_,s)=>{
        for(const item of s.items){
          if(nodePoint&&item.id===id){const n=item.nodes.find(n=>n.id===nodeId);if(n)Object.assign(n,nodePoint)}
          else if(dest.has(item.id))Object.assign(item,dest.get(item.id));
        }
        s.layout="manual";
      }));
      else{draw(false);if(ev.pointerType==="touch"&&ev.detail>=2)run(()=>textEdit(e))}
    };
  };
  function transform(fn:(items:Item[])=>void){
    change((_,s)=>{
      const a=s.items.filter(e=>selection.has(e.id));
      if(!a.length||a.some(e=>e.locked))throw Error("잠긴 개체를 먼저 풀어 주세요.");
      fn(a);s.layout="manual";
    });
  }
  function arrange(mode:string){transform(a=>regroup(a,mode))}
  function nudge(dx:number,dy:number){transform(a=>translate(a,dx,dy))}
  function paintInspector(){
    const scroll=inspector.scrollTop;inspector.replaceChildren();
    const s=current(),e=selected();
    const head=row(inspector);el(head,"h2","",e?selection.size>1?selection.size+"개 선택":labels[e.kind]:"장표 "+(pageIndex+1));
    el(head,"span","spacer");button(head,"···",()=>context(e?.id)).setAttribute("aria-label","더보기");
    if(!e){
      const colors=row(inspector);el(colors,"span","","배경");
      input(colors,s.paper,"장표 배경",v=>change((_,s)=>s.paper=v),"color");
      el(colors,"span","","강조");input(colors,s.accent,"강조색",v=>change((_,s)=>s.accent=v),"color");
      const r=row(inspector);button(r,"자동 배치",()=>change((_,s)=>layout(s,"auto")));button(r,"장표 복제",()=>addSlide(true));
      el(inspector,"small","","우클릭 또는 더보기에서 디자인을 선택하세요. 개체를 두 번 누르면 내용을 편집할 수 있습니다.");
    }else{
      const basic=row(inspector);
      if(e.variant==="unlinked-figure")el(inspector,"small","warn","원자료와 일치하는 표를 찾지 못해 원래 도표를 유지합니다. 축과 수치를 바꾸려면 원고의 표를 확인하거나 새 차트를 넣으세요.");
      if(!e.locked&&e.kind!=="image")button(basic,["table","chart"].includes(e.kind)?"데이터 편집":e.kind==="graph"||e.kind==="mermaid"?"도식 편집":"내용 편집",()=>textEdit(e),"primary");
      if(!e.locked&&e.kind==="chart")button(basic,"차트 세부 설정",()=>chartPanel(controls,root,e,s,url,replace));
      if(!e.locked&&e.kind==="image"&&e.asset)button(basic,"자르기·마스크",()=>picturePanel(controls,root,e,url(e.asset!),replace));
      if(!e.locked&&["chart","table","graph","list"].includes(e.kind))button(basic,"색상 편집",()=>formatPanel(controls,root,e,current(),url,replace));
      button(basic,e.locked?"잠금 해제":"잠금",()=>modify(t=>t.locked=!e.locked,true));
      if(e.kind==="chart"||e.kind==="table"){
        const guide=guideFor(e.kind,e.kind==="chart"?e.chart??"":e.variant);
        const details=el(inspector,"details","input-guide");
        el(details,"summary","","ⓘ "+guide.name+" 입력 방법");el(details,"p","",guide.rule);
        if(guide.columns)el(details,"small","","예시 열 · "+guide.columns);
      }
      if(!e.locked){
        if(["list","text","shape"].includes(e.kind)&&selection.size===1){
          const area=el(inspector,"textarea");area.value=e.text;area.setAttribute("aria-label","내용");
          area.onchange=()=>run(()=>replace({...e,text:area.value}));
          if(e.kind==="list"){
            const list=row(inspector);button(list,"＋ 항목",()=>{replace({...e,text:e.text+"\n새 항목"});const a=inspector.querySelector("textarea");a?.focus();a?.setSelectionRange(a.value.length-4,a.value.length)});
            select(list,"강조할 항목",{"":"강조 없음",...Object.fromEntries(e.text.split("\n").map((v,i)=>[i,(i+1)+" · "+v.slice(0,14)]))},e.focus??"",v=>replace({...e,focus:v||undefined}));
          }
          select(inspector,"역할",{title:"제목",body:"본문",source:"출처"},e.role,v=>modify(t=>t.role=v as Item["role"]));
        }
        if(e.kind==="image"||e.kind==="media"){
          if(e.kind==="image")button(inspector,"이미지 주소로 교체",()=>address("image",e));
          button(inspector,"파일 교체",()=>media(e.kind==="image"?"image":"media",e));
          if(e.kind==="image"&&!e.frame)button(inspector,e.variant==="cover"?"전체 보기":"영역 채우기",()=>replace({...e,variant:e.variant==="cover"?"contain":"cover"}));
        }
        const ops=row(inspector);button(ops,"복제",duplicateSelected);button(ops,e.hidden?"표시":"숨김",()=>modify(t=>t.hidden=!e.hidden));button(ops,"삭제",remove,"danger");
        if(selection.size>1||e.group){
          const area=row(inspector);
          if(e.group&&solo===e.id){
            button(area,"묶음 전체 선택",()=>{goSelect(e.id);draw(false)});
            button(area,"묶음에서 제외",()=>transform(a=>detach(a[0])));
          }
          if(selection.size>1&&s.items.some(t=>selection.has(t.id)&&t.group))button(area,"묶음에 추가",()=>arrange("join"));
          for(const [id,name] of Object.entries({group:"묶기",ungroup:"풀기",left:"왼쪽",right:"오른쪽",center:"가운데",top:"위",middle:"세로 중앙",bottom:"아래",distribute:"가로 간격",vertical:"세로 간격"}))button(area,name,()=>arrange(id));
        }
        el(inspector,"h3","","모양");
        const look=row(inspector);input(look,e.color,"글자색",v=>modify(t=>{t.color=v;if(["chart","table","graph"].includes(t.kind))(t.tones??={}).ink=v}),"color");
        input(look,e.fill==="transparent"?"#ffffff":e.fill,"채우기",v=>modify(t=>t.fill=v),"color");
        button(look,"투명",()=>modify(t=>t.fill="transparent"));button(look,"굵게",()=>modify(t=>t.bold=!e.bold),e.bold?"on":"");
        const deco=row(inspector);input(deco,e.outline??e.color,"윤곽선 색",v=>modify(t=>t.outline=v),"color");number(deco,"윤곽선",e.stroke??0,0,24,v=>modify(t=>t.stroke=v));number(deco,"그림자",e.shadow??0,0,50,v=>modify(t=>t.shadow=v));
        const text=row(inspector);
        select(text,"글꼴",{default:"문서 글꼴",sans:"고딕",serif:"명조",mono:"고정폭"},e.font??"default",v=>modify(t=>t.font=v as Item["font"]));
        number(text,"크기",e.size,8,200,n=>modify(t=>t.size=n));select(text,"문단 정렬",{left:"왼쪽",center:"가운데",right:"오른쪽"},e.align,v=>modify(t=>t.align=v as Item["align"]));
        el(inspector,"h3","","위치와 크기 · %");
        const geo=row(inspector);
        const bundle=selection.size>1;
        const basis=bundle?bounds(s.items.filter(t=>selection.has(t.id))):e;
        for(const [k,n] of [["x","X"],["y","Y"],["w","폭"],["h","높이"],["rotation","각도"]] as const)number(geo,n,k==="rotation"?(bundle?0:e.rotation):basis[k],k==="rotation"?-360:0,k==="rotation"?360:100,v=>{
          if(!bundle){modify(t=>{t[k]=v;fitBox(t)},false,true);return}
          transform(a=>{
            if(k==="rotation")rotateSet(a,v);
            else if(k==="x"||k==="y")translate(a,k==="x"?v-basis.x:0,k==="y"?v-basis.y:0);
            else scaleSet(a,v/basis[k]);
          });
        });
        const arrows=row(inspector);
        for(const [label,dx,dy] of [["←",-1,0],["↑",0,-1],["↓",0,1],["→",1,0]] as const)button(arrows,label,()=>nudge(dx*.5,dy*.5));
        const layer=row(inspector);
        for(const [label,n] of [["맨 앞으로",1],["맨 뒤로",0]] as const)button(layer,label,()=>change((_,s)=>{
          const a=s.items.filter(i=>selection.has(i.id)&&!i.locked);s.items=s.items.filter(i=>!a.includes(i));s.items.splice(n?s.items.length:0,0,...a);
        }));
        button(inspector,"타임라인·순서",animationPanel);
        button(inspector,"이 서식 복사",copyLook);button(inspector,"개인 디자인 보관함",personal);
        el(inspector,"h3","","등장 효과 · 밀리초");
        const motion=row(inspector);
        select(motion,"등장 효과",{auto:"고유 효과",none:"없음",fade:"서서히",rise:"올라오기",reveal:"펼치기"},e.motion,v=>{modify(t=>t.motion=v as Item["motion"]);draw(true,true)});
        number(motion,"시작",e.delay,0,60000,n=>modify(t=>t.delay=n));number(motion,"길이",e.duration,0,30000,n=>modify(t=>t.duration=n));
      }
    }
    const list=el(inspector,"div","stack");el(list,"h3","","개체 · 여러 개를 체크해 정렬");
    for(const item of s.items){
      const r=row(list);
      input(r,"","다중 선택",undefined,"checkbox").checked=selection.has(item.id);
      r.querySelector("input")!.onchange=()=>{goSelect(item.id,true);draw(false)};
      button(r,(item.locked?"▣ ":"")+(item.hidden?"숨김 · ":"")+labels[item.kind]+" "+item.text.slice(0,15),()=>{goSelect(item.id);draw(false)},"grow"+(selection.has(item.id)?" on":""));
    }
    if(e)button(list,"선택 해제",()=>{selection.clear();draw(false)});
    inspector.scrollTop=scroll;
  }
  let previous="";
  let lastRevision=deck().revision;
  function draw(all=true,replay=false){
    if(disposed)return;
    if(host.shared&&lastRevision!==deck().revision){
      host.shared.changed({deck:deck(),assets});lastRevision=deck().revision;
    }
    pageIndex=clamp(pageIndex,0,deck().slides.length-1);const s=current();
    selection=new Set([...selection].filter(id=>s.items.some(e=>e.id===id)));
    if(restoreButton)restoreButton.hidden=!canRestore();
    const e=selected();dirty=saved!==deck().revision;title.value=deck().title;
    pictureTool.hidden=!e||e.kind!=="image"||!e.asset||e.locked;
    convert.disabled=!e||e.locked||!["text","shape","list","chart","table"].includes(e.kind);
    if(all){
      stopEffects?.();stopEffects=undefined;releaseScene?.();releaseScene=undefined;
      const play=painted!==s.id||replay;painted=s.id;
      const plate=markup(doc,renderSlide(s,url));
      stage.replaceChildren(plate);
      if(play)plate.classList.add("playing");
      if(deck().id===host.initial?.deck.id)releaseScene=host.decorate?.(plate,s,play);
      if(play){
        const stop=playItems(plate);stopEffects=stop;
        // A completed exit must not make an object impossible to select in Studio.
        if(s.items.some(e=>e.cue?.exit&&e.cue.exit!=="none")){
          const end=Math.max(0,...plate.getAnimations({subtree:true}).map(a=>Number(a.effect?.getComputedTiming().endTime??0)));
          if(end&&Number.isFinite(end)){
            const handle=win.setTimeout(()=>stop(),end+250);
            stopEffects=()=>{win.clearTimeout(handle);stop()};
          }
        }
      }
      railDraw();
    }
    for(const b of Array.from(stage.querySelectorAll<HTMLElement>(".box"))){
      const owner=s.items.find(i=>i.id===b.dataset.id)!;
      b.classList.toggle("selected",selection.has(owner.id));b.classList.toggle("locked",owner.locked);
      b.querySelector(".handle")?.remove();
      if(selection.has(owner.id)&&!owner.locked)el(b,"span","handle");
    }
    if(previous!==e?.id)inspector.scrollTop=0;previous=e?.id??"";
    paintInspector();
    bottom.replaceChildren();
    const status=validateSlide(s);
    button(bottom,"‹",()=>navigate(pageIndex-1)).disabled=!pageIndex;
    el(bottom,"span","",(pageIndex+1)+" / "+deck().slides.length);
    button(bottom,"›",()=>navigate(pageIndex+1)).disabled=pageIndex+1===deck().slides.length;
    const issues=el(bottom,"span");el(bottom,"span","spacer");
    if(canRestore()&&host.persist){
      const status=el(bottom,"span","save-state",dirty?"저장하면 미리보기에 반영됩니다":savedOnce?"편집본 적용됨 · 원고 유지":"자동 렌더링 · 저장하면 편집본으로 전환");
      status.setAttribute("role","status");
      saveButton.title="편집본을 저장하고 미리보기에 반영합니다. 원고는 바뀌지 않습니다.";
    }
    el(bottom,"small","",host.shared?"Studio 7 · 웹 초안":readOnly?"읽기 전용":dirty?"저장 전":savedOnce?"저장됨":"Studio 7.0");
    win.requestAnimationFrame(()=>{
      if(!issues.isConnected)return;
      const running=stage.getAnimations({subtree:true}).filter(a=>a.playState==="running"&&a.effect?.getTiming().iterations!==Infinity);
      if(running.length){
        void Promise.allSettled(running.map(a=>a.finished)).then(()=>{
          if(issues.isConnected)paintIssues(checkFit(stage));
        });
      }
      paintIssues(checkFit(stage).filter(b=>!b.getAnimations({subtree:true}).length));
      function paintIssues(fit:ReturnType<typeof checkFit>){
      issues.textContent=[fit.length?"넘침·오류 "+fit.length:"",status.overlap.length?"겹침 "+status.overlap.length:""].filter(Boolean).join(" · ");
      issues.className=issues.textContent?"warn":"";
      }
    });
  }
  root.onkeydown=ev=>{
    if(ev.isComposing||root.querySelector(".player"))return;
    const key=ev.key.toLowerCase(),control=ev.ctrlKey||ev.metaKey;
    if(control&&key==="s"&&!ev.altKey&&!ev.shiftKey){
      ev.preventDefault();ev.stopPropagation();
      if(root.querySelector(".scrim")){notice("열려 있는 창의 변경을 먼저 적용하거나 닫아 주세요.");return}
      // Commit the active name or property field before taking the snapshot.
      const focused=shadow.activeElement;
      if(focused?.matches("input,textarea,select"))(focused as HTMLElement).blur();
      run(save);return;
    }
    if(root.querySelector(".scrim")||/INPUT|TEXTAREA|SELECT/.test((ev.target as Element).tagName))return;
    if(key==="escape"&&brush){ev.preventDefault();ev.stopPropagation();stopBrush();return}
    if(selection.size&&!control&&["arrowleft","arrowright","arrowup","arrowdown"].includes(key)){
      ev.preventDefault();ev.stopPropagation();const k=ev.shiftKey?1:.1;run(()=>nudge(key==="arrowleft"?-k:key==="arrowright"?k:0,key==="arrowup"?-k:key==="arrowdown"?k:0));return;
    }
    const action=control?key==="z"?ev.shiftKey?redo:undo:key==="y"?redo:key==="d"?duplicateSelected:undefined:
      key==="delete"||key==="backspace"?remove:key==="escape"?()=>{selection.clear();draw(false)}:
      key==="/"||key==="insert"?()=>design("insert"):key==="enter"&&selected()?()=>textEdit(selected()!):
      key==="pagedown"?()=>navigate(pageIndex+1):key==="pageup"?()=>navigate(pageIndex-1):undefined;
    if(action){ev.preventDefault();ev.stopPropagation();run(action)}
  };
  const beforeUnload=(event:BeforeUnloadEvent)=>{
    if(dirty||pendingSave||title.value!==deck().title)event.preventDefault();
  };
  if(!host.close&&!host.shared)win.addEventListener("beforeunload",beforeUnload);
  draw();root.focus();
  if(host.sourceNotice){const {panel,close}=modal(root,"원고에서 Studio로 가져오기");el(panel,"p","",host.sourceNotice);button(panel,"원고 사본 편집",close,"primary")}
  return {open,save,requestClose,page:()=>pageIndex,project:()=>({deck:deck(),assets}),dirty:()=>dirty,destroy(){disposed=true;leavePlayer?.();stopVideos();stopEffects?.();releaseScene?.();release();win.clearTimeout(timer);win.removeEventListener("beforeunload",beforeUnload);shadow.replaceChildren()}};
}
