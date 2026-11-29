// Import av bjelker fra regneark (Excel/CSV). Ren TypeScript: tar inn rader, gir bjelker og feil.
import { findMaterial } from './materials';
import type { Beam, Load, LoadCase, LoadCategory, ServiceClass } from './model';
import { newId, nextName } from './project';
import { findCatalogSection } from './sections/catalog';

export type Cell = string | number | boolean | Date | null | undefined;
export type Row = Cell[];

export type ImportResult = {
  beams: Beam[];
  /** Rader som ikke kunne importeres, med grunn. */
  errors: string[];
  /** Ting som ble antatt eller justert. */
  warnings: string[];
};

const CATEGORIES: LoadCategory[] = ['G', 'Q_A', 'Q_B', 'Q_C', 'Q_D', 'Q_E', 'Q_H', 'S', 'W'];
const CATEGORY_NAME: Record<LoadCategory, string> = {
  G: 'Egenlast',
  Q_A: 'Nyttelast A',
  Q_B: 'Nyttelast B',
  Q_C: 'Nyttelast C',
  Q_D: 'Nyttelast D',
  Q_E: 'Nyttelast E',
  Q_H: 'Nyttelast tak',
  S: 'Snø',
  W: 'Vind',
};

/** Malens kolonner (arket «Bjelker»). */
export const BEAM_COLUMNS = [
  'Navn',
  'Material',
  'b (mm)',
  'h (mm)',
  'L1 (m)',
  'L2 (m)',
  'Opplegg (mm)',
  'Klimaklasse',
  'Lastangrep',
  'Avstivet',
  'Egenvekt',
  'Svingning',
  'Lastbredde (m)',
  'G (kN/m)',
  'G (kN/m²)',
  'Q_B (kN/m²)',
  'S (kN/m²)',
] as const;

/** Malens kolonner (arket «Punktlaster»). */
export const POINT_COLUMNS = ['Bjelke', 'Kategori', 'P (kN)', 'x (m)', 'Navn'] as const;

/** Eksempelrader til malen. */
export const TEMPLATE_BEAMS: Row[] = [
  [
    'B01',
    'GL30c',
    140,
    405,
    7.2,
    null,
    120,
    null,
    'overkant',
    'nei',
    'ja',
    'nei',
    3.6,
    null,
    0.5,
    null,
    2.0,
  ],
  [
    'B02',
    'C24',
    48,
    223,
    4.2,
    null,
    70,
    null,
    'overkant',
    'ja',
    'ja',
    'ja',
    0.6,
    null,
    0.6,
    2.0,
    null,
  ],
  [
    'B03',
    'GL30c',
    115,
    360,
    5.0,
    4.0,
    100,
    null,
    'overkant',
    'ja',
    'ja',
    'ja',
    2.4,
    1.5,
    0.8,
    2.0,
    null,
  ],
];
export const TEMPLATE_POINTS: Row[] = [['B03', 'Q_B', 12, 2.5, 'Søyle']];

/** Kolonnenøkkel: små bokstaver, uten mellomrom og enhet. «G (kN/m²)» → { key: 'g', unit: 'kn/m2' }. */
function parseHeader(h: Cell): { key: string; unit: string } {
  const s = String(h ?? '')
    .trim()
    .toLowerCase()
    .replace(/²/g, '2');
  const m = s.match(/^(.*?)\s*(?:\[(.*)\]|\((.*)\))?$/);
  const key = (m?.[1] ?? s).replace(/[\s_\-.]/g, '');
  const unit = (m?.[2] ?? m?.[3] ?? '').replace(/\s/g, '');
  return { key, unit };
}

