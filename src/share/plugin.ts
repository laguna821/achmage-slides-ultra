import { Modal, Notice, requestUrl, TFile } from "obsidian";
import qr from "qrcode-generator";
import type AchmageSlides from "../main";
import { incompleteMarkdown, matchesNote } from "../v4/exportSource";
import { browser, deckUrl, GitHub, GitHubError, type Repo, type SetupStage } from "./github";
import { type Library, type Item, site, register, identify, moveNote, publishNote, changePublication, refreshStatus } from "./library";
import { siteFiles, studioFiles } from "./site";
import { WebConflict, preserveWebCopy } from "./library";
import { readLinked } from "../studio7/obsidian";
import { sharedFiles } from "./shared7";

import { checkOwner, wizardLinks } from "./setupLinks";
import { githubLink, keyId, progressList, wizardPanel } from "./wizard";

const names={reserved:"준비 중",unknown:"저장 결과 확인 필요",pending:"GitHub 저장 완료 · 웹 반영 대기",live:"웹 반영 완료",stopped:"공유 중지됨"};
const secret=(repo:Repo)=>"achmage-ultra-"+String(repo.id);

function library(plugin:AchmageSlides):Library {
  return plugin.settings.shareLibrary??={sites:{}};
}

// Only public, credential-free requests need the desktop host's CORS bridge.
function connection(key:string, beforeWrite?:()=>void) {
  return new GitHub(key,browser,async({url})=>{
    const reply=await requestUrl({url,method:"GET",throw:false});
    return {status:reply.status,text:reply.text};
  },beforeWrite);
}

export function registerSharing(plugin:AchmageSlides) {
  plugin.addCommand({id:"ultra-web-share",name:"Share slides on the web",checkCallback:(checking)=>{
    const note=plugin.app.workspace.getActiveFile();
    if(!note||note.extension!=="md")return false;
    if(!checking)new ShareDialog(plugin,note).open();
    return true;
  }});
  plugin.addCommand({id:"ultra-shared-slides",name:"Manage shared slides",callback:()=>new ShareDialog(plugin).open()});
  const move=(from:string,to?:string)=>{
    const saved=plugin.settings.shareLibrary;
    if(saved&&moveNote(saved,from,to))void plugin.persistDisplay().catch(()=>new Notice("공유 주소 연결을 저장하지 못했습니다."));
  };
  plugin.registerEvent(plugin.app.vault.on("rename",(file,oldPath)=>move(oldPath,file.path)));
  plugin.registerEvent(plugin.app.vault.on("delete",file=>move(file.path)));
}

