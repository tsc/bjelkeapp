import { useState } from 'react';
import { naData } from '../../core/materials';
import type { Beam, ConsequenceClass } from '../../core/model';
import { psiSymbol, type PsiKey, type VariableCategory } from '../../core/overrides';
import { formatNumber } from '../../core/units';
import { categoryLabel, durationText } from '../labels';
import { NumberField } from './NumberField';

type Props = {
  beam: Beam;
  onChange: (b: Beam) => void;
  consequenceClass?: ConsequenceClass;
};

const KEYS: PsiKey[] = ['psi0', 'psi1', 'psi2'];
const ALL = Object.keys(naData.psi) as VariableCategory[];

/** ψ-faktorer (NS-EN 1990 NA tabell NA.A1.1) med overstyring, og partialfaktorer til informasjon. */
export function LoadFactors({ beam, onChange, consequenceClass = 'CC2' }: Props) {
  const used = new Set(
    beam.loads.map((l) => l.category).filter((c) => c !== 'G') as VariableCategory[],
  );
  const [showAll, setShowAll] = useState(false);
  const cats = showAll ? ALL : ALL.filter((c) => used.has(c));
  const ov = beam.overrides ?? {};
  const value = (c: VariableCategory, k: PsiKey) => ov.psi?.[c]?.[k] ?? naData.psi[c][k];
  const isOverridden = (c: VariableCategory, k: PsiKey) => {
    const v = ov.psi?.[c]?.[k];
    return v !== undefined && v !== naData.psi[c][k];
  };
  const anyOverride = ALL.some((c) => KEYS.some((k) => isOverridden(c, k)));

  const setPsi = (c: VariableCategory, k: PsiKey, v: number | undefined) => {
    const cat = { ...(ov.psi?.[c] ?? {}) };
    if (v === undefined || v === naData.psi[c][k]) delete cat[k];
    else cat[k] = v;
    const psi = { ...(ov.psi ?? {}), [c]: cat };
    if (Object.keys(cat).length === 0) delete psi[c];
    onChange({ ...beam, overrides: { ...ov, psi } });
  };
  const resetAll = () => onChange({ ...beam, overrides: undefined });

  const pf = naData.partialFactors;
  const KFI = naData.KFI[consequenceClass];

  return (
    <section className="card">
      <h3>Lastfaktorer</h3>
      <p className="hint">
        ψ-faktorer etter NS-EN 1990 NA tabell NA.A1.1. Endre en verdi for å overstyre den.
      </p>
      {cats.length === 0 ? (
        <p className="hint">
          Ingen variable laster. Legg til et lasttilfelle eller vis alle kategorier.
        </p>
      ) : (
        <div className="table-wrap">
          <table className="psi-table">
            <thead>
              <tr>
                <th>Kategori</th>
                {KEYS.map((k) => (
                  <th key={k}>{psiSymbol[k]}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {cats.map((c) => (
                <tr key={c}>
                  <th>
                    {categoryLabel[c]}
                    <span className="muted">
                      {' '}
                      · {durationText[naData.loadDuration[c]].toLowerCase()}
                    </span>
                  </th>
                  {KEYS.map((k) => (
                    <td key={k} className={isOverridden(c, k) ? 'overridden' : ''}>
                      <NumberField
                        className="cell"
                        value={value(c, k)}
                        optional
                        placeholder={formatNumber(naData.psi[c][k])}
                        onChange={(v) => setPsi(c, k, v)}
                      />
                      {isOverridden(c, k) && (
                        <button
                          type="button"
                          className="reset"
                          title="Tilbake til standard"
                          onClick={() => setPsi(c, k, undefined)}
                        >
                          ↺ {formatNumber(naData.psi[c][k])}
                        </button>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <label className="check">
        <input type="checkbox" checked={showAll} onChange={(e) => setShowAll(e.target.checked)} />
        Vis alle kategorier
      </label>
      {anyOverride && (
        <>
          <label className="field">
            <span className="field-label">Begrunnelse for overstyring (vises i rapporten)</span>
            <textarea
              rows={2}
              value={ov.reason ?? ''}
              placeholder="Påkrevd, f.eks. krav fra byggherre"
              onChange={(e) =>
                onChange({ ...beam, overrides: { ...ov, reason: e.target.value || undefined } })
              }
            />
          </label>
          {!ov.reason?.trim() && <p className="warn">⚠ Overstyring krever begrunnelse.</p>}
          <button type="button" className="link" onClick={resetAll}>
            Tilbakestill alle ψ-faktorer
          </button>
        </>
      )}
      <details className="pf">
        <summary>Partialfaktorer (NS-EN 1990 NA tabell NA.A1.2(B))</summary>
        <ul>
          <li>
            6.10a: γG = {formatNumber(pf.eq610a.gammaG)}, γQ = {formatNumber(pf.eq610a.gammaQ)} · ψ0
          </li>
          <li>
            6.10b: ξ·γG = {formatNumber(pf.eq610b.xiGammaG)}, γQ = {formatNumber(pf.eq610b.gammaQ)}{' '}
            (dominerende)
          </li>
          <li>Gunstig egenlast: γG,inf = {formatNumber(pf.gammaGfav)}</li>
          <li>
            KFI ({consequenceClass}) = {formatNumber(KFI)}
          </li>
        </ul>
      </details>
    </section>
  );
}
