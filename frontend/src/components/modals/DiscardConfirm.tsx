import { Show } from 'solid-js';
import type { DiscardGuard } from '../../lib/discardGuard';
import InlineConfirm from '../InlineConfirm';

/** The question a discard guard asks, in the dialog it guards. */
export default function DiscardConfirm(props: { guard: DiscardGuard; onDiscard: () => void }) {
  return (
    <Show when={props.guard.asking()}>
      <InlineConfirm
        label="Discard changes?"
        question="Discard your unsaved changes?"
        keep="Keep editing"
        action="Discard"
        onKeep={props.guard.keepEditing}
        onAction={() => props.onDiscard()}
      />
    </Show>
  );
}
