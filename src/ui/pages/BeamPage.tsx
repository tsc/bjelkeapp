import { useMemo } from 'react';
import { analyzeBeam } from '../../core/beam';
import type { ProjectAnalysis } from '../../core/links';
import type { Beam, Project } from '../../core/model';
import { BeamForm } from '../components/BeamForm';
import { LinksForm } from '../components/LinksForm';
import { Results } from '../components/Results';

type Props = {
  beam: Beam;
  project: Project;
  analysis: ProjectAnalysis;
  onChange: (b: Beam) => void;
  onProjectChange: (p: Project) => void;
  onSelect: (id: string) => void;
};

export function BeamPage({ beam, project, analysis, onChange, onProjectChange, onSelect }: Props) {
  const { settings, beams } = project;
  // Bjelken slik den beregnes: med laster og frekvenser fra koblinger.
  const effective = analysis.effective.get(beam.id) ?? beam;
  const result = useMemo(() => {
    const s = analysis.summaries.get(beam.id);
    if (s?.analysis) return { a: s.analysis };
    try {
      return { a: analyzeBeam(effective, settings) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [analysis, beam.id, effective, settings]);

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
        <div>
          <BeamForm beam={beam} effective={effective} settings={settings} onChange={onChange} />
          <LinksForm
            beam={beam}
            project={project}
            analysis={analysis}
            onChange={onProjectChange}
            onOpen={onSelect}
          />
        </div>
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
