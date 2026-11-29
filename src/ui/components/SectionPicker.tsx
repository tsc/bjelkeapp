import { useState } from 'react';
import { dimensionsData, findMaterial } from '../../core/materials';
import type { Beam } from '../../core/model';
import {
  compositions,
  membersLabel,
  preferred,
  standardHeights,
  standardWidths,
  type StandardSection,
} from '../../core/sections';
import { NumberField } from './NumberField';

export type Lock = 'width' | 'height';

type Props = {
  beam: Beam;
  onChange: (b: Beam) => void;
  onOptimize: (lock: Lock) => void;
  optimizeResult?: string;
};

const sectionOf = (s: StandardSection): Beam['section'] => ({
  b: s.b,
  h: s.h,
  members: s.members.length > 1 ? s.members : undefined,
});

/** Velg bjelkemål: standardmål (bredde og høyde fra lister) eller egendefinert, og finn minste mål som går. */
export function SectionPicker({ beam, onChange, onOptimize, optimizeResult }: Props) {
  const type = findMaterial(beam.material)?.type ?? 'glulam';
  const { b, h, members } = beam.section;
  const current = preferred(type, b, h, members);
  const [mode, setMode] = useState<'standard' | 'custom'>(current ? 'standard' : 'custom');
  const [lock, setLock] = useState<Lock>('width');
  const setSection = (section: Beam['section']) => onChange({ ...beam, section });
  /** Egendefinert mål: bruk sammensetning fra katalogen hvis målet finnes der. */
  const setCustom = (nb: number, nh: number) => {
    const m = preferred(type, nb, nh, members)?.members;
    setSection({ b: nb, h: nh, members: m && m.length > 1 ? m : undefined });
  };

  const widths = standardWidths(type);
  const heights = standardHeights(type, b);
  const comps = compositions(type, b, h);

  /** Ny bredde: behold høyden hvis den finnes, ellers nærmeste høyere (eller høyeste). */
  const pickWidth = (nb: number) => {
    const hs = standardHeights(type, nb);
    const s = hs.find((x) => x.h === h) ?? hs.find((x) => x.h > h) ?? hs[hs.length - 1];
    if (s) setSection(sectionOf(s));
  };
  const pickHeight = (nh: number) => {
    const s = preferred(type, b, nh, members);
    if (s) setSection(sectionOf(s));
  };

  return (
    <div className="section-picker">
      <div className="segmented">
        <button
          type="button"
          className={mode === 'standard' ? 'active' : ''}
          onClick={() => setMode('standard')}
        >
          Standardmål
        </button>
        <button
          type="button"
          className={mode === 'custom' ? 'active' : ''}
          onClick={() => setMode('custom')}
        >
          Egendefinert
        </button>
      </div>

      {mode === 'standard' ? (
        <>
          <div className="row">
            <label className="field">
              <span className="field-label">Bredde b (mm)</span>
              <select
                value={widths.some((w) => w.b === b) ? b : ''}
                onChange={(e) => pickWidth(Number(e.target.value))}
              >
                {!widths.some((w) => w.b === b) && <option value="">{b} (ikke standard)</option>}
                {widths.map((w) => (
                  <option key={w.b} value={w.b}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="field">
              <span className="field-label">Høyde h (mm)</span>
              <select
                value={heights.some((s) => s.h === h) ? h : ''}
                onChange={(e) => pickHeight(Number(e.target.value))}
              >
                {!heights.some((s) => s.h === h) && <option value="">{h} (ikke standard)</option>}
                {heights.map((s) => (
                  <option key={s.h} value={s.h}>
                    {s.h}
                    {s.stock ? ' · lager' : ''}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {comps.length > 1 && (
            <label className="field">
              <span className="field-label">Sammensetning</span>
              <select
                value={(current?.members ?? []).join('+')}
                onChange={(e) => {
                  const s = comps.find((c) => c.members.join('+') === e.target.value);
                  if (s) setSection(sectionOf(s));
                }}
              >
                {comps.map((c) => (
                  <option key={c.members.join('+')} value={c.members.join('+')}>
                    {membersLabel(c.members)}
                    {c.stock ? ' · lager' : ''}
                  </option>
                ))}
              </select>
            </label>
          )}
        </>
      ) : (
        <div className="row">
          <NumberField
            label="Bredde b"
            unit="mm"
            value={b}
            onChange={(nb) => nb && setCustom(nb, h)}
          />
          <NumberField
            label="Høyde h"
            unit="mm"
            value={h}
            onChange={(nh) => nh && setCustom(b, nh)}
          />
        </div>
      )}

      <SectionInfo type={type} s={current} />

      <div className="optimize">
        <span className="field-label">Finn minste mål som går (η ≤ 1)</span>
        <div className="row">
          <div className="segmented compact">
            <button
              type="button"
              className={lock === 'width' ? 'active' : ''}
              onClick={() => setLock('width')}
            >
              🔒 Bredde {b}
            </button>
            <button
              type="button"
              className={lock === 'height' ? 'active' : ''}
              onClick={() => setLock('height')}
            >
              🔒 Høyde {h}
            </button>
          </div>
          <button type="button" onClick={() => onOptimize(lock)}>
            Finn minste {lock === 'width' ? 'høyde' : 'bredde'}
          </button>
        </div>
        {optimizeResult && <p className="hint">{optimizeResult}</p>}
      </div>
    </div>
  );
}

function SectionInfo({ type, s }: { type: string; s?: StandardSection }) {
  if (type === 'solid') {
    return (
      <p className="hint">{s ? 'Standard heltredimensjon.' : 'Ikke i standardlista for heltre.'}</p>
    );
  }
  if (!s)
    return <p className="hint">Ikke i standardlista. Andre dimensjoner avtales med leverandør.</p>;
  const g = dimensionsData.glulam;
  const parts = s.members.length > 1 ? `Sammensatt ${membersLabel(s.members)} mm, limt. ` : '';
  return (
    <p className="hint">
      {g.species[0].toUpperCase() + g.species.slice(1)} {g.material}. {parts}
      {s.stock ? 'Lagervare' : 'Ikke lagerført (ca. 1–2 uker)'} · NOBB {s.nobb?.join(' + ')}
    </p>
  );
}
