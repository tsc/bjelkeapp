// Validering av prosjektfiler (JSON). Speiler typene i model.ts.
import { z } from 'zod';
import { LoadCategorySchema } from './materials/schema';

// Norske feilmeldinger fra zod (vises når en prosjektfil er ugyldig).
z.config(z.locales.no());

const pos = z.number().positive();
const nonneg = z.number().nonnegative();
const Duration = z.enum(['P', 'L', 'M', 'S', 'I']);
const Span = z.union([z.literal(1), z.literal(2)]).optional();

const LoadSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('line'),
    q: z.number(),
    x1: nonneg.optional(),
    x2: nonneg.optional(),
    span: Span,
  }),
  z.object({ kind: z.literal('point'), P: z.number(), x: nonneg }),
  z.object({ kind: z.literal('area'), p: z.number(), tributaryWidth: pos, span: Span }),
]);

const LoadCaseSchema = z.object({
  id: z.string().min(1),
  name: z.string().optional(),
  category: LoadCategorySchema,
  duration: Duration.optional(),
  loads: z.array(LoadSchema),
});

const PsiPartial = z.object({
  psi0: nonneg.optional(),
  psi1: nonneg.optional(),
  psi2: nonneg.optional(),
});
const OverridesSchema = z.object({
  psi: z.record(LoadCategorySchema.exclude(['G']), PsiPartial).optional(),
  reason: z.string().optional(),
});

const ServiceClass = z.union([z.literal(1), z.literal(2), z.literal(3)]);

export const BeamSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  material: z.string().min(1),
  section: z.object({ b: pos, h: pos, members: z.array(pos).optional() }),
  system: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('simple'), L: pos }),
    z.object({ kind: z.literal('twoSpan'), L1: pos, L2: pos }),
  ]),
  supports: z.array(z.object({ length: pos, endDistance: nonneg.optional() })).optional(),
  loads: z.array(LoadCaseSchema),
  serviceClass: ServiceClass.optional(),
  lateralRestraint: z.object({
    lef: pos.optional(),
    loadPosition: z.enum(['top', 'centroid', 'bottom']),
    fullyRestrained: z.boolean().optional(),
  }),
  deflectionLimits: z
    .object({ inst: pos.optional(), fin: pos.optional(), netFin: pos.optional() })
    .optional(),
  selfWeight: z.boolean().optional(),
  overrides: OverridesSchema.optional(),
  checkVibration: z.boolean().optional(),
  vibrationCriterion: z.enum(['f1', 'f1+w']).optional(),
  reduceShearNearSupport: z.boolean().optional(),
});

export const ProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  settings: z.object({
    serviceClass: ServiceClass,
    consequenceClass: z.enum(['CC1', 'CC2', 'CC3']),
    overrides: OverridesSchema.optional(),
    vibrationCriterion: z.enum(['f1', 'f1+w']).optional(),
  }),
  beams: z.array(BeamSchema),
  links: z.array(
    z.object({
      carried: z.string(),
      carrier: z.string(),
      supportIndex: z.number().int().nonnegative(),
      x: nonneg,
      useForFrequency: z.boolean(),
      useAsLoad: z.boolean(),
    }),
  ),
});

/** Filformat med versjon, så eldre filer kan migreres senere. */
export const ProjectFileSchema = z.object({
  format: z.literal('bjelkeapp-prosjekt'),
  version: z.literal(1),
  savedAt: z.string().optional(),
  appVersion: z.string().optional(),
  project: ProjectSchema,
});
