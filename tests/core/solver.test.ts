import { describe, expect, it } from 'vitest';
import { BeamSolver } from '../../src/core/analysis';
import { gMm } from '../../src/core/units';

const EI = 11000 * 31_049_568; // C24 48×198
const L = 4000;
const rel = (a: number, b: number) => Math.abs(a - b) / Math.abs(b);
const maxAbs = (a: Float64Array) => Math.max(...Array.from(a, Math.abs));

describe('fritt opplagt bjelke (Euler–Bernoulli)', () => {
  const s = new BeamSolver({ supports: [0, L], EI, GAs: Infinity });
  const q = 2.5;
  const r = s.solve({ lines: [{ q, x1: 0, x2: L }], points: [] });

  it('M = qL²/8 og R = qL/2', () => {
    expect(rel(maxAbs(r.M), (q * L * L) / 8)).toBeLessThan(1e-9);
    expect(rel(r.R[0], (q * L) / 2)).toBeLessThan(1e-9);
    expect(rel(r.R[1], (q * L) / 2)).toBeLessThan(1e-9);
  });

  it('w = 5qL⁴/(384EI)', () => {
    expect(rel(maxAbs(r.v), (5 * q * L ** 4) / (384 * EI))).toBeLessThan(1e-9);
  });

  it('punktlast midt: M = PL/4, w = PL³/(48EI)', () => {
    const P = 5000;
    const p = s.solve({ lines: [], points: [{ P, x: L / 2 }] });
    expect(rel(maxAbs(p.M), (P * L) / 4)).toBeLessThan(1e-9);
    expect(rel(maxAbs(p.v), (P * L ** 3) / (48 * EI))).toBeLessThan(1e-9);
    // Skjærsprang under lasten
    const i = s.nodeAt(L / 2);
    expect(p.VL[i] - p.VR[i]).toBeCloseTo(P, 6);
  });

  it('delvis linjelast gir riktig reaksjon', () => {
    const s2 = new BeamSolver({ supports: [0, L], EI, GAs: Infinity, extraPoints: [1000, 2500] });
    const p = s2.solve({ lines: [{ q: 2, x1: 1000, x2: 2500 }], points: [] });
    const F = 2 * 1500;
    const xc = 1750;
    expect(p.R[0]).toBeCloseTo((F * (L - xc)) / L, 6);
    expect(p.R[1]).toBeCloseTo((F * xc) / L, 6);
  });
});

describe('Timoshenko: skjærdeformasjon', () => {
  it('w = 5qL⁴/(384EI) + qL²/(8κGA)', () => {
    const GAs = (5 / 6) * 690 * 48 * 198;
    const s = new BeamSolver({ supports: [0, L], EI, GAs });
    const q = 2.5;
    const r = s.solve({ lines: [{ q, x1: 0, x2: L }], points: [] });
    const w = (5 * q * L ** 4) / (384 * EI) + (q * L * L) / (8 * GAs);
    expect(rel(maxAbs(r.v), w)).toBeLessThan(1e-9);
  });
});

describe('kontinuerlig bjelke over 2 like spenn (Euler–Bernoulli)', () => {
  const s = new BeamSolver({ supports: [0, L, 2 * L], EI, GAs: Infinity });
  const q = 3;
  const r = s.solve({ lines: [{ q, x1: 0, x2: 2 * L }], points: [] });

  it('støttemoment −qL²/8 og midtreaksjon 1,25qL', () => {
    expect(rel(r.M[s.nodeAt(L)], (-q * L * L) / 8)).toBeLessThan(1e-9);
    expect(rel(r.R[1], 1.25 * q * L)).toBeLessThan(1e-9);
    expect(rel(r.R[0], 0.375 * q * L)).toBeLessThan(1e-9);
  });

  it('feltmoment 9qL²/128', () => {
    expect(rel(Math.max(...r.M), (9 * q * L * L) / 128)).toBeLessThan(1e-3);
  });

  it('ulike spenn: likevekt', () => {
    const s2 = new BeamSolver({
      supports: [0, 3000, 7500],
      EI,
      GAs: Infinity,
      extraPoints: [5000],
    });
    const p = s2.solve({ lines: [{ q, x1: 0, x2: 7500 }], points: [{ P: 4000, x: 5000 }] });
    expect(p.R.reduce((a, b) => a + b, 0)).toBeCloseTo(q * 7500 + 4000, 6);
  });
});

describe('egenfrekvens', () => {
  it('fritt opplagt: f1 = π/(2L²)·√(EI/m)', () => {
    const s = new BeamSolver({ supports: [0, L], EI, GAs: Infinity });
    const q = 1.0; // N/mm
    const { f } = s.firstFrequency({ lines: [{ q, x1: 0, x2: L }], points: [] }, gMm);
    const m = q / gMm;
    expect(rel(f, (Math.PI / (2 * L * L)) * Math.sqrt(EI / m))).toBeLessThan(1e-4);
  });

  it('2 like spenn: f1 lik fritt opplagt ett spenn (antisymmetrisk mode)', () => {
    const s = new BeamSolver({ supports: [0, L, 2 * L], EI, GAs: Infinity });
    const q = 1.0;
    const { f } = s.firstFrequency({ lines: [{ q, x1: 0, x2: 2 * L }], points: [] }, gMm);
    expect(rel(f, (Math.PI / (2 * L * L)) * Math.sqrt(EI / (q / gMm)))).toBeLessThan(1e-4);
  });
});
