import { analyzeBeam, defaultSettings } from './beam';
import { dimensionsData, getMaterial } from './materials';
import type { Beam, ProjectSettings } from './model';

/** Største utnyttelse over alle kontroller. */
export function maxUtilization(beam: Beam, settings: ProjectSettings = defaultSettings): number {
  return Math.max(...analyzeBeam(beam, settings).checks.map((c) => c.utilization));
}

/**
 * Minste standardhøyde (med samme bredde) der alle kontroller har η ≤ 1.
 * Limtre: lamelltrinn fra dimensions.json. Heltre: standarddimensjoner med samme bredde.
 */
export function findMinimumHeight(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
): number | undefined {
  const type = getMaterial(beam.material).type;
  const heights =
    type === 'solid'
      ? dimensionsData.solid.filter(([b]) => b === beam.section.b).map(([, h]) => h)
      : dimensionsData.glulam.heights;
  for (const h of [...heights].sort((a, b) => a - b)) {
    const candidate = { ...beam, section: { ...beam.section, h } };
    try {
      if (maxUtilization(candidate, settings) <= 1) return h;
    } catch {
      // ugyldig geometri for denne høyden, prøv neste
    }
  }
  return undefined;
}
