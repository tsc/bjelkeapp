import { useState } from 'react';
import type { Beam, Project } from '../core/model';
import { createProject, newBeam } from '../core/project';
import { ProjectStore, type KeyValue, type ProjectMeta } from '../core/store';
import { exampleProject } from './example';

/** localStorage, eller minne hvis nettleseren ikke tillater lagring (privat modus o.l.). */
function storage(): KeyValue {
  try {
    const k = '__bjelkeapp_test__';
    localStorage.setItem(k, '1');
    localStorage.removeItem(k);
    return localStorage;
  } catch {
    const m = new Map<string, string>();
    return {
      getItem: (k) => m.get(k) ?? null,
      setItem: (k, v) => void m.set(k, v),
      removeItem: (k) => void m.delete(k),
    };
  }
}

const store = new ProjectStore(storage());

/** Prosjektene i nettleseren og det som er åpent. Alle endringer lagres med en gang. */
export function useProjects() {
  const [project, setState] = useState<Project>(() => store.openCurrent(() => exampleProject));
  const [list, setList] = useState<ProjectMeta[]>(() => store.list());

  const refresh = () => setList(store.list());
  const open = (p: Project) => {
    store.currentId = p.id;
    setState(p);
    refresh();
  };

  return {
    project,
    projects: list,
    setProject(p: Project) {
      store.save(p);
      setState(p);
      refresh();
    },
    updateBeam(beam: Beam) {
      const p = { ...project, beams: project.beams.map((b) => (b.id === beam.id ? beam : b)) };
      store.save(p);
      setState(p);
      refresh();
    },
    openProject(id: string) {
      const p = store.load(id);
      if (p) open(p);
    },
    newProject() {
      const p = { ...createProject(), beams: [newBeam([])] };
      open(store.add(p));
    },
    addProject(p: Project) {
      open(store.add(p));
    },
    addExample() {
      open(store.add({ ...structuredClone(exampleProject), id: createProject().id }));
    },
    duplicateProject(id: string) {
      const c = store.duplicate(id);
      if (c) open(c);
    },
    deleteProject(id: string) {
      store.remove(id);
      if (id === project.id)
        open(store.openCurrent(() => ({ ...createProject(), beams: [newBeam([])] })));
      else refresh();
    },
  };
}

export type ProjectsApi = ReturnType<typeof useProjects>;
