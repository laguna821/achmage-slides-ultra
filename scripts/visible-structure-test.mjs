import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
import {test} from "node:test";
import {build} from "esbuild";

const source={status:"resolved",purpose:"claim",primary:["Review takes 7 days"],
  evidence:[],peers:[],qualifiers:["Except emergencies"],forbidden:[],links:[]};
const box=(x,y,w=160,h=24)=>({x,y,w,h});
const text=(text,x,y,style={})=>({kind:"text",text,box:box(x,y),size:20,weight:450,contrast:9,...style});
const slide=(...items)=>({width:1000,height:600,items,images:[],marks:[],frames:[]});
const claim=text(source.primary[0],32,100,{size:28,weight:720});
const except=text(source.qualifiers[0],32,140);
const rival=text("Other cases take 1 day",710,100);

async function unitTests(){
  const modules=["./studies/reading/slide-verdict","./studies/section/visible-structure"];
  const contents=modules.map(path=>'export * from "'+path+'"').join("\n");
  const built=await build({stdin:{resolveDir:process.cwd(),contents},platform:"node",bundle:true,write:false,format:"esm"});
  const api=await import("data:text/javascript;base64,"+Buffer.from(built.outputFiles[0].contents).toString("base64"));
  function expect(intent,observed,status,reason){
    const result=api.slideVerdict(intent,observed);
    assert.equal(result.status,status,JSON.stringify(result));
    assert(Number.isInteger(result.risk)&&result.risk>=0);
    if(reason)assert(result.reasons.includes(reason),JSON.stringify(result));
    return result;
  }
  test("missing or unreadable evidence cannot be hidden by an intact claim",()=>{
    expect(source,slide(claim,except,rival),"pass");
    expect(source,slide(claim,rival),"violation","qualifier-missing");
    expect(source,slide(claim,{...except,contrast:1.2}),"violation","qualifier-unreadable");
    expect(source,slide(claim,{...except,cropped:true}),"violation","qualifier-unreadable");
    expect({...source,evidence:["Inspection log"]},slide(claim,except),"violation","evidence-missing");
  });
  test("a qualifier alongside two plausible peers needs a unique source owner",()=>{
    const pair={...source,purpose:"comparison",primary:[],peers:[claim.text,rival.text]};
    expect(pair,slide({...claim,size:20,weight:450},except,rival),"unknown","anchor-ambiguous");
  });
  test("uncertainty, conflict and protected edits stay distinct even with the same words",()=>{
    expect(source,slide(),"unknown","no-observations");
    expect(source,slide(rival),"unknown","primary-unobserved");
    expect({...source,status:"unknown"},slide(claim,except),"unknown","unresolved-intent");
    expect({...source,status:"conflict"},slide(claim,except),"violation","conflicting-purposes");
    expect({...source,status:"protected"},slide(claim),"protected");
  });
  test("missing one-letter labels cannot match arbitrary substrings",()=>{
    expect({...source,primary:["A"],qualifiers:[]},slide(text("Asia",1,2)),"unknown","primary-unobserved");
    expect({...source,primary:["7"],qualifiers:[]},slide(text("17",1,2)),"unknown","primary-unobserved");
  });
  test("the receipt carries codes and counts only",()=>{
    const result=expect(source,slide(claim,rival),"violation");
    assert(!JSON.stringify(result).includes("emergencies"));
    assert(!JSON.stringify(result).includes("Review takes"));
  });
  test("moving only the limitation can visibly attach it to the wrong fact",()=>{
    const moved={...except,box:box(710,132)};
    expect(source,slide(claim,moved,rival),"violation","qualifier-misbound");
    expect(source,slide(claim,moved),"unknown","weak-association");
    expect(source,{...slide(claim,moved,rival),marks:[{kind:"connector",box:box(191,112,519,30),
      endpoints:[{x:191,y:112},{x:710,y:142}]}]},"pass");
  });
  test("physical boundaries and rows outrank raw nearest distance",()=>{
    const nearby={...rival,box:box(245,160)}, note={...except,box:box(245,190)};
    const frames=[box(0,0,210,280),box(230,0,240,280)];
    expect(source,{...slide(claim,nearby,note),frames},"violation","qualifier-misbound");
    const row=[{...claim,kind:"cell"},{...except,kind:"cell",box:box(709,100)},{...rival,kind:"cell",box:box(709,130)}];
    expect(source,{...slide(...row),frames:[box(0,0,970,300)]},"pass");
  });
  test("a link identifies the fact that carries a condition, not the nearest eligible fact",()=>{
    const linked={...source,evidence:[rival.text],links:[{from:rival.text,to:except.text}]};
    expect(linked,slide(claim,except,rival),"violation","qualifier-misbound");
    expect(linked,slide(claim,{...except,box:box(710,140)},rival),"pass");
    expect(linked,slide(claim,except,rival,{...rival,box:box(10,220)}),"unknown","anchor-ambiguous");
  });
  test("comparison peers may share first place, including a dense set",()=>{
    const items=["서울","부산","대전","제주"].map((name,i)=>text(name,i*215,90));
    const compare={...source,primary:[],purpose:"comparison",peers:items.map(x=>x.text),qualifiers:[]};
    expect(compare,slide(...items),"pass");
    expect(compare,slide(...items.slice(1)),"violation","peer-missing");
    expect(compare,slide({...items[0],size:42},...items.slice(1)),"violation","unequal-peers");
    expect(compare,slide({...items[0],size:42,contrast:2},...items.slice(1)),"unknown","mixed-signals");
  });
  test("an explicitly forbidden focus outranking the answer is rejected across containers",()=>{
    const requested={...source,forbidden:[rival.text]};
    expect(requested,slide(claim,except,rival),"pass");
    expect(requested,{...slide(claim,except,{...rival,size:64,weight:800}),
      frames:[box(0,0,450,570),box(510,0,475,570)]},"violation","competing-focus");
    expect(source,slide(claim,except,{...rival,size:64,weight:800}),"unknown","weak-focus");
    expect(source,{...slide(claim,except,rival),images:[box(300,185,680,398)]},"unknown","image-content");
  });
  const trend={...source,purpose:"trend",window:"last",direction:"down",
    primary:["Busan","Daejeon"],forbidden:["Seoul"],qualifiers:[]};
  function chart(styles=["last","last","plain"],ys=[[20,50,80],[75,20,45],[75,42,15]]){
    const result=slide();
    result.plots=[];
    for(const [i,name] of ["Busan","Daejeon","Seoul"].entries()){
      const x=i*320+50,y=80;
      const focus=styles[i]!=="plain";
      const l=text(name,x,49,{kind:"label",size:focus?22:19,weight:focus?820:620});
      result.items.push(l,text(name,20,320+i*48,{kind:"cell"}));
      result.plots.push(box(x,y,210,100));
      for(const [s,dx,dy] of [["133",-40,-8],["65",-40,92],["Jan",0,102],["Mar",180,102]]){
        result.items.push(text(s,x+dx,y+dy,{kind:"label",box:box(x+dx,y+dy,30,16),size:16}));
      }
      const points=ys[i].map((offset,j)=>({x:x+105*j,y:y+offset}));
      for(const [j,p] of points.entries()){
        const radius=focus&&(styles[i]==="all"||j>=1)?7:5;
        result.marks.push({kind:"point",box:box(p.x-radius,p.y-radius,radius*2,radius*2)});
        if(j===0)continue;
        const q=points[j-1],stroke=focus&&(styles[i]==="all"||j===2)?5.5:3;
        result.marks.push({kind:"line",endpoints:[q,p],stroke,box:box(q.x,Math.min(q.y,p.y),105,Math.abs(q.y-p.y))});
      }
    }
    return result;
  }
  test("a complete table does not launder a biased or incomplete chart",()=>{
    expect(trend,chart(),"pass");
    expect(trend,chart(["last","plain","plain"]),"violation","unequal-peers");
    expect(trend,chart(["last","last","all"]),"violation","competing-focus");
    const hidden=chart();
    hidden.items=hidden.items.filter(t=>t.kind!=="label"||t.text!=="Busan");
    expect(trend,hidden,"violation","missing-focus");
    const neutral={...trend,window:undefined,direction:undefined,primary:[],forbidden:[],peers:["Busan","Daejeon","Seoul"]};
    expect(neutral,chart(["plain","plain","plain"]),"pass");
    expect(neutral,chart(),"violation","unequal-peers");
  });
  test("the observed segment, direction, axis and marker sizes must agree",()=>{
    expect(trend,chart(["all","all","plain"]),"violation","wrong-window");
    const inverted=chart(undefined,[[20,50,80],[75,45,20],[75,42,15]]);
    expect(trend,inverted,"violation","wrong-direction");
    const inconsistent=chart();
    inconsistent.items.find(t=>t.text==="133").text="999";
    expect(trend,inconsistent,"violation","different-scales");
    const swapped=chart();
    swapped.marks.find(m=>m.kind==="line"&&m.box.x>700).stroke=10;
    expect(trend,swapped,"violation","competing-focus");
    const missing=chart();
    missing.marks.splice(missing.marks.findIndex(m=>m.kind==="point"),1);
    expect(trend,missing,"violation","incomplete-trace");
  });
  test("no detached viewport may claim a verified layout",()=>{
    expect(source,api.visibleStructure({isConnected:false}),"unknown","no-observations");
  });
  test("a visible sliver cannot serve as a readable condition",()=>{
    expect(source,slide(claim,{...except,size:3}),"violation","qualifier-unreadable");
    expect(source,slide({...claim,size:7},{...except,size:5}),"pass");
  });
  test("a competing condition inside the same outer card still has to attach to its fact",()=>{
    const moved={...except,box:box(710,140)};
    const board={...slide(claim,moved,rival),frames:[box(0,0,900,500)]};
    expect(source,board,"violation","qualifier-misbound");
  });
  test("a generic line chart is not an incomplete collection of small multiples",()=>{
    const plain=chart();
    plain.plots=[box(50,80,850,100)];
    plain.items=plain.items.filter(t=>t.kind==="cell");
    expect(trend,plain,"unknown","unverified-chart");
  });
  test("all panels can agree with each other and still carry the wrong period",()=>{
    const task={...trend,task:{periods:["Feb","Mar"]}};
    expect(task,chart(),"violation","wrong-window");
    const identified=chart();
    identified.items.push(text("Feb",300,420,{kind:"cell"}));
    expect(task,identified,"pass");
    const shifted=chart();
    for(const t of shifted.items)if(t.text==="Mar")t.text="Apr";
    expect(task,shifted,"violation","wrong-window");
  });
  test("a tie between multiple answers survives without an arbitrary winner",()=>{
    const answer={...trend,purpose:"comparison"};
    const a=text("Busan",10,50),b=text("Daejeon",10,240);
    expect(answer,slide(a,b),"pass");
    expect(answer,slide(a,{...b,size:40}),"violation","unequal-peers");
  });
  test("a lone accent on equal peers is a risk, not proof of a winner",()=>{
    const peer={...source,purpose:"comparison",primary:[],peers:["Alpha","Beta","Gamma"],qualifiers:[]};
    const items=peer.peers.map((s,j)=>text(s,10+240*j,100,{ink:j===0?"red":"#222"}));
    expect(peer,slide(...items),"unknown","isolated-accent");
    expect(peer,slide(...items.map((t,i)=>({...t,ink:["red","blue","purple"][i]}))),"pass");
  });
  test("an unpainted shape cannot supply the missing trace or endpoint",()=>{
    const clear=chart();
    clear.marks.find(m=>m.kind==="line").contrast=1;
    const missing=expect(trend,clear,"violation","incomplete-trace");
    assert(!missing.reasons.includes("competing-focus"),"a lost stroke does not prove the other series was emphasized");
    const blank=chart();
    blank.marks.find(m=>m.kind==="point").contrast=1;
    expect(trend,blank,"violation","incomplete-trace");
  });
  test("presence alone cannot validate evidence switched between two owners",()=>{
    const owners=["Desk A","Desk B"],evidence=["Measure X","Measure Y"];
    const intent={...source,qualifiers:[],evidence,links:owners.map((from,i)=>({from,to:evidence[i]}))};
    function scene(swap){
      const observed=slide({...claim,box:box(30,22)},...owners.map((s,i)=>text(s,20+i*500,115,{kind:"heading"})),
        ...evidence.map((s,i)=>text(s,20+(swap?1-i:i)*500,155)));
      observed.frames=[box(10,100,420,300),box(510,100,420,300)];
      return observed;
    }
    expect(intent,scene(false),"pass");
    expect(intent,scene(true),"violation","evidence-misbound");
  });
  test("an unrelated heading can dominate a factual statement across regions",()=>{
    const requested={...source,forbidden:[rival.text]};
    expect(requested,slide(claim,except,{...rival,kind:"heading",weight:900,size:60}),"violation","competing-focus");
  });
  test("paired baselines must point to the same author-licensed row",()=>{
    const answer={...source,purpose:"comparison",primary:["A"],forbidden:["B"],qualifiers:[],task:{operation:"increase"}};
    const paired=slide(text("A",110,95,{kind:"label",weight:820,box:box(110,95,30)}),
      text("B",110,195,{kind:"label",weight:620,box:box(110,195,30)}),
      text("A",510,95,{kind:"label",weight:820,box:box(510,95,30)}),
      text("B",510,195,{kind:"label",weight:620,box:box(510,195,30)}));
    paired.marks=[150,550].map(x=>({kind:"line",box:box(x,50,0,250),stroke:1.5}));
    expect(answer,paired,"pass");
    paired.items[2].weight=620;
    expect(answer,paired,"unknown","weak-focus");
    paired.items[3].weight=820;
    expect(answer,paired,"violation","competing-focus");
    paired.items[3].weight=620;paired.items[2].weight=820;
    paired.items[2].box.y=195;paired.items[3].box.y=95;
    expect(answer,paired,"violation","different-order");
  });
  test("prefer easier proof lookup among otherwise valid candidates",()=>{
    const intent={...source,evidence:["Clock record"],qualifiers:[]};
    const near=expect(intent,slide(claim,text("Clock record",32,145)),"pass");
    const far=expect(intent,slide(claim,text("Clock record",730,145)),"pass");
    const linked=expect(intent,{...slide(claim,text("Clock record",730,145)),
      marks:[{kind:"connector",box:box(190,110,541,48),endpoints:[{x:190,y:110},{x:731,y:158}]}]},"pass");
    assert(far.risk>near.risk&&far.risk>linked.risk);
    const normal=expect(source,slide(claim,except),"pass");
    const faint=expect(source,slide(claim,{...except,contrast:2.2}),"pass");
    assert(faint.risk>normal.risk);
  });
  test("matching a series is exact even if another series name shares a suffix",()=>{
    const intent={...source,purpose:"comparison",primary:["York"],forbidden:["New York"],qualifiers:[]};
    const cells=[text("New York",10,40,{kind:"cell"}),text("York",10,130,{kind:"cell",size:42})];
    expect(intent,slide(...cells),"pass");
    expect(intent,slide(cells[0]),"unknown","primary-unobserved");
  });
}

