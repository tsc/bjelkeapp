// Trykk vinkelrett på fiber ved opplegg, NS-EN 1995-1-1 6.1.5 (6.3).
import type { BeamAnalysis } from '../beam';
import type { CalcStep, CheckResult } from '../model';
import { EC5, tex } from '../report';
import { formatNumber } from '../units';
import { designStrengthStep, governing, kmodStep } from './common';

export type BearingGeometry = {
  lef: number;
  extLeft: number;
  extRight: number;
  kc90: number;
  kc90Reason: string;
};

/** Effektiv kontaktlengde og kc,90 for opplegg i. */
export function bearingGeometry(a: BeamAnalysis, i: number, length: number): BearingGeometry {
  const { na, material, section } = a;
  const ext = na.bearing.extension;
  const isEnd = i === 0 || i === a.supportsX.length - 1;
  const endDist = a.supports[i].endDistance ?? 0;
  const inner = Math.min(ext, length);
  const outer = isEnd ? Math.min(ext, length, endDist) : inner;
  const [extLeft, extRight] = i === 0 ? [outer, inner] : isEnd ? [inner, outer] : [inner, inner];
  // l1: fri avstand til nærmeste annet opplegg.
  const neighbours = [a.supportsX[i - 1], a.supportsX[i + 1]].filter(
    (v) => v !== undefined,
  ) as number[];
  const l1 = Math.min(...neighbours.map((xn) => Math.abs(xn - a.supportsX[i]))) - length;
  const d = na.kc90.discrete;
  let kc90 = na.kc90.default;
  let kc90Reason: string;
  if (material.type === 'lvl') kc90Reason = 'LVL: standardverdi';
  else if (l1 < na.kc90.minDistanceFactor * section.h)
    kc90Reason = `l1 < ${na.kc90.minDistanceFactor}h`;
  else if (length > d.maxBearingLength) kc90Reason = `l > ${d.maxBearingLength} mm`;
  else {
    kc90 = d[material.type];
    kc90Reason = `enkeltopplegg, ${material.type === 'glulam' ? 'limtre' : 'heltre'}, l1 ≥ ${na.kc90.minDistanceFactor}h`;
  }
  return { lef: length + extLeft + extRight, extLeft, extRight, kc90, kc90Reason };
}

/** Minste opplegglengde (mm, rundet opp til 5 mm) som gir η ≤ 1. */
export function minimumBearingLength(
  a: BeamAnalysis,
  i: number,
  F: number,
  fc90d: number,
): number | undefined {
  const cap = (l: number) => {
    const g = bearingGeometry(a, i, l);
    return g.kc90 * fc90d * a.section.b * g.lef;
  };
  for (let l = 5; l <= 1000; l += 5) if (cap(l) >= F) return l;
  return undefined;
}

export function bearingCheck(a: BeamAnalysis): CheckResult {
  const { section, material } = a;
  const fc90d = (kmod: number) => (kmod * material.fc90_k) / a.gammaM;
  const steps: CalcStep[] = [];
  const notes: string[] = [];
  const values: Record<string, number | undefined> = {};
  let worst = { eta: 0, combo: '' };
  a.supportsX.forEach((_, i) => {
    const length = a.supports[i].length;
    const g = bearingGeometry(a, i, length);
    const Aef = section.b * g.lef;
    const etaOf = (F: number, kmod: number) => F / Aef / (g.kc90 * fc90d(kmod));
    const { item: c, value: eta } = governing(a.uls, (c) =>
      etaOf(Math.max(c.r.R[i], 0), c.combo.kmod!),
    );
    const F = Math.max(c.r.R[i], 0);
    const kmod = c.combo.kmod!;
    const sigma = F / Aef;
    const minR = Math.min(...a.uls.map((u) => u.r.R[i]));
    if (minR < 0)
      notes.push(
        `Opplegg ${i + 1}: løft, minste reaksjon ${formatNumber(minR / 1000)} kN. Må forankres.`,
      );
    const pre = `bearing-${i + 1}`;
    steps.push(
      {
        id: `${pre}-F`,
        title: `Opplegg ${i + 1}: dimensjonerende reaksjon`,
        clause: c.combo.label,
        formula: 'F_{c,90,d} = R_{d,\\max}',
        substituted: `F_{c,90,d} = ${tex(F / 1000)}\\ \\text{kN}`,
        value: F,
        unit: 'N',
      },
      {
        id: `${pre}-Aef`,
        title: `Opplegg ${i + 1}: effektivt kontaktareal`,
        clause: `${EC5} 6.1.5(1)`,
        formula:
          'A_{ef} = b \\cdot (l + \\Delta l_v + \\Delta l_h),\\ \\Delta l \\leq 30\\ \\text{mm}',
        substituted: `A_{ef} = ${tex(section.b)} \\cdot (${tex(length)} + ${tex(g.extLeft)} + ${tex(g.extRight)}) = ${tex(Aef)}\\ \\text{mm}^2`,
        value: Aef,
        unit: 'mm²',
      },
      {
        id: `${pre}-kc90`,
        title: `Opplegg ${i + 1}: k_c,90`,
        clause: `${EC5} 6.1.5(4)`,
        formula: 'k_{c,90}',
        substituted: `k_{c,90} = ${tex(g.kc90)}\\quad (\\text{${g.kc90Reason}})`,
        value: g.kc90,
        unit: '',
      },
      kmodStep(a, c, pre),
      designStrengthStep(a, `${pre}-fc90d`, 'c,90', material.fc90_k, kmod),
      {
        id: `${pre}-eta`,
        title: `Opplegg ${i + 1}: utnyttelse`,
        clause: `${EC5} 6.1.5 (6.3)`,
        formula: '\\eta = \\frac{F_{c,90,d} / A_{ef}}{k_{c,90} \\cdot f_{c,90,d}} \\leq 1',
        substituted: `\\eta = \\frac{${tex(sigma)}}{${tex(g.kc90)} \\cdot ${tex(fc90d(kmod))}} = ${tex(eta)}`,
        value: eta,
        unit: '',
        utilization: eta,
      },
    );
    const lmin = minimumBearingLength(a, i, F, fc90d(kmod));
    values[`minLength${i + 1}`] = lmin;
    notes.push(
      lmin !== undefined
        ? `Opplegg ${i + 1}: minste opplegglengde ${lmin} mm (valgt ${length} mm).`
        : `Opplegg ${i + 1}: ingen opplegglengde opp til 1000 mm er tilstrekkelig.`,
    );
    if (eta > worst.eta) worst = { eta, combo: c.combo.label };
  });
  return {
    id: 'bearing',
    title: 'Trykk ⊥ fiber ved opplegg',
    utilization: worst.eta,
    governingCombo: worst.combo,
    steps,
    notes,
    values,
  };
}
