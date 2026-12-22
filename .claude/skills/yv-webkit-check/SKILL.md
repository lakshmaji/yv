---
name: yv-webkit-check
description: Check a board change in real WebKit — the engine of the macOS and Linux app — by driving the Vite dev server (or the running wails dev app, read-only) with Playwright's WebKit. Use for anything involving pointer events, dragging, text selection, focus or -webkit- CSS, and whenever the user reports a board bug Chromium does not show.
---

# Checking the board in real WebKit

The app runs in WKWebView (macOS) and WebKitGTK (Linux). Chromium hides
WebKit's drag, selection and pointer differences, so a board interaction is
not verified until it has run in WebKit.

## Setup (once)

Keep scripts **outside the repo** in a scratch directory with its own
`package.json` depending on `playwright-core`. If
`node node_modules/playwright-core/cli.js install webkit` leaves
`~/Library/Caches/ms-playwright/webkit-<rev>/` holding only `libwebrtc.dylib`,
the extraction failed; fetch and unpack the archive by hand (the URL pattern
is in `playwright-core/lib/server/registry/index.js`):

```bash
curl -sSfL -o wk.zip https://cdn.playwright.dev/dbazure/download/playwright/builds/webkit/<rev>/webkit-mac-15-arm64.zip
rm -rf ~/Library/Caches/ms-playwright/webkit-<rev> && mkdir -p ~/Library/Caches/ms-playwright/webkit-<rev>
ditto -x -k wk.zip ~/Library/Caches/ms-playwright/webkit-<rev>/
touch ~/Library/Caches/ms-playwright/webkit-<rev>/INSTALLATION_COMPLETE
```

## Against the Vite dev server, Go faked

Run `cd frontend && bunx vite --port 5174` (or reuse a running one) and fake
the Wails bindings before the page loads:

```js
import { webkit } from 'playwright-core';
const b = await webkit.launch();
const page = await b.newPage({ viewport: { width: 1400, height: 900 } });
await page.addInitScript(() => {
  sessionStorage.setItem('yv-splash-seen', '1');
  const special = { GetSettings: {}, LoadBoardSnapshot: { data: '' }, SaveBoardSnapshot: 'ok',
    GetEnvironments: { environments: [], activeId: '' } };
  window.go = { main: { App: new Proxy({}, { get: (_, k) => async () =>
    (k in special ? special[k] : (/^(Load|List|Get)/.test(k) ? [] : '')) }) } };
  window.runtime = new Proxy({}, { get: () => () => () => {} });
});
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto('http://localhost:5174/');
await page.getByRole('tab', { name: 'Board' }).click();
await page.getByRole('button', { name: 'Open the AWS sample' }).click();
await page.waitForSelector('.node-card');
```

To load a specific board, add `ImportBoard: { path: '/b.yaml', board }` to
`special` and click the import button (`getByTitle('Import a board file')`).

## Against the user's real board, read-only

When a bug only reproduces on the user's data, open the running `wails dev`
app's URL (`http://localhost:34115`, which talks to the real Go backend) and
**make every writing binding a no-op first**, so nothing you do is saved:

```js
await page.addInitScript(() => {
  const W = /^(Save|Set|Delete|Import|Apply|Write|Update|Add|Remove|Rename|Create|Mark|Run|Stop|Start|Send|Share|Accept|Decline|Install|Download|Open|Export|Copy|Move|Kill|Clear|Reset|Record)/;
  const patch = () => {
    const app = window.go?.main?.App;
    if (!app || app.__ro) return;
    for (const k of Object.keys(app)) if (W.test(k)) app[k] = async () => (/Snapshot/.test(k) ? 'ok' : '');
    app.__ro = true;
  };
  const t = setInterval(patch, 0);
  setTimeout(() => clearInterval(t), 20000);
});
```

Check `window.go.main.App.__ro` is `true` before interacting. The user's
boards can be confidential: never copy their content into the repo, a commit,
a PR or any outside service. A `null is not an object (evaluating 'r.nodes')`
from `/wails/ipc.js` is Wails' browser shim, not the board.

## What to measure

Measure numbers, not impressions:

- **The box moved, the view did not**: compare the card's `boundingBox()`
  before and after, and `.board-nodes`' `style.transform` (the camera).
- **What is under the pointer**:
  `document.elementFromPoint(x, y)` and its `closest('[data-node-id]')`.
- **Whether the press was prevented**: log `pointerdown`'s `defaultPrevented`
  with a document listener.
- Drive drags with `page.mouse.down()`, several `page.mouse.move()` steps and
  `page.mouse.up()`; take `page.screenshot()` and look at it.

If it works in Playwright WebKit but not in the app, the remaining difference
is the native webview (its own drags, focus, gestures); say so to the user
rather than claiming a fix is verified.
