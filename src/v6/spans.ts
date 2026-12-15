import type { Passage, Proposition } from "../v4/binding";
import type { SemanticSpan, RelationEvidence } from "../v4/evidence";
import { inlineOffset } from "../v5/semantic";

/** Only SourceSpan crosses the block/document boundary. Coordinates in a
 * Passage's terms are indices in its visible UTF-16 stream, never Markdown. */
export interface SourceSpan { start:number; end:number }
export interface Proof {
  span:SourceSpan;
  labels:SourceSpan[];
  values:SourceSpan[];
  subject?:SourceSpan;
  field?:SourceSpan;
  conditions?:SourceSpan[];
}
export function translate(s:SourceSpan, delta:number):SourceSpan {
  return {start:s.start+delta,end:s.end+delta};
}
export function liftProposition(c:Proposition,offset:number):Proposition {
  const move=(s:SourceSpan)=>translate(s,offset);
  return {...c,...move(c),subject:c.subject&&move(c.subject),object:c.object&&move(c.object),
    head:c.head&&{...c.head,...move(c.head)},
    dependencies:c.dependencies.map(d=>({...d,from:d.from+offset,to:d.to+offset}))};
}
export function original(p:Pick<Passage,"roots">,start:number,end:number,offset=0) {
  if(start<0||end<=start||end>p.roots.length)return;
  const first=p.roots[start],last=p.roots[end-1];
  if(first===undefined||last-first!==end-start-1)return;
  return {start:first+offset,end:last+1+offset};
}
export function cellRange(u:SemanticSpan,offset:number) {
  if(u.inline.some(t=>t.kind==="literal"))return;
  const text=u.inline.map(t=>t.value).join("");
  const roots=u.inline.flatMap(t=>{
    const at=inlineOffset(t);
    return at<0?[]:Array.from({length:t.value.length},(_,i)=>t.start+at+i);
  });
  const s=original({roots},0,text.length,offset);
  if(s)return {...s,text};
}

/** Never look up a label in the raw Markdown. In particular a URL, a
 * hidden wikilink path, or an inline formula cannot be its support. */
export function ground(f:RelationEvidence,units:Passage[],offset:number):Proof|undefined {
  const overlaps=units.filter(p=>p.start<f.end&&p.end>f.start);
  if(!overlaps.length)return;
  const first=overlaps[0],last=overlaps.at(-1)!;
  const span={start:offset+first.start,end:offset+last.end};
  const locate=(text:string,after:number)=>{
    if(!text)return;
    for(const p of overlaps){
      for(let at=p.value.indexOf(text);at!==-1;at=p.value.indexOf(text,at+1)){
        const s=original(p,at,at+text.length,offset);
        if(s&&s.start>=after&&s.start>=offset+f.start&&s.end<=offset+f.end)return s;
      }
    }
  };
  const find=(xs:string[])=>{
    let after=f.operandStart===undefined?span.start:offset+f.operandStart;
    const result:SourceSpan[]=[];
    for(const x of xs){
      const s=locate(x,after);
      if(!s)return;
      result.push(s);
      after=s.end;
    }
    return result;
  };
  const parent=f.kind==="hierarchy";
  const subject=parent?f.labels[0]:f.subject;
  const subjectSpan=subject?locate(subject,span.start):undefined;
  if(subject&&!subjectSpan)return;
  const labels=find(parent?f.labels.slice(1):f.labels);
  const values=find(f.observations??[]);
  const conditions=find(f.conditions??[]);
  if(!labels||!values||!conditions)return;
  const proof:Proof={span,labels,values};
  if(subjectSpan)proof.subject=subjectSpan;
  if(f.measure)proof.field=locate(f.measure,span.start);
  if(conditions.length)proof.conditions=conditions;
  return proof;
}
