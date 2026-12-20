// One C4 box. The same component is laid out by the overlay renderer and
// drawn by the HTML-in-Canvas renderer, and stays live HTML in both.
import { Show } from 'solid-js';
import type { SceneNode } from '../render/scene';
import Glyph from './Glyph';

export interface NodeCardProps {
  node: SceneNode;
  selected: boolean;
  editing: boolean;
  onActivate: (id: string, e: MouseEvent) => void;
  onOpen: (id: string) => void;
  onDragStart: (id: string, e: PointerEvent) => void;
  onConnectStart: (id: string, e: PointerEvent) => void;
}

export default function NodeCard(p: NodeCardProps) {
  const n = () => p.node;
  const transforms = () => n().el.transforms?.filter((t) => !t.disabled).length ?? 0;
  return (
    <div
      class="node-card"
      data-node-id={n().id}
      data-kind={n().entry?.kind ?? 'service'}
      data-level={n().el.level}
      role="button"
      tabindex={0}
      aria-label={`${n().el.name}${n().hasChildren ? ', has components inside' : ''}`}
      classList={{
        ghost: n().ghost,
        selected: p.selected,
        'has-children': n().hasChildren,
        'packet-here': n().packet === 'here',
        'packet-inside': n().packet === 'inside',
        error: n().error,
        editing: p.editing && !n().ghost,
      }}
      onClick={(e) => p.onActivate(n().id, e)}
      onDblClick={() => p.onOpen(n().id)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') p.onOpen(n().id);
      }}
      onPointerDown={(e) => {
        if (p.editing && !n().ghost && e.button === 0) p.onDragStart(n().id, e);
      }}
    >
      <div class="node-top">
        <Glyph entry={n().entry} fallback={n().el.level.slice(0, 3).toUpperCase()} size="md" />
        <span class="node-level">{n().el.level}</span>
        <Show when={transforms() > 0}>
          <span class="node-chip" title={`${transforms()} transform(s)`}>ƒ{transforms()}</span>
        </Show>
      </div>
      <div class="node-name">{n().el.name}</div>
      <div class="node-tech">{n().el.technology ?? n().entry?.label ?? ''}</div>
      <Show when={n().hasChildren}>
        <div class="node-open" title="Open">⤵ inside</div>
      </Show>
      <Show when={p.editing && !n().ghost}>
        <span
          class="node-port"
          title="Drag to another box to connect"
          onPointerDown={(e) => {
            e.stopPropagation();
            p.onConnectStart(n().id, e);
          }}
        />
      </Show>
    </div>
  );
}
