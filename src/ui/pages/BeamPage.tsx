import { useMemo, useState } from 'react';
import { analyzeBeam } from '../../core/beam';
import type { Beam } from '../../core/model';
import { findMinimumHeight } from '../../core/optimize';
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
  const [heightResult, setHeightResult] = useState<string>();
  const setBeam = (b: Beam) => {
    setBeamState(b);
    setHeightResult(undefined);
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
        findHeightResult={heightResult}
        onFindHeight={() => {
          const h = findMinimumHeight(beam);
          if (h === undefined) setHeightResult('Ingen standardhøyde går med denne bredden.');
          else {
            setBeam({ ...beam, section: { ...beam.section, h } });
            setHeightResult(`Minste høyde: ${h} mm`);
          }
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
