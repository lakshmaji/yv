interface InlineConfirmProps {
  /** The accessible name of the question. */
  label: string;
  question: string;
  keep: string;
  action: string;
  onKeep: () => void;
  onAction: () => void;
}

/** Asks in place before something is thrown away. */
export default function InlineConfirm(props: InlineConfirmProps) {
  return (
    <div
      class="delete-confirm-row"
      role="alertdialog"
      aria-label={props.label}
      onKeyDown={(e: KeyboardEvent) => {
        if (e.key !== 'Escape') return;
        e.preventDefault();
        props.onKeep();
      }}
    >
      <span class="delete-confirm-label">{props.question}</span>
      {/* Focused, so Enter does no harm, and a long form scrolls to it. */}
      <button type="button" class="btn-cancel" ref={(el) => queueMicrotask(() => el.focus())} onClick={() => props.onKeep()}>
        {props.keep}
      </button>
      <button type="button" class="btn-danger" onClick={() => props.onAction()}>{props.action}</button>
    </div>
  );
}
