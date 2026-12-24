export const extrasStyle=`
.stage{position:relative}.stage .snap-line,.stage .drag-readout{position:absolute;z-index:8;pointer-events:none;font:600 11px/1.35 system-ui;white-space:nowrap;color:white}
.snap-line{background:#795cf9}.snap-line.caught{background:#e32672}.snap-line.x{top:0;bottom:0;width:1px}.snap-line.y{left:0;right:0;height:1px}
.snap-line small,.drag-readout{position:absolute;padding:3px 6px;background:#183c58;border-radius:4px}.snap-line.caught small{background:#ae1350}.snap-line.y small{right:0}.snap-line.x small{top:0;transform:translateX(-50%)}
.shell .tools{justify-content:flex-start;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:thin}.tools button{flex:none}
.panel:has(.edit-duo){width:min(1040px,100%);min-height:0}
.edit-duo{display:grid;grid-template-columns:minmax(0,1.4fr) minmax(290px,1fr);gap:14px;min-height:130px;overflow:auto;padding:1px}
.edit-duo>.matrix{max-height:54dvh;overflow:auto;align-self:start}
.edit-fields{display:flex;flex-direction:column;gap:10px;min-width:0;padding:3px 6px 12px 1px}.edit-fields h3{padding:8px 0 3px;border-top:1px solid var(--line);margin:0}
.edit-fields input[type=range]{min-width:80px;flex:1;accent-color:#106d76;padding:0}.edit-fields label{display:inline-flex;gap:5px;align-items:center;font-size:12px}.edit-fields input[type=number]{width:74px;padding:6px}.edit-fields input[type=text]{min-width:80px}.edit-fields input[type=color]{width:42px;padding:2px}
.edit-duo>:first-child{position:sticky;top:0;align-self:start;z-index:2}.crop-stage{display:grid;place-items:center;padding:12px;border-radius:10px;background:repeating-conic-gradient(#e1ebef 0% 25%,#f0f5f7 0% 50%) 50%/20px 20px;min-height:200px}
.crop-preview{touch-action:none;cursor:move;user-select:none;background:transparent;outline:1px dashed #137781}.crop-preview img{pointer-events:none}.cell-preview td{padding:9px;min-width:64px;border:1px solid #d0dce3;cursor:cell}
.cell-preview .chosen{outline:2px solid #0e8085;outline-offset:-2px}.cell-preview .merged{border:2px dashed #9d54ce}.range-label{color:#155c65;font-size:13px}
@container studio (max-width:720px){
.edit-duo{display:block}.edit-duo>.matrix{max-height:25dvh;background:white}.edit-duo>:first-child{max-height:30dvh;overflow:auto;background-color:white}.crop-stage{min-height:130px}.crop-preview{max-height:26dvh}.edit-fields{padding-top:10px}.shell .panel{gap:8px}
}

.shell .timeline-panel{width:min(1120px,100%);max-height:96%;align-self:end}
.time-preview{height:clamp(110px,29dvh,340px);display:grid;place-items:center;background:#192232;container-type:size;flex:none;border-radius:9px;overflow:hidden}
.time-preview .plate{width:min(100cqw,177.777cqh);pointer-events:none}.time-preview .box[hidden]{display:none}
.lanes{overflow:auto;min-height:88px;max-height:26dvh;border:1px solid #dae3e8;border-radius:8px}.tracks{min-width:400px}
.time-row{display:grid;grid-template-columns:155px minmax(140px,1fr) 88px;gap:6px;align-items:center;border-bottom:1px solid #e8eef2;padding:3px 5px}.time-row.active{background:#e6f6f6}
.shell .time-name{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;text-align:left;cursor:grab}
.time-axis{position:relative;overflow:hidden;height:32px;background:repeating-linear-gradient(90deg,#d8e6e8 0 1px,transparent 1px 10%);border-radius:5px}
.time-axis:after{content:"";position:absolute;top:0;bottom:0;left:var(--play);border-left:2px solid #e46029;pointer-events:none}
.time-block{position:absolute;inset-block:2px;min-width:18px;border-radius:5px;touch-action:none;white-space:nowrap;overflow:hidden;cursor:ew-resize;user-select:none;font-size:12px;color:white;background:#127578;line-height:28px;padding-left:5px}
.time-block.click{background:#6850a4}.time-handle{position:absolute;right:0;inset-block:0;background:#ffffff38;border-right:3px double white;width:14px}
.timeline-panel output{font-variant-numeric:tabular-nums;font-size:13px}.track-options{display:grid;gap:6px}
@container studio (max-width:720px){.time-preview{height:20dvh}.time-row{grid-template-columns:106px minmax(128px,1fr) 86px;gap:2px}.tracks{min-width:335px}.timeline-panel output{font-size:11px}.timeline-panel .grow{min-width:92px}}

.library-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(238px,100%),1fr));gap:12px;overflow:auto;min-height:120px}
.design-card{border:1px solid #dbe4ea;border-radius:12px;padding:10px;display:flex;flex-direction:column;gap:8px;min-width:0}
.design-card .sample{pointer-events:none;overflow:hidden;border:1px solid #dbe4ea;border-radius:8px}.design-card strong,.design-card small{overflow-wrap:anywhere}
.design-card>.row:last-child{margin-top:auto}.library-panel input.grow{width:120px}.library-panel>.row{flex:none}
.shell .tools{justify-content:safe center;flex-wrap:nowrap}.shell .tools>*{flex-shrink:0}
.shell .tools .brushing{position:sticky;right:0;background:#84401a;color:white;box-shadow:0 0 0 4px white}.stage.brush .box{cursor:copy}
@container studio (max-width:720px){.shell .tools{justify-content:flex-start}.shell .library-panel{padding:12px}.library-grid{display:flex;flex-direction:column}.design-card{flex:none}}

.time-scale{display:flex;justify-content:space-between;font-size:11px;font-variant-numeric:tabular-nums}.time-row.time-ruler{height:24px;color:#506579}
.time-brief,.timeline-panel:not(.has-click) .time-note{display:none}.timeline-panel.compact :is(.time-block,.time-ruler,.time-preview,.time-axis:after){display:none}
.timeline-panel.compact .time-brief{display:block;padding:6px;font-size:13px;text-align:center}.timeline-panel.compact .time-axis{background:none}
.timeline-panel.compact .lanes{max-height:46dvh}.timeline-panel.compact .tracks{width:100%!important}
@container studio (max-width:720px){.time-scale span:nth-child(even){display:none}.time-row.time-ruler{font-size:11px}.time-scale{font-size:10px}.time-note{font-size:11px}.time-preview{height:17dvh}.timeline-panel>.row:first-child{gap:4px}.timeline-panel>.row:first-child button{font-size:12px;padding:3px 7px}.timeline-panel>.row:first-child h2{font-size:14px}.timeline-panel .time-brief{font-size:11px!important}}
@media(max-height:540px){.timeline-panel .time-preview{height:110px}.timeline-panel>.row:first-child{position:sticky;top:0;background:#fff;z-index:3}.timeline-panel .lanes{flex:none}}

@container studio (max-width:720px){
  .track-options .row>select{flex:1 1 125px;min-width:123px}
  .edit-duo{display:flex;flex-direction:column;overflow:hidden;min-height:220px}
  .edit-duo>:first-child{position:static;width:100%;flex:none}
  .edit-duo>.edit-fields{min-height:96px;overflow:auto;padding-top:0}
  .time-ruler small:last-child{text-align:center}.timeline-panel>.row:first-child{position:sticky;top:0;background:white;z-index:3}
}
`;
