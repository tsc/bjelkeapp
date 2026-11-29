import { useState } from 'react';
import { ALL_GROUPS, type CheckGroup, type Lock, type ProposalOptions } from '../core/optimize';

/** Valgene for «Foreslå dimensjoner», felles for bjelkelisten og bjelkesiden. */
export type ProposalSettings = {
  lock: Lock;
  extendedHeights: boolean;
  notSmaller: boolean;
  maxMembers: number;
  maxWidth?: number;
  maxHeight?: number;
  groups: CheckGroup[];
};

export const DEFAULT_PROPOSAL_SETTINGS: ProposalSettings = {
  lock: 'width',
  extendedHeights: false,
  notSmaller: true,
  maxMembers: 3,
  groups: ALL_GROUPS,
};

const KEY = 'bjelkeapp:proposal-settings:v1';

function load(): ProposalSettings {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return { ...DEFAULT_PROPOSAL_SETTINGS, ...(JSON.parse(s) as Partial<ProposalSettings>) };
  } catch {
    // ingen lagring
  }
  return DEFAULT_PROPOSAL_SETTINGS;
}

/** Valgene huskes i nettleseren, så de er de samme i bjelkelisten og på bjelkesiden. */
export function useProposalSettings() {
  const [settings, setState] = useState<ProposalSettings>(load);
  const set = (s: ProposalSettings) => {
    setState(s);
    try {
      localStorage.setItem(KEY, JSON.stringify(s));
    } catch {
      // ingen lagring
    }
  };
  return [settings, set] as const;
}

export function toOptions(s: ProposalSettings): ProposalOptions {
  return {
    extendedHeights: s.extendedHeights,
    groups: s.groups,
    maxWidth: s.maxWidth,
    maxHeight: s.maxHeight,
    notSmaller: s.notSmaller,
    maxMembers: s.maxMembers,
  };
}
