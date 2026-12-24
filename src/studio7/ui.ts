import { makeElement } from "../v2/dom";
export function ui(doc:Document,report:(msg:string)=>void){
  function el<K extends keyof HTMLElementTagNameMap>(parent:Node,tag:K,cls="",text=""){
    const e=makeElement(doc,tag);if(cls)e.className=cls;if(text)e.textContent=text;parent.appendChild(e);return e;
  }
  const row=(parent:Node)=>el(parent,"div","row");
  const fail=(error:unknown)=>report(error instanceof Error?error.message:"작업을 완료할 수 없습니다.");
  function run(fn:()=>unknown) {
    try{const result=fn();if(result instanceof Promise)void result.catch(fail)}catch(e){fail(e)}
  }
  function button(parent:Node,title:string,fn:()=>unknown,cls=""){
    const control=el(parent,"button",cls,title);control.type="button";control.onclick=()=>run(fn);return control;
  }
  function input(parent:Node,value:string,placeholder:string,fn?:(value:string)=>unknown,type="text"){
    const e=el(parent,"input");e.type=type;e.value=value;e.placeholder=placeholder;e.setAttribute("aria-label",placeholder);
    if(fn)e.onchange=()=>run(()=>fn(e.value));return e;
  }
  function number(parent:Node,name:string,value:number,min:number,max:number,fn:(n:number)=>unknown){
    const l=el(parent,"label","",name);const e=input(l,String(+value.toFixed(2)),name,v=>fn(Math.min(max,Math.max(min,Number(v)))),"number");
    e.min=String(min);e.max=String(max);e.step="any";return e;
  }
  function select(parent:Node,title:string,values:Record<string,string>,active:string,fn?:(v:string)=>unknown){
    const e=el(parent,"select");e.setAttribute("aria-label",title);e.title=title;
    for(const [key,value] of Object.entries(values)){const opt=el(e,"option","",value);opt.value=key}
    e.value=active;if(fn)e.onchange=()=>run(()=>fn(e.value));return e;
  }
  function modal(root:HTMLElement,title:string){
    root.querySelector(".toast")?.remove();
    const scrim=el(root,"div","scrim"),panel=el(scrim,"div","panel");
    panel.setAttribute("role","dialog");panel.setAttribute("aria-modal","true");panel.setAttribute("aria-label",title);
    const active=root.getRootNode() as ShadowRoot;
    const before=active.activeElement as HTMLElement|null;
    const close=()=>{scrim.remove();before?.focus()};
    const head=row(panel);el(head,"h2","",title);button(head,"닫기",close);
    scrim.onmousedown=ev=>{if(ev.target===scrim)close()};
    scrim.onkeydown=ev=>{
      if(ev.isComposing){ev.stopPropagation();return}
      if(ev.key==="Escape"){ev.stopPropagation();close()}
      if(ev.key==="Tab"){
        const list=Array.from(panel.querySelectorAll<HTMLElement>("button:not([disabled]),textarea,select,input"));
        if(ev.shiftKey&&active.activeElement===list[0]){ev.preventDefault();list.at(-1)?.focus()}
        else if(!ev.shiftKey&&active.activeElement===list.at(-1)){ev.preventDefault();list[0]?.focus()}
      }
    };
    head.querySelector("button")?.focus();
    return {panel,close,head};
  }
  function pick(accept:string,fn:(file:File)=>unknown) {
    const f=makeElement(doc,"input");f.type="file";f.accept=accept;
    f.onchange=()=>{const file=f.files?.[0];if(file)run(()=>fn(file))};f.click();
  }
  return {el,row,button,input,select,number,modal,run,pick,fail};
}
export type UI=ReturnType<typeof ui>;
