import type { ProjectAnalysis } from '../../core/links';
import { linkFor, setLink } from '../../core/links';
import type { Beam, Project } from '../../core/model';
import { formatNumber } from '../../core/units';
import { categoryLabel } from '../labels';
import { NumberField } from './NumberField';

type Props = {
  beam: Beam;
  project: Project;
  analysis: ProjectAnalysis;
  onChange: (p: Project) => void;
  onOpen: (id: string) => void;
};

const totalLength = (b: Beam) =>
  b.system.kind === 'simple' ? b.system.L : b.system.L1 + b.system.L2;

/** Opplegg på andre bjelker (BeamLink): reaksjon som last på bærebjelken og Dunkerley. */
export function LinksForm({ beam, project, analysis, onChange, onOpen }: Props) {
  const n = beam.system.kind === 'simple' ? 2 : 3;
  const others = project.beams.filter((b) => b.id !== beam.id);
  const name = (id: string) => project.beams.find((b) => b.id === id)?.name ?? '?';
  const supportName = (i: number) =>
    i === 0 ? 'Venstre opplegg' : i === n - 1 ? 'Høyre opplegg' : 'Midtopplegg';
  const carriedHere = project.links.filter((l) => l.carrier === beam.id);
  const issues = analysis.issues.filter(
    (i) => i.link.carried === beam.id || i.link.carrier === beam.id,
  );
  const linkedCases = analysis.effective.get(beam.id)?.linked?.loads ?? [];

  return (
    <section className="card links">
      <h3>Koblinger til andre bjelker</h3>
      <p className="hint">
        Et opplegg kan ligge på en annen bjelke. Reaksjonen blir da punktlast på bærebjelken, og
        egenfrekvensen kan regnes med bærebjelken (Dunkerley).
      </p>
      {Array.from({ length: n }, (_, i) => {
        const l = linkFor(project, beam.id, i);
        const carrier = l && project.beams.find((b) => b.id === l.carrier);
        const update = (patch: Partial<NonNullable<typeof l>>) =>
          l && onChange(setLink(project, beam.id, i, { ...l, ...patch }));
        return (
          <div key={i} className="link-row">
            <label className="field">
              <span className="field-label">{supportName(i)} ligger på</span>
              <select
                value={l?.carrier ?? ''}
                onChange={(e) => {
                  const id = e.target.value;
                  if (!id) return onChange(setLink(project, beam.id, i, undefined));
                  const c = project.beams.find((b) => b.id === id)!;
                  onChange(
                    setLink(project, beam.id, i, {
                      carrier: id,
                      x: l?.carrier === id ? l.x : totalLength(c) / 2,
                      useAsLoad: l?.useAsLoad ?? true,
                      useForFrequency: l?.useForFrequency ?? true,
                    }),
                  );
                }}
              >
                <option value="">Fast opplegg (vegg, søyle o.l.)</option>
                {others.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name || '(uten navn)'}
                  </option>
                ))}
              </select>
            </label>
            {l && carrier && (
              <div className="row">
                <NumberField
                  label={`x på ${carrier.name} (m)`}
                  value={l.x / 1000}
                  onChange={(v) => v !== undefined && update({ x: v * 1000 })}
                />
                <label className="check">
                  <input
                    type="checkbox"
                    checked={l.useAsLoad}
                    onChange={(e) => update({ useAsLoad: e.target.checked })}
                  />
                  Reaksjon som last
                </label>
                <label className="check">
                  <input
                    type="checkbox"
                    checked={l.useForFrequency}
                    onChange={(e) => update({ useForFrequency: e.target.checked })}
                  />
                  Dunkerley
                </label>
                <button type="button" className="link" onClick={() => onOpen(carrier.id)}>
                  Åpne {carrier.name} →
                </button>
              </div>
            )}
          </div>
        );
      })}
      {issues.map((i, k) => (
        <p key={k} className="warn">
          ⚠ {name(i.link.carried)} på {name(i.link.carrier)}: {i.message}
        </p>
      ))}
      {carriedHere.length > 0 && (
        <>
          <h4>Bjelker som ligger på denne</h4>
          <ul className="plain">
            {carriedHere.map((l) => (
              <li key={`${l.carried}:${l.supportIndex}`}>
                <button type="button" className="link" onClick={() => onOpen(l.carried)}>
                  {name(l.carried)}
                </button>{' '}
                i x = {formatNumber(l.x / 1000, 3)} m
                {!l.useAsLoad && <span className="muted"> (reaksjon ikke som last)</span>}
              </li>
            ))}
          </ul>
          {linkedCases.length > 0 && (
            <>
              <p className="hint">
                Karakteristiske reaksjoner som punktlaster. Laster med samme kategori og navn som et
                eget lasttilfelle regnes som samme last.
              </p>
              <ul className="plain">
                {linkedCases.flatMap((lc) =>
                  lc.loads.map((p, k) =>
                    p.kind === 'point' ? (
                      <li key={`${lc.id}:${k}`}>
                        {categoryLabel[lc.category]}
                        {lc.name ? ` (${lc.name})` : ''}: {formatNumber(p.P / 1000, 2)} kN i x ={' '}
                        {formatNumber(p.x / 1000, 3)} m fra {p.label}
                      </li>
                    ) : null,
                  ),
                )}
              </ul>
            </>
          )}
        </>
      )}
    </section>
  );
}
