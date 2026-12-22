import { describe, expect, it } from 'vitest';
import notice from './icons/NOTICE.md?raw';
import { bundledIcon, bundledIconIds } from './icons';
import { allEntries, entryIcon, getEntry, paletteGroups, providers, searchEntries } from './registry';

const entries = allEntries();
const ids = new Set(entries.map((e) => e.id));

describe('bundled icons', () => {
  it.each(['aws', 'k8s', 'tech'])('every %s component has its icon', (provider) => {
    const missing = entries.filter((e) => e.provider === provider && !entryIcon(e)).map((e) => e.id);
    expect(missing).toEqual([]);
  });

  // Kubernetes objects that are easy to blur on a diagram are their own
  // components, with their own icon and kind.
  const distinct: { a: string; b: string }[] = [
    { a: 'k8s.pod', b: 'k8s.secret' },
    { a: 'k8s.secret', b: 'k8s.configmap' },
    { a: 'k8s.deployment', b: 'k8s.statefulset' },
    { a: 'k8s.service', b: 'k8s.ingress' },
    { a: 'k8s.pvc', b: 'k8s.pv' },
  ];
  it.each(distinct)('$a and $b look different', ({ a, b }) => {
    expect(entryIcon(getEntry(a))!.url).not.toBe(entryIcon(getEntry(b))!.url);
    expect(getEntry(a)!.label).not.toBe(getEntry(b)!.label);
  });

  const kinds: { id: string; kind: string }[] = [
    { id: 'k8s.pod', kind: 'pod' }, { id: 'k8s.secret', kind: 'store' }, { id: 'k8s.service', kind: 'lb' },
    { id: 'k8s.ingress', kind: 'ingress' }, { id: 'k8s.cronjob', kind: 'job' }, { id: 'k8s.serviceaccount', kind: 'identity' },
    { id: 'tech.go', kind: 'service' }, { id: 'tech.mysql', kind: 'db' },
  ];
  it.each(kinds)('$id is a $kind', ({ id, kind }) => expect(getEntry(id)!.kind).toBe(kind));

  const drawn = ['generic.person', 'generic.desktop', 'generic.browser', 'generic.android-phone', 'generic.tablet', 'generic.ipad', 'generic.payment-terminal'];
  it.each(drawn)('%s has its own line-art icon, attributed to yv, on no plate', (id) => {
    expect(bundledIcon(id)).toMatchObject({ plate: false });
    const row = notice.split('\n').find((l) => l.startsWith(`| \`${id}.svg\``))!;
    expect(row).toContain('drawn for yv');
    expect(row.split('|')[3].trim()).toBe('MIT');
  });

  // CC licences want the notice to carry the licence's URI and, where it can, the icon's.
  const cc: { id: string; licence: string }[] = [
    { id: 'tech.php', licence: '[CC-BY-SA-4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode)' },
    { id: 'tech.rust', licence: '[CC-BY-SA-4.0](https://creativecommons.org/licenses/by-sa/4.0/legalcode)' },
    { id: 'tech.ruby', licence: '[CC-BY-SA-2.5](https://creativecommons.org/licenses/by-sa/2.5/legalcode)' },
    { id: 'tech.angular', licence: '[CC-BY-4.0](https://creativecommons.org/licenses/by/4.0/legalcode)' },
    { id: 'aws.s3', licence: '[CC-BY-ND-2.0](https://creativecommons.org/licenses/by-nd/2.0/legalcode)' },
  ];
  it.each(cc)('$id links its licence and its source file in NOTICE.md', ({ id, licence }) => {
    const cells = notice.split('\n').find((l) => l.startsWith(`| \`${id}.svg\``))!.split('|').map((c) => c.trim());
    expect(cells[3]).toBe(licence);
    expect(cells[4]).toMatch(/^https:\/\/github\.com\/glincker\/thesvg\/blob\/[0-9a-f]{40}\/public\/icons\/.+\.svg$/);
  });
  it('every Creative Commons row in NOTICE.md links its legal code', () => {
    const rows = notice.split('\n').filter((l) => l.startsWith('| `') && l.includes('CC'));
    expect(rows.length).toBeGreaterThan(60);
    for (const r of rows) expect(r.split('|')[3], r).toMatch(/^ \[CC[-A-Z0-9.]+\]\(https:\/\/creativecommons\.org\/.+\/legalcode\) $/);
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
    { id: 'tech.rust', plate: true },
    { id: 'tech.express', plate: true },
    { id: 'tech.solid', plate: true },
    { id: 'tech.go', plate: false },
    { id: 'k8s.secret', plate: false },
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
    { q: 'secret', providers: ['k8s'], categories: ['Config & storage', 'Cluster'] },
    { q: 'statefulset', providers: ['k8s'], categories: ['Workloads'] },
    { q: 'php', providers: ['tech'], categories: ['Languages', 'Runtimes & frameworks'] },
    { q: 'django', providers: ['tech'], categories: ['Runtimes & frameworks'] },
    { q: 'mongodb', providers: ['tech'], categories: ['Databases'] },
    { q: 'payment terminal', providers: ['generic'], categories: ['Clients & devices'] },
    { q: 'zzz-nothing', providers: [], categories: [] },
  ];
  it.each(searches)('search "$q" shows only the groups holding hits', ({ q, providers: ps, categories }) => {
    const groups = paletteGroups(searchEntries(q));
    expect(groups.map((g) => g.provider.id)).toEqual(ps);
    expect(groups.flatMap((g) => g.categories.map((c) => c.name))).toEqual(categories);
  });
});
