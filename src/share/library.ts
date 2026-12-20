import { freshId } from "./document";
import { deckUrl, type GitHub, type Publication, type Repo } from "./github";
import { webFiles } from "./web";

export interface Item {
  path?:string;
  id:string;
  title:string;
  revision?:string|null;
  status:"reserved"|"unknown"|"pending"|"live"|"stopped";
  updated?:string;
  assets?:string[];
}
export interface Library {active?:number; sites:Record<string,{repo:Repo;items:Item[]}>}

export function site(library:Library) {
  return library.active===undefined ? undefined : library.sites[library.active];
}

export function register(library:Library,repo:Repo) {
  library.sites[repo.id]={repo,items:library.sites[repo.id]?.items??[]};
  library.active=repo.id;
}

export function moveNote(library:Library,oldPath:string,newPath?:string) {
  let changed=false;
  for(const {items} of Object.values(library.sites)) {
    for(const item of items) {
      if(!item.path || (item.path!==oldPath && !item.path.startsWith(oldPath+"/"))) continue;
      const path=newPath ? newPath+item.path.slice(oldPath.length) : undefined;
      // On delete or ambiguous moves, preserve only the old publication.
      item.path=items.some(other=>other!==item && other.path===path) ? undefined : path;
      changed=true;
    }
  }
  return changed;
}

export function identify(items:Item[],path:string,title:string):Item {
  return items.find(r=>r.path===path)??{id:freshId(),path,title,status:"reserved"};
}

export function assetPaths(html:string,repo:Repo):string[] {
  const urls=Array.from(html.matchAll(/(?:href|src|content)="([^"]+)"/g),m=>m[1]);
  return [...new Set(urls.filter(v=>v.startsWith(repo.root)).map(v=>v.slice(repo.root.length))
    .filter(v=>/^assets\/(?:player\/v6-[a-z0-9]+\.(?:js|css)|brand\/titanium-gold\.png)$/.test(v)))];
}

export type Save=()=>Promise<void>;
const busy=new WeakSet<Item>();
async function writing<T>(item:Item,run:()=>Promise<T>) {
  if(busy.has(item))throw Error("이 발표는 이미 처리 중입니다.");
  busy.add(item);
  try{return await run();}finally{busy.delete(item);}
}

// Persist the intent before the first write. An interrupted first publish
// retains the URL and must be observed before a retry.
export async function publishNote(library: Library, client: GitHub, item:Item, title:string, html:string,
    save:Save,stillCurrent:()=>Promise<boolean>) {
  const {repo,items}=site(library)!;
  return writing(item,async()=>{
    if(!item.path || items.some(row=>row.path===item.path && row!==item))
      throw Error("원고의 공유 연결을 확인하세요.");
    const previous=await client.read(repo,item.id);
    if(previous&&!items.includes(item))throw Error("기존 공유 주소입니다. 다시 확인해 주세요.");
    const prepared=await webFiles(repo,item.id,title,html);
    if(!await stillCurrent() || library.active!==repo.id || !item.path || items.some(row=>row.path===item.path && row!==item))
      throw Error("원고나 공유 설정이 바뀌었습니다. 다시 공유하세요.");
    if(!items.includes(item))items.push(item);
    item.status="unknown";
    await save();
    const publication=await client.publish(repo,item.id,previous?.revision??null,prepared.files);
    item.title=title;
    item.assets=Object.keys(prepared.files).filter(p=>p.startsWith("assets/"));
    await committed(item,publication,save);
    return publication;
  });
}

async function committed(item:Item,publication:Publication,save:Save) {
  item.revision=publication.revision;
  item.status="pending";
  item.updated=new Date().toISOString();
  await save();
}

// Do not fetch deck content from the vault in any management operation.
export async function changePublication(repo:Repo,item:Item,client:GitHub,op:"restore"|"stop",save:Save) {
  return writing(item,async()=>{
    const current=await client.read(repo,item.id);
    item.status="unknown";
    await save();
    if(op==="stop"&&!current) {
      await committed(item,{revision:null,url:deckUrl(repo,item.id),commit:""},save);
      return;
    }
    const result=op==="restore" ? await client.restore(repo,item.id,current?.revision??null)
      : await client.stop(repo,item.id,current!.revision);
    item.assets=undefined;
    await committed(item,result,save);
  });
}

export async function refreshStatus(repo:Repo,item:Item,client:GitHub,save:Save,observe=true) {
  return writing(item,async()=>{
    if(observe) {
      const current=await client.read(repo,item.id);
      const changed=current?.revision!==item.revision;
      item.revision=current?.revision??null;
      if(current){
        const parsed=new DOMParser().parseFromString(current.html,"text/html");
        item.title=parsed.title;
        const date=parsed.querySelector<HTMLMetaElement>('meta[name="ultra-published"]')?.content;
        if(changed&&date&&Number.isFinite(Date.parse(date)))item.updated=date;
        item.assets=assetPaths(current.html,repo);
      }
    }
    if(item.revision===undefined)return false;
    const complete=await client.live(repo,item.id,item.revision,item.revision===null?[]:item.assets);
    item.status=complete?(item.revision===null?"stopped":"live"):"pending";
    await save();
    return complete;
  });
}
