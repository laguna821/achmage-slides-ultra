/**
 * Grammar evidence, independent of the display. All offsets are in the
 * visible UTF-16 sentence. No lists of documents, topics or proper names.
 * A cut is a syntactic candidate, never by itself a licensed diagram.
 */
export type Term={start:number;end:number;text:string;tag:string;lemma:string};
export type Sentence={value:string;terms:Term[]};
export type Junction="coordinate"|"means"|"turn"|"temporal"|"simultaneous"|"condition"|"choice"|"purpose"|"report"|"background"|"other";
export type Edge={k:Junction;at:number;end:number;next:number;lemma:string;comma:boolean;past:boolean;head:number;embedded:boolean;hard:boolean};
export type Span={start:number;end:number};
export type Scope=Span&{depth:number;paired:boolean;kind:"quote"|"aside"};
const pred=/^(?:VV|VA|VX|VCP|VCN|XSA|XSV)$/u;
const stop=/^[\s,，、;；:：.。?？!！…]*$/u;
const pair:Record<string,string>={"“":"”","‘":"’","「":"」","『":"』","«":"»","〈":"〉","《":"》","(" :")","（":"）","[":"]","{":"}",'"':'"',"'":"'"};
const quote=/^[“‘「『«"'《〈]$/u;
export function scopes(value:string):Scope[]{
 const out:Scope[]=[], stack:{c:string;at:number}[]=[];
 for(let i=0;i<value.length;i++){
  const c=value[i];
  if((c==="'"||c==="’")&&/[a-zA-Z]/.test(value[i-1]||"")&&/[a-zA-Z]/.test(value[i+1]||""))continue;
  const o=stack.at(-1);
  if(o&&c===pair[o.c]){
   stack.pop();out.push({start:o.at,end:i+1,depth:stack.length,paired:true,kind:quote.test(o.c)?"quote":"aside"});continue;
  }
  if(pair[c])stack.push({c,at:i});
  else if(/[”’」』»〉》）)}\]]/u.test(c))out.push({start:0,end:i+1,depth:0,paired:false,kind:quote.test(c)?"quote":"aside"});
 }
 stack.forEach((o,i)=>out.push({start:o.at,end:value.length,depth:i,paired:false,kind:quote.test(o.c)?"quote":"aside"}));
 return out.sort((a,b)=>a.start-b.start||b.end-a.end);
}
function edgeClass(k:string):Junction{
 if(/^(?:고|고서|며|으며|곤|고는|고도|고나|고나서)$/u.test(k))return "coordinate";
 if(/^(?:아|어|여|아서|어서|여서|아다가|어다가|다가|자|자마자)$/u.test(k))return /^(?:자|자마자|다가)$/u.test(k)?"temporal":"means";
 if(/^(?:지만|지마는|으나|나|건만|되|는데도|는데도불구하고|기는커녕)$/u.test(k))return "turn";
 if(/^(?:면서|으면서|는동시에)$/u.test(k))return "simultaneous";
 if(/^(?:면|으면|[ㄴ는]?다면|더라면|려면|으려면|거든|더라도|아도|어도|여도|ㄹ지라도|을지라도)$/u.test(k))return "condition";
 if(/^(?:거나|든|든지|라든지|건|거나말거나)$/u.test(k))return "choice";
 if(/^(?:려고|으려고|고자|도록|러|으러|게끔)$/u.test(k))return "purpose";
 if(/^(?:[ㄴ는]?다고|라고|자고|냐고|다는|라는|냐는|[ㄴ는]?다며|라며)$/u.test(k))return "report";
 if(/^(?:는?데|ㄴ데|은데|니까|으니까|기에|길래|므로|으므로|아야|어야|여야|는데)$/u.test(k))return "background";
 return "other";
}
function after(text:string,n:number){
 const tail=text.slice(n);
 const m=/^[\s,，、;；:：]*/u.exec(tail)![0];
 return {next:n+m.length,comma:/[,，、;；]/u.test(m)};
}
function predicateBefore(words:Term[],i:number){
 let j=i-1,past=false;
 while(j>=0&&words[j].tag==="EP"){past=past||/았|었|였|더|ㅆ/u.test(words[j].lemma);j--}
 if(j<0||!pred.test(words[j].tag))return;
 return {head:j,past};
}
function following(words:Term[],i:number){
 let j=i+1;
 while(j<words.length&&/^(?:SP|SF|SE|SO|SS|PUNCT)$/u.test(words[j].tag))j++;
 return words[j];
}
export function junctions(s:Sentence,bounds=scopes(s.value)):Edge[]{
 const {terms:w,value:v}=s,out:Edge[]=[];
 function add(i:number,j:number,k:Junction,lemma:string){
  const h=predicateBefore(w,i);if(!h)return;
  const end=w[j].end,{next,comma}=after(v,end);
  if(next<=end||next>=v.length||stop.test(v.slice(next)))return;
  const f=following(w,j);
  if(!f||f.start<end)return;
  // In Korean the same surface syllable can support both predicate and
  // connective. Stay on the whole syllable, outside a following auxiliary.
  if(!comma&&(f.tag==="VX"||/^(?:보|싶|있|않|말|주|두|놓|가|오|내|버리|지|되|하)$/u.test(f.lemma)&&
     /^(?:지|게|아|어|여|고|아야|어야)$/u.test(lemma)&&pred.test(f.tag)))return;
  if(k==="other"&&/^(?:지|게|기|듯|듯이|고서야|보다|ㄹ지|을지|나니|는지)$/u.test(lemma))return;
  const inner=bounds.some(r=>r.start<end&&end<r.end);
  const hard=/^(?:coordinate|turn|choice|condition|temporal)$/u.test(k);
  out.push({k,at:w[i].start,end,next,lemma,comma,embedded:inner,hard,...h});
 }
 for(let i=0;i<w.length;i++){
  const x=w[i],f=w[i+1];
  if(x.tag==="EC")add(i,i,edgeClass(x.lemma),x.lemma);
  if(x.tag==="ETN"&&f?.tag==="JKB"&&/^(?:으로써|로써|으로|로)$/u.test(f.text))add(i,i+1,"means",f.text);
  if(x.tag==="ETM"&&f&&/^(?:NNB|NNG)$/u.test(f.tag)){
   if(/^(?:뒤|후|이후|다음|직후)$/u.test(f.text)){
    const n=w[i+2];
    add(i,n?.tag==="JKB"&&n.text==="에"?i+2:i+1,"temporal",f.text);
   }
   if(/^(?:한편|반면)$/u.test(f.text))add(i,i+1,f.text==="반면"?"turn":"coordinate",f.text);
  }
 }
 return out.filter((a,i)=>!i||a.next>out[i-1].next);
}
export const topical=(t:Term)=>t.tag==="JX"&&/^(?:은|는)$/u.test(t.text);
export const subject=(t:Term)=>t.tag==="JKS"||topical(t);
export const object=(t:Term)=>t.tag==="JKO";
export const finite=(t:Term)=>t.tag==="EF";
export function authorities(s:Sentence){
 const v=s.value,w=s.terms,bs=scopes(v);
 const last=w.filter(t=>!bs.some(b=>b.start<t.end&&t.end<b.end)).at(-1);
 const question=/[?？]\s*$/u.test(v)||!!last&&last.tag==="EF"&&/(?:까|는가|나요|습니까)$/u.test(last.lemma);
 const reported=w.some((t,i)=>!bs.some(b=>b.start<t.end&&t.end<b.end)&&
   /^(?:EC|ETM)$/u.test(t.tag)&&edgeClass(t.lemma)==="report");
 const adverse=/지\s*(?:않|못)|없(?:다|었|는|을|다고|지만)|아니|아닌|않(?:는|았|은|을|다)|못(?:했|하)|안\s*되|안\s*돼|금지|불허/u.test(v);
 const modal=/수\s*(?:있|없)|가능성|예정|계획|가정|[ㄹ을]\s*(?:것|테)|[가-힣]다면|지도\s*모르|기대|추정/u.test(v);
 const corrected=/(?:수정|철회|정정|번복|취소|잘못됐|잘못되었|오보|사실이\s*아니)/u.test(v);
 return {question,reported,adverse,modal,corrected,bs,unbalanced:bs.some(x=>!x.paired)};
}
export function material(s:Sentence,lo=0,hi=s.value.length){
 const terms=s.terms.filter(t=>t.start>=lo&&t.end<=hi);
 const count=(f:(t:Term)=>boolean)=>terms.filter(f).length;
 return {terms,verb:count(t=>pred.test(t.tag)),object:count(object),subject:count(subject),topic:count(topical),adnominal:count(t=>t.tag==="ETM"),
   noun:count(t=>/^(?:NNG|NNP|NP|NR|SL|SN)$/u.test(t.tag)),adverb:count(t=>t.tag==="JKB"),ending:count(t=>/^(?:EC|EF|ETN|ETM)$/u.test(t.tag)),finite:count(finite)};
}
