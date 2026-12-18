/**
 * Verify the actual nested reading order without normalising away text,
 * trusting a role label as evidence, or exempting a part from the font floor.
 */
export type Rect={left:number;top:number;right:number;bottom:number};
const union=(a:Rect,b:Rect)=>({left:Math.min(a.left,b.left),top:Math.min(a.top,b.top),
 right:Math.max(a.right,b.right),bottom:Math.max(a.bottom,b.bottom)});
const positioned=(a:Rect)=>[a.left,a.right,a.top,a.bottom].every(Number.isFinite)&&a.right>a.left&&a.bottom>a.top;
// A containing box is a proof of order only when its *actual children*
// admit the same row/column grammar in DOM order. Never sort by x or y.
export function layoutTree(root:Element,ink:Map<Element,Rect>):Rect|undefined{
 const direct=ink.get(root);
 if(direct)return positioned(direct)?direct:undefined;
 const groups:Rect[]=[];
 for(const child of Array.from(root.children)){
   if(!ink.has(child)&&!child.querySelector("[data-prose-part]"))continue;
   const b=layoutTree(child,ink);
   if(!b)return;
   groups.push(b);
 }
 if(!groups.length)return;
 let tall=true,across=true;
 for(let i=1;i<groups.length;i++){
  const a=groups[i-1],b=groups[i];
  if(b.top<a.bottom-2)tall=false;
  if(b.left<a.right+6||Math.max(a.top,b.top)>=Math.min(a.bottom,b.bottom))across=false;
 }
 if(!tall&&!across)return;
 return groups.reduce(union);
}
export function groupedInk(area:HTMLElement,parts:HTMLElement[]){
 const scope=area.querySelector<HTMLElement>(".asu-prose-view.r6");
 if(!scope||!parts.length||!parts.every(p=>scope.contains(p)))return false;
 const r=area.ownerDocument.createRange(),win=area.ownerDocument.defaultView!;
 const bounds=area.getBoundingClientRect(),boxes=new Map<Element,Rect>();
 for(const part of parts){
  if(part.querySelector("[data-prose-part]"))return false;
  r.selectNodeContents(part);
  const a=r.getBoundingClientRect(),s=win.getComputedStyle(part);
  const em=Number.parseFloat(s.fontSize);
  if(!positioned(a)||!Number.isFinite(em)||em<24||s.visibility!=="visible"||s.display==="none")return false;
  if(part.checkVisibility&&!part.checkVisibility({opacityProperty:true,visibilityProperty:true}))return false;
  if(a.left<bounds.left-3||a.right>bounds.right+3||a.top<bounds.top-3||a.bottom>bounds.bottom+3)return false;
  if(s.color==="rgba(0, 0, 0, 0)"||s.clipPath!=="none")return false;
  boxes.set(part,a);
 }
 // The physical scope may contain independent columns, but never two
 // original ranges in one place. Recursive order also rejects row swaps.
 return !!layoutTree(scope,boxes);
}
export function independentClose(p:{raw:string;marks:{start:number;end:number}[]},s:{rule:string}){
 if(s.rule!=="terminal-whole-mark"||p.marks.length!==1)return false;
 const m=p.marks[0];
 if(p.raw.slice(0,m.start).trim()||p.raw.slice(m.end).trim())return false;
 const text=p.raw.slice(m.start+2,m.end-2).trim();
 if(/^(?:그러나|그래서|그러면|그렇지만|다만|하지만|또한|이것|그것|이러한|그러한|따라서|이에|한편|또는|즉|그중|예컨대|반면)(?:\s|[,，])/u.test(text))return false;
 return /[.!?。？！]\s+[^\s]/u.test(text)&&/[.!?。？！]$/u.test(text);
}