export class ShareDialog extends Modal {
  private working=false;
  private state!:HTMLElement;
  private generation=0;
  private closed=false;
  constructor(private plugin:AchmageSlides,private note?:TFile,private setup=false){super(plugin.app);}
  onOpen(){
    this.contentEl.addClass("asu-sharing");
    if(!this.app.secretStorage){
      this.heading("웹 공유 · GitHub 연결");
      this.state.textContent="비밀 저장소를 지원하는 Obsidian으로 업데이트한 후 설치하세요.";
      return;
    }
    const repo=site(library(this.plugin))?.repo;
    if(!repo)this.configure();
    else if(!this.app.secretStorage?.getSecret(secret(repo)))this.credentials(repo);
    else if(this.setup)this.configure();
    else if(this.note)this.confirmNote(this.note);
    else this.manage();
  }
  onClose(){this.closed=true;this.generation++;this.contentEl.empty();}
  private beforeWrite=()=>{
    if(this.closed)throw Error("창을 닫아 후속 요청을 멈췄습니다. 앞서 요청한 작업은 GitHub에서 확인하세요.");
  };
  private save=()=>this.plugin.persistDisplay();
  private heading(title:string) {
    this.generation++;
    this.setTitle(title);
    this.contentEl.empty();
    this.state=this.contentEl.createEl("p",{attr:{role:"status"}});
  }
  private async run(action:()=>Promise<void>|void) {
    if(this.working || this.closed)return;
    this.working=true;
    this.contentEl.setAttribute("aria-busy","true");
    delete this.state.dataset.error;
    this.contentEl.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>("button,input,select").forEach(b=>b.disabled=true);
    try {await action();}
    catch(error) {
      const msg=error instanceof GitHubError?error.message:error instanceof Error && /^[가-힣]/.test(error.message) &&
        !/https?:|github_pat_|gh[pousr]_/.test(error.message) ? error.message.slice(0,160) : "작업을 완료하지 못했습니다. 연결과 권한을 확인하세요.";
      if(!this.closed){this.state.textContent=msg;this.state.dataset.error="true";this.state.scrollIntoView({block:"nearest"});}
      else new Notice(msg);
    } finally {
      this.working=false;
      this.contentEl.removeAttribute("aria-busy");
      this.contentEl.querySelectorAll<HTMLButtonElement|HTMLInputElement|HTMLSelectElement>("button,input,select").forEach(b=>b.disabled=false);
    }
  }
  private button(parent:HTMLElement,label:string,action:()=>Promise<void>|void,primary=false){
    const b=parent.createEl("button",{text:label,cls:primary?"mod-cta":""});
    b.type="button";
    b.onclick=()=>{void this.run(action)};
    return b;
  }
  private field(label:string,value="",password=false,parent=this.contentEl){
    const row=parent.createEl("label",{text:label});
    const input=row.createEl("input",{type:password?"password":"text"});
    input.autocomplete=password?"new-password":"off";
    input.spellcheck=false;
    input.value=value;
    return input;
  }
  private client(repo:Repo) {
    const key=this.app.secretStorage?.getSecret(secret(repo));
    if(!key)throw Error("웹 공유 설정에서 이 저장소의 게시 토큰을 등록하세요.");
    return connection(key);
  }
  private configure(auto=false, name?:string, owner?:string){
    this.heading("웹 공유 · GitHub 연결");
    const lib=library(this.plugin), current=site(lib)?.repo;
    const pane=wizardPanel(this.contentEl,"choose");
    const mode=pane.createDiv("asu-wiz-mode");
    const fields=pane.createDiv("asu-wiz-fields");
    const target=this.field("저장소 이름",name??current?.name??"ultraslide",false,fields);
    const account=this.field("GitHub 계정 · 선택",owner??current?.owner??"",false,fields);
    account.placeholder="토큰에서 확인";
    ["전용 저장소만","자동 생성"].forEach((label,i)=>{
      this.button(mode,label,()=>{if(auto!==!!i)this.configure(!!i,target.value,account.value);})
        .setAttribute("aria-pressed",String(auto===!!i));
    });
    const guide=pane.createDiv("asu-wiz-guide");
    const create=auto?null:githubLink(guide,"repository","새 공개 저장소가 필요할 때만 만들기 ↗");
    if(create)guide.createEl("p",{text:"이미 만든 저장소라면 바로 아래 토큰 단계로 가세요. 빈 저장소는 자동으로 준비하며 기존 README는 그대로 둡니다."});
    const setup=githubLink(guide,"setup","설치 토큰 만들기 ↗");
    const scope=guide.createEl("p");
    guide.createEl("small",{text:"Public repositories는 읽기 전용입니다. Repositories에서 Administration, Pages, Contents 모두 Read and write인지 확인하고 Generate token을 누르세요."});
    const refresh=()=>{
      try {
        const links=wizardLinks(target.value,account.value);
        if(create)create.href=links.repository;
        setup.href=links.setup;
        scope.textContent=auto?"저장소가 없을 때만 자동 생성합니다. All repositories를 선택하면 하루 동안 모든 저장소에 관리 권한을 줍니다. 설치 후 바로 삭제하세요.":"Only select repositories에서 "+links.name+" 하나만 선택하세요.";
        this.state.textContent="";
      }catch(e){
        create?.removeAttribute("href");setup.removeAttribute("href");
        this.state.textContent=(e as Error).message;
      }
    };
    target.oninput=account.oninput=refresh;
    refresh();
    const key=this.field("설치 토큰 · 원문은 저장하지 않음","",true,pane);
    const actions=pane.createDiv("asu-share-actions");
    this.button(actions,"계정과 주소 확인",async()=>{
      const {name,owner}=wizardLinks(target.value,account.value);
      const token=key.value.trim();
      if(!/^github_pat_[A-Za-z0-9_]+$/.test(token))throw Error("설치용 세분화 토큰을 입력하세요.");
      const client=connection(token,this.beforeWrite);
      this.state.textContent="GitHub 계정을 확인하고 있습니다.";
      const login=await client.user();
      checkOwner(owner,login);
      const id=await keyId(token);
      if(this.closed)return;
      key.value="";
      this.review(client,id,login,name,auto);
    },true);
    if(current){
      this.button(actions,"게시 토큰 등록·교체",()=>this.credentials(current));
      this.button(actions,"공유한 슬라이드",()=>this.manage());
    }
    for(const {repo} of Object.values(lib.sites)){
      if(repo.id!==lib.active)this.button(actions,repo.owner+"/"+repo.name,async()=>{
        lib.active=repo.id;await this.save();this.manage();
      });
    }
  }
  private review(client:GitHub,id:string,owner:string,name:string,create:boolean){
    this.heading("설치 대상 확인");
    const pane=wizardPanel(this.contentEl,"review");
    pane.createEl("strong",{text:owner+"/"+name});
    pane.createEl("small",{text:"예상 주소 https://"+owner+".github.io/"+name+"/"});
    pane.createEl("p",{text:(create?"저장소가 없으면 공개로 생성합니다. ":"")+"빈 저장소는 자동으로 준비하고 기존 README는 보존합니다. GitHub Pages에 편집기와 표지를 설치합니다. 노트는 별도로 공유할 때만 공개됩니다."});
    const update=progressList(pane);
    const actions=pane.createDiv("asu-share-actions");
    this.button(actions,"공개 저장소와 편집기 준비",async()=>{
      this.state.textContent="";
      const lib=library(this.plugin);
      const known=Object.values(lib.sites).find(s=>s.repo.owner===owner&&s.repo.name.toLowerCase()===name.toLowerCase())?.repo;
      // Only retain a local fingerprint to reject installer reuse after restart.
      this.app.saveLocalStorage(id,true);
      let stage:SetupStage="account", repo:Repo;
      try {
        repo=await client.setup(known?.name??name,r=>siteFiles(r,this.contentEl.ownerDocument),known,{
          owner,create,onStage:s=>{
            this.beforeWrite();
            update(stage=s);
          }
        });
      }catch(e){update(stage,true);throw e;}
      register(lib,repo);
      try{await this.save();}catch{throw Error("설치 후 볼트에 연결 정보를 저장하지 못했습니다. 쓰기 권한을 확인하고 같은 이름으로 다시 연결하세요.");}
      if(!this.closed)this.credentials(repo);
    },true);
    this.button(actions,"다시 입력",()=>this.configure(create,name,owner));
  }
  private credentials(repo:Repo){
    this.heading("게시 권한 등록");
    const pane=wizardPanel(this.contentEl,"publish");
    pane.createEl("strong",{text:repo.owner+"/"+repo.name});
    pane.createEl("small",{text:repo.root});
    const guide=pane.createDiv("asu-wiz-guide");
    githubLink(guide,"revoke","사용한 설치 토큰 삭제하기 ↗","https://github.com/settings/personal-access-tokens");
    githubLink(guide,"publish","게시 전용 토큰 만들기 ↗",wizardLinks(repo.name,repo.owner).publish);
    guide.createEl("p",{text:"Only select repositories에서 "+repo.name+" 하나만 선택하고 Contents만 Read and write로 설정하세요."});
    const input=this.field("게시 전용 토큰","",true,pane);
    pane.createEl("small",{text:"기존 등록 파일과 같은 데이터로 쓰기를 확인합니다. 새 커밋 없이 검사한 뒤 Obsidian 비밀 저장소에 보관합니다. 웹 기기는 별도 등록합니다."});
    const actions=pane.createDiv("asu-share-actions");
    this.button(actions,"확인하고 저장",async()=>{
      const key=input.value.trim();
      if(!/^github_pat_[A-Za-z0-9_]+$/.test(key))throw Error("세분화된 게시 전용 토큰을 입력하세요.");
      if(!this.app.secretStorage)throw Error("비밀 저장소를 지원하는 Obsidian으로 업데이트하세요.");
      if(this.app.loadLocalStorage(await keyId(key)))throw Error("설치 토큰과 다른 게시 전용 토큰을 만드세요.");
      this.state.textContent="저장소와 Contents 쓰기 권한을 확인하고 있습니다.";
      await connection(key,this.beforeWrite).verifyPublishing(repo);
      if(this.closed)return;
      this.app.secretStorage.setSecret(secret(repo),key);
      input.value="";
      if(this.note)this.confirmNote(this.note);
      else this.manage();
      this.state.textContent="게시 권한 확인 완료 · Pages 반영에는 시간이 걸릴 수 있습니다.";
    },true);
    this.button(actions,"저장소 변경",()=>this.configure());
  }
  private confirmNote(file:TFile) {
    const lib=library(this.plugin);
    const {items,repo}=site(lib)!;
    const path=file.path;
    const item=identify(items,path,file.basename);
    const exists=items.includes(item);
    this.heading(exists?"같은 주소로 다시 공유":"웹에 공유");
    const title=this.field("공개 링크 제목",exists?item.title:file.basename);
    title.maxLength=240;
    this.contentEl.createEl("p",{text:deckUrl(repo,item.id)});
    this.contentEl.createEl("p",{text:"인터넷에 공개됩니다. 슬라이드 화면과 첨부 이미지, 공용 브랜드 표지가 포함됩니다. 웹에서 편집해도 볼트 원본은 그대로입니다."});
    const linked=this.app.vault.getFileByPath?.(path.replace(/\.md$/i,".studio.asu"));
    const label=this.contentEl.createEl("label",{text:"공유할 버전 "});
    const selection=label.createEl("select",{attr:{"aria-label":"공유할 버전"}});
    selection.createEl("option",{text:"자동 렌더링본 · 원고 기준",attr:{value:"auto"}});
    const edited=selection.createEl("option",{text:linked?"편집본 · 마지막으로 저장한 Studio 파일":"편집본 · 먼저 Studio에서 저장하세요",attr:{value:"edited"}});
    edited.disabled=!linked;
    const settings=this.plugin.settings;
    if([settings.slideEdits?.[path],settings.figureEdits?.[path],settings.groupPreferences?.[path]].some(v=>v&&Object.keys(v).length)){
      selection.createEl("option",{text:"기존 직접 편집본 · 6.0 수정 포함",attr:{value:"direct"}});
    }
    const details=this.contentEl.createEl("p");
    const explain=()=>{
      details.textContent=selection.value==="edited"?"저장된 Studio 장표의 차트 데이터와 도식 정보가 포함됩니다. 원고, 숨긴 개체, 자르기 전 사진과 개인 디자인은 공유하지 않습니다.":
        selection.value==="direct"?"기존 직접 편집과 도식 수정을 반영합니다. Studio 편집 파일은 그대로 둡니다.":"현재 원고를 새로 조판합니다. 저장한 편집본은 그대로 둡니다.";
    };
    selection.onchange=explain;explain();
    if(exists)this.contentEl.createEl("p",{text:"현재 주소와 QR 코드를 유지합니다. 웹에서 수정한 버전이 있으면 교체 전에 보관 여부를 확인합니다."});
    const buttons=this.contentEl.createDiv("asu-share-actions");
    this.button(buttons,exists?"같은 주소로 다시 공유":"공개 링크 만들기",async()=>{
      const useEdited=selection.value==="edited",automaticOnly=selection.value==="auto";
      const client=this.client(repo);
      const label=title.value.trim();
      if(!label)throw Error("공개 제목을 입력하세요.");
      const source=await this.app.vault.read(file);
      const current=()=>matchesNote(this.app,file,path,source);
      if(!current()||incompleteMarkdown(source))throw Error("원고 편집을 마치고 저장한 후 공유하세요.");
      this.state.textContent="공개용 발표를 준비하는 중입니다.";
      const project=useEdited?await readLinked(this.app,file,source):undefined;
      if(useEdited&&!project)throw Error("저장된 편집본이 없습니다. Studio에서 먼저 저장하세요.");
      const deck=project?undefined:await this.plugin.renderer.renderMeasured(source,this.app.vault,{title:file.basename,titleOrigin:"file",sourcePath:path,automaticOnly});
      if(deck?.plans?.some(p=>p?.provisional)||deck?.heldKeys?.length)
        throw Error("적용하지 못한 편집이나 작성 중인 슬라이드가 있습니다. 미리보기를 확인하세요.");
      if(this.closed)return;
      if(!current())throw Error("원고가 바뀌었습니다. 저장한 후 다시 공유하세요.");
      this.state.textContent="게시 중";
      const prepared=project?await sharedFiles(this.contentEl.ownerDocument,repo,item.id,project,label):undefined;
      const stillCurrent=async()=>{
        if(this.closed||!current()||await this.app.vault.read(file)!==source)return false;
        if(project){
          const latest=await readLinked(this.app,file,source);
          if(latest?.deck.revision!==project.deck.revision||latest?.deck.id!==project.deck.id)return false;
        }
        return !this.closed&&current();
      };
      const folder=this.app.vault.configDir+"/plugins/"+this.plugin.manifest.id+"/web-backups";
      const submit=async(approved?:WebConflict)=>{
        try{
          const replace=approved?{revision:approved.copy?.revision??null,preserve:async(copy:NonNullable<WebConflict["copy"]>)=>{
            await preserveWebCopy(this.app.vault.adapter,folder,item.id,copy);
          }}:undefined;
          await publishNote(lib,client,item,label,deck?.html??"",this.save,stillCurrent,{prepared,replace});
          this.afterPublish(repo,item,client);
        }catch(error){
          if(!(error instanceof WebConflict)||this.closed)throw error;
          this.heading(error.copy?"현재 웹 게시본을 보관할까요?":"웹에서 공유가 중지되었습니다");
          this.contentEl.createEl("p",{text:error.copy?
            "마지막으로 이 볼트에서 공유한 버전과 다르거나 이전 기록을 확인할 수 없습니다. 웹 수정본을 그대로 유지하거나 보관한 뒤 "+(useEdited?"편집본":automaticOnly?"자동 렌더링본":"기존 직접 편집본")+"으로 교체할 수 있습니다.":
            "다시 게시하면 이전 주소와 QR 코드로 접근할 수 있게 됩니다."});
          if(error.copy){
            this.contentEl.createEl("a",{text:"현재 웹 게시본 보기 ↗",attr:{href:deckUrl(repo,item.id),target:"_blank",rel:"noopener noreferrer"}});
            this.contentEl.createEl("p",{text:"보관 위치 · "+folder+"/"+item.id+"-"+error.copy.revision+".html"});
          }
          const actions=this.contentEl.createDiv("asu-share-actions");
          this.button(actions,error.copy?"웹 수정본 유지":"취소",()=>this.manage(),true);
          this.button(actions,error.copy?"보관 후 같은 주소에 게시":"같은 주소로 다시 게시",()=>submit(error));
        }
      };
      await submit();
    },true);
    this.button(buttons,"공유한 슬라이드",()=>this.manage());
    this.button(buttons,"GitHub 연결",()=>this.configure());
  }
  private afterPublish(repo:Repo,item:Item,client:GitHub){
    if(this.closed)return;
    this.manage();
    this.state.textContent="GitHub 저장 완료 · 웹 반영을 확인하고 있습니다.";
    const generation=this.generation;
    const poll=async(n:number)=>{
      if(generation!==this.generation||this.closed||this.working)return;
      try {
        if(await refreshStatus(repo,item,client,this.save,false)){
          if(generation===this.generation)this.manage();
          return;
        }
      } catch {return;}
      if(n<5&&generation===this.generation)this.contentEl.win.setTimeout(()=>{void poll(n+1)},(n+2)*3000);
    };
    this.contentEl.win.setTimeout(()=>{void poll(0)},1800);
  }
  private manage(){
    this.heading("공유한 슬라이드");
    const {repo,items}=site(library(this.plugin))!;
    this.state.textContent=repo.owner+"/"+repo.name;
    const top=this.contentEl.createDiv("asu-share-actions");
    this.button(top,"GitHub 연결",()=>this.configure());
    this.button(top,"웹 편집기 7.0 업데이트",()=>{
      this.heading("공통 웹 편집기 업데이트");
      this.contentEl.createEl("p",{text:repo.root+"studio/ 의 편집기 두 파일만 업데이트합니다. 이미 공유한 모든 발표의 주소, QR 코드와 웹 수정본은 유지됩니다."});
      const actions=this.contentEl.createDiv("asu-share-actions");
      this.button(actions,"편집기만 업데이트",async()=>{
        const client=this.client(repo);
        const result=await client.upgradeStudio(repo,await studioFiles(repo));
        if(this.closed)return;
        this.manage();
        this.state.textContent=result.changed?"편집기 전송 완료 · 사이트 반영 후 기존 발표에서 ‘슬라이드 편집’을 누르세요.":"이미 같은 편집기가 설치되어 있습니다.";
      },true);
      this.button(actions,"취소",()=>this.manage());
    });
    const active=this.app.workspace.getActiveFile();
    if(active?.extension==="md")this.button(top,"현재 노트 공유",()=>this.confirmNote(active),true);
    if(!items.length)this.contentEl.createEl("p",{text:"아직 공유한 슬라이드가 없습니다."});
    for(const item of [...items].sort((a,b)=>(b.updated??"").localeCompare(a.updated??""))){
      const section=this.contentEl.createDiv("asu-share-card");
      section.createEl("strong",{text:item.title});
      const url=deckUrl(repo,item.id);
      section.createEl("p",{text:names[item.status]+(item.updated?" · "+new Date(item.updated).toLocaleString():"")});
      section.createEl("small",{text:url});
      const row=section.createDiv("asu-share-actions");
      this.button(row,"링크 복사",async()=>{await navigator.clipboard.writeText(url);this.state.textContent="링크를 복사했습니다."});
      this.button(row,"열기",()=>{this.contentEl.win.open(url,"_blank","noopener,noreferrer")});
      this.button(row,"QR 코드",()=>{
        const prior=section.querySelector("img");
        if(prior){prior.remove();return;}
        const code=qr(0,"M");
        code.addData(url,"Byte");code.make();
        const image=section.createEl("img",{attr:{alt:"슬라이드 공유 QR 코드"}});
        image.src=code.createDataURL(6,24);
      });
      this.button(row,"상태 확인",async()=>{
        this.state.textContent="최근 게시 상태를 확인하고 있습니다.";
        await refreshStatus(repo,item,this.client(repo),this.save);
        this.manage();
      });
      const note=item.path&&this.app.vault.getAbstractFileByPath(item.path);
      if(note instanceof TFile)this.button(row,"다시 공유",()=>this.confirmNote(note));
      this.button(row,"이전 게시본 복원",()=>this.action(repo,item,"restore"));
      if(item.status!=="stopped")this.button(row,"공유 중지",()=>this.action(repo,item,"stop"));
    }
  }
  private action(repo:Repo,item:Item,op:"stop"|"restore"){
    const stop=op==="stop";
    this.heading(stop?"공유 중지":"이전 게시본 복원");
    this.contentEl.createEl("strong",{text:item.title});
    this.contentEl.createEl("p",{text:stop?"공개 페이지를 내립니다. 공유 주소 연결, Git 기록과 이미 받은 사본·캐시는 남습니다.":"같은 주소에서 이전 게시본을 공개합니다. 볼트의 내용은 그대로입니다."});
    const row=this.contentEl.createDiv("asu-share-actions");
    this.button(row,stop?"공유 중지 확인":"복원하고 게시",async()=>{
      const client=this.client(repo);
      await changePublication(repo,item,client,op,this.save);
      this.afterPublish(repo,item,client);
    },true);
    this.button(row,"취소",()=>this.manage());
  }
}
