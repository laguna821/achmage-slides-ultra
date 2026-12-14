import type MarkdownIt from "markdown-it";
import type {Preset} from "../settingsDefaults";

type Token = ReturnType<MarkdownIt["parse"]>[number];
// Kind controls the icon, emphasis and contrast. The preset controls the frame.
// Never interpolate arbitrary Markdown into a selector, icon or style.
const kinds = [
  ["note",1,"M5 3h14v12l-6 6H5z M13 21v-6h6 M8 7h8 M8 11h5"],
  ["abstract summary tldr",3,"M5 4h14v16H5z M8 8h8 M8 12h8 M8 16h5"],
  ["info",3,"M12 2a10 10 0 1 0 .01 0 M12 11v6 M12 7v.5"],
  ["todo",1,"M4 4h16v16H4z M8 12l3 3 6-7"],
  ["tip hint",2,"M9 18v-2a7 7 0 1 1 6 0v2z M10 21h4 M12 18v-6l-2-2 M12 12l2-2"],
  ["important",4,"M12 2l2.8 7 7.2 3-7.2 2.8L12 22l-2.8-7.2L2 12l7.2-3z"],
  ["success check done",2,"M12 2a10 10 0 1 0 .01 0 M7 12l3 3 7-7"],
  ["question help faq",4,"M12 2a10 10 0 1 0 .01 0 M9 9a3 3 0 1 1 4 3l-1 1v1 M12 17v.5"],
  ["warning caution attention",3,"M12 3 1.5 21h21z M12 9v5 M12 17v.5"],
  ["failure fail missing",4,"M12 2a10 10 0 1 0 .01 0 M8 8l8 8 M8 16l8-8"],
  ["danger error",4,"M8 2h8l6 6v8l-6 6H8l-6-6V8z M12 7v6 M12 17v.5"],
  ["bug",4,"M7 9h10v7a5 5 0 0 1-10 0z M9 9V6a3 3 0 0 1 6 0v3 M4 7l3 4 M20 7l-3 4 M3 14h4 M17 14h4 M7 17l-3 4 M17 17l3 4"],
  ["example",1,"M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z"],
  ["quote cite",2,"M4 7h6v6l-5 5 1-5H4z M14 7h6v6l-5 5 1-5h-2z"],
] as const;

