// Bøyning, NS-EN 1995-1-1 6.1.6 (6.11).
import { khFactor, type BeamAnalysis } from '../beam';
import type { CheckResult } from '../model';
import { EC5, tex } from '../report';
import { formatNumber } from '../units';
import { designStrengthStep, governing, kmodStep, maxAbs } from './common';

export function bendingCheck(a: BeamAnalysis): CheckResult {
  const { section, material } = a;
  const h = section.h;
  const kh = khFactor(a, h);
  const fmd = (kmod: number) => (kmod * material.fm_k) / a.gammaM;
  const { item: c, value: eta } = governing(
    a.uls,
    (c) => maxAbs(c.r.M).value / section.Wy / (kh * fmd(c.combo.kmod!)),
  );
  const Md = maxAbs(c.r.M);
  const sigma = Md.value / section.Wy;
  const kmod = c.combo.kmod!;
  const khp = a.na.kh[material.type];
  return {
    id: 'bending',
    title: 'Bøyning',
    utilization: eta,
    governingCombo: c.combo.label,
    steps: [
      {
        id: 'bending-Md',
        title: 'Dimensjonerende moment',
        clause: `x = ${formatNumber(a.solver.x[Md.index] / 1000, 3)} m`,
        formula: 'M_{y,d} = \\max |M(x)|',
        substituted: `M_{y,d} = ${tex(Md.value / 1e6)}\\ \\text{kNm}`,
        value: Md.value,
        unit: 'Nmm',
      },
      {
        id: 'bending-W',
        title: 'Motstandsmoment',
        clause: 'Rektangulært tverrsnitt',
        formula: 'W_y = \\frac{b h^2}{6}',
        substituted: `W_y = \\frac{${tex(section.b)} \\cdot ${tex(h)}^2}{6} = ${tex(section.Wy)}\\ \\text{mm}^3`,
        value: section.Wy,
        unit: 'mm³',
        note:
          a.beam.section.members && a.beam.section.members.length > 1
            ? `Sammensatt av ${a.beam.section.members.join(' + ')} mm, regnet som limt til ett tverrsnitt.`
            : undefined,
      },
      {
        id: 'bending-sigma',
        title: 'Bøyespenning',
        clause: `${EC5} 6.1.6`,
        formula: '\\sigma_{m,y,d} = \\frac{M_{y,d}}{W_y}',
        substituted: `\\sigma_{m,y,d} = \\frac{${tex(Md.value)}}{${tex(section.Wy)}} = ${tex(sigma)}\\ \\text{MPa}`,
        value: sigma,
        unit: 'MPa',
      },
      {
        id: 'bending-kh',
        title: 'Høydefaktor',
        clause: material.type === 'glulam' ? `${EC5} 3.3 (3.2)` : `${EC5} 3.2 (3.1)`,
        formula: `k_h = \\min\\left( \\left(\\frac{${khp.hRef}}{h}\\right)^{${tex(khp.exponent)}};\\ ${tex(khp.max)} \\right)\\ \\text{for } h < ${khp.hRef}`,
        substituted:
          h < khp.hRef
            ? `k_h = \\min\\left( \\left(\\frac{${khp.hRef}}{${tex(h)}}\\right)^{${tex(khp.exponent)}};\\ ${tex(khp.max)} \\right) = ${tex(kh)}`
            : `h = ${tex(h)} \\geq ${khp.hRef} \\Rightarrow k_h = 1{,}0`,
        value: kh,
        unit: '',
      },
      kmodStep(a, c, 'bending'),
      designStrengthStep(a, 'bending-fmd', 'm', material.fm_k, kmod),
      {
        id: 'bending-eta',
        title: 'Utnyttelse',
        clause: `${EC5} 6.1.6 (6.11)`,
        formula: '\\eta = \\frac{\\sigma_{m,y,d}}{k_h \\cdot f_{m,d}} \\leq 1',
        substituted: `\\eta = \\frac{${tex(sigma)}}{${tex(kh)} \\cdot ${tex(fmd(kmod))}} = ${tex(eta)}`,
        value: eta,
        unit: '',
        utilization: eta,
      },
    ],
  };
}
