import type { SetupStage } from "./github";

export function wizardPanel(root: HTMLElement, step:"choose"|"review"|"publish") {
  const pane = root.createDiv("asu-wizard");
  pane.dataset.wizard = step;
  const steps = pane.createDiv("asu-wiz-steps");
  const index = ["choose","review","publish"].indexOf(step);
  ["저장소 선택","설치 확인","게시 권한"].forEach((name,i)=>{
    const item = steps.createSpan({text:(i<index?"✓ ":String(i+1)+" ")+name});
    if (i===index) item.setAttribute("aria-current","step");
  });
  return pane;
}

export function githubLink(parent:HTMLElement, kind:string, text:string, href?:string) {
  const link = parent.createEl("a",{text,attr:{"data-link":kind,target:"_blank",rel:"noopener noreferrer"}});
  if (href) link.href=href;
  return link;
}

export function progressList(parent:HTMLElement) {
  const list=parent.createDiv("asu-wiz-progress");
  const labels = {account:"GitHub 계정",repository:"공개 저장소",pages:"GitHub Pages",studio:"웹 편집기와 표지"};
  const rows=(Object.keys(labels) as SetupStage[]).map(stage=>{
    const el=list.createDiv();
    el.createSpan({text:labels[stage]});
    return {stage, value:el.createEl("small",{text:"대기"})};
  });
  return (stage:SetupStage, failed=false)=>{
    const current=rows.findIndex(r=>r.stage===stage);
    rows.forEach(({value},i)=>{
      value.textContent=i<current?"✓ 확인":i>current?"대기":failed?"확인 필요":"진행 중";
      value.dataset.state=i===current?failed?"error":"active":"";
    });
  };
}

export async function keyId(value:string) {
  const hash=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  return "asu-setup-" + Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,"0")).join("");
}
