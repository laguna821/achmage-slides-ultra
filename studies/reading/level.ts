import {idField} from "../../src/v6/document";

// The type of the stored token and the level of measurement of a field
// are independent. Use the field head, not the business term before it.
// Ambiguous ordinal / nominal fields keep the source and the manual editor.
const labels=new Set(["number","no.","no","#","№","학번","사번","군번"]);
export function nominalField(field:string){
 const text=field.normalize("NFKC").trim().toLowerCase();
 if(idField.test(text)||text.endsWith("번호")||text.endsWith("코드"))return true;
 const components=text.split(/[\s_-]+/u);
 return labels.has(components.at(-1)??"");
}
