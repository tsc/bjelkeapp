import { useRef, useState } from 'react';
import type { Beam, Project } from '../../core/model';
import {
  ALL_GROUPS,
  applyProposal,
  CHECK_GROUPS,
  proposeSection,
  type CheckGroup,
  type Lock,
  type Proposal,
} from '../../core/optimize';
import { membersLabel } from '../../core/sections';
import { formatNumber } from '../../core/units';
import { utilClass } from '../labels';
import { NumberField } from './NumberField';
import { currentProposal, type Proposals } from '../proposals';

type BarProps = {
  project: Project;
  selectedIds: string[];
  proposals: Proposals;
  setProposals: (p: Proposals) => void;
  onApply: (beams: Beam[]) => void;
};

/** Verktøylinje: foreslå minste mål for alle eller valgte bjelker, og bruk forslagene. */
export function ProposalBar({ project, selectedIds, proposals, setProposals, onApply }: BarProps) {
  const [lock, setLock] = useState<Lock>('width');
  const [maxWidth, setMaxWidth] = useState<number>();
  const [maxHeight, setMaxHeight] = useState<number>();
  const [notSmaller, setNotSmaller] = useState(true);
  const [maxMembers, setMaxMembers] = useState(3);
  const [extended, setExtended] = useState(false);
  const [groups, setGroups] = useState<CheckGroup[]>(ALL_GROUPS);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const run = useRef(0);

  const start = async (ids: string[]) => {
    const id = ++run.current;
    const beams = project.beams.filter((b) => ids.includes(b.id));
    const next: Proposals = new Map(proposals);
    setProgress({ done: 0, total: beams.length });
    for (let i = 0; i < beams.length; i++) {
      // La nettleseren tegne mellom hver bjelke, så siden ikke fryser.
      await new Promise((r) => setTimeout(r, 0));
      if (run.current !== id) return;
      const b = beams[i];
      next.set(b.id, {
        beam: b,
        p: proposeSection(b, project.settings, lock, {
          extendedHeights: extended,
          groups,
          maxWidth,
          maxHeight,
          notSmaller,
          maxMembers,
        }),
        groups,
      });
      setProgress({ done: i + 1, total: beams.length });
    }
    setProposals(next);
    setProgress(undefined);
  };

  const applicable = project.beams.filter((b) => {
    const p = currentProposal(proposals, b);
    return p?.ok && !p.unchanged;
  });

  return (
    <div className="proposal-bar">
      <strong>Foreslå dimensjoner</strong>
      <div className="row">
        <select value={lock} onChange={(e) => setLock(e.target.value as Lock)} aria-label="Lås">
          <option value="width">🔒 Bredde, finn minste høyde</option>
          <option value="height">🔒 Høyde, finn minste bredde</option>
          <option value="widthFirst">Bredde først: øk bredden til maks, så høyden</option>
          <option value="heightFirst">Høyde først: øk høyden til maks, så bredden</option>
        </select>
        {lock !== 'height' && (
          <label className="check">
            <input
              type="checkbox"
              checked={extended}
              onChange={(e) => setExtended(e.target.checked)}
            />
            Ta med høyder utenfor standardlista
          </label>
        )}
      </div>
      {(lock === 'widthFirst' || lock === 'heightFirst') && (
        <label className="check">
          <input
            type="checkbox"
            checked={notSmaller}
            onChange={(e) => setNotSmaller(e.target.checked)}
          />
          Ikke mindre enn dagens mål (bare øke bredde og høyde)
        </label>
      )}
      <div className="row">
        <label className="field">
          <span className="field-label">Maks antall deler</span>
          <select value={maxMembers} onChange={(e) => setMaxMembers(Number(e.target.value))}>
            <option value={1}>1 (bare enkeltprofiler)</option>
            <option value={2}>2 (opptil 280 mm)</option>
            <option value={3}>3 (opptil 420 mm)</option>
          </select>
        </label>
        <NumberField
          label="Maks bredde"
          unit="mm"
          optional
          placeholder="ingen"
          value={maxWidth}
          onChange={setMaxWidth}
        />
        <NumberField
          label="Maks høyde"
          unit="mm"
          optional
          placeholder="ingen"
          value={maxHeight}
          onChange={setMaxHeight}
        />
      </div>
      <div className="groups" role="group" aria-label="Kontroller som skal holde">
        <span className="field-label">Kontroller som skal holde:</span>
        {ALL_GROUPS.map((g) => (
          <label key={g} className="chip">
            <input
              type="checkbox"
              checked={groups.includes(g)}
              onChange={(e) =>
                setGroups(
                  e.target.checked
                    ? ALL_GROUPS.filter((x) => x === g || groups.includes(x))
                    : groups.filter((x) => x !== g),
                )
              }
            />
            {CHECK_GROUPS[g].label}
          </label>
        ))}
      </div>
      {!groups.includes('bearing') && groups.length > 0 && (
        <p className="hint">
          Opplegg er ikke med: forslaget viser nødvendig opplegglengde i stedet.
        </p>
      )}
      <div className="row">
        <button
          type="button"
          disabled={!!progress || groups.length === 0}
          onClick={() => start(project.beams.map((b) => b.id))}
        >
          Foreslå for alle ({project.beams.length})
        </button>
        {selectedIds.length > 0 && (
          <button
            type="button"
            disabled={!!progress || groups.length === 0}
            onClick={() => start(selectedIds)}
          >
            Foreslå for valgte ({selectedIds.length})
          </button>
        )}
        {applicable.length > 0 && !progress && (
          <button
            type="button"
            className="primary"
            onClick={() => {
              if (
                !confirm(
                  `Endre dimensjon på ${applicable.length} bjelke${applicable.length > 1 ? 'r' : ''}?`,
                )
              )
                return;
              onApply(applicable.map((b) => applyProposal(b, currentProposal(proposals, b)!)));
            }}
          >
            Bruk alle forslag ({applicable.length})
          </button>
        )}
        {proposals.size > 0 && !progress && (
          <button type="button" className="link" onClick={() => setProposals(new Map())}>
            Fjern forslag
          </button>
        )}
      </div>
      {progress && (
        <p className="hint">
          Beregner {progress.done} av {progress.total} …{' '}
          <button
            type="button"
            className="link"
            onClick={() => (run.current++, setProgress(undefined))}
          >
            Avbryt
          </button>
        </p>
      )}
      <p className="hint">
        Minste mål der de valgte kontrollene har η ≤ 1. Kjør f.eks. bare brudd først, og så
        nedbøyning, svingninger og opplegg. Ingenting endres før du trykker «Bruk».
      </p>
    </div>
  );
}

