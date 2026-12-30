// The app's dropdown. A native <select> is drawn by each platform its own way,
// so this draws the button and the list itself and keeps the keyboard a select
// had. Focus stays on the button while the list is open.
import { createSignal, createUniqueId, For, onCleanup, Show } from 'solid-js';
import './select.css';

export interface SelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface SelectProps {
  value: string;
  options: SelectOption[];
  onChange: (value: string) => void;
  /** The accessible name; a visible <label> round it can stay. */
  label: string;
  /** Shown when no option has the value. */
  placeholder?: string;
  disabled?: boolean;
  class?: string;
  title?: string;
}

/** As tall as the list gets, as in select.css: decides which way it opens. */
const LIST_HEIGHT = 240;

export default function Select(props: SelectProps) {
  const id = createUniqueId();
  let button: HTMLButtonElement | undefined;
  let list: HTMLUListElement | undefined;
  const [place, setPlace] = createSignal<Record<string, string> | null>(null);
  const [active, setActive] = createSignal(-1);
  const open = () => place() !== null;
  const selected = () => props.options.findIndex((o) => o.value === props.value);

  const outside = (e: Event) => {
    const t = e.target as Node;
    // A press on the label round the button is the button's: it toggles.
    if (!list?.contains(t) && !(button?.closest('label') ?? button)?.contains(t)) close();
  };
  // The list is fixed where the button was, so a scroll or resize closes it.
  const moved = (e: Event) => {
    if (e.target !== list) close();
  };
  const listen = (on: boolean) => {
    const call = on ? 'addEventListener' : 'removeEventListener';
    document[call]('pointerdown', outside, true);
    window[call]('scroll', moved, true);
    window[call]('resize', close);
  };
  function close() {
    setPlace(null);
    listen(false);
  }
  onCleanup(() => listen(false));

  /** The next option from `from`, by `step`, that can be picked. */
  const next = (from: number, step: number, fits: (o: SelectOption) => boolean = () => true) => {
    const n = props.options.length;
    for (let i = 1; i <= n; i++) {
      const at = (((from + step * i) % n) + n) % n;
      const o = props.options[at];
      if (!o.disabled && fits(o)) return at;
    }
    return from;
  };
  const highlight = (at: number) => {
    setActive(at);
    list?.children[at]?.scrollIntoView?.({ block: 'nearest' });
  };
  const show = () => {
    const r = button!.getBoundingClientRect();
    const below = window.innerHeight - r.bottom;
    const up = below < LIST_HEIGHT && r.top > below;
    setPlace({
      left: `${r.left}px`,
      'min-width': `${r.width}px`,
      ...(up ? { bottom: `${window.innerHeight - r.top + 2}px` } : { top: `${r.bottom + 2}px` }),
    });
    listen(true);
    highlight(selected() >= 0 ? selected() : next(-1, 1));
  };
  const pick = (at: number) => {
    const o = props.options[at];
    if (!o || o.disabled) return;
    close();
    if (o.value !== props.value) props.onChange(o.value);
  };

  const onKey = (e: KeyboardEvent) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const arrow = e.key === 'ArrowDown' ? 1 : e.key === 'ArrowUp' ? -1 : 0;
    if (!open()) {
      // Enter and Space press the button; the arrows open it too.
      if (!arrow) return;
      show();
    } else if (e.key === 'Tab') {
      close();
      return;
    } else if (arrow) highlight(next(active(), arrow));
    else if (e.key === 'Home') highlight(next(-1, 1));
    else if (e.key === 'End') highlight(next(props.options.length, -1));
    else if (e.key === 'Enter' || e.key === ' ') pick(active());
    else if (e.key === 'Escape') close();
    else if (e.key.length === 1) {
      highlight(next(active(), 1, (o) => o.label.toLowerCase().startsWith(e.key.toLowerCase())));
    } else return;
    // Taken: the dialog round it must not close, nor the board act, on it too.
    e.preventDefault();
    e.stopPropagation();
  };

  return (
    <>
      <button
        ref={button}
        type="button"
        role="combobox"
        // WebKit on macOS Tabs to a button only when it says so.
        tabindex="0"
        class={`select ${props.class ?? ''}`}
        value={selected() >= 0 ? props.value : ''}
        disabled={props.disabled}
        title={props.title}
        aria-label={props.label}
        aria-haspopup="listbox"
        aria-expanded={open()}
        aria-controls={id}
        aria-activedescendant={open() ? `${id}-${active()}` : undefined}
        onClick={() => {
          // WebKit does not focus a clicked button, and the keys need it.
          button!.focus();
          if (open()) close();
          else show();
        }}
        on:keydown={onKey}
        onBlur={close}
      >
        {props.options[selected()]?.label ?? props.placeholder ?? ''}
      </button>
      <Show when={place()}>
        <ul ref={list} id={id} class="select-list" role="listbox" style={place()!}>
          <For each={props.options}>
            {(o, i) => (
              <li
                id={`${id}-${i()}`}
                role="option"
                data-value={o.value}
                classList={{ active: active() === i() }}
                aria-selected={o.value === props.value}
                aria-disabled={o.disabled}
                onPointerMove={() => !o.disabled && setActive(i())}
                // Keeps the focus on the button.
                onMouseDown={(e) => e.preventDefault()}
                onClick={(e) => {
                  // Or a <label> round it presses the button again.
                  e.preventDefault();
                  pick(i());
                }}
              >
                {o.label}
              </li>
            )}
          </For>
        </ul>
      </Show>
    </>
  );
}
