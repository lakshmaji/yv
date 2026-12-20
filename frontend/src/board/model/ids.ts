// Short, readable ids that satisfy the board file's id rule
// (1-64 of A-Z a-z 0-9 _ . : -), unique among those already taken.
const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';

export function newId(prefix: string, taken: ReadonlySet<string> = new Set(), random: () => number = Math.random): string {
  const base = prefix.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'id';
  for (;;) {
    let suffix = '';
    for (let i = 0; i < 6; i++) suffix += ALPHABET[Math.floor(random() * ALPHABET.length)];
    const id = `${base}-${suffix}`;
    if (!taken.has(id)) return id;
  }
}
