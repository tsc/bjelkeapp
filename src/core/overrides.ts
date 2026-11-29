// Overstyring av NA-verdier (PLAN.md §8: overstyring krever begrunnelse og markeres i rapporten).
import type { LoadCategory, NAFile } from './materials/schema';

export type VariableCategory = Exclude<LoadCategory, 'G'>;
export type PsiKey = 'psi0' | 'psi1' | 'psi2';
export type PsiValues = Record<PsiKey, number>;

export type NAOverrides = {
  /** Overstyrte ψ-faktorer per lastkategori. */
  psi?: Partial<Record<VariableCategory, Partial<PsiValues>>>;
  /** Begrunnelse for overstyringene (vises i rapporten). */
  reason?: string;
};

export type OverrideEntry = {
  category: VariableCategory;
  key: PsiKey;
  standard: number;
  value: number;
};

/** NA-verdier med overstyringer lagt på. Originalen endres ikke. */
export function applyOverrides(na: NAFile, ov?: NAOverrides): NAFile {
  if (!ov?.psi) return na;
  const psi = { ...na.psi };
  for (const [cat, vals] of Object.entries(ov.psi) as [VariableCategory, Partial<PsiValues>][]) {
    if (!vals || !psi[cat]) continue;
    psi[cat] = { ...psi[cat], ...vals };
  }
  return { ...na, psi };
}

/** Liste over verdier som faktisk avviker fra standard. */
export function listOverrides(na: NAFile, ov?: NAOverrides): OverrideEntry[] {
  const out: OverrideEntry[] = [];
  for (const [cat, vals] of Object.entries(ov?.psi ?? {}) as [
    VariableCategory,
    Partial<PsiValues>,
  ][]) {
    for (const key of ['psi0', 'psi1', 'psi2'] as PsiKey[]) {
      const v = vals?.[key];
      const std = na.psi[cat]?.[key];
      if (v !== undefined && std !== undefined && v !== std)
        out.push({ category: cat, key, standard: std, value: v });
    }
  }
  return out;
}

export const psiSymbol: Record<PsiKey, string> = { psi0: 'ψ0', psi1: 'ψ1', psi2: 'ψ2' };

/** Slå sammen overstyringer: b går foran a for hver ψ-verdi. Begrunnelsene beholdes begge. */
export function mergeOverrides(a?: NAOverrides, b?: NAOverrides): NAOverrides | undefined {
  if (!a) return b;
  if (!b) return a;
  const psi: NAOverrides['psi'] = { ...a.psi };
  for (const [cat, vals] of Object.entries(b.psi ?? {}) as [
    VariableCategory,
    Partial<PsiValues>,
  ][]) {
    psi[cat] = { ...psi[cat], ...vals };
  }
  const reasons = [a.reason && `Prosjekt: ${a.reason}`, b.reason && `Bjelke: ${b.reason}`].filter(
    Boolean,
  );
  return { psi, reason: reasons.join(' ') || undefined };
}
