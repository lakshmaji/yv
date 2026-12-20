// A component's picture: its icon when it has one, otherwise its text badge.
// One component so the palette, the boxes and the inspector never disagree.
import { Show } from 'solid-js';
import { entryIcon } from '../catalog/registry';
import type { CatalogEntry } from '../catalog/types';

export default function Glyph(p: { entry?: CatalogEntry; fallback: string; size?: 'sm' | 'md' | 'lg' }) {
  const icon = () => entryIcon(p.entry);
  return (
    <Show when={icon()} fallback={<span class="node-badge" classList={{ [`badge-${p.size ?? 'sm'}`]: true }}>{p.entry?.badge ?? p.fallback}</span>}>
      {(i) => (
        // alt="" — the label next to it already names the component.
        <img class="glyph" classList={{ plate: i().plate, [`glyph-${p.size ?? 'sm'}`]: true }} src={i().url} alt="" draggable={false} />
      )}
    </Show>
  );
}
