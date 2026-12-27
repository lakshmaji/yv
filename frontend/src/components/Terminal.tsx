import { For, Show, createEffect, createSignal, onCleanup, onMount } from 'solid-js';
import { getCmdState, updateCmdState } from '../store';
import { go, runtime } from '../wails';
import { lineClass } from '../lib/utils';
import { createFollow } from '../lib/followEnd';
import { notify } from '../lib/notify';
import type { CommandConfig } from '../types';

interface TerminalProps {
  cmd: CommandConfig;
}

export default function Terminal(props: TerminalProps) {
  let outputRef: HTMLDivElement | undefined;
  const follow = createFollow(() => outputRef);

  createEffect(() => {
    if (getCmdState(props.cmd.id).lines.length === 0) follow.restart();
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
    if (!(await runtime.ClipboardSetText(getCmdState(props.cmd.id).lines.join('\n')))) {
      notify('Could not copy the output.');
      return;
    }
    setCopied(true);
    clearTimeout(copiedTimer);
    copiedTimer = setTimeout(() => setCopied(false), 1500);
  }

  function handleClear() {
    updateCmdState(props.cmd.id, {
      lines: [],
      exitCode: null,
      collapsed: true,
      stopped: false,
      trimmedCount: 0,
    });
  }

  function handleStdinKeydown(e: KeyboardEvent) {
    const input = e.target as HTMLInputElement;
    if (e.key === 'Enter') {
      const text = input.value;
      input.value = '';
      go.SendInput(props.cmd.id, text + '\n');
    } else if (e.ctrlKey && e.key === 'c') {
      e.preventDefault();
      go.SendInput(props.cmd.id, '\x03');
    } else if (e.ctrlKey && e.key === 'd') {
      e.preventDefault();
      go.SendInput(props.cmd.id, '\x04');
    }
  }

  const state = () => getCmdState(props.cmd.id);

  return (
    <div class="cmd-terminal">
      <div class="terminal-toolbar">
        <Show when={state().exitCode !== null}>
          <span
            class={`exit-badge ${state().exitCode === 0 ? 'exit-ok' : 'exit-err'}`}
          >
            exited {state().exitCode}
          </span>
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
