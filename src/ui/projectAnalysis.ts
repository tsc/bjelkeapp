import { useMemo } from 'react';
import { analyzeProject, type ProjectAnalysis } from '../core/links';
import type { Beam, Project, ProjectSettings } from '../core/model';
import { summarizeBeam, type BeamSummary } from '../core/project';

/**
 * Beregn bare bjelker som er endret. Bjelker er uforanderlige objekter, så originalobjektet er
 * nøkkelen, sammen med innstillingene og det som kommer fra koblinger.
 */
const cache = new WeakMap<Beam, { key: string; s: BeamSummary }>();
function cached(effective: Beam, settings: ProjectSettings, original: Beam): BeamSummary {
  const key = JSON.stringify([settings, effective.linked ?? null]);
  const hit = cache.get(original);
  if (hit && hit.key === key) return hit.s;
  const s = summarizeBeam(effective, settings);
  cache.set(original, { key, s });
  return s;
}

/** Alle bjelkene i prosjektet beregnet med koblinger (reaksjon som last og Dunkerley). */
export function useProjectAnalysis(project: Project): ProjectAnalysis {
  return useMemo(() => analyzeProject(project, cached), [project]);
}
