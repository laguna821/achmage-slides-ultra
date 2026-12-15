export type Family =
  | "flowchart"
  | "timeline"
  | "mindmap"
  | "pie"
  | "mermaid"
  | "bar";
export interface DiagramSpec {
  domain?:[number,number];
  points?:number[];
  family: Family;
  /** Disambiguates two editable assertions of the same family in one source. */
  assertion?: string;
  labels: string[];
  values?: string[];
  /** Exact subject of a quantified change, if stated before its first value. */
  measure?:string;
  /** Index of each parent in labels. Edits rename nodes without losing the tree. */
  parents?: number[];
  direction?: "LR" | "TD";
  condition?: number;
  code?: string;
}

/** The renderer projection is also used by legacy inspection tools. It is
 * never serialized as part of an automatic source relation. */
type Fact = import("../v4/evidence").RelationEvidence;
export function projectFact(f: Fact): DiagramSpec | undefined {
  if(f.status!=="confirmed")return;
  const {labels,observations:values,measure,condition} = f;
  switch(f.kind){
    case "sequence": return {family:"flowchart",direction:"LR",labels,...(f.subject?{measure:f.subject}:{}),...(condition!==undefined?{condition}:{})};
    case "hierarchy": return {family:"mindmap",labels};
    case "time": return {family:"timeline",labels,values};
    case "comparison": return {family:f.partition?"pie":"bar",labels,values,...(measure?{measure}:{})};
  }
}
export function diagramFrom(proof?: Fact | {spec?:DiagramSpec;branches?:{parent:string;children:string[]}[]}) {
  const source=proof && "kind" in proof ? projectFact(proof) : proof?.spec;
  if(source?.family!=="mindmap" || !proof?.branches?.length) return source;
  const labels=source.labels.slice();
  const parents:number[]=labels.map((_,i)=>i ? 0 : -1);
  for(const branch of proof.branches){
    const index=labels.indexOf(branch.parent);
    if(index<=0 || !branch.children.every(validLabel))return;
    for (const child of branch.children){
      if(labels.includes(child)) return;
      labels.push(child);
      parents.push(index);
    }
  }
  return {...source,labels,parents};
}

export function validLabel(s: string) {
  return /^[\p{L}\p{M}\p{N} ,.!?·%&+/_-]{1,48}$/u.test(s) && !/^end$/i.test(s);
}
function valid(labels: string[], min: number, max: number) {
  return (
    labels.length >= min &&
    labels.length <= max &&
    labels.every(validLabel) &&
    new Set(labels).size === labels.length
  );
}

/** Precision takes priority over recall. No generated facts, no statistics inferred
 * from prose and no free-form note text appended to a Mermaid program. */
