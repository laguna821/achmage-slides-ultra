import { loadResources } from "../v4/media";
import { externalImagePolicy } from "../settingsDefaults";
import { previewLocation, type PreviewContext } from "./editing";
import { fromMarkdown,type Deck,type Assets } from "./model";
import { captureScene,visiblePage,type Decoration,type Project,type SourceFrame } from "./scene";
import {projectVersion} from "./advanced";
import { decodeBytes,openProject,putAsset } from "./project";
import { GitHub } from "../share/github";
import { site } from "../share/library";
import { Platform,Modal,FuzzySuggestModal,Notice,TFile,normalizePath,type App } from "obsidian";
import { mountStudio,type StudioHost } from "./editor";
import { visuals } from "../assets/visuals";
import type AchmageSlides from "../main";
class Projects extends FuzzySuggestModal<TFile>{
  constructor(app:App,private choose:(file:TFile)=>void){super(app);this.setPlaceholder("편집 파일 선택 · .asu")}
  getItems(){return this.app.vault.getFiles().filter(f=>f.extension==="asu")}
  getItemText(file:TFile){return file.path}
  onChooseItem(file:TFile){this.choose(file)}
}
type EditorLink={frame?:SourceFrame;index?:number;onSaved?:(project:Project,decorate?:Decoration)=>void};
const active=new WeakSet<AchmageSlides>();
const cache=new WeakMap<Document,{state:SourceFrame["state"];source:string;title:string;entries:SourceFrame["state"]["entries"];charts:Element[];tone:string;scene:ReturnType<typeof captureScene>}>();
export function frameScene(frame:SourceFrame,source:string,title:string){
  const tone=frame.doc.querySelector("#stage .sheet")?.className??"";
  const hit=cache.get(frame.doc);
  const entries=frame.state.entries,charts=Array.from(frame.doc.querySelectorAll("#stage .area figure.chart"));
  if(hit?.state===frame.state&&hit.tone===tone&&hit.source===source&&hit.title===title&&hit.entries===entries&&
      charts.length===hit.charts.length&&charts.every((n,i)=>hit.charts[i]===n))return hit.scene;
  const scene=captureScene(frame,source,title);
  cache.set(frame.doc,{state:frame.state,entries,charts,source,title,tone,scene});
  void scene.catch(()=>{if(cache.get(frame.doc)?.scene===scene)cache.delete(frame.doc)});
  return scene;
}
const locationFor=(file:TFile)=>normalizePath(file.path.replace(/\.md$/i,".studio.asu"));
export async function readLinked(app:App,file:TFile,source:string){
  const linked=app.vault.getFileByPath(locationFor(file));
  if(!linked)return;
  const loaded=await openProject(new Uint8Array(await app.vault.readBinary(linked)));
  if(loaded.readonly||loaded.deck.source!==source)throw Error("원고와 저장된 편집본이 다릅니다. 원고를 열었습니다. 기존 편집본은 파일 메뉴에서 열 수 있습니다.");
  return loaded;
}
function persistProject(app:App,file:TFile,initial:Project,linked:boolean,callback?:EditorLink["onSaved"],decorate?:Decoration){
  const path=locationFor(file),source=initial.deck.source;
  let expected=linked?initial.deck.revision:undefined;
  return async(project:Project,bytes:Uint8Array<ArrayBuffer>)=>{
    if(project.deck.id!==initial.deck.id||project.deck.source!==source)return;
    const vault=app.vault;
    if(path!==locationFor(file)||await vault.cachedRead(file)!==source)throw Error("원고가 변경되었습니다. 파일 메뉴에서 사본을 저장해 주세요.");
    const target=vault.getFileByPath(path);
    if(target&&expected){
      const raw=await vault.readBinary(target);
      const before=await openProject(new Uint8Array(raw));
      if(before.readonly||before.deck.id!==project.deck.id||before.deck.revision!==expected||before.deck.source!==source)
        throw Error("다른 곳에서 편집본을 변경했습니다. 파일 메뉴에서 사본을 저장해 주세요.");
      if(before.version===1&&projectVersion(project.deck)===2){
        const backup=path.slice(0,-4)+".v1-"+before.deck.revision+".asu";
        const prior=vault.getFileByPath(backup);
        if(!prior)await vault.createBinary(backup,raw);
        const check=vault.getFileByPath(backup);
        if(!check)throw Error("기존 편집본을 백업할 수 없습니다.");
        const original=new Uint8Array(raw);
        for(const file of [check,target]){
          const compare=new Uint8Array(await vault.readBinary(file));
          if(original.length!==compare.length||!original.every((v,i)=>v===compare[i]))throw Error("편집본이 바뀌어 저장을 중단했습니다.");
        }
      }
      await vault.modifyBinary(target,bytes.buffer);
    }else if(!target&&!expected)await vault.createBinary(path,bytes.buffer);
    else throw Error("편집본이 이동했거나 바뀌었습니다. 파일 메뉴에서 사본을 저장해 주세요.");
    expected=project.deck.revision;
    callback?.(project,decorate);
    return "편집본을 저장했습니다. 닫으면 이 장표에 바로 반영됩니다. Markdown 원고는 그대로입니다.";
  };
}
class EditorModal extends Modal{
  private studio?:ReturnType<typeof mountStudio>;
  private confirmed=false;
  constructor(private plugin:AchmageSlides,private file:TFile|null,private initial?:{deck:Deck;assets:Assets},private page=0,private focus?:string,private sourceNotice?:string,private options:Partial<StudioHost>={}){super(plugin.app)}
  onOpen(){
    this.modalEl.addClass("asu-studio-window");
    this.modalEl.querySelectorAll(".modal-close-button").forEach(n=>n.remove());
    const target=this.contentEl.createDiv({cls:"asu-studio-mount"});
    const vault=this.app.vault,folder=this.file?.parent?.path??"/";
    const key="achmage-slides-ultra:device-designs-v1";
    this.studio=mountStudio(target,{
      designStore:typeof this.app.loadLocalStorage==="function"?{
        read:()=>Promise.resolve(this.app.loadLocalStorage(key) as string|undefined),
        write:json=>{this.app.saveLocalStorage(key,json);return Promise.resolve()},
      }:undefined,
      remoteImage:async src=>{
        if(!externalImagePolicy(this.plugin.settings).allowed)throw Error("플러그인 설정에서 외부 이미지가 꺼져 있습니다.");
        const uri=(await loadResources(vault,this.file?.path??"",[src])).get(src)?.uri;
        const match=uri&&/^data:(image\/(?:png|jpeg|gif|webp));base64,/.exec(uri);
        if(!match||!uri)throw Error("이미지를 가져올 수 없습니다. 공개 이미지 주소인지 확인해 주세요.");
        return {mime:match[1],data:decodeBytes(uri.slice(match[0].length))};
      },
      ...this.options,mobile:Platform?.isMobile,site:()=>{
        const library=this.plugin.settings.shareLibrary;
        const repo=library&&site(library)?.repo;
        const token=repo&&this.app.secretStorage?.getSecret("achmage-ultra-"+String(repo.id));
        return repo&&token?{repo,client:new GitHub(token)}:undefined;
      },
      name:this.file?.basename,focus:this.focus,sourceNotice:this.sourceNotice,initial:this.initial,page:this.page,font:visuals().pretendard,
      close:()=>{this.confirmed=true;this.close()},
      read:open=>new Projects(this.app,file=>{void vault.readBinary(file).then(data=>open(file.name,new Uint8Array(data))).catch((e:Error)=>new Notice(e.message))}).open(),
      save:async(name,bytes)=>{
        const dot=name.indexOf(".slides.html")>=0?name.lastIndexOf(".slides.html"):name.lastIndexOf(".");
        const stem=name.slice(0,dot),ext=name.slice(dot);
        let path=normalizePath(folder+"/"+name);
        for(let i=2;await vault.adapter.exists(path);i++)path=normalizePath(folder+"/"+stem+" ("+i+")"+ext);
        await vault.createBinary(path,bytes.buffer);
        return "보관함에 저장했습니다. "+path;
      },
    });
  }
  close(){
    if(!this.confirmed&&this.studio){this.studio.requestClose();return}
    super.close();
  }
  onClose(){active.delete(this.plugin);this.studio?.destroy();this.contentEl.empty()}
}
export async function openStudio(plugin:AchmageSlides,file:TFile|null=null,page=0,preview?:PreviewContext,link?:EditorLink){
  if(active.has(plugin))return;
  active.add(plugin);
  try{
    const source=file?.extension==="md"?(preview?.source??await plugin.app.vault.cachedRead(file)):undefined;
    let initial:Project|undefined,automatic:Project|undefined,linked=false,decorate:Decoration|undefined,notice:string|undefined;
    if(source!==undefined&&file){
      try{initial=await readLinked(plugin.app,file,source);linked=!!initial}
      catch(error){notice=error instanceof Error?error.message:"이전 편집본을 읽을 수 없습니다."}
      if(link?.frame){
        const scene=await frameScene(link.frame,source,file.basename);
        decorate=scene.decorate;automatic=scene.project;
        if(!initial)initial={deck:structuredClone(scene.project.deck),assets:new Map(scene.project.assets)};
        const key=scene.project.deck.slides[visiblePage(link.frame)]?.scene?.key;
        const index=initial.deck.slides.findIndex(s=>s.scene?.key===key);
        page=link.index??(index>=0?index:Math.max(0,initial.deck.slides.findIndex(s=>s.id===initial!.deck.cursor)));
      }else if(initial)page=Math.max(0,initial.deck.slides.findIndex(s=>s.id===initial!.deck.cursor));
      else initial={deck:fromMarkdown(source,file.basename),assets:new Map()};
    }
    if(initial&&file&&!linked&&!link?.frame){
      const types:Record<string,string>={png:"image/png",jpg:"image/jpeg",jpeg:"image/jpeg",webp:"image/webp",gif:"image/gif"};
      const items=initial.deck.slides.flatMap(s=>s.items).filter(item=>item.localImage&&!/^(?:[a-z]+:|\/\/)/i.test(item.localImage));
      for(let offset=0;offset<items.length;offset+=4)await Promise.all(items.slice(offset,offset+4).map(async item=>{
        try{
          const picture=plugin.app.metadataCache.getFirstLinkpathDest(decodeURIComponent(item.localImage!),file.path);
          const mime=picture&&types[picture.extension.toLowerCase()];
          if(picture&&mime)item.asset=await putAsset(initial.assets,mime,new Uint8Array(await plugin.app.vault.readBinary(picture)));
        }catch{ /* Unresolved images remain visible. */ }
      }));
    }
    const match=initial&&preview&&!link?.frame&&!linked?previewLocation(initial.deck,preview):undefined;
    const persist=file&&initial&&!notice?persistProject(plugin.app,file,initial,linked,link?.onSaved,decorate):undefined;
    new EditorModal(plugin,file,initial,match?.index??page,match?.item,notice,{persist,linked,decorate,automatic}).open();
  }catch(error){active.delete(plugin);new Notice(error instanceof Error?error.message:"편집기를 열 수 없습니다.")}
}
export function registerStudio(plugin:AchmageSlides){
  plugin.addCommand({id:"studio-7-new",name:"Studio · New presentation",callback:()=>openStudio(plugin)});
  plugin.addCommand({id:"studio-7-note",name:"Studio · Edit slides from current note",checkCallback:checking=>{
    const file=plugin.app.workspace.getActiveFile();if(!file||file.extension!=="md")return false;
    if(!checking){
      const views=plugin.app.workspace.getLeavesOfType("achmage-slide-preview").map(l=>l.view as unknown as {editInStudio?:(file:TFile)=>boolean});
      if(!views.some(v=>v.editInStudio?.(file)))void plugin.editCurrentNoteInStudio(file);
    }
    return true;
  }});
}
