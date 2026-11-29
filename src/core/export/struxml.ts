// Eksport til FEM-Design struxml (PLAN.md fase 4). Ren TypeScript uten React.
// Struktur etter StruSoft sitt åpne FEM-Design API (github.com/strusoft/femdesign-api).
// Enheter i filen: m, kN, kN/m, MPa, t/m³. Internt: N, mm, MPa, kg.
import femdesignJson from '../../data/femdesign.json';
import { allLoadCases, loadDuration, spanLengths, supportPositions, toLoadSet } from '../loads';
import { getMaterial, kdef as kdefLookup, naData } from '../materials';
import type { Material } from '../materials/schema';
import type { Beam, LoadCase, ProjectSettings } from '../model';

export const femdesign = femdesignJson;

export type StruxmlOptions = {
  /** Avstand mellom bjelkene side om side (mm). Standard fra femdesign.json. */
  spacing?: number;
  /** Ta med laster fra koblinger (reaksjoner fra bjelker som ligger på). Standard på. */
  includeLinkLoads?: boolean;
  /** Navn på prosjektet (kommentar i filen). */
  projectName?: string;
  appVersion?: string;
  /** For tester: fast tid og GUID-er. */
  now?: Date;
  guid?: () => string;
};

/** Én bjelke slik den eksporteres: original (navn, geometri) og beregnet (laster fra koblinger). */
export type ExportBeam = { beam: Beam; effective?: Beam };

export type StruxmlResult = {
  xml: string;
  /** Plassering per bjelke (m), for oversikt og test. */
  placed: { name: string; y: number; length: number }[];
  /** Lasttilfeller i filen med sum av laster (kN), for kontroll. */
  loadCases: { name: string; type: string; total: number }[];
  warnings: string[];
};

const esc = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Tall med punktum, uten unødvendige desimaler. */
export const fmt = (v: number, d = 6): string => {
  const r = Number(v.toFixed(d));
  return Object.is(r, -0) ? '0' : String(r);
};

const randomGuid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === 'x' ? r : (r & 0x3) | 0x8).toString(16);
      });

