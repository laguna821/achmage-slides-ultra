import type { Block } from "../v2/source";
import type { Representation } from "../v3/representation";

/** Frame-local counts only. A continued table can occur in several frames.
 * No excerpt, source text, key, URL or generated label is serialized. */
export function evidenceStages(
  blocks: Block[],
  choices: (Representation | undefined)[],
  area: HTMLElement,
  offered: number,
) {
  const out = {
    accepted: 0, cross: 0, witness: 0, blocked: 0, pending: 0, unbound: 0,
    eligible: 0, approved: 0, duplicate: 0, offered,
    painted: area.querySelectorAll("[data-figure][data-auto]").length,
  };
  for (const b of blocks) for (const f of b.semantics?.relations ?? []) {
    if (f.status === "rejected") out.blocked++;
    else if (f.status === "suggested") {
      out.pending++;
      if (!f.option?.key) out.unbound++;
    } else {
      out.accepted++;
      if (f.through) out.cross++;
      if (f.witness) out.witness++;
    }
  }
  for (const c of choices) for (const option of c?.options ?? []) {
    out.eligible++;
    if (option.approved) out.approved++;
    if (option.repeated) out.duplicate++;
  }
  return out;
}
export type EvidenceStages = ReturnType<typeof evidenceStages>;
