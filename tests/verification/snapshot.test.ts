// Snapshot av CalcSteps, så endringer i rapporten blir synlige (PLAN.md §10).
import { expect, it } from 'vitest';
import { analyzeBeam } from '../../src/core/beam';

it('CalcSteps for C24 48×198, L = 3,6 m', () => {
  const a = analyzeBeam({
    id: 's',
    name: 'S',
    material: 'C24',
    section: { b: 48, h: 198 },
    system: { kind: 'simple', L: 3600 },
    supports: [{ length: 50 }, { length: 50 }],
    selfWeight: false,
    lateralRestraint: { loadPosition: 'top' },
    loads: [
      { id: 'g', category: 'G', loads: [{ kind: 'line', q: 0.6 }] },
      { id: 'q', category: 'Q_A', loads: [{ kind: 'line', q: 1.2 }] },
    ],
  });
  const view = a.checks.map((c) => ({
    id: c.id,
    utilization: Number(c.utilization.toFixed(4)),
    governingCombo: c.governingCombo,
    steps: c.steps.map((s) => `${s.id} | ${s.clause} | ${s.substituted}`),
  }));
  expect(view).toMatchSnapshot();
});
