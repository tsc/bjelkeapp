// Skjær, NS-EN 1995-1-1 6.1.7 (6.13) og (6.13a).
import type { BeamAnalysis, ComboResult } from '../beam';
import type { CheckResult } from '../model';
import { EC5, tex } from '../report';
import { formatNumber } from '../units';
import { designStrengthStep, governing, kmodStep } from './common';

/** Største |V|. Med reduksjon ses det bort fra området innenfor h fra oppleggskant (6.1.7(3)). */
function designShear(a: BeamAnalysis, c: ComboResult): { V: number; x: number } {
  const { x } = a.solver;
  const reduce = a.beam.reduceShearNearSupport === true;
  const zones = a.supportsX.map((xs, i) => {
    const d = a.supports[i].length / 2 + a.section.h;
    return [xs - d, xs + d];
  });
  let V = 0;
  let xV = 0;
  x.forEach((xi, k) => {
    if (reduce && zones.some(([z0, z1]) => xi > z0 + 1e-6 && xi < z1 - 1e-6)) return;
    const v = Math.max(Math.abs(c.r.VL[k]), Math.abs(c.r.VR[k]));
    if (v > V) {
      V = v;
      xV = xi;
    }
  });
  if (reduce) {
    // Verdien ved sonegrensen (lineær interpolasjon mellom knuter er unødvendig: grensen er nær en knute).
    for (const [z0, z1] of zones) {
      for (const zx of [z0, z1]) {
        if (zx <= 0 || zx >= a.solver.length) continue;
        const k = x.findIndex((xi) => xi >= zx);
        if (k <= 0) continue;
        const t = (zx - x[k - 1]) / (x[k] - x[k - 1]);
        const v = Math.abs(c.r.VR[k - 1] + t * (c.r.VL[k] - c.r.VR[k - 1]));
        if (v > V) {
          V = v;
          xV = zx;
        }
      }
    }
  }
  return { V, x: xV };
}

export function shearCheck(a: BeamAnalysis): CheckResult {
  const { section, material, na } = a;
  const kcr = na.kcr;
  const bef = kcr * section.b;
  const fvd = (kmod: number) => (kmod * material.fv_k) / a.gammaM;
  const tau = (V: number) => (1.5 * V) / (bef * section.h);
  const { item: c, value: eta } = governing(
    a.uls,
    (c) => tau(designShear(a, c).V) / fvd(c.combo.kmod!),
  );
  const { V, x } = designShear(a, c);
  const kmod = c.combo.kmod!;
  return {
    id: 'shear',
    title: 'Skjær',
    utilization: eta,
    governingCombo: c.combo.label,
    notes: a.beam.reduceShearNearSupport
      ? [
          'Laster innenfor h fra oppleggskant er sett bort fra (6.1.7(3)), forenklet ved å lese V ved sonegrensen.',
        ]
      : undefined,
    steps: [
      {
        id: 'shear-Vd',
        title: 'Dimensjonerende skjærkraft',
        clause: `x = ${formatNumber(x / 1000, 3)} m`,
        formula: 'V_d = \\max |V(x)|',
        substituted: `V_d = ${tex(V / 1000)}\\ \\text{kN}`,
        value: V,
        unit: 'N',
      },
      {
        id: 'shear-bef',
        title: 'Effektiv bredde',
        clause: `${EC5} 6.1.7(2) (6.13a)`,
        formula: 'b_{ef} = k_{cr} \\cdot b',
        substituted: `b_{ef} = ${tex(kcr)} \\cdot ${tex(section.b)} = ${tex(bef)}\\ \\text{mm}`,
        value: bef,
        unit: 'mm',
      },
      {
        id: 'shear-tau',
        title: 'Skjærspenning',
        clause: `${EC5} 6.1.7`,
        formula: '\\tau_d = \\frac{1{,}5 \\cdot V_d}{b_{ef} \\cdot h}',
        substituted: `\\tau_d = \\frac{1{,}5 \\cdot ${tex(V)}}{${tex(bef)} \\cdot ${tex(section.h)}} = ${tex(tau(V))}\\ \\text{MPa}`,
        value: tau(V),
        unit: 'MPa',
      },
      kmodStep(a, c, 'shear'),
      designStrengthStep(a, 'shear-fvd', 'v', material.fv_k, kmod),
      {
        id: 'shear-eta',
        title: 'Utnyttelse',
        clause: `${EC5} 6.1.7 (6.13)`,
        formula: '\\eta = \\frac{\\tau_d}{f_{v,d}} \\leq 1',
        substituted: `\\eta = \\frac{${tex(tau(V))}}{${tex(fvd(kmod))}} = ${tex(eta)}`,
        value: eta,
        unit: '',
        utilization: eta,
      },
    ],
  };
}
