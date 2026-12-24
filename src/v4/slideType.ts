import { splitKeepingLeft } from "../textBoundary";
import { makeElement } from "../v2/dom";
import { TYPOGRAPHIC_SCALES, type AchmageSettings } from "../settings";
import { typeScale } from "./typography";
import type { Group } from "../v2/source";

/** One document, one set of metrics. Skin changes are paint-only here. */
export function documentType(s: AchmageSettings, documentName: string) {
  if (s.layoutEngine !== "semantic" || s.semanticSelection !== "combined" ||
      s.typographyMode === "fixed") return;
  const scale = typeScale(s.baseFontSize, TYPOGRAPHIC_SCALES[s.typographicScale]?.ratio ?? 1.2);
  const line = 2 * Math.ceil(scale.raw(3) * 1.08 / 2);
  const meta = scale.meta(-3);
  const top = 56 + Math.max(34, Math.ceil(meta * 1.2)) + 20;
  const bottom = 1080 - 24 - Math.max(30, Math.ceil(meta * 1.2) + 10);
  const titleHeight = 5 + 7 + line + 14 + 2 + 20;
  return {scale, line, meta, top, bottom, titleHeight, documentName:documentName.trim()};
}
export type DocumentType = NonNullable<ReturnType<typeof documentType>>;