/** Navn i FEM-Design: «identifier.instance». Låst med @, så FEM-Design ikke nummererer om. */
export function fdName(name: string, instance = 1): string {
  const id = (name.replace(/[^ -#%'-;=?A-�]/g, '_').trim() || 'B').slice(0, 50);
  return `@${id}.${instance}`;
}

/** Sortering som «E1-B2» før «E1-B10». */
const byName = (a: ExportBeam, b: ExportBeam) =>
  a.beam.name.localeCompare(b.beam.name, 'nb', { numeric: true });

/** Bygg struxml for bjelkene side om side langs X, med avstand i Y. */
export function buildStruxml(
  beams: ExportBeam[],
  settings: ProjectSettings,
  opts: StruxmlOptions = {},
): StruxmlResult {
  const fd = femdesign;
  const guid = opts.guid ?? randomGuid;
  const now = (opts.now ?? new Date()).toISOString().replace(/\.\d+Z$/, '');
  const spacing = (opts.spacing ?? fd.layout.spacing) / 1000;
  const includeLinks = opts.includeLinkLoads !== false;
  const warnings: string[] = [];
  const meta = (g: string) => `guid="${g}" last_change="${now}" action="added"`;

  const list = [...beams].sort(byName);
  const usedNames = new Map<string, number>();
  const unique = (n: string) => {
    const k = (usedNames.get(n) ?? 0) + 1;
    usedNames.set(n, k);
    return k;
  };

  // Materialer og tverrsnitt deles mellom bjelkene.
  const materials = new Map<string, { guid: string; m: Material; serviceClass: number }>();
  const sections = new Map<string, { guid: string; complex: string; b: number; h: number }>();
  // Lasttilfeller deles: samme kategori, navn og varighet er samme tilfelle.
  const cases = new Map<
    string,
    { guid: string; name: string; type: string; duration: string; total: number }
  >();
  const deadLoad = {
    guid: guid(),
    name: 'Egenvekt',
    type: 'dead_load',
    duration: 'permanent',
    total: 0,
  };

  const bars: string[] = [];
  const supports: string[] = [];
  const pointLoads: string[] = [];
  const lineLoads: string[] = [];
  const placed: StruxmlResult['placed'] = [];

  list.forEach(({ beam, effective }, i) => {
    const y = i * spacing;
    const m = getMaterial(beam.material);
    const sc = beam.serviceClass ?? settings.serviceClass;
    const matKey = `${m.id}|${sc}`;
    if (!materials.has(matKey)) materials.set(matKey, { guid: guid(), m, serviceClass: sc });
    const mat = materials.get(matKey)!;
    const { b, h } = beam.section;
    const secKey = `${b}x${h}`;
    if (!sections.has(secKey)) sections.set(secKey, { guid: guid(), complex: guid(), b, h });
    const sec = sections.get(secKey)!;

    const total = spanLengths(beam.system).reduce((s, L) => s + L, 0) / 1000;
    const xs = supportPositions(beam.system).map((x) => x / 1000);
    const name = beam.name || 'B';
    const n = unique(name);
    placed.push({ name, y, length: total });

    const barGuid = guid();
    bars.push(
      [
        `<bar ${meta(barGuid)} name="${esc(fdName(name, n))}" type="beam">`,
        `<bar_part ${meta(guid())} name="${esc(fdName(name, n).slice(1))}.1" complex_material="${mat.guid}" complex_section="${sec.complex}" ecc_calc="true">`,
        `<curve type="line"><point x="0" y="${fmt(y)}" z="0"></point><point x="${fmt(total)}" y="${fmt(y)}" z="0"></point></curve>`,
        `<local-y x="0" y="1" z="0"></local-y>`,
        `<connectivity m_x="true" m_y="true" m_z="true" r_x="true" r_y="true" r_z="true"></connectivity>`,
        `<connectivity m_x="true" m_y="true" m_z="true" r_x="true" r_y="true" r_z="true"></connectivity>`,
        `<eccentricity use_default_physical_alignment="false"><analytical x="0" y="0" z="0"></analytical><analytical x="0" y="0" z="0"></analytical><physical x="0" y="0" z="0"></physical><physical x="0" y="0" z="0"></physical></eccentricity>`,
        `<end></end>`,
        `</bar_part>`,
        `<end></end>`,
        `</bar>`,
      ].join(''),
    );

    // Opplegg: første fast, de andre glidelager i x. Vridning holdes ved alle.
    const R = fmt(fd.support.rigid, 0);
    xs.forEach((x, k) => {
      const mx = k === 0 ? R : '0';
      supports.push(
        `<point_support ${meta(guid())} name="${esc(fdName(`${name}-S${k + 1}`))}">` +
          `<group><local_x x="1" y="0" z="0"></local_x><local_y x="0" y="1" z="0"></local_y>` +
          `<rigidity><motions x_neg="${mx}" x_pos="${mx}" y_neg="${R}" y_pos="${R}" z_neg="${R}" z_pos="${R}"></motions>` +
          `<rotations x_neg="${R}" x_pos="${R}" y_neg="0" y_pos="0" z_neg="0" z_pos="0"></rotations></rigidity></group>` +
          `<position x="${fmt(x)}" y="${fmt(y)}" z="0"></position></point_support>`,
      );
    });

    // Laster: egne lasttilfeller (+ fra koblinger), uten egenvekt (FEM-Design regner den selv).
    const src = includeLinks ? (effective ?? beam) : { ...beam, linked: undefined };
    if (beam.selfWeight === false)
      warnings.push(
        `${name}: egenvekt er slått av i appen, men FEM-Design tar den med i «Egenvekt».`,
      );
    for (const lc of allLoadCases(src, 0)) {
      const c = loadCase(lc);
      const set = toLoadSet(lc, beam.system);
      for (const l of set.lines) {
        const x1 = l.x1 / 1000;
        const x2 = l.x2 / 1000;
        c.total += l.q * (x2 - x1);
        lineLoads.push(
          `<line_load ${meta(guid())} load_case="${c.guid}" load_type="force" load_dir="constant" load_projection="false">` +
            `<edge type="line"><point x="${fmt(x1)}" y="${fmt(y)}" z="0"></point><point x="${fmt(x2)}" y="${fmt(y)}" z="0"></point><normal x="0" y="0" z="1"></normal></edge>` +
            `<direction x="0" y="0" z="-1"></direction><normal x="0" y="0" z="1"></normal>` +
            `<load x="${fmt(x1)}" y="${fmt(y)}" z="0" val="${fmt(l.q)}"></load><load x="${fmt(x2)}" y="${fmt(y)}" z="0" val="${fmt(l.q)}"></load>` +
            `</line_load>`,
        );
      }
      for (const p of set.points) {
        const x = p.x / 1000;
        const P = p.P / 1000;
        c.total += P;
        pointLoads.push(
          `<point_load ${meta(guid())} load_case="${c.guid}" load_type="force">` +
            `<direction x="0" y="0" z="-1"></direction>` +
            `<load x="${fmt(x)}" y="${fmt(y)}" z="0" val="${fmt(P)}"></load></point_load>`,
        );
      }
    }
  });

  function loadCase(lc: LoadCase) {
    const d = loadDuration(lc, naData);
    const label = lc.name?.trim() ? `${lc.category} ${lc.name.trim()}` : lc.category;
    const key = `${lc.category}|${d}|${label.toLowerCase()}`;
    if (!cases.has(key))
      cases.set(key, {
        guid: guid(),
        name: label,
        type: 'static',
        duration: fd.durationClass[d],
        total: 0,
      });
    return cases.get(key)!;
  }

  const timberXml = ({
    guid: g,
    m,
    serviceClass,
  }: {
    guid: string;
    m: Material;
    serviceClass: number;
  }) => {
    const t = fd.timber;
    const E = fmt(m.E0_mean);
    const G = fmt(m.G_mean);
    const kd = kdefLookup(m.type, serviceClass as 1 | 2 | 3);
    const gm = naData.gammaM[m.type];
    return (
      `<material ${meta(g)} standard="${fd.standard}" country="${fd.country}" name="${esc(m.id)}">` +
      `<timber mass="${fmt(m.rho_mean / 1000)}" E_0="${E}" E_1="${E}" E_2="${E}" nu_0="0" nu_1="0" nu_2="0" alfa_0="0.000005" alfa_1="0.000005" alfa_2="0.000005" G_0="${G}" G_1="${G}" G_2="${G}"` +
      ` type="${t.typeCode[m.type]}" quality="${t.quality}"` +
      ` Fmk0="${fmt(m.fm_k)}" Fmk90="${fmt(m.fm_k)}" Ft0k="${fmt(m.ft0_k)}" Ft90k="${fmt(m.ft90_k)}" Fc0k="${fmt(m.fc0_k)}" Fc90k="${fmt(m.fc90_k)}" Fvk="${fmt(m.fv_k)}"` +
      ` E0mean="${E}" E90mean="${fmt(m.E90_mean)}" E0comp="${E}" E90comp="${fmt(m.E90_mean)}" Gmean="${G}" E005="${fmt(m.E0_05)}" G005="${fmt(m.G_05)}"` +
      ` Rhok="${fmt(m.rho_k)}" Rhomean="${fmt(m.rho_mean)}" gammaM_0="${fmt(gm)}" gammaM_1="1"` +
      ` ksys="${fmt(t.ksys)}" k_cr="${fmt(t.kcr)}" service_class="${serviceClass}"` +
      ` kdefU="${fmt(kd)}" kdefSq="${fmt(kd)}" kdefSf="${fmt(kd)}" kdefSc="${fmt(kd)}"></timber></material>`
    );
  };

  const sectionXml = (s: { guid: string; complex: string; b: number; h: number }) => {
    const x = s.b / 2000;
    const y = s.h / 2000;
    const pts: [number, number][] = [
      [-x, -y],
      [x, -y],
      [x, y],
      [-x, y],
    ];
    const normals: [number, number][] = [
      [0, 1],
      [-1, 0],
      [0, -1],
      [1, 0],
    ];
    const edges = pts
      .map((p, k) => {
        const q = pts[(k + 1) % 4];
        const nn = normals[k];
        return `<edge type="line"><point x="${fmt(p[0])}" y="${fmt(p[1])}" z="0"></point><point x="${fmt(q[0])}" y="${fmt(q[1])}" z="0"></point><normal x="${nn[0]}" y="${nn[1]}" z="0"></normal></edge>`;
      })
      .join('');
    const size = `${s.b}x${s.h}`;
    return (
      `<section ${meta(s.guid)} name="Timber sections, Rectangle, ${size}" type="custom" fd-mat="${fd.timber.fdMat}" fd_name_code="Timber sections" fd_name_type="Rectangle" fd_name_size="${size}">` +
      `<region_group><region><contour>${edges}</contour></region></region_group><end></end></section>`
    );
  };
  const complexXml = (s: { guid: string; complex: string }) =>
    `<complex_section ${meta(s.complex)}>` +
    [0, 1]
      .map(
        (pos) =>
          `<section pos="${pos}" guid="${s.guid}"><ecc x="0" y="0" z="0"></ecc><end></end></section>`,
      )
      .join('') +
    `</complex_section>`;

  const allCases = [deadLoad, ...cases.values()];
  const loadCaseXml = allCases.map(
    (c) =>
      `<load_case ${meta(c.guid)} name="${esc(c.name)}" type="${c.type}" duration_class="${c.duration}"></load_case>`,
  );

  const head = `<?xml version="1.0" encoding="UTF-8"?>\n<!-- ${esc(
    `${fd.sourceSoftware} ${opts.appVersion ?? ''}`.trim(),
  )}${opts.projectName ? ` · ${esc(opts.projectName)}` : ''} · ${list.length} bjelker side om side · TODO verifiser mot FEM-Design 25 -->\n`;
  const xml =
    head +
    `<database struxml_version="${fd.struxmlVersion}" source_software="${esc(`${fd.sourceSoftware} ${opts.appVersion ?? ''}`.trim())}" start_time="1970-01-01T00:00:00.000" end_time="${now}.000" guid="${guid()}" convertid="00000000-0000-0000-0000-000000000000" standard="${fd.standard}" country="${fd.country}" xmlns="urn:strusoft">\n` +
    `<entities>\n${bars.join('\n')}\n<loads>\n${[...pointLoads, ...lineLoads, ...loadCaseXml].join('\n')}\n</loads>\n<supports>\n${supports.join('\n')}\n</supports>\n</entities>\n` +
    `<sections>\n${[...sections.values()].map(sectionXml).join('\n')}\n${[...sections.values()].map(complexXml).join('\n')}\n</sections>\n` +
    `<materials>\n${[...materials.values()].map(timberXml).join('\n')}\n</materials>\n` +
    `<end></end>\n</database>\n`;

  return {
    xml,
    placed,
    loadCases: allCases.map((c) => ({ name: c.name, type: c.type, total: c.total })),
    warnings,
  };
}
