import { analyzeBeam, defaultSettings } from './beam';
import { dimensionsData, getMaterial } from './materials';
import type { Beam, ProjectSettings } from './model';
import { catalogHeights, findCatalogSection, glulamCatalog } from './sections/catalog';

/** Største utnyttelse over alle kontroller. */
export function maxUtilization(beam: Beam, settings: ProjectSettings = defaultSettings): number {
  return Math.max(...analyzeBeam(beam, settings).checks.map((c) => c.utilization));
}

/**
 * Minste standardhøyde (med samme bredde) der alle kontroller har η ≤ 1.
 * Limtre: høyder fra leverandørkatalogen for bredden (også sammensatte bredder).
 * Heltre: standarddimensjoner med samme bredde.
 */
export function findMinimumHeight(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
): number | undefined {
  const type = getMaterial(beam.material).type;
  let heights: number[];
  if (type === 'solid')
    heights = dimensionsData.solid.filter(([b]) => b === beam.section.b).map(([, h]) => h);
  else {
    heights = catalogHeights(beam.section.b);
    if (heights.length === 0) heights = [...new Set(glulamCatalog.map((s) => s.h))];
  }
  for (const h of [...heights].sort((a, b) => a - b)) {
    const members = findCatalogSection(beam.section.b, h, beam.section.members)?.members;
    const candidate = { ...beam, section: { ...beam.section, h, members } };
    try {
      if (maxUtilization(candidate, settings) <= 1) return h;
    } catch {
      // ugyldig geometri for denne høyden, prøv neste
    }
  }
  return undefined;
}
