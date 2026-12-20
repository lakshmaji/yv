// Every frame of the trace as a list, like Redux DevTools' action log:
// click one to travel there.
import { createEffect, For } from 'solid-js';
import type { Frame } from '../sim/trace';
import { useBoard } from './context';

export default function FrameLog() {
  const s = useBoard();
  let list!: HTMLOListElement;
  const name = (id: string | undefined) => (id ? s.hierarchy().byId.get(id)?.name ?? id : '');
  const describe = (f: Frame) => {
    switch (f.kind) {
      case 'send': return `${name(f.at)} → ${name(f.to)}`;
      case 'return': return `${name(f.at)} ⇠ ${f.packet.status ?? ''}`;
      case 'descend': return `${name(f.at)} ⤵ ${name(f.to)}`;
      case 'enqueue': return `${name(f.at)} ⇢ ${name(f.to)} (async)`;
      case 'transform': return `${name(f.at)} · ${f.message}`;
      default: return `${name(f.at)}${f.message ? ` · ${f.message}` : ''}`;
    }
  };

  // Keep the current frame in view while playing.
  createEffect(() => {
    const i = s.timeline().cursor;
    const el = list?.children[i] as HTMLElement | undefined;
    el?.scrollIntoView?.({ block: 'nearest' });
  });

  return (
    <ol class="frame-log" ref={list} aria-label="Frames">
      <For each={s.trace()?.frames ?? []}>
        {(f) => (
          <li
            classList={{ current: f.index === s.timeline().cursor, error: !!f.error, async: f.lane > 0, [`k-${f.kind}`]: true }}
            onClick={() => s.replay({ type: 'jumpTo', index: f.index })}
          >
            <span class="fl-index">{f.index}</span>
            <span class="fl-kind">{f.kind}</span>
            <span class="fl-text">{describe(f)}</span>
            <span class="fl-t">{Math.round(f.t)}ms</span>
          </li>
        )}
      </For>
    </ol>
  );
}
