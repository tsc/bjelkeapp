// Nedbøyning, NS-EN 1995-1-1 2.2.3, 2.3.2.2 og 7.2.
import { nodesInSpan, type BeamAnalysis, type ComboResult } from '../beam';
import type { CalcStep, CheckResult } from '../model';
import { EC5, tex } from '../report';
import { governing, maxAbs } from './common';

export function deflectionCheck(a: BeamAnalysis): CheckResult {
  const lim = { ...a.na.deflectionLimits, ...a.beam.deflectionLimits };
  const char = a.combos.filter((c) => c.combo.type === 'SLS-char');
  const fin = a.combos.filter((c) => c.combo.type === 'SLS-fin');
  const steps: CalcStep[] = [];
  let worst = { eta: 0, combo: '' };
  const multi = a.spans.length > 1;

  a.spans.forEach((L, i) => {
    const nodes = nodesInSpan(a, i);
    const w = (c: ComboResult) => maxAbs(c.r.v, nodes).value;
    const inst = governing(char, w);
    const finG = governing(fin, w);
    const span = multi ? ` spenn ${i + 1}` : '';
    const checks: [string, string, number, number, string][] = [
      ['inst', 'w_{inst}', inst.value, lim.inst, inst.item.combo.label],
      ['fin', 'w_{fin}', finG.value, lim.fin, finG.item.combo.label],
      ['netfin', 'w_{net,fin}', finG.value, lim.netFin, finG.item.combo.label],
    ];
    // Kryp for samme ledende last som styrende w_fin.
    const instSame = char.find(
      (c) =>
        c.combo.leading === finG.item.combo.leading && c.combo.pattern === finG.item.combo.pattern,
    );
    const wInstSame = instSame ? w(instSame) : inst.value;
    steps.push(
      {
        id: `defl-${i}-inst`,
        title: `Momentan nedbøyning${span}`,
        clause: `${EC5} 2.2.3, karakteristisk kombinasjon: ${inst.item.combo.label}`,
        formula: 'w_{inst} = \\max |w(x)|',
        substituted: `w_{inst} = ${tex(inst.value)}\\ \\text{mm}`,
        value: inst.value,
        unit: 'mm',
      },
      {
        id: `defl-${i}-fin`,
        title: `Sluttnedbøyning${span}`,
        clause: `${EC5} 2.3.2.2 (2.2)–(2.5): ${finG.item.combo.label}`,
        formula:
          'w_{fin} = w_{inst,G}(1 + k_{def}) + w_{inst,Q_1}(1 + \\psi_{2,1} k_{def}) + \\sum w_{inst,Q_i}(\\psi_{0,i} + \\psi_{2,i} k_{def})',
        substituted: `k_{def} = ${tex(a.kdef)} \\Rightarrow w_{fin} = ${tex(finG.value)}\\ \\text{mm},\\quad w_{creep} = w_{fin} - w_{inst} = ${tex(finG.value - wInstSame)}\\ \\text{mm}`,
        value: finG.value,
        unit: 'mm',
      },
    );
    for (const [key, sym, val, x, combo] of checks) {
      const wLim = L / x;
      const eta = val / wLim;
      steps.push({
        id: `defl-${i}-${key}-eta`,
        title: `Kontroll ${sym.replace(/[{}\\]/g, '')}${span}`,
        clause: `${EC5} 7.2, tabell 7.2 (grense L/${x})`,
        formula: `\\eta = \\frac{${sym}}{L/${x}} \\leq 1`,
        substituted: `\\eta = \\frac{${tex(val)}}{${tex(L)}/${x}} = \\frac{${tex(val)}}{${tex(wLim)}} = ${tex(eta)}`,
        value: eta,
        unit: '',
        utilization: eta,
        overridden:
          a.beam.deflectionLimits?.[key === 'netfin' ? 'netFin' : (key as 'inst' | 'fin')] !==
          undefined,
      });
      if (eta > worst.eta) worst = { eta, combo: combo };
    }
  });
  return {
    id: 'deflection',
    title: 'Nedbøyning',
    utilization: worst.eta,
    governingCombo: worst.combo,
    steps,
    notes: ['Ingen overhøyde: w_net,fin = w_fin.'],
  };
}
