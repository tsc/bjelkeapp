import type { BeamAnalysis } from '../../src/core/beam';

export const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
export const TOL = 0.005; // 0,5 % (PLAN.md fase 1)

export function check(a: BeamAnalysis, id: string) {
  const c = a.checks.find((c) => c.id === id);
  if (!c) throw new Error(`Mangler kontroll ${id}`);
  return c;
}

export function stepValue(a: BeamAnalysis, checkId: string, stepId: string): number {
  const s = check(a, checkId).steps.find((s) => s.id === stepId);
  if (!s) throw new Error(`Mangler steg ${stepId}`);
  return s.value;
}

/** Torsjonskonstant (Roark), samme tilnærming som i håndberegning. */
export const itor = (b: number, h: number) =>
  b ** 3 * h * (1 / 3 - 0.21 * (b / h) * (1 - b ** 4 / (12 * h ** 4)));

export function kcrit(l: number) {
  return l <= 0.75 ? 1 : l <= 1.4 ? 1.56 - 0.75 * l : 1 / l ** 2;
}
