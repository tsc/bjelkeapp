import { useState } from 'react';
import type { Beam, ProjectSettings } from '../../core/model';
import { proposeSection, type Proposal } from '../../core/optimize';
import { toOptions, useProposalSettings } from '../proposalSettings';
import { ProposalOptionsForm } from './ProposalOptionsForm';
import { ProposalSummary } from './ProposalSummary';

/** Foreslå dimensjon for én bjelke, med samme valg og beregning som i bjelkelisten. */
export function BeamProposal({
  beam,
  effective = beam,
  settings,
  onApply,
}: {
  beam: Beam;
  /** Bjelken slik den beregnes (med laster fra koblinger). */
  effective?: Beam;
  settings: ProjectSettings;
  onApply: (b: Beam) => void;
}) {
  const [opts, setOpts] = useProposalSettings();
  const [result, setResult] = useState<{ beam: Beam; effective: Beam; p: Proposal }>();
  const [busy, setBusy] = useState(false);
  // Forslaget gjelder bare bjelken slik den var da det ble beregnet.
  const current =
    result && result.beam === beam && result.effective === effective ? result.p : undefined;

  return (
    <div className="optimize">
      <span className="field-label">Foreslå dimensjon (η ≤ 1)</span>
      <ProposalOptionsForm value={opts} onChange={setOpts} />
      <div className="row">
        <button
          type="button"
          disabled={busy || opts.groups.length === 0}
          onClick={() => {
            setBusy(true);
            // La knappen tegnes som opptatt før beregningen.
            setTimeout(() => {
              setResult({
                beam,
                effective,
                p: proposeSection(effective, settings, opts.lock, toOptions(opts)),
              });
              setBusy(false);
            }, 0);
          }}
        >
          {busy ? 'Beregner …' : 'Foreslå'}
        </button>
      </div>
      {current && (
        <div className={`proposal-result ${current.ok ? '' : 'none'}`}>
          <ProposalSummary beam={beam} p={current} onApply={onApply} />
        </div>
      )}
    </div>
  );
}
