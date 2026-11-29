import { useState } from 'react';
import { buildStruxml, femdesign } from '../../core/export/struxml';
import type { ProjectAnalysis } from '../../core/links';
import type { Project } from '../../core/model';
import { APP_VERSION } from '../../core/project';
import { formatNumber } from '../../core/units';
import { NumberField } from './NumberField';

type Props = { project: Project; analysis: ProjectAnalysis; selectedIds: string[] };

function save(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/xml' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[^\wæøåÆØÅ.-]+/g, '_') || 'prosjekt'}.struxml`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Eksport av alle eller valgte bjelker til FEM-Design, side om side i én fil. */
export function StruxmlExport({ project, analysis, selectedIds }: Props) {
  const [spacing, setSpacing] = useState(femdesign.layout.spacing);
  const [links, setLinks] = useState(true);
  const [last, setLast] = useState<ReturnType<typeof buildStruxml>>();
  const beams = selectedIds.length
    ? project.beams.filter((b) => selectedIds.includes(b.id))
    : project.beams;
  const hasLinks = project.links.length > 0;

  const run = () => {
    try {
      const r = buildStruxml(
        beams.map((b) => ({ beam: b, effective: analysis.effective.get(b.id) })),
        project.settings,
        { spacing, includeLinkLoads: links, projectName: project.name, appVersion: APP_VERSION },
      );
      save(project.name, r.xml);
      setLast(r);
    } catch (e) {
      alert(`Kunne ikke eksportere: ${e instanceof Error ? e.message : String(e)}`);
    }
  };

  return (
    <details className="struxml-export">
      <summary>Eksporter til FEM-Design (.struxml)</summary>
      <p className="hint">
        Bjelkene legges side om side langs X med valgt avstand i Y, sortert på navn. Hver bjelke får
        opplegg (første fast, resten glidelager), tverrsnitt, material og lastene som
        karakteristiske lasttilfeller. Egenvekten regner FEM-Design selv i «Egenvekt».
        Lastkombinasjoner kommer senere.
      </p>
      <div className="row">
        <NumberField
          label="Avstand mellom bjelkene (m)"
          value={spacing / 1000}
          onChange={(v) => v !== undefined && v > 0 && setSpacing(v * 1000)}
        />
        {hasLinks && (
          <label className="check">
            <input type="checkbox" checked={links} onChange={(e) => setLinks(e.target.checked)} />
            Ta med laster fra koblinger
          </label>
        )}
      </div>
      <div className="row">
        <button type="button" disabled={beams.length === 0} onClick={run}>
          Last ned .struxml ({selectedIds.length ? `${beams.length} valgt` : `alle ${beams.length}`}
          )
        </button>
      </div>
      <p className="warn">
        ⚠ Ikke kontrollert i FEM-Design ennå. Materialkoder og enheter er merket «TODO verifiser».
        Åpne filen i FEM-Design 25 og sjekk geometri, laster og reaksjoner.
      </p>
      {last && (
        <div className="struxml-summary">
          <p>{last.placed.length} bjelker eksportert. Lasttilfeller (sum laster):</p>
          <ul className="plain">
            {last.loadCases.map((c) => (
              <li key={c.name}>
                {c.name}:{' '}
                {c.type === 'dead_load'
                  ? 'beregnes av FEM-Design'
                  : `${formatNumber(c.total, 2)} kN`}
              </li>
            ))}
          </ul>
          {last.warnings.map((w, i) => (
            <p key={i} className="hint">
              {w}
            </p>
          ))}
        </div>
      )}
    </details>
  );
}
