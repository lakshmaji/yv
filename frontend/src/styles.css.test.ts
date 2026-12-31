// What jsdom cannot show: rules whose effect is layout. The rules are asserted
// as written; what they do was checked in WebKit at the 900px minimum width.
import { describe, expect, it } from 'vitest';
// @ts-expect-error: the frontend has no Node types; vitest runs on Node, and
// a ?raw import of a .css file comes back empty under vitest.
import { readFileSync } from 'node:fs';
import { cssRule } from './test/cssRule';

const css: string = readFileSync(new URL('./styles.css', import.meta.url), 'utf8');

describe('the command editor', () => {
  // In a short window the description was drawn over the hook fields.
  it('never shrinks the description below its editor', () => {
    expect(cssRule(css, '.edit-command-box .description-section').get('min-height')).toBeUndefined();
  });
  it('lets the description take the spare height', () => {
    expect(cssRule(css, '.edit-command-box .description-section').get('flex')).toBe('1');
  });
});

describe('the environment list', () => {
  // Without the "active" badge a name was pushed to the far right.
  it.each([
    { property: 'flex', want: '1' },
    { property: 'text-align', want: 'left' },
  ])('keeps each name beside its colour ($property)', ({ property, want }) => {
    expect(cssRule(css, '.env-list-name').get(property)).toBe(want);
  });
});

describe('a window with no status bar', () => {
  // Hiding the bar alone left its 24px row empty under the board.
  it('gives the bar’s row away', () => {
    expect(cssRule(css, 'body.no-status-bar').get('grid-template-rows')).toBe('1fr 0');
  });
  it('is what the web page starts as, having no bar', () => {
    const page: string = readFileSync(new URL('../web/index.html', import.meta.url), 'utf8');
    expect(page).toMatch(/<body class="[^"]*\bno-status-bar\b/);
  });
});

describe('command and shortcut rows', () => {
  const cases: { name: string; selector: string; property: string; want: string }[] = [
    // With a basis of 0 and the preview taking 220px first, names drew 0px wide.
    { name: 'a command name takes its own width first', selector: '.cmd-label', property: 'flex', want: '0 1 auto' },
    { name: 'a long command name is cut short', selector: '.cmd-label', property: 'min-width', want: '0' },
    { name: 'the command preview takes what is left', selector: '.cmd-snippet', property: 'flex', want: '1 1 0' },
    { name: 'the command preview keeps a stub', selector: '.cmd-snippet', property: 'min-width', want: '10ch' },
    { name: 'a row knows how wide it is', selector: '.cmd-header', property: 'container-type', want: 'inline-size' },
    // Without this a failed run's badges pushed its buttons off a narrow row.
    { name: 'a narrow row drops its badges', selector: '.cmd-header > .pre-count-badge, .cmd-header > .line-hint', property: 'display', want: 'none' },
    { name: 'a narrow row may drop the preview', selector: '.cmd-header > .cmd-snippet', property: 'min-width', want: '0' },
    { name: 'a narrow running row has no room for a preview', selector: '.cmd-row.running .cmd-snippet', property: 'display', want: 'none' },
    // A long shortcut name pushed its Run button out of the window.
    { name: 'a shortcut name leaves room for its buttons', selector: '.sc-name', property: 'max-width', want: '45%' },
    { name: 'a long shortcut name is cut short', selector: '.sc-name', property: 'text-overflow', want: 'ellipsis' },
    { name: 'a step chip fits its list', selector: '.sc-step', property: 'max-width', want: '100%' },
    { name: 'a long step is cut short, not clipped', selector: '.sc-step', property: 'text-overflow', want: 'ellipsis' },
  ];
  it.each(cases)('$name', ({ selector, property, want }) => {
    expect(cssRule(css, selector).get(property)).toBe(want);
  });
});

describe('the shortcuts section', () => {
  // Uncapped, a handful of shortcuts pushed the command list and the add form
  // out of the window, where nothing could scroll to them.
  const cases: { name: string; selector: string; property: string; want: string }[] = [
    { name: 'takes no more than its share of the panel', selector: '#shortcuts-section', property: 'max-height', want: '40%' },
    { name: 'stacks its header over its list', selector: '#shortcuts-section', property: 'flex-direction', want: 'column' },
    { name: 'scrolls what does not fit', selector: '#shortcuts-list', property: 'overflow-y', want: 'auto' },
    { name: 'lets the list be shorter than its cards', selector: '#shortcuts-list', property: 'min-height', want: '0' },
  ];
  it.each(cases)('$name', ({ selector, property, want }) => {
    expect(cssRule(css, selector).get(property)).toBe(want);
  });
});

describe('the dashboard', () => {
  // The Commands | Board tabs float over the top of the window. Scrolling under
  // them, a chart's title was drawn behind the tabs.
  const cases: { name: string; selector: string; property: string; want: string }[] = [
    { name: 'scrolls from below the tabs', selector: '#main.dashboard', property: 'margin-top', want: '32px' },
    { name: 'leaves its heading where it was', selector: '#main.dashboard #dashboard-header', property: 'padding-top', want: '0' },
    { name: 'leaves its heading as tall as it was', selector: '#main.dashboard #dashboard-header', property: 'min-height', want: '36px' },
  ];
  it.each(cases)('$name', ({ selector, property, want }) => {
    expect(cssRule(css, selector).get(property)).toBe(want);
  });
});

describe('the shortcut editor', () => {
  // A long command name kept its width and made the list scroll sideways.
  const cases: { name: string; selector: string; property: string; want: string }[] = [
    { name: 'a command name may shrink', selector: '.sc-cmd-cb-label-wrap', property: 'min-width', want: '0' },
    { name: 'a long command name is cut short', selector: '.sc-cmd-cb-label', property: 'text-overflow', want: 'ellipsis' },
    { name: 'the command preview takes what is left', selector: '.sc-cmd-cb-snippet', property: 'flex', want: '1 1 0' },
    { name: 'the command preview keeps a stub', selector: '.sc-cmd-cb-snippet', property: 'min-width', want: '8ch' },
  ];
  it.each(cases)('$name', ({ selector, property, want }) => {
    expect(cssRule(css, selector).get(property)).toBe(want);
  });
});

describe('a dialog button that cannot be pressed yet', () => {
  // Disabled, it looked like any other one and brightened under the pointer.
  const cases: { name: string; selector: string; property: string; want: string | undefined }[] = [
    { name: 'is faded', selector: '.btn-primary:disabled, .btn-cancel:disabled', property: 'opacity', want: '.4' },
    { name: 'has no pointer', selector: '.btn-primary:disabled, .btn-cancel:disabled', property: 'cursor', want: 'default' },
    { name: 'brightens only when it can be pressed', selector: '.btn-primary:hover:not(:disabled)', property: 'filter', want: 'brightness(1.15)' },
    { name: 'never brightens whatever its state', selector: '.btn-primary:hover', property: 'filter', want: undefined },
    { name: 'keeps its muted text', selector: '.btn-cancel:hover', property: 'color', want: undefined },
    { name: 'on a shortcut is faded', selector: '.sc-run-btn:disabled', property: 'opacity', want: '.4' },
    { name: 'on a shortcut has no pointer', selector: '.sc-run-btn:disabled', property: 'cursor', want: 'default' },
    { name: 'on a shortcut brightens only when it can be pressed', selector: '.sc-run-btn:hover:not(:disabled)', property: 'filter', want: 'brightness(1.15)' },
  ];
  it.each(cases)('$name', ({ selector, property, want }) => {
    expect(cssRule(css, selector).get(property)).toBe(want);
  });
});
