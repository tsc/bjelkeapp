import { dimensionsData, findMaterial, listMaterials, naData } from '../../core/materials';
import type { Beam, Load, LoadCase, LoadCategory, ServiceClass } from '../../core/model';
import { kN, kNm2, m } from '../../core/units';
import { categoryLabel, durationText } from '../labels';
import { NumberField } from './NumberField';
import { DEFAULT_SUPPORT_LENGTH } from '../../core/beam';
import {
  catalogHeights,
  catalogWidths,
  findCatalogSection,
  glulamCatalog,
  membersLabel,
} from '../../core/sections/catalog';

type Props = {
  beam: Beam;
  onChange: (b: Beam) => void;
  onFindHeight: () => void;
  findHeightResult?: string;
};

const categories = Object.keys(categoryLabel) as LoadCategory[];
const newId = () => Math.random().toString(36).slice(2, 9);
const mm = { toDisplay: m.fromMm, fromDisplay: m.toMm };

export function BeamForm({ beam, onChange, onFindHeight, findHeightResult }: Props) {
  const set = (patch: Partial<Beam>) => onChange({ ...beam, ...patch });
  const setSection = (b: number, h: number) => {
    // Behold sammensetningen hvis den fortsatt gir samme bredde, ellers velg fra katalogen.
    const keep = beam.section.members && beam.section.members.reduce((x, y) => x + y, 0) === b;
    const members = keep ? beam.section.members : findCatalogSection(b, h)?.members;
    set({ section: { b, h, members: members && members.length > 1 ? members : undefined } });
  };
  const material = findMaterial(beam.material);
  const isGlulam = material?.type === 'glulam';
  const nSupports = beam.system.kind === 'simple' ? 2 : 3;
  const supports = Array.from(
    { length: nSupports },
    (_, i) => beam.supports?.[i] ?? { length: DEFAULT_SUPPORT_LENGTH },
  );

  const setCase = (i: number, lc: LoadCase) =>
    set({ loads: beam.loads.map((c, k) => (k === i ? lc : c)) });
  const setLoad = (ci: number, li: number, l: Load) =>
    setCase(ci, {
      ...beam.loads[ci],
      loads: beam.loads[ci].loads.map((x, k) => (k === li ? l : x)),
    });

  return (
    <div className="form">
      <section className="card">
        <h3>Bjelke</h3>
        <label className="field">
          <span className="field-label">Navn</span>
          <input value={beam.name} onChange={(e) => set({ name: e.target.value })} />
        </label>
        <label className="field">
          <span className="field-label">Material</span>
          <select value={beam.material} onChange={(e) => set({ material: e.target.value })}>
            <optgroup label="Limtre">
              {listMaterials('glulam').map((m) => (
                <option key={m.id}>{m.id}</option>
              ))}
            </optgroup>
            <optgroup label="Heltre">
              {listMaterials('solid').map((m) => (
                <option key={m.id}>{m.id}</option>
              ))}
            </optgroup>
          </select>
        </label>
        {isGlulam && <CatalogPicker beam={beam} onChange={onChange} />}
        <div className="row">
          <NumberField
            label="Bredde b"
            unit="mm"
            value={beam.section.b}
            list={isGlulam ? 'gl-widths' : 'solid-widths'}
            onChange={(b) => b && setSection(b, beam.section.h)}
          />
          <NumberField
            label="Høyde h"
            unit="mm"
            value={beam.section.h}
            list={isGlulam ? 'gl-heights' : 'solid-heights'}
            onChange={(h) => h && setSection(beam.section.b, h)}
          />
        </div>
        {isGlulam && (
          <CatalogInfo b={beam.section.b} h={beam.section.h} members={beam.section.members} />
        )}
        <datalist id="gl-widths">
          {catalogWidths().map(({ b, members }) => (
            <option key={b} value={b} label={membersLabel(members) || undefined} />
          ))}
        </datalist>
        <datalist id="gl-heights">
          {catalogHeights(beam.section.b).map((h) => (
            <option key={h} value={h} />
          ))}
        </datalist>
        <datalist id="solid-widths">
          {[...new Set(dimensionsData.solid.map(([b]) => b))].map((b) => (
            <option key={b} value={b} />
          ))}
        </datalist>
        <datalist id="solid-heights">
          {dimensionsData.solid
            .filter(([b]) => b === beam.section.b)
            .map(([, h]) => (
              <option key={h} value={h} />
            ))}
        </datalist>
        <div className="row">
          <button type="button" onClick={onFindHeight}>
            Finn minste høyde som går
          </button>
          {findHeightResult && <span className="hint">{findHeightResult}</span>}
        </div>
      </section>

      <section className="card">
        <h3>Statisk system</h3>
        <div className="segmented">
          <button
            type="button"
            className={beam.system.kind === 'simple' ? 'active' : ''}
            onClick={() => {
              const L =
                beam.system.kind === 'simple' ? beam.system.L : beam.system.L1 + beam.system.L2;
              set({ system: { kind: 'simple', L }, supports: supports.slice(0, 2) });
            }}
          >
            Ett spenn
          </button>
          <button
            type="button"
            className={beam.system.kind === 'twoSpan' ? 'active' : ''}
            onClick={() => {
              const L = beam.system.kind === 'simple' ? beam.system.L : beam.system.L1;
              set({
                system: { kind: 'twoSpan', L1: L, L2: L },
                supports: [
                  supports[0],
                  { length: supports[0].length },
                  supports[supports.length - 1],
                ],
              });
            }}
          >
            2 spenn kontinuerlig
          </button>
        </div>
        {beam.system.kind === 'simple' ? (
          <NumberField
            label="Spenn L"
            unit="m"
            {...mm}
            value={beam.system.L}
            onChange={(L) => L && set({ system: { kind: 'simple', L } })}
          />
        ) : (
          <div className="row">
            <NumberField
              label="Spenn L1"
              unit="m"
              {...mm}
              value={beam.system.L1}
              onChange={(L1) =>
                L1 && beam.system.kind === 'twoSpan' && set({ system: { ...beam.system, L1 } })
              }
            />
            <NumberField
              label="Spenn L2"
              unit="m"
              {...mm}
              value={beam.system.L2}
              onChange={(L2) =>
                L2 && beam.system.kind === 'twoSpan' && set({ system: { ...beam.system, L2 } })
              }
            />
          </div>
        )}
        <div className="row">
          {supports.map((s, i) => (
            <NumberField
              key={i}
              label={`Opplegg ${i + 1}, lengde`}
              unit="mm"
              value={s.length}
              onChange={(length) =>
                length &&
                set({ supports: supports.map((x, k) => (k === i ? { ...x, length } : x)) })
              }
            />
          ))}
        </div>
        <div className="row">
          <label className="field">
            <span className="field-label">Klimaklasse</span>
            <select
              value={beam.serviceClass ?? 1}
              onChange={(e) => set({ serviceClass: Number(e.target.value) as ServiceClass })}
            >
              <option value={1}>1</option>
              <option value={2}>2</option>
              <option value={3}>3</option>
            </select>
          </label>
          <label className="field">
            <span className="field-label">Lastangrep</span>
            <select
              value={beam.lateralRestraint.loadPosition}
              onChange={(e) =>
                set({
                  lateralRestraint: {
                    ...beam.lateralRestraint,
                    loadPosition: e.target.value as Beam['lateralRestraint']['loadPosition'],
                  },
                })
              }
            >
              <option value="top">Overkant</option>
              <option value="centroid">Tyngdepunkt</option>
              <option value="bottom">Underkant</option>
            </select>
          </label>
        </div>
        <label className="check">
          <input
            type="checkbox"
            checked={beam.lateralRestraint.fullyRestrained === true}
            onChange={(e) =>
              set({
                lateralRestraint: { ...beam.lateralRestraint, fullyRestrained: e.target.checked },
              })
            }
          />
          Trykkranden er kontinuerlig avstivet (ingen kipping)
        </label>
        {!beam.lateralRestraint.fullyRestrained && (
          <NumberField
            label="Kippelengde ℓef (tom = fra tabell 6.1)"
            unit="m"
            {...mm}
            optional
            placeholder="auto"
            value={beam.lateralRestraint.lef}
            onChange={(lef) => set({ lateralRestraint: { ...beam.lateralRestraint, lef } })}
          />
        )}
        <label className="check">
          <input
            type="checkbox"
            checked={beam.selfWeight !== false}
            onChange={(e) => set({ selfWeight: e.target.checked })}
          />
          Ta med egenvekt av bjelken
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={beam.checkVibration !== false}
            onChange={(e) => set({ checkVibration: e.target.checked })}
          />
          Kontroller svingninger (gulv, 7.3)
        </label>
        <label className="check">
          <input
            type="checkbox"
            checked={beam.reduceShearNearSupport === true}
            onChange={(e) => set({ reduceShearNearSupport: e.target.checked })}
          />
          Se bort fra last nær opplegg ved skjær (6.1.7(3))
        </label>
      </section>

      <section className="card">
        <h3>Laster (karakteristiske)</h3>
        {beam.loads.map((lc, ci) => (
          <div className="loadcase" key={lc.id}>
            <div className="row">
              <label className="field">
                <span className="field-label">Kategori</span>
                <select
                  value={lc.category}
                  onChange={(e) =>
                    setCase(ci, {
                      ...lc,
                      category: e.target.value as LoadCategory,
                      duration: undefined,
                    })
                  }
                >
                  {categories.map((c) => (
                    <option key={c} value={c}>
                      {categoryLabel[c]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="field">
                <span className="field-label">Navn</span>
                <input
                  value={lc.name ?? ''}
                  placeholder={lc.category}
                  onChange={(e) => setCase(ci, { ...lc, name: e.target.value || undefined })}
                />
              </label>
            </div>
            <p className="hint">
              Lastvarighet: {durationText[lc.duration ?? naData.loadDuration[lc.category]]}
            </p>
            {lc.loads.map((l, li) => (
              <LoadRow
                key={li}
                load={l}
                twoSpan={beam.system.kind === 'twoSpan'}
                onChange={(nl) => setLoad(ci, li, nl)}
                onRemove={() => setCase(ci, { ...lc, loads: lc.loads.filter((_, k) => k !== li) })}
              />
            ))}
            <div className="row">
              <select
                value=""
                onChange={(e) => {
                  const kind = e.target.value;
                  const l: Load =
                    kind === 'line'
                      ? { kind: 'line', q: 1 }
                      : kind === 'point'
                        ? { kind: 'point', P: 1000, x: 1000 }
                        : { kind: 'area', p: 0.001, tributaryWidth: 600 };
                  setCase(ci, { ...lc, loads: [...lc.loads, l] });
                }}
              >
                <option value="">+ Legg til last …</option>
                <option value="line">Linjelast (kN/m)</option>
                <option value="area">Flatelast (kN/m²)</option>
                <option value="point">Punktlast (kN)</option>
              </select>
              <button
                type="button"
                className="danger"
                onClick={() => set({ loads: beam.loads.filter((_, k) => k !== ci) })}
              >
                Slett lasttilfelle
              </button>
            </div>
          </div>
        ))}
        <button
          type="button"
          onClick={() =>
            set({
              loads: [
                ...beam.loads,
                {
                  id: newId(),
                  category: 'Q_A',
                  loads: [{ kind: 'area', p: 0.002, tributaryWidth: 600 }],
                },
              ],
            })
          }
        >
          + Nytt lasttilfelle
        </button>
      </section>
    </div>
  );
}

function LoadRow({
  load,
  twoSpan,
  onChange,
  onRemove,
}: {
  load: Load;
  twoSpan: boolean;
  onChange: (l: Load) => void;
  onRemove: () => void;
}) {
  const spanSelect =
    twoSpan && load.kind !== 'point' ? (
      <label className="field">
        <span className="field-label">Spenn</span>
        <select
          value={load.span ?? 0}
          onChange={(e) =>
            onChange({
              ...load,
              span: Number(e.target.value) ? (Number(e.target.value) as 1 | 2) : undefined,
            })
          }
        >
          <option value={0}>Begge</option>
          <option value={1}>1</option>
          <option value={2}>2</option>
        </select>
      </label>
    ) : null;
  return (
    <div className="load-row">
      {load.kind === 'line' && (
        <>
          <NumberField
            label="Linjelast q"
            unit="kN/m"
            value={load.q}
            onChange={(q) => q !== undefined && onChange({ ...load, q })}
          />
          <NumberField
            label="Fra x1"
            unit="m"
            {...mm}
            optional
            placeholder="start"
            value={load.x1}
            onChange={(x1) => onChange({ ...load, x1 })}
          />
          <NumberField
            label="Til x2"
            unit="m"
            {...mm}
            optional
            placeholder="slutt"
            value={load.x2}
            onChange={(x2) => onChange({ ...load, x2 })}
          />
        </>
      )}
      {load.kind === 'area' && (
        <>
          <NumberField
            label="Flatelast p"
            unit="kN/m²"
            toDisplay={kNm2.fromNmm2}
            fromDisplay={kNm2.toNmm2}
            value={load.p}
            onChange={(p) => p !== undefined && onChange({ ...load, p })}
          />
          <NumberField
            label="Lastbredde"
            unit="m"
            {...mm}
            value={load.tributaryWidth}
            onChange={(tributaryWidth) =>
              tributaryWidth !== undefined && onChange({ ...load, tributaryWidth })
            }
          />
        </>
      )}
      {load.kind === 'point' && (
        <>
          <NumberField
            label="Punktlast P"
            unit="kN"
            toDisplay={kN.fromN}
            fromDisplay={kN.toN}
            value={load.P}
            onChange={(P) => P !== undefined && onChange({ ...load, P })}
          />
          <NumberField
            label="Posisjon x"
            unit="m"
            {...mm}
            value={load.x}
            onChange={(x) => x !== undefined && onChange({ ...load, x })}
          />
        </>
      )}
      {spanSelect}
      <button type="button" className="icon" aria-label="Fjern last" onClick={onRemove}>
        ✕
      </button>
    </div>
  );
}

const catalogKey = (b: number, h: number, members: number[]) => `${b}x${h}:${members.join('+')}`;

function CatalogPicker({ beam, onChange }: { beam: Beam; onChange: (b: Beam) => void }) {
  const current = findCatalogSection(beam.section.b, beam.section.h, beam.section.members);
  const byWidth = new Map<string, typeof glulamCatalog>();
  for (const s of glulamCatalog) {
    const k = `${s.b} mm${s.members.length > 1 ? ` (${membersLabel(s.members)})` : ''}`;
    byWidth.set(k, [...(byWidth.get(k) ?? []), s]);
  }
  return (
    <label className="field">
      <span className="field-label">
        Standard limtre ({dimensionsData.glulam.species}, {dimensionsData.glulam.material})
      </span>
      <select
        value={current ? catalogKey(current.b, current.h, current.members) : ''}
        onChange={(e) => {
          const s = glulamCatalog.find((c) => catalogKey(c.b, c.h, c.members) === e.target.value);
          if (!s) return;
          onChange({
            ...beam,
            material: dimensionsData.glulam.material,
            section: { b: s.b, h: s.h, members: s.members.length > 1 ? s.members : undefined },
          });
        }}
      >
        <option value="">Egendefinert dimensjon</option>
        {[...byWidth].map(([label, list]) => (
          <optgroup key={label} label={label}>
            {list.map((s) => (
              <option key={catalogKey(s.b, s.h, s.members)} value={catalogKey(s.b, s.h, s.members)}>
                {s.b}×{s.h}
                {s.members.length > 1 ? ` (${membersLabel(s.members)})` : ''}
                {s.stock ? ' · lager' : ''}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
    </label>
  );
}

function CatalogInfo({ b, h, members }: { b: number; h: number; members?: number[] }) {
  const s = findCatalogSection(b, h, members);
  if (!s)
    return <p className="hint">Ikke i standardlista. Andre dimensjoner avtales med leverandør.</p>;
  const parts =
    s.members.length > 1 ? `Sammensatt ${membersLabel(s.members)} mm, regnet som limt. ` : '';
  return (
    <p className="hint">
      {parts}
      {s.stock ? 'Lagervare' : 'Ikke lagerført (ca. 1–2 uker produksjonstid)'} · NOBB{' '}
      {s.nobb.join(' + ')}
    </p>
  );
}
