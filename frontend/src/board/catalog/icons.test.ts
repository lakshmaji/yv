import { describe, expect, it } from 'vitest';
import notice from './icons/NOTICE.md?raw';
import { bundledIcon, bundledIconIds } from './icons';
import { allEntries, entryIcon, paletteGroups, providers, searchEntries } from './registry';

const entries = allEntries();
const ids = new Set(entries.map((e) => e.id));

describe('bundled icons', () => {
  it('every AWS component has its icon', () => {
    const missing = entries.filter((e) => e.provider === 'aws' && !entryIcon(e)).map((e) => e.id);
    expect(missing).toEqual([]);
  });

  const drawn = ['generic.person', 'generic.desktop', 'generic.browser', 'generic.android-phone', 'generic.tablet', 'generic.ipad', 'generic.payment-terminal'];
  it.each(drawn)('%s has its own line-art icon, attributed to yv, on no plate', (id) => {
    expect(bundledIcon(id)).toMatchObject({ plate: false });
    const row = notice.split('\n').find((l) => l.startsWith(`| \`${id}.svg\``))!;
    expect(row).toContain('drawn for yv');
    expect(row.split('|')[3].trim()).toBe('MIT');
  });

  it('every client and device has an icon', () => {
    const devices = entries.filter((e) => e.category === 'Clients & devices');
    expect(devices.map((e) => e.id).sort()).toEqual(drawn.filter((id) => id !== 'generic.person').sort());
    for (const e of devices) expect(e.kind).toBe('device');
  });

  it.each(bundledIconIds())('%s belongs to a catalog entry and has a licence in NOTICE.md', (id) => {
    expect(ids.has(id), 'an icon no entry uses is weight with no purpose').toBe(true);
    const row = notice.split('\n').find((l) => l.startsWith(`| \`${id}.svg\``));
    expect(row, 'every shipped icon must be attributed').toBeDefined();
    expect(row!.split('|')[3].trim()).not.toBe('');
  });

  const plates: { id: string; plate: boolean }[] = [
    { id: 'generic.kafka', plate: true },
    { id: 'generic.traefik', plate: true },
    { id: 'aws.s3', plate: false },
    { id: 'generic.nats', plate: false },
  ];
  it.each(plates)('$id plate=$plate', ({ id, plate }) => {
    expect(bundledIcon(id)?.plate).toBe(plate);
  });

  it('no catalog file names the source library', async () => {
    // The seam that lets yv replace thesvg: only the fetch script knows it.
    const sources = import.meta.glob(['./*.ts', '!./*.test.ts', '!./icons.ts'], { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    for (const [file, text] of Object.entries(sources)) expect(text, file).not.toMatch(/thesvg|aws-amazon-|aws-aws-/);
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
    { q: 'redis', providers: ['aws', 'generic'], categories: ['Databases', 'Data'] },
    { q: 'tablet', providers: ['generic'], categories: ['Clients & devices'] },
    { q: 'payment terminal', providers: ['generic'], categories: ['Clients & devices'] },
    { q: 'zzz-nothing', providers: [], categories: [] },
  ];
  it.each(searches)('search "$q" shows only the groups holding hits', ({ q, providers: ps, categories }) => {
    const groups = paletteGroups(searchEntries(q));
    expect(groups.map((g) => g.provider.id)).toEqual(ps);
    expect(groups.flatMap((g) => g.categories.map((c) => c.name))).toEqual(categories);
  });
});
