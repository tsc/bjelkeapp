import { describe, expect, it } from 'vitest';
import writeXlsxFile from 'write-excel-file/node';
import readXlsxFile from 'read-excel-file/node';
import {
  BEAM_COLUMNS,
  importBeams,
  parseCsv,
  POINT_COLUMNS,
  TEMPLATE_BEAMS,
  TEMPLATE_POINTS,
  type Row,
} from '../../src/core/importBeams';
import { summarizeBeam } from '../../src/core/project';

const header = [...BEAM_COLUMNS] as Row;

describe('import av bjelker', () => {
  it('malens eksempelrader gir tre bjelker med riktige enheter', () => {
    const r = importBeams([header, ...TEMPLATE_BEAMS], [[...POINT_COLUMNS], ...TEMPLATE_POINTS]);
    expect(r.errors).toEqual([]);
    expect(r.beams.map((b) => b.name)).toEqual(['B01', 'B02', 'B03']);
    const [b1, b2, b3] = r.beams;
    expect(b1.system).toEqual({ kind: 'simple', L: 7200 });
    expect(b1.supports).toEqual([{ length: 120 }, { length: 120 }]);
    expect(b1.loads.find((l) => l.category === 'G')?.loads).toEqual([
      { kind: 'area', p: 0.0005, tributaryWidth: 3600 },
    ]);
    expect(b1.loads.find((l) => l.category === 'S')?.loads).toEqual([
      { kind: 'area', p: 0.002, tributaryWidth: 3600 },
    ]);
    expect(b1.checkVibration).toBe(false);
    expect(b2.lateralRestraint.fullyRestrained).toBe(true);
    expect(b3.system).toEqual({ kind: 'twoSpan', L1: 5000, L2: 4000 });
    expect(b3.supports).toHaveLength(3);
    // G (kN/m) og G (kN/m²) havner i samme lasttilfelle
    expect(b3.loads.find((l) => l.category === 'G')?.loads).toEqual([
      { kind: 'line', q: 1.5 },
      { kind: 'area', p: 0.0008, tributaryWidth: 2400 },
    ]);
    expect(b3.loads.find((l) => l.name === 'Søyle')?.loads).toEqual([
      { kind: 'point', P: 12000, x: 2500 },
    ]);
  });

  it('godtar desimalkomma, andre kolonnenavn og rekkefølge, og sammensatt bredde', () => {
    const rows: Row[] = [
      [
        'Bjelke',
        'Høyde [mm]',
        'Bredde [mm]',
        'Spenn (m)',
        'Fasthetsklasse',
        'Snø (kN/m)',
        'Q-A (kN/m)',
      ],
      ['X1', '405', '280', '6,5', 'GL30c', '4,2', '1,5'],
    ];
    const r = importBeams(rows);
    expect(r.errors).toEqual([]);
    const b = r.beams[0];
    expect(b.section).toEqual({ b: 280, h: 405, members: [140, 140] });
    expect(b.system).toEqual({ kind: 'simple', L: 6500 });
    expect(b.loads.map((l) => [l.category, l.loads[0]])).toEqual([
      ['S', { kind: 'line', q: 4.2 }],
      ['Q_A', { kind: 'line', q: 1.5 }],
    ]);
  });

  it('rapporterer feil per rad og importerer resten', () => {
    const rows: Row[] = [
      header,
      ['OK', 'GL30c', 140, 405, 6, null, null, null, null, null, null, null, null, 2],
      ['', 'GL30c', 140, 405, 6],
      ['Feil1', 'GL99x', 140, 405, 6],
      ['Feil2', 'C24', 'abc', 198, -1],
      ['Feil3', 'C24', 48, 198, 4, null, null, 4, null, null, null, null, null, null, 0.5],
    ];
    const r = importBeams(rows);
    expect(r.beams.map((b) => b.name)).toEqual(['OK']);
    expect(r.errors).toHaveLength(4);
    expect(r.errors[0]).toContain('Rad 3 (uten navn): mangler navn');
    expect(r.errors[1]).toContain('ukjent material «GL99x»');
    expect(r.errors[2]).toMatch(/ugyldig b «abc».*ugyldig L1/);
    expect(r.errors[3]).toMatch(/ugyldig klimaklasse «4».*krever lastbredde/);
  });

  it('mangler påkrevde kolonner', () => {
    const r = importBeams([['Navn', 'b (mm)']]);
    expect(r.errors).toEqual(['Mangler kolonnen «h (mm)».', 'Mangler kolonnen «L1 (m)».']);
  });

  it('navn som finnes fra før får nytt navn', () => {
    const r = importBeams([header, ['B01', 'C24', 48, 198, 3]], [], ['B01']);
    expect(r.beams[0].name).toBe('B02');
    expect(r.warnings[0]).toContain('endret til «B02»');
  });

  it('punktlast utenfor bjelken og ukjent bjelke gir feil', () => {
    const r = importBeams(
      [header, ['A', 'C24', 48, 198, 3]],
      [[...POINT_COLUMNS], ['A', 'G', 2, 3.5], ['Z', 'G', 2, 1]],
    );
    expect(r.errors).toEqual([
      'Punktlaster rad 2: x = 3.5 m er utenfor bjelken.',
      'Punktlaster rad 3: ukjent eller ikke importert bjelke «Z».',
    ]);
  });
});

