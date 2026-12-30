// Play, pause, resume, step, scrub and jump — the time machine's buttons.
import Select from '../../components/Select';
import { For, Show } from 'solid-js';
import { SPEEDS } from '../replay/timeline';
import { useBoard } from './context';

export default function ReplayControls() {
  const s = useBoard();
  const tl = () => s.timeline();
  const frames = () => s.trace()?.frames ?? [];
  const has = () => frames().length > 0;
  const f = () => s.frame();

  return (
    <div class="replay-controls" role="toolbar" aria-label="Replay">
      <button class="icon-btn" disabled={!has()} onClick={() => s.replay({ type: 'first' })} title="First frame (Home)" aria-label="First frame">⏮</button>
      <button class="icon-btn" disabled={!has()} onClick={() => s.replay({ type: 'stepBack' })} title="Step back (←)" aria-label="Step back">◀</button>
      <button
        class="icon-btn play"
        disabled={!has()}
        onClick={() => s.replay({ type: 'toggle' })}
        title={tl().playing ? 'Pause (Space)' : tl().cursor > 0 && tl().cursor < tl().length - 1 ? 'Resume (Space)' : 'Play (Space)'}
        aria-label={tl().playing ? 'Pause' : 'Play'}
      >
        {tl().playing ? '⏸' : '▶'}
      </button>
      <button class="icon-btn" disabled={!has()} onClick={() => s.replay({ type: 'stepForward' })} title="Step forward (→)" aria-label="Step forward">▶︎|</button>
      <button class="icon-btn" disabled={!has()} onClick={() => s.replay({ type: 'last' })} title="Last frame (End)" aria-label="Last frame">⏭</button>

      <div class="scrubber" aria-label="Frames">
        <input
          type="range"
          min={0}
          max={Math.max(0, tl().length - 1)}
          value={tl().cursor}
          disabled={!has()}
          aria-label="Frame"
          onInput={(e) => s.replay({ type: 'jumpTo', index: Number(e.currentTarget.value) })}
        />
        <div class="ticks">
          <For each={frames()}>
            {(fr) => (
              <span
                class="tick"
                classList={{ error: !!fr.error, async: fr.lane > 0, current: fr.index === tl().cursor }}
                style={{ left: `${(fr.index / Math.max(1, frames().length - 1)) * 100}%` }}
                title={`${fr.index}: ${fr.kind} ${fr.message ?? ''}`}
                onClick={() => s.replay({ type: 'jumpTo', index: fr.index })}
              />
            )}
          </For>
        </div>
      </div>

      <Select
        label="Speed"
        title="Speed"
        value={String(tl().speed)}
        options={SPEEDS.map((sp) => ({ value: String(sp), label: `${sp}×` }))}
        onChange={(v) => s.replay({ type: 'setSpeed', speed: Number(v) })}
      />
      <button class="icon-btn" classList={{ on: tl().loop }} onClick={() => s.replay({ type: 'toggleLoop' })} title="Loop" aria-label="Loop">⟲</button>

      <span class="frame-counter">
        <Show when={f()} fallback="no replay">
          {(fr) => <>{fr().index + 1}/{tl().length} · {Math.round(fr().t)} ms · lane {fr().lane}</>}
        </Show>
      </span>
    </div>
  );
}
