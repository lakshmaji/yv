import { For, Show, createEffect, createSignal, on, onCleanup } from 'solid-js';
import {
  projectEnvs, setProjectEnvs, setEnvModalOpen,
  activeEnv, selectedId, loadProjectEnvs, appMode, activeView,
} from '../store';
import { anyModalOpen } from '../lib/appKeys';
import { go } from '../wails';
import { envChipStyle } from '../lib/envColors';
import { notify } from '../lib/notify';

/**
 * Top-right environment switcher. Picking an environment persists the choice
 * immediately; its variables are injected by Go on the next command run.
 */
export default function EnvSelector() {
  const [open, setOpen] = createSignal(false);

  function handleDocClick(e: MouseEvent) {
    if (!(e.target as HTMLElement).closest('#env-selector')) setOpen(false);
  }
  // In the capture phase, so the app's Escape (restore a terminal) does not run
  // too. A dialog or the search over the menu keeps its Escape.
  function handleEscape(e: KeyboardEvent) {
    if (!open() || e.key !== 'Escape') return;
    setOpen(false);
    if (anyModalOpen()) return;
    e.preventDefault();
    e.stopPropagation();
  }

  document.addEventListener('click', handleDocClick);
  window.addEventListener('keydown', handleEscape, true);
  onCleanup(() => {
    document.removeEventListener('click', handleDocClick);
    window.removeEventListener('keydown', handleEscape, true);
  });
  // Switched away by the keyboard, it would sit unseen and take an Escape.
  createEffect(on([appMode, activeView], () => setOpen(false), { defer: true }));

  async function activate(envId: string) {
    const projectId = selectedId();
    if (!projectId) return;
    const next = { ...projectEnvs(), activeId: envId };
    setProjectEnvs(next);
    setOpen(false);
    const result = await go.SaveEnvironments(projectId, next);
    if (result === 'ok') return;
    notify('Save failed: ' + result);
    // Commands run with what was saved, so show that, unless another project is
    // showing by now.
    if (selectedId() === projectId) await loadProjectEnvs(projectId, go.GetEnvironments);
  }

  const label = () => activeEnv()?.name ?? 'No environment';

  return (
    <div id="env-selector">
      <button
        class="env-trigger"
        classList={{ 'env-active': !!activeEnv(), 'env-tinted': !!activeEnv()?.bgColor }}
        type="button"
        title="Active environment"
        style={envChipStyle(activeEnv())}
        onClick={() => setOpen(!open())}
      >
        <span class="env-dot" />
        <span class="env-name">{label()}</span>
        <span class="env-caret">▾</span>
      </button>

      <Show when={open()}>
        <div class="env-menu">
          <div class="env-menu-label">Environment</div>
          <button
            class="env-menu-item"
            classList={{ selected: !activeEnv() }}
            type="button"
            onClick={() => activate('')}
          >
            None
          </button>
          <For each={projectEnvs().environments}>
            {env => (
              <button
                class="env-menu-item"
                classList={{ selected: env.id === projectEnvs().activeId }}
                type="button"
                onClick={() => activate(env.id)}
              >
                <span class="env-menu-swatch" style={envChipStyle(env)} />
                <span class="env-menu-name">{env.name}</span>
              </button>
            )}
          </For>
          <Show when={projectEnvs().environments.length === 0}>
            <div class="env-menu-empty">No environments yet</div>
          </Show>
          <button
            class="env-menu-manage"
            type="button"
            onClick={() => { setOpen(false); setEnvModalOpen(true); }}
          >
            ⚙ Manage environments…
          </button>
        </div>
      </Show>
    </div>
  );
}
