import {distinctNames} from "./visible-name";
import {verify,type License} from "./claim";
import type {Choice} from "../document/planner";

// Editing a label cannot authorize a different metric, sign or unit.
export function authorize(l:License,edited?:string[],original?:string[]):License|undefined{
  if(!edited)return l;
  if(!original||original.length!==edited.length)return;
  if(edited.every((v,i)=>v===original[i]))return l;
  if(original.length!==l.labels.length||!original.every((v,i)=>v===l.labels[i]))return;
  const labels=edited.slice();
  if(!distinctNames(labels))return;
  for(const [i,s] of labels.entries()){
    if(!s.trim())return;
    const condition=l.conditions?.[i];
    if(condition){
      const suffix=" · "+condition;
      if(!s.endsWith(suffix)||!s.slice(0,-suffix.length).trim())return;
    }
  }
  return {...l,labels,requiredVisibleFields:[l.metric,...labels.flatMap((s,i)=>[s,l.values[i]])]};
}

export function gridIntent(licenses:License[]|undefined,patch:{kind?:string;channels?:unknown;labels?:string[]},quota:number){
  if(licenses===undefined||patch.kind||patch.channels)return "native";
  return licenses.length>0&&licenses.length<=quota?"verified":"source";
}

export function permit(rows:Choice[][]){
  const allowed=rows.map(row=>row.filter(x=>{
    if(!x.figure)return true;
    const proof=(x.figure as {license?:License}).license;
    return !!proof?.ok;
  }));
  return {allowed};
}
// Validation is performed against the committed markup, after the edit book
// has substituted the final figure. Attributes alone do not prove visibility.
export function receipt(area:HTMLElement,l:License,editableInstanceId:string){
  const figures=Array.from(area.querySelectorAll<HTMLElement>("figure[data-measure]"))
    .filter(el=>el.dataset.measure===l.sourceOccurrenceId&&el.dataset.figure===editableInstanceId);
  if(figures.length!==1)return false;
  const f=figures[0];
  if(!readFields(f,l))return false;
  const owner=f.closest<HTMLElement>("blockquote,.s51-part,.doc-board")??area;
  return l.sourceContext.every(token=>owner.innerText.includes(token));
}
function readFields(f:HTMLElement,l:License){
  const text=(el:HTMLElement|null)=>{
    if(!el)return "";
    const box=el.getBoundingClientRect();
    if(box.width<1||box.height<1||el.scrollWidth>el.clientWidth+2||el.scrollHeight>el.clientHeight+2)return "";
    const style=el.ownerDocument.defaultView!.getComputedStyle(el);
    return style.visibility==="hidden"||style.display==="none"?"":el.innerText;
  };
  if(l.corner&&text(f.querySelector("[data-grid-context]")).normalize("NFC").trim()!==l.corner.normalize("NFC").trim())return false;
  const rows=Array.from(f.querySelectorAll<HTMLElement>(":scope > div")).filter(r=>r.querySelector("strong"));
  if(l.marks&&f.querySelector(".track")){
    if(rows.length!==l.marks.length)return false;
    for(const [i,row] of rows.entries()){
      const track=row.querySelector(".track"),bar=track?.querySelector("i"),zero=track?.querySelector("b");
      if(!track||!bar||!zero)return false;
      const a=bar.getBoundingClientRect(),z=zero.getBoundingClientRect();
      const n=l.marks[i].n;
      if(!n){if(a.width>.1)return false;continue;}
      if(a.height<1||a.width<1)return false;
      if(n>0?Math.abs(a.left-z.left)>1||a.right-z.right<1:
             Math.abs(a.right-z.left)>1||z.left-a.left<1)return false;
    }
  }
  const valid=verify(l,rows.map(r=>text(r.querySelector("span"))),rows.map(r=>text(r.querySelector("strong"))),
    text(f.querySelector("figcaption")),!!f.closest("blockquote"));
  return valid&&!f.closest(".callout,[data-callout]");
}

// Table-derived graphics share the editor of their own source table.
// Complete panels are indivisible: rows, owner, indices and titles must
// agree after the real page has been measured, including native pagination.
export function gridReceipt(area:HTMLElement,proofs:ReadonlyMap<string,{key:string;proofs:License[]}>){
  const byOwner=new Map<string,HTMLElement[]>();
  for(const f of Array.from(area.querySelectorAll<HTMLElement>("figure[data-grid-series]"))){
    const id=f.dataset.gridOwner;
    if(!id||!proofs.has(id)||!f.dataset.figure)return false;
    const fs=byOwner.get(id)??[];fs.push(f);byOwner.set(id,fs);
  }
  for(const [id,fs] of byOwner){
    const bound=proofs.get(id)!;
    if(bound.key!==fs[0].dataset.figure)return false;
    const expected=bound.proofs;
    if(fs.length!==expected.length||fs.some((f,j)=>f.dataset.figure!==fs[0].dataset.figure||
      f.dataset.gridSeries!==String(j)||!readFields(f,expected[j])))return false;
  }
  return true;
}
