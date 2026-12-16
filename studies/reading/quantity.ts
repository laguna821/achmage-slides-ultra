import {phraseLinks,orphanLabel,completeAxes} from "./phrase";
import type {ResolutionTrace, SourceRef} from "../../src/v6/binding/model";
import type {Amount,Clause} from "../event/model";
import {literalUnit} from "../event/units";

// R-094. A relationship can propose who and what. The original token
// boundary, sign and dimension belong to the source occurrence. Join on a
// numeric *end offset*, never on magnitude or a nearest-label guess.
export function numeralLedger(raw:string, clauses:Clause[],trees:Parameters<typeof phraseLinks>[2]=[]){
  const reaches=phraseLinks(raw,clauses,trees);
  const covers=completeAxes(raw,clauses);
  const byEnd=new Map<number,Amount[]>();
  for(const c of clauses)for(const a of c.amounts){
    const bucket=byEnd.get(a.value.end)??[];
    bucket.push(a);
    byEnd.set(a.value.end,bucket);
  }
  const exact=(r:SourceRef)=>r.start>=0&&r.end>r.start&&r.end<=raw.length&&raw.slice(r.start,r.end)===r.text;
  const same=(a:SourceRef,b:SourceRef)=>a.start===b.start&&a.end===b.end&&a.owner===b.owner&&a.text===b.text;
  const sign=(s:string)=>s==="−"||s==="-"||s==="+";
  const decimal=(c:string)=>c>="0"&&c<="9";
  // A written dimension is a token, not a recognised prefix. Require a
  // positive grammatical boundary. Unrecognised continuations are retained
  // only in the source, even when an analyser knows the start of the unit.
  const attached=new Set<number>();
  const words=new Map<number,Clause["words"][number]>();
  for(const c of clauses)for(const word of c.words??[]){
    if(raw.slice(word.start,word.end)!==word.text)continue;
    words.set(word.start,word);
    if(word.language==="ko"&&(word.tag.startsWith("J")||word.tag.startsWith("E")||word.tag==="VCP"))
      attached.add(word.start);
  }
  type Row=ResolutionTrace["rows"][number];
  function boundary(end:number,after:number,row:Row,unit:SourceRef,t:ResolutionTrace){
    if(after===raw.length)return true;
    const char=String.fromCodePoint(raw.codePointAt(after)!);
    if(".,，。、;；:：!！?？)]}」』".includes(char))return true;
    if(after===end)return attached.has(end);
    const roles=[row.axis,row.actor,row.field,row.entity,row.condition,row.predicate];
    if(roles.some(r=>r?.start===after))return true;
    const next=words.get(after);
    if(!next)return false;
    // A preposition is not an end marker by itself. The phrase must
    // directly introduce another witnessed role, with no missing material.
    if(next.tag==="ADP"){
      if(next.text.toLowerCase()==="per")return false;
      return roles.some(r=>r&&r.start>=next.end&&!raw.slice(next.end,r.start).trim())||
        reaches(next,row.axis,row.value,unit,t);
    }
    return next.tag==="CCONJ"||next.tag==="SCONJ";
  }
  function outside(v:SourceRef,row:Row,t:ResolutionTrace,unit?:SourceRef){
    let a=v.start-1,b=v.end;
    if(sign(raw[a])||decimal(raw[a])||decimal(raw[b]))return true;
    if((raw[a]==="."||raw[a]===",")&&decimal(raw[a-1])||(raw[b]==="."||raw[b]===",")&&decimal(raw[b+1]))return true;
    // Operators bind the entire written measure, including an adjacent
    // dimension. A shared unit in a heading must not widen the interval.
    if(unit&&unit.owner===v.owner){
      if(unit.start>=v.end&&!raw.slice(v.end,unit.start).trim())b=unit.end;
      if(unit.end<=v.start&&!raw.slice(unit.end,v.start).trim())a=unit.start-1;
    }
    while(a>=0&&!raw[a].trim())a--;
    while(b<raw.length&&!raw[b].trim())b++;
    // A partial dimension cannot be used without its denominator or
    // exponent. Compare the lexical tail to the complete written witness.
    if(unit&&unit.owner===v.owner&&unit.start>=v.end&&!raw.slice(v.end,unit.start).trim()){
      if(!boundary(unit.end,b,row,unit,t))return true;
    }
    return sign(raw[a])||raw[a]==="±"||raw[b]==="±"||
      ["~","–","…","≃","≈","<",">","≤","≥"].includes(raw[a])||sign(raw[b])||["~","–","…","<",">","≤","≥"].includes(raw[b]);
  }
  return function reconcile(t:ResolutionTrace):ResolutionTrace{
    if(t.status!=="confirmed"||t.kind!=="prose")return t;
    const withhold=(why:string):ResolutionTrace=>({...t,status:"suggested",reasons:[...t.reasons,why]});
    const rows:ResolutionTrace["rows"]=[];
    for(const row of t.rows){
      if(orphanLabel(words,row.axis))return withhold("incomplete-label");
      const v=row.value;
      if(!exact(v))return withhold("unwitnessed-number");
      const hits=byEnd.get(v.end)?.filter(m=>m.value.owner===v.owner)??[];
      const a=hits[0];
      if(a&&hits.some(m=>!same(m.value,a.value)||!!a.unit!==!!m.unit||a.unit&&m.unit&&!same(a.unit,m.unit)))
        return withhold("competing-token");
      const value=a?.value??v;
      if(!exact(value)||value.start<t.start||value.end>t.end||
         !same(v,value)&&!(value.start+1===v.start&&sign(raw[value.start])&&value.text.slice(1)===v.text)||
         outside(value,row,t))return withhold("incomplete-number");
      const local=a?.unit;
      if(local&&(!exact(local)||local.owner!==value.owner))return withhold("unwitnessed-unit");
      if(row.unit&&local&&local.text!==row.unit.text)return withhold("dimension-conflict");
      const unit=local&&literalUnit(local.text)?local:row.unit;
      if(unit&&!exact(unit))return withhold("stale-unit");
      if(unit&&unit!==row.unit&&(unit.start<t.start||unit.end>t.end||
        unit.start<value.end||raw.slice(value.end,unit.start).trim()))return withhold("detached-unit");
      if(unit&&outside(value,row,t,unit))return withhold("qualified-measure");
      if(!unit){
        let at=value.end;
        while(at<raw.length&&!raw[at].trim())at++;
        if(["%","‰","°","℃","℉"].includes(raw[at]))return withhold("unconsumed-unit");
      }
      const candidates=row.candidates.slice();
      if(!same(v,value))candidates.push({role:"value",via:"measure",ref:value});
      if(unit&&unit!==row.unit)candidates.push({role:"unit",via:"measure",ref:unit});
      rows.push({...row,value,unit,candidates});
    }
    if(new Set(rows.map(r=>r.unit?.text??"")).size!==1)return withhold("dimension-conflict");
    if(!covers(rows,t))return withhold("unconsumed-context");
    return {...t,rows};
  };
}
