import { useMemo, useState } from 'react';
import type { BeamAnalysis } from '../../core/beam';
import type { CheckResult } from '../../core/model';
import { formatNumber } from '../../core/units';
import { durationText, utilClass } from '../labels';
import { loadDuration, patternLabel } from '../../core/loads';
import { Diagram } from './Diagram';
import { LoadDiagram } from './LoadDiagram';
import { Tex } from './Tex';

const typeLabel: Record<string, string> = {
  ULS: 'Bruddgrense (ULS)',
  'SLS-char': 'Bruksgrense – karakteristisk',
  'SLS-freq': 'Bruksgrense – ofte forekommende',
  'SLS-qp': 'Bruksgrense – tilnærmet permanent',
  'SLS-fin': 'Bruksgrense – sluttnedbøyning (w_fin)',
};

export function Results({ a }: { a: BeamAnalysis }) {
  const bending = a.checks.find((c) => c.id === 'bending');
  const defaultCombo = a.combos.findIndex((c) => c.combo.label === bending?.governingCombo);
  const [comboIdx, setComboIdx] = useState(Math.max(0, defaultCombo));
  const combo = a.combos[Math.min(comboIdx, a.combos.length - 1)];
  const groups = useMemo(() => {
    const g: Record<string, number[]> = {};
    a.combos.forEach((c, i) => (g[c.combo.type] ??= []).push(i));
    return g;
  }, [a.combos]);
  const [factored, setFactored] = useState(false);
  const maxEta = Math.max(...a.checks.map((c) => c.utilization));

  return (
    <div className="results">
      <section className="card">
        <h3>
          Utnyttelse{' '}
          <span className={`badge ${utilClass(maxEta)}`}>maks {formatNumber(maxEta, 2)}</span>
        </h3>
        <ul className="summary">
          {a.checks.map((c) => (
            <li key={c.id}>
              <a href={`#check-${c.id}`}>{c.title}</a>
              <span className="bar">
                <span
                  className={utilClass(c.utilization)}
                  style={{ width: `${Math.min(c.utilization, 1.2) * (100 / 1.2)}%` }}
                />
              </span>
              <span className={`eta ${c.steps.length ? utilClass(c.utilization) : 'muted'}`}>
                {c.steps.length ? formatNumber(c.utilization, 2) : 'av'}
              </span>
            </li>
          ))}
        </ul>
        <p className="hint">
          {a.material.id} {a.section.b}×{a.section.h} · klimaklasse {a.serviceClass} · γM ={' '}
          {formatNumber(a.gammaM)} · egenvekt {formatNumber(a.selfWeightQ, 3)} kN/m
        </p>
        {a.warnings.map((w) => (
          <p key={w} className="warn">
            ⚠ {w}
          </p>
        ))}
      </section>

      <section className="card">
        <h3>Diagrammer</h3>
        <label className="field">
          <span className="field-label">Kombinasjon</span>
          <select value={comboIdx} onChange={(e) => setComboIdx(Number(e.target.value))}>
            {Object.entries(groups).map(([type, idx]) => (
              <optgroup key={type} label={typeLabel[type]}>
                {idx.map((i) => (
                  <option key={i} value={i}>
                    {a.combos[i].combo.label}
                    {a.combos[i].combo.kmod
                      ? ` (kmod ${formatNumber(a.combos[i].combo.kmod!)})`
                      : ''}
                  </option>
                ))}
              </optgroup>
            ))}
          </select>
        </label>
        <ComboFactors a={a} c={combo} />
        <label className="check">
          <input
            type="checkbox"
            checked={factored}
            onChange={(e) => setFactored(e.target.checked)}
          />
          Vis lastene med faktorer for valgt kombinasjon
        </label>
        <LoadDiagram a={a} combo={factored ? combo : undefined} />
        <Diagram
          title="Moment M"
          unit="kNm"
          positiveDown
          x={a.solver.x}
          values={Array.from(combo.r.M, (v) => v / 1e6)}
          supports={a.supportsX}
        />
        <Diagram
          title="Skjærkraft V"
          unit="kN"
          x={a.solver.x.flatMap((x) => [x, x])}
          values={Array.from(combo.r.VL).flatMap((vl, i) => [vl / 1000, combo.r.VR[i] / 1000])}
          supports={a.supportsX}
        />
        <Diagram
          title="Nedbøyning w"
          unit="mm"
          positiveDown
          x={a.solver.x}
          values={Array.from(combo.r.v)}
          supports={a.supportsX}
        />
      </section>

      <Reactions a={a} />

      {a.checks.map((c) => (
        <CheckDetails key={c.id} c={c} />
      ))}
    </div>
  );
}

