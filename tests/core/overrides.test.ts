import { describe, expect, it } from 'vitest';
import { analyzeBeam } from '../../src/core/beam';
import { naData } from '../../src/core/materials';
import { applyOverrides, listOverrides } from '../../src/core/overrides';
import type { Beam } from '../../src/core/model';

const beam: Beam = {
  id: 'p',
  name: 'P',
  material: 'GL30c',
  section: { b: 140, h: 405 },
  system: { kind: 'simple', L: 5000 },
  selfWeight: false,
  lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
  loads: [
    { id: 'g', category: 'G', loads: [{ kind: 'line', q: 1 }] },
    { id: 's', category: 'S', loads: [{ kind: 'line', q: 4 }] },
    { id: 'q', category: 'Q_A', loads: [{ kind: 'line', q: 2 }] },
  ],
};

describe('overstyring av ψ-faktorer', () => {
  it('endrer ikke standardverdiene', () => {
    const na = applyOverrides(naData, { psi: { S: { psi0: 0.6 } } });
    expect(na.psi.S.psi0).toBe(0.6);
    expect(na.psi.S.psi2).toBe(naData.psi.S.psi2);
    expect(naData.psi.S.psi0).toBe(0.7);
  });

  it('lister bare verdier som avviker', () => {
    expect(listOverrides(naData, { psi: { S: { psi0: 0.7, psi2: 0.4 } } })).toEqual([
      { category: 'S', key: 'psi2', standard: 0.2, value: 0.4 },
    ]);
  });

  it('brukes i kombinasjonene og gir advarsel med begrunnelse', () => {
    const a = analyzeBeam({
      ...beam,
      overrides: { psi: { S: { psi0: 0.6 } }, reason: 'Prosjektkrav' },
    });
    const labels = a.combos.map((c) => c.combo.label);
    expect(labels).toContain('ULS-6.10b: 1,2G + 0,9S + 1,5Q_A');
    const c = a.combos.find((c) => c.combo.label === 'ULS-6.10b: 1,2G + 0,9S + 1,5Q_A')!;
    expect(c.combo.terms.find((t) => t.caseId === 's')?.formula).toBe('γQ·ψ0 = 1,5·0,6');
    expect(a.warnings.join(' ')).toContain('S ψ0 = 0,6 (standard 0,7). Begrunnelse: Prosjektkrav');
  });

  it('advarer når begrunnelse mangler', () => {
    const a = analyzeBeam({ ...beam, overrides: { psi: { Q_A: { psi2: 0.5 } } } });
    expect(a.warnings.join(' ')).toContain('Mangler begrunnelse');
  });
});

describe('formler i kombinasjonsleddene', () => {
  it('viser γ og ψ', () => {
    const a = analyzeBeam(beam);
    const c = a.combos.find((c) => c.combo.label === 'ULS-6.10b: 1,2G + 1,5S + 1,05Q_A')!;
    expect(c.combo.terms.map((t) => t.formula)).toEqual([
      'ξ·γG = 1,2',
      'γQ = 1,5',
      'γQ·ψ0 = 1,5·0,7',
    ]);
    const fin = a.combos.find((c) => c.combo.type === 'SLS-fin' && c.combo.leading === 's')!;
    expect(fin.combo.terms.map((t) => t.formula)).toEqual([
      '1 + kdef = 1 + 0,6',
      '1 + ψ2·kdef = 1 + 0,2·0,6',
      'ψ0 + ψ2·kdef = 0,7 + 0,3·0,6',
    ]);
  });
});
