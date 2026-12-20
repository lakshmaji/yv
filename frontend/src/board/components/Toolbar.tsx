import { useBoard } from './context';

export default function Toolbar() {
  const s = useBoard();
  const mac = typeof navigator !== 'undefined' && /Mac/.test(navigator.platform);
  const mod = mac ? '⌘' : 'Ctrl+';
  return (
    <div class="board-toolbar" role="toolbar">
      <div class="seg" role="group" aria-label="Mode">
        <button classList={{ on: s.mode() === 'view' }} onClick={() => s.setMode('view')} title="Click a box to open it">View</button>
        <button classList={{ on: s.mode() === 'edit' }} onClick={() => s.setMode('edit')} title="Click selects, double-click opens, drag moves">Edit</button>
      </div>
      <button class="icon-btn" disabled={!s.focus()} onClick={() => s.up()} title="Up a level (Esc)">↑</button>
      <button class="icon-btn" disabled={!s.canUndo()} onClick={() => s.undo()} title={`Undo (${mod}Z)`}>↶</button>
      <button class="icon-btn" disabled={!s.canRedo()} onClick={() => s.redo()} title={`Redo (${mod}⇧Z)`}>↷</button>
      <button class="text-btn" onClick={() => void s.exportCurrent()} title="Export as YAML">Export</button>
    </div>
  );
}
