// Local sealed evaluation. No source names, text or exception messages in reports.
// The only readable source material on disk is the explicitly private screenshot set.
import {createHash,createHmac,randomBytes} from "node:crypto";
import {existsSync,readFileSync,writeFileSync,mkdirSync,realpathSync,readdirSync,
  appendFileSync,openSync,closeSync,unlinkSync,lstatSync} from "node:fs";
import {join,resolve,relative,dirname,isAbsolute,basename} from "node:path";
import {fileURLToPath} from "node:url";
import MarkdownIt from "markdown-it";
import {localLibrary} from "./private-sampling.mjs";
import {harness,sceneNames,fixture} from "./acceptance-v5-view.mjs";

const sha=b=>createHash("sha256").update(b).digest("hex");
const ensure=ok=>{if(!ok)throw Error("sealed");};
const encode=o=>JSON.stringify(o,null,2)+"\n";
const write=(path,o)=>writeFileSync(path,encode(o),{flag:"wx",mode:0o600});
const selfCheck=process.argv[2]==="--self-check";
const regression=process.argv[2]==="--regression";
const prepare=process.argv[2]==="--prepare-drop",fromDrop=process.argv[2]==="--from-drop";
const root=fileURLToPath(new URL("../",import.meta.url));
const inside=(parent,path)=>{
  const rel=relative(parent,path);return rel===""||(!rel.startsWith("..")&&!isAbsolute(rel));
};
function destination(){
  const {ASU_LOCAL_ONLY:only,ASU_LOCAL_VAULT:vault,ASU_TYPE_OUT:requested}=process.env;
  ensure(only==="1"&&requested&&isAbsolute(requested)&&(selfCheck||prepare||fromDrop||vault&&isAbsolute(vault)));
  ensure(![requested,vault].some(p=>/^[\\\/]{2}/u.test(p)));
  const parent=realpathSync(dirname(requested)),out=join(parent,basename(requested));
  ensure(!inside(realpathSync(root),out)&&(!vault||!inside(resolve(vault),out)));
  ensure(!/(^|[\\/])(Dropbox|OneDrive[^\\/]*|Google Drive|iCloud Drive)([\\/]|$)/iu.test(out));
  if(fromDrop){
    ensure(!vault&&!lstatSync(out).isSymbolicLink()&&readdirSync(out).sort().join("|")==="INBOX|freeze.json");
    ensure(lstatSync(join(out,"INBOX")).isDirectory()&&lstatSync(join(out,"freeze.json")).isFile());
  }else if(existsSync(out))ensure(!lstatSync(out).isSymbolicLink()&&readdirSync(out).length===0);
  else mkdirSync(out,{mode:0o700});
  ensure(realpathSync(out)===out);
  return out;
}
// Fallback for a genuinely exhausted vault. The engine owner prepares a new
// destination. A separate author writes only 0001.md ... N.md. The typesetter
// validates the original renderer before opening any markdown, then takes the
// complete set once. No directory selection, filenames, or text in stdout.
function independent(out,proof){
  const frozen=JSON.parse(readFileSync(join(out,"freeze.json"),"utf8"));
  ensure(frozen.mode==="independent"&&Number.isSafeInteger(frozen.count)&&frozen.count>0);
  for(const key of ["scripts","renderer","themes","browser","product"])
    ensure(JSON.stringify(frozen[key])===JSON.stringify(proof[key]));
  const folder=join(out,"INBOX"),names=readdirSync(folder).sort();
  ensure(names.length===frozen.count&&names.every((s,i)=>s===String(i+1).padStart(4,"0")+".md"));
  write(join(out,"opened.json"),{at:new Date().toISOString(),frozen:sha(encode(frozen))});
  const docs=names.map(file=>{
    const target=join(folder,file),info=lstatSync(target);
    ensure(info.isFile()&&info.nlink===1&&realpathSync(target)===target);
    const md=readFileSync(target,"utf8");
    ensure(md.trim());
    return {md,file,assets:[]};
  });
  const keys=docs.map(d=>sha(d.md.normalize("NFC").replace(/\s+/gu," ")));
  ensure(new Set(keys).size===keys.length);
  const ledger=join(dirname(out),".unseen-typography.jsonl"),lock=ledger+".lock",fd=openSync(lock,"wx",0o600);
  try{
    ensure(!existsSync(ledger)||lstatSync(ledger).isFile());
    const previous=new Set(existsSync(ledger)?readFileSync(ledger,"utf8").split("\n").filter(Boolean).flatMap(x=>JSON.parse(x).keys):[]);
    ensure(keys.every(k=>!previous.has(k)));
    const reg={mode:"independent",count:docs.length,keys};
    appendFileSync(ledger,JSON.stringify({draw:sha(encode(reg)),keys})+"\n",{mode:0o600});
    write(join(out,"selection.json"),reg);
  }finally{closeSync(fd);unlinkSync(lock);}
  return {selected:{blind:docs},input:x=>x};
}
// A reviewed run can only be reused as a regression. Do not redraw a missing
// or changed source. The original ordinal and all previous failures survive.
function regressionSample(out,name){
  ensure(/^[a-zA-Z0-9_-]+$/u.test(name));
  const folder=join(dirname(out),name);
  ensure(realpathSync(folder)===folder);
  const summary=JSON.parse(readFileSync(join(folder,"summary.json"),"utf8"));
  const bytes=readFileSync(join(folder,"selection.json"));
  ensure(summary.mode==="vault"&&summary.complete===summary.documents&&summary.selectionHash===sha(bytes));
  const {draw}=JSON.parse(bytes.toString("utf8"));
  ensure(draw.length===summary.documents);
  write(join(out,"selection.json"),{mode:"regression",previous:summary.selectionHash,count:draw.length});
  const matched=new Map();
  const lib=localLibrary({reserveSurplus(rows){
    for(const w of draw){
      const row=rows.find(d=>d.id===w.id&&d.raw===w.raw);
      if(row)matched.set(w,row);
    }
    return [...matched.values()];
  }});
  // Keep the affected page and its neighbours in the regression gallery even
  // when the overflow disappears. Do not select a "better looking" page.
  const before=draw.map((w,i)=>{
    const f=join(folder,"observations-"+String(i+1).padStart(3,"0")+".json");
    const record=JSON.parse(readFileSync(f,"utf8"));
    return [...new Set(record.themes.flatMap(t=>(t.pages??[]).filter(r=>r.overflow||r.clipped)
      .flatMap(r=>[r.i-1,r.i,r.i+1])))];
  });
  return {selected:{blind:draw},input:w=>matched.has(w)?lib.input(matched.get(w)):undefined,
    revisit:i=>before[i]};
}
function reserve(out,seed){
  const parent=dirname(out),ledger=join(parent,".unseen-typography.jsonl");
  const lock=ledger+".lock",fd=openSync(lock,"wx",0o600);
  try{
    ensure(!existsSync(ledger)||lstatSync(ledger).isFile());
    const history=existsSync(ledger)?readFileSync(ledger,"utf8"):"";
    const spent=new Set();
    for(const s of history.split("\n").filter(Boolean)){
      const entry=JSON.parse(s);
      for(const id of entry.keys){ensure(/^[a-f0-9]{64}$/u.test(id));spent.add(id);}
    }
    return localLibrary({reserveSurplus(rows,members,known){
      const cells=new Map();let prior=0;
      for(const row of rows){
        if([...members.get(row)].some(k=>spent.has(k))){prior++;continue;}
        if(!cells.has(row.cell))cells.set(row.cell,[]);
        cells.get(row.cell).push(row);
      }
      const score=d=>createHmac("sha256",seed).update(d.cell+"\0"+d.id).digest("hex");
      const chosen=[],draw=[];
      for(const cell of [...cells.keys()].sort()){
        const pool=cells.get(cell),rank=pool.map(d=>[score(d),d]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0);
        const winner=rank[0][1];
        chosen.push(winner);
        draw.push({cell,count:pool.length,poolHash:sha(pool.map(d=>d.id).sort().join("\n")),
          id:winner.id,raw:winner.raw,rank:rank[0][0]});
      }
      const reg={known,prior,historyHash:sha(history),draw};
      // Reserve the complete draw before resolving any images or running the renderer.
      // A cancelled or failed note stays spent, as do its known near-duplicates.
      const keys=chosen.flatMap(d=>[...members.get(d)]);
      ensure(chosen.length>0);
      appendFileSync(ledger,JSON.stringify({draw:sha(encode(reg)),keys})+"\n",{mode:0o600});
      write(join(out,"selection.json"),reg);
      return chosen;
    }});
  } finally {closeSync(fd);unlinkSync(lock);}
}

