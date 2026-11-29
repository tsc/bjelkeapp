// Samler analyse og kontroller for én bjelke.
import { BeamSolver, type LoadSet, type Response } from './analysis/solver';
import {
  allLoadCases,
  clipLoadSet,
  generateCombinations,
  selfWeightLoad,
  spanLengths,
  supportPositions,
  toLoadSet,
  type Combination,
  type Pattern,
} from './loads';
import { getMaterial, kdef as kdefLookup, kmod as kmodLookup, naData } from './materials';
import type { Material, NAFile } from './materials/schema';
import {
  DEFAULT_VIBRATION_CRITERION,
  type Beam,
  type CheckResult,
  type LoadCase,
  type ProjectSettings,
  type ServiceClass,
  type Support,
  type VibrationCriterion,
} from './model';
import { rectSection, type RectSection } from './sections';
import { applyOverrides, listOverrides, mergeOverrides, psiSymbol } from './overrides';
import { formatNumber } from './units';
import { bendingCheck } from './checks/bending';
import { shearCheck } from './checks/shear';
import { bearingCheck } from './checks/bearing';
import { lateralTorsionalCheck } from './checks/lateralTorsional';
import { deflectionCheck } from './checks/deflection';
import { vibrationCheck } from './checks/vibration';

export type ComboResult = { combo: Combination; r: Response };

export type BeamAnalysis = {
  beam: Beam;
  na: NAFile;
  material: Material;
  section: RectSection;
  serviceClass: ServiceClass;
  vibrationCriterion: VibrationCriterion;
  gammaM: number;
  kdef: number;
  spans: number[];
  supportsX: number[];
  supports: Support[];
  selfWeightQ: number;
  loadCases: LoadCase[];
  loadSets: Record<string, LoadSet>;
  solver: BeamSolver;
  /** Respons per lasttilfelle og mønster (karakteristisk, faktor 1). */
  caseResponses: Record<string, Record<Pattern, Response>>;
  combos: ComboResult[];
  uls: ComboResult[];
  checks: CheckResult[];
  warnings: string[];
};

export const DEFAULT_SUPPORT_LENGTH = 100;

export const defaultSettings: ProjectSettings = { serviceClass: 1, consequenceClass: 'CC2' };

function combine(
  combo: Combination,
  cases: LoadCase[],
  caseResponses: Record<string, Record<Pattern, Response>>,
): Response {
  const first = Object.values(caseResponses)[0]?.all;
  if (!first) throw new Error('Ingen lasttilfeller');
  const n = first.v.length;
  const out: Response = {
    v: new Float64Array(n),
    M: new Float64Array(n),
    VL: new Float64Array(n),
    VR: new Float64Array(n),
    R: first.R.map(() => 0),
  };
  for (const c of cases) {
    const f = combo.factors[c.id];
    if (!f) continue;
    const r = caseResponses[c.id][c.category === 'G' ? 'all' : combo.pattern];
    for (let i = 0; i < n; i++) {
      out.v[i] += f * r.v[i];
      out.M[i] += f * r.M[i];
      out.VL[i] += f * r.VL[i];
      out.VR[i] += f * r.VR[i];
    }
    r.R.forEach((R, s) => (out.R[s] += f * R));
  }
  return out;
}

