// Lasttilfeller og lastkombinasjoner (NS-EN 1990 + NA). PLAN.md §5.
import type { Beam, BeamSystem, ConsequenceClass, LoadCase, LoadDuration } from '../model';
import type { NAFile } from '../materials/schema';
import type { GlobalLineLoad, GlobalPointLoad, LoadSet } from '../analysis/solver';
import { g } from '../units';

export const SELF_WEIGHT_ID = 'egenvekt';

/** Varighet fra kortest (høyest kmod) til lengst. */
const DURATION_ORDER: LoadDuration[] = ['I', 'S', 'M', 'L', 'P'];
export const durationLabel: Record<LoadDuration, string> = {
  P: 'permanent',
  L: 'langtids',
  M: 'middels',
  S: 'korttids',
  I: 'momentan',
};

export function spanLengths(system: BeamSystem): number[] {
  return system.kind === 'simple' ? [system.L] : [system.L1, system.L2];
}

export function supportPositions(system: BeamSystem): number[] {
  return system.kind === 'simple' ? [0, system.L] : [0, system.L1, system.L1 + system.L2];
}

export function loadDuration(lc: LoadCase, na: NAFile): LoadDuration {
  return lc.duration ?? na.loadDuration[lc.category];
}

export function shortestDuration(durations: LoadDuration[]): LoadDuration {
  return DURATION_ORDER.find((d) => durations.includes(d)) ?? 'P';
}

/** Egenvekt q = ρmean·A·g i N/mm. */
export function selfWeightLoad(rhoMean: number, A: number): number {
  return rhoMean * 1e-9 * A * g;
}

/** Gjør om lastene i et lasttilfelle til globale linje- og punktlaster. */
export function toLoadSet(lc: LoadCase, system: BeamSystem): LoadSet {
  const spans = spanLengths(system);
  const starts = supportPositions(system);
  const total = starts[starts.length - 1];
  const lines: GlobalLineLoad[] = [];
  const points: GlobalPointLoad[] = [];
  const range = (span: 1 | 2 | undefined, x1?: number, x2?: number): [number, number] => {
    if (span && span <= spans.length) {
      const s0 = starts[span - 1];
      return [s0 + (x1 ?? 0), s0 + (x2 ?? spans[span - 1])];
    }
    return [x1 ?? 0, x2 ?? total];
  };
  for (const l of lc.loads) {
    if (l.kind === 'point') points.push({ P: l.P, x: l.x });
    else {
      const q = l.kind === 'line' ? l.q : l.p * l.tributaryWidth;
      const [x1, x2] = range(
        l.span,
        l.kind === 'line' ? l.x1 : undefined,
        l.kind === 'line' ? l.x2 : undefined,
      );
      if (x2 > x1) lines.push({ q, x1: Math.max(0, x1), x2: Math.min(total, x2) });
    }
  }
  return { lines, points };
}

/** Del av et lastsett innenfor [a, b]. */
export function clipLoadSet(set: LoadSet, a: number, b: number, includeRightEnd: boolean): LoadSet {
  return {
    lines: set.lines
      .map((l) => ({ q: l.q, x1: Math.max(l.x1, a), x2: Math.min(l.x2, b) }))
      .filter((l) => l.x2 > l.x1),
    points: set.points.filter((p) => p.x >= a && (includeRightEnd ? p.x <= b : p.x < b)),
  };
}

export type Pattern = 'all' | 'span1' | 'span2';
export const patternLabel: Record<Pattern, string> = {
  all: '',
  span1: 'Q på spenn 1',
  span2: 'Q på spenn 2',
};

export type CombinationType = 'ULS' | 'SLS-char' | 'SLS-freq' | 'SLS-qp' | 'SLS-fin';

export type Combination = {
  id: string;
  type: CombinationType;
  /** Ligning, f.eks. "6.10b" */
  eq: string;
  label: string;
  /** Faktor per lasttilfelle-id (bare ikke-null faktorer). */
  factors: Record<string, number>;
  /** Leddene med formel for faktoren (γ, ψ, kdef). */
  terms: CombinationTerm[];
  /** Mønster for variable laster (G alltid på hele bjelken). */
  pattern: Pattern;
  leading?: string;
  /** Kortest lastvarighet i kombinasjonen og tilhørende kmod (bare ULS). */
  duration: LoadDuration;
  kmod?: number;
};

export type CombinationInput = {
  loadCases: LoadCase[];
  na: NAFile;
  consequenceClass: ConsequenceClass;
  kdef: number;
  twoSpan: boolean;
  kmodFor: (d: LoadDuration) => number;
};

