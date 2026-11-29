import { useRef, useState } from 'react';
import type { Beam, Project } from '../../core/model';
import { applyProposal, proposeSection, type Proposal } from '../../core/optimize';
import { useProposalSettings, toOptions } from '../proposalSettings';
import { ProposalOptionsForm } from './ProposalOptionsForm';
import { ProposalSummary } from './ProposalSummary';
import { currentProposal, type Proposals } from '../proposals';

type BarProps = {
  project: Project;
  /** Bjelkene slik de beregnes, med laster fra koblinger. */
  effective: Map<string, Beam>;
  selectedIds: string[];
  proposals: Proposals;
  setProposals: (p: Proposals) => void;
  onApply: (beams: Beam[]) => void;
};

/** Verktøylinje: foreslå minste mål for alle eller valgte bjelker, og bruk forslagene. */
export function ProposalBar({
  project,
  effective,
  selectedIds,
  proposals,
  setProposals,
  onApply,
}: BarProps) {
  const [settings, setSettings] = useProposalSettings();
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
        p: proposeSection(
          effective.get(b.id) ?? b,
          project.settings,
          settings.lock,
          toOptions(settings),
        ),
        groups: settings.groups,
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
      <ProposalOptionsForm value={settings} onChange={setSettings} />
      <div className="row">
        <button
          type="button"
          disabled={!!progress || settings.groups.length === 0}
          onClick={() => start(project.beams.map((b) => b.id))}
        >
          Foreslå for alle ({project.beams.length})
        </button>
        {selectedIds.length > 0 && (
          <button
            type="button"
            disabled={!!progress || settings.groups.length === 0}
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
  return (
    <td className={p.ok ? 'proposal' : 'proposal none'} title={p.ok ? undefined : p.reason}>
      <ProposalSummary beam={beam} p={p} onApply={onApply} />
    </td>
  );
}