export function typeStyles(t: DocumentType) {
  const {line, meta, top, bottom, titleHeight, scale: {size, meta:small}} = t;
  return `
.sheet[data-ultra-type] {
 --asu-body:${size(0)}px;--asu-lead:${size(1)}px;--asu-sub:${size(2)}px;--asu-title:${size(3)}px;
 --asu-note:${small(-2)}px;--asu-label:${small(-1)}px;--asu-line:${line}px;
 --asu-top:${top}px;--asu-bottom:${1080-bottom}px;--asu-bar:${titleHeight}px
}
.sheet[data-ultra-type] .running {
 top:56px;left:84px;right:84px;gap:18px;justify-content:space-between;align-items:flex-start;
 font-size:${meta}px;line-height:1.2;font-weight:700;letter-spacing:.01em;
 min-height:${top-76}px;border-bottom:1px solid var(--border)
}
.sheet[data-ultra-type] .running:before{display:none}
.sheet[data-ultra-type] .running span:not(:empty){max-width:none;overflow:visible;text-overflow:clip;white-space:normal;word-break:keep-all;overflow-wrap:anywhere}
.sheet[data-ultra-type] .running span+span{margin-left:auto;text-align:right}
.sheet[data-ultra-type] .running img{height:30px;width:30px;flex:none;margin-left:0}
.sheet[data-ultra-type] .folio{bottom:24px;right:84px;line-height:1.2;letter-spacing:0;gap:14px;font-weight:760;font-size:${meta}px;padding:0;background:transparent;font-variant-numeric:tabular-nums}
.sheet[data-ultra-type] .folio:before{width:40px;height:3px}
/* Legacy full-page components can still request 960px. In the shared frame
   both insets, including the measured title and folio, own the height. */
.sheet[data-ultra-type]>.area{top:calc(var(--asu-top) + var(--asu-bar));bottom:var(--asu-bottom);height:auto!important;left:84px;width:1752px}
.sheet[data-ultra-type]>.area:has(> :is(.headline,.hero,[data-modular-display])){top:var(--asu-top)}
.sheet[data-ultra-type]>.area:has(> .headline){justify-content:flex-start;gap:26px}
.sheet[data-ultra-type]>.area>.headline+:is(.lead,p,blockquote,.v4-story,.prose,.asu-arch,.asu-cluster-wrap,.clusters,.branch-list,.tiles,.pair,table,pre,.diagram):last-child{margin-block:auto}
.sheet[data-ultra-type]>.area>.headline+:is(.v4-board,.atlas-board):last-child{flex:1 1 auto;margin-block:0;align-content:center}
.sheet[data-ultra-type]>.asu-topic{position:absolute;left:84px;right:84px;top:var(--asu-top)}
.sheet[data-ultra-type]>.asu-topic,.sheet[data-ultra-type]>.area>.headline {
 flex:none;width:auto;align-self:stretch;max-width:100%;margin:0;min-height:0;
 font-size:var(--asu-title);font-weight:840;line-height:var(--asu-line);letter-spacing:-.03em;
 padding:0 0 14px;border:0;border-bottom:2px solid var(--border);text-align:left;
 color:var(--key);word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance
}
.sheet[data-ultra-type]>.area>.headline>:is(h1,h2,h3,h4,h5,h6):not([data-font-lock],[data-size-lock],[contenteditable],[style*="font-size"]){
 margin:0;padding:0;color:inherit;font:inherit;letter-spacing:inherit;line-height:inherit;word-break:inherit;text-wrap:balance
}
.sheet[data-ultra-type]>.asu-topic:before,.sheet[data-ultra-type]>.area>.headline:before{
 content:"";display:block;height:5px;width:58px;margin:0 0 7px;border-radius:0;background:var(--accent)
}
.sheet[data-ultra-type][data-expanded]>.area>.headline{font-size:var(--asu-sub);line-height:1.23}
.sheet[data-ultra-type]>.area>.headline [data-type-line]{display:block}
.sheet[data-ultra-type]>.area[data-reading-step] {
 --reading-width:${Math.round(1752/t.scale.ratio)}px;
}
.sheet[data-ultra-type]>.area[data-reading-step] > :is(p,.lead,.asu-lead){
 width:var(--reading-width);max-width:100%;margin-inline:auto;align-self:center;
 color:var(--ink);font-size:var(--reading-size);line-height:1.38;letter-spacing:-.022em;
 text-align:left;word-break:keep-all;overflow-wrap:anywhere;text-wrap:balance
}
.sheet[data-ultra-type]>.area[data-reading-step] > :is(.lead,.asu-lead) > :is(p,.asu-editorial):not([data-font-lock],[data-size-lock],[contenteditable],[style*="font-size"]){
 font-size:var(--reading-size)!important;line-height:1.38!important;text-align:left;text-wrap:balance
}
.sheet[data-ultra-type]>.area[data-reading-step] > .headline + *{margin-top:auto}
.sheet[data-ultra-type]>.area[data-reading-step] > :last-child{margin-bottom:auto}
.sheet[data-ultra-type]>.area[data-reading-step]:not(:has(> .headline)) > :first-child{margin-top:auto}
.sheet[data-ultra-type] .area>[data-modular-display] {
 width:100%;max-width:100%;align-self:center;text-align:center;letter-spacing:-.03em;
 padding:0;margin-block:auto;border:0;word-break:keep-all;text-wrap:balance;
 font-size:var(--display-size);font-weight:var(--display-weight);line-height:var(--display-leading)
}
.sheet[data-ultra-type] .area>[data-modular-display]:before{display:none}
.sheet[data-ultra-type] .area>[data-modular-display]>:is(p,h1,h2,h3,h4,h5,h6){font:inherit;letter-spacing:inherit;word-break:inherit;text-wrap:balance;padding-block:.07em}
.sheet[data-ultra-type] .area>[data-focal=number]>p{white-space:nowrap}
.sheet[data-ultra-type] .area>.lead{font-size:var(--asu-sub);line-height:1.38;width:100%}
.sheet[data-ultra-type] .area>.lead>p,.sheet[data-ultra-type] .area>p:not([style]){word-break:keep-all;text-wrap:pretty}
.sheet[data-ultra-type] .area>.asu-lead>.asu-editorial:not([data-font-lock],[data-size-lock],[contenteditable],[style*="font-size"]){font-size:var(--asu-sub)!important;line-height:1.35!important}
.sheet[data-ultra-type] .area :is(.footnote,.source-note,.time-ref):not([data-font-lock],[data-size-lock],[contenteditable],[style*="font-size"]){font-size:var(--asu-note)}
.sheet[data-ultra-type] .area :is(.asu-callout-title,.tile-label):not([data-font-lock],[data-size-lock],[contenteditable],[style*="font-size"]){font-size:var(--asu-lead)}
.sheet[data-ultra-type] .area .v4-board.sized table{font-size:var(--asu-body)}
.sheet[data-ultra-type] .area :is(.legend-label,.axis-label):not(svg *){font-size:var(--asu-label)}
/* A skin may paint the quote but must not move its text or its icon. */
.sheet[data-ultra-type] .asu-callout{border:1px solid var(--edge);border-inline-start:.2em solid var(--cue)}
.sheet[data-ultra-type] .asu-callout.asu-continued{border-top:2px dashed var(--edge)}
.sheet[data-ultra-type] .asu-callout .asu-callout-title{padding-bottom:0;border-bottom:0;letter-spacing:inherit}
.sheet[data-ultra-type] .asu-callout .asu-callout-title:after{content:none}
.sheet[data-ultra-type] .asu-callout .asu-callout-title>svg{padding:.16em;transform:none}
.sheet[data-ultra-type]>.area>[data-section-label]{width:100%;margin-block:auto;text-align:left;border-top:5px solid var(--accent);padding-top:30px}
.sheet[data-ultra-type] [data-section-label]>:is(h1,h2,h3,h4,h5,h6){font-size:var(--section-size);line-height:1.14;letter-spacing:-.03em;text-wrap:balance;word-break:keep-all}
.sheet[data-ultra-type]>.area:has(>[data-section-label]){top:var(--asu-top)}
.sheet[data-ultra-type]>.area[data-quote-step]>:is(.lead,blockquote){margin-block:auto;align-self:center;width:${Math.round(1752/t.scale.ratio)}px}
.sheet[data-ultra-type]>.area[data-quote-step] blockquote{
 font-size:var(--quote-size);font-weight:550;line-height:1.36;word-break:keep-all;text-wrap:balance;
 text-align:start;border:0;border-inline-start:.13em solid var(--cue,var(--accent));padding:.4em .9em;border-radius:0;background:none
}
.sheet[data-ultra-type]>.area[data-quote-step] blockquote p{font-size:inherit;line-height:inherit;margin:0}
.sheet[data-ultra-type]>.area[data-quote-step] .asu-callout-title{font-size:var(--asu-label);margin-bottom:1em}
#stage.reading .sheet[data-ultra-type]>.asu-topic{position:static;width:auto;white-space:normal;font-size:1.4em;line-height:1.22}
`;
}