const ALIASES: Record<string, string[]> = {
  name: ['navn', 'name', 'bjelke', 'id'],
  material: ['material', 'materiale', 'fasthetsklasse', 'klasse'],
  b: ['b', 'bredde'],
  h: ['h', 'høyde', 'hoyde'],
  L1: ['l1', 'l', 'spenn', 'lengde', 'spenn1'],
  L2: ['l2', 'spenn2'],
  support: ['opplegg', 'opplegglengde', 'oppleggslengde'],
  serviceClass: ['klimaklasse', 'kk'],
  loadPosition: ['lastangrep'],
  restrained: ['avstivet', 'kippavstivet'],
  selfWeight: ['egenvekt'],
  vibration: ['svingning', 'svingninger'],
  width: ['lastbredde'],
  beam: ['bjelke', 'navn'],
  category: ['kategori', 'lastkategori'],
  P: ['p', 'last', 'punktlast'],
  x: ['x', 'posisjon', 'avstand'],
  loadName: ['navn', 'beskrivelse'],
};

function categoryOf(key: string): LoadCategory | undefined {
  const k = key.toUpperCase().replace(/^Q(?=[A-H]$)/, 'Q_');
  if ((CATEGORIES as string[]).includes(k)) return k as LoadCategory;
  if (key === 'snø' || key === 'sno') return 'S';
  if (key === 'vind') return 'W';
  if (key === 'egenlast') return 'G';
  return undefined;
}

/** Tall fra celle: godtar desimalkomma og tom celle. NaN hvis ugyldig. */
export function num(c: Cell): number | undefined {
  if (c === null || c === undefined || c === '') return undefined;
  if (typeof c === 'number') return c;
  if (typeof c === 'boolean' || c instanceof Date) return NaN;
  const t = c.trim().replace(/\s/g, '').replace(',', '.');
  if (t === '') return undefined;
  const v = Number(t);
  return Number.isFinite(v) ? v : NaN;
}

function yesNo(c: Cell): boolean | undefined {
  if (c === null || c === undefined || c === '') return undefined;
  if (typeof c === 'boolean') return c;
  const t = String(c).trim().toLowerCase();
  if (['ja', 'j', 'yes', 'y', 'x', '1', 'sann', 'true'].includes(t)) return true;
  if (['nei', 'n', 'no', '0', 'usann', 'false'].includes(t)) return false;
  return undefined;
}

function findCol(headers: { key: string; unit: string }[], field: string): number {
  return headers.findIndex((h) => ALIASES[field].includes(h.key));
}

const isEmptyRow = (r: Row) =>
  r.every((c) => c === null || c === undefined || String(c).trim() === '');

/**
 * Importer bjelker. `beamRows` er arket «Bjelker» med overskrift i første rad,
 * `pointRows` er arket «Punktlaster» (valgfritt). `taken` er navn som finnes fra før.
 */
