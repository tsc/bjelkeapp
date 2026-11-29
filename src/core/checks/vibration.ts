// Svingninger, NS-EN 1995-1-1 7.3 + NA.
import type { BeamAnalysis } from '../beam';
import type { CheckResult } from '../model';
import { EC5, tex } from '../report';
import { formatNumber, gMm } from '../units';
import type { LoadSet } from '../analysis/solver';

/** Masse for frekvens: G + ψ2·Q (linjelaster), som N/mm. Punktlaster blir punktmasser. */
export function frequencyMass(a: BeamAnalysis): LoadSet {
  const lines: LoadSet['lines'] = [];
  const points: LoadSet['points'] = [];
  for (const lc of a.loadCases) {
    const f = lc.category === 'G' ? 1 : a.na.psi[lc.category].psi2;
    if (!f) continue;
    const s = a.loadSets[lc.id];
    for (const l of s.lines) lines.push({ ...l, q: l.q * f });
    for (const p of s.points) points.push({ ...p, P: p.P * f });
  }
  return { lines, points };
}

/** Første egenfrekvens (FE) for bjelken alene med masse G + ψ2·Q. NaN uten masse. */
export function beamFrequency(a: BeamAnalysis): number {
  const mass = frequencyMass(a);
  const qTot = mass.lines.reduce((s, l) => s + l.q * (l.x2 - l.x1), 0);
  if (!(qTot > 0) && !mass.points.length) return NaN;
  return a.solver.firstFrequency(mass, gMm).f;
}

/** Dunkerley: 1/f² = Σ 1/fᵢ². */
export function dunkerley(f: number, others: number[]): number {
  const s = [f, ...others].reduce((acc, x) => acc + 1 / (x * x), 0);
  return s > 0 ? 1 / Math.sqrt(s) : NaN;
}

