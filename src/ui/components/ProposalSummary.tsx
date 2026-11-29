import type { Beam } from '../../core/model';
import { applyProposal, type Proposal } from '../../core/optimize';
import { membersLabel } from '../../core/sections';
import { formatNumber } from '../../core/units';
import { utilClass } from '../labels';

/** Ett forslag: mål, η, styrende kontroll, lagerstatus, opplegglengde og «Bruk». */
export function ProposalSummary({
  beam,
  p,
  onApply,
}: {
  beam: Beam;
  p: Proposal;
  onApply: (b: Beam) => void;
}) {
  if (!p.ok)
    return (
      <>
        <span className="u-bad">Ingen</span>
        <span className="muted small">{p.reason}</span>
      </>
    );
  const s = p.section;
  const comp = s.members.length > 1 ? ` (${membersLabel(s.members)})` : '';
  return (
    <>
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
    </>
  );
}
