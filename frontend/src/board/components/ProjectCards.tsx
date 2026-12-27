// The cards of the project grid: a folder, a board, and a sample to start from.
import { createEffect, createMemo, createSignal, Show } from 'solid-js';
import type { Board } from '../../types';
import type { Folder } from '../db/folders';
import type { BoardSummary } from '../db/repo';
import { contentsLabel, contentsOf, subtree } from '../library/tree';
import { MAX_FIELD } from '../model/limits';
import { sampleBoard, SAMPLES, type SampleId } from '../sample';
import { useBoard } from './context';
import FolderIcon from './FolderIcon';
import RenameField from '../../components/RenameField';
import Thumbnail from './Thumbnail';

/** The stored board behind a card, read once the card shows. */
function useStored(id: () => string | undefined) {
  const s = useBoard();
  const [board, setBoard] = createSignal<Board | null>(null);
  createEffect(() => {
    const want = id();
    if (!want) return setBoard(null);
    // A plain signal, not a resource, so loading does not suspend the whole
    // tab; a card without its picture is all a failed read costs.
    void s.read(want).then(setBoard).catch(() => setBoard(null));
  });
  return board;
}

interface CardProps {
  renaming: boolean;
  onRename: () => void;
  onRenamed: (next: string | null) => void;
  onDuplicate: () => void;
  onDelete: () => void;
}

function Actions(p: { name: string; onRename: () => void; onDuplicate: () => void; onMove?: () => void; onDelete: () => void }) {
  return (
    <div class="card-actions">
      <button class="icon-btn" title="Rename" aria-label={`Rename ${p.name}`} onClick={p.onRename}>✎</button>
      <button class="icon-btn" title="Duplicate" aria-label={`Duplicate ${p.name}`} onClick={p.onDuplicate}>⧉</button>
      <Show when={p.onMove}>
        <button class="icon-btn" title="Move to another folder" aria-label={`Move ${p.name}`} onClick={() => p.onMove?.()}>→</button>
      </Show>
      <button class="icon-btn danger" title="Delete" aria-label={`Delete ${p.name}`} onClick={p.onDelete}>✕</button>
    </div>
  );
}

export function FolderCard(p: CardProps & { folder: Folder; onMove: () => void }) {
  const s = useBoard();
  const inside = () => new Set(subtree(s.folders(), p.folder.id).map((f) => f.id));
  // Its picture is its most recently edited board's; the list is in that order.
  const latest = createMemo(() => s.boards().find((b) => b.folderId !== null && inside().has(b.folderId))?.id);
  const board = useStored(latest);
  const meta = () => {
    const label = contentsLabel(contentsOf(s.folders(), s.boards(), p.folder.id));
    return label === 'nothing' ? 'Empty' : label;
  };
  const open = () => void s.openFolder(p.folder.id);
  return (
    <li class="card">
      <button class="card-open" aria-label={`Open ${p.folder.name}`} onClick={open}>
        <Show when={latest()} fallback={<span class="card-folder"><FolderIcon /></span>}>
          <Thumbnail board={board()} />
        </Show>
      </button>
      <div class="card-body">
        <Show
          when={p.renaming}
          fallback={<button class="card-name" onClick={open}><FolderIcon /><span>{p.folder.name}</span></button>}
        >
          <RenameField class="board-rename-input" name={p.folder.name} label="New folder name" maxLength={MAX_FIELD} onDone={p.onRenamed} />
        </Show>
        <span class="card-meta">{meta()}</span>
      </div>
      <Actions name={p.folder.name} onRename={p.onRename} onDuplicate={p.onDuplicate} onMove={p.onMove} onDelete={p.onDelete} />
    </li>
  );
}

export function BoardCard(p: CardProps & { board: BoardSummary; onMove: () => void }) {
  const s = useBoard();
  const stored = useStored(() => p.board.id);
  const open = () => void s.open(p.board.id);
  return (
    <li class="card">
      <button class="card-open" aria-label={`Open ${p.board.name}`} onClick={open}>
        <Thumbnail board={stored()} />
      </button>
      <div class="card-body">
        <Show when={p.renaming} fallback={<button class="card-name" onClick={open}><span>{p.board.name}</span></button>}>
          <RenameField class="board-rename-input" name={p.board.name} label="New board name" maxLength={MAX_FIELD} onDone={p.onRenamed} />
        </Show>
        <span class="card-meta">{p.board.elementCount} element{p.board.elementCount === 1 ? '' : 's'}</span>
      </div>
      <Actions name={p.board.name} onRename={p.onRename} onDuplicate={p.onDuplicate} onMove={p.onMove} onDelete={p.onDelete} />
    </li>
  );
}

const OPEN_SAMPLE: Record<SampleId, string> = { aws: 'Open the AWS sample', chat: 'Open the chat app sample' };

export function SampleCard(p: { id: SampleId }) {
  const s = useBoard();
  const board = sampleBoard(p.id);
  return (
    <li class="card sample-card">
      <div class="card-open"><Thumbnail board={board} /></div>
      <div class="card-body">
        <strong>{SAMPLES[p.id].label}</strong>
        <p class="card-meta">{board.description}</p>
        <button class="primary-btn" onClick={() => void s.createSample(p.id)}>{OPEN_SAMPLE[p.id]}</button>
      </div>
    </li>
  );
}
