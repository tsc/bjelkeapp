import type { Beam } from '../core/model';

export const exampleBeam: Beam = {
  id: 'b1',
  name: 'E1-B01',
  material: 'GL30c',
  section: { b: 140, h: 405 },
  system: { kind: 'simple', L: 7200 },
  supports: [{ length: 120 }, { length: 120 }],
  serviceClass: 1,
  checkVibration: false,
  lateralRestraint: { loadPosition: 'top' },
  loads: [
    {
      id: 'g',
      name: 'Tak',
      category: 'G',
      loads: [{ kind: 'area', p: 0.0005, tributaryWidth: 3600 }],
    },
    {
      id: 's',
      name: 'Snø',
      category: 'S',
      loads: [{ kind: 'area', p: 0.002, tributaryWidth: 3600 }],
    },
  ],
};
