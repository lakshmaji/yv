import { marked } from 'marked';
import DOMPurify from 'dompurify';

/**
 * Renders a command description for display. This is the one place markdown
 * becomes HTML in the app — every reader of `cmd.description` goes through
 * here rather than calling `marked`/`DOMPurify` directly, so sanitization
 * can't be forgotten at a second call site.
 */
export function renderMarkdown(md: string): string {
  return DOMPurify.sanitize(marked.parse(md, { async: false }), {
    // HTML only: SVG and MathML link too, by `xlink:href` or an `href` on
    // almost any element, which followLink's selector does not see.
    USE_PROFILES: { html: true },
    // The rendered result goes straight into innerHTML in the main app
    // window, not a sandboxed iframe — a `style` attribute survives
    // DOMPurify's defaults and `position: fixed` escapes the modal box, so a
    // hand-written or cloned description could paint over the whole window.
    // `class` and `id` would do the same with the app's own stylesheet.
    // A form navigates the window when submitted, as a link does.
    FORBID_TAGS: ['style', 'form'],
    FORBID_ATTR: ['style', 'class', 'id'],
    // The app finds its own elements by data- attributes.
    ALLOW_DATA_ATTR: false,
  });
}

/**
 * A link followed in the webview replaces the app with that page, with no way
 * back, so every click on one in rendered markdown is stopped here; web and
 * mail links open in the system browser instead.
 */
export function followLink(e: MouseEvent, open: (url: string) => void): void {
  const link = (e.target as Element).closest<HTMLAnchorElement | HTMLAreaElement>('a[href], area[href]');
  if (!link) return;
  e.preventDefault();
  // As written: a relative link resolves to the app's own http origin on Windows.
  if (/^\s*(https?|mailto):/i.test(link.getAttribute('href') ?? '')) open(link.href);
}
