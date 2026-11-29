import { describe, expect, it } from 'vitest';
import { analyzeBeam } from '../../src/core/beam';
import type { Beam, ProjectSettings } from '../../src/core/model';
import { parseProject, serializeProject, createProject } from '../../src/core/project';

// Bjelkelag der w/F styrer, men f1 er over 8 Hz.
const beam: Beam = {
  id: 'v',
  name: 'V',
  material: 'C24',
  section: { b: 48, h: 223 },
  system: { kind: 'simple', L: 3600 },
  lateralRestraint: { loadPosition: 'top', fullyRestrained: true },
  loads: [
    { id: 'g', category: 'G', loads: [{ kind: 'line', q: 0.2 }] },
    { id: 'q', category: 'Q_A', loads: [{ kind: 'line', q: 1.2 }] },
  ],
};
const base: ProjectSettings = { serviceClass: 1, consequenceClass: 'CC2' };
const vib = (b: Beam, s: ProjectSettings = base) =>
  analyzeBeam(b, s).checks.find((c) => c.id === 'vibration')!;

describe('svingningskriterium', () => {
  it('standard er f1 og w/F', () => {
    const c = vib(beam);
    const f = c.steps.find((s) => s.id === 'vib-f1-eta')!.utilization!;
    const w = c.steps.find((s) => s.id === 'vib-w1-eta')!.utilization!;
    expect(f).toBeLessThan(1);
    expect(w).toBeGreaterThan(1);
    expect(c.utilization).toBe(Math.max(f, w));
  });

  it('bare f1: w/F vises til informasjon, men teller ikke', () => {
    const c = vib(beam, { ...base, vibrationCriterion: 'f1' });
    expect(c.steps.some((s) => s.id === 'vib-w1')).toBe(true);
    expect(c.steps.some((s) => s.id === 'vib-w1-eta')).toBe(false);
    expect(c.utilization).toBe(c.steps.find((s) => s.id === 'vib-f1-eta')!.utilization);
    expect(c.notes?.[0]).toContain('bare f₁');
  });

  it('bjelken går foran prosjektet', () => {
    expect(
      vib(
        { ...beam, vibrationCriterion: 'f1+w' },
        { ...base, vibrationCriterion: 'f1' },
      ).steps.some((s) => s.id === 'vib-w1-eta'),
    ).toBe(true);
    expect(
      vib({ ...beam, vibrationCriterion: 'f1' }).steps.some((s) => s.id === 'vib-w1-eta'),
    ).toBe(false);
  });

  it('lagres i prosjektfilen', () => {
    const p = {
      ...createProject('T'),
      settings: { ...base, vibrationCriterion: 'f1' as const },
      beams: [{ ...beam, vibrationCriterion: 'f1+w' as const }],
    };
    const back = parseProject(serializeProject(p));
    expect(back.settings.vibrationCriterion).toBe('f1');
    expect(back.beams[0].vibrationCriterion).toBe('f1+w');
  });
});
