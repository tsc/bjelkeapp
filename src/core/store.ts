// Lagring av flere prosjekter i en nøkkel/verdi-lagring (localStorage i nettleseren).
import type { Beam, Project } from './model';
import { createProject, newId, parseProject, serializeProject } from './project';

/** Det som trengs av localStorage. */
export type KeyValue = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
};

export type ProjectMeta = { id: string; name: string; beamCount: number; updatedAt: string };

const INDEX = 'bjelkeapp:projects:v1';
const CURRENT = 'bjelkeapp:current:v1';
const projectKey = (id: string) => `bjelkeapp:project:${id}`;
// Eldre formater
const OLD_SINGLE_PROJECT = 'bjelkeapp:project:v1';
const OLD_BEAM = 'bjelkeapp:beam:v1';

export class ProjectStore {
  constructor(
    private readonly kv: KeyValue,
    private readonly now: () => string = () => new Date().toISOString(),
  ) {
    this.migrate();
  }

  /** Prosjekter, sist endret først. */
  list(): ProjectMeta[] {
    try {
      const raw = this.kv.getItem(INDEX);
      const list = raw ? (JSON.parse(raw) as ProjectMeta[]) : [];
      return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    } catch {
      return [];
    }
  }

  load(id: string): Project | undefined {
    const raw = this.kv.getItem(projectKey(id));
    if (!raw) return undefined;
    try {
      return parseProject(raw);
    } catch {
      return undefined;
    }
  }

  /** Lagre (nytt eller endret) prosjekt og oppdater listen. */
  save(p: Project): void {
    this.kv.setItem(projectKey(p.id), serializeProject(p));
    const meta: ProjectMeta = {
      id: p.id,
      name: p.name,
      beamCount: p.beams.length,
      updatedAt: this.now(),
    };
    this.writeIndex([meta, ...this.list().filter((m) => m.id !== p.id)]);
  }

  remove(id: string): void {
    this.kv.removeItem(projectKey(id));
    this.writeIndex(this.list().filter((m) => m.id !== id));
    if (this.currentId === id) this.kv.removeItem(CURRENT);
  }

  /** Kopi med ny id. Navnet får «(kopi)». */
  duplicate(id: string): Project | undefined {
    const p = this.load(id);
    if (!p) return undefined;
    const copy: Project = { ...structuredClone(p), id: newId(), name: `${p.name} (kopi)` };
    this.save(copy);
    return copy;
  }

  /** Legg til et prosjekt fra fil eller eksempel. Får ny id hvis id-en er i bruk. */
  add(p: Project): Project {
    const taken = new Set(this.list().map((m) => m.id));
    const added = taken.has(p.id) ? { ...p, id: newId() } : p;
    this.save(added);
    return added;
  }

  get currentId(): string | undefined {
    return this.kv.getItem(CURRENT) ?? undefined;
  }

  set currentId(id: string | undefined) {
    if (id) this.kv.setItem(CURRENT, id);
    else this.kv.removeItem(CURRENT);
  }

  /** Åpne gjeldende prosjekt, ellers det sist endrede, ellers opprett ett fra `fallback`. */
  openCurrent(fallback: () => Project): Project {
    const id = this.currentId;
    const p =
      (id && this.load(id)) ||
      this.list()
        .map((m) => this.load(m.id))
        .find(Boolean);
    if (p) {
      this.currentId = p.id;
      return p;
    }
    const created = this.add(fallback());
    this.currentId = created.id;
    return created;
  }

  private writeIndex(list: ProjectMeta[]) {
    this.kv.setItem(INDEX, JSON.stringify(list));
  }

  /** Flytt eldre lagring (ett prosjekt, eller én bjelke fra fase 1) inn i listen. */
  private migrate() {
    try {
      const single = this.kv.getItem(OLD_SINGLE_PROJECT);
      if (single) {
        const p = parseProject(single);
        if (!this.kv.getItem(projectKey(p.id))) this.add(p);
        this.currentId ??= p.id;
        this.kv.removeItem(OLD_SINGLE_PROJECT);
      }
      const oldBeam = this.kv.getItem(OLD_BEAM);
      if (oldBeam) {
        const p = { ...createProject('Mitt prosjekt'), beams: [JSON.parse(oldBeam) as Beam] };
        this.add(p);
        this.currentId ??= p.id;
        this.kv.removeItem(OLD_BEAM);
      }
    } catch {
      // ugyldig gammel lagring: ignoreres
    }
  }
}
