import { describe, expect, it } from 'vitest';
import { analyzeBeam } from '../../src/core/beam';
import type { Beam } from '../../src/core/model';
import {
  applyBulk,
  createProject,
  duplicateBeam,
  newBeam,
  nextName,
  parseProject,
  serializeProject,
  summarizeBeam,
} from '../../src/core/project';
import { mergeOverrides } from '../../src/core/overrides';

const beam: Beam = {
  id: 'a',
  name: 'E1-B01',
  material: 'C24',
  section: { b: 48, h: 198 },
  system: { kind: 'simple', L: 3600 },
  selfWeight: false,
  lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
  loads: [
    { id: 'g', name: 'Dekke', category: 'G', loads: [{ kind: 'line', q: 0.6 }] },
    { id: 'q', name: 'Nyttelast', category: 'Q_A', loads: [{ kind: 'line', q: 1.2 }] },
  ],
};

describe('navn og duplisering', () => {
  it('øker siste tall og beholder nuller', () => {
    expect(nextName('E1-B01', ['E1-B01'])).toBe('E1-B02');
    expect(nextName('E1-B01', ['E1-B01', 'E1-B02'])).toBe('E1-B03');
    expect(nextName('Bjelke', ['Bjelke'])).toBe('Bjelke (2)');
  });

  it('kopi har ny id, nytt navn og nye lasttilfelle-id-er', () => {
    const d = duplicateBeam(beam, ['E1-B01']);
    expect(d.id).not.toBe(beam.id);
    expect(d.name).toBe('E1-B02');
    expect(d.loads[0].id).not.toBe('g');
    expect(d.loads[0].loads).toEqual(beam.loads[0].loads);
    d.loads[0].loads.push({ kind: 'point', P: 1, x: 1 });
    expect(beam.loads[0].loads).toHaveLength(1); // dyp kopi
  });

  it('ny bjelke får unikt navn og kan beregnes', () => {
    const b = newBeam(['B01']);
    expect(b.name).toBe('B02');
    expect(() => analyzeBeam(b)).not.toThrow();
  });
});

describe('massehandlinger', () => {
  const p = {
    ...createProject('P'),
    beams: [beam, { ...beam, id: 'b', name: 'E1-B02' }, { ...beam, id: 'c', name: 'E1-B03' }],
  };

  it('endrer material bare for valgte', () => {
    const r = applyBulk(p, ['a', 'c'], { kind: 'material', material: 'C30' });
    expect(r.beams.map((b) => b.material)).toEqual(['C30', 'C24', 'C30']);
  });

  it('kopier lasttilfelle erstatter samme navn og kategori, ellers legges det til', () => {
    const snow = {
      id: 'x',
      name: 'Snø',
      category: 'S' as const,
      loads: [{ kind: 'line' as const, q: 2 }],
    };
    const r1 = applyBulk(p, ['a', 'b'], { kind: 'copyLoadCase', loadCase: snow });
    expect(r1.beams[0].loads.map((l) => l.name)).toEqual(['Dekke', 'Nyttelast', 'Snø']);
    const bigger = { ...beam.loads[1], loads: [{ kind: 'line' as const, q: 3 }] };
    const r2 = applyBulk(p, ['a'], { kind: 'copyLoadCase', loadCase: bigger });
    expect(r2.beams[0].loads).toHaveLength(2);
    expect(r2.beams[0].loads[1].loads[0]).toEqual({ kind: 'line', q: 3 });
    const r3 = applyBulk(r1, ['a'], { kind: 'removeLoadCase', name: 'Snø', category: 'S' });
    expect(r3.beams[0].loads.map((l) => l.name)).toEqual(['Dekke', 'Nyttelast']);
  });

  it('klimaklasse: undefined betyr fra prosjektet', () => {
    const r = applyBulk(p, ['b'], { kind: 'serviceClass', serviceClass: 2 });
    expect(r.beams[1].serviceClass).toBe(2);
    expect(
      applyBulk(r, ['b'], { kind: 'serviceClass', serviceClass: undefined }).beams[1].serviceClass,
    ).toBeUndefined();
  });
});

describe('sammendrag', () => {
  it('gir utnyttelser, f1 og reaksjoner', () => {
    const s = summarizeBeam(beam);
    expect(s.eta.bending).toBeCloseTo(0.847, 2);
    expect(s.eta.ltb).toBe(0);
    expect(s.f1).toBeGreaterThan(5);
    expect(s.maxReaction).toBeCloseTo(((1.2 * 0.6 + 1.5 * 1.2) * 3600) / 2, 0);
  });

  it('feil i en bjelke stopper ikke resten', () => {
    const s = summarizeBeam({ ...beam, material: 'X99' });
    expect(s.error).toContain('Ukjent materialklasse');
    expect(s.maxEta).toBe(Infinity);
  });

  it('klimaklasse fra prosjektet når bjelken ikke har egen', () => {
    const s3 = summarizeBeam(beam, { serviceClass: 3, consequenceClass: 'CC2' });
    expect(s3.analysis!.serviceClass).toBe(3);
    expect(s3.eta.bending!).toBeGreaterThan(summarizeBeam(beam).eta.bending!);
  });
});

describe('ψ-overstyring på prosjekt og bjelke', () => {
  it('bjelken går foran prosjektet', () => {
    const m = mergeOverrides(
      { psi: { S: { psi0: 0.6, psi2: 0.3 } }, reason: 'A' },
      { psi: { S: { psi0: 0.5 } }, reason: 'B' },
    );
    expect(m?.psi?.S).toEqual({ psi0: 0.5, psi2: 0.3 });
    expect(m?.reason).toBe('Prosjekt: A Bjelke: B');
  });

  it('prosjektoverstyring brukes i beregningen', () => {
    const a = analyzeBeam(beam, {
      serviceClass: 1,
      consequenceClass: 'CC2',
      overrides: { psi: { Q_A: { psi2: 0.5 } }, reason: 'R' },
    });
    expect(a.combos.map((c) => c.combo.label)).toContain('SLS-perm: G + 0,5Q_A');
  });
});

describe('fil', () => {
  it('lagre og åpne gir samme prosjekt', () => {
    const p = { ...createProject('Test'), beams: [beam] };
    expect(parseProject(serializeProject(p))).toEqual(p);
  });

  it('gir norske feilmeldinger', () => {
    expect(() => parseProject('{')).toThrow('ikke gyldig JSON');
    expect(() => parseProject('{"format":"annet"}')).toThrow('Ugyldig prosjektfil');
    const p = { ...createProject('Test'), beams: [beam, beam] };
    expect(() => parseProject(serializeProject(p))).toThrow('finnes flere ganger');
    const bad = JSON.parse(serializeProject({ ...createProject('T'), beams: [beam] }));
    bad.project.beams[0].section.h = -5;
    expect(() => parseProject(JSON.stringify(bad))).toThrow('beams.0.section.h');
  });
});
