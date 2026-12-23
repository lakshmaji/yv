// The board viewer end to end on the sample boards, under jsdom: real
// PGlite, store, simulator and ELK, the DOM-overlay renderer; only Go is
// faked. A safety net for speed work: what is on screen — which boxes, where,
// and which arrows are painted — after loading, expanding and collapsing in
// place, drilling, auto arranging, panning and zooming.
//
// jsdom lays nothing out, so the canvas measures 0×0 and the camera starts
// at identity: a client point is a world point until the test pans or zooms.
// The edges' canvas gets a recording 2D context, so the arrows actually
// painted are read back as polylines.
import { cleanup, fireEvent, render, screen, waitFor } from '@solidjs/testing-library';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { openBoardDb, type BoardDb } from '../db/client';
import { createPersister } from '../db/persist';
import type { SampleId } from '../sample';
import { simulate } from '../sim/engine';
import { functionEvaluator } from '../sim/evaluator';
import { createBoardStore, type BoardStore } from '../store';
import BoardWorkspace from './BoardWorkspace';

let db: BoardDb;
let store: BoardStore;
/** Per canvas, the calls since it was last cleared. */
const painted = new Map<HTMLCanvasElement, { fn: string; args: number[] }[]>();

function recordingContext(canvas: HTMLCanvasElement) {
  const state: Record<string, unknown> = {
    canvas, strokeStyle: '', fillStyle: '', lineWidth: 1, lineCap: 'butt', font: '', textAlign: 'left', textBaseline: 'alphabetic', globalAlpha: 1,
  };
  return new Proxy(state, {
    get(t, k: string) {
      if (k in t) return t[k];
      return (...args: number[]) => {
        if (k === 'clearRect') painted.set(canvas, []);
        else painted.get(canvas)?.push({ fn: k, args });
        return k === 'measureText' ? { width: 10 } : undefined;
      };
    },
    set(t, k: string, v) {
      t[k] = v;
      return true;
    },
  });
}

beforeEach(async () => {
  painted.clear();
  const getContext = function (this: HTMLCanvasElement) {
    return recordingContext(this);
  };
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockImplementation(getContext as unknown as HTMLCanvasElement['getContext']);
  db = await openBoardDb();
  store = createBoardStore({
    db,
    persister: createPersister({ dump: async () => '', save: async () => 'ok', delayMs: 60_000 }),
    sim: { run: async (b, w) => simulate(b, w, { evaluator: functionEvaluator() }) },
    bridge: { ImportBoard: async () => ({}), ExportBoard: async () => '' },
    saveDelayMs: 60_000,
    rerunDelayMs: 1,
  });
  await store.refresh();
  render(() => <BoardWorkspace store={store} active={() => true} />);
});
afterEach(async () => {
  cleanup();
  vi.restoreAllMocks();
  store.dispose();
  await db.close();
});

async function load(sample: SampleId, first: string) {
  await store.createSample(sample);
  store.setMode('view');
  await waitFor(() => expect(card(first)).not.toBeNull());
}

const card = (id: string) => document.querySelector<HTMLElement>(`[data-node-id="${id}"]`);
const ids = () => [...document.querySelectorAll<HTMLElement>('[data-node-id]')].map((n) => n.dataset.nodeId);
const slot = (id: string) => {
  const el = card(id)?.closest<HTMLElement>('.node-slot');
  return el ? [parseFloat(el.style.left), parseFloat(el.style.top), parseFloat(el.style.width), parseFloat(el.style.height)] : null;
};
const slots = (list: string[]) => Object.fromEntries(list.map((id) => [id, slot(id)]));
const transform = () => document.querySelector<HTMLElement>('.board-nodes')?.style.transform;
const head = (id: string) => card(id)?.querySelector<HTMLElement>('.group-head') ?? card(id);

/** Opens or closes a box in place through its right-click menu, as a user does. */
async function toggle(id: string, then: string | null) {
  const target = head(id);
  if (!target) throw new Error(`no box ${id}`);
  fireEvent.contextMenu(target, { button: 2, clientX: 10, clientY: 10 });
  fireEvent.click(screen.getByRole('menuitem', { name: store.expanded().has(id) ? 'Collapse' : 'Expand' }));
  if (then) await waitFor(() => expect(card(then)).not.toBeNull());
  else await waitFor(() => expect(store.expanded().has(id)).toBe(false));
}

