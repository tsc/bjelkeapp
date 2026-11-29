import { describe, expect, it } from 'vitest';
import { generateCombinations, shortestDuration, toLoadSet } from '../../src/core/loads';
import { kmod, naData } from '../../src/core/materials';
import type { LoadCase } from '../../src/core/model';

const cases: LoadCase[] = [
  { id: 'g', category: 'G', loads: [] },
  { id: 's', category: 'S', loads: [] },
  { id: 'q', category: 'Q_A', loads: [] },
];
const combos = generateCombinations({
  loadCases: cases,
  na: naData,
  consequenceClass: 'CC2',
  kdef: 0.6,
  twoSpan: false,
  kmodFor: (d) => kmod('glulam', 1, d),
});
const labels = combos.map((c) => c.label);

describe('lastkombinasjoner', () => {
  it('lager 6.10a og 6.10b med hver variabel last som dominerende', () => {
    expect(labels).toContain('ULS-6.10b: 1,2G + 1,5S + 1,05Q_A');
    expect(labels).toContain('ULS-6.10b: 1,2G + 1,05S + 1,5Q_A');
    expect(labels).toContain('ULS-6.10a: 1,35G + 1,05S + 1,05Q_A');
    expect(labels).toContain('ULS-6.10a: 1,35G');
  });

  it('kmod for kortest varighet i kombinasjonen', () => {
    const c = combos.find((c) => c.label === 'ULS-6.10b: 1,2G + 1,05S + 1,5Q_A')!;
    expect(c.duration).toBe('S');
    expect(c.kmod).toBe(0.9);
    expect(combos.find((c) => c.label === 'ULS-6.10a: 1,35G')!.kmod).toBe(0.6);
  });

  it('bruksgrense: karakteristisk, ofte forekommende, tilnærmet permanent og w_fin', () => {
    expect(labels).toContain('SLS-kar: G + S + 0,7Q_A');
    expect(labels).toContain('SLS-ofte: G + 0,5S + 0,3Q_A');
    expect(labels).toContain('SLS-perm: G + 0,2S + 0,3Q_A');
    // G(1+kdef) + S(1+ψ2·kdef) + Q_A(ψ0+ψ2·kdef)
    expect(labels).toContain('SLS-fin: 1,6G + 1,12S + 0,88Q_A');
  });

  it('ingen duplikater', () => {
    expect(new Set(labels).size).toBe(labels.length);
  });

  it('2 spenn: mønstre og G gunstig', () => {
    const c2 = generateCombinations({
      loadCases: cases.slice(0, 2),
      na: naData,
      consequenceClass: 'CC2',
      kdef: 0.6,
      twoSpan: true,
      kmodFor: () => 0.9,
    }).map((c) => c.label);
    expect(c2).toContain('ULS-6.10b: 1,2G + 1,5S [Q på spenn 1]');
    expect(c2).toContain('ULS-6.10b: 1,2G + 1,5S [Q på spenn 2]');
    expect(c2).toContain('ULS-6.10b (G gunstig): G + 1,5S [Q på spenn 2]');
  });

  it('KFI for CC3', () => {
    const c3 = generateCombinations({
      loadCases: cases.slice(0, 2),
      na: naData,
      consequenceClass: 'CC3',
      kdef: 0.6,
      twoSpan: false,
      kmodFor: () => 0.9,
    }).map((c) => c.label);
    expect(c3).toContain('ULS-6.10b: 1,32G + 1,65S');
  });
});

describe('laster', () => {
  it('kortest varighet', () => {
    expect(shortestDuration(['P', 'M', 'S'])).toBe('S');
    expect(shortestDuration(['P'])).toBe('P');
  });

  it('flatelast og last på spenn 2', () => {
    const set = toLoadSet(
      {
        id: 'x',
        category: 'Q_A',
        loads: [
          { kind: 'area', p: 0.002, tributaryWidth: 600, span: 2 },
          { kind: 'line', q: 1, x1: 500, x2: 1500, span: 2 },
        ],
      },
      { kind: 'twoSpan', L1: 3000, L2: 4000 },
    );
    expect(set.lines[0]).toEqual({ q: 1.2, x1: 3000, x2: 7000 });
    expect(set.lines[1]).toEqual({ q: 1, x1: 3500, x2: 4500 });
  });
});
