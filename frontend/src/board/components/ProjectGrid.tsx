// The centre column with no board open: the projects at home, or a folder's
// sub-folders and boards. An empty folder offers the samples.
import { createSignal, For, Show } from 'solid-js';
import { boardsIn, childFolders, contentsLabel, contentsOf, destinations, folderDestinations } from '../library/tree';
import { useBoard } from './context';
import NameForm from './NameForm';
import { BoardCard, FolderCard, SampleCard } from './ProjectCards';
import { DeleteDialog, MoveDialog } from './ProjectDialogs';

type Asked = { kind: 'folder' | 'board'; id: string; name: string };

export default function ProjectGrid() {
  const s = useBoard();
  const folder = () => s.folders().find((f) => f.id === s.folder());
  const folders = () => childFolders(s.folders(), s.folder());
  const boards = () => boardsIn(s.boards(), s.folder());
  const nothingYet = () => !folder() && !folders().length && !boards().length;
  const [naming, setNaming] = createSignal<'folder' | 'board' | null>(null);
  const [renaming, setRenaming] = createSignal<string | null>(null);
  const [deleting, setDeleting] = createSignal<Asked | null>(null);
  const [moving, setMoving] = createSignal<Asked | null>(null);

  const name = (text: string) => {
    const kind = naming();
    setNaming(null);
    void (kind === 'board' ? s.create(text) : s.createFolder(text));
  };

  // A copy is usually the start of a new version, so it asks for its name.
  const duplicate = async (kind: Asked['kind'], id: string) => {
    const copy = await (kind === 'folder' ? s.duplicateFolder(id) : s.duplicateBoard(id));
    if (copy) setRenaming(copy);
  };

  const renamed = (kind: Asked['kind'], id: string, next: string | null) => {
    setRenaming(null);
    if (next) void (kind === 'folder' ? s.renameFolder(id, next) : s.rename(id, next));
  };

  const detail = (a: Asked) => {
    if (a.kind === 'board') return 'Its boxes, connections, workflows and replay runs go with it.';
    const label = contentsLabel(contentsOf(s.folders(), s.boards(), a.id));
    return label === 'nothing' ? 'It is empty.' : `It holds ${label}, and they go with it.`;
  };

  const confirmed = (a: Asked) => {
    setDeleting(null);
    void (a.kind === 'folder' ? s.removeFolder(a.id) : s.remove(a.id));
  };

  const targets = (a: Asked) =>
    a.kind === 'folder'
      ? folderDestinations(s.folders(), a.id)
      : destinations(s.folders(), s.boards().find((b) => b.id === a.id)?.folderId ?? null);
  const moved = (a: Asked, to: string | null) => {
    setMoving(null);
    if (a.kind === 'folder') void s.moveFolder(a.id, to);
    else if (to !== null) void s.moveBoard(a.id, to);
  };

  const nameForm = () => (
    <Show when={naming()} keyed>
      {(kind) => (
        <NameForm
          label={kind === 'board' ? 'Board name' : folder() ? 'Folder name' : 'Project name'}
          onSubmit={name}
          onCancel={() => setNaming(null)}
        />
      )}
    </Show>
  );

  return (
    <div class="projects">
      {/* With nothing yet, the welcome is the heading and asks for the name itself. */}
      <Show when={!nothingYet()}>
        <header class="projects-head">
          <h2>{folder()?.name ?? 'Projects'}</h2>
          <span class="projects-actions">
            <button class="text-btn" onClick={() => setNaming('folder')}>{folder() ? '+ New folder' : '+ New project'}</button>
            <Show when={folder()}>
              <button class="text-btn" onClick={() => setNaming('board')}>+ New board</button>
            </Show>
            <button class="text-btn" onClick={() => void s.importFile()}>⇪ Import</button>
          </span>
        </header>
        {nameForm()}
      </Show>

      <Show when={nothingYet()}>
        <div class="board-welcome">
          <h2>Design a system, then replay requests through it</h2>
          <p>
            Start from the top: people and systems. Open any box to design what is inside it — containers,
            components, code — and connect the pieces that talk. Then define a workflow and watch a request
            travel through gateways, load balancers, pods, caches, queues and identity providers, one packet
            at a time.
          </p>
          <p>Create a project to keep your boards in, or open a sample to see a request replayed.</p>
          <Show when={!naming()} fallback={nameForm()}>
            <span class="projects-actions">
              <button class="primary-btn" onClick={() => setNaming('folder')}>Create project</button>
              <button class="text-btn" onClick={() => void s.importFile()}>⇪ Import a board file</button>
            </span>
          </Show>
        </div>
        <ul class="card-grid">
          <SampleCard id="aws" />
          <SampleCard id="chat" />
        </ul>
      </Show>

      <Show when={!nothingYet()}>
        <ul class="card-grid">
          {/* Keyed on ids, so a refresh keeps each card and its picture. */}
          <For each={folders().map((f) => f.id)}>
            {(id) => (
              <Show when={s.folders().find((f) => f.id === id)}>
                {(f) => (
                  <FolderCard
                    folder={f()}
                    renaming={renaming() === id}
                    onRename={() => setRenaming(id)}
                    onRenamed={(next) => renamed('folder', id, next)}
                    onDuplicate={() => void duplicate('folder', id)}
                    onMove={() => setMoving({ kind: 'folder', id, name: f().name })}
                    onDelete={() => setDeleting({ kind: 'folder', id, name: f().name })}
                  />
                )}
              </Show>
            )}
          </For>
          <For each={boards().map((b) => b.id)}>
            {(id) => (
              <Show when={s.boards().find((b) => b.id === id)}>
                {(b) => (
                  <BoardCard
                    board={b()}
                    renaming={renaming() === id}
                    onRename={() => setRenaming(id)}
                    onRenamed={(next) => renamed('board', id, next)}
                    onDuplicate={() => void duplicate('board', id)}
                    onMove={() => setMoving({ kind: 'board', id, name: b().name })}
                    onDelete={() => setDeleting({ kind: 'board', id, name: b().name })}
                  />
                )}
              </Show>
            )}
          </For>
          <Show when={folder() && !boards().length}>
            <li class="card">
              <button class="card-blank" onClick={() => setNaming('board')}><span aria-hidden="true">＋</span>Blank board</button>
            </li>
            <SampleCard id="aws" />
            <SampleCard id="chat" />
          </Show>
        </ul>
      </Show>

      <Show when={folder() && boards().length}>
        <p class="sample-row muted small">
          Add a sample:
          <button class="text-btn" onClick={() => void s.createSample('aws')}>+ AWS sample</button>
          <button class="text-btn" onClick={() => void s.createSample('chat')}>+ Chat sample</button>
        </p>
      </Show>

      <Show when={deleting()} keyed>
        {(a) => <DeleteDialog name={a.name} detail={detail(a)} onConfirm={() => confirmed(a)} onCancel={() => setDeleting(null)} />}
      </Show>
      <Show when={moving()} keyed>
        {(a) => <MoveDialog name={a.name} destinations={targets(a)} onMove={(to) => moved(a, to)} onCancel={() => setMoving(null)} />}
      </Show>
    </div>
  );
}
