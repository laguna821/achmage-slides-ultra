import { GitHub,deckUrl,type Repo } from "../share/github";
import {publicIndex} from "../share/shared7";
import { freshId } from "../share/document";
import type { Deck } from "./model";
import type { UI } from "./ui";

export type SiteAccess={repo:Repo;client:GitHub};
export type Published={siteId:number;name:string;id:string;revision:string};
export async function publishDeck(access:SiteAccess,html:string,old?:Published){
  const {repo,client}=access;
  if(old&&old.siteId!==repo.id)throw Error("연결된 사이트가 다릅니다. 새 주소를 선택하세요.");
  const id=old?.id??freshId();
  const revision=freshId();
  const publicHtml=html.includes('<template id="public-slides-7">')?publicIndex(repo,id,revision,html):html.replace('<meta charset="utf-8">','<head><meta charset="utf-8"><meta name="ultra-revision" content="'+revision+'">').replace("</style><body>","</style></head><body>");
  const result=await client.publish(repo,id,old?.revision??null,{["d/"+id+"/index.html"]:new TextEncoder().encode(publicHtml)});
  return {url:result.url,publication:{siteId:repo.id,name:repo.name,id,revision}};
}
export function publishPanel(ui:UI,root:HTMLElement,deck:Deck,prepare:()=>Promise<string>,remember:(link:Published)=>void,access?:()=>SiteAccess|undefined) {
  const {panel,close}=ui.modal(root,"GitHub Pages에 게시");
  const local=access?.();
  ui.el(panel,"p","","공개 사이트에는 장표, 차트·표 데이터, 도식과 사용한 미디어가 포함됩니다. 숨김 개체, 원고 사본, 편집 파일은 보내지 않습니다.");
  const name=local?null:ui.input(panel,deck.publication?.name??"","기존 Slides Ultra 사이트의 저장소 이름");
  const token=local?null:ui.input(panel,"","해당 저장소 전용 GitHub 게시 토큰",undefined,"password");
  if(token){token.autocomplete="off";ui.el(panel,"small","","기존 사이트에서만 게시합니다. 토큰은 이번 게시 요청에만 사용합니다.")}
  if(local)ui.el(panel,"p","",local.repo.root);
  const status=ui.el(panel,"div","stack"),actions=ui.row(panel);
  const old=deck.publication;
  function option(overwrite:boolean){
    const action=ui.button(actions,overwrite?"기존 주소 확인":"새 주소로 게시 준비",async()=>{
      action.disabled=true;status.replaceChildren();
      try{
        const html=await prepare();
        let target=local;
        if(!target&&token&&name){
          const client=new GitHub(token.value);token.value="";
          const repo=await client.existingSite(name.value.trim());
          target={client,repo};
        }
        if(!target)throw Error("게시할 사이트를 확인하세요.");
        const site=target;
        if(overwrite&&old&&site.repo.id!==old.siteId)throw Error("이전과 다른 저장소입니다.");
        const caption=overwrite&&old?deckUrl(site.repo,old.id):site.repo.root;
        ui.el(status,"p","warn",caption+" · "+deck.slides.length+"장을 인터넷에 공개합니다.");
        const confirm=ui.button(status,overwrite?"이 주소의 공개 발표 교체":"게시 확정",async()=>{
          confirm.disabled=true;
          const result=await publishDeck(site,html,overwrite?old:undefined);
          remember(result.publication);
          status.replaceChildren();ui.el(status,"p","","GitHub 저장 완료 · 웹 반영 대기 중. 편집 파일도 다시 저장하세요.");
          const field=ui.input(status,result.url,"공개 주소");field.readOnly=true;field.select();actions.remove();
        },"primary");
        ui.button(status,"취소",close);
      }finally{action.disabled=false}
    });
  }
  if(old)option(true);option(false);
}
