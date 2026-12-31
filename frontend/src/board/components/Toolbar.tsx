import Checkbox from '../../components/Checkbox';
import { createSignal, Show } from 'solid-js';
import { customUsedBy } from '../catalog/custom';
import { catalogUses } from '../model/versions';
import { fillsByKind } from '../render/boxColors';
import { shifted, withMod } from '../../lib/platform';
import { useBoard } from './context';
import ArrangeMenu from './ArrangeMenu';
import ExportDialog from './ExportDialog';

export default function Toolbar(p: { onFind: () => void }) {
  const s = useBoard();
  const [warn, setWarn] = createSignal<{ id: string; label: string }[] | null>(null);
  const exportBoard = () => {
    // Stored versions travel in the file too.
    const used = customUsedBy(catalogUses(s.board()?.elements ?? []));
    if (used.length) setWarn(used);
    else void s.exportCurrent();
  };
  return (
    <div class="board-toolbar" role="toolbar">
      <div class="seg" role="group" aria-label="Mode">
        <button classList={{ on: s.mode() === 'view' }} onClick={() => s.setMode('view')} title="Click a box to open it">View</button>
        <button classList={{ on: s.mode() === 'edit' }} onClick={() => s.setMode('edit')} title="Click selects, double-click opens, drag moves">Edit</button>
      </div>
      <div class="seg" role="group" aria-label="View">
        <button
          classList={{ on: s.view() === 'levels' }}
          aria-pressed={s.view() === 'levels'}
          onClick={() => s.setView('levels')}
          title="One level at a time; click a box to open it"
        >⊟ Levels</button>
        <button
          classList={{ on: s.view() === 'birdseye' }}
          aria-pressed={s.view() === 'birdseye'}
          onClick={() => s.setView('birdseye')}
          title="Every level at once, each group framed round what is inside it (drag to rearrange in Edit mode; Esc goes back)"
        >⊞ Bird's-eye</button>
      </div>
      {/* Groups wrap as one, so a narrow window never splits a pair of tools. */}
      <div class="tool-group">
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
        <label class="fill-check" title="Fill every component with its own colour (containers stay unfilled); a box's own colour still wins. On by default in icon style">
          <Checkbox
            checked={fillsByKind(s.board())}
            onChange={(e) => s.edit({ type: 'setLook', fillComponents: e.currentTarget.checked })}
          />
          Use fill colour
        </label>
      </div>
      <div class="tool-group divided">
        <ArrangeMenu />
        <button class="icon-btn" onClick={p.onFind} aria-label="Find a component" title={`Find a component (${withMod('F')})`}>
          {/* Drawn: the ⌕ character is tiny beside the arrows. */}
          <svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true">
            <circle cx="6.5" cy="6.5" r="4.5" fill="none" stroke="currentColor" stroke-width="1.6" />
            <path d="M10 10 14 14" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" />
          </svg>
        </button>
        <button class="icon-btn" disabled={!s.focus() || s.view() === 'birdseye'} onClick={() => s.up()} title="Up a level (Esc)">↑</button>
        <button class="icon-btn" disabled={!s.canUndo()} onClick={() => s.undo()} title={`Undo (${withMod('Z')})`}>↶</button>
        <button class="icon-btn" disabled={!s.canRedo()} onClick={() => s.redo()} title={`Redo (${withMod(shifted('Z'))})`}>↷</button>
      </div>
      <div class="tool-group divided">
        <button class="text-btn" onClick={exportBoard} title="Export as YAML">Export</button>
      </div>
      <Show when={warn()}>
        {(w) => (
          <ExportDialog
            components={w()}
            onCancel={() => setWarn(null)}
            onExport={() => {
              setWarn(null);
              void s.exportCurrent();
            }}
          />
        )}
      </Show>
    </div>
  );
}
