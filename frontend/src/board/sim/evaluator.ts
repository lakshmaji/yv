// Runs the user's code: `when` expressions and transform scripts. Used inside
// the simulation worker, where there is no DOM and no Go bridge to reach;
// a runaway script is stopped by the host terminating the worker.
import type { SimPacket } from './trace';

export interface ScriptContext {
  elementId: string;
  transformId: string;
  t: number;
  rng: () => number;
}

export interface Evaluator {
  when(expr: string, packet: SimPacket): boolean;
  script(source: string, packet: SimPacket, ctx: ScriptContext): SimPacket;
}

export class ScriptError extends Error {}

/** Evaluates with `new Function`, caching compiled sources. */
export function functionEvaluator(): Evaluator {
  const whens = new Map<string, (...a: unknown[]) => unknown>();
  const scripts = new Map<string, (...a: unknown[]) => unknown>();
  const compile = (cache: Map<string, (...a: unknown[]) => unknown>, key: string, make: () => (...a: unknown[]) => unknown) => {
    let fn = cache.get(key);
    if (!fn) {
      try {
        fn = make();
      } catch (e) {
        throw new ScriptError(`does not compile: ${(e as Error).message}`);
      }
      cache.set(key, fn);
    }
    return fn;
  };

  return {
    when(expr, packet) {
      const fn = compile(whens, expr, () => new Function('packet', 'headers', 'body', 'meta', `"use strict"; return (${expr});`) as never);
      const p = structuredClone(packet);
      return !!fn(p, p.headers ?? {}, p.body, p.meta ?? {});
    },
    script(source, packet, ctx) {
      const fn = compile(scripts, source, () => new Function('packet', 'ctx', `"use strict";\n${source}`) as never);
      const input = structuredClone(packet);
      const out = fn(input, { ...ctx });
      const result = out === undefined ? input : out;
      if (!result || typeof result !== 'object' || Array.isArray(result)) {
        throw new ScriptError('must return the packet (an object) or nothing');
      }
      const r = result as SimPacket;
      // Identity fields belong to the simulator, and headers stay strings.
      const headers: Record<string, string> = {};
      for (const [k, v] of Object.entries(r.headers ?? {})) headers[k.toLowerCase()] = String(v);
      try {
        return structuredClone({ ...r, id: packet.id, lane: packet.lane, headers });
      } catch {
        throw new ScriptError('returned a value that cannot be copied (a function or similar)');
      }
    },
  };
}
