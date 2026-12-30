// What jsdom cannot show: board rules whose effect is layout or focus.
// The rules are asserted as written; what they do was checked in WebKit.
import { describe, expect, it } from 'vitest';
import { cssRule } from '../test/cssRule';
// @ts-expect-error: the frontend has no Node types; vitest runs on Node, and
// a ?raw import of a .css file comes back empty under vitest.
import { readFileSync } from 'node:fs';

// In the order BoardView imports them.
const css: string = ['./layout.css', './board.css', './projects.css', './versions.css']
  .map((f) => readFileSync(new URL(f, import.meta.url), 'utf8'))
  .join('\n');

describe('board styles', () => {
  const cases: { name: string; selector: string; property: string; want: string | undefined }[] = [
    // At 1200px the centre column is narrower than the toolbar: it wraps rather than run under the inspector.
    { name: 'the toolbar wraps', selector: '.board-toolbar', property: 'flex-wrap', want: 'wrap' },
    { name: 'the toolbar may shrink below its content', selector: '.board-toolbar', property: 'min-width', want: '0' },
    // Inherited nowrap would also keep the Arrange menu's help text on one line.
    { name: 'the toolbar does not stop its text wrapping', selector: '.board-toolbar', property: 'white-space', want: undefined },
    { name: 'a toolbar button stays on one line', selector: '.board-toolbar button', property: 'white-space', want: 'nowrap' },
    // The canvas clips: on a short one the arrow panel's last rows (the end heads) would be cut off.
    { name: 'a floating panel fits the canvas', selector: '.style-panel', property: 'max-height', want: 'calc(100% - 24px)' },
    { name: 'a floating panel scrolls when it does not', selector: '.style-panel', property: 'overflow-y', want: 'auto' },
    // The picker inside is transparent, so its focus ring is too.
    // .inspector is display: flex, which outranks the user agent's [hidden].
    { name: 'a folded inspector is not displayed', selector: '.board-side[hidden], .inspector[hidden]', property: 'display', want: 'none' },
    { name: 'a focused custom colour swatch is ringed', selector: '.swatch-custom:focus-within', property: 'outline', want: '2px solid var(--accent)' },
    { name: 'the header spans every column', selector: '.board-view > .board-header', property: 'grid-column', want: '1 / -1' },
    // Dragged wide on a narrow window, the sides give way before the canvas does.
    { name: 'the centre column keeps a usable width', selector: '.board-view', property: 'grid-template-columns', want: 'minmax(0, var(--board-left)) minmax(320px, 1fr) minmax(0, var(--board-right))' },
    { name: 'a tall replay log leaves the canvas room', selector: '.board-center > .board-canvas', property: 'min-height', want: '160px' },
    { name: 'a touch drag of a handle does not scroll', selector: '.panel-resizer', property: 'touch-action', want: 'none' },
    // At 380px the controls are wider than the column: nothing may spill over the inspector.
    { name: 'the centre column clips its contents', selector: '.board-center', property: 'overflow', want: 'hidden' },
    { name: 'the frame counter gives way', selector: '.frame-counter', property: 'min-width', want: '0' },
    { name: 'the dock\'s selects fit its one row', selector: '.dock-bar label .select', property: 'max-width', want: '200px' },
    { name: 'a narrow replay bar wraps rather than shrink the scrubber away', selector: '.replay-controls', property: 'flex-wrap', want: 'wrap' },
    { name: 'the scrubber asks for a length worth dragging', selector: '.scrubber', property: 'flex', want: '1 1 160px' },
    // The header holds the ✕ back to the board: it must not scroll away.
    { name: 'the inspector does not scroll as a whole', selector: '.inspector', property: 'overflow-y', want: undefined },
    { name: 'its fields scroll', selector: '.inspector > .inspector-body', property: 'overflow-y', want: 'auto' },
    // Twenty boards used to push the palette out and the list's header off screen.
    { name: 'a long board list scrolls', selector: '.board-list > ul', property: 'overflow-y', want: 'auto' },
    { name: 'a long crumb is cut short', selector: '.crumb, .crumb-folder', property: 'text-overflow', want: 'ellipsis' },
    { name: 'the project grid scrolls', selector: '.projects', property: 'overflow-y', want: 'auto' },
    // Hidden with visibility or display, a card's buttons could not be tabbed to.
    { name: 'a card\'s actions are faded, not hidden', selector: '.card-actions', property: 'opacity', want: '0' },
    { name: 'its actions show with focus inside', selector: '.card:hover .card-actions, .card:focus-within .card-actions', property: 'opacity', want: '1' },
    // The app tabs float over the middle of the first row.
    { name: 'the crumbs start after the app tabs', selector: '.header-trail', property: 'padding-left', want: 'calc(var(--tabs-left) + 184px)' },
    // A board file full of mistakes lists every one, which filled the board.
    { name: 'a long list of problems stops growing', selector: '.board-notice ul', property: 'max-height', want: '30vh' },
    { name: 'and scrolls', selector: '.board-notice ul', property: 'overflow-y', want: 'auto' },
    // .icon-btn is muted, and would win over a single class.
    { name: 'a shown panel\'s toggle is not muted', selector: '.icon-btn.panel-toggle', property: 'color', want: 'var(--text)' },
    // Icon style draws no box round an icon: a background colours the icon itself.
    { name: 'icon style draws no box', selector: ".node-card[data-style='icon']", property: 'background', want: 'transparent' },
    { name: 'a background colours the text badge', selector: ".node-card[data-style='icon'].filled .badge-lg", property: 'background', want: 'var(--node-fill)' },
    { name: 'its letters are inked for it', selector: ".node-card[data-style='icon'].filled .badge-lg", property: 'color', want: 'var(--node-ink, var(--text))' },
    { name: 'a picture gets it as its plate', selector: ".node-card[data-style='icon'].filled:not(.see-through) .glyph-lg", property: 'background', want: 'var(--node-fill)' },
    // 4 + 60 (icon) + 1 + 14 + 1 + 12 + 4 = 96: any taller and the flex column cuts descenders off.
    { name: 'an icon box\'s name fits', selector: ".node-card[data-style='icon'] .node-name", property: 'line-height', want: '14px' },
    { name: 'and its technology', selector: ".node-card[data-style='icon'] .node-tech", property: 'line-height', want: '12px' },
    {
      name: 'sharp corners beat every state\'s radius',
      selector: ".node-card[data-corners='sharp'], .node-card[data-corners='sharp'] .node-icon-wrap, .node-card[data-corners='sharp'] .glyph, .node-card[data-corners='sharp'] .node-badge",
      property: 'border-radius', want: '0 !important',
    },
  ];
  it.each(cases)('$name', ({ selector, property, want }) => {
    expect(cssRule(css, selector).get(property)).toBe(want);
  });
});
