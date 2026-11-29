import { useState } from 'react';
import { listMaterials, naData } from '../../core/materials';
import {
  DEFAULT_VIBRATION_CRITERION,
  type Beam,
  type ConsequenceClass,
  type ProjectSettings,
  type ServiceClass,
  type VibrationCriterion,
} from '../../core/model';
import type { VariableCategory } from '../../core/overrides';
import { applyBulk, duplicateBeam, newBeam, serializeProject } from '../../core/project';
import { pruneLinks, type ProjectAnalysis } from '../../core/links';
import { formatNumber } from '../../core/units';
import { LoadFactors } from '../components/LoadFactors';
import { ProjectList } from '../components/ProjectList';
import { ProposalBar, ProposalCell } from '../components/Proposals';
import { ImportBeams } from '../components/ImportBeams';
import { StruxmlExport } from '../components/StruxmlExport';
import { currentProposal, groupsLabel, type Proposals } from '../proposals';
import type { ProjectsApi } from '../useProject';
import { utilClass, vibrationCriterionLabel } from '../labels';

type Props = {
  api: ProjectsApi;
  analysis: ProjectAnalysis;
  onOpenBeam: (id: string) => void;
  /** Åpne rapporten for valgte bjelker (tom = alle). */
  onReport: (ids: string[]) => void;
};

type SortKey =
  | 'name'
  | 'material'
  | 'section'
  | 'L'
  | 'bending'
  | 'shear'
  | 'bearing'
  | 'ltb'
  | 'deflection'
  | 'vibration'
  | 'f1'
  | 'R'
  | 'max';

const ETA_COLS = [
  ['bending', 'η bøy'],
  ['shear', 'η skjær'],
  ['bearing', 'η ⊥'],
  ['ltb', 'η kipp'],
  ['deflection', 'w/grense'],
  ['vibration', 'η sving'],
] as const;

const totalLength = (b: Beam) =>
  b.system.kind === 'simple' ? b.system.L : b.system.L1 + b.system.L2;
const lengthText = (b: Beam) =>
  b.system.kind === 'simple'
    ? formatNumber(b.system.L / 1000, 2)
    : `${formatNumber(b.system.L1 / 1000, 2)} + ${formatNumber(b.system.L2 / 1000, 2)}`;

function Eta({ v }: { v: number | undefined }) {
  if (v === undefined) return <td className="muted">–</td>;
  return <td className={`eta ${utilClass(v)}`}>{formatNumber(v, 2)}</td>;
}

