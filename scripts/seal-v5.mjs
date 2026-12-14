// Isolated fixture factory. No application imports. The snapshot hash is locked in the evaluator.
import {createHash} from "node:crypto";
import {mkdirSync,writeFileSync} from "node:fs";
const records=[];
let state=0x50139;
const pick=a=>a[(state=(Math.imul(1664525,state)+1013904223)>>>0)%a.length];
for(const [lang,subjects,axes] of [
 ["ko",["인쇄관","편집실","보존팀","제본실"],[["예산","억 원"],["무게","kg"],["비중","%"]]],
 ["en",["Sable","Kite","Jade","Alto"],[["budget","million USD"],["mass","kg"],["share","%"]]],
 ["mix",["항구 A","Nora","다락 B","Pine"],[["적재량","kg"],["지원액","만 원"],["회수율","%"]]]
]){
 for(let i=0;i<12;i++){
  const a=pick(subjects),b=pick(subjects.filter(x=>x!==a)),[axis,unit]=pick(axes);
  const x=String(21+i*2)+pick([" ","  "," "])+unit,y=String(60+i)+" "+unit;
  const en=lang==="en", labels=[a,b], obs=[x,y];
  function add(line,expected,negative=false){records.push({lang,line,expected,negative})}
  const pair=en?a+"'s "+axis+" was "+x+" and "+b+"'s "+axis+" was "+y:a+"의 "+axis+"은 "+x+"이고 "+b+"의 "+axis+"은 "+y+"이다";
  const vector=en?"The "+axis+" of "+a+" and "+b+" was "+x+" and "+y+", respectively":a+"와 "+b+"의 "+axis+"은 각각 "+x+", "+y+"이다";
  for(const line of [pair,vector]){
    add(line+".",[{kind:"comparison",labels,obs}]);
    add(line+"?",[]);
    add((en?"It is not true that ":"사실이 아니다. ")+line+(en?".":"라는 주장은 사실이 아니다."),[],true);
    add((en?"For example, ":"예를 들어 ")+line+".",[]);
  }
  add(pair.replace(y,"17 km")+".",[]);
  add(a+" → "+b+" → "+(en?"Review":"검사")+".",[{kind:"sequence",labels:[a,b,en?"Review":"검사"]}]);
 }
}
const raw=JSON.stringify(records);
mkdirSync("build/v5",{recursive:true});
writeFileSync("build/v5/sealed.json",raw);
console.log(records.length,createHash("sha256").update(raw).digest("hex"));
