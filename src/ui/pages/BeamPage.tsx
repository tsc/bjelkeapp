import { useMemo, useState } from 'react';
import { analyzeBeam } from '../../core/beam';
import type { Beam, ProjectSettings } from '../../core/model';
import { findMinimumHeight, findMinimumWidth } from '../../core/optimize';
import { membersLabel } from '../../core/sections';
import { BeamForm } from '../components/BeamForm';
import { Results } from '../components/Results';

type Props = {
  beam: Beam;
  beams: Beam[];
  settings: ProjectSettings;
  onChange: (b: Beam) => void;
  onSelect: (id: string) => void;
};

export function BeamPage({ beam, beams, settings, onChange, onSelect }: Props) {
  const [optimizeResult, setOptimizeResult] = useState<string>();
  const setBeam = (b: Beam) => {
    onChange(b);
    setOptimizeResult(undefined);
  };
  const result = useMemo(() => {
    try {
      return { a: analyzeBeam(beam, settings) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [beam, settings]);

  return (
    <>
      <div className="beam-switch">
        <label className="field">
          <span className="field-label">Bjelke</span>
          <select value={beam.id} onChange={(e) => onSelect(e.target.value)}>
            {beams.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name || '(uten navn)'}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="beam-page">
        <BeamForm
          beam={beam}
          settings={settings}
          onChange={setBeam}
          optimizeResult={optimizeResult}
          onOptimize={(lock) => {
            // Låst bredde → finn minste høyde; låst høyde → finn minste bredde.
            const s =
              lock === 'width'
                ? findMinimumHeight(beam, settings)
                : findMinimumWidth(beam, settings);
            if (!s) {
              setOptimizeResult(
                lock === 'width'
                  ? `Ingen standardhøyde går med bredde ${beam.section.b} mm.`
                  : `Ingen standardbredde går med høyde ${beam.section.h} mm.`,
              );
              return;
            }
            const members = s.members.length > 1 ? s.members : undefined;
            onChange({ ...beam, section: { b: s.b, h: s.h, members } });
            const comp = members ? ` (${membersLabel(members)})` : '';
            setOptimizeResult(
              lock === 'width'
                ? `Minste høyde med bredde ${s.b}${comp}: ${s.h} mm.`
                : `Minste bredde med høyde ${s.h}: ${s.b} mm${comp}.`,
            );
          }}
        />
        <div>
          {'error' in result ? (
            <p className="warn">⚠ {result.error}</p>
          ) : (
            result.a && <Results key={beam.id} a={result.a} />
          )}
        </div>
      </div>
    </>
  );
}
