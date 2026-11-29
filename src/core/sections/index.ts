// Tverrsnittsegenskaper for rektangulært tverrsnitt. Enheter: mm.

export type RectSection = {
  b: number;
  h: number;
  A: number;
  Iy: number;
  Iz: number;
  Wy: number;
  Wz: number;
  Itor: number;
  /** Skjærareal κ·A med κ = 5/6. */
  As: number;
};

export const SHEAR_COEFFICIENT = 5 / 6;

/** b = bredde, h = høyde. Sterk akse er y. */
export function rectSection(b: number, h: number): RectSection {
  if (!(b > 0 && h > 0)) throw new Error('Bredde og høyde må være positive');
  const t = Math.min(b, h);
  const d = Math.max(b, h);
  // St. Venant torsjonskonstant, tilnærming (Roark), feil < 0,5 %.
  const Itor = t ** 3 * d * (1 / 3 - 0.21 * (t / d) * (1 - t ** 4 / (12 * d ** 4)));
  return {
    b,
    h,
    A: b * h,
    Iy: (b * h ** 3) / 12,
    Iz: (h * b ** 3) / 12,
    Wy: (b * h ** 2) / 6,
    Wz: (h * b ** 2) / 6,
    Itor,
    As: SHEAR_COEFFICIENT * b * h,
  };
}

export * from './catalog';
export * from './standard';
