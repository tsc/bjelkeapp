import { describe, expect, it } from 'vitest';
import { createProject } from '../../src/core/project';
import { ProjectStore, type KeyValue } from '../../src/core/store';

class Mem implements KeyValue {
  m = new Map<string, string>();
  getItem(k: string) {
    return this.m.get(k) ?? null;
  }
  setItem(k: string, v: string) {
    this.m.set(k, v);
  }
  removeItem(k: string) {
    this.m.delete(k);
  }
}

let t = 0;
const clock = () => new Date(Date.UTC(2026, 0, 1, 0, 0, t++)).toISOString();

describe('prosjektlager', () => {
  it('lagrer flere prosjekter og lister sist endret først', () => {
    const s = new ProjectStore(new Mem(), clock);
    const a = createProject('A');
    const b = createProject('B');
    s.save(a);
    s.save(b);
    expect(s.list().map((m) => m.name)).toEqual(['B', 'A']);
    s.save({ ...a, name: 'A2' });
    expect(s.list().map((m) => m.name)).toEqual(['A2', 'B']);
    expect(s.load(a.id)?.name).toBe('A2');
  });

  it('dupliserer med ny id og sletter', () => {
    const s = new ProjectStore(new Mem(), clock);
    const a = createProject('A');
    s.save(a);
    const c = s.duplicate(a.id)!;
    expect(c.id).not.toBe(a.id);
    expect(c.name).toBe('A (kopi)');
    s.remove(a.id);
    expect(s.list().map((m) => m.id)).toEqual([c.id]);
    expect(s.load(a.id)).toBeUndefined();
  });

  it('legger til med ny id hvis id-en finnes', () => {
    const s = new ProjectStore(new Mem(), clock);
    const a = createProject('A');
    s.save(a);
    const again = s.add({ ...a, name: 'Fra fil' });
    expect(again.id).not.toBe(a.id);
    expect(s.list()).toHaveLength(2);
  });

  it('åpner gjeldende, ellers sist endret, ellers oppretter', () => {
    const kv = new Mem();
    const s = new ProjectStore(kv, clock);
    const first = s.openCurrent(() => createProject('Eksempel'));
    expect(first.name).toBe('Eksempel');
    expect(s.currentId).toBe(first.id);
    const b = createProject('B');
    s.save(b);
    s.currentId = b.id;
    expect(new ProjectStore(kv, clock).openCurrent(() => createProject('X')).id).toBe(b.id);
    s.remove(b.id);
    expect(new ProjectStore(kv, clock).openCurrent(() => createProject('X')).id).toBe(first.id);
  });

  it('flytter eldre lagring inn i listen', () => {
    const kv = new Mem();
    const old = createProject('Gammelt');
    kv.setItem(
      'bjelkeapp:project:v1',
      JSON.stringify({ format: 'bjelkeapp-prosjekt', version: 1, project: old }),
    );
    kv.setItem(
      'bjelkeapp:beam:v1',
      JSON.stringify({
        id: 'b',
        name: 'Fase1',
        material: 'C24',
        section: { b: 48, h: 198 },
        system: { kind: 'simple', L: 3000 },
        lateralRestraint: { loadPosition: 'top' },
        loads: [],
      }),
    );
    const s = new ProjectStore(kv, clock);
    expect(
      s
        .list()
        .map((m) => m.name)
        .sort(),
    ).toEqual(['Gammelt', 'Mitt prosjekt']);
    expect(s.currentId).toBe(old.id);
    expect(kv.getItem('bjelkeapp:project:v1')).toBeNull();
    expect(kv.getItem('bjelkeapp:beam:v1')).toBeNull();
  });

  it('tåler ødelagt lagring', () => {
    const kv = new Mem();
    kv.setItem('bjelkeapp:projects:v1', '{ødelagt');
    const s = new ProjectStore(kv, clock);
    expect(s.list()).toEqual([]);
    expect(s.openCurrent(() => createProject('Ny')).name).toBe('Ny');
  });
});
