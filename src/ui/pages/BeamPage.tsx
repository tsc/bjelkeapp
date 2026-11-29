import { useMemo } from 'react';
import { analyzeBeam } from '../../core/beam';
import type { Beam, ProjectSettings } from '../../core/model';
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
        <BeamForm beam={beam} settings={settings} onChange={onChange} />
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