const clean = (s:string) => s.replace(/\s+/gu," ").trim();
const locked="[data-font-lock],[data-size-lock],[contenteditable],[style*='font-size']";

/** Navigation lives outside the source body. It cannot consume a source
 * span or become evidence. Space is reserved before the body is measured. */
export function createMast(doc:Document, t:DocumentType, groups:Group[], font:string) {
  const canvas=makeElement(doc,"canvas").getContext("2d")!;
  const full=t.documentName || clean(groups.find(g=>g.cover || /^<h1\b/.test(g.heading))?.name??"");
  function fit(text:string,size:number,weight:number,max:number,tracking:number) {
    canvas.font=weight+" "+size+"px "+font;
    canvas.letterSpacing=tracking*size+"px";
    return canvas.measureText(text).width<=max-2;
  }
  const mastFits=(value:string)=>fit(value,t.meta,700,1680,.01);
  const name=clean(full);
  const short=splitKeepingLeft(name, /\s+[|·—–]\s+|([.!?。？！])\s+/u).find(x=>x&&mastFits(x));
  const label=mastFits(name)?name:short??name;
  const double=!!label&&!mastFits(label);
  const extra=double?Math.max(0,Math.ceil(t.meta*2.4)+8-(t.top-76)):0;
  const h1=t.scale.size(3);
  const fits=(value:string)=>fit(value,h1,840,1752,-.03);
  // Reserve the same mast on every page before any width/height decisions.
  function prepare(root:HTMLElement) {
    if(!extra)return;
    root.style.setProperty("--asu-top",(t.top+extra)+"px");
    root.querySelector<HTMLElement>(".running")!.style.minHeight=t.top-76+extra+"px";
  }
  function apply(root:HTMLElement,area:HTMLElement,g:Group,hero:boolean){
    root.querySelector(":scope > .asu-topic")?.remove();
    const main=root.querySelector<HTMLElement>(".running span")!;
    const running=main.parentElement!;
    running.querySelector(".asu-section")?.remove();
    const section=g.kicker&&g.name&&g.kicker!==g.name?clean(g.kicker+" · "+g.name):g.heading?clean(g.name):"";
    const hasOwn=area.querySelector(".headline,.hero,[data-modular-display],[data-section-label]");
    // Only a previously authored heading can recur on a continuation.
    // An extract from the body is moved during composition, never copied here.
    const title=!hasOwn&&!hero&&section&&section!==label&&section!==clean(area.textContent??"")&&fits(section)?section:"";
    const duplicate=hero&&clean(area.textContent??"")===name;
    main.textContent=duplicate?"":label || (mastFits(section)?section:"");
    // Keep the full name as accessible metadata even when no two-row label fits.
    main.title=full;
    if(double&&main.getBoundingClientRect().height>t.meta*2.4+1){
      const parts=name.split(/\s+/u);
      let prefix="";
      for(const word of parts){
        const more=(prefix+" "+word).trim();
        if(!mastFits(more))break;
        prefix=more;
      }
      main.textContent=prefix||section;
    }
    if(!double&&!hero&&section&&section!==main.textContent&&section!==title&&section!==clean(area.querySelector(".headline")?.textContent??"")&&
       mastFits(main.textContent+"               "+section)){
      const right=makeElement(doc,"span");right.className="asu-section";right.textContent=section;main.after(right);
    }
    if(title) {
      const topic=makeElement(doc,"div");topic.className="asu-topic";topic.textContent=title;
      area.before(topic);
      if(topic.getBoundingClientRect().bottom+18>area.getBoundingClientRect().top)topic.remove();
    }
  }
  return {apply,prepare};
}

