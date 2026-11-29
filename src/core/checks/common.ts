import type { BeamAnalysis, ComboResult } from '../beam';
import type { CalcStep } from '../model';
import { EC5, tex } from '../report';
import { durationLabel } from '../loads';

/** Kombinasjonen med størst verdi av f. */
export function governing<T>(items: T[], f: (t: T) => number): { item: T; value: number } {
  let best = items[0];
  let value = -Infinity;
  for (const t of items) {
    const v = f(t);
    if (v > value) {
      value = v;
      best = t;
    }
  }
  return { item: best, value };
}

export function maxAbs(arr: Float64Array, idx?: number[]): { value: number; index: number } {
  let value = 0;
  let index = 0;
  const list = idx ?? Array.from(arr.keys());
  for (const i of list) {
    if (Math.abs(arr[i]) > value) {
      value = Math.abs(arr[i]);
      index = i;
    }
  }
  return { value, index };
}

/** CalcStep for kmod i en kombinasjon (3.1.3(2)). */
export function kmodStep(a: BeamAnalysis, c: ComboResult, id: string): CalcStep {
  const kmod = c.combo.kmod ?? 0;
  return {
    id: `${id}-kmod`,
    title: `kmod for ${c.combo.label}`,
    clause: `${EC5} 3.1.3(2), tabell 3.1`,
    formula: 'k_{mod} = k_{mod}(\\text{kortest lastvarighet, klimaklasse})',
    substituted: `k_{mod} = k_{mod}(\\text{${durationLabel[c.combo.duration]}}, KK${a.serviceClass}) = ${tex(kmod)}`,
    value: kmod,
    unit: '',
  };
}

/** Dimensjonerende fasthet f_d = kmod·f_k/γM (2.14). */
export function designStrengthStep(
  a: BeamAnalysis,
  id: string,
  symbol: string,
  fk: number,
  kmod: number,
): CalcStep {
  const fd = (kmod * fk) / a.gammaM;
  return {
    id,
    title: `Dimensjonerende fasthet ${symbol}`,
    clause: `${EC5} 2.4.1 (2.14)`,
    formula: `f_{${symbol},d} = \\frac{k_{mod} \\cdot f_{${symbol},k}}{\\gamma_M}`,
    substituted: `f_{${symbol},d} = \\frac{${tex(kmod)} \\cdot ${tex(fk)}}{${tex(a.gammaM)}} = ${tex(fd)}\\ \\text{MPa}`,
    value: fd,
    unit: 'MPa',
  };
}
