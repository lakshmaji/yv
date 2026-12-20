import { describe, expect, it } from 'vitest';
import notice from './icons/NOTICE.md?raw';
import { bundledIcon, bundledIconSlugs } from './icons';
import { allEntries, entryIcon, paletteGroups, providers, searchEntries } from './registry';

const entries = allEntries();
const used = new Set(entries.map((e) => e.icon).filter(Boolean));

describe('bundled icons', () => {
  it.each(entries.filter((e) => e.icon).map((e) => [e.id, e.icon!] as const))('%s draws %s, which is bundled', (_, slug) => {
    expect(bundledIcon(slug)?.url).toBeTruthy();
  });

  it('every AWS component has its icon', () => {
    const missing = entries.filter((e) => e.provider === 'aws' && !entryIcon(e)).map((e) => e.id);
    expect(missing).toEqual([]);
  });

  it.each(bundledIconSlugs())('%s is used by an entry and has a licence in NOTICE.md', (slug) => {
    expect(used.has(slug), 'an unused icon is weight with no purpose').toBe(true);
    const row = notice.split('\n').find((l) => l.startsWith(`| \`${slug}.svg\``));
    expect(row, 'every shipped icon must be attributed').toBeDefined();
    expect(row!.split('|')[3].trim()).not.toBe('');
  });

  const plates: { slug: string; plate: boolean }[] = [
    { slug: 'apache-kafka', plate: true },
    { slug: 'traefik', plate: true },
    { slug: 'aws-amazon-simple-storage-service', plate: false },
  ];
  it.each(plates)('$slug plate=$plate', ({ slug, plate }) => {
    expect(bundledIcon(slug)?.plate).toBe(plate);
  });

  it('an unknown or missing icon is undefined, so the badge is drawn instead', () => {
    expect(bundledIcon('nope')).toBeUndefined();
    expect(bundledIcon(undefined)).toBeUndefined();
  });
});

describe('paletteGroups', () => {
  it('groups every entry under its own provider, once', () => {
    const groups = paletteGroups(entries);
    expect(groups.map((g) => g.provider.id)).toEqual(providers.map((p) => p.id));
    for (const g of groups) {
      for (const c of g.categories) for (const e of c.entries) expect(e.provider).toBe(g.provider.id);
    }
    expect(groups.flatMap((g) => g.categories.flatMap((c) => c.entries)).length).toBe(entries.length);
  });

  const searches: { q: string; providers: string[]; categories: string[] }[] = [
    { q: 's3', providers: ['aws'], categories: ['Storage'] },
    { q: 'cognito', providers: ['aws'], categories: ['Security & identity'] },
    { q: 'redis', providers: ['generic', 'aws'], categories: ['Data', 'Databases'] },
    { q: 'zzz-nothing', providers: [], categories: [] },
  ];
  it.each(searches)('search "$q" shows only the groups holding hits', ({ q, providers: ps, categories }) => {
    const groups = paletteGroups(searchEntries(q));
    expect(groups.map((g) => g.provider.id)).toEqual(ps);
    expect(groups.flatMap((g) => g.categories.map((c) => c.name))).toEqual(categories);
  });
});