describe('CSV', () => {
  it('semikolon og desimalkomma', () => {
    const rows = parseCsv(
      '﻿Navn;Material;b (mm);h (mm);L1 (m);G (kN/m)\r\nC1;C24;48;198;"3,6";0,6\r\n',
    );
    const r = importBeams(rows);
    expect(r.errors).toEqual([]);
    expect(r.beams[0].system).toEqual({ kind: 'simple', L: 3600 });
    expect(r.beams[0].loads[0].loads[0]).toEqual({ kind: 'line', q: 0.6 });
  });

  it('komma som skilletegn og anførselstegn', () => {
    expect(parseCsv('a,"b, c",d')).toEqual([['a', 'b, c', 'd']]);
  });
});

describe('akseptkriterium: 20 bjelker fra Excel', () => {
  it('skriver og leser en ekte .xlsx med 20 bjelker og punktlaster', async () => {
    const rows: Row[] = Array.from({ length: 20 }, (_, i) => [
      `E1-B${String(i + 1).padStart(2, '0')}`,
      i % 4 === 0 ? 'C24' : 'GL30c',
      i % 4 === 0 ? 48 : 140,
      i % 4 === 0 ? 198 : 315 + 45 * (i % 5),
      3 + (i % 6) * 0.5,
      i % 7 === 0 ? 3 : null,
      100,
      null,
      'overkant',
      'ja',
      'ja',
      'ja',
      1.8,
      null,
      0.5 + i * 0.05,
      2,
      null,
    ]);
    const buffer = await writeXlsxFile([
      { sheet: 'Bjelker', data: [header, ...rows] as never },
      {
        sheet: 'Punktlaster',
        data: [[...POINT_COLUMNS], ['E1-B02', 'Q_B', 8, 1.2, 'Søyle']] as never,
      },
    ]).toBuffer();
    const sheets = await readXlsxFile(buffer);
    const get = (n: string) => sheets.find((s) => s.sheet === n)!.data as Row[];
    const r = importBeams(get('Bjelker'), get('Punktlaster'));
    expect(r.errors).toEqual([]);
    expect(r.beams).toHaveLength(20);
    expect(r.beams[1].loads.some((l) => l.loads.some((x) => x.kind === 'point'))).toBe(true);
    expect(r.beams.filter((b) => b.system.kind === 'twoSpan')).toHaveLength(3);
    for (const b of r.beams) expect(summarizeBeam(b).error).toBeUndefined();
  });
});