/** A heading is measured with the actual font, including the authored inline runs.
 * Plain text may break at phrase boundaries. Rich text keeps its own markup. */
export function prepareHeading(area:HTMLElement, t:DocumentType){
  const head=area.querySelector<HTMLElement>(".headline > :is(h1,h2,h3,h4,h5,h6)");
  if(!head || head.closest(locked) || head.querySelector(locked) ||
     head.style.fontSize)return;
  const height=head.getBoundingClientRect().height;
  if(height>2*t.line+1){
    area.parentElement!.dataset.expanded="true";
    return;
  }
  if(height<=t.line+1||head.childElementCount)return;
  const text=head.textContent??"";
  const canvas=makeElement(area.ownerDocument,"canvas").getContext("2d")!;
  const css=area.ownerDocument.defaultView!.getComputedStyle(head);
  canvas.font=css.fontWeight+" "+css.fontSize+" "+css.fontFamily;
  canvas.letterSpacing=css.letterSpacing;
  const max=head.clientWidth-1;
  let best: {cost:number;at:number}|undefined;
  for(const space of text.matchAll(/\s+/gu)){
    const at=space.index+space[0].length;
    const a=text.slice(0,at).trim(),b=text.slice(at);
    if(!a||!b||/\d$/u.test(a)&&/^(?:[%‰°]|\p{L}{1,3}\b)/u.test(b))continue;
    const w=canvas.measureText(a).width,v=canvas.measureText(b).width;
    if(Math.max(w,v)>max)continue;
    const cost=Math.abs(w-v)+(Math.min(w,v)<.32*max?max:0)+
      (/[,.?!:;，、·–—]$/u.test(a)?0:max*.20);
    if(!best||cost<best.cost)best={cost,at};
  }
  if(!best)return;
  head.replaceChildren(...[text.slice(0,best.at),text.slice(best.at)].map(x=>{
    const span=makeElement(head.ownerDocument,"span");
    span.dataset.typeLine="";span.textContent=x;return span;
  }));
  if(head.getBoundingClientRect().height>2*t.line+1)head.textContent=text;
}

/** Only promote a whole, independent opening sentence from a plain lead.
 * Inline annotations, diagrams and already composed text remain with their owner. */
