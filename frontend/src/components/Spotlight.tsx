import { For, Show, createEffect, createMemo, on, onMount } from 'solid-js';
import {
  projects, setSpotlightOpen,
  searchQuery, setSearchQuery,
  setSelectedId, setSelectedGroup, setHighlightedCmd,
  maximizedCmd, setMaximizedCmd, setActiveView, setAppMode,
} from '../store';
import { searchAllProjects, hasHooks } from '../lib/search';
import { runCommand } from '../lib/commands';
import { runKey } from '../lib/runKey';
import { commandName } from '../lib/commandName';
import { createListCursor } from '../lib/listCursor';
import type { CommandConfig } from '../types';
import { platform } from '../lib/platform';
import { onDialogKey } from '../lib/dialogs';

// Listed at most, so that a one-letter query does not render thousands of rows.
const LISTED = 50;

/**
 * macOS Spotlight-style global command palette. Searches every command of every
 * project — label, shell text, group, project name, and pre/post hook commands —
 * over a blurred backdrop.
 *
 * ↑ / ↓ move · ↵ reveal the command · ⌘↵ reveal and run · Esc close
 */
export default function Spotlight() {
  let inputRef: HTMLInputElement | undefined;
  let listRef: HTMLDivElement | undefined;

  const matches = createMemo(() => searchAllProjects(projects, searchQuery()));
  const results = createMemo(() => matches().slice(0, LISTED));

  const list = createListCursor(() => results().length, () => listRef);

  // Any new query starts from the top result.
  createEffect(on(searchQuery, list.reset));

  onMount(() => inputRef?.focus());

  function close() {
    setSpotlightOpen(false);
    setSearchQuery('');
  }

  /** Navigates to a command so its row is visible in the main panel. */
  function reveal(projectId: string, cmd: CommandConfig) {
    // A maximized terminal would hide whatever we reveal, unless it *is* the hit.
    if (maximizedCmd() && maximizedCmd() !== runKey(projectId, cmd.id)) setMaximizedCmd(null);
    // The row is only there in the runner's command view.
    setAppMode('commands');
    setActiveView('commands');
    setSelectedId(projectId);
    setSelectedGroup(cmd.group || 'All');
    setHighlightedCmd(cmd.id);
    close();
  }

  function activate(index: number, run: boolean) {
    const hit = results()[index];
    if (!hit) return;
    reveal(hit.projectId, hit.cmd);
    if (run) void runCommand(hit.cmd, hit.projectId);
  }

  function handleKeyDown(e: KeyboardEvent) {
    if (list.key(e)) return;
    switch (e.key) {
      case 'Escape':
        e.preventDefault();
        close();
        return;
      case 'Enter':
        e.preventDefault();
        activate(list.cursor(), e.metaKey || e.ctrlKey);
        return;
    }
  }

  function handleOverlayClick(e: MouseEvent) {
    if (e.target === e.currentTarget) close();
  }

  // Escape must work even when focus has left the input (e.g. after a click).
  let overlay: HTMLDivElement | undefined;
  onDialogKey(() => overlay, (e) => {
    if (e.key !== 'Escape') return;
    e.preventDefault();
    close();
  });

  return (
    <div id="spotlight-overlay" ref={overlay} onClick={handleOverlayClick} onMouseMove={list.track}>
      {/* A click on the panel keeps the typing, and ↑ ↓ ↵, in the field. */}
      <div id="spotlight-panel" onClick={() => inputRef?.focus()}>
        <div class="spotlight-search">
          <span class="spotlight-icon">⌕</span>
          <input
            ref={inputRef}
            id="spotlight-input"
            type="text"
            placeholder="Search commands, groups, hooks — all projects"
            autocomplete="off"
            spellcheck={false}
            value={searchQuery()}
            onInput={e => setSearchQuery(e.currentTarget.value)}
            onKeyDown={handleKeyDown}
          />
          <Show when={searchQuery()}>
            <span class="spotlight-count">
              {matches().length > LISTED ? `${LISTED} of ${matches().length}` : matches().length}
            </span>
          </Show>
        </div>

        <Show when={searchQuery().trim()}>
          <div class="spotlight-results" ref={listRef}>
            <For each={results()}>
              {(hit, i) => (
                <div
                  class="spotlight-row"
                  classList={{ selected: i() === list.cursor() }}
                  data-index={i()}
                  onMouseMove={e => list.point(e, i())}
                  onClick={e => activate(i(), e.metaKey || e.ctrlKey)}
                >
                  <div class="spotlight-row-main">
                    <span class="spotlight-row-label">{commandName(hit.cmd)}</span>
                    <span class="spotlight-row-cmd">{hit.cmd.command}</span>
                  </div>
                  <div class="spotlight-row-meta">
                    {/* Hooks are searched too, so flag rows that have them. */}
                    <Show when={hasHooks(hit.cmd)}>
                      <span class="spotlight-row-group">hooks</span>
                    </Show>
                    <span class="spotlight-row-project">{hit.projectName}</span>
                    <Show when={hit.cmd.group}>
                      <span class="spotlight-row-group">{hit.cmd.group}</span>
                    </Show>
                  </div>
                </div>
              )}
            </For>
            <Show when={results().length === 0}>
              <div class="spotlight-empty">No commands match “{searchQuery()}”</div>
            </Show>
          </div>
        </Show>

        <div class="spotlight-footer">
          <span><kbd>↑</kbd><kbd>↓</kbd> navigate</span>
          <span><kbd>↵</kbd> reveal</span>
          <span><kbd>{platform === 'mac' ? '⌘' : 'Ctrl'}</kbd><kbd>↵</kbd> run</span>
          <span><kbd>esc</kbd> close</span>
        </div>
      </div>
    </div>
  );
}
