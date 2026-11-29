import type { Beam } from '../core/model';
import type { Proposal } from '../core/optimize';

/** Forslag per bjelke. Bjelkeobjektet er med, så et forslag blir foreldet når bjelken endres. */
export type ProposalEntry = { beam: Beam; p: Proposal };
export type Proposals = Map<string, ProposalEntry>;

/** Gjeldende forslag for bjelken, eller undefined hvis bjelken er endret siden. */
export function currentProposal(proposals: Proposals, b: Beam): Proposal | undefined {
  const e = proposals.get(b.id);
  return e && e.beam === b ? e.p : undefined;
}
