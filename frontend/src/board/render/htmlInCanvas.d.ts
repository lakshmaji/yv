// HTML-in-Canvas (Chrome 157+). Not in TypeScript's DOM lib yet.
// https://developer.chrome.com/docs/web-platform/html-in-canvas
interface CanvasRenderingContext2D {
  drawElementImage?(element: Element, dx: number, dy: number, dw?: number, dh?: number): void;
  reset?(): void;
}

interface HTMLCanvasElement {
  /** "drawable" where HTML-in-Canvas is supported. */
  content?: string;
  requestPaint?(): void;
  onpaint?: ((this: HTMLCanvasElement, ev: Event) => unknown) | null;
}
