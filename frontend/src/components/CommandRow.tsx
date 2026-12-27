import { Show, createMemo, createEffect, createSignal, onCleanup } from 'solid-js';
import {
  getCmdState, updateCmdState, setEditingCmd, setPreviewingCmd, resourceStats, highlightedCmd,
  maximizedCmd, setMaximizedCmd, selectedProject, rowKey,
} from '../store';
import { go } from '../wails';
import { escHtml, formatBytes } from '../lib/utils';
import { runCommand } from '../lib/commands';
import { commandName } from '../lib/commandName';
import Terminal from './Terminal';
import type { CommandConfig } from '../types';

interface CommandRowProps {
  cmd: CommandConfig;
}

export default function CommandRow(props: CommandRowProps) {
  const key = () => rowKey(props.cmd.id);
  const state = () => getCmdState(key());

  const isMaximized = () => maximizedCmd() === key();

  // Run opens the output below the row, out of sight near the bottom of the
  // list, so the row is kept in view while its output first fills it.
  let rowRef: HTMLDivElement | undefined;
  const [revealing, setRevealing] = createSignal(false);
  createEffect(() => {
    if (!revealing()) return;
    const s = state();
    rowRef?.scrollIntoView?.({ block: 'nearest' });
    // Enough to fill the box: after that the list is the user's to move.
    if (s.lines.length >= 20 || !s.running) setRevealing(false);
  });
  createEffect(() => {
    if (!revealing()) return;
    const stop = () => setRevealing(false);
    window.addEventListener('wheel', stop, { passive: true });
    onCleanup(() => window.removeEventListener('wheel', stop));
  });

  const rowClass = createMemo(() => {
    const s = state();
    let cls = 'cmd-row';
    if (isMaximized()) cls += ' maximized';
    if (!s.collapsed && s.lines.length) cls += ' expanded';
    if (s.running) {
      cls += ' running';
      if (s.stopped) cls += ' stopping';
    } else if (s.exitCode !== null) {
      if (s.exitCode === 0) cls += ' done-ok';
      else if (s.stopped) cls += ' done-stopped';
      else cls += ' done-err';
    }
    // Flash the row when it was just revealed from Spotlight.
    if (highlightedCmd() === props.cmd.id) cls += ' revealed';
    return cls;
  });

  // Scroll a Spotlight-revealed row into view once it is rendered.
  createEffect(() => {
    if (highlightedCmd() !== props.cmd.id) return;
    document.getElementById(`row-${props.cmd.id}`)
      ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  });

  function handleToggle(e: MouseEvent) {
    if ((e.target as HTMLElement).closest('.cmd-actions')) return;
    // Collapsing while maximized would leave an empty full-screen shell.
    if (isMaximized()) return;
    const s = state();
    updateCmdState(key(), { collapsed: !s.collapsed });
  }

  function handleMaximize(e: MouseEvent) {
    e.stopPropagation();
    setMaximizedCmd(isMaximized() ? null : key());
  }

  function handleRun(e: MouseEvent) {
    e.stopPropagation();
    const project = selectedProject();
    if (!project) return;
    void runCommand(props.cmd, project.id);
    setRevealing(true);
  }

  async function handleStop(e: MouseEvent) {
    e.stopPropagation();
    const run = key();
    updateCmdState(run, s => ({ ...s, stopped: true }));
    if (props.cmd.interactive) go.SendInput(run, '\x03');
    const result = await go.StopCommand(run);
    if (result === 'not running') {
      updateCmdState(run, s => ({
        ...s,
        running: false,
        collapsed: true,
        exitCode: -1,
      }));
    }
  }

  function handleDismiss(e: MouseEvent) {
    e.stopPropagation();
    updateCmdState(key(), { collapsed: true });
  }

  function handleEdit(e: MouseEvent) {
    e.stopPropagation();
    setEditingCmd(props.cmd.id);
  }

  function handlePreview(e: MouseEvent) {
    e.stopPropagation();
    setPreviewingCmd(props.cmd.id);
  }

  const cmdStats = createMemo(() => resourceStats().get(key()));

  const preCount = () => props.cmd.preCommands?.length || 0;
  const postCount = () => props.cmd.postCommands?.length || 0;

  const hookBadge = createMemo(() => {
    const pre = preCount();
    const post = postCount();
    if (pre && post) return `${pre} pre · ${post} post`;
    if (pre) return `${pre} pre hook${pre > 1 ? 's' : ''}`;
    if (post) return `${post} post hook${post > 1 ? 's' : ''}`;
    return '';
  });

  return (
    <div ref={rowRef} class={rowClass()} id={`row-${props.cmd.id}`}>
      <div class="cmd-header" onClick={handleToggle}>
        <span class="chevron">▶</span>
        <span class="cmd-spinner"><span class="loader"></span></span>
        <span class="cmd-label" title={commandName(props.cmd)}>{commandName(props.cmd)}</span>
        <span class="cmd-snippet" title={props.cmd.command}>{props.cmd.command}</span>
        <Show when={hookBadge()}>
          <span class="pre-count-badge">{hookBadge()}</span>
        </Show>
        <Show when={state().running && cmdStats()}>
          {(s) => (
            <span class="cmd-resource-badge">
              {formatBytes(s().rss)} · {s().cpu.toFixed(1)}%
            </span>
          )}
        </Show>
        <Show when={state().collapsed && state().lines.length > 0}>
          <span class="line-hint">
            {(state().lines.length + state().trimmedCount).toLocaleString()} lines
          </span>
        </Show>
        <div class="cmd-actions">
          <button
            class="maximize-btn"
            title={isMaximized() ? 'Restore (Esc)' : 'Maximize terminal'}
            onClick={handleMaximize}
          >
            {isMaximized() ? '⤡' : '⤢'}
          </button>
          <button class="edit-btn" title="Edit command" onClick={handleEdit}>✎</button>
          <button class="dismiss-btn" onClick={handleDismiss}>✕ Dismiss</button>
          <Show when={props.cmd.description}>
            <button class="preview-btn" title="Preview description" onClick={handlePreview}>ⓘ</button>
          </Show>
          <button class="run-btn" onClick={handleRun}>▶ Run</button>
          <button class="stop-btn" onClick={handleStop}>
            <Show when={state().running && state().stopped} fallback={<>■ Stop</>}>
              <span class="stop-spin"></span>Stopping…
            </Show>
          </button>
        </div>
      </div>
      <Terminal cmd={props.cmd} />
    </div>
  );
}