export function importBeams(
  beamRows: Row[],
  pointRows: Row[] = [],
  taken: string[] = [],
): ImportResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const beams: Beam[] = [];
  const headerIndex = beamRows.findIndex((r) => !isEmptyRow(r));
  if (headerIndex < 0) return { beams, errors: ['Arket «Bjelker» er tomt.'], warnings };
  const headers = beamRows[headerIndex].map(parseHeader);
  const col = (f: string) => findCol(headers, f);
  const c = {
    name: col('name'),
    material: col('material'),
    b: col('b'),
    h: col('h'),
    L1: col('L1'),
    L2: col('L2'),
    support: col('support'),
    serviceClass: col('serviceClass'),
    loadPosition: col('loadPosition'),
    restrained: col('restrained'),
    selfWeight: col('selfWeight'),
    vibration: col('vibration'),
    width: col('width'),
  };
  for (const [f, label] of [
    ['name', 'Navn'],
    ['b', 'b (mm)'],
    ['h', 'h (mm)'],
    ['L1', 'L1 (m)'],
  ] as const) {
    if (c[f] < 0) errors.push(`Mangler kolonnen «${label}».`);
  }
  if (errors.length) return { beams, errors, warnings };

  // Lastkolonner: kategori + enhet kN/m eller kN/m².
  const loadCols = headers.flatMap((h, i) => {
    const cat = categoryOf(h.key);
    if (!cat) return [];
    const unit = h.unit.replace('kn', 'kN');
    if (unit === 'kN/m' || unit === '') return [{ i, cat, area: false }];
    if (unit === 'kN/m2') return [{ i, cat, area: true }];
    warnings.push(
      `Kolonnen «${String(beamRows[headerIndex][i])}» har ukjent enhet og er hoppet over.`,
    );
    return [];
  });

  const names = [...taken];
  const byName = new Map<string, Beam>();
  for (let r = headerIndex + 1; r < beamRows.length; r++) {
    const row = beamRows[r];
    if (isEmptyRow(row)) continue;
    const at = `Rad ${r + 1}`;
    const rowErrors: string[] = [];
    const get = (i: number) => (i >= 0 ? row[i] : undefined);
    const need = (i: number, label: string) => {
      const v = num(get(i));
      if (v === undefined) rowErrors.push(`mangler ${label}`);
      else if (!(v > 0)) rowErrors.push(`ugyldig ${label} «${String(get(i))}»`);
      return v ?? NaN;
    };
    const rawName = String(get(c.name) ?? '').trim();
    if (!rawName) rowErrors.push('mangler navn');
    const material = String(get(c.material) ?? '').trim() || 'GL30c';
    const mat = findMaterial(material);
    if (!mat) rowErrors.push(`ukjent material «${material}»`);
    const b = need(c.b, 'b');
    const h = need(c.h, 'h');
    const L1 = need(c.L1, 'L1');
    const L2raw = num(get(c.L2));
    if (L2raw !== undefined && !(L2raw > 0)) rowErrors.push(`ugyldig L2 «${String(get(c.L2))}»`);
    const supportLen = num(get(c.support)) ?? 100;
    if (!(supportLen > 0)) rowErrors.push('ugyldig opplegglengde');
    const sc = num(get(c.serviceClass));
    if (sc !== undefined && ![1, 2, 3].includes(sc))
      rowErrors.push(`ugyldig klimaklasse «${String(get(c.serviceClass))}»`);
    const posText = String(get(c.loadPosition) ?? '')
      .trim()
      .toLowerCase();
    const loadPosition = posText.startsWith('t')
      ? 'centroid'
      : posText.startsWith('u')
        ? 'bottom'
        : 'top';
    const width = num(get(c.width));

    const loads: LoadCase[] = [];
    for (const lc of loadCols) {
      const v = num(row[lc.i]);
      if (v === undefined || v === 0) continue;
      if (Number.isNaN(v)) {
        rowErrors.push(`ugyldig last i «${String(beamRows[headerIndex][lc.i])}»`);
        continue;
      }
      let load: Load;
      if (lc.area) {
        if (!(width && width > 0)) {
          rowErrors.push(`flatelast i «${String(beamRows[headerIndex][lc.i])}» krever lastbredde`);
          continue;
        }
        load = { kind: 'area', p: v / 1000, tributaryWidth: width * 1000 };
      } else load = { kind: 'line', q: v };
      const existing = loads.find((x) => x.category === lc.cat);
      if (existing) existing.loads.push(load);
      else
        loads.push({ id: newId(), name: CATEGORY_NAME[lc.cat], category: lc.cat, loads: [load] });
    }

    if (rowErrors.length) {
      errors.push(`${at} (${rawName || 'uten navn'}): ${rowErrors.join(', ')}.`);
      continue;
    }
    let name = rawName;
    if (names.includes(name)) {
      name = nextName(rawName, names);
      warnings.push(`${at}: navnet «${rawName}» finnes fra før og er endret til «${name}».`);
    }
    names.push(name);
    const twoSpan = L2raw !== undefined;
    const nSup = twoSpan ? 3 : 2;
    const members = mat!.type === 'glulam' ? findCatalogSection(b, h)?.members : undefined;
    const beam: Beam = {
      id: newId(),
      name,
      material: mat!.id,
      section: { b, h, members: members && members.length > 1 ? members : undefined },
      system: twoSpan
        ? { kind: 'twoSpan', L1: L1 * 1000, L2: L2raw! * 1000 }
        : { kind: 'simple', L: L1 * 1000 },
      supports: Array.from({ length: nSup }, () => ({ length: supportLen })),
      serviceClass: sc as ServiceClass | undefined,
      lateralRestraint: { loadPosition, fullyRestrained: yesNo(get(c.restrained)) ?? false },
      selfWeight: yesNo(get(c.selfWeight)) ?? true,
      checkVibration: yesNo(get(c.vibration)) ?? true,
      loads,
    };
    if (!loads.length) warnings.push(`${at} (${name}): ingen laster (bare egenvekt).`);
    beams.push(beam);
    byName.set(rawName, beam);
  }

  // Punktlaster
  const pIndex = pointRows.findIndex((r) => !isEmptyRow(r));
  if (pIndex >= 0) {
    const ph = pointRows[pIndex].map(parseHeader);
    const pc = {
      beam: findCol(ph, 'beam'),
      category: findCol(ph, 'category'),
      P: findCol(ph, 'P'),
      x: findCol(ph, 'x'),
    };
    const nameCol = ph.findIndex((h, i) => i !== pc.beam && ALIASES.loadName.includes(h.key));
    if (pc.beam < 0 || pc.P < 0 || pc.x < 0) {
      errors.push('Punktlaster: mangler kolonnene «Bjelke», «P (kN)» og «x (m)».');
    } else {
      for (let r = pIndex + 1; r < pointRows.length; r++) {
        const row = pointRows[r];
        if (isEmptyRow(row)) continue;
        const at = `Punktlaster rad ${r + 1}`;
        const beamName = String(row[pc.beam] ?? '').trim();
        const beam = byName.get(beamName);
        const P = num(row[pc.P]);
        const x = num(row[pc.x]);
        const cat = categoryOf(parseHeader(row[pc.category] ?? 'G').key) ?? undefined;
        const problems: string[] = [];
        if (!beam) problems.push(`ukjent eller ikke importert bjelke «${beamName}»`);
        if (P === undefined || Number.isNaN(P)) problems.push('ugyldig P');
        if (x === undefined || Number.isNaN(x) || x < 0) problems.push('ugyldig x');
        if (!cat) problems.push(`ukjent kategori «${String(row[pc.category])}»`);
        if (beam && x !== undefined && !Number.isNaN(x)) {
          const total =
            beam.system.kind === 'simple' ? beam.system.L : beam.system.L1 + beam.system.L2;
          if (x * 1000 > total) problems.push(`x = ${x} m er utenfor bjelken`);
        }
        if (problems.length) {
          errors.push(`${at}: ${problems.join(', ')}.`);
          continue;
        }
        const name = String((nameCol >= 0 ? row[nameCol] : '') ?? '').trim() || `Punktlast ${cat}`;
        const load: Load = { kind: 'point', P: P! * 1000, x: x! * 1000 };
        const lc = beam!.loads.find((l) => l.category === cat && l.name === name);
        if (lc) lc.loads.push(load);
        else beam!.loads.push({ id: newId(), name, category: cat!, loads: [load] });
      }
    }
  }
  return { beams, errors, warnings };
}

/** Enkel CSV-leser: semikolon, komma eller tab som skilletegn, anførselstegn støttes. */
export function parseCsv(text: string): Row[] {
  const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/);
  const first = lines.find((l) => l.trim()) ?? '';
  const sep = [';', '\t', ','].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  return lines.map((line) => {
    const out: string[] = [];
    let cur = '';
    let quoted = false;
    for (let i = 0; i < line.length; i++) {
      const ch = line[i];
      if (quoted) {
        if (ch === '"' && line[i + 1] === '"') {
          cur += '"';
          i++;
        } else if (ch === '"') quoted = false;
        else cur += ch;
      } else if (ch === '"') quoted = true;
      else if (ch === sep) {
        out.push(cur);
        cur = '';
      } else cur += ch;
    }
    out.push(cur);
    return out;
  });
}
