// A chunk of its own, so Go's loader arrives only with the rules. Both files in
// generated/ are made by `make web-wasm` and are not committed.
import './generated/wasm_exec.js';
import url from './generated/board.wasm?url';
import { fetchModule, startRules, type Call } from '../src/web/rules';

export const loadRules = (): Promise<Call> => startRules((imports) => fetchModule(url, imports));
