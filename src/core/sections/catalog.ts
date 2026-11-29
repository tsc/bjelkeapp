// Katalog over standard limtredimensjoner (dimensions.json), inkludert sammensatte bredder.
import { dimensionsData } from '../materials';

export type CatalogSection = {
  b: number;
  h: number;
  /** Bredder bjelken er satt sammen av, f.eks. [90, 115]. Én verdi for enkel bjelke. */
  members: number[];
  /** Alle delene er lagervare. */
  stock: boolean;
  nobb: string[];
};

const cat = dimensionsData.glulam;

export const glulamWidths: number[] = [...new Set(cat.sections.map((s) => s.b))].sort(
  (a, b) => a - b,
);

function single(b: number, h: number) {
  return cat.sections.find((s) => s.b === b && s.h === h);
}

/** Alle kombinasjoner av 1 til maxMembers standardbredder (med repetisjon), sortert stigende. */
function memberCombos(): number[][] {
  const out: number[][] = [];
  const rec = (start: number, acc: number[]) => {
    if (acc.length) out.push(acc);
    if (acc.length === cat.composite.maxMembers) return;
    for (let i = start; i < glulamWidths.length; i++) rec(i, [...acc, glulamWidths[i]]);
  };
  rec(0, []);
  return out;
}

/** Hele katalogen: enkle og sammensatte tverrsnitt. Samme totalbredde kan finnes i flere kombinasjoner. */
export const glulamCatalog: CatalogSection[] = memberCombos()
  .flatMap((members) => {
    const heights = [...new Set(cat.sections.map((s) => s.h))].filter((h) =>
      members.every((b) => single(b, h)),
    );
    return heights.map((h) => {
      const parts = members.map((b) => single(b, h)!);
      return {
        b: members.reduce((a, b) => a + b, 0),
        h,
        members,
        stock: parts.every((p) => p.stock),
        nobb: parts.map((p) => p.nobb ?? ''),
      };
    });
  })
  .sort((x, y) => x.b - y.b || x.h - y.h || x.members.length - y.members.length);

/** Totalbredder i katalogen, med foretrukket sammensetning (færrest deler). */
export function catalogWidths(): { b: number; members: number[] }[] {
  const seen = new Map<number, number[]>();
  for (const s of glulamCatalog) if (!seen.has(s.b)) seen.set(s.b, s.members);
  return [...seen].map(([b, members]) => ({ b, members }));
}

/** Tilgjengelige høyder for en totalbredde (stigende). */
export function catalogHeights(b: number): number[] {
  return [...new Set(glulamCatalog.filter((s) => s.b === b).map((s) => s.h))].sort((x, y) => x - y);
}

/** Katalogoppføring for b×h. Med members gis den eksakte sammensetningen, ellers den med færrest deler. */
export function findCatalogSection(
  b: number,
  h: number,
  members?: number[],
): CatalogSection | undefined {
  const list = glulamCatalog.filter((s) => s.b === b && s.h === h);
  if (members) {
    const key = [...members].sort((x, y) => x - y).join('+');
    const exact = list.find((s) => s.members.join('+') === key);
    if (exact) return exact;
  }
  return list.sort(
    (x, y) => x.members.length - y.members.length || Number(y.stock) - Number(x.stock),
  )[0];
}

export function membersLabel(members: number[]): string {
  if (members.length <= 1) return '';
  // Like bredder samles: [90, 90] → «2×90», [115, 140, 140] → «115+2×140».
  const counts = new Map<number, number>();
  for (const m of [...members].sort((x, y) => x - y)) counts.set(m, (counts.get(m) ?? 0) + 1);
  return [...counts].map(([w, n]) => (n > 1 ? `${n}×${w}` : `${w}`)).join('+');
}
