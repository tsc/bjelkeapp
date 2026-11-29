import { z } from 'zod';

/** Materialtype. LVL er reservert for egendefinerte sett. */
export const MaterialTypeSchema = z.enum(['solid', 'glulam', 'lvl']);
export type MaterialType = z.infer<typeof MaterialTypeSchema>;

const positive = z.number().positive();

/** Én fasthetsklasse. Spenninger og stivheter i MPa, densitet i kg/m³. */
export const MaterialSchema = z
  .object({
    id: z.string().min(1),
    type: MaterialTypeSchema,
    source: z.string(),
    fm_k: positive,
    ft0_k: positive,
    ft90_k: positive,
    fc0_k: positive,
    fc90_k: positive,
    fv_k: positive,
    E0_mean: positive,
    E0_05: positive,
    E90_mean: positive,
    G_mean: positive,
    G_05: positive,
    rho_k: positive,
    rho_mean: positive,
    verified: z.boolean(),
    todo: z.string().optional(),
  })
  .refine((m) => m.E0_05 < m.E0_mean, { message: 'E0_05 må være mindre enn E0_mean' })
  .refine((m) => m.G_05 < m.G_mean, { message: 'G_05 må være mindre enn G_mean' })
  .refine((m) => m.rho_k < m.rho_mean, { message: 'rho_k må være mindre enn rho_mean' });
export type Material = z.infer<typeof MaterialSchema>;

export const MaterialsFileSchema = z
  .object({
    version: z.string(),
    description: z.string(),
    materials: z.array(MaterialSchema).min(1),
  })
  .refine((f) => new Set(f.materials.map((m) => m.id)).size === f.materials.length, {
    message: 'Materialklasser må ha unike id-er',
  });
export type MaterialsFile = z.infer<typeof MaterialsFileSchema>;

const mm = z.number().int().positive();

export const DimensionsFileSchema = z.object({
  version: z.string(),
  todo: z.string().optional(),
  glulam: z.object({
    source: z.string(),
    url: z.string().optional(),
    material: z.string(),
    species: z.string(),
    sections: z
      .array(z.object({ b: mm, h: mm, stock: z.boolean(), nobb: z.string().optional() }))
      .min(1),
    composite: z.object({ maxMembers: z.number().int().min(1).max(3), note: z.string() }),
    customHeights: z.object({ max: mm, step: mm, note: z.string() }).optional(),
    todo: z.string().optional(),
  }),
  solid: z.array(z.tuple([mm, mm])).min(1),
});
export type DimensionsFile = z.infer<typeof DimensionsFileSchema>;

const factor = z.number().nonnegative();
const positiveNum = z.number().positive();
const DurationSchema = z.enum(['P', 'L', 'M', 'S', 'I']);
export type LoadDuration = z.infer<typeof DurationSchema>;
const ServiceClassKey = z.enum(['1', '2', '3']);

const KmodTable = z.record(ServiceClassKey, z.record(DurationSchema, factor));
const KdefTable = z.record(ServiceClassKey, factor);
const PerType = <T extends z.ZodType>(s: T) => z.object({ solid: s, glulam: s, lvl: s });

export const LoadCategorySchema = z.enum(['G', 'Q_A', 'Q_B', 'Q_C', 'Q_D', 'Q_E', 'Q_H', 'S', 'W']);
export type LoadCategory = z.infer<typeof LoadCategorySchema>;
const VariableCategorySchema = LoadCategorySchema.exclude(['G']);

const KhSchema = z.object({
  hRef: z.number().positive(),
  exponent: z.number().positive(),
  max: z.number().min(1),
  todo: z.string().optional(),
});

export const NAFileSchema = z.object({
  version: z.string(),
  description: z.string(),
  verified: z.boolean(),
  todo: z.string().optional(),
  gammaM: PerType(z.number().min(1)),
  kmod: PerType(KmodTable),
  kdef: PerType(KdefTable),
  kh: PerType(KhSchema),
  kcr: z.number().positive().max(1),
  kc90: z.object({
    default: z.number().positive(),
    continuous: z.object({ solid: z.number().min(1), glulam: z.number().min(1) }),
    discrete: z.object({
      solid: z.number().min(1),
      glulam: z.number().min(1),
      maxBearingLength: z.number().positive(),
    }),
    minDistanceFactor: z.number().positive(),
    todo: z.string().optional(),
  }),
  bearing: z.object({ extension: z.number().nonnegative(), todo: z.string().optional() }),
  lateralTorsional: z.object({
    lefFactor: z.object({ uniform: positiveNum, point: positiveNum, moment: positiveNum }),
    loadPositionAdd: z.object({ top: z.number(), centroid: z.number(), bottom: z.number() }),
    kcrit: z.object({ lambda1: positiveNum, lambda2: positiveNum, a: positiveNum, b: positiveNum }),
    todo: z.string().optional(),
  }),
  vibration: z.object({
    f1Min: positiveNum,
    pointLoad: positiveNum,
    wMaxPerkN: positiveNum,
    todo: z.string().optional(),
  }),
  loadDuration: z
    .record(LoadCategorySchema, DurationSchema)
    .and(z.object({ todo: z.string().optional() })),
  psi: z.record(
    VariableCategorySchema,
    z.object({ psi0: factor.max(1), psi1: factor.max(1), psi2: factor.max(1) }),
  ),
  partialFactors: z.object({
    eq610a: z.object({ gammaG: factor, gammaQ: factor, useCombinationFactor: z.boolean() }),
    eq610b: z.object({ xiGammaG: factor, gammaQ: factor, note: z.string().optional() }),
    gammaGfav: factor,
  }),
  KFI: z.object({ CC1: factor, CC2: factor, CC3: factor }),
  deflectionLimits: z.object({
    inst: z.number().positive(),
    fin: z.number().positive(),
    netFin: z.number().positive(),
    todo: z.string().optional(),
  }),
});
export type NAFile = z.infer<typeof NAFileSchema>;
export type ServiceClass = 1 | 2 | 3;
