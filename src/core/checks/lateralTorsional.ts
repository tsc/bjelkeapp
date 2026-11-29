// Kipping, NS-EN 1995-1-1 6.3.3 (6.31)–(6.34).
import { nodesInSpan, type BeamAnalysis } from '../beam';
import type { CalcStep, CheckResult } from '../model';
import { EC5, tex } from '../report';
import { designStrengthStep, governing, kmodStep, maxAbs } from './common';

export function kcrit(
  lambda: number,
  p: { lambda1: number; lambda2: number; a: number; b: number },
): number {
  if (lambda <= p.lambda1) return 1;
  if (lambda <= p.lambda2) return p.a - p.b * lambda;
  return 1 / lambda ** 2;
}

/** Lasttype for ℓef etter tabell 6.1: bare jevnt fordelt → 0,9; ellers konservativt 1,0. */
function lefFactor(a: BeamAnalysis): { factor: number; text: string } {
  const f = a.na.lateralTorsional.lefFactor;
  const hasPoint = Object.values(a.loadSets).some((s) => s.points.length > 0);
  return hasPoint
    ? { factor: f.moment, text: 'punktlaster: konservativt som konstant moment' }
    : { factor: f.uniform, text: 'jevnt fordelt last' };
}

export function lateralTorsionalCheck(a: BeamAnalysis): CheckResult {
  const { section, material, beam, na } = a;
  const lt = beam.lateralRestraint;
  if (lt.fullyRestrained) {
    return {
      id: 'ltb',
      title: 'Kipping',
      utilization: 0,
      steps: [
        {
          id: 'ltb-restrained',
          title: 'Trykkranden er kontinuerlig avstivet',
          clause: `${EC5} 6.3.3(5)`,
          formula: 'k_{crit} = 1{,}0',
          substituted: 'k_{crit} = 1{,}0\\ \\Rightarrow \\text{kipping er ikke aktuelt}',
          value: 1,
          unit: '',
        },
      ],
    };
  }
  const p = na.lateralTorsional;
  const { factor, text } = lefFactor(a);
  const add = p.loadPositionAdd[lt.loadPosition];
  const E05 = material.E0_05;
  const G05 = material.G_05;
  const fmd = (kmod: number) => (kmod * material.fm_k) / a.gammaM;

  const spans = a.spans.map((L, i) => {
    const lef = lt.lef ?? factor * L + add * section.h;
    const sigmaCrit =
      (Math.PI * Math.sqrt(E05 * section.Iz * G05 * section.Itor)) / (lef * section.Wy);
    const lambda = Math.sqrt(material.fm_k / sigmaCrit);
    const k = kcrit(lambda, p.kcrit);
    const nodes = nodesInSpan(a, i);
    const best = governing(
      a.uls,
      (c) => maxAbs(c.r.M, nodes).value / section.Wy / (k * fmd(c.combo.kmod!)),
    );
    return { i, L, lef, sigmaCrit, lambda, k, nodes, ...best };
  });
  const g = governing(spans, (s) => s.value).item;
  const c = g.item;
  const kmod = c.combo.kmod!;
  const M = maxAbs(c.r.M, g.nodes).value;
  const sigma = M / section.Wy;
  const span = a.spans.length > 1 ? ` (spenn ${g.i + 1})` : '';
  const posText = { top: 'overkant', centroid: 'tyngdepunkt', bottom: 'underkant' }[
    lt.loadPosition
  ];
  const steps: CalcStep[] = [
    lt.lef !== undefined
      ? {
          id: 'ltb-lef',
          title: `Effektiv kippelengde${span}`,
          clause: 'Overstyrt',
          formula: '\\ell_{ef}',
          substituted: `\\ell_{ef} = ${tex(g.lef)}\\ \\text{mm}`,
          value: g.lef,
          unit: 'mm',
          overridden: true,
        }
      : {
          id: 'ltb-lef',
          title: `Effektiv kippelengde${span}`,
          clause: `${EC5} tabell 6.1, 6.3.3(3)`,
          formula: `\\ell_{ef} = ${tex(factor)} \\cdot L ${add >= 0 ? '+' : '-'} ${tex(Math.abs(add))} h`,
          substituted: `\\ell_{ef} = ${tex(factor)} \\cdot ${tex(g.L)} ${add >= 0 ? '+' : '-'} ${tex(Math.abs(add))} \\cdot ${tex(section.h)} = ${tex(g.lef)}\\ \\text{mm}`,
          value: g.lef,
          unit: 'mm',
          note: `${text}; last i ${posText}`,
        },
    {
      id: 'ltb-Itor',
      title: 'Treghetsmoment om svak akse og torsjonskonstant',
      clause: 'Rektangulært tverrsnitt',
      formula:
        'I_z = \\frac{h b^3}{12},\\quad I_{tor} \\approx b^3 h \\left(\\tfrac{1}{3} - 0{,}21 \\tfrac{b}{h}\\left(1 - \\tfrac{b^4}{12 h^4}\\right)\\right)',
      substituted: `I_z = ${tex(section.Iz)}\\ \\text{mm}^4,\\quad I_{tor} = ${tex(section.Itor)}\\ \\text{mm}^4`,
      value: section.Itor,
      unit: 'mm⁴',
    },
    {
      id: 'ltb-sigmacrit',
      title: 'Kritisk bøyespenning',
      clause: `${EC5} 6.3.3 (6.31)`,
      formula:
        '\\sigma_{m,crit} = \\frac{\\pi \\sqrt{E_{0,05} I_z G_{0,05} I_{tor}}}{\\ell_{ef} W_y}',
      substituted: `\\sigma_{m,crit} = \\frac{\\pi \\sqrt{${tex(E05)} \\cdot ${tex(section.Iz)} \\cdot ${tex(G05)} \\cdot ${tex(section.Itor)}}}{${tex(g.lef)} \\cdot ${tex(section.Wy)}} = ${tex(g.sigmaCrit)}\\ \\text{MPa}`,
      value: g.sigmaCrit,
      unit: 'MPa',
    },
    {
      id: 'ltb-lambda',
      title: 'Relativ slankhet',
      clause: `${EC5} 6.3.3 (6.30)`,
      formula: '\\lambda_{rel,m} = \\sqrt{\\frac{f_{m,k}}{\\sigma_{m,crit}}}',
      substituted: `\\lambda_{rel,m} = \\sqrt{\\frac{${tex(material.fm_k)}}{${tex(g.sigmaCrit)}}} = ${tex(g.lambda)}`,
      value: g.lambda,
      unit: '',
    },
    {
      id: 'ltb-kcrit',
      title: 'Kippfaktor',
      clause: `${EC5} 6.3.3 (6.34)`,
      formula: `k_{crit} = \\begin{cases} 1 & \\lambda_{rel,m} \\leq ${tex(p.kcrit.lambda1)} \\\\ ${tex(p.kcrit.a)} - ${tex(p.kcrit.b)}\\lambda_{rel,m} & ${tex(p.kcrit.lambda1)} < \\lambda_{rel,m} \\leq ${tex(p.kcrit.lambda2)} \\\\ 1/\\lambda_{rel,m}^2 & \\lambda_{rel,m} > ${tex(p.kcrit.lambda2)} \\end{cases}`,
      substituted: `k_{crit} = ${tex(g.k)}`,
      value: g.k,
      unit: '',
    },
    {
      id: 'ltb-sigma',
      title: `Bøyespenning${span}`,
      clause: c.combo.label,
      formula: '\\sigma_{m,d} = \\frac{M_d}{W_y}',
      substituted: `\\sigma_{m,d} = \\frac{${tex(M)}}{${tex(section.Wy)}} = ${tex(sigma)}\\ \\text{MPa}`,
      value: sigma,
      unit: 'MPa',
    },
    kmodStep(a, c, 'ltb'),
    designStrengthStep(a, 'ltb-fmd', 'm', material.fm_k, kmod),
    {
      id: 'ltb-eta',
      title: 'Utnyttelse',
      clause: `${EC5} 6.3.3 (6.33)`,
      formula: '\\eta = \\frac{\\sigma_{m,d}}{k_{crit} \\cdot f_{m,d}} \\leq 1',
      substituted: `\\eta = \\frac{${tex(sigma)}}{${tex(g.k)} \\cdot ${tex(fmd(kmod))}} = ${tex(g.value)}`,
      value: g.value,
      unit: '',
      utilization: g.value,
    },
  ];
  return {
    id: 'ltb',
    title: 'Kipping',
    utilization: g.value,
    governingCombo: c.combo.label,
    steps,
  };
}