export function vibrationCheck(a: BeamAnalysis): CheckResult {
  if (a.beam.checkVibration === false) {
    return {
      id: 'vibration',
      title: 'Svingninger',
      utilization: 0,
      steps: [],
      notes: ['Svingningskontroll er slått av (ikke gulv).'],
    };
  }
  const v = a.na.vibration;
  const mass = frequencyMass(a);
  const EI = a.material.E0_mean * a.section.Iy;
  const total = a.solver.length;
  const qTot = mass.lines.reduce((s, l) => s + l.q * (l.x2 - l.x1), 0) / total;
  const m = qTot / gMm; // t/mm
  const f1 = beamFrequency(a);
  const carriers = (a.beam.linked?.carriers ?? []).filter((c) => Number.isFinite(c.f1) && c.f1 > 0);
  const fSys = dunkerley(
    f1,
    carriers.map((c) => c.f1),
  );
  const Lmax = Math.max(...a.spans);
  const fAnalytic = m > 0 ? (Math.PI / (2 * Lmax ** 2)) * Math.sqrt(EI / m) : NaN;

  // Nedbøyning av 1 kN punktlast midt i hvert spenn.
  let w1 = 0;
  let wSpan = 0;
  a.spans.forEach((L, i) => {
    const x = a.supportsX[i] + L / 2;
    const r = a.solver.solve({ lines: [], points: [{ P: v.pointLoad, x }] });
    const w = Math.abs(r.v[a.solver.nodeAt(x)]);
    if (w > w1) {
      w1 = w;
      wSpan = i;
    }
  });
  const wPerkN = (w1 / v.pointLoad) * 1000;
  const fUsed = carriers.length ? fSys : f1;
  const etaF = Number.isFinite(fUsed) ? v.f1Min / fUsed : 0;
  const etaW = wPerkN / v.wMaxPerkN;
  const useW = a.vibrationCriterion === 'f1+w';
  const eta = useW ? Math.max(etaF, etaW) : etaF;
  const span = a.spans.length > 1 ? ` (spenn ${wSpan + 1})` : '';
  return {
    id: 'vibration',
    title: 'Svingninger',
    utilization: eta,
    steps: [
      {
        id: 'vib-m',
        title: 'Masse for egenfrekvens',
        clause: `${EC5} 7.3, G + ψ₂·Q`,
        formula: 'm = \\frac{g_k + \\sum \\psi_{2,i} q_{k,i}}{g}',
        substituted: `m = \\frac{${tex(qTot)}\\ \\text{kN/m}}{9{,}81} = ${tex((qTot * 1000) / 9.81)}\\ \\text{kg/m}`,
        value: (qTot * 1000) / 9.81,
        unit: 'kg/m',
        note: mass.points.length
          ? 'Punktlaster er tatt med som punktmasser i FE-beregningen.'
          : undefined,
      },
      {
        id: 'vib-f1-fe',
        title: 'Egenfrekvens (FE)',
        clause: 'K·φ = ω²·M·φ, konsistent massematrise, Timoshenko',
        formula: 'f_1 = \\frac{\\omega_1}{2\\pi}',
        substituted: `f_1 = ${tex(f1)}\\ \\text{Hz}`,
        value: f1,
        unit: 'Hz',
      },
      {
        id: 'vib-f1-analytic',
        title: 'Kontroll: analytisk, fritt opplagt',
        clause: `${EC5} 7.3.3 (7.5)${a.spans.length > 1 ? ', lengste spenn' : ''}`,
        formula: 'f_1 = \\frac{\\pi}{2 L^2} \\sqrt{\\frac{EI}{m}}',
        substituted: `f_1 = \\frac{\\pi}{2 \\cdot ${tex(Lmax / 1000)}^2} \\sqrt{\\frac{${tex(EI / 1e9)}\\ \\text{kNm}^2}{${tex((qTot * 1000) / 9.81)}\\ \\text{kg/m}}} = ${tex(fAnalytic)}\\ \\text{Hz}`,
        value: fAnalytic,
        unit: 'Hz',
        note: 'Uten skjærdeformasjon. For 2 spenn er dette bare en referanse.',
      },
      ...(carriers.length
        ? [
            {
              id: 'vib-f1-dunkerley',
              title: 'Egenfrekvens med bærebjelker (Dunkerley)',
              clause: 'Dunkerley, bjelke på bjelke',
              formula: `\\frac{1}{f_{1,sys}^2} = \\frac{1}{f_1^2} + \\sum \\frac{1}{f_{1,bærer}^2}`,
              substituted: `f_{1,sys} = \\left(\\frac{1}{${tex(f1)}^2} + ${carriers
                .map((c) => `\\frac{1}{${tex(c.f1)}^2}`)
                .join(' + ')}\\right)^{-1/2} = ${tex(fSys)}\\ \\text{Hz}`,
              value: fSys,
              unit: 'Hz',
              note: `Bærebjelker: ${carriers.map((c) => `${c.name} (${formatNumber(c.f1, 1)} Hz)`).join(', ')}. Summen over alle bærebjelker er konservativ.`,
            },
          ]
        : []),
      {
        id: 'vib-f1-eta',
        title: 'Krav til egenfrekvens',
        clause: `${EC5} 7.3.3(1) + NA`,
        formula: `\\eta = \\frac{${tex(v.f1Min)}\\ \\text{Hz}}{${carriers.length ? 'f_{1,sys}' : 'f_1'}} \\leq 1`,
        substituted: `\\eta = \\frac{${tex(v.f1Min)}}{${tex(fUsed)}} = ${tex(etaF)}`,
        value: etaF,
        unit: '',
        utilization: etaF,
      },
      {
        id: 'vib-w1',
        title: `Nedbøyning for 1 kN punktlast${span}`,
        clause: `${EC5} 7.3.3 (7.3) + NA`,
        formula: '\\frac{w}{F} \\leq a',
        substituted: `\\frac{w}{F} = ${tex(wPerkN)}\\ \\text{mm/kN},\\quad a = ${tex(v.wMaxPerkN)}\\ \\text{mm/kN}`,
        value: wPerkN,
        unit: 'mm/kN',
        note: useW
          ? 'Enkeltbjelke uten lastfordeling til nabobjelker.'
          : 'Til informasjon. Ikke kontrollert: valgt kriterium er bare f1 (dekket fordeler punktlast).',
      },
      ...(useW
        ? [
            {
              id: 'vib-w1-eta',
              title: 'Krav til stivhet',
              clause: `${EC5} 7.3.3 (7.3)`,
              formula: '\\eta = \\frac{w/F}{a} \\leq 1',
              substituted: `\\eta = \\frac{${tex(wPerkN)}}{${tex(v.wMaxPerkN)}} = ${tex(etaW)}`,
              value: etaW,
              unit: '',
              utilization: etaW,
            },
          ]
        : []),
    ],
    notes: [
      useW
        ? `Kriterium: f₁ ≥ ${v.f1Min} Hz og w/F ≤ ${v.wMaxPerkN} mm/kN.`
        : `Kriterium: bare f₁ ≥ ${v.f1Min} Hz.`,
      'TODO verifiser: NA-kriterium for 7.3.',
    ],
  };
}
