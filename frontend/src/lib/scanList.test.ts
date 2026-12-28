import { describe, it, expect } from 'vitest';
import { defaultSelection, needsDecision, onePerProject, ordered, runsElsewhere, sameProject, toggled, usable } from './scanList';
import type { ScanHit } from '../types';

/** A hit whose file defines the project `id`. */
const of = (id: string, over: Partial<ScanHit>) =>
  hit({ project: { id, name: id, workingDir: '/dev', groups: [], commands: [] }, ...over });

function hit(over: Partial<ScanHit> = {}): ScanHit {
  return {
    path: '/dev/app/yv.yaml',
    dir: '/dev/app',
    hash: 'h1',
    project: { id: 'app', name: 'App', workingDir: '/dev/app', groups: [], commands: [] },
    exists: false,
    ...over,
  };
}

describe('usable', () => {
  it('accepts a file that parsed', () => expect(usable(hit())).toBe(true));
  it('rejects one that did not', () => expect(usable(hit({ error: 'cannot parse' }))).toBe(false));
});

describe('needsDecision', () => {
  const cases: [string, ScanHit, boolean][] = [
    ['a new file', hit(), true],
    ['a changed file', hit({ exists: true }), true],
    // The regression this guards: an identical file was listed as though it
    // still needed importing, so a finished import looked like it had failed.
    ['an identical file already imported', hit({ unchanged: true }), false],
    ['an identical file that was skipped', hit({ exists: true, unchanged: true }), false],
    // A broken file is still a decision — its author needs to know.
    ['a broken file', hit({ error: 'cannot parse' }), true],
  ];
  for (const [name, h, want] of cases) {
    it(`${name} -> ${want}`, () => expect(needsDecision(h)).toBe(want));
  }
});

describe('ordered', () => {
  it('puts new first, then replacements, then broken', () => {
    const got = ordered([
      hit({ path: '/broken', error: 'nope' }),
      hit({ path: '/replace', exists: true }),
      hit({ path: '/new' }),
    ]);
    expect(got.map((h) => h.path)).toEqual(['/new', '/replace', '/broken']);
  });

  it('does not mutate its input', () => {
    const input = [hit({ path: '/b', exists: true }), hit({ path: '/a' })];
    ordered(input);
    expect(input.map((h) => h.path)).toEqual(['/b', '/a']);
  });
});

describe('defaultSelection', () => {
  it('ticks new projects', () => {
    expect([...defaultSelection([hit({ path: '/new' })])]).toEqual(['/new']);
  });

  // Eighteen repositories must not arrive as eighteen pre-armed overwrites.
  it('leaves replacements unticked', () => {
    expect(defaultSelection([hit({ path: '/r', exists: true })]).size).toBe(0);
  });

  it('leaves unchanged and broken files unticked', () => {
    const sel = defaultSelection([
      hit({ path: '/same', unchanged: true }),
      hit({ path: '/bad', error: 'cannot parse' }),
    ]);
    expect(sel.size).toBe(0);
  });

  it('picks only the new ones out of a mixed scan', () => {
    const sel = defaultSelection([
      of('a', { path: '/new1' }),
      of('b', { path: '/new2' }),
      of('c', { path: '/replace', exists: true }),
      of('d', { path: '/same', unchanged: true }),
      of('e', { path: '/bad', error: 'x' }),
    ]);
    expect([...sel].sort()).toEqual(['/new1', '/new2']);
  });
});

// Two clones of a repo, or its worktrees, define one project: importing
// replaces by id, so whichever came last used to win without a word.
describe('files defining the same project', () => {
  const clone = of('app', { path: '/a/yv.yaml' });
  const other = of('app', { path: '/b/yv.yaml' });
  const docs = of('docs', { path: '/c/yv.yaml' });
  const hits = [clone, other, docs, of('app', { path: '/bad/yv.yaml', error: 'x' })];

  it('arrives with one of them ticked', () => {
    expect([...defaultSelection(hits)]).toEqual(['/a/yv.yaml', '/c/yv.yaml']);
  });

  it('are all one choice to Select all', () => {
    expect([...onePerProject(hits)]).toEqual(['/a/yv.yaml', '/c/yv.yaml']);
  });

  const toggles: { name: string; from: string[]; tick: ScanHit; to: string[] }[] = [
    { name: 'ticking one unticks the other', from: ['/a/yv.yaml', '/c/yv.yaml'], tick: other, to: ['/c/yv.yaml', '/b/yv.yaml'] },
    { name: 'unticking one ticks nothing', from: ['/a/yv.yaml'], tick: clone, to: [] },
    { name: 'another project keeps its tick', from: ['/b/yv.yaml'], tick: docs, to: ['/b/yv.yaml', '/c/yv.yaml'] },
  ];
  it.each(toggles)('$name', ({ from, tick, to }) => {
    expect([...toggled(new Set(from), tick, hits)]).toEqual(to);
  });

  it('names the others that could be imported instead', () => {
    expect(sameProject(clone, hits).map((h) => h.path)).toEqual(['/b/yv.yaml']);
    expect(sameProject(docs, hits)).toEqual([]);
  });
});

describe('runsElsewhere', () => {
  const hit = {
    path: '/repo/yv.yaml',
    dir: '/repo',
    project: { id: 'p', name: 'P', workingDir: '/repo', groupPaths: { web: '/repo/web' }, groups: [], commands: [] },
  } as unknown as ScanHit;
  const cases: { name: string; cmd: { group?: string; workingDir?: string }; want: { dir: string; outside: boolean } | null }[] = [
    { name: 'the file folder says nothing', cmd: {}, want: null },
    { name: 'a trailing slash is the same folder', cmd: { workingDir: '/repo/' }, want: null },
    { name: 'a group folder inside it', cmd: { group: 'web' }, want: { dir: '/repo/web', outside: false } },
    { name: 'a sibling with a longer name is outside', cmd: { workingDir: '/repo-old' }, want: { dir: '/repo-old', outside: true } },
    { name: 'a folder elsewhere', cmd: { workingDir: '/Users/me/Documents' }, want: { dir: '/Users/me/Documents', outside: true } },
  ];
  it.each(cases)('$name', ({ cmd, want }) => {
    expect(runsElsewhere(hit, { id: 'c', label: 'c', command: 'make', group: '', ...cmd })).toEqual(want);
  });
});
