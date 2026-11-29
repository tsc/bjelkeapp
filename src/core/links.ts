// Koblinger mellom bjelker (PLAN.md §3 BeamLink, fase 3):
// reaksjon fra bjelke som ligger på blir punktlast på bærebjelken, og Dunkerley for frekvens.
// Bjelkene beregnes i rekkefølge etter avhengighet (de som ligger på først). Sykler oppdages.
import { defaultSettings, type BeamAnalysis } from './beam';
import { dunkerley, beamFrequency } from './checks/vibration';
import { loadDuration, spanLengths, SELF_WEIGHT_ID } from './loads';
import type { Beam, BeamLink, LoadCase, Project, ProjectSettings } from './model';
import { summarizeBeam, type BeamSummary } from './project';

export type LinkIssue = { link: BeamLink; message: string };

export type ProjectAnalysis = {
  summaries: Map<string, BeamSummary>;
  /** Bjelkene slik de ble beregnet, med laster og frekvenser fra koblinger. */
  effective: Map<string, Beam>;
  /** Beregningsrekkefølge (bjelker som ligger på, før bærebjelkene). */
  order: string[];
  /** Bjelker som inngår i en sykel. Koblingene mellom dem er ikke brukt. */
  cycle: string[];
  /** Koblinger som ikke kan brukes, med grunn. */
  issues: LinkIssue[];
};

export type Summarize = (effective: Beam, settings: ProjectSettings, original: Beam) => BeamSummary;

const totalLength = (b: Beam) => spanLengths(b.system).reduce((s, L) => s + L, 0);
const supportCount = (b: Beam) => (b.system.kind === 'simple' ? 2 : 3);

/** Sjekk koblingene. Returnerer de gyldige og en liste med feil. */
export function validateLinks(project: Project): { links: BeamLink[]; issues: LinkIssue[] } {
  const byId = new Map(project.beams.map((b) => [b.id, b]));
  const issues: LinkIssue[] = [];
  const links: BeamLink[] = [];
  const used = new Set<string>();
  for (const link of project.links) {
    const carried = byId.get(link.carried);
    const carrier = byId.get(link.carrier);
    let message: string | undefined;
    if (!carried || !carrier) message = 'Bjelken finnes ikke lenger.';
    else if (carried.id === carrier.id) message = 'En bjelke kan ikke ligge på seg selv.';
    else if (link.supportIndex >= supportCount(carried))
      message = `${carried.name} har ikke opplegg ${link.supportIndex + 1}.`;
    else if (!(link.x >= 0 && link.x <= totalLength(carrier)))
      message = `x = ${link.x / 1000} m er utenfor ${carrier.name}.`;
    else if (used.has(`${link.carried}:${link.supportIndex}`))
      message = `Opplegg ${link.supportIndex + 1} på ${carried.name} ligger allerede på en annen bjelke.`;
    if (message) issues.push({ link, message });
    else {
      used.add(`${link.carried}:${link.supportIndex}`);
      links.push(link);
    }
  }
  return { links, issues };
}

/**
 * Topologisk rekkefølge (Kahn): en bjelke beregnes etter alle bjelker som ligger på den.
 * Bjelker som ikke kan ordnes, inngår i (eller henger etter) en sykel.
 */
export function linkOrder(ids: string[], links: BeamLink[]): { order: string[]; cycle: string[] } {
  const waiting = new Map(ids.map((id) => [id, 0]));
  const carriersOf = new Map<string, string[]>();
  for (const l of links) {
    waiting.set(l.carrier, (waiting.get(l.carrier) ?? 0) + 1);
    carriersOf.set(l.carried, [...(carriersOf.get(l.carried) ?? []), l.carrier]);
  }
  const queue = ids.filter((id) => waiting.get(id) === 0);
  const order: string[] = [];
  while (queue.length) {
    const id = queue.shift()!;
    order.push(id);
    for (const c of carriersOf.get(id) ?? []) {
      const n = waiting.get(c)! - 1;
      waiting.set(c, n);
      if (n === 0) queue.push(c);
    }
  }
  const done = new Set(order);
  return { order, cycle: ids.filter((id) => !done.has(id)) };
}

/** Finn en sykel blant bjelkene for en lesbar melding, f.eks. "A → B → A". */
function describeCycle(cycle: string[], links: BeamLink[], name: (id: string) => string): string {
  const inCycle = new Set(cycle);
  const next = new Map<string, string>();
  for (const l of links)
    if (inCycle.has(l.carried) && inCycle.has(l.carrier)) next.set(l.carried, l.carrier);
  let id = cycle[0];
  const seen: string[] = [];
  while (id && !seen.includes(id)) {
    seen.push(id);
    id = next.get(id)!;
  }
  const loop = id ? [...seen.slice(seen.indexOf(id)), id] : seen;
  return loop.map(name).join(' → ');
}

/**
 * Karakteristiske reaksjoner fra en bjelke som ligger på, som lasttilfeller på bærebjelken.
 * Variable laster på 2 spenn: største reaksjon over lastmønstrene (konservativt).
 */
