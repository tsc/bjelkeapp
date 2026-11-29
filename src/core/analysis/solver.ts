// 1D Timoshenko-bjelke (PLAN.md §6). Frihetsgrader per knute: v (nedbøyning, positiv nedover) og θ.
// Elementet bruker eksakt («interdependent») interpolasjon, så knuteverdiene er eksakte.
import { cholesky, choleskySolve, dot, matVec } from './linalg';

export type GlobalLineLoad = { q: number; x1: number; x2: number }; // N/mm, mm
export type GlobalPointLoad = { P: number; x: number }; // N, mm
export type LoadSet = { lines: GlobalLineLoad[]; points: GlobalPointLoad[] };

export type BeamModel = {
  /** Opplegg (x i mm), sortert, første = 0, siste = bjelkelengde. */
  supports: number[];
  /** Bøyestivhet E·I i N·mm². */
  EI: number;
  /** Skjærstivhet κ·G·A i N. Infinity gir Euler–Bernoulli. */
  GAs: number;
  /** Punkter som må være knuter (lastpunkter, lastgrenser). */
  extraPoints?: number[];
  /** Minste antall elementer per spenn (standard 40, minimum 20). */
  elementsPerSpan?: number;
};

export type Response = {
  /** Nedbøyning per knute, mm (positiv nedover). */
  v: Float64Array;
  /** Moment per knute, Nmm (positivt = strekk i underkant). */
  M: Float64Array;
  /** Skjærkraft rett til venstre og høyre for knuten, N. */
  VL: Float64Array;
  VR: Float64Array;
  /** Oppleggsreaksjoner, N (positiv oppover). */
  R: number[];
};

const EPS = 1e-6;

function buildMesh(model: BeamModel): number[] {
  const nEl = Math.max(20, model.elementsPerSpan ?? 40);
  const L = model.supports[model.supports.length - 1];
  const crit = [...model.supports, ...(model.extraPoints ?? [])]
    .filter((x) => x >= -EPS && x <= L + EPS)
    .map((x) => Math.min(Math.max(x, 0), L))
    .sort((a, b) => a - b);
  const pts: number[] = [];
  for (const x of crit) if (pts.length === 0 || x - pts[pts.length - 1] > EPS) pts.push(x);
  const nodes: number[] = [pts[0]];
  for (let s = 0; s < model.supports.length - 1; s++) {
    const a = model.supports[s];
    const b = model.supports[s + 1];
    const hMax = (b - a) / nEl;
    const inSpan = pts.filter((x) => x > a + EPS && x <= b + EPS);
    let prev = a;
    for (const x of inSpan) {
      const n = Math.max(1, Math.ceil((x - prev) / hMax - 1e-9));
      for (let i = 1; i <= n; i++) nodes.push(prev + ((x - prev) * i) / n);
      prev = x;
    }
  }
  return nodes;
}

export class BeamSolver {
  readonly x: number[];
  readonly supportNodes: number[];
  private readonly nDof: number;
  private readonly K: Float64Array;
  private readonly free: number[];
  private readonly Kff: Float64Array;
  private readonly Lff: Float64Array;