function subsets<T>(items: T[]): T[][] {
  if (items.length > 6) return [items];
  const out: T[][] = [];
  for (let mask = 0; mask < 1 << items.length; mask++)
    out.push(items.filter((_, i) => mask & (1 << i)));
  return out;
}

function caseLabel(lc: LoadCase, all: LoadCase[]): string {
  const sameCat = all.filter((c) => c.category === lc.category);
  if (lc.category === 'G') return 'G';
  return sameCat.length > 1 ? `${lc.category}(${lc.name ?? lc.id})` : lc.category;
}

const num = (v: number) => Number(v.toFixed(3)).toString().replace('.', ',');

/** Bygg lesbar ID, f.eks. "ULS-6.10b: 1,2G + 1,5S + 1,05Q_A". */
function buildLabel(
  prefix: string,
  factors: Record<string, number>,
  cases: LoadCase[],
  pattern: Pattern,
) {
  const gCases = cases.filter((c) => c.category === 'G' && factors[c.id]);
  const parts: string[] = [];
  if (gCases.length) {
    const fG = factors[gCases[0].id];
    parts.push(`${fG === 1 ? '' : num(fG)}G`);
  }
  for (const c of cases) {
    if (c.category === 'G' || !factors[c.id]) continue;
    const f = factors[c.id];
    parts.push(`${f === 1 ? '' : num(f)}${caseLabel(c, cases)}`);
  }
  const pat = patternLabel[pattern];
  return `${prefix}: ${parts.join(' + ') || '0'}${pat ? ` [${pat}]` : ''}`;
}

/** Ett ledd i en kombinasjon: lasttilfelle, faktor og hvordan faktoren er satt sammen. */
export type CombinationTerm = {
  caseId: string;
  factor: number;
  /** Lesbar formel, f.eks. "γQ·ψ0 = 1,5·0,7". */
  formula: string;
};

const n = (v: number) => num(v);

