import { describe, expect, it } from 'vitest';
import { findMinimumHeight, findMinimumWidth, maxUtilization } from '../../src/core/optimize';
import { standardHeights, standardWidths, standardWidthsForHeight } from '../../src/core/sections';
import type { Beam } from '../../src/core/model';

const beam: Beam = {
  id: 'o',
  name: 'O',
  material: 'GL30c',
  section: { b: 140, h: 630 },
  system: { kind: 'simple', L: 7200 },
  lateralRestraint: { loadPosition: 'top' },
  loads: [
    { id: 'g', category: 'G', loads: [{ kind: 'line', q: 2 }] },
    { id: 's', category: 'S', loads: [{ kind: 'line', q: 6 }] },
  ],
};
const eta = (b: number, h: number, members?: number[]) =>
  maxUtilization({ ...beam, section: { b, h, members } });

describe('standardmål', () => {
  it('limtre: bredder med sammensetning', () => {
    expect(standardWidths('glulam').map((w) => w.label)).toEqual([
      '90',
      '115',
      '140',
      '180 (2×90)',
      '205 (90+115)',
      '230 (90+140)',
      '255 (115+140)',
      '280 (2×140)',
    ]);
  });

  it('heltre: høyder for bredde 48 og bredder for høyde 198', () => {
    expect(standardHeights('solid', 48).map((s) => s.h)).toEqual([98, 148, 198, 223]);
    expect(standardWidthsForHeight('solid', 198).map((s) => s.b)).toEqual([48, 73, 98]);
  });
});

describe('finn minste høyde (bredde låst)', () => {
  it('gir en kataloghøyde der alt går, og høyden under går ikke', () => {
    const s = findMinimumHeight(beam)!;
    expect(s.b).toBe(140);
    expect(eta(140, s.h)).toBeLessThanOrEqual(1);
    const lower = standardHeights('glulam', 140)
      .filter((x) => x.h < s.h)
      .at(-1)!;
    expect(eta(140, lower.h)).toBeGreaterThan(1);
  });
});

describe('finn minste bredde (høyde låst)', () => {
  it('velger bredeste nødvendig, også sammensatt', () => {
    const tall = { ...beam, section: { b: 90, h: 495 } };
    const s = findMinimumWidth(tall)!;
    expect(s.b).toBe(230);
    expect(eta(s.b, 495, s.members)).toBeLessThanOrEqual(1);
    const narrower = standardWidthsForHeight('glulam', 495)
      .filter((x) => x.b < s.b)
      .at(-1);
    if (narrower) expect(eta(narrower.b, 495, narrower.members)).toBeGreaterThan(1);
  });

  it('gir undefined når ingen bredde holder', () => {
    const heavy: Beam = { ...beam, section: { b: 90, h: 90 } };
    expect(findMinimumWidth(heavy)).toBeUndefined();
  });
});
