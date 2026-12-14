import { maps } from "./geodata";
const lookup = new Map<string, [number, number]>();
maps.forEach((m, k) =>
  m.names.forEach((names, i) =>
    names.forEach((n) => lookup.set(String(n).toLowerCase(), [k, i])),
  ),
);
for (const pair of [
  "한국 KOR",
  "대한민국 KOR",
  "미국 USA",
  "일본 JPN",
  "중국 CHN",
  "인도 IND",
  "프랑스 FRA",
  "영국 GBR",
  "호주 AUS",
  "캐나다 CAN",
  "독일 DEU",
  "브라질 BRA",
  "이집트 EGY",
  "멕시코 MEX",
  "스페인 ESP",
  "이탈리아 ITA",
  "베트남 VNM",
  "싱가포르 SGP",
  "인도네시아 IDN",
]) {
  const [label, id] = pair.split(" "),
    r = lookup.get(id.toLowerCase());
  if (r) lookup.set(label, r);
}
export function place(name: string) {
  const hit = lookup.get(name.toLowerCase());
  return hit ? String(hit[0]) : undefined;
}
export function region(name: string) {
  return lookup.get(name.toLowerCase())?.[1] ?? -1;
}
function unpack(s: string) {
  const out: number[] = [];
  let n = 0,
    base = 1;
  for (const ch of s) {
    const v =
      "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_".indexOf(
        ch,
      );
    n += base * (v & 31);
    if (v & 32) base *= 32;
    else {
      out.push(n % 2 ? -(n + 1) / 2 : n / 2);
      base = 1;
      n = 0;
    }
  }
  return out;
}
export function geography(k: number) {
  const map = maps[k],
    [step, tx, ty] = map.scale,
    a = unpack(map.arcs),
    r = unpack(map.shapes);
  const arcs: number[][][] = [],
    project = (x: number, y: number) =>
      k
        ? [24 + (x + 180) * 2.08, 21 + (90 - y) * 2.09]
        : [220 + (x - 124.5) * 47, 16 + (38.9 - y) * 68];
  for (let i = 0; i < a.length; ) {
    let x = 0,
      y = 0;
    const arc: number[][] = [];
    for (let j = a[i++]; j > 0; j--) {
      x += a[i++];
      y += a[i++];
      arc.push(
        project(tx + x * step, ty + y * step).map(
          (z) => Math.round(z * 10) / 10,
        ),
      );
    }
    arcs.push(arc);
  }
  let at = 0;
  const shapes = map.names.map((names) => {
    let d = "",
      weight = 0,
      center = [0, 0];
    for (let p = r[at++]; p > 0; p--)
      for (let b = r[at++]; b > 0; b--) {
        const ring: number[][] = [];
        for (let j = r[at++]; j > 0; j--) {
          const i = r[at++];
          ring.push(...(i < 0 ? [...arcs[~i]].reverse() : arcs[i]));
        }
        if (!ring.length) continue;
        d += "M" + ring.map((point) => point.join(",")).join("L") + "Z";
        const area = Math.abs(
          ring.reduce((s, [x, y], i) => {
            const next = ring[(i + 1) % ring.length];
            return s + x * next[1] - y * next[0];
          }, 0),
        );
        if (area > weight) {
          weight = area;
          center = [0, 1].map(
            (i) => ring.reduce((s, t) => s + t[i], 0) / ring.length,
          );
        }
      }
    return { names, d, center };
  });
  return { shapes, project };
}
