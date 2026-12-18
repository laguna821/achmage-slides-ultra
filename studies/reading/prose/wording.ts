/**
 * Restore a complete short label at the same type size. Prefer the
 * narrowest sufficient axis (lexicographic, no new semantic evidence).
 * The whole container is measured again, including material outside
 * the table. A failed attempt restores the exact first accepted layout.
 */

export type Pressure={split:number;alone:number;over:number;lines:number;floor:number;request:number;right:number;rows:number};
const spots=".r6-run";
export function pressure(area:HTMLElement):Pressure|undefined{
 const table=area.querySelector<HTMLElement>('.r6-words');
 if(!table)return;
 const dom=area.ownerDocument,win=dom.defaultView!,r=dom.createRange(),b=area.getBoundingClientRect();
 let split=0,alone=0,lines=0,over=0,request=0,right=0,rows=0,floor=Infinity;
 for(const e of Array.from(table.querySelectorAll<HTMLElement>(spots))){
  const style=win.getComputedStyle(e),box=e.getBoundingClientRect();
  const em=parseFloat(style.fontSize);
  if(!isFinite(em)||!box.width||!box.height)return;
  floor=Math.min(floor,em);
  r.selectNodeContents(e);
  const byLine:{x:number;x1:number;y:number}[]=[];
  for(const v of Array.from(r.getClientRects())){
   if(!v.width||!v.height)continue;
   const y=(v.top+v.bottom)/2;
   const found=byLine.find(t=>Math.abs(y-t.y)<.4*em);
   if(found){found.x=Math.min(found.x,v.left);found.x1=Math.max(found.x1,v.right)}
   else byLine.push({x:v.left,x1:v.right,y});
   if(e.closest('.r6-measured .r6-quantity')&&(v.left<box.left-3||v.right>box.right+3))over++;
   if(v.left<b.left-3||v.right>b.right+3||v.top<b.top-3||v.bottom>b.bottom+3)over++;
  }
  if(!byLine.length)return;
  const last=byLine.at(-1)!;
  if(byLine.length>1&&last.x1-last.x<em*1.45)alone++;
  lines+=byLine.length;
  const record=e.closest<HTMLElement>(".r6-exchange,.r6-record,.r6-sides,.r6-quantity");
  if(!record)continue;
  rows++;
  const first=record.firstElementChild===e;
  const w=dom.createTreeWalker(e,4);
  while(w.nextNode()){
   const node=w.currentNode as Text;
   for(const m of node.data.matchAll(/\S+/gu)){
    if(m[0].length<2)continue;
    r.setStart(node,m.index!);r.setEnd(node,m.index!+m[0].length);
    const rects=Array.from(r.getClientRects()).filter(x=>x.width>.2&&x.height>1);
    if(rects.length<2||Math.max(...rects.map(q=>q.top))-Math.min(...rects.map(q=>q.top))<em*.58)continue;
    split++;
    // The sum of line fragments is used only to seed full-browser
    // trials. Font shaping and inter-word space may change at reflow.
    const need=rects.reduce((n,t)=>n+t.width,0)+em*.12;
    const debt=Math.max(0,need-box.width);
    if(first)request=Math.max(request,debt);else right=Math.max(right,debt);
   }
  }
 }
 return {split,alone,over,lines,request:Math.ceil(request),right:Math.ceil(right),floor,rows};
}
function better(a:Pressure,b:Pressure,original:Pressure){
 if(b.over&&!a.over&&a.floor>=original.floor-.1&&a.rows===original.rows)return true;
 if(a.floor<original.floor-.1||a.over||a.rows!==original.rows||a.lines>original.lines+3||a.alone>original.alone)return false;
 return a.split<b.split||a.split===b.split&&a.alone<b.alone||
  a.split===b.split&&a.alone===b.alone&&a.lines<b.lines;
}
export function arrangeWords(area:HTMLElement,html:string,probe:(html:string)=>number|undefined,fill:number,diag:any){
 if(!html.includes("r6-words"))return;
 const pre=pressure(area);
 if(!pre||!pre.rows||!pre.split&&!pre.over)return;
 const share=/--r6-l:(\d+)fr;--r6-r:\d+fr/u.exec(html);
 const rec=area.querySelector<HTMLElement>('.r6-words .r6-exchange,.r6-words .r6-record,.r6-words .r6-sides,.r6-measured .r6-quantity');
 if(!share||!rec)return;
 const w=rec.getBoundingClientRect().width,old=Number(share[1]);
 const variants=new Set<string>();
 const withWidth=(n:number,source=html)=>{
   if(n===old&&source===html||n<21||n>69)return;
   variants.add(source.replace(share[0],"--r6-l:"+n+"fr;--r6-r:"+(100-n)+"fr"));
 };
 const want=Math.ceil(100*(pre.request-pre.right)/Math.max(1,w*.88));
 const width=Math.min(68,Math.max(23,old+want));
 withWidth(width);withWidth(Math.min(69,width+(want>0?3:-3)));
 if(html.includes("r6-measured")&&html.includes('data-treatment="inline"')){
   withWidth(62);withWidth(66);
   variants.add(html.replace('data-treatment="inline"','data-treatment="full"'));
 }
 if(html.includes('"r6-ledger"')){
   const wide=html.replace(/--r6-pre:\d+fr;--r6-post:\d+fr/u,"--r6-pre:41fr;--r6-post:59fr");
   withWidth(Math.max(27,Math.min(width,43)),wide);
   withWidth(Math.max(27,Math.min(width+3,47)),wide);
   withWidth(Math.max(27,Math.min(width,39)),html.replace('class="asu-relation','data-r6-wrapping="wide" class="asu-relation'));
 }
 let candidate=html,best=pre,cost=fill,steps=0;
 for(const v of variants){
  steps++;
  const trial=probe(v);
  if(trial===undefined||!isFinite(trial))continue;
  const now=pressure(area);
  if(!now||!better(now,best,pre))continue;
  best=now;candidate=v;cost=trial;
  if(!now.split&&!now.alone&&now.lines<=pre.lines+1)break;
 }
 if(best.split===pre.split&&best.alone===pre.alone&&best.over===pre.over){candidate=html;best=pre;cost=fill}
 const last=probe(candidate);
 if(best.over||last===undefined||!Number.isFinite(last))return {failed:true as const};
 if(diag)diag.words={pre,best,steps,changed:html!==candidate};
 return {failed:false as const,html:candidate,fill:last};
}
