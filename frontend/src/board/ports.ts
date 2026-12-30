// What the board needs from whatever it runs in: its port. The desktop's
// adapter is the Wails bindings as they are; the web's is src/web/host.ts.
import type { BoardSnapshot } from '../types';
import type { BoardBridge, ComponentBridge } from './store';

export interface BoardHost extends BoardBridge, ComponentBridge {
  /** The stored database, or empty data for a fresh one. */
  LoadBoardSnapshot(): Promise<BoardSnapshot>;
  /** Replaces it. "ok" or "error: …". */
  SaveBoardSnapshot(b64: string): Promise<string>;
  /** Moves it aside, for a session that could not open it. The notice to
   *  show, "" when there was none; rejects if it cannot move. */
  SetAsideBoardSnapshot(reason: string): Promise<string>;
}