function Reactions({ a }: { a: BeamAnalysis }) {
  const n = a.supportsX.length;
  const kn = (v: number) => formatNumber(v / 1000, 2);
  const range = (type: string) => {
    const list = a.combos.filter((c) => c.combo.type === type);
    return Array.from({ length: n }, (_, i) => {
      const vals = list.map((c) => c.r.R[i]);
      return { max: Math.max(...vals), min: Math.min(...vals) };
    });
  };
  const uls = range('ULS');
  const sls = range('SLS-char');
  const csv = () => {
    const head = ['Kombinasjon/lasttilfelle', ...a.supportsX.map((_, i) => `R${i + 1} [kN]`)];
    const rows = [
      ...a.loadCases.map((lc) => [
        `${lc.name ?? lc.id} (${lc.category}, kar.)`,
        ...a.caseResponses[lc.id].all.R.map((r) => (r / 1000).toFixed(3)),
      ]),
      ...a.combos.map((c) => [c.combo.label, ...c.r.R.map((r) => (r / 1000).toFixed(3))]),
    ];
    return [head, ...rows].map((r) => r.map((x) => `"${x}"`).join(';')).join('\n');
  };
  const [copied, setCopied] = useState(false);
  return (
    <section className="card">
      <h3>Reaksjoner</h3>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Lasttilfelle / kombinasjon</th>
              {a.supportsX.map((x, i) => (
                <th key={i}>
                  R{i + 1} (x = {formatNumber(x / 1000)} m)
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {a.loadCases.map((lc) => (
              <tr key={lc.id}>
                <th>
                  {lc.name ?? lc.id} <span className="muted">{lc.category}, kar.</span>
                </th>
                {a.caseResponses[lc.id].all.R.map((r, i) => (
                  <td key={i}>{kn(r)}</td>
                ))}
              </tr>
            ))}
            <tr className="strong">
              <th>ULS maks / min</th>
              {uls.map((r, i) => (
                <td key={i}>
                  {kn(r.max)} / {kn(r.min)}
                </td>
              ))}
            </tr>
            <tr className="strong">
              <th>SLS kar. maks / min</th>
              {sls.map((r, i) => (
                <td key={i}>
                  {kn(r.max)} / {kn(r.min)}
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="hint">
        Verdier i kN, positiv oppover. Variable laster er mønstret for 2 spenn.
      </p>
      <details>
        <summary>Alle kombinasjoner ({a.combos.length})</summary>
        <div className="table-wrap">
          <table>
            <tbody>
              {a.combos.map((c) => (
                <tr key={c.combo.id}>
                  <th className="wrap">{c.combo.label}</th>
                  {c.r.R.map((r, i) => (
                    <td key={i}>{kn(r)}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
      <button
        type="button"
        onClick={() => {
          navigator.clipboard?.writeText(csv()).then(
            () => setCopied(true),
            () => setCopied(false),
          );
        }}
      >
        {copied ? 'Kopiert ✓' : 'Kopier som CSV'}
      </button>
    </section>
  );
}

function CheckDetails({ c }: { c: CheckResult }) {
  return (
    <details className="card check-card" id={`check-${c.id}`}>
      <summary>
        <span>{c.title}</span>
        <span className={`eta ${c.steps.length ? utilClass(c.utilization) : 'muted'}`}>
          {c.steps.length ? `η = ${formatNumber(c.utilization, 3)}` : 'av'}
        </span>
      </summary>
      {c.governingCombo && <p className="hint">Styrende: {c.governingCombo}</p>}
      <ol className="steps">
        {c.steps.map((s) => (
          <li
            key={s.id}
            className={s.utilization !== undefined ? `step-eta ${utilClass(s.utilization)}` : ''}
          >
            <div className="step-head">
              <strong>{s.title}</strong>
              <span className="clause">{s.clause}</span>
            </div>
            <div className="formula">
              <Tex>{s.formula}</Tex>
            </div>
            <div className="formula">
              <Tex>{s.substituted}</Tex>
            </div>
            {s.note && <p className="hint">{s.note}</p>}
            {s.overridden && <p className="hint">Overstyrt verdi</p>}
          </li>
        ))}
      </ol>
      {c.notes?.map((n) => (
        <p key={n} className="hint">
          {n}
        </p>
      ))}
    </details>
  );
}

function ComboFactors({ a, c }: { a: BeamAnalysis; c: BeamAnalysis['combos'][number] }) {
  const cases = new Map(a.loadCases.map((lc) => [lc.id, lc]));
  const pattern = c.combo.pattern !== 'all' ? patternLabel[c.combo.pattern] : '';
  return (
    <details className="combo-factors" open>
      <summary>Faktorer i kombinasjonen</summary>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Lasttilfelle</th>
              <th>Faktor</th>
              <th>Sammensatt av</th>
              <th>Varighet</th>
            </tr>
          </thead>
          <tbody>
            {c.combo.terms.map((t) => {
              const lc = cases.get(t.caseId);
              return (
                <tr key={t.caseId}>
                  <th>
                    {lc?.name ?? t.caseId} <span className="muted">{lc?.category}</span>
                  </th>
                  <td>{formatNumber(t.factor, 3)}</td>
                  <td className="formula-text">{t.formula}</td>
                  <td>{lc ? durationText[loadDuration(lc, a.na)] : ''}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <p className="hint">
        {c.combo.kmod !== undefined &&
          `kmod = ${formatNumber(c.combo.kmod)} (kortest lastvarighet: ${durationText[c.combo.duration].toLowerCase()}, klimaklasse ${a.serviceClass}). `}
        {pattern && `Variable laster: ${pattern.toLowerCase()}. `}
        {c.combo.leading && `Dominerende: ${cases.get(c.combo.leading)?.name ?? c.combo.leading}.`}
      </p>
    </details>
  );
}
