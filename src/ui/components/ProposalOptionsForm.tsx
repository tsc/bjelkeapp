import { ALL_GROUPS, CHECK_GROUPS, type Lock } from '../../core/optimize';
import type { ProposalSettings } from '../proposalSettings';
import { NumberField } from './NumberField';

/** Valgene for forslag: strategi, begrensninger og kontrollgrupper. */
export function ProposalOptionsForm({
  value: s,
  onChange,
}: {
  value: ProposalSettings;
  onChange: (s: ProposalSettings) => void;
}) {
  const set = (patch: Partial<ProposalSettings>) => onChange({ ...s, ...patch });
  const grows = s.lock === 'widthFirst' || s.lock === 'heightFirst';
  return (
    <>
      <div className="row">
        <select
          value={s.lock}
          onChange={(e) => set({ lock: e.target.value as Lock })}
          aria-label="Lås"
        >
          <option value="width">🔒 Bredde, finn minste høyde</option>
          <option value="height">🔒 Høyde, finn minste bredde</option>
          <option value="widthFirst">Bredde først: øk bredden til maks, så høyden</option>
          <option value="heightFirst">Høyde først: øk høyden til maks, så bredden</option>
        </select>
        {s.lock !== 'height' && (
          <label className="check">
            <input
              type="checkbox"
              checked={s.extendedHeights}
              onChange={(e) => set({ extendedHeights: e.target.checked })}
            />
            Ta med høyder utenfor standardlista
          </label>
        )}
      </div>
      {grows && (
        <label className="check">
          <input
            type="checkbox"
            checked={s.notSmaller}
            onChange={(e) => set({ notSmaller: e.target.checked })}
          />
          Ikke mindre enn dagens mål (bare øke bredde og høyde)
        </label>
      )}
      <div className="row">
        <label className="field">
          <span className="field-label">Maks antall deler</span>
          <select
            value={s.maxMembers}
            onChange={(e) => set({ maxMembers: Number(e.target.value) })}
          >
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
          value={s.maxWidth}
          onChange={(maxWidth) => set({ maxWidth })}
        />
        <NumberField
          label="Maks høyde"
          unit="mm"
          optional
          placeholder="ingen"
          value={s.maxHeight}
          onChange={(maxHeight) => set({ maxHeight })}
        />
      </div>
      <div className="groups" role="group" aria-label="Kontroller som skal holde">
        <span className="field-label">Kontroller som skal holde:</span>
        {ALL_GROUPS.map((g) => (
          <label key={g} className="chip">
            <input
              type="checkbox"
              checked={s.groups.includes(g)}
              onChange={(e) =>
                set({
                  groups: e.target.checked
                    ? ALL_GROUPS.filter((x) => x === g || s.groups.includes(x))
                    : s.groups.filter((x) => x !== g),
                })
              }
            />
            {CHECK_GROUPS[g].label}
          </label>
        ))}
      </div>
      {!s.groups.includes('bearing') && s.groups.length > 0 && (
        <p className="hint">
          Opplegg er ikke med: forslaget viser nødvendig opplegglengde i stedet.
        </p>
      )}
    </>
  );
}
