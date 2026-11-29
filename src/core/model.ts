// Datamodell (PLAN.md §3). Interne enheter: N, mm, MPa, kg.
import type { LoadCategory, LoadDuration, ServiceClass } from './materials/schema';
import type { NAOverrides } from './overrides';

export type { LoadCategory, LoadDuration, ServiceClass };

export type ConsequenceClass = 'CC1' | 'CC2' | 'CC3';

/**
 * Svingningskriterium (7.3):
 * - 'f1': bare egenfrekvens f1 ≥ f1,min (f.eks. når et dekke som CLT ligger oppå og fordeler punktlast)
 * - 'f1+w': i tillegg nedbøyning for 1 kN punktlast, w/F ≤ a
 */
export type VibrationCriterion = 'f1' | 'f1+w';
export const DEFAULT_VIBRATION_CRITERION: VibrationCriterion = 'f1+w';

export type ProjectSettings = {
  serviceClass: ServiceClass;
  consequenceClass: ConsequenceClass;
  /** NA-overstyringer for hele prosjektet. Bjelkens egne overstyringer går foran. */
  overrides?: NAOverrides;
  /** Svingningskriterium for prosjektet. Standard 'f1+w'. */
  vibrationCriterion?: VibrationCriterion;
};

export type SimpleSpan = { kind: 'simple'; L: number };
export type TwoSpanContinuous = { kind: 'twoSpan'; L1: number; L2: number };
export type BeamSystem = SimpleSpan | TwoSpanContinuous;

/** Linjelast i N/mm. Med `span` regnes x1/x2 fra starten av spennet. */
export type LineLoad = { kind: 'line'; q: number; x1?: number; x2?: number; span?: 1 | 2 };
/** Punktlast i N ved x (mm fra venstre opplegg). */
export type PointLoad = { kind: 'point'; P: number; x: number; label?: string };
/** Flatelast i N/mm² over lastbredde i mm. Blir linjelast p·b. */
export type AreaLoad = { kind: 'area'; p: number; tributaryWidth: number; span?: 1 | 2 };
export type Load = LineLoad | PointLoad | AreaLoad;

export type LoadCase = {
  id: string;
  name?: string;
  category: LoadCategory;
  /** Lastvarighet. Standard fra kategori (na-norway.json) hvis ikke satt. */
  duration?: LoadDuration;
  loads: Load[];
  /** Laget fra koblinger (reaksjoner fra bjelker som ligger på). Kan ikke redigeres. */
  linked?: boolean;
};

/** Opplegg. Posisjon følger av statisk system. Lengder i mm. */
export type Support = {
  /** Opplegglengde l. */
  length: number;
  /** Bjelkens utstikk forbi oppleggskanten (for endeopplegg). Standard 0. */
  endDistance?: number;
};

export type LateralRestraint = {
  /** Overstyrt effektiv kippelengde ℓef i mm. */
  lef?: number;
  loadPosition: 'top' | 'centroid' | 'bottom';
  /** Trykkranden er kontinuerlig avstivet (f.eks. av gulv). Da er kipping ikke aktuelt. */
  fullyRestrained?: boolean;
};

export type DeflectionLimits = { inst?: number; fin?: number; netFin?: number };

export type Beam = {
  id: string;
  name: string;
  material: string;
  /** b, h i mm. members: bredder ved sammensatt bjelke, f.eks. [90, 115] (regnes som limt). */
  section: { b: number; h: number; members?: number[] };
  system: BeamSystem;
  /** Ett opplegg per støtte (2 eller 3). Mangler de, brukes 100 mm. */
  supports?: Support[];
  loads: LoadCase[];
  serviceClass?: ServiceClass;
  lateralRestraint: LateralRestraint;
  deflectionLimits?: DeflectionLimits;
  /** Egenvekt legges til som eget G-tilfelle. Standard på. */
  selfWeight?: boolean;
  /** Overstyrte NA-verdier (ψ-faktorer) med begrunnelse. */
  overrides?: NAOverrides;
  /** Svingningskontroll (7.3) for gulv. Standard på. */
  checkVibration?: boolean;
  /** Svingningskriterium for bjelken. Mangler det, gjelder prosjektets. */
  vibrationCriterion?: VibrationCriterion;
  /** Se bort fra laster nær opplegg ved skjærkontroll (6.1.7(3)). Standard av. */
  reduceShearNearSupport?: boolean;
  /**
   * Beregnet fra prosjektets koblinger (BeamLink) før analysen. Lagres aldri.
   * Se core/links.ts.
   */
  linked?: LinkedInput;
};

/** Laster og frekvenser fra koblede bjelker. */
export type LinkedInput = {
  /** Reaksjoner fra bjelker som ligger på denne, som punktlaster (karakteristisk, per lasttilfelle). */
  loads: LoadCase[];
  /** Egenfrekvens for bærebjelker denne ligger på (Dunkerley). */
  carriers: { name: string; f1: number }[];
};

export type CalcStep = {
  id: string;
  title: string;
  /** F.eks. "NS-EN 1995-1-1 6.1.6 (6.11)" */
  clause: string;
  /** LaTeX */
  formula: string;
  /** LaTeX med innsatte tall */
  substituted: string;
  value: number;
  unit: string;
  utilization?: number;
  overridden?: boolean;
  note?: string;
};

export type CheckResult = {
  id: string;
  title: string;
  utilization: number;
  governingCombo?: string;
  steps: CalcStep[];
  /** Ekstra informasjon, f.eks. foreslått minste opplegglengde. */
  notes?: string[];
  /** Tallverdier andre deler av appen kan bruke, f.eks. nødvendig opplegglengde per opplegg. */
  values?: Record<string, number | undefined>;
};

/**
 * Kobling mellom bjelker: opplegg `supportIndex` på bjelken `carried` ligger på bjelken `carrier`
 * i avstand `x` (mm) fra bærebjelkens venstre opplegg.
 */
export type BeamLink = {
  carried: string;
  carrier: string;
  supportIndex: number;
  x: number;
  /** Dunkerley: 1/f² = 1/f_bjelke² + Σ 1/f_bærer². */
  useForFrequency: boolean;
  /** Reaksjonen blir punktlast på bærebjelken. */
  useAsLoad: boolean;
};

export type Project = {
  id: string;
  name: string;
  settings: ProjectSettings;
  beams: Beam[];
  links: BeamLink[];
};
