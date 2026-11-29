// Konvertering mellom interne enheter (N, mm, MPa, kg) og visningsenheter. Brukes kun i UI.

/** Tyngdeakselerasjon i m/s². */
export const g = 9.81;
/** Tyngdeakselerasjon i mm/s² (for masse i tonn = N·s²/mm). */
export const gMm = g * 1000;

export const kN = { toN: (v: number) => v * 1000, fromN: (v: number) => v / 1000 };
export const m = { toMm: (v: number) => v * 1000, fromMm: (v: number) => v / 1000 };
/** kN/m ↔ N/mm (samme tallverdi). */
export const kNm = { toNmm: (v: number) => v, fromNmm: (v: number) => v };
/** kN/m² ↔ N/mm². */
export const kNm2 = { toNmm2: (v: number) => v / 1000, fromNmm2: (v: number) => v * 1000 };
/** kNm ↔ Nmm. */
export const kNmMoment = { toNmm: (v: number) => v * 1e6, fromNmm: (v: number) => v / 1e6 };

/** Tall med norsk desimalkomma. */
export function formatNumber(v: number, digits = 2): string {
  if (!Number.isFinite(v)) return v > 0 ? '∞' : '–';
  return v.toLocaleString('nb-NO', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}