export function reactionLoadCases(a: BeamAnalysis, link: BeamLink): LoadCase[] {
  const out: LoadCase[] = [];
  for (const lc of a.loadCases) {
    const r = a.caseResponses[lc.id];
    if (!r) continue;
    const R =
      lc.category === 'G'
        ? r.all.R[link.supportIndex]
        : Math.max(
            r.all.R[link.supportIndex],
            r.span1.R[link.supportIndex],
            r.span2.R[link.supportIndex],
          );
    if (!R) continue;
    const isG = lc.category === 'G';
    out.push({
      id: '',
      name: isG ? 'Egenlast fra bjelker' : lc.name,
      category: lc.category,
      duration: loadDuration(lc, a.na),
      linked: true,
      loads: [
        {
          kind: 'point',
          P: R,
          x: link.x,
          label: `${a.beam.name}${lc.id === SELF_WEIGHT_ID ? ' (egenvekt)' : ''}`,
        },
      ],
    });
  }
  return out;
}

const caseKey = (lc: LoadCase) =>
  `${lc.category}|${lc.duration ?? ''}|${(lc.name ?? '').trim().toLowerCase()}`;

/** Slå sammen lasttilfeller med samme kategori, varighet og navn. */
export function mergeLinkedCases(cases: LoadCase[]): LoadCase[] {
  const m = new Map<string, LoadCase>();
  for (const lc of cases) {
    const key = caseKey(lc);
    const hit = m.get(key);
    if (hit) hit.loads.push(...lc.loads);
    else m.set(key, { ...lc, id: `link:${key}`, loads: [...lc.loads] });
  }
  return [...m.values()];
}

/** Beregn alle bjelkene i prosjektet med koblinger. */
export function analyzeProject(
  project: Project,
  summarize: Summarize = (b, s) => summarizeBeam(b, s),
): ProjectAnalysis {
  const settings = project.settings ?? defaultSettings;
  const { links: valid, issues } = validateLinks(project);
  const byId = new Map(project.beams.map((b) => [b.id, b]));
  const name = (id: string) => byId.get(id)?.name ?? id;
  const ids = project.beams.map((b) => b.id);
  const { order: sorted, cycle } = linkOrder(ids, valid);
  const links = valid.filter((l) => {
    if (cycle.includes(l.carried) && cycle.includes(l.carrier)) {
      issues.push({
        link: l,
        message: `Koblingene danner en sykel (${describeCycle(cycle, valid, name)}). Koblingen er ikke brukt.`,
      });
      return false;
    }
    return true;
  });
  // Bjelker i sykel beregnes til slutt, med koblinger fra bjelker utenfor sykelen.
  const order = [...sorted, ...cycle.filter((id) => !sorted.includes(id))];

  const summaries = new Map<string, BeamSummary>();
  const effective = new Map<string, Beam>();
  const run = (id: string, linked: Beam['linked']) => {
    const original = byId.get(id)!;
    const beam: Beam =
      linked && (linked.loads.length || linked.carriers.length)
        ? { ...original, linked }
        : original;
    effective.set(id, beam);
    summaries.set(id, summarize(beam, settings, original));
  };

  // 1) Laster: de som ligger på, først.
  for (const id of order) {
    const cases = links
      .filter((l) => l.carrier === id && l.useAsLoad)
      .flatMap((l) => {
        const a = summaries.get(l.carried)?.analysis;
        return a ? reactionLoadCases(a, l) : [];
      });
    run(id, cases.length ? { loads: mergeLinkedCases(cases), carriers: [] } : undefined);
  }

  // 2) Frekvens: bærebjelkene først. Bærebjelkens egen systemfrekvens brukes (kjeder).
  const fSys = new Map<string, number>();
  for (const id of [...order].reverse()) {
    const a = summaries.get(id)?.analysis;
    const base = a ? beamFrequency(a) : NaN;
    const carriers = links
      .filter((l) => l.carried === id && l.useForFrequency)
      .map((l) => ({ name: name(l.carrier), f1: fSys.get(l.carrier) ?? NaN }))
      .filter((c) => Number.isFinite(c.f1));
    // Samme bærebjelke under to opplegg telles én gang.
    const unique = [...new Map(carriers.map((c) => [c.name, c])).values()];
    fSys.set(
      id,
      unique.length
        ? dunkerley(
            base,
            unique.map((c) => c.f1),
          )
        : base,
    );
    if (unique.length && a) {
      const prev = effective.get(id)!;
      run(id, { loads: prev.linked?.loads ?? [], carriers: unique });
    }
  }

  return { summaries, effective, order, cycle, issues };
}

/** Fjern koblinger til bjelker som ikke finnes. */
export function pruneLinks(project: Project): Project {
  const ids = new Set(project.beams.map((b) => b.id));
  const links = project.links.filter((l) => ids.has(l.carried) && ids.has(l.carrier));
  return links.length === project.links.length ? project : { ...project, links };
}

/** Koblingen for et opplegg, om den finnes. */
export function linkFor(project: Project, beamId: string, supportIndex: number) {
  return project.links.find((l) => l.carried === beamId && l.supportIndex === supportIndex);
}

/** Sett eller fjern koblingen for et opplegg. */
export function setLink(
  project: Project,
  beamId: string,
  supportIndex: number,
  link: Omit<BeamLink, 'carried' | 'supportIndex'> | undefined,
): Project {
  const rest = project.links.filter(
    (l) => !(l.carried === beamId && l.supportIndex === supportIndex),
  );
  return {
    ...project,
    links: link ? [...rest, { ...link, carried: beamId, supportIndex }] : rest,
  };
}