/** Generer alle lastkombinasjoner (bruddgrense og bruksgrense). */
export function generateCombinations(input: CombinationInput): Combination[] {
  const { loadCases, na, consequenceClass, kdef, twoSpan, kmodFor } = input;
  const G = loadCases.filter((c) => c.category === 'G');
  const Q = loadCases.filter((c) => c.category !== 'G');
  const psi = (c: LoadCase) => na.psi[c.category as Exclude<typeof c.category, 'G'>];
  const KFI = na.KFI[consequenceClass];
  const kfi = (sym: string, vals: string) =>
    KFI === 1 ? `${sym} = ${vals}` : `KFI·${sym} = ${n(KFI)}·${vals}`;
  const { eq610a, eq610b, gammaGfav } = na.partialFactors;
  const patterns: Pattern[] = twoSpan && Q.length ? ['all', 'span1', 'span2'] : ['all'];
  const out: Combination[] = [];
  const seen = new Set<string>();
  type T = [LoadCase, number, string];

  const add = (
    type: CombinationType,
    eq: string,
    prefix: string,
    g: [number, string],
    qTerms: T[],
    leading?: string,
  ) => {
    const all: T[] = [...G.map((c): T => [c, g[0], g[1]]), ...qTerms].filter(([, f]) => f);
    const factors: Record<string, number> = {};
    for (const [c, f] of all) factors[c.id] = f;
    const terms = all.map(([c, factor, formula]) => ({ caseId: c.id, factor, formula }));
    const durations = loadCases.filter((c) => factors[c.id]).map((c) => loadDuration(c, na));
    const duration = shortestDuration(durations);
    const qPresent = qTerms.some(([, f]) => f);
    for (const pattern of qPresent ? patterns : (['all'] as Pattern[])) {
      const key = `${type}|${pattern}|${JSON.stringify(Object.entries(factors).sort())}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        id: `${type}-${out.length + 1}`,
        type,
        eq,
        label: buildLabel(prefix, factors, loadCases, pattern),
        factors,
        terms,
        pattern,
        leading,
        duration,
        kmod: type === 'ULS' ? kmodFor(duration) : undefined,
      });
    }
  };

  // Bruddgrense: alle delmengder av variable laster, så kmod for kortest varighet blir riktig.
  const g610a: [number, string] = [KFI * eq610a.gammaG, kfi('γG', n(eq610a.gammaG))];
  const g610b: [number, string] = [KFI * eq610b.xiGammaG, kfi('ξ·γG', n(eq610b.xiGammaG))];
  const gFav: [number, string] = [gammaGfav, `γG,inf = ${n(gammaGfav)}`];
  for (const S of subsets(Q)) {
    add(
      'ULS',
      '6.10a',
      'ULS-6.10a',
      g610a,
      S.map((c): T =>
        eq610a.useCombinationFactor
          ? [
              c,
              KFI * eq610a.gammaQ * psi(c).psi0,
              kfi('γQ·ψ0', `${n(eq610a.gammaQ)}·${n(psi(c).psi0)}`),
            ]
          : [c, KFI * eq610a.gammaQ, kfi('γQ', n(eq610a.gammaQ))],
      ),
    );
    for (const lead of S) {
      const qf = S.map((c): T =>
        c === lead
          ? [c, KFI * eq610b.gammaQ, kfi('γQ', n(eq610b.gammaQ))]
          : [
              c,
              KFI * eq610b.gammaQ * psi(c).psi0,
              kfi('γQ·ψ0', `${n(eq610b.gammaQ)}·${n(psi(c).psi0)}`),
            ],
      );
      add('ULS', '6.10b', 'ULS-6.10b', g610b, qf, lead.id);
      if (twoSpan) add('ULS', '6.10b', 'ULS-6.10b (G gunstig)', gFav, qf, lead.id);
    }
  }

  // Bruksgrense
  const gOne: [number, string] = [1, '1'];
  const gFin: [number, string] = [1 + kdef, `1 + kdef = 1 + ${n(kdef)}`];
  if (Q.length === 0) {
    add('SLS-char', 'karakteristisk', 'SLS-kar', gOne, []);
    add('SLS-qp', 'tilnærmet permanent', 'SLS-perm', gOne, []);
    add('SLS-fin', 'w_fin', 'SLS-fin', gFin, []);
  }
  for (const lead of Q) {
    add(
      'SLS-char',
      'karakteristisk',
      'SLS-kar',
      gOne,
      Q.map((c): T => (c === lead ? [c, 1, '1'] : [c, psi(c).psi0, `ψ0 = ${n(psi(c).psi0)}`])),
      lead.id,
    );
    add(
      'SLS-freq',
      'ofte forekommende',
      'SLS-ofte',
      gOne,
      Q.map((c): T =>
        c === lead
          ? [c, psi(c).psi1, `ψ1 = ${n(psi(c).psi1)}`]
          : [c, psi(c).psi2, `ψ2 = ${n(psi(c).psi2)}`],
      ),
      lead.id,
    );
    add(
      'SLS-fin',
      'w_fin',
      'SLS-fin',
      gFin,
      Q.map((c): T =>
        c === lead
          ? [c, 1 + psi(c).psi2 * kdef, `1 + ψ2·kdef = 1 + ${n(psi(c).psi2)}·${n(kdef)}`]
          : [
              c,
              psi(c).psi0 + psi(c).psi2 * kdef,
              `ψ0 + ψ2·kdef = ${n(psi(c).psi0)} + ${n(psi(c).psi2)}·${n(kdef)}`,
            ],
      ),
      lead.id,
    );
  }
  if (Q.length)
    add(
      'SLS-qp',
      'tilnærmet permanent',
      'SLS-perm',
      gOne,
      Q.map((c): T => [c, psi(c).psi2, `ψ2 = ${n(psi(c).psi2)}`]),
    );
  return out;
}

/** Alle lasttilfeller inkludert automatisk egenvekt. */
export function allLoadCases(beam: Beam, selfWeightQ: number): LoadCase[] {
  const cases = [...beam.loads];
  // Reaksjoner fra bjelker som ligger på: samme variable last (kategori, navn og varighet) som et
  // eget lasttilfelle er samme påvirkning og slås sammen med det. Ellers eget tilfelle.
  for (const lc of beam.linked?.loads ?? []) {
    const name = (lc.name ?? '').trim().toLowerCase();
    const i =
      lc.category === 'G'
        ? -1
        : cases.findIndex(
            (c) =>
              !c.linked &&
              c.category === lc.category &&
              (c.name ?? '').trim().toLowerCase() === name &&
              (c.duration ?? lc.duration) === lc.duration,
          );
    if (i >= 0) cases[i] = { ...cases[i], loads: [...cases[i].loads, ...lc.loads] };
    else cases.push(lc);
  }
  if (beam.selfWeight !== false && selfWeightQ > 0) {
    cases.unshift({
      id: SELF_WEIGHT_ID,
      name: 'Egenvekt bjelke',
      category: 'G',
      duration: 'P',
      loads: [{ kind: 'line', q: selfWeightQ }],
    });
  }
  return cases;
}
