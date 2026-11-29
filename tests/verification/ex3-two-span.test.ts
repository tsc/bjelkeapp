// Verifikasjon 3: GL24h 115×315, kontinuerlig over 2 spenn à 4,8 m, uten egenvekt.
// G = 1,0 kN/m, Q_B (kontor) = 2,0 kN/m med mønsterlast. Klimaklasse 1.
// Håndberegning med tremomentligningen inkludert skjærdeformasjon:
//   θ fra M_B i et spenn: M_B·(L/3EI + 1/(L·κGA)), θ fra jevn last: qL³/24EI.
import { describe, expect, it } from 'vitest';
import { analyzeBeam } from '../../src/core/beam';
import type { Beam } from '../../src/core/model';
import { check, rel, TOL } from './helpers';

const L = 4800;
const beam: Beam = {
  id: 'v3',
  name: 'V3',
  material: 'GL24h',
  section: { b: 115, h: 315 },
  system: { kind: 'twoSpan', L1: L, L2: L },
  supports: [{ length: 100 }, { length: 150 }, { length: 100 }],
  selfWeight: false,
  lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
  loads: [
    { id: 'g', category: 'G', loads: [{ kind: 'line', q: 1.0 }] },
    { id: 'q', category: 'Q_B', loads: [{ kind: 'line', q: 2.0 }] },
  ],
};
const a = analyzeBeam(beam);

const b = 115,
  h = 315;
const EI = (11500 * b * h ** 3) / 12;
const GAs = (5 / 6) * 650 * b * h;

function twoSpan(q1: number, q2: number) {
  const flex = 2 * (L / (3 * EI) + 1 / (L * GAs));
  const MB = ((q1 + q2) * L ** 3) / (24 * EI) / flex; // hogging, positiv verdi
  const RA = (q1 * L) / 2 - MB / L;
  const RB = (q1 * L) / 2 + (q2 * L) / 2 + (2 * MB) / L;
  const RC = (q2 * L) / 2 - MB / L;
  const Mspan1 = RA ** 2 / (2 * q1);
  return { MB, RA, RB, RC, Mspan1 };
}

const gd = 1.2 * 1.0;
const qd = 1.5 * 2.0;
const full = twoSpan(gd + qd, gd + qd);
const pattern = twoSpan(gd + qd, gd);

describe('Verifikasjon 3: 2 spenn GL24h 115×315', () => {
  it('fullt belastet: støttemoment og midtreaksjon', () => {
    const c = a.combos.find((c) => c.combo.label === 'ULS-6.10b: 1,2G + 1,5Q_B')!;
    const iB = a.solver.nodeAt(L);
    expect(rel(-c.r.M[iB], full.MB)).toBeLessThan(TOL);
    expect(rel(c.r.R[1], full.RB)).toBeLessThan(TOL);
    expect(rel(c.r.R[0], full.RA)).toBeLessThan(TOL);
  });

  it('skjærdeformasjon gir litt mindre støttemoment enn −qL²/8', () => {
    const q = gd + qd;
    expect(full.MB).toBeLessThan((q * L * L) / 8);
    expect(rel(full.MB, (q * L * L) / 8)).toBeLessThan(0.03);
  });

  it('mønsterlast: Q bare på spenn 1 gir maks feltmoment', () => {
    const c = a.combos.find((c) => c.combo.label === 'ULS-6.10b: 1,2G + 1,5Q_B [Q på spenn 1]')!;
    const M1 = Math.max(...Array.from(c.r.M).slice(0, a.solver.nodeAt(L) + 1));
    expect(rel(M1, pattern.Mspan1)).toBeLessThan(TOL);
    expect(rel(c.r.R[0], pattern.RA)).toBeLessThan(TOL);
    expect(pattern.Mspan1).toBeGreaterThan(twoSpan(gd + qd, gd + qd).Mspan1);
  });

  it('bøyning styres av største |M| over alle kombinasjoner', () => {
    const Mmax = Math.max(full.MB, pattern.Mspan1);
    const kh = (600 / h) ** 0.1;
    const eta = Mmax / ((b * h * h) / 6) / (kh * ((0.8 * 24) / 1.15));
    expect(rel(check(a, 'bending').utilization, eta)).toBeLessThan(TOL);
  });

  it('midtopplegg: maks reaksjon og kc90 = 1,75', () => {
    const F = full.RB;
    const eta = F / (b * (150 + 60)) / (1.75 * ((0.8 * 2.5) / 1.15));
    const bearing = check(a, 'bearing');
    const s = bearing.steps.find((s) => s.id === 'bearing-2-eta')!;
    expect(rel(s.value, eta)).toBeLessThan(TOL);
  });

  it('G gunstig gir minste endereaksjon', () => {
    const fav = a.combos.filter(
      (c) => c.combo.label.includes('G gunstig') && c.combo.pattern === 'span2',
    );
    const minRA = Math.min(...fav.map((c) => c.r.R[0]));
    const expected = twoSpan(1.0, 1.0 + qd).RA;
    expect(rel(minRA, expected)).toBeLessThan(TOL);
  });

  it('egenfrekvens like spenn = fritt opplagt ett spenn (med skjær)', () => {
    const m = (1.0 + 0.3 * 2.0) / 9810;
    const s = EI / GAs;
    const f =
      ((Math.PI / (2 * L * L)) * Math.sqrt(EI / m)) / Math.sqrt(1 + (Math.PI ** 2 * s) / L ** 2);
    const fe = check(a, 'vibration').steps.find((s) => s.id === 'vib-f1-fe')!.value;
    expect(rel(fe, f)).toBeLessThan(TOL);
  });

  it('kipping er ikke aktuelt når trykkranden er avstivet', () => {
    expect(check(a, 'ltb').utilization).toBe(0);
  });
});