const r0 = (v: number) => Math.round(v);
/** Each arrow painted on the edges' canvas, as its rounded ends. */
function arrows(): string[] {
  const canvas = document.querySelector<HTMLCanvasElement>('canvas.board-edges');
  const calls = (canvas && painted.get(canvas)) ?? [];
  const out: string[] = [];
  // drawEdge: save, beginPath, moveTo(start), lineTo/arcTo …, stroke — the
  // first stroked path after each save is the line; heads come after.
  for (let i = 0; i < calls.length; i++) {
    if (calls[i].fn !== 'save') continue;
    const start = calls.slice(i).find((c) => c.fn === 'moveTo');
    const stroke = calls.slice(i).findIndex((c) => c.fn === 'stroke');
    const line = calls.slice(i, i + stroke).filter((c) => c.fn === 'lineTo');
    const end = line[line.length - 1];
    if (start && end) out.push(`${r0(start.args[0])},${r0(start.args[1])}>${r0(end.args[0])},${r0(end.args[1])}`);
  }
  return out;
}

const AWS_TOP = ['customer', 'shop', 'payments-provider', 'email'];
const AWS_TOP_SLOTS = {
  customer: [0, 140, 200, 96], shop: [360, 140, 240, 110], 'payments-provider': [760, 40, 200, 96], email: [760, 260, 200, 96],
};
const AWS_TOP_ARROWS = ['200,190>360,193', '600,161>760,116', '600,231>760,278'];

describe('loading a sample', () => {
  it('AWS: the four top-level boxes where they are stored, and three arrows painted', async () => {
    await load('aws', 'shop');
    expect(ids()).toEqual(AWS_TOP);
    expect(slots(AWS_TOP)).toEqual(AWS_TOP_SLOTS);
    await waitFor(() => expect(arrows()).toEqual(AWS_TOP_ARROWS));
    expect(transform()).toBe('translate(0px, 0px) scale(1)');
  });

  it('chat: the four top-level boxes and four arrows', async () => {
    await load('chat', 'chat');
    expect(ids()).toEqual(['sender', 'chat', 'recipient', 'apns']);
    await waitFor(() => expect(arrows()).toEqual(['200,208>300,208', '500,177>620,139', '500,246>620,291', '720,280>720,156']));
  });
});

describe('expanding in place', () => {
  it('AWS: open three deep, close the outer box, open it again', async () => {
    await load('aws', 'shop');

    await toggle('shop', 'eks');
    expect(ids()).toHaveLength(15);
    expect(slots(['shop', 'eks', 'payments-provider', 'email'])).toEqual({
      shop: [360, 140, 1020, 510], eks: [900, 364, 220, 110], 'payments-provider': [1540, 40, 200, 96], email: [1540, 660, 200, 96],
    });
    await waitFor(() => expect(arrows()).toHaveLength(13));
    expect(arrows()).toContain('1115,364>1549,136'); // eks → payments-provider, lifted to the cluster

    await toggle('eks', 'orders');
    await toggle('orders', 'checkout-handler');
    expect(ids()).toHaveLength(19);
    expect(slots(['shop', 'eks', 'orders', 'checkout-handler', 'order-repo', 'payments'])).toEqual({
      shop: [360, 140, 1680, 644], eks: [900, 364, 880, 244], orders: [920, 418, 540, 170],
      'checkout-handler': [940, 472, 200, 96], 'order-repo': [1240, 472, 200, 96], payments: [1560, 418, 200, 96],
    });
    await waitFor(() => expect(arrows()).toHaveLength(15));

    // Closing the system puts the top level back exactly as it was…
    await toggle('shop', null);
    await waitFor(() => expect(ids()).toEqual(AWS_TOP));
    expect(slots(AWS_TOP)).toEqual(AWS_TOP_SLOTS);
    await waitFor(() => expect(arrows()).toEqual(AWS_TOP_ARROWS));
    expect([...store.expanded()]).toEqual(['eks', 'orders']);

    // …and opening it again brings back the boxes that were open inside.
    await toggle('shop', 'checkout-handler');
    expect(ids()).toHaveLength(19);
    // Nothing was written to the board.
    expect(store.canUndo()).toBe(false);
  });

  it('chat: open down to the deepest box', async () => {
    await load('chat', 'chat');
    await toggle('chat', 'chat-svc');
    await toggle('chat-svc', 'send-handler');
    await toggle('send-handler', 'validator');
    expect(ids()).toHaveLength(17);
    expect(slots(['chat', 'chat-svc', 'send-handler', 'validator', 'recipient', 'apns'])).toEqual({
      chat: [300, 160, 1360, 918], 'chat-svc': [580, 384, 540, 414], 'send-handler': [600, 438, 240, 170],
      validator: [620, 492, 200, 96], recipient: [1780, 60, 200, 96], apns: [1780, 1102, 200, 96],
    });
    await waitFor(() => expect(arrows()).toHaveLength(14));
    expect(arrows()).toContain('687,310>707,438'); // ws → send-handler, at the open box's frame
  });
});

