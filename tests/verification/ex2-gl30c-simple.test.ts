// Verifikasjon 2: Limtre GL30c 140×405, fritt opplagt L = 7,2 m, med egenvekt.
// G = 0,5 kN/m² · 3,6 m, snø S = 2,0 kN/m² · 3,6 m. Klimaklasse 1. Last i tyngdepunkt.
import { describe, expect, it } from 'vitest';
import { analyzeBeam } from '../../src/core/beam';
import type { Beam } from '../../src/core/model';
import { check, itor, kcrit, rel, stepValue, TOL } from './helpers';

const beam: Beam = {
  id: 'v2',
  name: 'V2',
  material: 'GL30c',
  section: { b: 140, h: 405 },
  system: { kind: 'simple', L: 7200 },
  supports: [{ length: 120 }, { length: 120 }],
  lateralRestraint: { loadPosition: 'centroid' },
  loads: [
    { id: 'g', category: 'G', loads: [{ kind: 'area', p: 0.0005, tributaryWidth: 3600 }] },
    { id: 's', category: 'S', loads: [{ kind: 'area', p: 0.002, tributaryWidth: 3600 }] },
  ],
};
const a = analyzeBeam(beam);

const b = 140,
  h = 405,
  L = 7200;
const A = b * h,
  W = (b * h ** 2) / 6,
  Iz = (h * b ** 3) / 12,
  I = (b * h ** 3) / 12;
const E = 13000,
  G = 650,
  E05 = 10800,
  G05 = 540,
  fmk = 30,
  fvk = 3.5;
const gM = 1.15,
  kmod = 0.9; // snø korttids
const gk = 0.5e-3 * 3600 + 430e-9 * A * 9.81; // inkl. egenvekt
const sk = 2.0e-3 * 3600;
const qd = 1.2 * gk + 1.5 * sk;
const fmd = (kmod * fmk) / gM;
const kh = Math.min((600 / h) ** 0.1, 1.1);

describe('Verifikasjon 2: GL30c 140×405, L = 7,2 m', () => {
  it('egenvekt ρmean·A·g', () => {
    expect(rel(a.selfWeightQ, 430e-9 * A * 9.81)).toBeLessThan(1e-9);
  });

  it('bøyning med kh = (600/h)^0,1', () => {
    const eta = (qd * L * L) / 8 / W / (kh * fmd);
    expect(rel(stepValue(a, 'bending', 'bending-kh'), kh)).toBeLessThan(1e-9);
    expect(rel(check(a, 'bending').utilization, eta)).toBeLessThan(TOL);
    expect(check(a, 'bending').governingCombo).toBe('ULS-6.10b: 1,2G + 1,5S');
  });

  it('skjær', () => {
    const eta = (1.5 * ((qd * L) / 2)) / (0.67 * b * h) / ((kmod * fvk) / gM);
    expect(rel(check(a, 'shear').utilization, eta)).toBeLessThan(TOL);
  });

  it('trykk ⊥ fiber: kc90 = 1,75 for limtre', () => {
    const eta = (qd * L) / 2 / (b * (120 + 30)) / (1.75 * ((kmod * 2.5) / gM));
    expect(rel(check(a, 'bearing').utilization, eta)).toBeLessThan(TOL);
  });

  it('kipping: ℓef = 0,9L', () => {
    const lef = 0.9 * L;
    const sc = (Math.PI * Math.sqrt(E05 * Iz * G05 * itor(b, h))) / (lef * W);
    const eta = (qd * L * L) / 8 / W / (kcrit(Math.sqrt(fmk / sc)) * fmd);
    expect(rel(check(a, 'ltb').utilization, eta)).toBeLessThan(TOL);
  });

  it('nedbøyning og w_fin (kdef = 0,6, ψ2,S = 0,2)', () => {
    const w = (q: number) => (5 * q * L ** 4) / (384 * E * I) + (q * L * L) / (8 * (5 / 6) * G * A);
    expect(rel(stepValue(a, 'deflection', 'defl-0-inst'), w(gk + sk))).toBeLessThan(TOL);
    expect(
      rel(stepValue(a, 'deflection', 'defl-0-fin'), w(gk * 1.6 + sk * (1 + 0.2 * 0.6))),
    ).toBeLessThan(TOL);
  });

  it('kmod velges etter kortest lastvarighet', () => {
    const gOnly = a.combos.find((c) => c.combo.label === 'ULS-6.10a: 1,35G')!;
    expect(gOnly.combo.kmod).toBe(0.6);
    const withS = a.combos.find((c) => c.combo.label === 'ULS-6.10b: 1,2G + 1,5S')!;
    expect(withS.combo.kmod).toBe(0.9);
  });
});

describe('svingningskontroll kan slås av', () => {
  it('gir η = 0 for takbjelke', () => {
    const r = analyzeBeam({ ...beam, checkVibration: false });
    expect(check(r, 'vibration').utilization).toBe(0);
  });
});
