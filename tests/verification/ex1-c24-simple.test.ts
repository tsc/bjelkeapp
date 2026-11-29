// Verifikasjon 1: Heltre C24 48×198, fritt opplagt L = 3,6 m.
// G = 0,6 kN/m, Q_A (bolig) = 1,2 kN/m, uten egenvekt. Klimaklasse 1, CC2. Last i overkant.
import { describe, expect, it } from 'vitest';
import { analyzeBeam } from '../../src/core/beam';
import type { Beam } from '../../src/core/model';
import { check, itor, kcrit, rel, stepValue, TOL } from './helpers';

const beam: Beam = {
  id: 'v1',
  name: 'V1',
  material: 'C24',
  section: { b: 48, h: 198 },
  system: { kind: 'simple', L: 3600 },
  supports: [{ length: 50 }, { length: 50 }],
  selfWeight: false,
  lateralRestraint: { loadPosition: 'top' },
  loads: [
    { id: 'g', category: 'G', loads: [{ kind: 'line', q: 0.6 }] },
    { id: 'q', category: 'Q_A', loads: [{ kind: 'line', q: 1.2 }] },
  ],
};
const a = analyzeBeam(beam);

// Håndberegning
const b = 48,
  h = 198,
  L = 3600;
const A = b * h,
  I = (b * h ** 3) / 12,
  W = (b * h ** 2) / 6,
  Iz = (h * b ** 3) / 12;
const E = 11000,
  G = 690,
  E05 = 7400,
  G05 = 464,
  fmk = 24,
  fvk = 4,
  fc90k = 2.5;
const gM = 1.25,
  kmod = 0.8; // Q_A middels
const qd = 1.2 * 0.6 + 1.5 * 1.2; // 6.10b, Q_A dominerende
const fmd = (kmod * fmk) / gM;

describe('Verifikasjon 1: C24 48×198, L = 3,6 m', () => {
  it('bøyning: M = qL²/8, kh = 1', () => {
    const M = (qd * L * L) / 8;
    const eta = M / W / fmd;
    expect(rel(stepValue(a, 'bending', 'bending-Md'), M)).toBeLessThan(TOL);
    expect(rel(check(a, 'bending').utilization, eta)).toBeLessThan(TOL);
    expect(check(a, 'bending').governingCombo).toBe('ULS-6.10b: 1,2G + 1,5Q_A');
  });

  it('skjær: τ = 1,5V/(kcr·b·h)', () => {
    const V = (qd * L) / 2;
    const eta = (1.5 * V) / (0.67 * b * h) / ((kmod * fvk) / gM);
    expect(rel(check(a, 'shear').utilization, eta)).toBeLessThan(TOL);
  });

  it('trykk ⊥ fiber: Aef = b(l + 30), kc90 = 1,5', () => {
    const F = (qd * L) / 2;
    const Aef = b * (50 + 30);
    const eta = F / Aef / (1.5 * ((kmod * fc90k) / gM));
    expect(rel(check(a, 'bearing').utilization, eta)).toBeLessThan(TOL);
  });

  it('kipping: ℓef = 0,9L + 2h', () => {
    const lef = 0.9 * L + 2 * h;
    const sc = (Math.PI * Math.sqrt(E05 * Iz * G05 * itor(b, h))) / (lef * W);
    const lam = Math.sqrt(fmk / sc);
    const M = (qd * L * L) / 8;
    const eta = M / W / (kcrit(lam) * fmd);
    expect(rel(stepValue(a, 'ltb', 'ltb-sigmacrit'), sc)).toBeLessThan(TOL);
    expect(rel(check(a, 'ltb').utilization, eta)).toBeLessThan(TOL);
  });

  it('nedbøyning: w = 5qL⁴/(384EI) + qL²/(8κGA)', () => {
    const w = (q: number) => (5 * q * L ** 4) / (384 * E * I) + (q * L * L) / (8 * (5 / 6) * G * A);
    const kdef = 0.6;
    const wInst = w(0.6 + 1.2);
    const wFin = w(0.6 * (1 + kdef) + 1.2 * (1 + 0.3 * kdef));
    expect(rel(stepValue(a, 'deflection', 'defl-0-inst'), wInst)).toBeLessThan(TOL);
    expect(rel(stepValue(a, 'deflection', 'defl-0-fin'), wFin)).toBeLessThan(TOL);
    expect(rel(stepValue(a, 'deflection', 'defl-0-inst-eta'), wInst / (L / 300))).toBeLessThan(TOL);
  });

  it('egenfrekvens: Timoshenko uten rotasjonstreghet', () => {
    const m = (0.6 + 0.3 * 1.2) / 9810; // t/mm
    const s = (E * I) / ((5 / 6) * G * A);
    const f =
      ((Math.PI / (2 * L * L)) * Math.sqrt((E * I) / m)) /
      Math.sqrt(1 + (Math.PI ** 2 * s) / L ** 2);
    expect(rel(stepValue(a, 'vibration', 'vib-f1-fe'), f)).toBeLessThan(TOL);
  });

  it('1 kN punktlast: w = PL³/(48EI) + PL/(4κGA)', () => {
    const w = (1000 * L ** 3) / (48 * E * I) + (1000 * L) / (4 * (5 / 6) * G * A);
    expect(rel(stepValue(a, 'vibration', 'vib-w1'), w)).toBeLessThan(TOL);
  });

  it('reaksjoner per kombinasjon', () => {
    const uls = a.combos.find((c) => c.combo.label === 'ULS-6.10b: 1,2G + 1,5Q_A')!;
    expect(rel(uls.r.R[0], (qd * L) / 2)).toBeLessThan(1e-9);
  });
});