export function inferDiagram(text: string): DiagramSpec | undefined {
  if (
    text.length > 320 ||
    /(?:까|나요|인가|는가|할지|을지|일지|겠지|지요)[.。\s]*$|(?:가설|가정|수\s*있|수\s*없|아직|예컨대|안\s*된다|금지|실패|않[는았을다]|라면|경우에|조건부|전제|보류)|\b(?:maybe|might|if|not|hypothesis|example)\b/iu.test(text) ||
    /[?？~≈]|(?:예시|가령|아니|미정|불확실|가능성|수도 있|하지 않|중복|대략|추정|반대|혹은|또는|예정|제외|비유|예를 들)/u.test(
      text,
    )
  )
    return;
  const t = text.trim().replace(/[.。]$/, "");
  const flow = t.replace(
    /^(?:절차|순서|단계|과정|흐름|프로세스)(?:는|은)?\s*[:：]?\s*/,
    "",
  );
  const arrows = flow.split(/\s*(?:→|->|⇒)\s*/);
  if (valid(arrows, 3, 7))
    return { family: "flowchart", direction: "LR", labels: arrows };
  const ordered = flow.match(
    /^(.+?)(?:의)?\s*순(?:서)?(?:이다|으로 진행한다|으로 진행된다|으로 처리한다)$/,
  );
  if (ordered) {
    const parts = ordered[1].split(/[,，·]\s*/);
    if (valid(parts, 3, 6))
      return { family: "flowchart", direction: "LR", labels: parts };
  }
  const condition = t.match(
    /^([\p{L} ]{2,22}?)(?:한 뒤|한 후)\s+([\p{L} ]{2,22}?)하고,?\s+([\p{L} ]{2,22}(?:되면|이면|하면))\s+([\p{L} ]{2,22}?)한다$/u,
  );
  if (condition && valid(condition.slice(1), 4, 4)) {
    return {
      family: "flowchart",
      labels: condition.slice(1),
      direction: "LR",
      condition: 2,
    };
  }
  const years = t
    .split(/(?:[,.。;]\s*|\s+그리고\s+)(?=\d{4}년)/u)
    .map((v) =>
      v.match(/^((?:1[5-9]|20)\d\d)년(?:에는|에|은|는)?\s+(.{1,40})$/),
    );
  if (
    years.length >= 2 &&
    years.length <= 6 &&
    years.every(
      (y, i) =>
        y &&
        validLabel(y[2]) &&
        (!i || Number(y[1]) > Number(years[i - 1]?.[1])),
    )
  ) {
    return {
      family: "timeline",
      labels: years.map((y) => y![2]),
      values: years.map((y) => y![1]),
    };
  }
  const tree = t.match(
    /^(.{1,24}?)(?:은|는)\s+(.+?)(?:으?로)\s*(?:나뉜다|분류된다|구성된다|구분된다)$/,
  );
  if (tree) {
    const labels = [tree[1], ...tree[2].split(/\s*[,，·]\s*/)];
    if (valid(labels, 3, 8)) return { family: "mindmap", labels };
  }
  const shares = t.match(
    /^(?:전체(?:의)?\s*)?(?:구성비|점유율|비중)(?:는|은|이|가|[:：])\s*(.+?)(?:이다|다)?$/,
  );
  if (shares) {
    const entries = shares[1]
      .split(/\s*[,，]\s*/)
      .map((v) => v.match(/^(.+?)\s+(\d{1,3}(?:\.\d{1,2})?)%$/));
    if (entries.every((e) => e && Number(e[2]) > 0)) {
      const labels = entries.map((e) => e![1]),
        values = entries.map((e) => e![2]);
      if (
        valid(labels, 2, 5) &&
        values.reduce((a, b) => a + Math.round(Number(b) * 100), 0) === 10000
      )
        return { family: "pie", labels, values };
    }
  }
}

export function program(spec: DiagramSpec) {
  const l = spec.labels;
  switch (spec.family) {
    case "flowchart":
      return (
        "flowchart " +
        spec.direction +
        "\n  " +
        l
          .map(
            (v, i) =>
              "N" +
              i +
              (spec.condition === i ? '{"' + v + '"}' : '["' + v + '"]'),
          )
          .join(" --> ")
      );
    case "timeline":
      return (
        "timeline\n" +
        l.map((v, i) => "  " + spec.values![i] + " : " + v).join("\n")
      );
    case "mindmap": {
      const rows = ["mindmap", "  root((" + l[0] + "))"];
      // Appended children can themselves become parents. Walk in source
      // order within each branch, emitting only forward, acyclic edges.
      const children = l.map(() => [] as number[]);
      for (let i = 1; i < l.length; i++) {
        const parent = spec.parents?.[i] ?? 0;
        children[parent >= 0 && parent < i && Number.isInteger(parent) ? parent : 0].push(i);
      }
      function walk(index: number, depth: number) {
        for (const child of children[index]) {
          rows.push("  ".repeat(depth) + l[child]);
          walk(child, depth + 1);
        }
      }
      walk(0, 2);
      return rows.join("\n");
    }
    case "pie":
      return (
        "pie\n" +
        l.map((v, i) => '  "' + v + '" : ' + spec.values![i]).join("\n")
      );
    default:
      return spec.code ?? "";
  }
}
