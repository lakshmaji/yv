// The left panel between diagrams: Projects, then the open project's folders
// and boards. At home it lists the projects.
import { createSignal, For, Show } from 'solid-js';
import type { Folder } from '../db/folders';
import type { BoardSummary } from '../db/repo';
import { boardsIn, childFolders, folderPath } from '../library/tree';
import { MAX_FIELD } from '../model/limits';
import { useBoard } from './context';
import FolderIcon from './FolderIcon';
import NameForm from './NameForm';
import { BOARD_GOES, DeleteDialog } from './ProjectDialogs';
import RenameField from '../../components/RenameField';

const indent = (depth: number, extra = 0) => ({ 'padding-left': `${6 + depth * 14 + extra}px` });
/** Lines a board inside a folder up with the folder icons beside it, past their carets. */
const BESIDE_CARETS = 12;
export default function ProjectTree() {
  const s = useBoard();
  const [naming, setNaming] = createSignal<'folder' | 'board' | null>(null);
  const [deleting, setDeleting] = createSignal<BoardSummary | null>(null);
  const [renaming, setRenaming] = createSignal<string | null>(null);
  const [closed, setClosed] = createSignal<ReadonlySet<string>>(new Set());
  const project = () => folderPath(s.folders(), s.folder())[0];
  const toggle = (id: string) => {
    const next = new Set(closed());
    if (!next.delete(id)) next.add(id);
    setClosed(next);
  };

  const name = (text: string) => {
    const kind = naming();
    setNaming(null);
    void (kind === 'board' ? s.create(text) : s.createFolder(text));
  };

  const BoardRow = (p: { board: BoardSummary; depth: number; extra?: number }) => (
    <li style={indent(p.depth, p.extra)}>
      <Show
        when={renaming() === p.board.id}
        fallback={
          <>
            <button
              class="board-item"
              onClick={() => void s.open(p.board.id)}
              onDblClick={() => setRenaming(p.board.id)}
              title={p.board.description ? `${p.board.description}\n\nDouble-click to rename` : 'Double-click to rename'}
            >
              <span class="board-item-name">{p.board.name}</span>
              <span class="board-item-meta">{p.board.elementCount}</span>
            </button>
            <button class="icon-btn board-rename" title="Rename board" aria-label={`Rename ${p.board.name}`} onClick={() => setRenaming(p.board.id)}>✎</button>
          </>
        }
      >
        <RenameField
          class="board-rename-input"
          name={p.board.name}
          label="New board name"
          maxLength={MAX_FIELD}
          onDone={(next) => {
            setRenaming(null);
            if (next) void s.rename(p.board.id, next);
          }}
        />
      </Show>
      <button class="icon-btn danger board-delete" title="Delete board" aria-label={`Delete ${p.board.name}`} onClick={() => setDeleting(p.board)}>✕</button>
    </li>
  );

  const FolderRow = (p: { folder: Folder; depth: number; expands?: boolean }) => (
    <li classList={{ active: s.folder() === p.folder.id }} style={indent(p.depth)}>
      <Show when={p.expands}>
        <button
          class="tree-caret"
          aria-expanded={!closed().has(p.folder.id)}
          aria-label={`${closed().has(p.folder.id) ? 'Expand' : 'Collapse'} ${p.folder.name}`}
          onClick={() => toggle(p.folder.id)}
        >
          {closed().has(p.folder.id) ? '▸' : '▾'}
        </button>
      </Show>
      <button class="tree-folder" title={p.folder.name} onClick={() => void s.openFolder(p.folder.id)}>
        <FolderIcon />
        <span class="tree-name">{p.folder.name}</span>
      </button>
    </li>
  );

  /** A folder, and unless collapsed, what is in it. */
  const Branch = (p: { folder: Folder; depth: number }) => (
    <>
      <FolderRow folder={p.folder} depth={p.depth} expands />
      <Show when={!closed().has(p.folder.id)}>
        <For each={childFolders(s.folders(), p.folder.id)}>{(f) => <Branch folder={f} depth={p.depth + 1} />}</For>
        <For each={boardsIn(s.boards(), p.folder.id)}>{(b) => <BoardRow board={b} depth={p.depth + 1} extra={BESIDE_CARETS} />}</For>
      </Show>
    </>
  );

  return (
    <section class="board-list" aria-label="Boards">
      <header class="panel-head">
        <button class="tree-home" classList={{ current: s.folder() === null }} onClick={() => void s.openFolder(null)}>
          Projects
        </button>
        <span class="panel-actions">
          <Show
            when={project()}
            fallback={<button class="icon-btn" title="New project" aria-label="New project" onClick={() => setNaming('folder')}>＋</button>}
          >
            <button class="icon-btn" title="New folder" aria-label="New folder" onClick={() => setNaming('folder')}><FolderIcon /></button>
            <button class="icon-btn" title="New board" aria-label="New board" onClick={() => setNaming('board')}>＋</button>
          </Show>
          <button class="icon-btn" title="Import a board file" aria-label="Import a board file" onClick={() => void s.importFile()}>⇪</button>
        </span>
      </header>
      <Show when={naming()} keyed>
        {(kind) => (
          <NameForm
            label={kind === 'board' ? 'Board name' : s.folder() ? 'Folder name' : 'Project name'}
            onSubmit={name}
            onCancel={() => setNaming(null)}
          />
        )}
      </Show>
      <ul>
        <Show
          when={project()}
          fallback={
            <>
              <For each={childFolders(s.folders(), null)}>{(f) => <FolderRow folder={f} depth={0} />}</For>
              <For each={boardsIn(s.boards(), null)}>{(b) => <BoardRow board={b} depth={0} />}</For>
            </>
          }
        >
          {(p) => <Branch folder={p()} depth={0} />}
        </Show>
      </ul>
      <Show when={deleting()} keyed>
        {(doomed) => (
          <DeleteDialog
            name={doomed.name}
            detail={BOARD_GOES}
            onConfirm={() => { setDeleting(null); void s.remove(doomed.id); }}
            onCancel={() => setDeleting(null)}
          />
        )}
      </Show>
    </section>
  );
}