// Call from a blank Chromium page after loading the two production exports.
export function runVisibleStructureProbes(api=globalThis.surfaceProbeApi){
  const root=document.createElement("section");
  root.style.cssText="position:relative;width:920px;height:450px;overflow:hidden;background:white;color:#222;font:22px/1.2 sans-serif";
  document.body.append(root);
  const claim={purpose:"claim",status:"resolved",primary:["The review lasts 7 days"],peers:[],
    qualifiers:["Except urgent cases"],forbidden:["The request lasts 2 days"]};
  const seen={};
  const observe=()=>api.visibleStructure(root);
  const check=(name,intent,status,reason)=>{
    const v=observe(),receipt=api.slideVerdict(intent,v);
    seen[name]=[receipt.status,receipt.reasons];
    if(receipt.status!==status||reason&&!receipt.reasons.includes(reason))
      throw new Error(name+" "+JSON.stringify({receipt,v}).slice(0,3500));
  };
  try {
    root.innerHTML='<div style="position:absolute;top:55px;left:20px;font-size:28px">The review <strong>lasts</strong> 7 days</div>'+
      '<div style="position:absolute;top:101px;left:20px">Except urgent cases</div>'+
      '<div style="position:absolute;top:55px;left:550px">The request lasts 2 days</div>';
    const [main,note,other]=root.children;
    check("inline",claim,"pass");
    const before=JSON.stringify(observe());
    main.setAttribute("data-intent","unrelated"); other.setAttribute("data-focus","true");
    if(before!==JSON.stringify(observe()))throw new Error("Metadata changed measured paint");
    root.style.color="white";root.style.background="#141414";
    check("dark",claim,"pass");
    root.style.color="#222";root.style.background="white";
    note.style.left="550px";
    check("misbound",claim,"violation","qualifier-misbound");
    note.style.left="20px";
    note.style.opacity="0";
    check("transparent",claim,"violation","qualifier-missing");
    note.style.opacity="1";
    note.style.color="white";
    check("unreadable",claim,"violation");
    note.style.color="#222";
    note.style.width="60px"; note.style.whiteSpace="nowrap"; note.style.overflow="hidden";
    check("clipped",claim,"violation");
    note.style.width="auto"; note.style.overflow="visible";
    const cover=document.createElement("div");
    cover.style.cssText="position:absolute;left:10px;top:98px;width:270px;height:40px;background:#fff;z-index:3";
    root.append(cover);
    check("covered",claim,"violation");
    cover.remove();
    other.style.cssText+=";font-size:42px;font-weight:900;left:380px";
    check("rival",claim,"violation","competing-focus");
    const neutral={...claim,primary:[],peers:["서울","부산"],qualifiers:[],forbidden:[],purpose:"trend"};
    root.innerHTML='<table><tr><td>서울</td><td>부산</td></tr></table>';
    check("table",{...neutral,purpose:"lookup"},"pass");
    check("labels-without-periods",neutral,"unknown","trend-evidence-unobserved");
    root.querySelector("td").style.fontSize="48px";
    check("unequal-table",neutral,"violation","unequal-peers");
    const panel=(name,x,a,b)=>'<g transform="translate('+x+' 0)"><text x="60" y="34">'+name+'</text>'+
      '<text x="50" y="55" text-anchor="end">60</text><text x="50" y="155" text-anchor="end">10</text>'+
      '<text x="60" y="174">Jan</text><text x="290" y="174" text-anchor="end">Mar</text>'+
      '<path d="M60 50L290 50" stroke="gray"/><path d="M60 150L290 150" stroke="gray"/>'+
      '<path d="M60 '+a+'L290 '+b+'" stroke="navy" stroke-width="3"/>'+
      '<circle cx="60" cy="'+a+'" r="5"/><circle cx="290" cy="'+b+'" r="5"/></g>';
    root.innerHTML='<svg viewBox="0 0 700 220" width="850" style="font:16px sans-serif">'+
      panel("서울",0,130,80)+panel("부산",350,75,115)+'</svg>';
    check("equal-charts",neutral,"pass");
    if(observe().plots?.length!==2)throw new Error("Both panels must be measured");
    const svg=root.querySelector("svg");
    svg.querySelectorAll("path")[2].style.strokeWidth="9px";
    check("swapped-trace",neutral,"violation","unequal-peers");
    svg.querySelectorAll("path")[2].style.strokeWidth="3px";
    const answer={...neutral,primary:["부산"],peers:[],forbidden:["서울"],window:"all",direction:"down"};
    const second=svg.children[1];
    second.firstElementChild.style.cssText="font-size:20px;font-weight:850";
    const trace=second.querySelectorAll("path")[2];
    trace.style.strokeWidth="5.5px";
    for(const dot of second.querySelectorAll("circle"))dot.setAttribute("r","7");
    check("focused-chart",answer,"pass");
    trace.style.stroke="transparent";
    check("unpainted-trace",answer,"violation","incomplete-trace");
    trace.style.stroke="navy";
    second.querySelector("circle").style.fill="transparent";
    check("unpainted-dot",answer,"violation");
    return seen;
  }finally{root.remove();}
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)await unitTests();
