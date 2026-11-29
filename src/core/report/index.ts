// Hjelpere for CalcStep: tallformatering i LaTeX med norsk desimalkomma.
import type { CalcStep } from '../model';

/** Tall i LaTeX med desimalkomma og tynn mellomrom som tusenskille. */
export function tex(v: number, digits = 3): string {
  if (!Number.isFinite(v)) return v > 0 ? '\\infty' : '-';
  const abs = Math.abs(v);
  // Signifikante siffer for små tall, faste desimaler ellers.
  let d = digits;
  if (abs !== 0 && abs < 1) d = Math.max(digits, Math.ceil(-Math.log10(abs)) + 2);
  if (abs >= 1000) d = Math.min(d, 0);
  else if (abs >= 100) d = Math.min(d, 1);
  else if (abs >= 10) d = Math.min(d, 2);
  const s = v.toLocaleString('en-US', { maximumFractionDigits: d, minimumFractionDigits: 0 });
  return s.replace(/,/g, '\\,').replace('.', '{,}');
}

export function step(s: CalcStep): CalcStep {
  return s;
}

export const EC5 = 'NS-EN 1995-1-1';
export const EC0 = 'NS-EN 1990';