describe('the levels view', () => {
  it('drilling in and back out keeps the boxes open on each level', async () => {
    await load('aws', 'shop');
    await toggle('shop', 'eks');
    await toggle('eks', 'orders');

    store.drill('shop');
    await waitFor(() => expect(store.focus()).toBe('shop'));
    // Inside the system the cluster is still open, and the outside is ghosts.
    await waitFor(() => expect(card('orders')).not.toBeNull());
    expect(ids()).toEqual([
      'route53', 'cloudfront', 'waf', 'apigw', 'alb', 'eks', 'orders', 'payments', 'cognito', 'redis', 'rds', 'sqs', 'notifier',
      'customer', 'payments-provider', 'email',
    ]);
    expect(slots(['eks', 'orders', 'customer'])).toEqual({ eks: [520, 170, 560, 184], orders: [540, 224, 220, 110], customer: [-320, 0, 200, 96] });
    expect([...document.querySelectorAll('.crumb')].map((c) => c.textContent).slice(1)).toEqual(['Shop Platform']);

    store.up();
    await waitFor(() => expect(store.focus()).toBe(null));
    await waitFor(() => expect(ids()).toHaveLength(17));
    expect(slot('eks')).toEqual([900, 364, 560, 184]);
  });

  it('auto arrange moves every level on screen in one undoable step', async () => {
    await load('aws', 'shop');
    await toggle('shop', 'eks');
    fireEvent.click(screen.getByRole('button', { name: 'Arrange ▾' }));
    fireEvent.click(screen.getByRole('button', { name: 'Auto arrange' }));
    await waitFor(() => expect(store.canUndo()).toBe(true));

    const stored = (id: string) => {
      const e = store.board()?.elements.find((x) => x.id === id);
      return [e?.x, e?.y];
    };
    expect(['customer', 'shop', 'route53', 'eks', 'notifier', 'orders'].map(stored)).toEqual([
      [0, 58], [320, 51], [0, 33], [1600, 26], [2260, 408],
      [0, 0], // inside the cluster, which is not open: left alone
    ]);
    await waitFor(() => expect(slot('customer')).toEqual([0, 58, 200, 96]));

    store.undo();
    await waitFor(() => expect(stored('customer')).toEqual([0, 140]));
    expect(['shop', 'route53', 'eks', 'notifier'].map(stored)).toEqual([[360, 140], [0, 0], [520, 170], [780, 340]]);
    expect(store.canUndo()).toBe(false);
  });
});

describe('pan, zoom and select', () => {
  it('dragging the background pans and a wheel notch zooms about the cursor; boxes keep their world places', async () => {
    await load('aws', 'shop');
    const surface = document.querySelector<HTMLElement>('.board-surface');
    if (!surface) throw new Error('no surface');
    expect(fireEvent.pointerDown(surface, { button: 0, clientX: 100, clientY: 100 })).toBe(false);
    fireEvent.pointerMove(window, { clientX: 120, clientY: 112 });
    fireEvent.pointerMove(window, { clientX: 140, clientY: 125 });
    fireEvent.pointerUp(window, { clientX: 140, clientY: 125 });
    await waitFor(() => expect(transform()).toBe('translate(40px, 25px) scale(1)'));

    const canvas = document.querySelector<HTMLElement>('.board-canvas');
    if (!canvas) throw new Error('no canvas');
    fireEvent.wheel(canvas, { deltaY: -100, clientX: 100, clientY: 100 });
    await waitFor(() => expect(transform()).toMatch(/^translate\(30\.2899\d*px, 12\.8624\d*px\) scale\(1\.16183\d*\)$/));

    expect(slots(AWS_TOP)).toEqual(AWS_TOP_SLOTS);
    // The painted arrows are in world space too: the camera moves the canvas.
    expect(arrows()).toEqual(AWS_TOP_ARROWS);
  });

  it('clicking an arrow selects its relation and dims everything off it', async () => {
    await load('aws', 'shop');
    await toggle('shop', 'eks');
    const surface = document.querySelector<HTMLElement>('.board-surface');
    if (!surface) throw new Error('no surface');
    // On waf → apigw, where nothing else is.
    fireEvent.pointerDown(surface, { button: 0, clientX: 1130, clientY: 242 });
    fireEvent.pointerUp(window, { clientX: 1130, clientY: 242 });
    await waitFor(() => expect(store.selection()).toEqual({ kind: 'relation', id: 'r-waf-apigw' }));
    const dim = () => [...document.querySelectorAll<HTMLElement>('.node-card.dim')].map((n) => n.dataset.nodeId);
    await waitFor(() => expect(dim()).toHaveLength(12));
    expect(dim()).not.toContain('waf');
    expect(dim()).not.toContain('apigw');
    expect(dim()).not.toContain('shop'); // a frame is a place, never dimmed
  });
});
