import type {Block} from "../../src/v2/source";
import {scopes,type Sentence} from "./syntax";
// Used *after* the pinned tagger. It can reject a false terminal question;
// it cannot turn a purpose or a quotation into a statement of fact.
export function act(s:Sentence):"open"|"dependent"|"unknown"{
 const v=s.value.trimEnd(),bounds=scopes(v);
 if(bounds.some(x=>!x.paired)||!/[가-힣]/u.test(v))return "unknown";
 const end=s.terms.filter(t=>!/^(?:SF|SP|SS|SE|PUNCT)$/u.test(t.tag)&&
   !bounds.some(b=>b.start<t.end&&t.end<=b.end)).at(-1);
 if(!end)return "unknown";
 if(/[?？]\s*$/u.test(v))return "open";
 if(/^[.!。\s]*$/u.test(v.slice(end.end))){
   if(end.tag==="EC"||end.tag==="ETM"||end.tag==="ETN")return "dependent";
   if(end.tag==="EF"&&/^(?:ㄹ까|을까|ㄹ까요|을까요|는가|ㄴ가|인가|나요|습니까|ㅂ니까|ㄹ지요|을지요)$/u.test(end.lemma))return "open";
 }
 return "unknown";
}
export function isQuestion(b:Block|undefined,nominal:boolean){
 if(!nominal||b?.kind!=="flow"||b.node?.source?.token!=="paragraph_open"||
     b?.media?.length||b?.clips?.length)return nominal;
 const graph=b.semantics?.graph;
 if(!graph?.units?.length||graph.callout||graph.unavailable)return nominal;
 const last=graph.units.at(-1);
 if(!last?.value||!last.terms?.length||last.voice||last.owner!==undefined)return nominal;
 return act(last)==="dependent"?false:nominal;
}
