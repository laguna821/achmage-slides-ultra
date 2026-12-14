/** Bind observations to a common predicate and dimension before selecting
 * any encoding. Names, measurements and source numerals stay verbatim. */
type Observation = {
  owner: string;
  predicate: string;
  value: string;
  unit: string;
  field: string;
};
const measurement =
  /([+-]?(?:\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?)\s*(%|[°]?\p{L}{1,18})$/u;
const predicate =
  /\b(?:is|are|was|were|has|had|recorded|measured|reported|logged|counted|registered|processed|received|reached|averaged|took|lasted|produced|yielded|scored|totaled|totalled|completed|delivered|handled|collected|returned|used|required|contained|generated|captured|stood at)\b/giu;
const ambiguous =
  /[?？:=~≈><]|\b(?:about|roughly|up to|at least|at most|only|almost|nearly|around|either|whether|total|together|combined|approximately|over|under|above|below|between|minus|plus|another|some|any|it|they|we|he|she|these|those|this|that|per|each|increase|decrease|additional|more|less|target|expected|predicted|possible|forecast|rather|supposed|instead|probably|apparently|did|will|can|must)\b/iu;
const fold = (x: string) => x.trim().replace(/\s+/gu, " ").toLowerCase();
function bind(text: string): Observation | undefined {
  if (ambiguous.test(text)) return;
  const q = measurement.exec(text);
  if (!q || !q.index || !/\s/u.test(text[q.index - 1])) return;
  const prefix = text.slice(0, q.index).trim();
  const verbs = [...prefix.matchAll(predicate)];
  if (verbs.length !== 1) return;
  const verb = verbs[0];
  if (!prefix.endsWith(verb[0])) return;
  let owner = prefix.slice(0, verb.index).trim();
  if (!owner || /[,\d;:/]|\b(?:and|but|versus|for example)\b/iu.test(owner))
    return;
  let field = "";
  // Copulas need an explicit measure. A common unit alone does not show
  // that e.g. an expenditure and a receipt are the same measure.
  const scope = owner.split(/\s+(?:at|of|in|for|on|by)\s+/iu);
  if (scope.length === 2) {
    field = scope[0];
    owner = scope[1];
  } else if (scope.length > 2) return;
  else if (/^(?:was|is|are|were)$/iu.test(verb[0])) {
    const pos = owner.split(/['’]s\s+/u);
    if (pos.length !== 2) return;
    [owner, field] = pos;
  }
  return { owner, predicate: fold(verb[0]), unit: q[2], field, value: q[0] };
}

export function sharedObservations(sentences: string[]) {
  if (!sentences[0] || !/\d/u.test(sentences[0])) return;
  const members: Observation[] = [];
  let used = 0;
  for (const sentence of sentences) {
    const clauses = sentence.split(
      /\s*,?\s+\b(?:while|whereas|and|but)\s+|,\s+(?=\p{L})/iu,
    );
    const group = clauses.map(bind);
    if (group.some((x) => !x)) break;
    for (const p of group) {
      if (!p) return;
      const ref = members[0];
      if (
        ref &&
        (ref.predicate !== p.predicate ||
          ref.unit !== p.unit ||
          fold(ref.field) !== fold(p.field))
      )
        return;
      if (members.some((v) => fold(v.owner) === fold(p.owner))) return;
      members.push(p);
    }
    used++;
  }
  if (members.length < 2 || members.length > 7) return;
  return {
    labels: members.map((p) => p.owner),
    values: members.map((p) => p.value),
    measure: members[0].field || undefined,
    used,
  };
}