function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = `${name.replace(/[^\wæøåÆØÅ.-]+/g, '_') || 'prosjekt'}.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function ProjectPage({ api, analysis, onOpenBeam, onReport }: Props) {
  const { project, setProject: onChange } = api;
  const { settings } = project;
  const setSettings = (s: Partial<ProjectSettings>) =>
    onChange({ ...project, settings: { ...settings, ...s } });

  const summaries = analysis.summaries;

  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [filter, setFilter] = useState('');
  const [show, setShow] = useState<'all' | 'warn' | 'bad'>('all');
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'name', dir: 1 });
  const [proposals, setProposals] = useState<Proposals>(new Map());
  const replaceBeams = (changed: Beam[]) => {
    const byId = new Map(changed.map((b) => [b.id, b]));
    onChange({ ...project, beams: project.beams.map((b) => byId.get(b.id) ?? b) });
  };
  const showProposals = proposals.size > 0;
  const nameOf = new Map(project.beams.map((b) => [b.id, b.name]));
  /** Bærebjelkene et opplegg ligger på, f.eks. «B02, B05». */
  const carriedBy = (id: string) =>
    [...new Set(project.links.filter((l) => l.carried === id).map((l) => nameOf.get(l.carrier)))]
      .filter(Boolean)
      .join(', ');

  const sortValue = (b: Beam): string | number => {
    const s = summaries.get(b.id)!;
    switch (sort.key) {
      case 'name':
        return b.name.toLowerCase();
      case 'material':
        return b.material;
      case 'section':
        return b.section.b * 1e5 + b.section.h;
      case 'L':
        return totalLength(b);
      case 'f1':
        return s.f1 ?? Infinity;
      case 'R':
        return s.maxReaction ?? -Infinity;
      case 'max':
        return s.maxEta;
      default:
        return s.eta[sort.key] ?? -Infinity;
    }
  };

  const rows = project.beams
    .filter((b) => {
      const q = filter.trim().toLowerCase();
      if (q && !`${b.name} ${b.material} ${b.section.b}x${b.section.h}`.toLowerCase().includes(q))
        return false;
      const eta = summaries.get(b.id)!.maxEta;
      return show === 'all' || (show === 'warn' ? eta >= 0.8 : eta > 1);
    })
    .sort((a, b) => {
      const va = sortValue(a);
      const vb = sortValue(b);
      return (va < vb ? -1 : va > vb ? 1 : 0) * sort.dir;
    });

  const ids = [...selected].filter((id) => project.beams.some((b) => b.id === id));
  const allVisibleSelected = rows.length > 0 && rows.every((b) => selected.has(b.id));
  const toggle = (id: string) => {
    const s = new Set(selected);
    if (s.has(id)) s.delete(id);
    else s.add(id);
    setSelected(s);
  };
  const header = (key: SortKey, label: string) => (
    <th
      className="sortable"
      aria-sort={sort.key === key ? (sort.dir === 1 ? 'ascending' : 'descending') : 'none'}
      onClick={() => setSort({ key, dir: sort.key === key ? (-sort.dir as 1 | -1) : 1 })}
    >
      {label}
      {sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
    </th>
  );

  // Lasttilfeller som kan kopieres (fra alle bjelker) og fjernes (fra valgte).
  const caseSources = project.beams.flatMap((b) =>
    b.loads.map((lc) => ({ key: `${b.id}/${lc.id}`, beam: b, lc })),
  );
  const removable = [
    ...new Map(
      project.beams
        .filter((b) => selected.has(b.id))
        .flatMap((b) => b.loads)
        .map((lc) => [`${lc.category}|${lc.name ?? ''}`, lc]),
    ).values(),
  ];
  const usedCats = [
    ...new Set(
      project.beams.flatMap((b) => b.loads.map((l) => l.category)).filter((c) => c !== 'G'),
    ),
  ] as VariableCategory[];

  const counts = {
    ok: project.beams.filter((b) => summaries.get(b.id)!.maxEta < 0.8).length,
    warn: project.beams.filter((b) => {
      const e = summaries.get(b.id)!.maxEta;
      return e >= 0.8 && e <= 1;
    }).length,
    bad: project.beams.filter((b) => summaries.get(b.id)!.maxEta > 1).length,
  };

  return (
    <div className="project-page">
      <ProjectList api={api} />
      <section className="card">
        <div className="row">
          <label className="field grow">
            <span className="field-label">Prosjekt</span>
            <input
              value={project.name}
              onChange={(e) => onChange({ ...project, name: e.target.value })}
            />
          </label>
          <label className="field">
            <span className="field-label">Klimaklasse</span>
            <select
              value={settings.serviceClass}
              onChange={(e) =>
                setSettings({ serviceClass: Number(e.target.value) as ServiceClass })
              }
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">Konsekvensklasse</span>
            <select
              value={settings.consequenceClass}
              onChange={(e) =>
                setSettings({ consequenceClass: e.target.value as ConsequenceClass })
              }
            >
              <option>CC1</option>
              <option>CC2</option>
              <option>CC3</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">Svingningskriterium</span>
            <select
              value={settings.vibrationCriterion ?? DEFAULT_VIBRATION_CRITERION}
              onChange={(e) =>
                setSettings({ vibrationCriterion: e.target.value as VibrationCriterion })
              }
            >
              {(Object.keys(vibrationCriterionLabel) as VibrationCriterion[]).map((k) => (
                <option key={k} value={k}>
                  {vibrationCriterionLabel[k]}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="hint">
          Velg «bare f1» når et dekke (f.eks. CLT) ligger oppå bjelkene og fordeler punktlast.
          Bjelker kan overstyre valget.
        </p>
        <div className="row">
          <button type="button" onClick={() => download(project.name, serializeProject(project))}>
            Lagre som fil (JSON)
          </button>
        </div>
        <p className="hint">
          Endringer lagres automatisk. «Lagre som fil» gir en kopi du kan ta vare på eller dele.
        </p>
      </section>

      <section className="card">
        <h3>
          Bjelker <span className="muted">({project.beams.length})</span>
          <span className="counts">
            <span className="u-ok">● {counts.ok}</span>{' '}
            <span className="u-warn">● {counts.warn}</span>{' '}
            <span className="u-bad">● {counts.bad}</span>
          </span>
        </h3>
        <div className="row">
          <input
            className="grow"
            type="search"
            placeholder="Filtrer på navn, material eller dimensjon"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
          />
          <select value={show} onChange={(e) => setShow(e.target.value as typeof show)}>
            <option value="all">Alle</option>
            <option value="warn">η ≥ 0,8</option>
            <option value="bad">η &gt; 1</option>
          </select>
          <button
            type="button"
            onClick={() => {
              const b = newBeam(project.beams.map((x) => x.name));
              onChange({ ...project, beams: [...project.beams, b] });
              onOpenBeam(b.id);
            }}
          >
            + Ny bjelke
          </button>
          <button type="button" onClick={() => onReport(ids)}>
            Rapport (PDF){ids.length ? ` – ${ids.length} valgt` : ''}
          </button>
        </div>

        <StruxmlExport project={project} analysis={analysis} selectedIds={ids} />

        <ImportBeams
          taken={project.beams.map((b) => b.name)}
          onAdd={(beams) => onChange({ ...project, beams: [...project.beams, ...beams] })}
        />

        <ProposalBar
          project={project}
          effective={analysis.effective}
          selectedIds={ids}
          proposals={proposals}
          setProposals={setProposals}
          onApply={replaceBeams}
        />

        {ids.length > 0 && (
          <div className="bulk">
            <strong>{ids.length} valgt</strong>
            <button
              type="button"
              onClick={() => {
                const taken = project.beams.map((b) => b.name);
                const copies: Beam[] = [];
                for (const b of project.beams.filter((x) => selected.has(x.id))) {
                  const c = duplicateBeam(b, [...taken, ...copies.map((x) => x.name)]);
                  copies.push(c);
                }
                onChange({ ...project, beams: [...project.beams, ...copies] });
                setSelected(new Set(copies.map((c) => c.id)));
              }}
            >
              Dupliser
            </button>
            <select
              value=""
              onChange={(e) =>
                e.target.value &&
                onChange(applyBulk(project, ids, { kind: 'material', material: e.target.value }))
              }
            >
              <option value="">Sett material …</option>
              {listMaterials().map((m) => (
                <option key={m.id}>{m.id}</option>
              ))}
            </select>
            <select
              value=""
              onChange={(e) =>
                e.target.value &&
                onChange(
                  applyBulk(project, ids, {
                    kind: 'serviceClass',
                    serviceClass:
                      e.target.value === 'p' ? undefined : (Number(e.target.value) as ServiceClass),
                  }),
                )
              }
            >
              <option value="">Sett klimaklasse …</option>
              <option value="p">Fra prosjekt</option>
              <option value="1">1</option>
              <option value="2">2</option>
              <option value="3">3</option>
            </select>
            <select
              value=""
              onChange={(e) => {
                const src = caseSources.find((c) => c.key === e.target.value);
                if (src)
                  onChange(applyBulk(project, ids, { kind: 'copyLoadCase', loadCase: src.lc }));
              }}
            >
              <option value="">Kopier lasttilfelle hit …</option>
              {caseSources.map((c) => (
                <option key={c.key} value={c.key}>
                  {c.beam.name}: {c.lc.name ?? c.lc.category} ({c.lc.category})
                </option>
              ))}
            </select>
            <select
              value=""
              onChange={(e) => {
                const lc = removable.find(
                  (x) => `${x.category}|${x.name ?? ''}` === e.target.value,
                );
                if (lc)
                  onChange(
                    applyBulk(project, ids, {
                      kind: 'removeLoadCase',
                      name: lc.name ?? '',
                      category: lc.category,
                    }),
                  );
              }}
            >
              <option value="">Fjern lasttilfelle …</option>
              {removable.map((lc) => (
                <option
                  key={`${lc.category}|${lc.name ?? ''}`}
                  value={`${lc.category}|${lc.name ?? ''}`}
                >
                  {lc.name ?? lc.category} ({lc.category})
                </option>
              ))}
            </select>
            <button
              type="button"
              className="danger"
              onClick={() => {
                if (!confirm(`Slette ${ids.length} bjelke${ids.length > 1 ? 'r' : ''}?`)) return;
                onChange(
                  pruneLinks({
                    ...project,
                    beams: project.beams.filter((b) => !selected.has(b.id)),
                  }),
                );
                setSelected(new Set());
              }}
            >
              Slett
            </button>
            <button type="button" className="link" onClick={() => setSelected(new Set())}>
              Fjern valg
            </button>
          </div>
        )}

        <div className="table-wrap">
          <table className="project-table">
            <thead>
              <tr>
                <th className="sel">
                  <input
                    type="checkbox"
                    aria-label="Velg alle"
                    checked={allVisibleSelected}
                    onChange={() =>
                      setSelected(allVisibleSelected ? new Set() : new Set(rows.map((b) => b.id)))
                    }
                  />
                </th>
                {header('name', 'Navn')}
                {header('max', 'maks η')}
                {showProposals && <th className="left">Forslag ({groupsLabel(proposals)})</th>}
                {header('material', 'Material')}
                {header('section', 'b×h')}
                {header('L', 'L (m)')}
                <th>System</th>
                {ETA_COLS.map(([k, label]) => header(k, label))}
                {header('f1', 'f1 (Hz)')}
                {header('R', 'maks R (kN)')}
              </tr>
            </thead>
            <tbody>
              {rows.map((b) => {
                const s = summaries.get(b.id)!;
                return (
                  <tr key={b.id} className={selected.has(b.id) ? 'selected' : ''}>
                    <td className="sel">
                      <input
                        type="checkbox"
                        aria-label={`Velg ${b.name}`}
                        checked={selected.has(b.id)}
                        onChange={() => toggle(b.id)}
                      />
                    </td>
                    <th>
                      <button type="button" className="link-btn" onClick={() => onOpenBeam(b.id)}>
                        {b.name || '(uten navn)'}
                      </button>
                      {carriedBy(b.id) && (
                        <span className="muted link-note"> på {carriedBy(b.id)}</span>
                      )}
                    </th>
                    {s.error ? <td className="u-bad">⚠</td> : <Eta v={s.maxEta} />}
                    {showProposals && (
                      <ProposalCell
                        beam={b}
                        p={currentProposal(proposals, b)}
                        onApply={(nb) => replaceBeams([nb])}
                      />
                    )}
                    <td className="left">{b.material}</td>
                    <td className="left">
                      {b.section.b}×{b.section.h}
                    </td>
                    <td>{lengthText(b)}</td>
                    <td className="left">{b.system.kind === 'simple' ? '1 spenn' : '2 spenn'}</td>
                    {s.error ? (
                      <td colSpan={ETA_COLS.length + 2} className="left u-bad">
                        {s.error}
                      </td>
                    ) : (
                      <>
                        {ETA_COLS.map(([k]) => (
                          <Eta key={k} v={s.eta[k]} />
                        ))}
                        <td
                          className={
                            s.f1 !== undefined && s.f1 < naData.vibration.f1Min ? 'u-bad' : ''
                          }
                        >
                          {s.f1 !== undefined ? (
                            formatNumber(s.f1, 1)
                          ) : (
                            <span className="muted">–</span>
                          )}
                        </td>
                        <td>
                          {s.maxReaction !== undefined
                            ? formatNumber(s.maxReaction / 1000, 1)
                            : '–'}
                        </td>
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {rows.length === 0 && <p className="hint">Ingen bjelker passer filteret.</p>}
        <p className="hint">
          Farger: grønn &lt; 0,8, gul 0,8–1,0, rød &gt; 1,0. f1 vises bare når svingningskontroll er
          på. Maks R er største reaksjon i bruddgrense over alle opplegg.
        </p>
      </section>

      <LoadFactors
        title="Lastfaktorer for prosjektet"
        intro="ψ-faktorer for alle bjelker i prosjektet (NS-EN 1990 NA tabell NA.A1.1). Bjelker kan overstyre dem enkeltvis."
        overrides={settings.overrides}
        onChange={(overrides) => setSettings({ overrides })}
        used={usedCats}
        consequenceClass={settings.consequenceClass}
      />
    </div>
  );
}
