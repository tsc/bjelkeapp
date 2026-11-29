import { analyzeBeam, defaultSettings } from './beam';
import { dimensionsData, getMaterial } from './materials';
import type { Beam, ProjectSettings } from './model';
import type { MaterialType } from './materials/schema';
import {
  standardHeights,
  standardWidths,
  standardWidthsForHeight,
  type StandardSection,
} from './sections/standard';

/**
 * Strategi for forslag:
 * - 'width': låst bredde, finn minste høyde
 * - 'height': låst høyde, finn minste bredde
 * - 'widthFirst': øk bredden til maks før høyden (lavest mulig høyde, så smaleste bredde)
 * - 'heightFirst': øk høyden til maks før bredden (smaleste bredde, så laveste høyde)
 */
export type Lock = 'width' | 'height' | 'widthFirst' | 'heightFirst';

/** Største utnyttelse over alle kontroller. */
export function maxUtilization(beam: Beam, settings: ProjectSettings = defaultSettings): number {
  return Math.max(...analyzeBeam(beam, settings).checks.map((c) => c.utilization));
}

type Hit = {
  section: StandardSection;
  maxEta: number;
  governing: string;
  /** Største nødvendige opplegglengde (mm) når trykk ⊥ holdes utenfor; null = over 1000 mm. */
  minBearingLength?: number | null;
};

/** Grupper av kontroller som kan tas med i et forslag. */
export type CheckGroup = 'uls' | 'deflection' | 'vibration' | 'bearing';
export const CHECK_GROUPS: Record<CheckGroup, { label: string; checks: string[] }> = {
  uls: { label: 'Brudd', checks: ['bending', 'shear', 'ltb'] },
  deflection: { label: 'Nedbøyning', checks: ['deflection'] },
  vibration: { label: 'Svingninger', checks: ['vibration'] },
  bearing: { label: 'Opplegg', checks: ['bearing'] },
};
export const ALL_GROUPS = Object.keys(CHECK_GROUPS) as CheckGroup[];

/** Kontrollene som teller i forslaget. */
const counted = <T extends { id: string }>(checks: T[], groups: CheckGroup[]): T[] => {
  const ids = new Set(groups.flatMap((g) => CHECK_GROUPS[g].checks));
  return checks.filter((c) => ids.has(c.id));
};

const withSection = (beam: Beam, s: StandardSection): Beam => ({
  ...beam,
  section: { b: s.b, h: s.h, members: s.members.length > 1 ? s.members : undefined },
});

function firstThatWorks(
  beam: Beam,
  candidates: StandardSection[],
  settings: ProjectSettings,
  groups: CheckGroup[] = ALL_GROUPS,
): Hit | undefined {
  const withBearing = groups.includes('bearing');
  for (const s of candidates) {
    try {
      const a = analyzeBeam(withSection(beam, s), settings);
      const worst = counted(a.checks, groups).reduce((x, y) =>
        y.utilization > x.utilization ? y : x,
      );
      if (worst.utilization > 1) continue;
      const hit: Hit = { section: s, maxEta: worst.utilization, governing: worst.title };
      if (!withBearing) {
        const lengths = Object.values(a.checks.find((c) => c.id === 'bearing')?.values ?? {});
        hit.minBearingLength = lengths.some((l) => l === undefined)
          ? null
          : Math.max(...(lengths as number[]));
      }
      return hit;
    } catch {
      // ugyldig geometri for dette tverrsnittet, prøv neste
    }
  }
  return undefined;
}

/** Høyder utover standardlista for limtre (etter avtale), over `after`, for en gitt bredde. */
function customHeights(b: number, members: number[], after: number): StandardSection[] {
  const c = dimensionsData.glulam.customHeights;
  if (!c) return [];
  const out: StandardSection[] = [];
  const start = Math.ceil((after + 1) / c.step) * c.step;
  for (let h = start; h <= c.max; h += c.step) out.push({ b, h, members, stock: false });
  return out;
}

/** Alle tverrsnitt som kan foreslås (ett per b×h, foretrukket sammensetning). */
function allSections(type: MaterialType, extended: boolean): StandardSection[] {
  const out: StandardSection[] = [];
  for (const w of standardWidths(type)) {
    const hs = standardHeights(type, w.b);
    out.push(...hs);
    if (extended && type === 'glulam')
      out.push(...customHeights(w.b, w.members, Math.max(0, ...hs.map((x) => x.h))));
  }
  return out;
}

/**
 * Minste standardhøyde med låst bredde der alle kontroller har η ≤ 1.
 * Limtre: høyder i leverandørkatalogen for bredden (også sammensatte). Heltre: standarddimensjoner.
 */
export function findMinimumHeight(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
): StandardSection | undefined {
  const type = getMaterial(beam.material).type;
  return firstThatWorks(beam, standardHeights(type, beam.section.b), settings)?.section;
}

/** Minste standardbredde med låst høyde der alle kontroller har η ≤ 1. */
export function findMinimumWidth(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
): StandardSection | undefined {
  const type = getMaterial(beam.material).type;
  return firstThatWorks(beam, standardWidthsForHeight(type, beam.section.h), settings)?.section;
}

export type ProposalOptions = {
  /** Ta med limtrehøyder utover standardlista. */
  extendedHeights?: boolean;
  /** Kontrollgruppene som skal holde (standard: alle). Uten 'bearing' oppgis nødvendig opplegglengde. */
  groups?: CheckGroup[];
  /** Største tillatte bredde og høyde i mm. */
  maxWidth?: number;
  maxHeight?: number;
  /** Bare mål som er minst like brede og høye som bjelken nå (gjelder bredde først / høyde først). */
  notSmaller?: boolean;
  /** Største antall deler i en sammensatt bjelke (1 = bare enkeltprofiler). Standard: alle i lista. */
  maxMembers?: number;
};

