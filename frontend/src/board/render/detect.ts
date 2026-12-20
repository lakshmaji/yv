// HTML-in-Canvas (Chrome 157+) draws live, interactive HTML into a canvas.
// Wails' webviews are WebKit on macOS and Linux, which do not implement it,
// so the board falls back to HTML positioned over a 2D canvas. Detection is
// the documented one: the `content` attribute reflects only where supported.
export type RenderMode = 'html-in-canvas' | 'dom-overlay';

export function supportsHtmlInCanvas(doc: Document | undefined = globalThis.document): boolean {
  if (!doc) return false;
  const canvas = doc.createElement('canvas') as HTMLCanvasElement & { content?: string };
  canvas.setAttribute('content', 'drawable');
  return canvas.content === 'drawable';
}

export function chooseRenderMode(doc?: Document, override?: RenderMode | null): RenderMode {
  if (override === 'dom-overlay') return 'dom-overlay';
  return supportsHtmlInCanvas(doc) ? 'html-in-canvas' : 'dom-overlay';
}
