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
      '270 (3×90)',
      '280 (2×140)',
      '295 (2×90+115)',
      '320 (2×90+140)',
      '345 (90+115+140)',
      '370 (90+2×140)',
      '395 (115+2×140)',
      '420 (3×140)',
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

describe('bredde først og høyde først', () => {
  const heavyish: Beam = {
    ...beam,
    section: { b: 140, h: 405 },
    system: { kind: 'simple', L: 7200 },
    supports: [{ length: 200 }, { length: 200 }],
    lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
  };
  const all = standardWidths('glulam').flatMap((w) => standardHeights('glulam', w.b));
  /** Fullt søk i gitt rekkefølge (fasit). */
  const brute = (order: (x: { b: number; h: number }, y: { b: number; h: number }) => number) =>
    [...all].sort(order).find(
      (s) =>
        maxUtilization({
          ...heavyish,
          section: { b: s.b, h: s.h, members: s.members.length > 1 ? s.members : undefined },
        }) <= 1,
    );

  it('bredde først gir lavest mulig høyde, så smaleste bredde', () => {
    const p = proposeSection(heavyish, undefined, 'widthFirst');
    const f = brute((x, y) => x.h - y.h || x.b - y.b)!;
    expect(p.ok && [p.section.b, p.section.h]).toEqual([f.b, f.h]);
  });

  it('høyde først gir smaleste bredde, så laveste høyde', () => {
    const p = proposeSection(heavyish, undefined, 'heightFirst');
    const f = brute((x, y) => x.b - y.b || x.h - y.h)!;
    expect(p.ok && [p.section.b, p.section.h]).toEqual([f.b, f.h]);
  });

  it('bredde først gir lavere eller lik høyde enn høyde først', () => {
    const w = proposeSection(heavyish, undefined, 'widthFirst');
    const h = proposeSection(heavyish, undefined, 'heightFirst');
    expect(w.ok && h.ok).toBe(true);
    if (w.ok && h.ok) {
      expect(w.section.h).toBeLessThanOrEqual(h.section.h);
      expect(w.section.b).toBeGreaterThanOrEqual(h.section.b);
    }
  });

  it('ikke mindre enn dagens mål', () => {
    const p = proposeSection(heavyish, undefined, 'heightFirst', {
      notSmaller: true,
      maxWidth: 140,
    });
    expect(p.ok).toBe(true);
    if (p.ok) {
      expect(p.section.b).toBe(140);
      expect(p.section.h).toBeGreaterThanOrEqual(405);
    }
    const none = proposeSection(
      { ...heavyish, section: { b: 280, h: 405, members: [140, 140] } },
      undefined,
      'heightFirst',
      { notSmaller: true, maxWidth: 140 },
    );
    expect(none.ok).toBe(false);
    if (!none.ok)
      expect(none.reason).toBe(
        'Ingen standardmål fra dagens 280×405 innenfor maks bredde og høyde.',
      );
    const free = proposeSection(heavyish, undefined, 'heightFirst', { maxWidth: 140 });
    expect(free.ok && free.section.b).toBeLessThan(140);
  });

  it('maks antall deler', () => {
    const wide: Beam = {
      ...heavyish,
      loads: [
        { id: 'g', category: 'G', loads: [{ kind: 'line', q: 8 / 3 }] },
        { id: 's', category: 'S', loads: [{ kind: 'line', q: 8 }] },
      ],
    };
    const three = proposeSection(wide, undefined, 'widthFirst', { maxHeight: 495 });
    expect(three.ok).toBe(true);
    if (three.ok) expect(three.section.members.length).toBe(3);
    const two = proposeSection(wide, undefined, 'widthFirst', { maxHeight: 495, maxMembers: 2 });
    if (two.ok) expect(two.section.members.length).toBeLessThanOrEqual(2);
    const one = proposeSection(heavyish, undefined, 'widthFirst', { maxMembers: 1 });
    expect(one.ok && one.section.members.length).toBe(1);
  });

  it('respekterer maks bredde og maks høyde', () => {
    const p = proposeSection(heavyish, undefined, 'widthFirst', { maxWidth: 140 });
    expect(p.ok).toBe(true);
    if (p.ok) expect(p.section.b).toBeLessThanOrEqual(140);
    const q = proposeSection(heavyish, undefined, 'heightFirst', { maxHeight: 540 });
    expect(q.ok).toBe(true);
    if (q.ok) expect(q.section.h).toBeLessThanOrEqual(540);
    const r = proposeSection(heavyish, undefined, 'widthFirst', { maxWidth: 90, maxHeight: 225 });
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toContain('Ingen mål opp til 90×225');
  });
});