export type Proposal =
  | {
      ok: true;
      section: StandardSection;
      maxEta: number;
      /** Kontrollen som har størst utnyttelse med forslaget. */
      governing: string;
      /** Høyden er utenfor standardlista. */
      custom: boolean;
      /** Samme mål som bjelken har nå. */
      unchanged: boolean;
      /** Uten gruppen 'bearing': største nødvendige opplegglengde (mm); null = over 1000 mm. */
      minBearingLength?: number | null;
    }
  | { ok: false; reason: string };

/** Grupper tverrsnitt i rader etter nøkkel, sortert stigende på nøkkel og innen rad på `inner`. */
function rows(list: StandardSection[], key: 'b' | 'h', inner: 'b' | 'h'): StandardSection[][] {
  const m = new Map<number, StandardSection[]>();
  for (const s of list) m.set(s[key], [...(m.get(s[key]) ?? []), s]);
  return [...m.entries()]
    .sort(([x], [y]) => x - y)
    .map(([, r]) => r.sort((x, y) => x[inner] - y[inner]));
}

/** Foreslå minste mål som går etter valgt strategi. */
export function proposeSection(
  beam: Beam,
  settings: ProjectSettings = defaultSettings,
  lock: Lock,
  opts: ProposalOptions = {},
): Proposal {
  let type: MaterialType;
  try {
    type = getMaterial(beam.material).type;
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) };
  }
  const { b, h } = beam.section;
  const groups = opts.groups?.length ? opts.groups : ALL_GROUPS;
  const grow = !!opts.notSmaller && (lock === 'widthFirst' || lock === 'heightFirst');
  const within = (s: StandardSection) =>
    (opts.maxMembers === undefined || s.members.length <= opts.maxMembers) &&
    (!grow || (s.b >= b && s.h >= h)) &&
    (opts.maxWidth === undefined || s.b <= opts.maxWidth) &&
    (opts.maxHeight === undefined || s.h <= opts.maxHeight);
  const test = (s: StandardSection) => firstThatWorks(beam, [s], settings, groups);

  let candidates: StandardSection[];
  let hit: Hit | undefined;
  if (lock === 'width' || lock === 'height') {
    if (lock === 'width') {
      candidates = standardHeights(type, b);
      if (opts.extendedHeights && type === 'glulam') {
        const members = standardWidths('glulam').find((w) => w.b === b)?.members ?? [b];
        candidates = [
          ...candidates,
          ...customHeights(b, members, Math.max(0, ...candidates.map((c) => c.h))),
        ];
      }
      candidates = candidates.filter(within);
      if (candidates.length === 0)
        return { ok: false, reason: `Ingen standardhøyder for bredde ${b} mm.` };
    } else {
      candidates = standardWidthsForHeight(type, h).filter(within);
      if (candidates.length === 0)
        return { ok: false, reason: `Ingen standardbredder for høyde ${h} mm.` };
    }
    hit = firstThatWorks(beam, candidates, settings, groups);
  } else {
    candidates = allSections(type, !!opts.extendedHeights).filter(within);
    if (candidates.length === 0)
      return {
        ok: false,
        reason: grow
          ? `Ingen standardmål fra dagens ${b}×${h} innenfor maks bredde og høyde.`
          : 'Ingen standardmål innenfor maks bredde og høyde.',
      };
    // Bredde først: rader per høyde (bredder innenfor). Høyde først: rader per bredde (høyder innenfor).
    const grid = lock === 'widthFirst' ? rows(candidates, 'h', 'b') : rows(candidates, 'b', 'h');
    for (const row of grid) {
      // Holder ikke største mål i raden, gjør ingen andre det heller (utnyttelsen avtar med målet).
      const top = test(row[row.length - 1]);
      if (!top) continue;
      let lo = 0;
      let hi = row.length - 1;
      hit = top;
      while (lo < hi) {
        const mid = Math.floor((lo + hi) / 2);
        const t = test(row[mid]);
        if (t) {
          hit = t;
          hi = mid;
        } else lo = mid + 1;
      }
      break;
    }
  }

  if (!hit) {
    const largest = candidates.reduce((x, y) => (y.b * y.h > x.b * x.h ? y : x));
    const range =
      lock === 'width'
        ? `Ingen høyde opp til ${largest.h} mm går med bredde ${b} mm.`
        : lock === 'height'
          ? `Ingen bredde opp til ${largest.b} mm går med høyde ${h} mm.`
          : `Ingen mål opp til ${largest.b}×${largest.h} mm går.`;
    let why = '';
    try {
      const a = analyzeBeam(withSection(beam, largest), settings);
      const worst = counted(a.checks, groups).reduce((x, y) =>
        y.utilization > x.utilization ? y : x,
      );
      const tip = worst.id === 'bearing' ? ' Øk opplegglengden, eller kjør uten opplegg.' : '';
      why = ` ${worst.title} styrer (η = ${worst.utilization.toFixed(2).replace('.', ',')} ved ${largest.b}×${largest.h}).${tip}`;
    } catch {
      // ingen forklaring
    }
    return { ok: false, reason: range + why };
  }
  const found = hit;
  const std = standardHeights(type, found.section.b).some((s) => s.h === found.section.h);
  return {
    ok: true,
    ...found,
    custom: !std,
    unchanged: found.section.b === b && found.section.h === h,
  };
}

/** Bjelken med foreslått tverrsnitt. */
export function applyProposal(beam: Beam, p: Proposal): Beam {
  return p.ok ? withSection(beam, p.section) : beam;
}
