import { useMemo, useState } from 'react';
import { analyzeBeam } from '../../core/beam';
import type { Beam } from '../../core/model';
import { findMinimumHeight, findMinimumWidth } from '../../core/optimize';
import { membersLabel } from '../../core/sections';
import { exampleBeam } from '../example';
import { BeamForm } from '../components/BeamForm';
import { Results } from '../components/Results';

const STORAGE_KEY = 'bjelkeapp:beam:v1';

function load(): Beam {
  try {
    const s = localStorage.getItem(STORAGE_KEY);
    if (s) return JSON.parse(s) as Beam;
  } catch {
    // ignorer
  }
  return exampleBeam;
}

export function BeamPage() {
  const [beam, setBeamState] = useState<Beam>(load);
  const [optimizeResult, setOptimizeResult] = useState<string>();
  const setBeam = (b: Beam) => {
    setBeamState(b);
    setOptimizeResult(undefined);
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(b));
    } catch {
      // ignorer
    }
  };
  const result = useMemo(() => {
    try {
      return { a: analyzeBeam(beam) };
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) };
    }
  }, [beam]);

  return (
    <div className="beam-page">
      <BeamForm
        beam={beam}
        onChange={setBeam}
        optimizeResult={optimizeResult}
        onOptimize={(lock) => {
          // Låst bredde → finn minste høyde; låst høyde → finn minste bredde.
          const s = lock === 'width' ? findMinimumHeight(beam) : findMinimumWidth(beam);
          if (!s) {
            setOptimizeResult(
              lock === 'width'
                ? `Ingen standardhøyde går med bredde ${beam.section.b} mm.`
                : `Ingen standardbredde går med høyde ${beam.section.h} mm.`,
            );
            return;
          }
          const members = s.members.length > 1 ? s.members : undefined;
          setBeam({ ...beam, section: { b: s.b, h: s.h, members } });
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
          result.a && <Results a={result.a} />
        )}
        <button type="button" className="link" onClick={() => setBeam(exampleBeam)}>
          Tilbakestill til eksempel
        </button>
      </div>
    </div>
  );
}
