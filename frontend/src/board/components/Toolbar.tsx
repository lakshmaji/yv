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
      <div class="seg" role="group" aria-label="Box style">
        <button
          classList={{ on: (s.board()?.nodeStyle ?? 'card') === 'card' }}
          aria-pressed={(s.board()?.nodeStyle ?? 'card') === 'card'}
          onClick={() => s.edit({ type: 'setNodeStyle', style: 'card' })}
          title="Boxes with the icon in the corner"
        >▭ Cards</button>
        <button
          classList={{ on: s.board()?.nodeStyle === 'icon' }}
          aria-pressed={s.board()?.nodeStyle === 'icon'}
          onClick={() => s.edit({ type: 'setNodeStyle', style: 'icon' })}
          title="Icons only, named underneath — like an AWS architecture diagram"
        >◈ Icons</button>
      </div>
      <button class="icon-btn" disabled={!s.focus()} onClick={() => s.up()} title="Up a level (Esc)">↑</button>
      <button class="icon-btn" disabled={!s.canUndo()} onClick={() => s.undo()} title={`Undo (${mod}Z)`}>↶</button>
      <button class="icon-btn" disabled={!s.canRedo()} onClick={() => s.redo()} title={`Redo (${mod}⇧Z)`}>↷</button>
      <button class="text-btn" onClick={() => void s.exportCurrent()} title="Export as YAML">Export</button>
    </div>
  );
}