export function promoteOpening(area:HTMLElement,t:DocumentType,source:string) {
  // A final heading cannot dissolve claims or questions the semantic planner
  // has already separated into independently addressable elements.
  if(area.querySelector("[data-font-lock],[data-size-lock],[contenteditable],.headline,svg,img,figure,math,blockquote,pre,table,.diagram,[data-focal],.pair,.v4-story,.asu-passages,.tiles,[data-prose-view],[data-r6-grant],[data-relation],.asu-relation,.v4-board,.asu-prose-row"))return;
  const doc=area.ownerDocument;
  const copy=new DOMParser().parseFromString(source,"text/html").body;
  const p=copy.querySelector("p");
  if(!p||p.childElementCount||p.attributes.length||copy.childElementCount!==1)return;
  const text=p.textContent??"";
  if(clean(text)!==clean(area.textContent??""))return;
  const match=/^(.+?[.!?。？！])(\s+)(\S[\s\S]*)$/u.exec(text);
  if(!match||!/[\p{L}]/u.test(match[1])||!/\s/u.test(match[1])||
     /^(?:[•·#※“‘"'「『]|\d+[.)]\s|https?:|www\.)/iu.test(match[1])||
     !/\p{L}/u.test(match[3])||/\b(?:e\.g|i\.e|Mr|Dr|Ms|etc)\.$/iu.test(match[1]))return;
  const heading=makeElement(doc,"h2");heading.textContent=match[1];
  p.textContent=match[2]+match[3];
  const test=makeElement(doc,"canvas").getContext("2d")!;
  test.font="840 "+t.scale.size(3)+"px "+doc.defaultView!.getComputedStyle(area).fontFamily;
  if(test.measureText(match[1]).width<=area.clientWidth)
    return '<div class="headline">'+heading.outerHTML+'</div><div class="lead">'+p.outerHTML+'</div>';
}

/** Spend spare room on a short passage as a group. Do not introduce a page
 * break or resize a locked run, a graphic, or a peer later in the pipeline. */
export function fitReading(area:HTMLElement,t:DocumentType,accept:()=>boolean){
  if(area.querySelector(locked+",img,svg,pre,code,math,br,.headline:only-child"))return;
  const body=Array.from(area.children).filter(x=>!x.matches(".headline"));
  if(!body.length||body.length>3||body.some(x=>!x.matches("p,.lead,.asu-lead")||
      !x.matches("p")&&!x.querySelector(":scope>p:only-child")))return;
  for(const step of [2,1]){
    area.dataset.readingStep=String(step);
    area.style.setProperty("--reading-size",t.scale.size(step)+"px");
    if(accept())return;
  }
  delete area.dataset.readingStep;
  area.style.removeProperty("--reading-size");
}

/** Keep a single attribution with its passage. A list, rich figure or previously
 * composed card cannot be flattened just because it fits inside a blockquote. */
export function fitQuotation(area:HTMLElement,t:DocumentType,accept:()=>boolean){
  const quote=area.querySelector<HTMLElement>(":scope>blockquote,:scope>.lead>blockquote:only-child");
  if(!quote||area.children.length!==(area.querySelector(":scope>.headline")?2:1)||
    quote.matches(locked)||quote.querySelector(locked+",ul,ol,table,pre,code,math,img,figure,blockquote,svg:not(.asu-callout-title>svg)")||
    !quote.querySelector(":scope>p:only-child")||!quote.textContent?.trim())return;
  const current=parseFloat(area.ownerDocument.defaultView!.getComputedStyle(quote).fontSize);
  for(const k of [4,3,2,1]){
    const size=t.scale.size(k);
    if(size<current)break;
    area.dataset.quoteStep=String(k);
    area.style.setProperty("--quote-size",size+"px");
    const r=quote.getBoundingClientRect();
    if(r.height<=area.clientHeight/t.scale.ratio&&r.width<=area.clientWidth&&accept())return;
  }
  delete area.dataset.quoteStep;
  area.style.removeProperty("--quote-size");
}
