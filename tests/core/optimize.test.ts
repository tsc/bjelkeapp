import { describe, expect, it } from 'vitest';
import {
  applyProposal,
  findMinimumHeight,
  findMinimumWidth,
  maxUtilization,
  proposeSection,
} from '../../src/core/optimize';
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

describe('foreslå dimensjoner', () => {
  const heavy: Beam = {
    ...beam,
    section: { b: 140, h: 315 },
    system: { kind: 'simple', L: 7500 },
    supports: [{ length: 200 }, { length: 200 }],
    lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
    loads: [
      { id: 'g', category: 'G', loads: [{ kind: 'line', q: 6 }] },
      { id: 'q', category: 'Q_B', loads: [{ kind: 'line', q: 8 }] },
    ],
  };

  it('låst bredde: minste høyde, med styrende kontroll', () => {
    const p = proposeSection(beam, undefined, 'width');
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.section.b).toBe(140);
    expect(p.maxEta).toBeLessThanOrEqual(1);
    expect(p.governing).toBeTruthy();
    expect(p.custom).toBe(false);
  });

  it('gir begrunnelse når standardlista ikke strekker til, og finner høyde utenfor lista når det er valgt', () => {
    const p = proposeSection(heavy, undefined, 'width');
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.reason).toContain('Ingen høyde opp til 630');
    const x = proposeSection(heavy, undefined, 'width', { extendedHeights: true });
    expect(x.ok).toBe(true);
    if (x.ok) {
      expect(x.section.h).toBeGreaterThan(630);
      expect(x.section.h % 45).toBe(0);
      expect(x.custom).toBe(true);
      expect(x.section.stock).toBe(false);
    }
  });

  it('låst høyde: minste bredde, også sammensatt', () => {
    const p = proposeSection({ ...beam, section: { b: 90, h: 495 } }, undefined, 'height');
    expect(p.ok && p.section.b).toBe(230);
    expect(p.ok && p.section.members.length).toBe(2);
  });

  it('forklarer hvilken kontroll som stopper forslaget', () => {
    const p = proposeSection(
      { ...heavy, supports: [{ length: 60 }, { length: 60 }] },
      undefined,
      'width',
      {
        extendedHeights: true,
      },
    );
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.reason).toMatch(/Trykk ⊥ fiber ved opplegg styrer .* Øk opplegglengden/);
    const q = proposeSection(
      { ...heavy, supports: [{ length: 60 }, { length: 60 }] },
      undefined,
      'width',
      {
        extendedHeights: true,
        groups: ['uls', 'deflection', 'vibration'],
      },
    );
    expect(q.ok).toBe(true);
    if (q.ok) {
      expect(q.governing).not.toContain('Trykk');
      expect(q.minBearingLength).toBeGreaterThan(60);
      expect(q.minBearingLength! % 5).toBe(0);
    }
  });

  it('bare brudd gir lavere høyde enn alle kontroller', () => {
    const uls = proposeSection(beam, undefined, 'width', { groups: ['uls'] });
    const all = proposeSection(beam, undefined, 'width');
    expect(uls.ok && all.ok).toBe(true);
    if (uls.ok && all.ok) {
      expect(uls.section.h).toBeLessThanOrEqual(all.section.h);
      expect(['Bøyning', 'Skjær', 'Kipping']).toContain(uls.governing);
      expect(uls.minBearingLength).toBeDefined();
      expect(all.minBearingLength).toBeUndefined();
    }
  });

  it('bare nedbøyning styres av nedbøyning', () => {
    const p = proposeSection(beam, undefined, 'width', { groups: ['deflection'] });
    expect(p.ok && p.governing).toBe('Nedbøyning');
  });

  it('ingen standardbredde for høyde utenfor lista', () => {
    const p = proposeSection({ ...beam, section: { b: 140, h: 250 } }, undefined, 'height');
    expect(p.ok).toBe(false);
    if (!p.ok) expect(p.reason).toBe('Ingen standardbredder for høyde 250 mm.');
  });

  it('applyProposal setter tverrsnitt og sammensetning', () => {
    const p = proposeSection({ ...beam, section: { b: 90, h: 495 } }, undefined, 'height');
    const b = applyProposal(beam, p);
    expect(b.section).toEqual({ b: 230, h: 495, members: [115, 115] });
  });
});
