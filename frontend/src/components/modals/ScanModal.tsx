import Checkbox from '../Checkbox';
import { createEffect, createMemo, createSignal, For, on, Show } from 'solid-js';
import {
  appSettings, scanHits, setScanHits, scanModalOpen, setScanModalOpen, setProjects,
} from '../../store';
import { stopRemoved } from '../../lib/projectEdits';
import { go } from '../../wails';
import { shortenPath, countOf } from '../../lib/utils';
import { notify } from '../../lib/notify';
import { createArming } from '../../lib/createArming';
import { takeFocus } from '../../lib/takeFocus';
import { commandName } from '../../lib/commandName';
import { defaultSelection, needsDecision, onePerProject, ordered, runsElsewhere, sameProject, toggled, usable } from '../../lib/scanList';
import type { ImportRecord, ScanHit } from '../../types';

export default function ScanModal() {
  const [root, setRoot] = createSignal('');
  const [hits, setHits] = createSignal<ScanHit[]>([]);
  const [selected, setSelected] = createSignal<Set<string>>(new Set());
  const [expanded, setExpanded] = createSignal<Set<string>>(new Set());
  const [scanning, setScanning] = createSignal(false);
  const [busy, setBusy] = createSignal(false);
  const [notice, setNotice] = createSignal('');
  const [error, setError] = createSignal('');
  const [history, setHistory] = createSignal<ImportRecord[]>([]);
  const [showHistory, setShowHistory] = createSignal(false);
  const [showUnchanged, setShowUnchanged] = createSignal(false);
  // True when the dialog opened by itself with results the background job
  // found, which is a different situation from the user going looking.
  const [prompted, setPrompted] = createSignal(false);
  // Only the latest scan's answer is shown: a slow one for a folder since
  // changed, or for a dialog since closed, must not replace it.
  let scanTicket = 0;
  // Opening by itself, the dialog can put Import under a click on its way.
  const { armed, arm } = createArming();

  // `on` rather than a bare effect: the body reads scanHits(), and
  // importSelected clears it — so a plain effect would re-enter here the moment
  // an import finished, fire a fresh scan, and repaint the list the user had
  // just dealt with. Only the open/closed transition should set this up.
  createEffect(on(scanModalOpen, (open) => {
    if (!open) return;

    arm();
    const pending = scanHits();
    const dir = appSettings().scanDir || '';
    setRoot(dir);
    setHits(ordered(pending));
    setSelected(defaultSelection(ordered(pending)));
    setExpanded(new Set<string>());
    setPrompted(pending.length > 0);
    setNotice('');
    setError('');
    setShowHistory(false);
    setShowUnchanged(false);
    scanTicket++;
    setScanning(false);
    void refreshHistory();

    // Opened by hand with a folder configured: scan straight away. The dialog
    // exists to show results, so making the user press Rescan to see any is a
    // step with no decision in it.
    if (!pending.length && dir) void rescan(dir);
  }));

  async function refreshHistory() {
    try {
      setHistory(await go.GetImportHistory(50));
    } catch {
      /* The history is context, never the point — a failure here is not worth
         a message over the decision the user came to make. */
    }
  }

  async function rescan(override?: string) {
    const dir = (override ?? root()).trim();
    if (!dir) {
      setError('Choose a folder to scan.');
      return;
    }
    setScanning(true);
    setError('');
    setNotice('');
    const ticket = ++scanTicket;
    try {
      const res = await go.ScanForConfigs(dir);
      if (ticket !== scanTicket) return;
      const found = ordered(res.hits || []);
      setHits(found);
      setSelected(defaultSelection(found));
      setPrompted(false);
      if (res.truncated) setError(res.truncated);
      else if (!res.hits?.length) setNotice(`No yv.yaml files under ${dir}.`);
    } catch (e) {
      if (ticket === scanTicket) setError(e instanceof Error ? e.message : String(e));
    } finally {
      if (ticket === scanTicket) setScanning(false);
    }
  }

  async function browse() {
    const dir = await go.PickFolder();
    if (!dir) return; // cancelled
    setRoot(dir);
    void rescan(dir);
  }

  function toggleExpanded(path: string) {
    const next = new Set(expanded());
    next.has(path) ? next.delete(path) : next.add(path);
    setExpanded(next);
  }

  const pending = createMemo(() => hits().filter(needsDecision));
  const unchanged = createMemo(() => hits().filter((h) => !needsDecision(h)));
  const selectable = createMemo(() => pending().filter(usable));

  function selectAll() {
    setSelected(onePerProject(selectable()));
  }
  function selectNone() {
    setSelected(new Set<string>());
  }

  async function importSelected() {
    const paths = [...selected()];
    setBusy(true);
    setError('');
    try {
      if (paths.length) {
        const msg = await go.ApplyScanned(paths);
        if (msg.startsWith('error:')) {
          setError(msg);
          return;
        }
        // The dialog closes below. A file that could not be imported is told
        // in a message of its own; the ones that landed are in the sidebar.
        if (msg.includes(' failed: ')) notify(msg);
        setProjects(await go.LoadProjects() as any);
        // An import replaces a project, so a running command may be gone from it.
        await stopRemoved();
      }

      // Every row that was shown counts as answered, ticked or not: declining
      // is a decision, and re-asking about it every few hours is how a prompt
      // stops being read. Only reached from this button — dismissing the dialog
      // marks nothing, so an unanswered prompt comes back.
      await go.MarkScanSeen(hits());
      setScanHits([]);

      // Closing is the point: the decision has been made, and leaving the same
      // list on screen afterwards reads as though nothing happened. The result
      // is in the sidebar, and Recent imports has the receipt.
      close();
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  }

  function close() {
    setScanModalOpen(false);
  }

  const title = () => {
    if (!prompted()) return 'Scan for yv.yaml';
    const n = hits().length;
    return `${n} project ${n === 1 ? 'config' : 'configs'} found`;
  };

  return (
    <Show when={scanModalOpen()}>
      <div class="modal-overlay" onClick={(e) => e.target === e.currentTarget && close()}>
        <div class="modal-box scan-modal" tabindex="-1" ref={takeFocus}>
          <div class="modal-title">{title()}</div>
          <Show when={prompted() && root()}>
            <div class="scan-subtitle">in {root()}</div>
          </Show>

          <Show when={!prompted()}>
            <div class="scan-root-row">
              <span class="scan-root-label">Folder</span>
              <span class="scan-root-path" title={root() || undefined}>
                {root() ? shortenPath(root(), 4) : 'Not set'}
              </span>
              <button onClick={browse}>Browse…</button>
              <button onClick={() => rescan()} disabled={scanning() || !root()}>
                {scanning() ? 'Scanning…' : 'Rescan'}
              </button>
            </div>
          </Show>

          <Show when={pending().length > 0}>
            <div class="scan-toolbar">
              <div class="scan-toolbar-actions">
                <button onClick={selectAll} disabled={!selectable().length}>Select all</button>
                <button onClick={selectNone} disabled={!selected().size}>Select none</button>
              </div>
              <span class="scan-count">{selected().size} of {pending().length} selected</span>
            </div>
          </Show>

          <div class="scan-list">
            <For each={pending()}>
              {(hit) => (
                <div class={'scan-hit' + (hit.error ? ' broken' : '')}>
                  <div class="scan-hit-main">
                    <Checkbox
                      disabled={!usable(hit)}
                      checked={selected().has(hit.path)}
                      onChange={() => setSelected(toggled(selected(), hit, pending()))}
                    />
                    <div class="scan-hit-body" onClick={() => usable(hit) && toggleExpanded(hit.path)}>
                      <div class="scan-hit-head">
                        <span class="scan-hit-name">
                          {hit.project?.name || hit.project?.id || 'unreadable'}
                        </span>
                        <Show
                          when={!hit.error}
                          fallback={<span class="scan-badge err">cannot import</span>}
                        >
                          <span class={'scan-badge ' + (hit.exists ? 'replace' : 'new')}>
                            {hit.exists ? 'replace' : 'new'}
                          </span>
                          <span class="scan-hit-count">
                            {hit.exists && `${hit.existingCommands ?? 0} → `}
                            {countOf(hit.project.commands?.length ?? 0, 'command')}
                          </span>
                          <Show when={hit.dropped}>
                            <span class="scan-hit-dropped">{hit.dropped} skipped</span>
                          </Show>
                        </Show>
                      </div>
                      <div class="scan-hit-path" title={hit.path}>{shortenPath(hit.path)}</div>
                      <Show when={sameProject(hit, pending())[0]}>
                        {(other) => (
                          <div class="scan-hit-same">Same project as {shortenPath(other().path)}: only one can be imported.</div>
                        )}
                      </Show>
                      <Show when={hit.error}>
                        <div class="scan-hit-error">{hit.error}</div>
                      </Show>
                    </div>
                    <Show when={usable(hit)}>
                      <button
                        class="scan-expand"
                        onClick={() => toggleExpanded(hit.path)}
                        title="Show the commands this file defines"
                      >
                        {expanded().has(hit.path) ? '▾' : '▸'}
                      </button>
                    </Show>
                  </div>

                  {/* The preview is the point of the prompt: a yv.yaml carries
                      shell commands written by whoever wrote the repo, and
                      agreeing to them unread is the thing being avoided. */}
                  <Show when={expanded().has(hit.path)}>
                    <div class="scan-preview">
                      <For each={hit.project.commands || []}>
                        {(cmd) => (
                          <div class="scan-cmd">
                            <div class="scan-cmd-head">
                              <span class="scan-cmd-label">{commandName(cmd)}</span>
                              <Show when={cmd.group}>
                                <span class="scan-cmd-group">{cmd.group}</span>
                              </Show>
                            </div>
                            <code class="scan-cmd-text">{cmd.command}</code>
                            <Show when={runsElsewhere(hit, cmd)}>
                              {(at) => (
                                <div class="scan-cmd-dir" classList={{ outside: at().outside }}>runs in {at().dir}</div>
                              )}
                            </Show>
                            <Show when={cmd.preCommands?.length}>
                              <For each={cmd.preCommands}>
                                {(pre) => (
                                  <code class="scan-cmd-text hook">
                                    <span class="scan-hook-tag">before</span> {pre}
                                  </code>
                                )}
                              </For>
                            </Show>
                            <Show when={cmd.postCommands?.length}>
                              <For each={cmd.postCommands}>
                                {(post) => (
                                  <code class="scan-cmd-text hook">
                                    <span class="scan-hook-tag">after</span> {post.command}
                                  </code>
                                )}
                              </For>
                            </Show>
                          </div>
                        )}
                      </For>
                    </div>
                  </Show>
                </div>
              )}
            </For>

            <Show when={!pending().length}>
              <div class="scan-empty">
                {!root()
                  ? 'Choose a folder to search for yv.yaml files.'
                  : unchanged().length
                    ? `Everything is up to date — ${unchanged().length} ${unchanged().length === 1 ? 'config is' : 'configs are'} already imported and unchanged.`
                    : 'No yv.yaml files found in this folder.'}
              </div>
            </Show>
          </div>

          {/* Out of the way rather than gone. Re-importing an identical file
              does nothing, so these are not decisions and do not belong in the
              list above — but "my project is missing" is answered by seeing it
              sitting here, found and current. Same disclosure as the history
              below it rather than a new tab. */}
          <Show when={unchanged().length}>
            <div class="scan-aside">
              <button class="scan-history-toggle" onClick={() => setShowUnchanged(!showUnchanged())}>
                {showUnchanged() ? '▾' : '▸'} Unchanged ({unchanged().length})
              </button>
              <Show when={showUnchanged()}>
                <div class="scan-history-list">
                  <For each={unchanged()}>
                    {(hit) => (
                      <div class="scan-quiet-row">
                        <span class="scan-quiet-name">
                          {hit.project?.name || hit.project?.id || 'unreadable'}
                        </span>
                        <span class="scan-history-path" title={hit.path}>
                          {shortenPath(hit.path)}
                        </span>
                      </div>
                    )}
                  </For>
                </div>
              </Show>
            </div>
          </Show>

          <div class="scan-history">
            <button class="scan-history-toggle" onClick={() => setShowHistory(!showHistory())}>
              {showHistory() ? '▾' : '▸'} Recent imports ({history().length})
            </button>
            <Show when={showHistory()}>
              <div class="scan-history-list">
                <For each={history()}>
                  {(rec) => (
                    <div class="scan-history-row">
                      <span class="scan-history-at">{rec.at?.slice(0, 16).replace('T', ' ')}</span>
                      <span class="scan-history-action">{rec.action}</span>
                      <span class="scan-history-name">{rec.projectName || rec.projectId}</span>
                      <span class="scan-history-path" title={rec.path}>
                        {rec.path ? shortenPath(rec.path) : rec.source}
                      </span>
                    </div>
                  )}
                </For>
                <Show when={!history().length}>
                  <div class="scan-empty">Nothing imported yet.</div>
                </Show>
              </div>
            </Show>
          </div>

          <Show when={error()}><div class="scan-error">{error()}</div></Show>
          <Show when={notice()}><div class="scan-notice">{notice()}</div></Show>

          <div class="modal-footer">
            <button class="btn-cancel" type="button" onClick={close}>
              {prompted() ? 'Not now' : 'Close'}
            </button>
            <button
              class="btn-primary"
              type="button"
              onClick={importSelected}
              disabled={busy() || !armed() || !pending().length}
            >
              {busy()
                ? 'Importing…'
                : selected().size
                  ? `Import ${selected().size} project${selected().size === 1 ? '' : 's'}`
                  : 'Skip all'}
            </button>
          </div>
        </div>
      </div>
    </Show>
  );
}