const grammar=new MarkdownIt({html:false,breaks:true,typographer:false,linkify:false});
const clean=s=>s.normalize("NFC").replace(/[^\p{L}\p{N}]/gu,"");
function sourceSignals(md){
  // Independent visible text probes. Diagram source, destinations and embedded
  // media are not literal slide text. Never classify unmatched probes as lost facts.
  const body=md.replace(/^\uFEFF/u,"").replace(/\r\n?/gu,"\n")
    .replace(/^---[ \t]*\n(?=[\s\S]*?^[\w가-힣-]+\s*:)[\s\S]*?\n(?:---|\.\.\.)[ \t]*(?:\n|$)/mu,(m,i)=>i?m:"");
  const fragments=[];
  for(const t of grammar.parse(body,{})){
    if(t.type!=="inline")continue;
    const text=clean((t.children??[]).filter(z=>z.type==="text"||z.type==="code_inline")
      .map(z=>z.content).join("").replace(/!\[\[.*?\]\]/gu,"").replace(/\[\[([^\]|]*)\|([^\]]*)\]\]/gu,"$2"));
    if(text)fragments.push(text);
  }
  return fragments;
}
function bounded(p,ms) {
  let timer;
  return Promise.race([p,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error("timeout")),ms);})])
    .finally(()=>clearTimeout(timer));
}

