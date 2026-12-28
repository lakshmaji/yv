import { createSignal, For, onCleanup, onMount, Show } from 'solid-js';
import {
  incomingShare,
  incomingBusy,
  setIncomingBusy,
  incomingResult,
  incomingError,
  recvProgress,
} from '../../store';
import { closeOffer, offerExpired } from '../../lib/incomingOffers';
import { takeFocus } from '../../lib/takeFocus';
import { secondClick } from '../../lib/secondClick';
import { go } from '../../wails';
import { formatBytes } from '../../lib/utils';

const ARM_MS = 500;

/**
 * Asks whether to accept config another device is offering.
 *
 * This prompt is the real authorization gate. A PIN, if set, only stops a peer
 * from raising this dialog at all — it is this accept that decides whether
 * anything is written to disk, so the default is to decline.
 */
export default function IncomingShareModal() {
  const offer = () => incomingShare();

  // Why opening the folder failed, if it did. The reason is carried rather than
  // a flag: "could not open the folder" is the same message whether the file
  // manager is missing, the binding is stale, or the path is wrong, and those
  // need different things done about them.
  const [openError, setOpenError] = createSignal<string | null>(null);

  // Accept is where the last offer's Done was, and this prompt can take its
  // place at any moment: a click already on its way must not accept it.
  const [armed, setArmed] = createSignal(false);
  const arming = setTimeout(() => setArmed(true), ARM_MS);
  onCleanup(() => clearTimeout(arming));
  /** A button's click, unless it is the second of a double-click. */
  const once = (act: () => void) => (e: MouseEvent) => {
    if (!secondClick(e)) act();
  };

  onMount(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' || e.defaultPrevented || incomingBusy()) return;
      e.preventDefault();
      // Once there is a result, Escape dismisses rather than declines — there is
      // nothing left to refuse, and the transfer has already happened.
      if (incomingResult() || incomingError()) {
        closeOffer();
        return;
      }
      void respond(false);
    };
    window.addEventListener('keydown', onKey);
    onCleanup(() => window.removeEventListener('keydown', onKey));
  });

  async function respond(accept: boolean): Promise<void> {
    const cur = offer();
    if (!cur || incomingBusy()) return;

    setIncomingBusy(true);
    let answer: string;
    try {
      answer = await go.RespondToShare(cur.transferId, accept);
    } catch {
      // The sender is gone; there is nothing left to accept either way.
      closeOffer();
      return;
    }

    // On acceptance the modal stays up until the user dismisses it. Nothing
    // closes it on a timer: the summary says where files landed, and a dialog
    // that vanishes on its own takes that away from anyone who looked up.
    if (!accept) closeOffer();
    // Nothing is coming for one that had already expired.
    else if (answer !== 'ok') offerExpired(cur.transferId);
  }

  async function showFolder(): Promise<void> {
    setOpenError(null);
    try {
      const res = await go.ShowReceivedFiles();
      if (res.startsWith('error:')) setOpenError(res.slice(6).trim());
    } catch (e) {
      // Includes the case where the binding itself is missing, which is what a
      // running app built before this button looks like.
      setOpenError(String(e));
    }
  }

  /** What they are offering, in words rather than a scope enum. */
  const description = () => {
    const cur = offer();
    if (!cur) return '';
    if (cur.scope === 'files') {
      const n = cur.fileNames?.length ?? 0;
      const size = cur.totalBytes ? ` (${formatBytes(cur.totalBytes)})` : '';
      return `${n} file${n === 1 ? '' : 's'}${size}`;
    }
    if (cur.scope === 'app') {
      const n = cur.projectCount;
      return `their entire setup — ${n} project${n === 1 ? '' : 's'}`;
    }
    return `the project "${cur.projectName ?? 'untitled'}"`;
  };

  const isFiles = () => offer()?.scope === 'files';

  return (
    <div class="modal-overlay">
      {/* The box holds the ref: the buttons give way to the result while the
          prompt is still open, and the focus must not go back behind it. */}
      <div class="modal-box share-modal" ref={takeFocus}>
        <Show when={incomingResult()}>
          <div class="modal-title">Received from {offer()?.fromName}</div>
          <div class="share-done">✓ {incomingResult()}</div>

          <Show when={openError()}>
            <div class="share-error">
              Could not open the folder: {openError()}. The path is above.
            </div>
          </Show>

          <div class="modal-footer">
            {/* Only for files: a config share lands in the app, so there is no
                folder to show. */}
            <Show when={isFiles()}>
              <button class="btn-cancel" onClick={() => void showFolder()}>
                Show downloaded folder
              </button>
            </Show>
            <button class="btn-primary" onClick={once(closeOffer)}>
              Done
            </button>
          </div>
        </Show>

        <Show when={incomingError()}>
          <div class="modal-title">Transfer from {offer()?.fromName} failed</div>
          <div class="share-error">{incomingError()}</div>
          <div class="modal-footer">
            <button class="btn-primary" onClick={once(closeOffer)}>
              Close
            </button>
          </div>
        </Show>

        <Show when={!incomingResult() && !incomingError()}>
          <div class="modal-title">{offer()?.fromName} wants to share</div>

          <div class="share-incoming-body">
            <span class="share-incoming-what">
              They are offering {description()}.
            </span>

            {/* Files are named, not just counted: a filename is the only thing
                that tells the receiver whether this is the thing they were
                expecting or something they should decline. */}
            <Show when={isFiles() && (offer()?.fileNames?.length ?? 0) > 0}>
              <ul class="share-file-list share-incoming-files">
                <For each={offer()?.fileNames}>
                  {(name) => <li class="share-file-row">{name}</li>}
                </For>
              </ul>
            </Show>

            {/* Says what accepting does, in the terms the existing import uses,
                so nobody has to guess whether this overwrites their work. */}
            <Show
              when={isFiles()}
              fallback={
                <span class="share-hint">
                  Projects you do not already have will be added. Anything with a
                  matching project is left alone, and your environment variables
                  are not touched.
                </span>
              }
            >
              <span class="share-hint">
                Files are saved into a yv-received folder in your Downloads. Nothing
                you already have is overwritten, and nothing is run.
              </span>
            </Show>
          </div>

          <Show when={incomingBusy() && recvProgress()}>
            {(p) => (
              <div class="share-progress">
                <div class="share-progress-track">
                  <div
                    class="share-progress-fill"
                    style={{
                      width: `${p().total > 0 ? Math.min(100, Math.round((p().bytes / p().total) * 100)) : 0}%`,
                    }}
                  />
                </div>
                <div class="share-progress-label">
                  {formatBytes(p().bytes)} of {formatBytes(p().total)}
                </div>
              </div>
            )}
          </Show>

          <div class="modal-footer">
            {/* Focused unless something is drawn over the prompt: Return or
                Space must not import someone else's config. */}
            <button
              data-first-focus
              class="btn-cancel"
              disabled={incomingBusy()}
              onClick={once(() => void respond(false))}
            >
              Decline
            </button>
            <button
              class="btn-primary"
              disabled={incomingBusy() || !armed()}
              onClick={once(() => void respond(true))}
            >
              {incomingBusy() ? 'Receiving…' : 'Accept'}
            </button>
          </div>
        </Show>
      </div>
    </div>
  );
}
