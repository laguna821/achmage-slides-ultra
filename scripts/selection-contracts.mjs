export {defineRules as conditions} from './decision-definitions.mjs';
// Contracts for non-chart material. Each retained block keeps its original owner.
export const structures={
 paragraph:["Explain the claim","Reading order and scope","One continuous owner","Unrelated claim or break","Merging qualifications","Contiguous text"],
 list:["Enumerate peers","Indentation, marker, ordinal","Sibling entries","No order proof for a process","Invented sequence","Original markers"],
 headings:["Compare sibling topics","Shared lead and heading depth","Common parent and comparable sections","Different parent or repeated lead","Duplicate introduction","One lead and peer columns"],
 quote:["Attribute a statement","Speaker, quotation and source","Verified attribution boundary","No cross-quote claims","Speaker confusion","Separate quotation and citation"],
 image:["Show a referenced object","Image, caption, source","Local registered image and matching caption","Missing file or contested ownership","Unrelated caption","Contained image with original caption"],
 table:["Read individual facts","Original cells and row headers","Proven rectangular grid","Merged units, totals, missing coordinates","Lossy scalar fallback","Full table with optional verified panel"],
 relation:["Explain roles and handoffs","Actor, edge direction and order","Explicit actors and directed handoff","No actor proof or unknown direction","Turning adjacency into causality","Swimlane if proved, otherwise source"],
 compound:["Compare a claim with its evidence","Primary, companion, evidence","Independent claims with local proofs","Duplicate claim or absent mandatory evidence","Counting two views as two facts","One bounded measured board"]
};
export const fields=["says","encoding","useWhen","avoidWhen","pitfalls","expression"];
export const description=v=>Object.fromEntries(fields.map((k,i)=>[k,v[i]]));
export function contracts(bindings,dictionary) {
 return bindings.map(b=>{
  const native=b.provider==="pele";
  const fallback=description([b.kind,native?"Explicit nodes and links":"Source columns with matched units",
    native?"Explicit parsed source only":"Original channel profile and rights",
    ["Missing explicit source or unsupported encoding"],["No inferred roles or missing values"],"Existing "+b.provider+" renderer"]);
  return {...b, ...b.id?dictionary[b.id]:fallback,required:native?"explicit-source":"profile, typed rights and visible source",fallback:"keep-source"};
 });
}
