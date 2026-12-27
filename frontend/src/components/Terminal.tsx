import { For, Show, createEffect, createSignal, onCleanup, onMount } from 'solid-js';
import { getCmdState, updateCmdState, rowKey } from '../store';
import { go, runtime } from '../wails';
import { lineClass } from '../lib/utils';
import { createFollow } from '../lib/followEnd';
import { exitBadge } from '../lib/exitBadge';
import { notify } from '../lib/notify';
import type { CommandConfig } from '../types';

interface TerminalProps {
  cmd: CommandConfig;
}

export default function Terminal(props: TerminalProps) {
  let outputRef: HTMLDivElement | undefined;
  const follow = createFollow(() => outputRef);
  const key = () => rowKey(props.cmd.id);
  const state = () => getCmdState(key());

  createEffect(() => {
    if (state().lines.length === 0) follow.restart();
    else follow.grew();
  });

  // Maximizing, restoring and opening the row change what the box shows.
  onMount(() => {
    if (typeof ResizeObserver !== 'function' || !outputRef) return;
    const observer = new ResizeObserver(() => follow.resized());
    observer.observe(outputRef);
    onCleanup(() => observer.disconnect());
  });

  const [copied, setCopied] = createSignal(false);
  let copiedTimer: ReturnType<typeof setTimeout> | undefined;
  onCleanup(() => clearTimeout(copiedTimer));

  async function handleCopy() {
    if (!(await runtime.ClipboardSetText(state().lines.join('\n')))) {
      notify('Could not copy the output.');
      return;
    }
    setCopied(true);
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => setCopied(false), 1500);
  }

  function handleClear() {
    const empty = { lines: [], trimmedCount: 0 };
    // A run still going stays open, and a Stop still waiting still counts; an
    // ended one is put away, badge and all.
    updateCmdState(key(), state().running ? empty : { ...empty, exitCode: null, stopped: false, collapsed: true });
  }

  function handleStdinKeydown(e: KeyboardEvent) {
    const input = e.target as HTMLInputElement;
    // Ctrl with a letter, which Caps Lock gives in capitals. With Shift it is
    // the terminals' copy, and is left alone.
    const control = e.ctrlKey && !e.shiftKey ? e.key.toLowerCase() : '';
    if (e.key === 'Enter') {
      const text = input.value;
      input.value = '';
      go.SendInput(key(), text + '\n');
    } else if (control === 'c') {
      e.preventDefault();
      go.SendInput(key(), '\x03');
    } else if (control === 'd') {
      e.preventDefault();
      go.SendInput(key(), '\x04');
    }
  }

  return (
    <div class="cmd-terminal">
      <div class="terminal-toolbar">
        <Show when={exitBadge(state())}>
          {(badge) => <span class={`exit-badge exit-${badge().tone}`}>{badge().text}</span>}
        </Show>
        <div class="terminal-actions">
          <Show when={state().lines.length > 0}>
            <button onClick={handleCopy}>{copied() ? 'Copied' : 'Copy'}</button>
          </Show>
          <button onClick={handleClear}>Clear</button>
        </div>
      </div>
      <div class="terminal-output" ref={outputRef} onScroll={() => follow.scrolled()}>
        <Show when={state().trimmedCount > 0}>
          <div class="trim-notice">
            [{state().trimmedCount.toLocaleString()} earlier lines trimmed]
          </div>
        </Show>
        <For each={state().lines}>
          {(line) => <div class={lineClass(line)}>{line}</div>}
        </For>
      </div>
      <Show when={props.cmd.interactive}>
        <div class="terminal-stdin">
          <span class="terminal-stdin-label">stdin →</span>
          <input
            type="text"
            class="terminal-input-field"
            placeholder="Enter to send · Ctrl+C to interrupt · Ctrl+D for EOF"
            onKeyDown={handleStdinKeydown}
          />
        </div>
      </Show>
    </div>
  );
}
