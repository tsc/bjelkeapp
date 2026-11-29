import type { Beam } from '../core/model';
import { ALL_GROUPS, CHECK_GROUPS, type CheckGroup, type Proposal } from '../core/optimize';

/** Forslag per bjelke. Bjelkeobjektet er med, så et forslag blir foreldet når bjelken endres. */
export type ProposalEntry = { beam: Beam; p: Proposal; groups: CheckGroup[] };
export type Proposals = Map<string, ProposalEntry>;

/** Gjeldende forslag for bjelken, eller undefined hvis bjelken er endret siden. */
export function currentProposal(proposals: Proposals, b: Beam): Proposal | undefined {
  const e = proposals.get(b.id);
  return e && e.beam === b ? e.p : undefined;
}

/** Tekst for kontrollgruppene forslagene er kjørt med, f.eks. «brudd» eller «alle». */
export function groupsLabel(proposals: Proposals): string {
  const keys = new Set([...proposals.values()].map((e) => [...e.groups].sort().join(',')));
  if (keys.size !== 1) return 'blandet';
  const groups = [...proposals.values()][0].groups;
  if (groups.length === ALL_GROUPS.length) return 'alle kontroller';
  return groups.map((g) => CHECK_GROUPS[g].label.toLowerCase()).join(' + ');
}
