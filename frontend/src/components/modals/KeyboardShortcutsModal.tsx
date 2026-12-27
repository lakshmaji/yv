import { Show, For, createSignal, createMemo } from 'solid-js';
import { shortcutsModalOpen, setShortcutsModalOpen } from '../../store';
import { platform } from '../../lib/platform';
import { keyRows, shortcutGroups } from './shortcutList';
import { takeFocus } from '../../lib/takeFocus';

const KB_ROWS = keyRows(platform);
const GROUPS = shortcutGroups(platform);

// Every key that participates in any shortcut — these carry the resting
// highlight so the "live" keys stand out even before hovering a row.
const ACTIVE = new Set<string>(GROUPS.flatMap(g => g.items).flatMap(s => s.keys));

export default function KeyboardShortcutsModal() {
  // Keys lit with the strong glow — driven by the currently hovered shortcut.
  const [hot, setHot] = createSignal<Set<string>>(new Set());
  const hotKeys = createMemo(() => hot());

  function close() {
    setShortcutsModalOpen(false);
    setHot(new Set<string>());
  }

  function handleOverlayClick(e: MouseEvent) {
    if (e.target === e.currentTarget) close();
  }

  return (
    <Show when={shortcutsModalOpen()}>
      <div class="modal-overlay" onClick={handleOverlayClick}>
        <div class="modal-box kb-modal">
          <div class="kb-header">
            <div class="modal-title">Keyboard Shortcuts</div>
            <button class="kb-close" ref={takeFocus} onClick={close} title="Close">✕</button>
          </div>

          <div class="kb-keyboard">
            <For each={KB_ROWS}>
              {(row) => (
                <div class="kb-row">
                  <For each={row}>
                    {(key) => (
                      <div
                        class="kb-key"
                        classList={{
                          active: !!key.code && ACTIVE.has(key.code),
                          hot: !!key.code && hotKeys().has(key.code),
                          'kb-space': key.code === 'space',
                        }}
                        style={{ 'flex-grow': String(key.w ?? 1) }}
                      >
                        {key.label}
                      </div>
                    )}
                  </For>
                </div>
              )}
            </For>
          </div>

          <div class="kb-groups">
            <For each={GROUPS}>
              {(group) => (
                <div class="kb-group">
                  <div class="kb-group-title">{group.title}</div>
                  <For each={group.items}>
                    {(item) => (
                      <div
                        class="kb-shortcut"
                        onMouseEnter={() => setHot(new Set(item.keys))}
                        onMouseLeave={() => setHot(new Set<string>())}
                      >
                        <span class="kb-shortcut-label">{item.label}</span>
                        <span class="kb-combo">
                          <For each={item.combo}>
                            {(chip) => <kbd>{chip}</kbd>}
                          </For>
                        </span>
                      </div>
                    )}
                  </For>
                </div>
              )}
            </For>
          </div>
        </div>
      </div>
    </Show>
  );
}
