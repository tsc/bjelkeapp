// Standardmål for limtre (leverandørkatalog) og heltre (dimensions.json), samlet i ett grensesnitt.
import { dimensionsData } from '../materials';
import type { MaterialType } from '../materials/schema';
import { findCatalogSection, glulamCatalog, membersLabel } from './catalog';

export type StandardSection = {
  b: number;
  h: number;
  /** Bredder ved sammensatt limtre, f.eks. [90, 115]. */
  members: number[];
  /** Lagervare (bare kjent for limtre). */
  stock?: boolean;
  nobb?: string[];
};

/** Alle standardtverrsnitt for materialtypen. */
export function standardSections(type: MaterialType): StandardSection[] {
  if (type === 'solid') return dimensionsData.solid.map(([b, h]) => ({ b, h, members: [b] }));
  if (type === 'glulam') return glulamCatalog;
  return [];
}

/** Totalbredder (stigende) med foretrukket sammensetning. */
export function standardWidths(
  type: MaterialType,
): { b: number; members: number[]; label: string }[] {
  const seen = new Map<number, number[]>();
  for (const s of standardSections(type)) {
    const prev = seen.get(s.b);
    if (!prev || s.members.length < prev.length) seen.set(s.b, s.members);
  }
  return [...seen]
    .sort(([a], [b]) => a - b)
    .map(([b, members]) => ({
      b,
      members,
      label: membersLabel(members) ? `${b} (${membersLabel(members)})` : `${b}`,
    }));
}

/** Høyder (stigende) som finnes for en totalbredde. */
export function standardHeights(type: MaterialType, b: number): StandardSection[] {
  const byH = new Map<number, StandardSection>();
  for (const s of standardSections(type).filter((s) => s.b === b)) {
    if (!byH.has(s.h)) byH.set(s.h, preferred(type, s.b, s.h) ?? s);
  }
  return [...byH.values()].sort((x, y) => x.h - y.h);
}

/** Bredder (stigende) som finnes for en høyde. */
export function standardWidthsForHeight(type: MaterialType, h: number): StandardSection[] {
  const byB = new Map<number, StandardSection>();
  for (const s of standardSections(type).filter((s) => s.h === h)) {
    if (!byB.has(s.b)) byB.set(s.b, preferred(type, s.b, s.h) ?? s);
  }
  return [...byB.values()].sort((x, y) => x.b - y.b);
}

/** Alle sammensetninger for b×h (bare limtre har flere). */
export function compositions(type: MaterialType, b: number, h: number): StandardSection[] {
  return standardSections(type).filter((s) => s.b === b && s.h === h);
}

/** Foretrukket tverrsnitt for b×h: oppgitt sammensetning hvis den finnes, ellers færrest deler og lagervare. */
export function preferred(
  type: MaterialType,
  b: number,
  h: number,
  members?: number[],
): StandardSection | undefined {
  if (type === 'glulam') return findCatalogSection(b, h, members);
  return standardSections(type).find((s) => s.b === b && s.h === h);
}
