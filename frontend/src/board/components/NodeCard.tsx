// One C4 box. The same component is laid out by the overlay renderer and
// drawn by the HTML-in-Canvas renderer, and stays live HTML in both.
import { Show } from 'solid-js';
import type { NodeStyle } from '../../types';
import { shownVersion } from '../model/versions';
import type { SceneNode } from '../render/scene';
import { TRANSPARENT } from '../model/edits';
import { boxStyle } from '../render/boxColors';
import Glyph from './Glyph';

export interface NodeCardProps {
  node: SceneNode;
  selected: boolean;
  editing: boolean;
  /** Offers the port to draw a new connection; defaults to `editing`. */
  connectable?: boolean;
  /** 'icon' draws the icon itself with the name underneath, and no box. */
  style: NodeStyle;
  onActivate: (id: string, e: MouseEvent) => void;
  onOpen: (id: string, e?: MouseEvent) => void;
  onDragStart: (id: string, e: PointerEvent) => void;
  onConnectStart: (id: string, e: PointerEvent) => void;
  /**
   * A right-click (or the keyboard's menu key); absent leaves the webview's
   * own menu. True when it opened one.
   */
  onMenu?: (id: string, e: MouseEvent) => boolean;
}

/**
 * A click, unless it is macOS's secondary click: WebKit can deliver
 * Control-click as a plain click with ctrlKey rather than a contextmenu,
 * and that must open the menu, not drill into the box.
 */
function click(p: NodeCardProps, e: MouseEvent) {
  if (e.ctrlKey && p.onMenu?.(p.node.id, e)) return;
  p.onActivate(p.node.id, e);
}

export default function NodeCard(p: NodeCardProps) {
  return (
    <Show when={p.node.frame} fallback={<Card {...p} />}>
      {(f) => <GroupFrame {...p} depth={f().depth} />}
    </Show>
  );
}

function VersionBadge(p: { name: string | null }) {
  return <Show when={p.name}>{(v) => <span class="node-version" title={`Version: ${v()}`}>{v()}</span>}</Show>;
}

/** Said after a box's name, for a screen reader. */
const spoken = (version: string | null) => (version ? `, ${version}` : '');

/**
 * Bird's-eye: a group as a dashed frame round its children, with its name in
 * a strip at the top. The border's style and colour change with depth, so it
 * is clear which frame a box sits in. Only the strip takes the pointer: the
 * frame's inside lets clicks through to its children and to the background,
 * so dragging inside a frame still pans.
 */
function GroupFrame(p: NodeCardProps & { depth: number }) {
  const n = () => p.node;
  const version = () => shownVersion(n().el);
  return (
    <div
      class="node-card node-group"
      data-node-id={n().id}
      data-kind={n().entry?.kind ?? 'service'}
      data-level={n().el.level}
      data-depth={Math.min(p.depth, 5)}
      data-corners={n().el.corners}
      style={boxStyle(n().colors ?? {}, true)}
      classList={{ selected: p.selected, 'packet-here': n().packet === 'here', error: n().error, linked: !!n().linked }}
    >
      <div
        class="group-head"
        role="button"
        tabindex={0}
        aria-label={`${n().el.name}${spoken(version())}, group — double-click to open`}
        classList={{ editing: p.editing }}
        onClick={(e) => click(p, e)}
        onDblClick={(e) => p.onOpen(n().id, e)}
        onContextMenu={(e) => p.onMenu?.(n().id, e)}
        onKeyDown={(e) => {
          if (e.key === 'Enter') p.onOpen(n().id);
        }}
        onPointerDown={(e) => {
          // The strip is the frame's handle: dragging it moves the whole group.
          if (p.editing && e.button === 0) p.onDragStart(n().id, e);
        }}
      >
        <Glyph entry={n().entry} fallback={n().el.level.slice(0, 3).toUpperCase()} size="sm" />
        <span class="node-name">{n().el.name}</span>
        <VersionBadge name={version()} />
        <span class="node-level">{n().el.level}</span>
      </div>
    </div>
  );
}

function Card(p: NodeCardProps) {
  const n = () => p.node;
  const transforms = () => n().el.transforms?.filter((t) => !t.disabled).length ?? 0;
  const level = () => n().el.level.slice(0, 3).toUpperCase();
  const tech = () => n().el.technology ?? n().entry?.label ?? '';
  const chip = () => <span class="node-chip" title={`${transforms()} transform(s)`}>ƒ{transforms()}</span>;
  const version = () => shownVersion(n().el);
  return (
    <div
      class="node-card"
      data-node-id={n().id}
      data-kind={n().entry?.kind ?? 'service'}
      data-level={n().el.level}
      role="button"
      tabindex={0}
      aria-label={`${n().el.name}${spoken(version())}${n().hasChildren ? ', has components inside' : ''}`}
      title={`${n().el.name} · ${n().el.level}`}
      style={boxStyle(n().colors ?? {})}
      data-style={p.style}
      data-corners={n().el.corners}
      classList={{
        // Icon style puts a background on the icon; transparent takes the badge's away.
        filled: !!n().colors?.fill,
        'see-through': n().colors?.fill === TRANSPARENT,
        ghost: n().ghost,
        selected: p.selected,
        'has-children': n().hasChildren,
        'packet-here': n().packet === 'here',
        'packet-inside': n().packet === 'inside',
        error: n().error,
        editing: p.editing && !n().ghost,
        dim: !!n().dim,
        linked: !!n().linked,
      }}
      onClick={(e) => click(p, e)}
      onDblClick={(e) => p.onOpen(n().id, e)}
      onContextMenu={(e) => p.onMenu?.(n().id, e)}
      onKeyDown={(e) => {
        if (e.key === 'Enter') p.onOpen(n().id);
      }}
      onPointerDown={(e) => {
        if (p.editing && !n().ghost && e.button === 0) p.onDragStart(n().id, e);
      }}
    >
      <Show
        when={p.style === 'icon'}
        fallback={
          <>
            <div class="node-top">
              <Glyph entry={n().entry} fallback={level()} size="md" />
              <VersionBadge name={version()} />
              <Show when={transforms() > 0}>{chip()}</Show>
            </div>
            <div class="node-name">{n().el.name}</div>
            <div class="node-tech">{tech()}</div>
          </>
        }
      >
        <div class="node-icon-wrap">
          <Glyph entry={n().entry} fallback={level()} size="lg" />
          <VersionBadge name={version()} />
          <Show when={transforms() > 0}>{chip()}</Show>
        </div>
        <div class="node-name">{n().el.name}</div>
        <div class="node-tech">{tech()}</div>
      </Show>
      <Show when={n().hasChildren}>
        <div class="node-open" title={p.onMenu ? 'Double-click to open, right-click to expand here' : 'Open'}>⤵ inside</div>
      </Show>
      <Show when={(p.connectable ?? p.editing) && !n().ghost}>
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
