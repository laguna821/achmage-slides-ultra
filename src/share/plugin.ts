import { Modal, Notice, requestUrl, TFile } from "obsidian";
import qr from "qrcode-generator";
import type AchmageSlides from "../main";
import { incompleteMarkdown, matchesNote } from "../v4/exportSource";
import { browser, deckUrl, GitHub, GitHubError, type Repo } from "./github";
import { type Library, type Item, site, register, identify, moveNote, publishNote, changePublication, refreshStatus } from "./library";
import { siteFiles } from "./site";

const names={reserved:"준비 중",unknown:"저장 결과 확인 필요",pending:"GitHub 저장 완료 · 웹 반영 대기",live:"웹 반영 완료",stopped:"공유 중지됨"};
const secret=(repo:Repo)=>"achmage-ultra-"+String(repo.id);

function library(plugin:AchmageSlides):Library {
  return plugin.settings.shareLibrary??={sites:{}};
}

// Only public, credential-free requests need the desktop host's CORS bridge.
function connection(key:string) {
  return new GitHub(key,browser,async({url})=>{
    const reply=await requestUrl({url,method:"GET",throw:false});
    return {status:reply.status,text:reply.text};
  });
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
    if(this.setup||!site(library(this.plugin)))this.configure();
    else if(this.note)this.confirmNote(this.note);
    else this.manage();
  }
  onClose(){this.closed=true;this.generation++;this.contentEl.empty();}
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
    this.contentEl.querySelectorAll("button").forEach(b=>b.disabled=true);
    try {await action();}
    catch(error) {
      const msg=error instanceof GitHubError?error.message:error instanceof Error && /^[가-힣]/.test(error.message) &&
        !/https?:|github_pat_|gh[pousr]_/.test(error.message) ? error.message.slice(0,160) : "작업을 완료하지 못했습니다. 연결과 권한을 확인하세요.";
      if(!this.closed)this.state.textContent=msg;
      else new Notice(msg);
    } finally {
      this.working=false;
      this.contentEl.removeAttribute("aria-busy");
      this.contentEl.querySelectorAll("button").forEach(b=>b.disabled=false);
    }
  }
  private button(parent:HTMLElement,label:string,action:()=>Promise<void>|void,primary=false){
    const b=parent.createEl("button",{text:label,cls:primary?"mod-cta":""});
    b.type="button";
    b.onclick=()=>{void this.run(action)};
    return b;
  }
  private field(label:string,value="",password=false){
    const row=this.contentEl.createEl("label",{text:label});
    const input=row.createEl("input",{type:password?"password":"text"});
    input.autocomplete="off";
    input.spellcheck=false;
    input.value=value;
    return input;
  }
  private client(repo:Repo) {
    const key=this.app.secretStorage?.getSecret(secret(repo));
    if(!key)throw Error("웹 공유 설정에서 이 저장소의 게시 토큰을 등록하세요.");
    return connection(key);
  }
  private configure(){
    this.heading("웹 공유 · GitHub 연결");
    const lib=library(this.plugin);
    const current=site(lib)?.repo;
    this.contentEl.createEl("p",{text:"개인 GitHub에 공개 저장소와 Pages, 편집기, 공통 표지를 준비합니다. 원고와 편집 비밀번호는 업로드하지 않습니다."});
    const name=this.field("저장소 이름",current?.name??"ultraslide");
    const key=this.field("최초 설치용 GitHub 토큰 · 저장하지 않음","",true);
    key.autocomplete="new-password";
    this.contentEl.createEl("small",{text:"저장소 생성과 Pages 설정에는 관리, Pages, 콘텐츠 쓰기 권한이 필요합니다. 설치 후에는 이 저장소의 콘텐츠 쓰기 토큰만 사용합니다."});
    this.contentEl.createEl("a",{text:"GitHub에서 세분화 토큰 만들기",href:"https://github.com/settings/personal-access-tokens/new",attr:{target:"_blank",rel:"noopener noreferrer"}});
    const buttons=this.contentEl.createDiv("asu-share-actions");
    this.button(buttons,"계정과 주소 확인",async()=>{
      const token=key.value.trim(),target=name.value.trim()||"ultraslide";
      if(!/^[\w.-]{1,100}$/.test(target)||/^\.+$/.test(target))throw Error("저장소 이름을 확인하세요.");
      const login=await connection(token).user();
      if(this.closed)return;
      this.state.textContent="공개 대상 "+login+"/"+target+" · 예상 주소 https://"+login+".github.io/"+target+"/";
      buttons.empty();
      this.button(buttons,"공개 저장소와 편집기 준비",async()=>{
        if(key.value.trim()!==token||(name.value.trim()||"ultraslide")!==target){this.configure();return;}
        this.state.textContent="저장소와 Pages를 확인하는 중입니다.";
        const expected=Object.values(lib.sites).find(s=>s.repo.owner===login && s.repo.name===target)?.repo;
        const repo=await connection(token).setup(target,r=>siteFiles(r,this.contentEl.ownerDocument),expected);
        key.value="";
        register(lib,repo);
        await this.save();
        if(!this.closed)this.credentials(repo);
      },true);
      this.button(buttons,"다시 입력",()=>this.configure());
    },true);
    if(current){
      this.button(buttons,"게시 토큰 등록·교체",()=>this.credentials(current));
      this.button(buttons,"공유한 슬라이드",()=>this.manage());
    }
    for(const {repo} of Object.values(lib.sites)){
      if(repo.id!==lib.active)this.button(buttons,repo.owner+"/"+repo.name,async()=>{
        lib.active=repo.id;await this.save();this.manage();
      });
    }
  }
  private credentials(repo:Repo){
    this.heading("게시 권한 등록");
    this.contentEl.createEl("p",{text:repo.root});
    this.contentEl.createEl("p",{text:"이 저장소 하나만 선택한 세분화 토큰을 만드세요. Contents 읽기·쓰기만 부여합니다. Obsidian 비밀 저장소에 보관하며 웹 기기 등록은 별도로 진행합니다."});
    this.contentEl.createEl("a",{text:"GitHub에서 토큰 만들기",href:"https://github.com/settings/personal-access-tokens/new",attr:{target:"_blank",rel:"noopener noreferrer"}});
    const input=this.field("게시 전용 토큰","",true);
    input.autocomplete="new-password";
    this.button(this.contentEl,"확인하고 저장",async()=>{
      const key=input.value.trim();
      if(!/^github_pat_[A-Za-z0-9_]+$/.test(key))throw Error("세분화된 게시 전용 토큰을 입력하세요.");
      await connection(key).verify(repo);
      if(!this.app.secretStorage)throw Error("비밀 저장소를 지원하는 Obsidian으로 업데이트하세요.");
      this.app.secretStorage.setSecret(secret(repo),key);
      input.value="";
      if(this.note)this.confirmNote(this.note);
      else this.manage();
    },true);
  }
  private confirmNote(file:TFile) {
    const lib=library(this.plugin);
    const {items,repo}=site(lib)!;
    const path=file.path;
    const item=identify(items,path,file.basename);
    const exists=items.includes(item);
    this.heading(exists?"같은 주소로 다시 공유":"웹에 공유");
    const title=this.field("공개 링크 제목",file.basename);
    title.maxLength=240;
    this.contentEl.createEl("p",{text:deckUrl(repo,item.id)});
    this.contentEl.createEl("p",{text:"인터넷에 공개됩니다. 슬라이드에 보이는 내용과 첨부 이미지, 공용 브랜드 표지가 포함됩니다. 웹에서 편집해도 볼트 원본은 그대로입니다."});
    if(exists)this.contentEl.createEl("strong",{text:"웹에서 바꾼 내용을 포함해 현재 공개본을 이 원고의 발표 결과로 교체합니다."});
    const buttons=this.contentEl.createDiv("asu-share-actions");
    this.button(buttons,exists?"같은 주소에 덮어쓰기":"공개 링크 만들기",async()=>{
      const client=this.client(repo);
      const label=title.value.trim();
      if(!label)throw Error("공개 제목을 입력하세요.");
      const source=await this.app.vault.read(file);
      const current=()=>matchesNote(this.app,file,path,source);
      if(!current()||incompleteMarkdown(source))throw Error("원고 편집을 마치고 저장한 후 공유하세요.");
      this.state.textContent="공개용 발표를 준비하는 중입니다.";
      const deck=await this.plugin.renderer.renderMeasured(source,this.app.vault,{title:file.basename,titleOrigin:"file",sourcePath:path});
      if(deck.plans?.some(p=>p?.provisional)||deck.heldKeys?.length)
        throw Error("적용하지 못한 편집이나 작성 중인 슬라이드가 있습니다. 미리보기를 확인하세요.");
      if(this.closed)return;
      if(!current())throw Error("원고가 바뀌었습니다. 저장한 후 다시 공유하세요.");
      this.state.textContent="게시 중";
      await publishNote(lib,client,item,label,deck.html,this.save,async()=>!this.closed && current() && (await this.app.vault.read(file))===source && current());
      this.afterPublish(repo,item,client);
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
