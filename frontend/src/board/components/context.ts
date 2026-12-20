import { createContext, useContext } from 'solid-js';
import type { BoardStore } from '../store';

export const BoardContext = createContext<BoardStore>();

export function useBoard(): BoardStore {
  const s = useContext(BoardContext);
  if (!s) throw new Error('useBoard outside <BoardContext.Provider>');
  return s;
}