async function observe({input,expected,theme,diagnose}){
  const {file:path,md,assets}=input;
  const name=path.split("/").at(-1),basename=name.slice(0,-3);
  const file={name,basename,path,extension:"md",stat:{size:md.length,mtime:1}};
  const binary=new Map(assets.map(a=>[a.path,Uint8Array.from(atob(a.base64),ch=>ch.charCodeAt(0))]));
  const files=[file,...assets.map(a=>({name:a.name,path:a.path,extension:a.name.split(".").at(-1),
    stat:{size:binary.get(a.path).length,mtime:1}}))];
  const byPath=p=>{
    const matched=files.find(f=>f.path===p);
    if(matched)return matched;
    const names=files.filter(f=>f.name===p);
    return names.length===1?names[0]:null;
  };
  const vault={getName:()=>"sealed",getFileByPath:byPath,getAbstractFileByPath:byPath,
    read:async f=>{if(f!==file)throw Error();return md;},readBinary:async f=>binary.get(f.path).buffer};
  const options={sourcePath:path,title:basename,titleOrigin:"file",editable:true,livePreview:true};
  const settings={...defaults,layoutEngine:"semantic",semanticSelection:"combined",defaultTheme:theme,
    typographyMode:"auto",cacheLayouts:false,externalImages:false,presentationExternalImages:false,motion:"reduce"};
  const deck=await compose(md,vault,settings,{},options);
  const {pages,css}=deck.preview;
  const hash=async s=>Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",
    new TextEncoder().encode(s))),v=>v.toString(16).padStart(2,"0")).join("");
  const frame=document.createElement("iframe");frame.id="sealed";
  frame.style.cssText="position:absolute;left:0;top:0;width:1920px;height:1080px;border:0";
  document.body.replaceChildren(frame);
  const doc=frame.contentDocument,win=doc.defaultView;
  doc.documentElement.lang="ko";doc.body.style.margin="0";
  const style=doc.createElement("style");style.textContent=css;doc.head.append(style);
  const mount=async i=>{
    const node=new DOMParser().parseFromString(pages[i].html,"text/html").querySelector(".sheet");
    const sheet=doc.importNode(node,true);
    doc.body.replaceChildren(sheet);sheet.getBoundingClientRect();
    for(const img of sheet.querySelectorAll("img"))img.loading="eager";
    await Promise.allSettled([...sheet.querySelectorAll("img")].map(img=>img.decode()));
    await doc.fonts.ready;
    return sheet;
  };
  window.mountPrivate=mount;
  const result=[],all=[];
  const normalized=s=>s.normalize("NFC").replace(/[^\p{L}\p{N}]/gu,"");
  for(let i=0;i<pages.length;i++){
    try{
      const sheet=await mount(i),base=sheet.getBoundingClientRect();
      const rect=r=>[r.left-base.left,r.top-base.top,r.width,r.height].map(v=>Math.round(v*10)/10);
      const area=sheet.querySelector(".area"),topic=sheet.querySelector(".asu-topic,.headline");
      const top=sheet.querySelector(".running"),folio=sheet.querySelector(".folio");
      const runs=[],words=[],fonts=new Set(),titles=[],foot=[],mast=[];
      let overflow=0,clipped=0;
      const walker=doc.createTreeWalker(sheet,NodeFilter.SHOW_TEXT),range=doc.createRange();
      while(walker.nextNode()){
        const n=walker.currentNode,e=n.parentElement;
        if(!n.textContent.trim()||e.closest("script,style,defs,title,desc,metadata")||
          !e.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue;
        range.selectNodeContents(n);
        const boxes=Array.from(range.getClientRects()).filter(x=>x.width&&x.height).map(rect);
        if(!boxes.length)continue;
        const s=win.getComputedStyle(e),px=parseFloat(s.fontSize);
        const role=topic?.contains(e)?1:top?.contains(e)?2:folio?.contains(e)?3:0;
        const t=n.textContent.trim();
        runs.push([role,t,s.fontFamily,px,s.fontWeight,s.lineHeight,s.letterSpacing,boxes]);
        if(role===1)titles.push(px);else if(role===2)mast.push(px);else if(role===3)foot.push(px);
        else if(area.contains(e))fonts.add(px);
        if(role===1||area.contains(e)&&!role)words.push(t);
        if(boxes.some(([x,y,w,h])=>x< -1||x+w>1921||y< -1||y+h>1081))overflow++;
        if(s.overflow==="hidden"&&(e.scrollWidth>e.clientWidth+1||e.scrollHeight>e.clientHeight+1))clipped++;
      }
      const graphics=Array.from(area.querySelectorAll("img,svg,svg :is(rect,line,path,circle,polyline,polygon),video,canvas,table,td,th,figure"))
        .filter(el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})).map(el=>[el.localName,rect(el.getBoundingClientRect())]);
      const images=Array.from(area.querySelectorAll("img"));
      const missing=images.filter(el=>!el.complete||!el.naturalWidth||!el.getBoundingClientRect().width).length+
        area.querySelectorAll(".missing,.media-missing,.asu-missing").length;
      const text=normalized(words.join(""));
      all.push(text);
      const metric=(el,sizes)=>el&&sizes.length?{px:[...new Set(sizes)],box:rect(el.getBoundingClientRect())}:null;
      const ordinary=!sheet.matches(".cover,.divider")&&!sheet.querySelector("[data-focal],.hero");
      const [source,glyphs,shapes]=await Promise.all([hash(text),hash(JSON.stringify(runs)),hash(JSON.stringify(graphics))]);
      const layout=diagnose?[...area.querySelectorAll("*")].map(el=>{
        const props=win.getComputedStyle(el);
        return [el.localName,String(el.getAttribute("class")??""),rect(el.getBoundingClientRect()),props.padding,props.borderWidth,props.gap,props.fontSize];
      }):undefined;
      result.push({i,layout,source,glyphs,shapes,box:rect(area.getBoundingClientRect()),title:metric(topic,titles),
        header:metric(top,mast),folio:metric(folio,foot),ordinary,missingTitle:ordinary&&!titles.length,
        visible:text.length,fonts:[...fonts],images:images.length,missing,overflow,clipped,graphics:graphics.length});
    } catch { result.push({i,error:"observe"}); }
  }
  const joined=all.join("");
  // A bag of non-overlapping literal fragments is only a coverage signal.
  // Rendering a table as a chart or editing a markdown label can change it.
  let matched=0,probes=0;
  const counts=new Map(),lengths=new Set();
  for(const phrase of expected)for(let i=0;i<phrase.length;i+=12){
    const word=phrase.slice(i,i+12);
    if(word.length<4&&i)continue;
    counts.set(word,(counts.get(word)??0)+1);lengths.add(word.length);probes++;
  }
  for(const n of lengths)for(let i=0;i+n<=joined.length;i++){
    const key=joined.slice(i,i+n),k=counts.get(key);
    if(k){counts.set(key,k-1);matched++;}
  }
  return {pages:result,signals:{matched,probes,localAssets:assets.length},css:await hash(css)};
}

