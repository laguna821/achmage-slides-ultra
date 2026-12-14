import { ROLE_DATA } from "./roleData";
import { expandRoles } from "../assets/offline";
export const classes = [
  "other",
  "subject",
  "object",
  "predicate",
  "modifier",
] as const;
export function attributes(tags: string[], i: number, lang: string) {
  const key = (f: string) => {
    let h = 2166136261;
    for (let k = 0; k < f.length; k++)
      h = Math.imul(h ^ f.charCodeAt(k), 16777619);
    return h & 8191;
  };
  const a = tags[i - 2] || "^",
    b = tags[i - 1] || "^",
    v = tags[i],
    w = tags[i + 1] || "$",
    x = tags[i + 2] || "$";
  return [
    v,
    b + "/" + v,
    v + "/" + w,
    b + "/" + v + "/" + w,
    a + "/" + b + "/" + v,
    v + "/" + w + "/" + x,
    v + Math.floor((i * 4) / tags.length),
  ].flatMap((f) => [key(f), key(lang + f)]);
}
let weights: Int8Array | undefined;
export function rankRole(tags: string[], i: number, lang: string) {
  weights ??= expandRoles(Int8Array.from(atob(ROLE_DATA), (c) => c.charCodeAt(0)));
  const scores = classes.map(() => 0);
  for (const f of attributes(tags, i, lang))
    for (let c = 0; c < classes.length; c++)
      scores[c] += weights[f * classes.length + c];
  return classes[scores.indexOf(Math.max(...scores))];
}
