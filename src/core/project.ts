// Prosjekt med mange bjelker: oppretting, duplisering, massehandlinger, sammendrag og fil.
import { analyzeBeam, defaultSettings, type BeamAnalysis } from './beam';
import type { Beam, LoadCase, Project, ProjectSettings, ServiceClass } from './model';
import { ProjectFileSchema } from './projectSchema';

export const newId = () => Math.random().toString(36).slice(2, 10);

export function createProject(name = 'Nytt prosjekt', beams: Beam[] = []): Project {
  return { id: newId(), name, settings: { ...defaultSettings }, beams, links: [] };
}

/** Neste ledige navn: "E1-B01" → "E1-B02" (øker siste tall), ellers "<navn> (2)". */
export function nextName(name: string, taken: string[]): string {
  const used = new Set(taken);
  const m = name.match(/^(.*?)(\d+)(\D*)$/);
  for (let i = 1; i < 1000; i++) {
    const candidate = m
      ? `${m[1]}${String(Number(m[2]) + i).padStart(m[2].length, '0')}${m[3]}`
      : `${name} (${i + 1})`;
    if (!used.has(candidate)) return candidate;
  }
  return `${name}-${newId()}`;
}

export function newBeam(taken: string[]): Beam {
  return {
    id: newId(),
    name: nextName('B00', taken),
    material: 'GL30c',
    section: { b: 140, h: 405 },
    system: { kind: 'simple', L: 6000 },
    supports: [{ length: 100 }, { length: 100 }],
    lateralRestraint: { loadPosition: 'top' },
    loads: [{ id: newId(), name: 'Egenlast', category: 'G', loads: [{ kind: 'line', q: 1 }] }],
  };
}

/** Kopi med ny id og neste ledige navn. Lasttilfellene får nye id-er. */
export function duplicateBeam(beam: Beam, taken: string[]): Beam {
  const copy = structuredClone(beam);
  return {
    ...copy,
    id: newId(),
    name: nextName(beam.name, taken),
    loads: copy.loads.map((lc) => ({ ...lc, id: newId() })),
  };
}

export type BulkChange =
  | { kind: 'material'; material: string }
  | { kind: 'serviceClass'; serviceClass: ServiceClass | undefined }
  | { kind: 'copyLoadCase'; loadCase: LoadCase }
  | { kind: 'removeLoadCase'; name: string; category: LoadCase['category'] };

const sameCase = (a: Pick<LoadCase, 'name' | 'category'>, b: Pick<LoadCase, 'name' | 'category'>) =>
  (a.name ?? '') === (b.name ?? '') && a.category === b.category;

/** Endre flere bjelker samtidig. Bjelker som ikke er valgt, beholdes uendret. */
export function applyBulk(project: Project, ids: string[], change: BulkChange): Project {
  const sel = new Set(ids);
  const beams = project.beams.map((b): Beam => {
    if (!sel.has(b.id)) return b;
    switch (change.kind) {
      case 'material':
        return { ...b, material: change.material };
      case 'serviceClass':
        return { ...b, serviceClass: change.serviceClass };
      case 'copyLoadCase': {
        // Erstatt lasttilfelle med samme navn og kategori, ellers legg til.
        const lc = { ...structuredClone(change.loadCase), id: newId() };
        const i = b.loads.findIndex((x) => sameCase(x, lc));
        const loads = i >= 0 ? b.loads.map((x, k) => (k === i ? lc : x)) : [...b.loads, lc];
        return { ...b, loads };
      }
      case 'removeLoadCase':
        return { ...b, loads: b.loads.filter((x) => !sameCase(x, change)) };
    }
  });
  return { ...project, beams };
}

export type BeamSummary = {
  id: string;
  error?: string;
  eta: Record<
    'bending' | 'shear' | 'bearing' | 'ltb' | 'deflection' | 'vibration',
    number | undefined
  >;
  maxEta: number;
  f1?: number;
  /** Største ULS-reaksjon over alle opplegg, N. */
  maxReaction?: number;
  /** Største ULS-reaksjon per opplegg, N. */
  reactions?: number[];
  analysis?: BeamAnalysis;
};

const CHECKS = ['bending', 'shear', 'bearing', 'ltb', 'deflection', 'vibration'] as const;

export function summarizeBeam(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
): BeamSummary {
  const empty = Object.fromEntries(CHECKS.map((c) => [c, undefined])) as BeamSummary['eta'];
  try {
    const a = analyzeBeam(beam, settings);
    const eta = { ...empty };
    for (const c of a.checks) {
      if ((CHECKS as readonly string[]).includes(c.id)) {
        // Avslått kontroll (uten steg) vises som tom.
        eta[c.id as (typeof CHECKS)[number]] = c.steps.length ? c.utilization : undefined;
      }
    }
    const reactions = a.supportsX.map((_, i) => Math.max(...a.uls.map((u) => u.r.R[i])));
    const steps = a.checks.find((c) => c.id === 'vibration')?.steps ?? [];
    const vib =
      steps.find((s) => s.id === 'vib-f1-dunkerley') ?? steps.find((s) => s.id === 'vib-f1-fe');
    return {
      id: beam.id,
      eta,
      maxEta: Math.max(...a.checks.map((c) => c.utilization)),
      f1: vib && Number.isFinite(vib.value) ? vib.value : undefined,
      maxReaction: Math.max(...reactions),
      reactions,
      analysis: a,
    };
  } catch (e) {
    return {
      id: beam.id,
      error: e instanceof Error ? e.message : String(e),
      eta: empty,
      maxEta: Infinity,
    };
  }
}

export const APP_VERSION = '0.5.0';

export function serializeProject(project: Project): string {
  return JSON.stringify(
    {
      format: 'bjelkeapp-prosjekt',
      version: 1,
      savedAt: new Date().toISOString(),
      appVersion: APP_VERSION,
      project,
    },
    null,
    2,
  );
}

/** Les prosjektfil. Kaster med norsk melding hvis filen er ugyldig. */
export function parseProject(text: string): Project {
  let json: unknown;
  try {
    json = JSON.parse(text);
  } catch {
    throw new Error('Filen er ikke gyldig JSON.');
  }
  const r = ProjectFileSchema.safeParse(json);
  if (!r.success) {
    const first = r.error.issues[0];
    throw new Error(
      `Ugyldig prosjektfil: ${first?.path.join('.') || 'rot'}: ${first?.message ?? 'ukjent feil'}`,
    );
  }
  const p = r.data.project as Project;
  const ids = new Set<string>();
  for (const b of p.beams) {
    if (ids.has(b.id))
      throw new Error(`Ugyldig prosjektfil: bjelke-id «${b.id}» finnes flere ganger.`);
    ids.add(b.id);
  }
  return p;
}
