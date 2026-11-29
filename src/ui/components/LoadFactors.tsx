import { useState } from 'react';
import { naData } from '../../core/materials';
import type { ConsequenceClass } from '../../core/model';
import type { NAFile } from '../../core/materials/schema';
import {
  psiSymbol,
  type NAOverrides,
  type PsiKey,
  type VariableCategory,
} from '../../core/overrides';
import { formatNumber } from '../../core/units';
import { categoryLabel, durationText } from '../labels';
import { NumberField } from './NumberField';

type Props = {
  overrides?: NAOverrides;
  onChange: (ov: NAOverrides | undefined) => void;
  /** ψ-verdier som gjelder uten disse overstyringene (standard, eller prosjektets for en bjelke). */
  base?: NAFile['psi'];
  /** Kategorier som brukes (vises alltid). */
  used: VariableCategory[];
  consequenceClass?: ConsequenceClass;
  title?: string;
  intro?: string;
};

const KEYS: PsiKey[] = ['psi0', 'psi1', 'psi2'];
const ALL = Object.keys(naData.psi) as VariableCategory[];

/** ψ-faktorer (NS-EN 1990 NA tabell NA.A1.1) med overstyring, og partialfaktorer til informasjon. */
export function LoadFactors({
  overrides,
  onChange,
  base = naData.psi,
  used,
  consequenceClass = 'CC2',
  title = 'Lastfaktorer',
  intro = 'ψ-faktorer etter NS-EN 1990 NA tabell NA.A1.1. Endre en verdi for å overstyre den.',
}: Props) {
  const [showAll, setShowAll] = useState(false);
  const cats = showAll ? ALL : ALL.filter((c) => used.includes(c));
  const ov = overrides ?? {};
  const std = (c: VariableCategory, k: PsiKey) => base[c][k];
  const value = (c: VariableCategory, k: PsiKey) => ov.psi?.[c]?.[k] ?? std(c, k);
  const isOverridden = (c: VariableCategory, k: PsiKey) => {
    const v = ov.psi?.[c]?.[k];
    return v !== undefined && v !== std(c, k);
  };
  const anyOverride = ALL.some((c) => KEYS.some((k) => isOverridden(c, k)));

  const setPsi = (c: VariableCategory, k: PsiKey, v: number | undefined) => {
    const cat = { ...(ov.psi?.[c] ?? {}) };
    if (v === undefined || v === std(c, k)) delete cat[k];
    else cat[k] = v;
    const psi = { ...(ov.psi ?? {}), [c]: cat };
    if (Object.keys(cat).length === 0) delete psi[c];
    const next = { ...ov, psi };
    onChange(Object.keys(psi).length || next.reason ? next : undefined);
  };
  const resetAll = () => onChange(undefined);

  const pf = naData.partialFactors;
  const KFI = naData.KFI[consequenceClass];

  return (
    <section className="card">
      <h3>{title}</h3>
      <p className="hint">{intro}</p>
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
                        placeholder={formatNumber(std(c, k))}
                        onChange={(v) => setPsi(c, k, v)}
                      />
                      {isOverridden(c, k) && (
                        <button
                          type="button"
                          className="reset"
                          title="Tilbake til verdien som gjelder uten overstyring"
                          onClick={() => setPsi(c, k, undefined)}
                        >
                          ↺ {formatNumber(std(c, k))}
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
              onChange={(e) => onChange({ ...ov, reason: e.target.value || undefined })}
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