export function prepareCallouts(md:MarkdownIt,tokens:Token[]){
  const openings=new Map<number,string>();
  const heads=new WeakMap<Token,string>();
  md.renderer.rules.asu_title=(ts,i)=>heads.get(ts[i])??"";
  for(let i=0;i<tokens.length;i++){
    if(tokens[i].type!=="blockquote_open"||tokens[i+1]?.type!=="paragraph_open")continue;
    const inline=tokens[i+2], kids=inline?.children;
    if(!kids?.length||kids[0].type!=="text")continue;
    // A real image, link, code span or escaped literal is not a marker.
    const prefix=/^(?:\[!([\w-]+)\]|![[{]([\w-]+)\])[+-]?(?=[ \t\r\n]|$)[ \t]*/u.exec(inline.content);
    if(!prefix||!kids[0].content.startsWith(prefix[0]))continue;
    const type=(prefix[1]||prefix[2]).toLowerCase();
    const [names,series,path]=kinds.find(k=>k[0].split(" ").includes(type))??kinds[0];
    const role=names.split(" ")[0];
    const marker=kids[0],end=kids.findIndex(t=>t.type==="hardbreak"||t.type==="softbreak");
    const title=kids.slice(0,end<0?kids.length:end);
    if(title.reduce((n,t)=>n+t.nesting,0))continue; // mixed multi-line inline range
    marker.content=marker.content.slice(prefix[0].length);
    const titleHTML=md.renderer.renderInline(title,md.options,{}).trim();
    const label=type[0].toUpperCase()+type.slice(1);
    const svg='<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.95" stroke-linecap="round" stroke-linejoin="round"><path d="'+path+'"/></svg>';
    heads.set(marker,'<span class="asu-callout-title" data-label="'+label+'">'+svg+'<span>'+(titleHTML||label)+'</span></span>');
    marker.type="asu_title";marker.content="";
    inline.children=[marker,...(end<0?[]:kids.slice(end+1))];
    const token=tokens[i];
    token.attrSet("class","asu-callout asu-"+role+" asu-tone-"+series);
    token.attrSet("data-callout",type);
    openings.set(i,md.renderer.renderToken(tokens,i,md.options).trim());
  }
  return openings;
}

const frames:Record<Preset,string>={
 signature:".sheet .asu-callout{border-radius:6px 22px 22px 6px;border-left-width:.26em}.sheet .asu-callout-title svg{background:var(--badge);border-radius:30%;padding:.16em}",
 hallym:".sheet .asu-callout{border-radius:3px;border-left:0;border-top:.18em solid var(--cue)}.sheet .asu-callout-title{letter-spacing:-.025em;padding-bottom:.3em;border-bottom:1px solid var(--edge)}",
 spectrum:".sheet .asu-callout{border-radius:1.2em .32em 1.2em .32em;border-left:0;background:linear-gradient(108deg,var(--badge),transparent 69%),var(--panel)}.sheet .asu-callout-title svg{transform:rotate(-7deg)}",
 bloom:".sheet .asu-callout{border-radius:1.55em;border-left:0;background:radial-gradient(ellipse at 0 0,var(--badge),transparent 72%),var(--panel)}.sheet .asu-callout-title svg{border-radius:50%;background:var(--badge);padding:.16em}",
 mono:".sheet .asu-callout{border-radius:0;border:1.5px solid var(--cue);border-left:.15em solid var(--cue)}.sheet .asu-callout-title{letter-spacing:-.025em}.sheet .asu-callout-title svg{border-radius:0}",
 oxide:".sheet .asu-callout{border-radius:3px .64em 3px .64em;border-left:0;border-bottom:.15em solid var(--cue)}.sheet .asu-callout-title:after{content:'';height:2px;flex:1 0 1em;background:var(--edge)}"
};

export function calloutCss(preset:Preset){
  return `
.sheet .asu-callout{--cue:color-mix(in srgb,var(--series-1) 80%,var(--ink));--edge:color-mix(in srgb,var(--cue) 36%,var(--card));--badge:color-mix(in srgb,var(--cue) 14%,transparent);--panel:color-mix(in srgb,var(--cue) 5%,var(--card));padding:.65em .95em;border:1px solid var(--edge);border-left:.2em solid var(--cue);background:var(--panel);color:var(--ink);overflow-wrap:anywhere}
.sheet .asu-tone-2{--cue:color-mix(in srgb,var(--series-2) 80%,var(--ink))}
.sheet .asu-tone-3{--cue:color-mix(in srgb,var(--series-3) 80%,var(--ink))}
.sheet .asu-tone-4{--cue:color-mix(in srgb,var(--series-4) 80%,var(--ink))}
.sheet .asu-callout-title{display:flex;align-items:center;gap:.46em;font-size:1.12em;font-weight:780;line-height:1.24;color:var(--cue)}
.sheet .asu-callout-title>span{min-width:0}
.sheet .asu-callout .asu-callout-title :is(strong,b){color:inherit}
.sheet .asu-callout-title>svg{width:1.16em;height:1.16em;flex:none;box-sizing:content-box}
.sheet .asu-callout-title:not(:last-child),.sheet .asu-callout p:first-child:not(:last-child){margin-bottom:.3em}
.sheet .asu-callout>:is(ul,ol,blockquote)+*{margin-top:.26em}
.sheet .asu-important .asu-callout-title{font-size:1.22em;font-weight:850}
.sheet .asu-example{border-style:dashed}
.sheet .asu-quote .asu-callout-title{font-style:italic}
.sheet .asu-callout:is(.asu-danger,.asu-warning,.asu-failure) .asu-callout-title>svg{color:var(--paper);background:var(--cue);padding:.16em;border-radius:.28em}
.sheet .asu-callout.asu-continued{border-top:2px dashed var(--edge)}
.sheet .asu-callout.asu-continued>ol>li.asu-carry::marker{content:"↳  "}
`+frames[preset];
}

// Retain the source ordinals before cloning any sub-range. A Range ending
// inside a text node otherwise leaves an empty <li> at the next page start.
export function calloutBreaks(container:ParentNode,points:[Node,number][]){
  if(!container.querySelector(".asu-callout"))return;
  for(const list of Array.from(container.querySelectorAll<HTMLOListElement>(".asu-callout ol"))){
    let ordinal=list.start;
    for(const item of Array.from(list.children)){
      if(item.tagName!=="LI")continue;
      if(item.hasAttribute("value"))ordinal=Number(item.getAttribute("value"));
      item.setAttribute("value",String(ordinal++));
    }
  }
  const boundaries=new Set<number>();
  for(let i=1;i<points.length-1;i++){
    const [node,at]=points[i];
    if(node.nodeType!==3||!node.textContent?.trim()||at!==node.textContent.length)continue;
    let child=node;
    for(let p=node.parentElement;p&&p!==container;p=p.parentElement){
      let next=child.nextSibling;
      while(next&&next.nodeType===3&&!next.textContent?.trim())next=next.nextSibling;
      if(next)break;
      if(p.matches("li,p,ol,ul,blockquote")&&p.parentNode&&
         !(p.matches("p")&&p.querySelector(".asu-callout-title:only-child"))){
        points[i]=[p.parentNode,Array.from<Node>(p.parentNode.childNodes).indexOf(p)+1];
        boundaries.add(i);
      }
      child=p;
    }
  }
  return boundaries;
}
