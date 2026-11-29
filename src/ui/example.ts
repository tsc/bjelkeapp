import type { Beam, Project } from '../core/model';

export const exampleBeam: Beam = {
  id: 'b1',
  name: 'E1-B01',
  material: 'GL30c',
  section: { b: 140, h: 405 },
  system: { kind: 'simple', L: 7200 },
  supports: [{ length: 120 }, { length: 120 }],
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

const floorBeam: Beam = {
  id: 'b2',
  name: 'E1-B02',
  material: 'C24',
  section: { b: 48, h: 223 },
  system: { kind: 'simple', L: 4200 },
  supports: [{ length: 70 }, { length: 70 }],
  lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
  loads: [
    {
      id: 'g',
      name: 'Dekke',
      category: 'G',
      loads: [{ kind: 'area', p: 0.0006, tributaryWidth: 600 }],
    },
    {
      id: 'q',
      name: 'Nyttelast',
      category: 'Q_A',
      loads: [{ kind: 'area', p: 0.002, tributaryWidth: 600 }],
    },
  ],
};

const twoSpan: Beam = {
  id: 'b3',
  name: 'E1-B03',
  material: 'GL30c',
  section: { b: 115, h: 360 },
  system: { kind: 'twoSpan', L1: 5000, L2: 4000 },
  supports: [{ length: 100 }, { length: 150 }, { length: 100 }],
  lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
  loads: [
    {
      id: 'g',
      name: 'Dekke',
      category: 'G',
      loads: [{ kind: 'area', p: 0.0008, tributaryWidth: 2400 }],
    },
    {
      id: 'q',
      name: 'Nyttelast',
      category: 'Q_A',
      loads: [{ kind: 'area', p: 0.002, tributaryWidth: 2400 }],
    },
  ],
};

export const exampleProject: Project = {
  id: 'eksempel',
  name: 'Eksempelprosjekt',
  settings: { serviceClass: 1, consequenceClass: 'CC2' },
  beams: [exampleBeam, floorBeam, twoSpan],
  links: [
    {
      carried: 'b2',
      carrier: 'b3',
      supportIndex: 1,
      x: 2500,
      useAsLoad: true,
      useForFrequency: true,
    },
  ],
};
