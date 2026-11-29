import materialsJson from '../../data/materials.json';
import dimensionsJson from '../../data/dimensions.json';
import naJson from '../../data/na-norway.json';
import {
  DimensionsFileSchema,
  MaterialsFileSchema,
  NAFileSchema,
  type LoadDuration,
  type Material,
  type MaterialType,
  type ServiceClass,
} from './schema';

export * from './schema';

/** Datafilene valideres ved innlasting. Feil i data stopper appen tidlig. */
export const materialsData = MaterialsFileSchema.parse(materialsJson);
export const dimensionsData = DimensionsFileSchema.parse(dimensionsJson);
export const naData = NAFileSchema.parse(naJson);

const byId = new Map(materialsData.materials.map((m) => [m.id.toUpperCase(), m]));

/** Alle materialer, eventuelt filtrert på type. */
export function listMaterials(type?: MaterialType): Material[] {
  return type ? materialsData.materials.filter((m) => m.type === type) : materialsData.materials;
}

/** Slå opp en fasthetsklasse, f.eks. "GL30c" eller "c24" (uavhengig av store/små bokstaver). */
export function findMaterial(id: string): Material | undefined {
  return byId.get(id.trim().toUpperCase());
}

/** Som findMaterial, men kaster med norsk feilmelding hvis klassen ikke finnes. */
export function getMaterial(id: string): Material {
  const m = findMaterial(id);
  if (!m) throw new Error(`Ukjent materialklasse: «${id}»`);
  return m;
}

/** γM for materialtypen (NS-EN 1995-1-1 NA tabell 2.3). */
export function gammaM(type: MaterialType): number {
  return naData.gammaM[type];
}

/** kmod (NS-EN 1995-1-1 tabell 3.1). */
export function kmod(
  type: MaterialType,
  serviceClass: ServiceClass,
  duration: LoadDuration,
): number {
  const v = naData.kmod[type][`${serviceClass}`]?.[duration];
  if (v === undefined)
    throw new Error(`Mangler kmod for ${type}, klimaklasse ${serviceClass}, ${duration}`);
  return v;
}

/** kdef (NS-EN 1995-1-1 tabell 3.2). */
export function kdef(type: MaterialType, serviceClass: ServiceClass): number {
  const v = naData.kdef[type][`${serviceClass}`];
  if (v === undefined) throw new Error(`Mangler kdef for ${type}, klimaklasse ${serviceClass}`);
  return v;
}
