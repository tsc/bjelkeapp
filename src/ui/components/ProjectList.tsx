import { useRef, useState } from 'react';
import { parseProject } from '../../core/project';
import type { ProjectsApi } from '../useProject';

const when = (iso: string) => {
  const d = new Date(iso);
  const today = new Date().toDateString() === d.toDateString();
  return today
    ? `i dag ${d.toLocaleTimeString('nb-NO', { hour: '2-digit', minute: '2-digit' })}`
    : d.toLocaleDateString('nb-NO', { day: 'numeric', month: 'short', year: 'numeric' });
};

/** Prosjektene i nettleseren: bytt, opprett, dupliser, slett og åpne fra fil. */
export function ProjectList({ api }: { api: ProjectsApi }) {
  const { project, projects } = api;
  const [open, setOpen] = useState(projects.length > 1);
  const [error, setError] = useState<string>();
  const fileInput = useRef<HTMLInputElement>(null);

  return (
    <details
      className="card project-list"
      open={open}
      onToggle={(e) => setOpen(e.currentTarget.open)}
    >
      <summary>
        <span>Prosjekter</span>
        <span className="muted">
          {projects.length} i denne nettleseren · åpent: <strong>{project.name}</strong>
        </span>
      </summary>
      <ul>
        {projects.map((m) => {
          const current = m.id === project.id;
          return (
            <li key={m.id} className={current ? 'current' : ''}>
              <button
                type="button"
                className="pl-open"
                disabled={current}
                onClick={() => api.openProject(m.id)}
              >
                <span className="pl-name">{m.name || '(uten navn)'}</span>
                <span className="muted">
                  {m.beamCount} bjelke{m.beamCount === 1 ? '' : 'r'} · endret {when(m.updatedAt)}
                  {current ? ' · åpent' : ''}
                </span>
              </button>
              <button
                type="button"
                className="icon"
                title="Dupliser"
                aria-label={`Dupliser ${m.name}`}
                onClick={() => api.duplicateProject(m.id)}
              >
                ⧉
              </button>
              <button
                type="button"
                className="icon danger"
                title="Slett"
                aria-label={`Slett ${m.name}`}
                onClick={() => {
                  if (
                    confirm(
                      `Slette prosjektet «${m.name}» med ${m.beamCount} bjelker? Dette kan ikke angres.`,
                    )
                  )
                    api.deleteProject(m.id);
                }}
              >
                ✕
              </button>
            </li>
          );
        })}
      </ul>
      <div className="row">
        <button type="button" onClick={api.newProject}>
          + Nytt prosjekt
        </button>
        <button type="button" onClick={() => fileInput.current?.click()}>
          Åpne fil …
        </button>
        <button type="button" className="link" onClick={api.addExample}>
          Legg til eksempel
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            e.target.value = '';
            if (!f) return;
            try {
              api.addProject(parseProject(await f.text()));
              setError(undefined);
            } catch (err) {
              setError(err instanceof Error ? err.message : String(err));
            }
          }}
        />
      </div>
      {error && <p className="warn">⚠ {error}</p>}
      <p className="hint">
        Prosjektene lagres i denne nettleseren på denne enheten. Lagre som fil for sikkerhetskopi
        eller for å flytte til en annen enhet.
      </p>
    </details>
  );
}