// Keep private notes in their original vault. A withheld page still participates
// in the measurement and is never replaced by a different page or source.
function protectPreview(input){
 if(!input)return true;
 const s=(input.file+"\n"+input.md).normalize("NFKC");
 return /(?:client[\s_-]*secret|secret[\s_-]*(key|token)|api[\s_-]*(?:key|token|키)|(?:비밀|인증|접속)\s*키|서비스\s*키|비밀번호|password\s*[=:]|access[\s_-]*token|authorization\s*:\s*(?:Basic|Bearer)|-----BEGIN[\w ]*PRIVATE KEY|(?:^|\s)(?:sk-|ghp_|gho_|xox[bpa]-|AKIA|AIza)[\w-]{12,}|[a-zA-Z0-9._%+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:^|\D)01[016789]-?\d{3,4}-?\d{4}(?!\d)|\b\d{6}-[1-4]\d{6}\b|학생\s*(?:이력|식별|개인|기록)|student[_ -]*(?:id|index)|(?:20\d{2})\d{4,6}(?!\d)|\b(?:학번|수험번호)\b|대외비|기밀문서|CONFIDENTIAL)/imu.test(s) ||
 /(?:^|[`\s"'])(?=[\w-]{25,}(?:$|[`\s"']))(?=[\w-]*[A-Za-z])(?=[\w-]*[0-9])[\w-]{25,}/mu.test(s);
}

async function previews(page,rows,docNumber,shots,revisit=[]){
  const first=Math.max(0,rows.findIndex(r=>r.ordinary)),chosen=new Set(rows.slice(first,first+2));
  const score=r=>Number(r.missingTitle)*1000+(r.overflow??0)+(r.clipped??0)+(r.missing??0);
  const worst=[...rows].filter(r=>!r.error&&score(r)>0).sort((a,b)=>score(b)-score(a)||a.i-b.i)[0];
  if(worst)chosen.add(worst);
  for(const i of revisit)if(rows[i])chosen.add(rows[i]);
  const frame=page.frameLocator("#sealed");
  await page.evaluate(()=>{const el=document.getElementById("sealed");
    el.style.transformOrigin="0 0";el.style.transform="scale(.5)";});
  for(const row of chosen){
    if(row.error)continue;
    try{
      await page.evaluate(async i=>{await window.mountPrivate(i);},row.i);
      await frame.locator(".sheet").waitFor({state:"visible",timeout:5000});
      const name="D"+String(docNumber).padStart(3,"0")+"-P"+String(row.i+1).padStart(4,"0");
      const bytes=await page.screenshot({type:"jpeg",quality:84,
        clip:{x:0,y:0,width:960,height:540},timeout:12000});
      shots.push({name,bytes});
    }catch{row.previewError=true;}
  }
}
async function contacts(browser,dir,shots){
  const page=await browser.newPage({serviceWorkers:"block"});
  try{
    await page.context().setOffline(true);
    await page.route("**/*",r=>r.abort());
    for(let i=0;i<shots.length;i+=8){
      const slides=shots.slice(i,i+8).map(({name,bytes})=>({name,src:bytes.toString("base64")}));
      const result=await page.evaluate(async slides=>{
        const canvas=document.createElement("canvas");
        canvas.width=1632;canvas.height=504*Math.ceil(slides.length/2);
        const ctx=canvas.getContext("2d");
        ctx.fillStyle="#16222b";ctx.fillRect(0,0,canvas.width,canvas.height);
        ctx.fillStyle="#d0deeb";ctx.font="bold 22px sans-serif";
        for(const [i,s] of slides.entries()){
          const img=new Image();img.src="data:image/jpeg;base64,"+s.src;await img.decode();
          const x=i%2*816+8,y=Math.floor(i/2)*504;
          ctx.fillText(s.name,x,y+29);ctx.drawImage(img,x,y+40,800,450);
        }
        return canvas.toDataURL("image/jpeg",.88).split(",")[1];
      },slides);
      writeFileSync(join(dir,"index-"+String(1+i/8).padStart(2,"0")+".jpg"),Buffer.from(result,"base64"),{flag:"wx",mode:0o600});
    }
  } finally {await page.close();}
}

function compare(reference,rows){
  if(!reference)return {unavailable:true};
  const mismatches={};
  for(const k of ["source","glyphs","shapes","box","title","header","folio"]){
    const ids=[];
    for(let i=0;i<Math.max(reference.length,rows.length);i++){
      if(!reference[i]||!rows[i]||reference[i].error||rows[i].error||
        JSON.stringify(reference[i][k])!==JSON.stringify(rows[i][k]))ids.push(i+1);
    }
    mismatches[k]=ids;
  }
  return mismatches;
}
async function run(){
  ensure(process.argv.length===2||process.argv.length===3&&(selfCheck||fromDrop)||process.argv.length===4&&(prepare||regression));
  const out=destination();
  const privateDir=join(out,"PRIVATE");
  const stable=()=>Object.fromEntries(["typography-unseen.mjs","acceptance-v5-view.mjs","private-sampling.mjs"]
    .map(f=>[f,sha(readFileSync(join(root,"scripts",f)))]));
  const scripts=stable();
  const env=await harness(root,{sealed:true});
  let page=env.page;
  const summary={documents:0,complete:0,attempts:0,renderErrors:0,pageErrors:0,pages:0,
    missingTitles:0,missingMedia:0,overflows:0,themeDifferences:0,uncompared:0,probes:0,unmatched:0,previewErrors:0};
  try{
    ensure(JSON.stringify(stable())===JSON.stringify(scripts));
    const proof={scripts,selfCheck,renderer:env.proof,browser:env.browser.version(),themes:sceneNames,
      policy:"one per surplus structure and length cell, prior families excluded, no replacements",frozenAt:new Date().toISOString()};
    proof.product=sha(readFileSync(join(root,"main.js")));
    if(prepare){
      const count=Number(process.argv[3]);
      ensure(!process.env.ASU_LOCAL_VAULT&&Number.isSafeInteger(count)&&count>0&&count<=9999);
      write(join(out,"freeze.json"),{...proof,mode:"independent",count,policy:"complete numbered handoff, no replacements"});
      mkdirSync(join(out,"INBOX"),{mode:0o700});
      console.log("prepared",count);
      return;
    }
    if(regression)proof.policy="regression only, original order and exact hash, no substitutions";
    if(!fromDrop)write(join(out,"freeze.json"),proof);
    let sample;
    if(regression){
      sample=regressionSample(out,process.argv[3]);
    }else if(fromDrop){
      sample=independent(out,proof);
    }else if(selfCheck){
      // Public fixture only. This branch does not inventory, open or reserve a note.
      const input={md:fixture,file:"acceptance-v5-view.md",assets:[]};
      sample={selected:{blind:[{public:true}]},input:()=>input};
      write(join(out,"selection.json"),{selfCheck:true,fixtureHash:sha(fixture)});
    }else{
      const seed=randomBytes(32);
      write(join(out,"draw.json"),{seed:seed.toString("hex"),freezeHash:sha(encode(proof)),drawnAt:new Date().toISOString()});
      sample=reserve(out,seed);
    }
    const selected=sample.selected.blind,shots=[];
    summary.documents=selected.length;
    summary.protectedDocuments=0;
    console.log("selected",summary.documents);
    for(const [index,rec] of selected.entries()){
      const id=index+1,input=sample.input(rec),record={ordinal:id,themes:[]};
      record.protectedPreview=protectPreview(input);
      if(record.protectedPreview)summary.protectedDocuments++;
      let expected,reference;
      if(input)try{expected=sourceSignals(input.md);}catch{record.probeError=true;}
      for(const theme of sceneNames){
        summary.attempts++;
        let result;
        try{
          if(!input)throw Error("snapshot");
          if(!page||page.isClosed())page=await bounded(env.fresh(),45000);
          await page.setViewportSize({width:1920,height:1080});
          const start=env.requests.length,prior=env.errors.length;
          result=await bounded(page.evaluate(observe,{input,expected:expected??[],theme,diagnose:selfCheck}),180000);
          result.blocked=env.requests.length-start;result.browserErrors=env.errors.length-prior;
          if(theme===sceneNames[0]){
            reference=result.pages;
            try{if(!record.protectedPreview)await bounded(previews(page,reference,id,shots,sample.revisit?.(index)),60000);}
            catch{result.previewError=true;}
          }else{
            result.comparison=compare(reference,result.pages);
            if(result.comparison.unavailable)summary.uncompared++;
            else if(Object.values(result.comparison).some(v=>v.length))summary.themeDifferences++;
          }
          for(const r of result.pages){
            summary.pages++;
            if(r.error)summary.pageErrors++;
            else{
              summary.missingTitles+=Number(r.missingTitle);
              summary.missingMedia+=r.missing;
              summary.overflows+=r.overflow+r.clipped;
              if(r.previewError)summary.previewErrors++;
            }
          }
          if(result.previewError)summary.previewErrors++;
          summary.probes+=result.signals.probes;
          summary.unmatched+=result.signals.probes-result.signals.matched;
        }catch{
          result={error:input?"render-or-timeout":"snapshot"};summary.renderErrors++;
          if(page)await bounded(page.close(),6000).catch(()=>{});
          page=null;
        }
        record.themes.push({theme,...result});
      }
      if(page)await bounded(page.close(),6000).catch(()=>{});
      page=null;
      write(join(out,"observations-"+String(id).padStart(3,"0")+".json"),record);
      summary.complete++;
      console.log("complete",summary.complete,"of",summary.documents,"attempts",summary.attempts,"errors",summary.renderErrors);
    }
    ensure(summary.complete===summary.documents&&summary.attempts===summary.documents*sceneNames.length);
    mkdirSync(privateDir,{mode:0o700});
    for(const {name,bytes} of shots)writeFileSync(join(privateDir,name+".jpg"),bytes,{flag:"wx",mode:0o600});
    try{await bounded(contacts(env.browser,privateDir,shots),120000);}catch{summary.previewErrors++;}
    summary.shots=shots.length;
    summary.selfCheck=selfCheck;
    summary.mode=regression?'regression':fromDrop?'independent':selfCheck?'public':'vault';
    if(selfCheck&&!shots.length)summary.previewErrors++;
    summary.requests=env.requests.length;summary.browserErrors=env.errors.length;
    summary.selectionHash=sha(readFileSync(join(out,"selection.json")));
    summary.scriptsUnchanged=JSON.stringify(stable())===JSON.stringify(scripts)&&sha(readFileSync(join(root,'main.js')))===proof.product;
    summary.completeAt=new Date().toISOString();
    write(join(out,"summary.json"),summary);
    console.log("finished",summary.documents,"documents",summary.attempts,"attempts",summary.pages,"pages",summary.renderErrors,"render errors");
    if(summary.renderErrors||summary.pageErrors||summary.themeDifferences||summary.previewErrors||summary.overflows||
      !summary.scriptsUnchanged||summary.requests||summary.browserErrors)process.exitCode=1;
  } finally {await bounded(env.browser.close(),15000).catch(()=>{});}
}
process.on("uncaughtException",()=>{console.error("Sealed run interrupted");process.exit(2);});
process.on("unhandledRejection",()=>{console.error("Sealed run interrupted");process.exit(2);});
run().catch(()=>{console.error("Sealed run incomplete");process.exit(2);});
