import { describe, expect, it } from 'vitest';
import { findMinimumHeight, maxUtilization } from '../../src/core/optimize';
import type { Beam } from '../../src/core/model';

const beam: Beam = {
  id: 'o',
  name: 'O',
  material: 'GL30c',
  section: { b: 140, h: 900 },
  system: { kind: 'simple', L: 7200 },
  lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
  loads: [
    { id: 'g', category: 'G', loads: [{ kind: 'line', q: 2 }] },
    { id: 's', category: 'S', loads: [{ kind: 'line', q: 6 }] },
  ],
};

describe('finn minste høyde', () => {
  it('gir en lamellhøyde der alt går, og høyden under går ikke', () => {
    const h = findMinimumHeight(beam)!;
    expect(h % 45).toBe(0);
    expect(maxUtilization({ ...beam, section: { b: 140, h } })).toBeLessThanOrEqual(1);
    expect(maxUtilization({ ...beam, section: { b: 140, h: h - 45 } })).toBeGreaterThan(1);
  });
});
