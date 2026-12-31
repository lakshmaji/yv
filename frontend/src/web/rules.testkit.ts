// Builds the real rules from this checkout, for integration tests: the same Go,
// compiled the same way as the web build.

// @ts-ignore: the frontend has no Node types; vitest runs on Node. Not
// ts-expect-error, which fails where Node types happen to be installed.
import { execFileSync } from 'node:child_process';
// @ts-ignore
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
// @ts-ignore
import { tmpdir } from 'node:os';
// @ts-ignore
import { fileURLToPath } from 'node:url';
import { startRules, type Call } from './rules';

declare const process: { env: Record<string, string | undefined> };

/** Compiling from a cold cache takes well over a test's usual allowance. */
export const BUILD_TIMEOUT = 300_000;

export async function buildRules(): Promise<Call> {
  const dir: string = mkdtempSync(`${tmpdir()}/yv-rules-`);
  try {
    execFileSync('go', ['build', '-o', `${dir}/board.wasm`, './cmd/boardwasm'], {
      // Not .pathname, which leaves a space in the checkout's path as %20.
      cwd: fileURLToPath(new URL('../../..', import.meta.url)),
      env: { ...process.env, GOOS: 'js', GOARCH: 'wasm' },
    });
    const goroot = String(execFileSync('go', ['env', 'GOROOT'])).trim();
    // Go's loader is a plain script that sets globalThis.Go.
    new Function(readFileSync(`${goroot}/lib/wasm/wasm_exec.js`, 'utf8'))();
    const bytes = readFileSync(`${dir}/board.wasm`);
    return await startRules((imports) => WebAssembly.instantiate(bytes, imports));
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
