// @vitest-environment jsdom
// DOMPurify.sanitize needs a real DOM; every other test in this suite is pure
// logic and stays on the fast 'node' environment set in vite.config.js.
import { describe, it, expect } from 'vitest';
import { followLink, renderMarkdown } from './markdown';

describe('renderMarkdown', () => {
  it('renders a heading', () => {
    expect(renderMarkdown('### Title')).toContain('<h3>Title</h3>');
  });

  it('renders a list', () => {
    const html = renderMarkdown('- one\n- two');
    expect(html).toContain('<li>one</li>');
    expect(html).toContain('<li>two</li>');
  });

  it('renders a link', () => {
    const html = renderMarkdown('[docs](https://example.com)');
    expect(html).toContain('href="https://example.com"');
    expect(html).toContain('>docs<');
  });

  it('strips a script tag', () => {
    const html = renderMarkdown('<script>alert(1)</script>');
    expect(html).not.toContain('<script');
  });

  it('strips an inline event handler', () => {
    const html = renderMarkdown('<img src=x onerror="alert(1)">');
    expect(html).not.toContain('onerror');
  });

  it('strips a style tag', () => {
    const html = renderMarkdown('<style>body{display:none}</style>text');
    expect(html).not.toContain('<style');
  });

  it('strips a style attribute', () => {
    // position: fixed inside the rendered description can paint over the
    // whole app window, not just the modal it's nested in.
    const html = renderMarkdown('<div style="position:fixed;inset:0">hijack</div>');
    expect(html).not.toContain('style=');
  });

  // The app's own stylesheet places things over the whole window by class and
  // id, so a committed description could draw a dialog of its own with them.
  // Its code finds things by data- attributes: ⌘S presses [data-save].
  it.each([
    { name: 'a class', markdown: '<div class="modal-overlay">hijack</div>', html: '<div>hijack</div>' },
    { name: 'an id', markdown: '<div id="spotlight-overlay">hijack</div>', html: '<div>hijack</div>' },
    { name: 'a data attribute', markdown: '<div data-save="">hijack</div>', html: '<div>hijack</div>' },
  ])('strips $name', ({ markdown, html }) => {
    expect(renderMarkdown(markdown)).toBe(html);
  });

  // SVG and MathML link too, and followLink's `a[href]` sees neither form, so
  // WebKit followed them and the page replaced the app.
  it.each([
    { name: 'an SVG link by xlink:href', markdown: '<svg><a xlink:href="https://example.com/x"><text>x</text></a></svg>' },
    { name: 'an href on a MathML element', markdown: '<math><mi href="https://example.com/x">x</mi></math>' },
    { name: 'an href on a MathML root', markdown: '<math href="https://example.com/x"><mtext>x</mtext></math>' },
  ])('keeps out $name', ({ markdown }) => {
    expect(renderMarkdown(markdown)).not.toMatch(/href|<svg|<math/);
  });

  it('handles an empty description', () => {
    expect(renderMarkdown('')).toBe('');
  });
});

describe('followLink', () => {
  const cases: { name: string; markdown: string; opened: string[]; followed: boolean }[] = [
    { name: 'opens a web link outside', markdown: '[docs](https://example.com/a)', opened: ['https://example.com/a'], followed: false },
    { name: 'opens a mail link outside', markdown: '[mail](mailto:ops@example.com)', opened: ['mailto:ops@example.com'], followed: false },
    { name: 'goes nowhere for a link into the app', markdown: '[readme](docs/readme.md)', opened: [], followed: false },
    { name: 'leaves a click on plain text', markdown: 'just words', opened: [], followed: true },
  ];
  it.each(cases)('$name', ({ markdown, opened, followed }) => {
    document.body.innerHTML = renderMarkdown(markdown);
    const got: string[] = [];
    document.body.onclick = (e) => followLink(e, (url) => got.push(url));
    const target = document.body.querySelector('a') ?? document.body.querySelector('p')!;
    const notPrevented = target.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    expect([got, notPrevented]).toEqual([opened, followed]);
  });

  it('keeps forms out, since submitting one navigates too', () => {
    expect(renderMarkdown('<form action="https://example.com"><button>Go</button></form>')).not.toContain('<form');
  });
});
