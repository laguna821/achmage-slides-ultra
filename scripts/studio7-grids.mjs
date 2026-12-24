// Extract numeric tracks from the pinned layout CSS without loading the page or any of its scripts.
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import { join } from "node:path";
export function extractGrid(folder,key,template){
  const html=readFileSync(join(folder,"layouts",key,"index.html"),"utf8");
  const css=html.match(/\.stage\s*\{([^{}]+grid-template-columns[^{}]+)\}/)[1].replace(/\/\*[\s\S]*?\*\//g,"");
  const prop=(name,fallback="")=>(css.match(new RegExp("(?:^|;)\\s*"+name+"\\s*:\\s*([^;]+)"))?.[1]??fallback)
    .replace(/var\((--[\w-]+)\)/g,(_,name)=>html.match(new RegExp(name+":\\s*([\\d.]+px)"))?.[1]??"1px").trim();
  const pad=prop("padding","0").split(/\s+/).map(parseFloat);
  const [top,right=top,bottom=top,left=right]=pad;
  const areas=Array.from(prop("grid-template-areas").matchAll(/"([^"]+)"/g),m=>m[1].trim().split(/\s+/));
  const slots=template.slots;
  function axis(type,total,lead,tail){
    const cols=type==="columns";
    const gap=parseFloat(prop(cols?"column-gap":"row-gap",prop("gap","0")));
    const values=prop("grid-template-"+type).replace(/minmax\(0,\s*([0-9.]+fr)\)/g,"$1").replace(/repeat\((\d+),\s*([0-9.]+fr)\)/g,(_,n,f)=>Array(+n).fill(f).join(" ")).split(/\s+/);
    assert.equal(values.length,cols?areas[0].length:areas.length,key);
    const fixed=values.map((v,i)=>{
      if(v==="auto"){
        const ratios=slots.filter(s=>areas[i].includes(s.name)&&areas.filter(row=>row.includes(s.name)).length===1).map(s=>parseFloat(s.ratio.split(":")[1])).filter(Number.isFinite);
        return Math.max(20,...ratios);
      }
      if(v.endsWith("fr"))return 0;
      return parseFloat(v);
    });
    const free=total-lead-tail-(values.length-1)*gap-fixed.reduce((a,b)=>a+b,0);
    const weight=values.reduce((a,b)=>a+(b.endsWith("fr")?parseFloat(b):0),0);
    let start=lead;
    return values.map((v,i)=>{
      const size=v.endsWith("fr")?free*parseFloat(v)/weight:fixed[i];
      assert.ok(Number.isFinite(size)&&size>=0,key+" "+v+" "+size);
      const result=[start,start+size];start+=size+gap;return result;
    });
  }
  const cols=axis("columns",1280,left,right),rows=axis("rows",720,top,bottom);
  const names=[...new Set(areas.flat().filter(n=>n!=="."&&n!=="divider"))];
  return names.map(name=>{
    const cells=areas.flatMap((row,i)=>row.flatMap((n,j)=>n===name?[[cols[j],rows[i]]]:[]));
    const x=Math.min(...cells.map(c=>c[0][0])),y=Math.min(...cells.map(c=>c[1][0]));
    const w=Math.max(...cells.map(c=>c[0][1]))-x,h=Math.max(...cells.map(c=>c[1][1]))-y;
    return [name,...[x/12.8,y/7.2,w/12.8,h/7.2].map(n=>+n.toFixed(3))];
  });
}