  constructor(readonly model: BeamModel) {
    if (model.supports.length < 2) throw new Error('Minst to opplegg kreves');
    this.x = buildMesh(model);
    this.supportNodes = model.supports.map((s) => this.nodeAt(s));
    const n = (this.nDof = 2 * this.x.length);
    const K = (this.K = new Float64Array(n * n));
    for (let e = 0; e < this.x.length - 1; e++) {
      const ke = this.elementStiffness(this.x[e + 1] - this.x[e]);
      const dofs = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3];
      for (let i = 0; i < 4; i++) for (let j = 0; j < 4; j++) K[dofs[i] * n + dofs[j]] += ke[i][j];
    }
    const fixed = new Set(this.supportNodes.map((i) => 2 * i));
    this.free = [...Array(n).keys()].filter((d) => !fixed.has(d));
    this.Kff = this.reduce(K);
    this.Lff = cholesky(this.Kff, this.free.length);
  }

  /** Indeks til knuten ved x. */
  nodeAt(x: number): number {
    let best = 0;
    for (let i = 1; i < this.x.length; i++)
      if (Math.abs(this.x[i] - x) < Math.abs(this.x[best] - x)) best = i;
    if (Math.abs(this.x[best] - x) > 1e-3) throw new Error(`Ingen knute ved x = ${x}`);
    return best;
  }

  get length(): number {
    return this.x[this.x.length - 1];
  }

  private elementStiffness(L: number): number[][] {
    const { EI, GAs } = this.model;
    const phi = Number.isFinite(GAs) ? (12 * EI) / (GAs * L * L) : 0;
    const c = EI / (L ** 3 * (1 + phi));
    return [
      [12 * c, 6 * L * c, -12 * c, 6 * L * c],
      [6 * L * c, (4 + phi) * L * L * c, -6 * L * c, (2 - phi) * L * L * c],
      [-12 * c, -6 * L * c, 12 * c, -6 * L * c],
      [6 * L * c, (2 - phi) * L * L * c, -6 * L * c, (4 + phi) * L * L * c],
    ];
  }

  private reduce(A: Float64Array): Float64Array {
    const m = this.free.length;
    const n = this.nDof;
    const R = new Float64Array(m * m);
    for (let i = 0; i < m; i++)
      for (let j = 0; j < m; j++) R[i * m + j] = A[this.free[i] * n + this.free[j]];
    return R;
  }

  /** Elementlengder dekket av linjelast (knutene ligger i lastgrensene). */
  private lineLoadOnElement(l: GlobalLineLoad, e: number): number {
    const a = this.x[e];
    const b = this.x[e + 1];
    const mid = (a + b) / 2;
    return mid > Math.min(l.x1, l.x2) && mid < Math.max(l.x1, l.x2) ? l.q : 0;
  }

  private loadVector(load: LoadSet): Float64Array {
    const F = new Float64Array(this.nDof);
    for (const l of load.lines) {
      for (let e = 0; e < this.x.length - 1; e++) {
        const q = this.lineLoadOnElement(l, e);
        if (q === 0) continue;
        const L = this.x[e + 1] - this.x[e];
        F[2 * e] += (q * L) / 2;
        F[2 * e + 1] += (q * L * L) / 12;
        F[2 * e + 2] += (q * L) / 2;
        F[2 * e + 3] -= (q * L * L) / 12;
      }
    }
    for (const p of load.points) F[2 * this.nodeAt(p.x)] += p.P;
    return F;
  }

  solve(load: LoadSet): Response {
    const F = this.loadVector(load);
    const uf = choleskySolve(
      this.Lff,
      this.free.length,
      Float64Array.from(this.free, (d) => F[d]),
    );
    const u = new Float64Array(this.nDof);
    this.free.forEach((d, i) => (u[d] = uf[i]));
    const n = this.nDof;
    const R = this.supportNodes.map((node) => {
      const d = 2 * node;
      let ku = 0;
      for (let j = 0; j < n; j++) ku += this.K[d * n + j] * u[j];
      return F[d] - ku;
    });
    const nn = this.x.length;
    const v = new Float64Array(nn);
    for (let i = 0; i < nn; i++) v[i] = u[2 * i];
    const { M, VL, VR } = this.internalForces(load, R);
    return { v, M, VL, VR, R };
  }

  /** M og V fra likevekt med kjente reaksjoner (eksakt). */
  private internalForces(load: LoadSet, R: number[]) {
    const nn = this.x.length;
    const M = new Float64Array(nn);
    const VL = new Float64Array(nn);
    const VR = new Float64Array(nn);
    const sup = this.model.supports;
    for (let i = 0; i < nn; i++) {
      const x = this.x[i];
      let vl = 0;
      let vr = 0;
      let m = 0;
      sup.forEach((xs, s) => {
        if (xs < x - EPS) {
          vl += R[s];
          m += R[s] * (x - xs);
        }
        if (xs < x + EPS) vr += R[s];
      });
      for (const p of load.points) {
        if (p.x < x - EPS) {
          vl -= p.P;
          m -= p.P * (x - p.x);
        }
        if (p.x < x + EPS) vr -= p.P;
      }
      for (const l of load.lines) {
        const a = Math.min(l.x1, l.x2);
        const b = Math.min(Math.max(l.x1, l.x2), x);
        if (b <= a) continue;
        const F = l.q * (b - a);
        vl -= F;
        vr -= F;
        m -= F * (x - (a + b) / 2);
      }
      M[i] = m;
      VL[i] = vl;
      VR[i] = vr;
    }
    return { M, VL, VR };
  }

  /**
   * Laveste egenfrekvens (Hz) fra K·φ = ω²·M·φ med konsistent massematrise.
   * Masse fra linjelaster (N/mm → t/mm via g) og punktlaster som punktmasser.
   */
  firstFrequency(mass: LoadSet, gMm: number): { f: number; mode: Float64Array } {
    const n = this.nDof;
    const Mm = new Float64Array(n * n);
    for (let e = 0; e < this.x.length - 1; e++) {
      let q = 0;
      for (const l of mass.lines) q += this.lineLoadOnElement(l, e);
      if (q === 0) continue;
      const m = q / gMm;
      const L = this.x[e + 1] - this.x[e];
      const c = (m * L) / 420;
      const me = [
        [156, 22 * L, 54, -13 * L],
        [22 * L, 4 * L * L, 13 * L, -3 * L * L],
        [54, 13 * L, 156, -22 * L],
        [-13 * L, -3 * L * L, -22 * L, 4 * L * L],
      ];
      const dofs = [2 * e, 2 * e + 1, 2 * e + 2, 2 * e + 3];
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 4; j++) Mm[dofs[i] * n + dofs[j]] += c * me[i][j];
    }
    for (const p of mass.points) Mm[2 * this.nodeAt(p.x) * n + 2 * this.nodeAt(p.x)] += p.P / gMm;
    const Mff = this.reduce(Mm);
    const m = this.free.length;
    // Invers iterasjon. Usymmetrisk startvektor, så antisymmetriske moder ikke utelates.
    let xv = Float64Array.from({ length: m }, (_, i) => Math.sin(1.3 * i + 0.4) + 0.5);
    let lambda = 0;
    for (let it = 0; it < 500; it++) {
      const y = matVec(Mff, m, xv);
      const z = choleskySolve(this.Lff, m, y);
      const Mz = matVec(Mff, m, z);
      const zMz = dot(z, Mz);
      if (!(zMz > 0)) throw new Error('Mangler masse for egenfrekvens');
      const Kz = matVec(this.Kff, m, z);
      const next = dot(z, Kz) / zMz;
      const norm = Math.sqrt(zMz);
      xv = z.map((t) => t / norm);
      if (it > 2 && Math.abs(next - lambda) <= 1e-12 * next) {
        lambda = next;
        break;
      }
      lambda = next;
    }
    const mode = new Float64Array(this.x.length);
    this.free.forEach((d, i) => {
      if (d % 2 === 0) mode[d / 2] = xv[i];
    });
    return { f: Math.sqrt(lambda) / (2 * Math.PI), mode };
  }
}
