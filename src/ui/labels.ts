import type { LoadCategory, LoadDuration, VibrationCriterion } from '../core/model';

export const categoryLabel: Record<LoadCategory, string> = {
  G: 'G – egenlast',
  Q_A: 'Q_A – bolig',
  Q_B: 'Q_B – kontor',
  Q_C: 'Q_C – forsamling',
  Q_D: 'Q_D – butikk',
  Q_E: 'Q_E – lager',
  Q_H: 'Q_H – tak',
  S: 'S – snø',
  W: 'W – vind',
};

export const durationText: Record<LoadDuration, string> = {
  P: 'Permanent',
  L: 'Langtids',
  M: 'Middels',
  S: 'Korttids',
  I: 'Momentan',
};

export function utilClass(eta: number): string {
  if (!Number.isFinite(eta)) return 'u-bad';
  return eta > 1 ? 'u-bad' : eta >= 0.8 ? 'u-warn' : 'u-ok';
}

export const vibrationCriterionLabel: Record<VibrationCriterion, string> = {
  f1: 'Bare f1 ≥ 8 Hz',
  'f1+w': 'f1 ≥ 8 Hz og w/F (1 kN)',
};
