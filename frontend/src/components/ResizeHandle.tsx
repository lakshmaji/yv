import { onMount, onCleanup } from 'solid-js';

// The window is at least 900px wide, so two columns this wide still leave both
// handles on screen; a wider one could be dragged where its handle cannot be
// reached again. The board's side panels stop at the same width.
const MIN_WIDTH = 80;
const MAX_WIDTH = 420;

interface ResizeHandleProps {
  id: string;
  getWidth: () => number;
  setWidth: (w: number) => void;
  onResize: () => void;
}

export default function ResizeHandle(props: ResizeHandleProps) {
  let handleRef!: HTMLDivElement;

  onMount(() => {
    const onMouseDown = (e: MouseEvent): void => {
      e.preventDefault();
      const startX = e.clientX;
      const startW = props.getWidth();
      handleRef.classList.add('dragging');

      const onMove = (ev: MouseEvent): void => {
        props.setWidth(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, startW + (ev.clientX - startX))));
        if (props.onResize) props.onResize();
      };

      const onUp = (): void => {
        handleRef.classList.remove('dragging');
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
      };

      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    };

    handleRef.addEventListener('mousedown', onMouseDown);

    onCleanup(() => {
      handleRef.removeEventListener('mousedown', onMouseDown);
    });
  });

  return <div class="resize-handle" id={props.id} ref={handleRef} />;
}
