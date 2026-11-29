import { useMemo, useState } from 'react';
import type { BeamAnalysis } from '../../core/beam';
import { durationLabel, loadDuration } from '../../core/loads';
import { dimensionsData, materialsData, naData } from '../../core/materials';
import type { Beam, Load, Project } from '../../core/model';
import { listOverrides, psiSymbol } from '../../core/overrides';
import type { ProjectAnalysis } from '../../core/links';
import { APP_VERSION, summarizeBeam, type BeamSummary } from '../../core/project';
import { membersLabel } from '../../core/sections';
import { formatNumber } from '../../core/units';
import { Diagram } from '../components/Diagram';
import { LoadDiagram } from '../components/LoadDiagram';
import { Tex } from '../components/Tex';
import { categoryLabel, utilClass, vibrationCriterionLabel } from '../labels';
import { DEFAULT_VIBRATION_CRITERION } from '../../core/model';

type Props = {
  project: Project;
  analysis: ProjectAnalysis;
  /** Bjelker som er valgt i prosjekttabellen (kan være tom). */
  selectedIds: string[];
  onBack: () => void;
};

const f = (v: number | undefined, d = 2) =>
  v === undefined || !Number.isFinite(v) ? '–' : formatNumber(v, d);
const m = (mm: number) => formatNumber(mm / 1000, 3);

function loadText(l: Load): string {
  if (l.kind === 'point')
    return `Punktlast ${f(l.P / 1000)} kN i x = ${m(l.x)} m${l.label ? ` fra ${l.label}` : ''}`;
  const span = l.span ? `, spenn ${l.span}` : '';
  if (l.kind === 'area')
    return `Flatelast ${f(l.p * 1000)} kN/m² × ${m(l.tributaryWidth)} m = ${f(l.p * l.tributaryWidth)} kN/m${span}`;
  const range =
    l.x1 !== undefined || l.x2 !== undefined
      ? ` fra ${m(l.x1 ?? 0)} til ${l.x2 !== undefined ? m(l.x2) : 'slutt'} m`
      : '';
  return `Linjelast ${f(l.q)} kN/m${range}${span}`;
}

const lengthText = (b: Beam) =>
  b.system.kind === 'simple'
    ? `L = ${m(b.system.L)} m`
    : `L1 = ${m(b.system.L1)} m, L2 = ${m(b.system.L2)} m (kontinuerlig)`;

/** Koblinger for bjelken som tekst: hva den ligger på, hva som ligger på den, og feil. */
function linkLines(project: Project, analysis: ProjectAnalysis, b: Beam): string[] {
  const name = (id: string) => project.beams.find((x) => x.id === id)?.name ?? '?';
  const n = b.system.kind === 'simple' ? 2 : 3;
  const sup = (i: number) =>
    i === 0 ? 'Venstre opplegg' : i === n - 1 ? 'Høyre opplegg' : 'Midtopplegg';
  const bad = new Set(analysis.issues.map((i) => i.link));
  const out: string[] = [];
  for (const l of project.links.filter((l) => l.carried === b.id && !bad.has(l))) {
    const how = [l.useAsLoad && 'reaksjon som last', l.useForFrequency && 'Dunkerley']
      .filter(Boolean)
      .join(', ');
    out.push(
      `${sup(l.supportIndex)} ligger på ${name(l.carrier)} i x = ${m(l.x)} m${how ? ` (${how})` : ''}.`,
    );
  }
  const on = project.links.filter((l) => l.carrier === b.id && !bad.has(l));
  if (on.length)
    out.push(`Bærer: ${on.map((l) => `${name(l.carried)} i x = ${m(l.x)} m`).join(', ')}.`);
  for (const i of analysis.issues)
    if (i.link.carried === b.id || i.link.carrier === b.id)
      out.push(`⚠ ${name(i.link.carried)} på ${name(i.link.carrier)}: ${i.message}`);
  return out;
}

