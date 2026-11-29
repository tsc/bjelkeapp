import { describe, expect, it } from 'vitest';
import {
  catalogHeights,
  catalogWidths,
  findCatalogSection,
  membersLabel,
} from '../../src/core/sections/catalog';

describe('limtrekatalog med sammensatte bredder', () => {
  it('gir enkle og sammensatte bredder', () => {
    const w = catalogWidths().map((x) => x.b);
    expect(w).toEqual([90, 115, 140, 180, 205, 230, 255, 270, 280, 295, 320, 345, 370, 395, 420]);
  });

  it('2×90 = 180 og 90+115 = 205', () => {
    expect(findCatalogSection(180, 405)?.members).toEqual([90, 90]);
    expect(findCatalogSection(205, 405)?.members).toEqual([90, 115]);
    expect(membersLabel([90, 90])).toBe('2×90');
    expect(membersLabel([90, 115])).toBe('90+115');
    expect(membersLabel([140, 140, 140])).toBe('3×140');
    expect(membersLabel([115, 140, 140])).toBe('115+2×140');
    expect(findCatalogSection(420, 405)?.members).toEqual([140, 140, 140]);
  });

  it('230 kan være 2×115 eller 90+140; den med lagervare foretrekkes', () => {
    expect(findCatalogSection(230, 495)?.members).toEqual([115, 115]);
    expect(findCatalogSection(230, 405, [90, 140])?.members).toEqual([90, 140]);
  });

  it('sammensatt høyde må finnes i begge breddene', () => {
    expect(catalogHeights(205)).not.toContain(115);
    expect(catalogHeights(230)).toContain(115); // 2×115
  });

  it('lagerstatus krever at alle delene er lagervare', () => {
    expect(findCatalogSection(180, 450)?.stock).toBe(true);
    expect(findCatalogSection(180, 495)?.stock).toBe(false);
    expect(findCatalogSection(255, 495)?.stock).toBe(true); // 115+140
  });

  it('ukjent dimensjon', () => {
    expect(findCatalogSection(100, 400)).toBeUndefined();
  });
});
