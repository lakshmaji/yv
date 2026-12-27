/** A name for a new environment that no other one has: env-1, env-2, … */
export function newEnvName(envs: readonly { name: string }[]): string {
  const taken = new Set(envs.map((e) => e.name.trim().toLowerCase()));
  let n = envs.length + 1;
  while (taken.has(`env-${n}`)) n++;
  return `env-${n}`;
}