/** Utskriftsvennlig rapport med samme beregninger og CalcSteps som appen. Lagres som PDF fra nettleseren. */
export function ReportPage({ project, analysis, selectedIds, onBack }: Props) {
  const [scope, setScope] = useState<'all' | 'selected'>(selectedIds.length ? 'selected' : 'all');
  const [withSteps, setWithSteps] = useState(true);
  const summaries = useMemo(() => {
    const list =
      scope === 'selected'
        ? project.beams.filter((b) => selectedIds.includes(b.id))
        : project.beams;
    return list.map((b) => ({
      beam: b,
      s: analysis.summaries.get(b.id) ?? summarizeBeam(b, project.settings),
    }));
  }, [scope, project.beams, project.settings, selectedIds, analysis]);
  const beams = summaries.map((x) => x.beam);
  const date = new Date().toLocaleDateString('nb-NO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const overrides = listOverrides(naData, project.settings.overrides);

  return (
    <div className="report">
      <div className="report-controls no-print card">
        <div className="row">
          <button type="button" className="link" onClick={onBack}>
            ← Tilbake til prosjekt
          </button>
        </div>
        <div className="row">
          <select
            value={scope}
            onChange={(e) => setScope(e.target.value as typeof scope)}
            aria-label="Bjelker i rapporten"
          >
            <option value="all">Alle bjelker ({project.beams.length})</option>
            <option value="selected" disabled={!selectedIds.length}>
              Valgte bjelker ({selectedIds.length})
            </option>
          </select>
          <label className="check">
            <input
              type="checkbox"
              checked={withSteps}
              onChange={(e) => setWithSteps(e.target.checked)}
            />
            Ta med alle beregningssteg
          </label>
        </div>
        <div className="row">
          <button type="button" className="primary" onClick={() => window.print()}>
            Skriv ut / lagre som PDF
          </button>
        </div>
        <p className="hint">
          Velg «Lagre som PDF» i utskriftsvinduet. På mobil: del-menyen → Skriv ut → Lagre som PDF.
        </p>
      </div>

      <section className="report-cover">
        <h1>{project.name}</h1>
        <p className="report-sub">Kapasitetskontroll av trebjelker etter NS-EN 1995-1-1 + NA</p>
        <table className="report-kv">
          <tbody>
            <tr>
              <th>Dato</th>
              <td>{date}</td>
            </tr>
            <tr>
              <th>Antall bjelker</th>
              <td>{beams.length}</td>
            </tr>
            <tr>
              <th>Klimaklasse / konsekvensklasse</th>
              <td>
                KK{project.settings.serviceClass} / {project.settings.consequenceClass}
              </td>
            </tr>
            <tr>
              <th>Svingningskriterium</th>
              <td>
                {
                  vibrationCriterionLabel[
                    project.settings.vibrationCriterion ?? DEFAULT_VIBRATION_CRITERION
                  ]
                }
              </td>
            </tr>
            <tr>
              <th>Versjon</th>
              <td>
                Bjelkeapp {APP_VERSION} · materialdata {materialsData.version} · NA-data{' '}
                {naData.version} · dimensjoner {dimensionsData.version}
              </td>
            </tr>
          </tbody>
        </table>
        {overrides.length > 0 && (
          <p className="report-note">
            <strong>Overstyrte ψ-faktorer (prosjekt):</strong>{' '}
            {overrides
              .map(
                (o) =>
                  `${o.category} ${psiSymbol[o.key]} = ${f(o.value)} (standard ${f(o.standard)})`,
              )
              .join(', ')}
            . Begrunnelse: {project.settings.overrides?.reason || 'mangler'}.
          </p>
        )}
        {(!naData.verified || !materialsData.materials.every((x) => x.verified)) && (
          <p className="report-note">
            Merk: Material- og NA-verdier er ikke verifisert mot standardene (merket «TODO
            verifiser» i datafilene).
          </p>
        )}

        <h2>Sammendrag</h2>
        <table className="report-table">
          <thead>
            <tr>
              <th>Bjelke</th>
              <th>Material</th>
              <th>b×h</th>
              <th>Spenn (m)</th>
              <th>maks η</th>
              <th>Bøyning</th>
              <th>Skjær</th>
              <th>Trykk ⊥</th>
              <th>Kipping</th>
              <th>Nedb.</th>
              <th>Sving.</th>
              <th>f1 (Hz)</th>
              <th>maks R (kN)</th>
            </tr>
          </thead>
          <tbody>
            {summaries.map(({ beam: b, s }) => (
              <tr key={b.id}>
                <th>{b.name}</th>
                <td>{b.material}</td>
                <td>
                  {b.section.b}×{b.section.h}
                </td>
                <td>
                  {b.system.kind === 'simple'
                    ? m(b.system.L)
                    : `${m(b.system.L1)} + ${m(b.system.L2)}`}
                </td>
                <td className={utilClass(s.maxEta)}>{s.error ? 'feil' : f(s.maxEta)}</td>
                {(['bending', 'shear', 'bearing', 'ltb', 'deflection', 'vibration'] as const).map(
                  (k) => (
                    <td key={k} className={s.eta[k] === undefined ? '' : utilClass(s.eta[k]!)}>
                      {f(s.eta[k])}
                    </td>
                  ),
                )}
                <td>{f(s.f1, 1)}</td>
                <td>{s.maxReaction !== undefined ? f(s.maxReaction / 1000, 1) : '–'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      {summaries.map(({ beam, s }) => (
        <BeamReport
          key={beam.id}
          beam={beam}
          s={s}
          withSteps={withSteps}
          links={linkLines(project, analysis, beam)}
        />
      ))}
    </div>
  );
}

function BeamReport({
  beam: b,
  s,
  withSteps,
  links,
}: {
  beam: Beam;
  s: BeamSummary;
  withSteps: boolean;
  links: string[];
}) {
  if (s.error || !s.analysis)
    return (
      <section className="report-beam">
        <h2>{b.name}</h2>
        <p className="u-bad">Kunne ikke beregnes: {s.error}</p>
      </section>
    );
  const a = s.analysis;
  const comp =
    b.section.members && b.section.members.length > 1
      ? ` (${membersLabel(b.section.members)}, limt)`
      : '';
  const bending = a.checks.find((c) => c.id === 'bending');
  const ulsCombo = a.combos.find((c) => c.combo.label === bending?.governingCombo) ?? a.uls[0];
  const defl = a.checks.find((c) => c.id === 'deflection');
  const slsCombo =
    a.combos.find(
      (c) =>
        c.combo.type === 'SLS-char' && defl?.steps.some((st) => st.clause.includes(c.combo.label)),
    ) ?? a.combos.find((c) => c.combo.type === 'SLS-char');

  return (
    <section className="report-beam">
      <h2>
        {b.name} <span className={`badge ${utilClass(s.maxEta)}`}>maks η = {f(s.maxEta)}</span>
      </h2>
      <table className="report-kv">
        <tbody>
          <tr>
            <th>Material</th>
            <td>
              {a.material.id} (γM = {f(a.gammaM)}, klimaklasse {a.serviceClass}, kdef = {f(a.kdef)})
            </td>
          </tr>
          <tr>
            <th>Tverrsnitt</th>
            <td>
              b × h = {b.section.b} × {b.section.h} mm{comp}
            </td>
          </tr>
          <tr>
            <th>System</th>
            <td>
              {lengthText(b)} · opplegg {a.supports.map((x) => `${x.length} mm`).join(' / ')}
            </td>
          </tr>
          {links.length > 0 && (
            <tr>
              <th>Koblinger</th>
              <td>
                {links.map((t, i) => (
                  <div key={i}>{t}</div>
                ))}
              </td>
            </tr>
          )}
          <tr>
            <th>Kipping</th>
            <td>
              {b.lateralRestraint.fullyRestrained
                ? 'Trykkranden er kontinuerlig avstivet'
                : `Last i ${{ top: 'overkant', centroid: 'tyngdepunkt', bottom: 'underkant' }[b.lateralRestraint.loadPosition]}`}
            </td>
          </tr>
          <tr>
            <th>Svingninger</th>
            <td>
              {b.checkVibration === false
                ? 'Ikke kontrollert'
                : vibrationCriterionLabel[a.vibrationCriterion]}
            </td>
          </tr>
        </tbody>
      </table>

      <h3>Laster (karakteristiske)</h3>
      <table className="report-table loads">
        <thead>
          <tr>
            <th>Lasttilfelle</th>
            <th>Kategori</th>
            <th>Varighet</th>
            <th>Laster</th>
          </tr>
        </thead>
        <tbody>
          {a.loadCases.map((lc) => (
            <tr key={lc.id}>
              <th>{lc.name ?? lc.id}</th>
              <td>{categoryLabel[lc.category]}</td>
              <td>{durationLabel[loadDuration(lc, a.na)]}</td>
              <td className="left">{lc.loads.map(loadText).join('; ')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div className="report-figs">
        <LoadDiagram a={a} />
        {ulsCombo && (
          <>
            <Diagram
              title={`Moment M, ${ulsCombo.combo.label}`}
              unit="kNm"
              positiveDown
              x={a.solver.x}
              values={Array.from(ulsCombo.r.M, (v) => v / 1e6)}
              supports={a.supportsX}
            />
            <Diagram
              title={`Skjærkraft V, ${ulsCombo.combo.label}`}
              unit="kN"
              x={a.solver.x.flatMap((x) => [x, x])}
              values={Array.from(ulsCombo.r.VL).flatMap((vl, i) => [
                vl / 1000,
                ulsCombo.r.VR[i] / 1000,
              ])}
              supports={a.supportsX}
            />
          </>
        )}
        {slsCombo && (
          <Diagram
            title={`Nedbøyning w, ${slsCombo.combo.label}`}
            unit="mm"
            positiveDown
            x={a.solver.x}
            values={Array.from(slsCombo.r.v)}
            supports={a.supportsX}
          />
        )}
      </div>

      <ReportReactions a={a} />

      <h3>Kontroller</h3>
      <table className="report-table">
        <thead>
          <tr>
            <th>Kontroll</th>
            <th>η</th>
            <th>Styrende kombinasjon</th>
          </tr>
        </thead>
        <tbody>
          {a.checks.map((c) => (
            <tr key={c.id}>
              <th>{c.title}</th>
              <td className={c.steps.length ? utilClass(c.utilization) : ''}>
                {c.steps.length ? f(c.utilization, 3) : 'av'}
              </td>
              <td className="left">{c.governingCombo ?? '–'}</td>
            </tr>
          ))}
        </tbody>
      </table>

      {withSteps &&
        a.checks
          .filter((c) => c.steps.length)
          .map((c) => (
            <div key={c.id} className="report-check">
              <h4>
                {c.title}{' '}
                <span className={utilClass(c.utilization)}>η = {f(c.utilization, 3)}</span>
              </h4>
              {c.steps.map((st) => (
                <div key={st.id} className="report-step">
                  <div className="step-head">
                    <strong>{st.title}</strong>
                    <span className="clause">{st.clause}</span>
                  </div>
                  <div className="formula">
                    <Tex>{st.formula}</Tex>
                  </div>
                  <div className="formula">
                    <Tex>{st.substituted}</Tex>
                  </div>
                  {st.note && <p className="hint">{st.note}</p>}
                </div>
              ))}
              {c.notes?.map((n) => (
                <p key={n} className="hint">
                  {n}
                </p>
              ))}
            </div>
          ))}
    </section>
  );
}

function ReportReactions({ a }: { a: BeamAnalysis }) {
  const range = (type: string) =>
    a.supportsX.map((_, i) => {
      const vals = a.combos.filter((c) => c.combo.type === type).map((c) => c.r.R[i]);
      return { max: Math.max(...vals), min: Math.min(...vals) };
    });
  const uls = range('ULS');
  const sls = range('SLS-char');
  return (
    <>
      <h3>Reaksjoner (kN, positiv oppover)</h3>
      <table className="report-table">
        <thead>
          <tr>
            <th>Lasttilfelle / kombinasjon</th>
            {a.supportsX.map((x, i) => (
              <th key={i}>
                R{i + 1} (x = {m(x)} m)
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {a.loadCases.map((lc) => (
            <tr key={lc.id}>
              <th>
                {lc.name ?? lc.id} ({lc.category}, kar.)
              </th>
              {a.caseResponses[lc.id].all.R.map((r, i) => (
                <td key={i}>{f(r / 1000)}</td>
              ))}
            </tr>
          ))}
          <tr className="strong">
            <th>ULS maks / min</th>
            {uls.map((r, i) => (
              <td key={i}>
                {f(r.max / 1000)} / {f(r.min / 1000)}
              </td>
            ))}
          </tr>
          <tr className="strong">
            <th>SLS kar. maks / min</th>
            {sls.map((r, i) => (
              <td key={i}>
                {f(r.max / 1000)} / {f(r.min / 1000)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </>
  );
}
