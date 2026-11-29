import { useState } from 'react';
import type { Beam, Project } from '../core/model';
import { createProject, parseProject, serializeProject } from '../core/project';
import { exampleProject } from './example';

const KEY = 'bjelkeapp:project:v1';
const OLD_BEAM_KEY = 'bjelkeapp:beam:v1';

/** Les lagret prosjekt. Gammel enkeltbjelke (fase 1) flyttes inn i et prosjekt. */
function load(): Project {
  try {
    const s = localStorage.getItem(KEY);
    if (s) return parseProject(s);
    const old = localStorage.getItem(OLD_BEAM_KEY);
    if (old) {
      const beam = JSON.parse(old) as Beam;
      return { ...createProject('Mitt prosjekt'), beams: [beam] };
    }
  } catch {
    // ugyldig lagring: start med eksempel
  }
  return exampleProject;
}

function save(p: Project) {
  try {
    localStorage.setItem(KEY, serializeProject(p));
  } catch {
    // privat modus o.l.: fortsett uten lagring
  }
}

/** Prosjekt i minnet, lagret i nettleseren ved hver endring. */
export function useProject() {
  const [project, setState] = useState<Project>(load);
  const setProject = (p: Project) => {
    setState(p);
    save(p);
  };
  const updateBeam = (beam: Beam) =>
    setProject({ ...project, beams: project.beams.map((b) => (b.id === beam.id ? beam : b)) });
  return { project, setProject, updateBeam };
}