export function analyzeBeam(beam: Beam, settings: ProjectSettings = defaultSettings): BeamAnalysis {
  const overrides = mergeOverrides(settings.overrides, beam.overrides);
  const na = applyOverrides(naData, overrides);
  const overridden = listOverrides(naData, overrides);
  const material = getMaterial(beam.material);
  const section = rectSection(beam.section.b, beam.section.h);
  const serviceClass = beam.serviceClass ?? settings.serviceClass;
  const gammaM = na.gammaM[material.type];
  const kdef = kdefLookup(material.type, serviceClass);
  const spans = spanLengths(beam.system);
  if (spans.some((L) => !(L > 0))) throw new Error('Spennlengder må være positive');
  const supportsX = supportPositions(beam.system);
  const supports: Support[] = supportsX.map(
    (_, i) => beam.supports?.[i] ?? { length: DEFAULT_SUPPORT_LENGTH },
  );
  const selfWeightQ = selfWeightLoad(material.rho_mean, section.A);
  const loadCases = allLoadCases(beam, selfWeightQ);
  const warnings: string[] = [];
  if (!material.verified) warnings.push('Materialverdiene er ikke verifisert (TODO verifiser).');
  if (!na.verified) warnings.push('NA-verdiene er ikke verifisert (TODO verifiser).');
  if (overridden.length) {
    const list = overridden
      .map(
        (o) =>
          `${o.category} ${psiSymbol[o.key]} = ${formatNumber(o.value)} (standard ${formatNumber(o.standard)})`,
      )
      .join(', ');
    const reason = overrides?.reason?.trim();
    warnings.push(
      `Overstyrte ψ-faktorer: ${list}. ${reason ? `Begrunnelse: ${reason}` : 'Mangler begrunnelse.'}`,
    );
  }

  const loadSets: Record<string, LoadSet> = {};
  const extra: number[] = [];
  const total = supportsX[supportsX.length - 1];
  for (const lc of loadCases) {
    const set = toLoadSet(lc, beam.system);
    for (const p of set.points) {
      if (p.x < 0 || p.x > total) throw new Error(`Punktlast utenfor bjelken (x = ${p.x} mm)`);
    }
    loadSets[lc.id] = set;
    for (const l of set.lines) extra.push(l.x1, l.x2);
    for (const p of set.points) extra.push(p.x);
  }
  // Midtpunkt i hvert spenn (for 1 kN-last og nedbøyning).
  spans.forEach((L, i) => extra.push(supportsX[i] + L / 2));

  const solver = new BeamSolver({
    supports: supportsX,
    EI: material.E0_mean * section.Iy,
    GAs: material.G_mean * section.As,
    extraPoints: extra,
  });

  const twoSpan = beam.system.kind === 'twoSpan';
  const caseResponses: Record<string, Record<Pattern, Response>> = {};
  for (const lc of loadCases) {
    const set = loadSets[lc.id];
    const all = solver.solve(set);
    caseResponses[lc.id] = twoSpan
      ? {
          all,
          span1: solver.solve(clipLoadSet(set, 0, supportsX[1], true)),
          span2: solver.solve(clipLoadSet(set, supportsX[1], total, false)),
        }
      : { all, span1: all, span2: all };
  }
  if (loadCases.length === 0) {
    const zero = solver.solve({ lines: [], points: [] });
    caseResponses['_tom'] = { all: zero, span1: zero, span2: zero };
  }

  const combinations = generateCombinations({
    loadCases,
    na,
    consequenceClass: settings.consequenceClass,
    kdef,
    twoSpan,
    kmodFor: (d) => kmodLookup(material.type, serviceClass, d),
  });
  const combos = combinations.map((combo) => ({
    combo,
    r: combine(combo, loadCases, caseResponses),
  }));
  const uls = combos.filter((c) => c.combo.type === 'ULS');

  const a: BeamAnalysis = {
    beam,
    na,
    material,
    section,
    serviceClass,
    vibrationCriterion:
      beam.vibrationCriterion ?? settings.vibrationCriterion ?? DEFAULT_VIBRATION_CRITERION,
    gammaM,
    kdef,
    spans,
    supportsX,
    supports,
    selfWeightQ,
    loadCases,
    loadSets,
    solver,
    caseResponses,
    combos,
    uls,
    checks: [],
    warnings,
  };
  a.checks = [
    bendingCheck(a),
    shearCheck(a),
    bearingCheck(a),
    lateralTorsionalCheck(a),
    deflectionCheck(a),
    vibrationCheck(a),
  ];
  return a;
}

/** Knuteindekser i spenn i (inkludert endene). */
export function nodesInSpan(a: BeamAnalysis, i: number): number[] {
  const x0 = a.supportsX[i];
  const x1 = a.supportsX[i + 1];
  return a.solver.x.flatMap((x, k) => (x >= x0 - 1e-6 && x <= x1 + 1e-6 ? [k] : []));
}

/** kh (3.2/3.3). */
export function khFactor(a: Pick<BeamAnalysis, 'na' | 'material'>, h: number): number {
  const p = a.na.kh[a.material.type];
  return h < p.hRef ? Math.min((p.hRef / h) ** p.exponent, p.max) : 1;
}