/** Celle i tabellen med forslaget for én bjelke. */
export function ProposalCell({
  beam,
  p,
  onApply,
}: {
  beam: Beam;
  p?: Proposal;
  onApply: (b: Beam) => void;
}) {
  if (!p) return <td className="muted">–</td>;
  if (!p.ok)
    return (
      <td className="proposal none" title={p.reason}>
        <span className="u-bad">Ingen</span>
        <span className="muted small">{p.reason}</span>
      </td>
    );
  const s = p.section;
  const comp = s.members.length > 1 ? ` (${membersLabel(s.members)})` : '';
  return (
    <td className="proposal">
      <span className="dim">
        {s.b}×{s.h}
        {comp}
      </span>
      <span className="small">
        <span className={utilClass(p.maxEta)}>η {formatNumber(p.maxEta, 2)}</span> ·{' '}
        {p.governing.toLowerCase()}
        {p.custom ? ' · utenfor lista' : s.stock ? ' · lager' : ''}
      </span>
      {p.minBearingLength !== undefined && (
        <span className="small">
          Opplegg ≥ {p.minBearingLength === null ? '1000+' : p.minBearingLength} mm
        </span>
      )}
      {p.unchanged ? (
        <span className="muted small">= nå</span>
      ) : (
        <button type="button" className="small-btn" onClick={() => onApply(applyProposal(beam, p))}>
          Bruk
        </button>
      )}
    </td>
  );
}
