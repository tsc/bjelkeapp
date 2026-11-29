import { useMemo, useState } from 'react';
import { listMaterials, materialsData, naData, type MaterialType } from '../../core/materials';

const fmt = (v: number, d = 1) => v.toLocaleString('nb-NO', { maximumFractionDigits: d });
const typeLabel: Record<MaterialType, string> = { solid: 'Heltre', glulam: 'Limtre', lvl: 'LVL' };

export function MaterialsPage() {
  const [type, setType] = useState<MaterialType>('glulam');
  const [query, setQuery] = useState('');
  const rows = useMemo(
    () =>
      listMaterials(type).filter((m) => m.id.toLowerCase().includes(query.trim().toLowerCase())),
    [type, query],
  );

  return (
    <section>
      <h2>Materialer</h2>
      <div className="controls">
        {(['solid', 'glulam'] as const).map((t) => (
          <button key={t} className={t === type ? 'active' : ''} onClick={() => setType(t)}>
            {typeLabel[t]}
          </button>
        ))}
        <input
          type="search"
          placeholder="Søk, f.eks. GL30c"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Klasse</th>
              <th>
                f<sub>m,k</sub>
              </th>
              <th>
                f<sub>c,0,k</sub>
              </th>
              <th>
                f<sub>c,90,k</sub>
              </th>
              <th>
                f<sub>v,k</sub>
              </th>
              <th>
                E<sub>0,mean</sub>
              </th>
              <th>
                E<sub>0,05</sub>
              </th>
              <th>
                G<sub>mean</sub>
              </th>
              <th>
                ρ<sub>k</sub>
              </th>
              <th>
                ρ<sub>mean</sub>
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((m) => (
              <tr key={m.id}>
                <th>{m.id}</th>
                <td>{fmt(m.fm_k)}</td>
                <td>{fmt(m.fc0_k)}</td>
                <td>{fmt(m.fc90_k)}</td>
                <td>{fmt(m.fv_k)}</td>
                <td>{fmt(m.E0_mean, 0)}</td>
                <td>{fmt(m.E0_05, 0)}</td>
                <td>{fmt(m.G_mean, 0)}</td>
                <td>{fmt(m.rho_k, 0)}</td>
                <td>{fmt(m.rho_mean, 0)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="note">
        Spenninger og E/G i MPa, densitet i kg/m³. γ<sub>M</sub> = {fmt(naData.gammaM[type], 2)}.
      </p>
      <p className="warn">
        ⚠ Verdiene er ikke verifisert ennå (TODO verifiser mot EN 338, EN 14080 og NA). Datafil v
        {materialsData.version}.
      </p>
    </section>
  );
}
