import { propagate } from "../evidenceGraph";

export type Match={state:"unique";mapping:number[]}|{state:"none"|"multiple"|"limit"};
/** A value occurrence, not its numeric magnitude, is consumed exactly once.
 * Shared fields are outside this bijection. One surviving edge is insufficient
 * if some other row cannot be assigned. */
export function matchDistinct(input:readonly number[][],budget=4096,ordered=false,account?:(states:number,solutions:number)=>void):Match{
  if(input.length>512||input.some(row=>row.length>512))return {state:"limit"};
  if(!input.length||input.some(row=>row.length===0))return {state:"none"};
  const domains=input.map(xs=>[...new Set(xs)].sort((a,b)=>a-b));
  if(ordered){
    // Arc bounds for monotone matching. A tied or underdetermined
    // assignment still needs the second-solution search below.
    let low=-1;
    for(const [i,row] of domains.entries()){
      domains[i]=row.filter(v=>v>low);
      if(!domains[i].length)return {state:"none"};
      low=domains[i][0];
    }
    let high=Infinity;
    for(let i=domains.length-1;i>=0;i--){
      domains[i]=domains[i].filter(v=>v<high);
      if(!domains[i].length)return {state:"none"};
      high=domains[i].at(-1)!;
    }
  }
  if(domains.length<=32&&domains.every(d=>d.length<=8)){
    const edges=domains.flatMap((xs,left)=>domains.flatMap((ys,right)=>{
      if(left>=right||!xs.some(x=>ys.includes(x)))return [];
      const allowed=xs.flatMap(x=>ys.filter(y=>x!==y).map(y=>[String(x),String(y)] as const));
      return [{left,right,allowed}];
    }));
    const live=propagate(domains.map(d=>d.map(String)),edges);
    for(const [i,options] of live.entries())domains[i]=options.map(Number);
  }
  const reserved=new Set<number>(),path=Array<number>(domains.length).fill(-1);
  let solution:number[]|undefined,exhausted=false,multiple=false,states=0;
  function search(depth:number){
    if(--budget<0){exhausted=true;return}
    states++;
    if(depth===domains.length){
      if(solution)multiple=true;
      else solution=path.slice();
      return;
    }
    let next=-1,choices:number[]=[];
    for(const [i,domain] of domains.entries()){
      if(path[i]!==-1)continue;
      const free=domain.filter(v=>!reserved.has(v)&&(!ordered||path.every((y,j)=>y===-1||(j<i?y<v:y>v))));
      if(!free.length)return;
      if(next===-1||free.length<choices.length){next=i;choices=free}
    }
    for(const v of choices){
      path[next]=v;reserved.add(v);
      search(depth+1);
      reserved.delete(v);path[next]=-1;
      if(exhausted||multiple)return;
    }
  }
  search(0);
  account?.(states,multiple?2:solution?1:0);
  if(exhausted)return {state:"limit"};
  if(multiple)return {state:"multiple"};
  return solution?{state:"unique",mapping:solution}:{state:"none"};
}

/** Monotone alignment of a fragment to its complete parallel clause.
 * Count only up to two. A tie must remain unresolved. */
export function alignRoleSolutions(full:readonly string[],fragment:readonly string[],budget=4096):Match{
  const n=full.length,m=fragment.length;
  if(m>n)return {state:"none"};
  if(n>64||n*Math.max(1,m)>budget)return {state:"limit"};
  const dp=Array.from({length:n+1},()=>new Uint8Array(m+1));
  dp[0][0]=1;
  for(let i=1;i<=n;i++)for(let j=0;j<=m;j++){
    const match=j>0&&full[i-1]===fragment[j-1];
    dp[i][j]=Math.min(2,dp[i-1][j]+(match?dp[i-1][j-1]:0));
  }
  if(dp[n][m]!==1)return {state:dp[n][m]?"multiple":"none"};
  const path:number[]=[];
  for(let i=n,j=m;j>0&&i>0;i--){
    if(dp[i-1][j]===0){path.unshift(i-1);j--}
  }
  return {state:"unique",mapping:path};
}
export function alignRoles(full:string[],fragment:string[]):number[]|undefined{
  const result=alignRoleSolutions(full,fragment);
  return result.state==="unique"?result.mapping:undefined;
}
