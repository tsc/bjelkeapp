import { analyzeBeam, defaultSettings } from './beam';
import { dimensionsData, getMaterial } from './materials';
import type { Beam, ProjectSettings } from './model';
import {
  standardHeights,
  standardWidths,
  standardWidthsForHeight,
  type StandardSection,
} from './sections/standard';

export type Lock = 'width' | 'height';

/** Største utnyttelse over alle kontroller. */
export function maxUtilization(beam: Beam, settings: ProjectSettings = defaultSettings): number {
  return Math.max(...analyzeBeam(beam, settings).checks.map((c) => c.utilization));
}

type Hit = {
  section: StandardSection;
  maxEta: number;
  governing: string;
  /** Største nødvendige opplegglengde (mm) når trykk ⊥ holdes utenfor; null = over 1000 mm. */
  minBearingLength?: number | null;
};

/** Kontrollene som teller i forslaget. */
const counted = <T extends { id: string }>(checks: T[], ignoreBearing: boolean): T[] =>
  ignoreBearing ? checks.filter((c) => c.id !== 'bearing') : checks;

const withSection = (beam: Beam, s: StandardSection): Beam => ({
  ...beam,
  section: { b: s.b, h: s.h, members: s.members.length > 1 ? s.members : undefined },
});

function firstThatWorks(
  beam: Beam,
  candidates: StandardSection[],
  settings: ProjectSettings,
  ignoreBearing = false,
): Hit | undefined {
  for (const s of candidates) {
    try {
      const a = analyzeBeam(withSection(beam, s), settings);
      const worst = counted(a.checks, ignoreBearing).reduce((x, y) =>
        y.utilization > x.utilization ? y : x,
      );
      if (worst.utilization > 1) continue;
      const hit: Hit = { section: s, maxEta: worst.utilization, governing: worst.title };
      if (ignoreBearing) {
        const lengths = Object.values(a.checks.find((c) => c.id === 'bearing')?.values ?? {});
        hit.minBearingLength = lengths.some((l) => l === undefined)
          ? null
          : Math.max(...(lengths as number[]));
      }
      return hit;
    } catch {
      // ugyldig geometri for dette tverrsnittet, prøv neste
    }
  }
  return undefined;
}

/** Høyder utover standardlista for limtre (etter avtale), som tverrsnitt uten lagerstatus. */
function customHeights(beam: Beam, after: number): StandardSection[] {
  const c = dimensionsData.glulam.customHeights;
  if (!c) return [];
  const members = standardWidths('glulam').find((w) => w.b === beam.section.b)?.members ?? [
    beam.section.b,
  ];
  const out: StandardSection[] = [];
  const start = Math.ceil((after + 1) / c.step) * c.step;
  for (let h = start; h <= c.max; h += c.step)
    out.push({ b: beam.section.b, h, members, stock: false });
  return out;
}

/**
 * Minste standardhøyde med låst bredde der alle kontroller har η ≤ 1.
 * Limtre: høyder i leverandørkatalogen for bredden (også sammensatte). Heltre: standarddimensjoner.
 */
export function findMinimumHeight(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
): StandardSection | undefined {
  const type = getMaterial(beam.material).type;
  return firstThatWorks(beam, standardHeights(type, beam.section.b), settings)?.section;
}

/** Minste standardbredde med låst høyde der alle kontroller har η ≤ 1. */
export function findMinimumWidth(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
): StandardSection | undefined {
  const type = getMaterial(beam.material).type;
  return firstThatWorks(beam, standardWidthsForHeight(type, beam.section.h), settings)?.section;
}

export type ProposalOptions = {
  /** Ta med limtrehøyder utover standardlista (bare med låst bredde). */
  extendedHeights?: boolean;
  /** Hold trykk ⊥ ved opplegg utenfor og oppgi nødvendig opplegglengde i stedet. */
  ignoreBearing?: boolean;
};

export type Proposal =
  | {
      ok: true;
      section: StandardSection;
      maxEta: number;
      /** Kontrollen som har størst utnyttelse med forslaget. */
      governing: string;
      /** Høyden er utenfor standardlista. */
      custom: boolean;
      /** Samme mål som bjelken har nå. */
      unchanged: boolean;
      /** Med ignoreBearing: største nødvendige opplegglengde (mm); null = over 1000 mm. */
      minBearingLength?: number | null;
    }
  | { ok: false; reason: string };

/** Foreslå minste mål som går, med låst bredde (finn høyde) eller låst høyde (finn bredde). */
export function proposeSection(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
  lock: Lock,
  opts: ProposalOptions = {},
): Proposal {
  let type;
  try {
    type = getMaterial(beam.material).type;
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) };
  }
  const { b, h } = beam.section;
  let candidates: StandardSection[];
  if (lock === 'width') {
    candidates = standardHeights(type, b);
    if (opts.extendedHeights && type === 'glulam') {
      const maxStd = Math.max(0, ...candidates.map((c) => c.h));
      candidates = [...candidates, ...customHeights(beam, maxStd)];
    }
    if (candidates.length === 0)
      return { ok: false, reason: `Ingen standardhøyder for bredde ${b} mm.` };
  } else {
    candidates = standardWidthsForHeight(type, h);
    if (candidates.length === 0)
      return { ok: false, reason: `Ingen standardbredder for høyde ${h} mm.` };
  }
  const hit = firstThatWorks(beam, candidates, settings, opts.ignoreBearing);
  if (!hit) {
    const largest = candidates.reduce((x, y) => (y.b * y.h > x.b * x.h ? y : x));
    const range =
      lock === 'width'
        ? `Ingen høyde opp til ${largest.h} mm går med bredde ${b} mm.`
        : `Ingen bredde opp til ${largest.b} mm går med høyde ${h} mm.`;
    let why = '';
    try {
      const a = analyzeBeam(withSection(beam, largest), settings);
      const worst = counted(a.checks, !!opts.ignoreBearing).reduce((x, y) =>
        y.utilization > x.utilization ? y : x,
      );
      const tip = worst.id === 'bearing' ? ' Øk opplegglengden, eller hold trykk ⊥ utenfor.' : '';
      why = ` ${worst.title} styrer (η = ${worst.utilization.toFixed(2).replace('.', ',')} ved ${largest.b}×${largest.h}).${tip}`;
    } catch {
      // ingen forklaring
    }
    return { ok: false, reason: range + why };
  }
  const std = standardHeights(type, hit.section.b).some((s) => s.h === hit.section.h);
  return {
    ok: true,
    ...hit,
    custom: !std,
    unchanged: hit.section.b === b && hit.section.h === h,
  };
}

/** Bjelken med foreslått tverrsnitt. */
export function applyProposal(beam: Beam, p: Proposal): Beam {
  return p.ok ? withSection(beam, p.section) : beam;
}
