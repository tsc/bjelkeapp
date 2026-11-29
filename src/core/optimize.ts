import { analyzeBeam, defaultSettings } from './beam';
import { getMaterial } from './materials';
import type { Beam, ProjectSettings } from './model';
import {
  standardHeights,
  standardWidthsForHeight,
  type StandardSection,
} from './sections/standard';

/** Største utnyttelse over alle kontroller. */
export function maxUtilization(beam: Beam, settings: ProjectSettings = defaultSettings): number {
  return Math.max(...analyzeBeam(beam, settings).checks.map((c) => c.utilization));
}

function firstThatWorks(
  beam: Beam,
  candidates: StandardSection[],
  settings: ProjectSettings,
): StandardSection | undefined {
  for (const s of candidates) {
    const members = s.members.length > 1 ? s.members : undefined;
    const candidate: Beam = { ...beam, section: { b: s.b, h: s.h, members } };
    try {
      if (maxUtilization(candidate, settings) <= 1) return s;
    } catch {
      // ugyldig geometri for dette tverrsnittet, prøv neste
    }
  }
  return undefined;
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
  return firstThatWorks(beam, standardHeights(type, beam.section.b), settings);
}

/** Minste standardbredde med låst høyde der alle kontroller har η ≤ 1. */
export function findMinimumWidth(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
): StandardSection | undefined {
  const type = getMaterial(beam.material).type;
  return firstThatWorks(beam, standardWidthsForHeight(type, beam.section.h), settings);
}
