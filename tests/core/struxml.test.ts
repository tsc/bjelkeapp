import { describe, expect, it } from 'vitest';
import { XMLParser, XMLValidator } from 'fast-xml-parser';
import type { Beam, BeamLink, Project } from '../../src/core/model';
import { createProject } from '../../src/core/project';
import { analyzeProject } from '../../src/core/links';
import { buildStruxml, fdName, fmt } from '../../src/core/export/struxml';

const beam = (id: string, name: string, extra: Partial<Beam> = {}): Beam => ({
  id,
  name,
  material: 'GL30c',
  section: { b: 140, h: 405 },
  system: { kind: 'simple', L: 6000 },
  lateralRestraint: { loadPosition: 'top' },
  loads: [
    { id: `${id}g`, name: 'Dekke', category: 'G', loads: [{ kind: 'line', q: 1.5 }] },
    {
      id: `${id}q`,
      name: 'Nyttelast',
      category: 'Q_B',
      loads: [{ kind: 'area', p: 0.003, tributaryWidth: 1000 }],
    },
  ],
  ...extra,
});

const b10 = beam('a', 'E1-B10');
const b2 = beam('b', 'E1-B2', {
  material: 'C24',
  section: { b: 48, h: 198 },
  system: { kind: 'twoSpan', L1: 3000, L2: 2500 },
  loads: [
    {
      id: 'bg',
      name: 'Dekke',
      category: 'G',
      loads: [{ kind: 'line', q: 0.5, x1: 1000, x2: 4000 }],
    },
    { id: 'bs', name: 'Snø', category: 'S', loads: [{ kind: 'point', P: 2000, x: 1500 }] },
  ],
});

let n = 0;
const opts = {
  guid: () => `00000000-0000-4000-8000-${String(++n).padStart(12, '0')}`,
  now: new Date('2026-01-01T00:00:00Z'),
};
const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '',
  isArray: (name) =>
    [
      'bar',
      'point_support',
      'line_load',
      'point_load',
      'load_case',
      'section',
      'material',
      'complex_section',
      'edge',
      'point',
      'load',
    ].includes(name),
});

describe('struxml', () => {
  const r = buildStruxml([{ beam: b10 }, { beam: b2 }], createProject().settings, opts);
  const doc = parser.parse(r.xml).database;

  it('er gyldig XML med riktig rot', () => {
    expect(XMLValidator.validate(r.xml)).toBe(true);
    expect(doc.xmlns).toBe('urn:strusoft');
    expect(doc.country).toBe('N');
    expect(doc.standard).toBe('EC');
  });

  it('bjelkene ligger side om side langs X, sortert på navn', () => {
    expect(r.placed).toEqual([
      { name: 'E1-B2', y: 0, length: 5.5 },
      { name: 'E1-B10', y: 2, length: 6 },
    ]);
    const bars = doc.entities.bar;
    expect(bars.map((b: { name: string }) => b.name)).toEqual(['@E1-B2.1', '@E1-B10.1']);
    const pts = bars[1].bar_part.curve.point;
    expect(pts.map((p: Record<string, string>) => [p.x, p.y, p.z])).toEqual([
      ['0', '2', '0'],
      ['6', '2', '0'],
    ]);
  });

  it('opplegg: 3 for 2 spenn, første fast og resten glidelager', () => {
    const s = doc.entities.supports.point_support;
    expect(s).toHaveLength(5);
    const xs = s.slice(0, 3).map((p: { position: { x: string } }) => p.position.x);
    expect(xs).toEqual(['0', '3', '5.5']);
    expect(s[0].group.rigidity.motions.x_pos).toBe('10000000000');
    expect(s[1].group.rigidity.motions.x_pos).toBe('0');
    expect(s[1].group.rigidity.motions.z_neg).toBe('10000000000');
  });

  it('delte materialer, tverrsnitt og lasttilfeller', () => {
    expect(doc.materials.material.map((m: { name: string }) => m.name).sort()).toEqual([
      'C24',
      'GL30c',
    ]);
    expect(
      doc.sections.section.map((s: { fd_name_size: string }) => s.fd_name_size).sort(),
    ).toEqual(['140x405', '48x198']);
    expect(r.loadCases.map((c) => c.name).sort()).toEqual([
      'Egenvekt',
      'G Dekke',
      'Q_B Nyttelast',
      'S Snø',
    ]);
  });

  it('lastsummer i kN stemmer med appen', () => {
    const t = Object.fromEntries(r.loadCases.map((c) => [c.name, c.total]));
    expect(t['G Dekke']).toBeCloseTo(1.5 * 6 + 0.5 * 3, 9);
    expect(t['Q_B Nyttelast']).toBeCloseTo(3 * 6, 9);
    expect(t['S Snø']).toBeCloseTo(2, 9);
    expect(t['Egenvekt']).toBe(0);
    // Linjelasten i filen: q i kN/m og x i m.
    const line = doc.entities.loads.line_load.find(
      (l: { load: { x: string }[] }) => l.load[0].x === '1',
    );
    expect(line.load.map((l: { val: string }) => l.val)).toEqual(['0.5', '0.5']);
  });

  it('alle GUID-er er unike, og laster peker på lasttilfeller som finnes', () => {
    const guids = [...r.xml.matchAll(/ guid="([^"]+)" last_change/g)].map((m) => m[1]);
    expect(new Set(guids).size).toBe(guids.length);
    const caseIds = new Set([...r.xml.matchAll(/<load_case guid="([^"]+)"/g)].map((m) => m[1]));
    const refs = [...r.xml.matchAll(/ load_case="([^"]+)"/g)].map((m) => m[1]);
    expect(caseIds.size).toBe(4);
    expect(refs.length).toBeGreaterThan(0);
    for (const g of refs) expect(caseIds.has(g)).toBe(true);
  });

  it('laster fra koblinger tas med, eller utelates', () => {
    const p: Project = {
      ...createProject('T', [b10, beam('c', 'E1-B11', { system: { kind: 'simple', L: 3000 } })]),
    };
    const link: BeamLink = {
      carried: 'c',
      carrier: 'a',
      supportIndex: 1,
      x: 3000,
      useAsLoad: true,
      useForFrequency: false,
    };
    const pa = { ...p, links: [link] };
    const an = analyzeProject(pa);
    const list = pa.beams.map((b) => ({ beam: b, effective: an.effective.get(b.id) }));
    const withL = buildStruxml(list, pa.settings, opts);
    const without = buildStruxml(list, pa.settings, { ...opts, includeLinkLoads: false });
    const sum = (x: typeof withL) => x.loadCases.reduce((s, c) => s + c.total, 0);
    expect(sum(withL)).toBeGreaterThan(sum(without));
    // Q_B fra E1-B11: 3 kN/m · 3 m / 2 = 4,5 kN som punktlast på E1-B10, i samme lasttilfelle.
    const q = (x: typeof withL) => x.loadCases.find((c) => c.name === 'Q_B Nyttelast')!.total;
    expect(q(withL) - q(without)).toBeCloseTo(4.5, 6);
  });

  it('navn og tall', () => {
    expect(fdName('E1-B01')).toBe('@E1-B01.1');
    expect(fdName('B<1>', 2)).toBe('@B_1_.2');
    expect(fmt(-0)).toBe('0');
    expect(fmt(1e10, 0)).toBe('10000000000');
    expect(fmt(0.1 + 0.2)).toBe('0.3');
  });
});
