import { describe, expect, it } from 'vitest';
import {
  dimensionsData,
  findMaterial,
  gammaM,
  getMaterial,
  kdef,
  kmod,
  listMaterials,
  MaterialSchema,
  materialsData,
  naData,
} from '../../src/core/materials';

describe('materialdata', () => {
  it('inneholder C14–C50, GL20h–GL32h og GL20c–GL32c', () => {
    const ids = materialsData.materials.map((m) => m.id);
    for (const c of [14, 16, 18, 20, 22, 24, 27, 30, 35, 40, 45, 50])
      expect(ids).toContain(`C${c}`);
    for (const g of [20, 22, 24, 26, 28, 30, 32]) {
      expect(ids).toContain(`GL${g}h`);
      expect(ids).toContain(`GL${g}c`);
    }
    expect(listMaterials('solid')).toHaveLength(12);
    expect(listMaterials('glulam')).toHaveLength(14);
  });

  it('bruker interne enheter (MPa og kg/m³)', () => {
    const c24 = getMaterial('C24');
    expect(c24.E0_mean).toBe(11000);
    expect(c24.rho_mean).toBe(420);
  });

  it('fasthetsklasse i navnet stemmer med fm_k', () => {
    for (const m of materialsData.materials) {
      expect(m.fm_k).toBe(Number(m.id.replace(/\D/g, '')));
    }
  });

  it('alle verdier er merket som uverifisert til de er kontrollert', () => {
    for (const m of materialsData.materials) {
      expect(m.verified).toBe(false);
      expect(m.todo).toMatch(/TODO verifiser/);
    }
  });
});

describe('materialoppslag', () => {
  it('finner C24 med riktige verdier (EN 338:2016)', () => {
    expect(getMaterial('C24')).toMatchObject({
      type: 'solid',
      fm_k: 24,
      ft0_k: 14.5,
      fc0_k: 21,
      fc90_k: 2.5,
      fv_k: 4.0,
      E0_05: 7400,
      G_mean: 690,
      rho_k: 350,
    });
  });

  it('finner GL30c med riktige verdier (EN 14080:2013)', () => {
    expect(getMaterial('GL30c')).toMatchObject({
      type: 'glulam',
      fm_k: 30,
      fc0_k: 24.5,
      fv_k: 3.5,
      E0_mean: 13000,
      E0_05: 10800,
      G_mean: 650,
      G_05: 540,
      rho_k: 390,
      rho_mean: 430,
    });
  });

  it('skiller ikke mellom store og små bokstaver, og ignorerer mellomrom', () => {
    expect(findMaterial(' gl30C ')?.id).toBe('GL30c');
    expect(findMaterial('c24')?.id).toBe('C24');
  });

  it('gir undefined eller norsk feilmelding for ukjent klasse', () => {
    expect(findMaterial('C99')).toBeUndefined();
    expect(() => getMaterial('C99')).toThrow('Ukjent materialklasse: «C99»');
  });

  it('avviser ugyldige materialer', () => {
    const bad = { ...getMaterial('C24'), E0_05: 12000 };
    expect(MaterialSchema.safeParse(bad).success).toBe(false);
    expect(MaterialSchema.safeParse({ ...getMaterial('C24'), fm_k: -1 }).success).toBe(false);
  });
});

describe('NA-verdier', () => {
  it('γM per materialtype', () => {
    expect(gammaM('solid')).toBe(1.25);
    expect(gammaM('glulam')).toBe(1.15);
  });

  it('kmod og kdef', () => {
    expect(kmod('glulam', 1, 'M')).toBe(0.8);
    expect(kmod('solid', 3, 'P')).toBe(0.5);
    expect(kdef('solid', 2)).toBe(0.8);
  });

  it('6.10b gir 1,2G (ξ·γG)', () => {
    expect(naData.partialFactors.eq610b.xiGammaG).toBe(1.2);
  });
});

describe('dimensjoner', () => {
  it('Moelven gran: bredder 90, 115 og 140, høyder 90–630', () => {
    const g = dimensionsData.glulam;
    expect(g.material).toBe('GL30c');
    expect([...new Set(g.sections.map((s) => s.b))]).toEqual([90, 115, 140]);
    const h140 = g.sections.filter((s) => s.b === 140).map((s) => s.h);
    expect(h140[0]).toBe(90);
    expect(h140.at(-1)).toBe(630);
    // 115×115 finnes bare i bredde 115
    expect(g.sections.some((s) => s.b === 90 && s.h === 115)).toBe(false);
    expect(g.sections.find((s) => s.b === 115 && s.h === 115)?.stock).toBe(true);
  });

  it('lagerstatus som i lista', () => {
    const stock = (b: number, h: number) =>
      dimensionsData.glulam.sections.find((s) => s.b === b && s.h === h)?.stock;
    expect(stock(90, 450)).toBe(true);
    expect(stock(90, 495)).toBe(false);
    expect(stock(115, 495)).toBe(true);
    expect(stock(115, 540)).toBe(false);
    expect(stock(140, 90)).toBe(false);
    expect(stock(140, 630)).toBe(true);
  });
});
