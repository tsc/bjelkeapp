import { describe, expect, it } from 'vitest';
import type { Beam, BeamLink, Project } from '../../src/core/model';
import { createProject, summarizeBeam } from '../../src/core/project';
import { analyzeProject, linkOrder, pruneLinks, setLink } from '../../src/core/links';
import { dunkerley } from '../../src/core/checks/vibration';

const base = (id: string, L: number, g: number, q: number, extra: Partial<Beam> = {}): Beam => ({
  id,
  name: id.toUpperCase(),
  material: 'GL30c',
  section: { b: 140, h: 405 },
  system: { kind: 'simple', L },
  selfWeight: false,
  lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
  loads: [
    { id: `${id}g`, name: 'Dekke', category: 'G', loads: [{ kind: 'line', q: g }] },
    { id: `${id}q`, name: 'Nyttelast', category: 'Q_B', loads: [{ kind: 'line', q }] },
  ],
  ...extra,
});

const link = (carried: string, carrier: string, x: number, supportIndex = 1): BeamLink => ({
  carried,
  carrier,
  supportIndex,
  x,
  useAsLoad: true,
  useForFrequency: false,
});

const project = (beams: Beam[], links: BeamLink[]): Project => ({
  ...createProject('Test', beams),
  links,
});

describe('reaksjon som last', () => {
  // B: 4 m, g = 1 kN/m, q = 2 kN/m → R = 2 kN (G) og 4 kN (Q_B) ved hvert opplegg.
  const b = base('b', 4000, 1, 2);
  const c = base('c', 6000, 0.5, 1);
  const p = project([c, b], [link('b', 'c', 3000)]);
  const r = analyzeProject(p);

  it('bjelken som ligger på, beregnes først', () => {
    expect(r.order).toEqual(['b', 'c']);
    expect(r.issues).toEqual([]);
  });

  it('gir samme resultat som punktlaster lagt inn for hånd i samme lasttilfeller', () => {
    const manual: Beam = {
      ...c,
      loads: [
        c.loads[0],
        { ...c.loads[1], loads: [...c.loads[1].loads, { kind: 'point', P: 4000, x: 3000 }] },
        {
          id: 'gb',
          name: 'Egenlast fra bjelker',
          category: 'G',
          loads: [{ kind: 'point', P: 2000, x: 3000 }],
        },
      ],
    };
    const m = summarizeBeam(manual, p.settings);
    const s = r.summaries.get('c')!;
    expect(s.error).toBeUndefined();
    expect(s.maxEta).toBeCloseTo(m.maxEta, 9);
    expect(s.reactions![0]).toBeCloseTo(m.reactions![0], 6);
    // Samme Q_B slås sammen: like mange kombinasjoner som uten koblingen.
    expect(s.analysis!.combos.length).toBe(m.analysis!.combos.length);
  });

  it('bjelken selv er uendret, koblingen ligger bare i den beregnede bjelken', () => {
    expect(r.effective.get('c')!.linked!.loads.length).toBe(2);
    expect(p.beams[0].linked).toBeUndefined();
  });

  it('kjede A → B → C: C får også lasten fra A gjennom B', () => {
    const a = base('a', 3000, 1, 0);
    const p2 = project([c, b, a], [link('a', 'b', 2000), link('b', 'c', 3000)]);
    const r2 = analyzeProject(p2);
    expect(r2.order).toEqual(['a', 'b', 'c']);
    // A: R = 1·3000/2 = 1500 N ved x = 2000 på B (4 m) → B høyre opplegg får 1500·2000/4000 = 750 N.
    const g = r2.effective
      .get('c')!
      .linked!.loads.find((l) => l.category === 'G')!
      .loads.reduce((s, l) => s + (l.kind === 'point' ? l.P : 0), 0);
    expect(g).toBeCloseTo(2000 + 750, 6);
  });
});

describe('rekkefølge og sykler', () => {
  it('finner sykel', () => {
    const { order, cycle } = linkOrder(['a', 'b', 'c'], [link('a', 'b', 0), link('b', 'a', 0)]);
    expect(order).toEqual(['c']);
    expect(cycle.sort()).toEqual(['a', 'b']);
  });

  it('beregner alle bjelker og melder sykelen', () => {
    const a = base('a', 3000, 1, 1);
    const b = base('b', 3000, 1, 1);
    const r = analyzeProject(project([a, b], [link('a', 'b', 1000), link('b', 'a', 1000)]));
    expect(r.summaries.get('a')!.error).toBeUndefined();
    expect(r.summaries.get('b')!.error).toBeUndefined();
    expect(r.issues.length).toBe(2);
    expect(r.issues[0].message).toMatch(/sykel \((A → B → A|B → A → B)\)/);
  });

  it('melder ugyldige koblinger', () => {
    const a = base('a', 3000, 1, 1);
    const b = base('b', 3000, 1, 1);
    const r = analyzeProject(
      project(
        [a, b],
        [link('a', 'b', 5000), link('a', 'a', 0, 0), link('a', 'x', 0, 0), link('b', 'a', 0, 4)],
      ),
    );
    expect(r.issues.map((i) => i.message)).toEqual([
      'x = 5 m er utenfor B.',
      'En bjelke kan ikke ligge på seg selv.',
      'Bjelken finnes ikke lenger.',
      'B har ikke opplegg 5.',
    ]);
  });

  it('setLink og pruneLinks', () => {
    const a = base('a', 3000, 1, 1);
    const b = base('b', 3000, 1, 1);
    let p = project([a, b], []);
    p = setLink(p, 'a', 1, { carrier: 'b', x: 1500, useAsLoad: true, useForFrequency: true });
    expect(p.links).toHaveLength(1);
    p = setLink(p, 'a', 1, { carrier: 'b', x: 1000, useAsLoad: true, useForFrequency: true });
    expect(p.links).toHaveLength(1);
    expect(p.links[0].x).toBe(1000);
    expect(pruneLinks({ ...p, beams: [a] }).links).toHaveLength(0);
    expect(setLink(p, 'a', 1, undefined).links).toHaveLength(0);
  });
});

describe('Dunkerley', () => {
  it('1/f² = 1/f_b² + 1/f_c²', () => {
    expect(dunkerley(10, [10])).toBeCloseTo(10 / Math.SQRT2, 9);
    expect(dunkerley(8, [])).toBe(8);
  });

  it('systemfrekvens for bjelke på bærebjelke', () => {
    const b = base('b', 4000, 1, 2);
    const c = base('c', 6000, 0.5, 1, { checkVibration: false });
    const l = { ...link('b', 'c', 3000), useForFrequency: true };
    const r = analyzeProject(project([b, c], [l]));
    const alone = summarizeBeam(b).f1!;
    const sys = r.summaries.get('b')!;
    const steps = sys.analysis!.checks.find((x) => x.id === 'vibration')!.steps;
    const dk = steps.find((s) => s.id === 'vib-f1-dunkerley')!;
    expect(dk).toBeDefined();
    expect(sys.f1).toBeCloseTo(dk.value, 9);
    expect(sys.f1!).toBeLessThan(alone);
    // Kravet til egenfrekvens bruker systemfrekvensen.
    expect(steps.find((s) => s.id === 'vib-f1-eta')!.value).toBeCloseTo(8 / sys.f1!, 9);
    // Bærebjelken uten svingningskontroll har likevel en frekvens som brukes.
    expect(r.summaries.get('c')!.analysis).toBeDefined();
  });
});
